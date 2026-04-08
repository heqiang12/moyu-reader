package com.htmake.reader.verticle

import io.vertx.core.http.HttpMethod
import io.vertx.ext.web.Route
import io.vertx.ext.web.Router
import io.vertx.ext.web.RoutingContext
import io.vertx.ext.web.handler.BodyHandler
import io.vertx.ext.web.handler.CorsHandler
import io.vertx.ext.web.handler.LoggerFormat
import io.vertx.ext.web.handler.LoggerHandler
import io.vertx.ext.web.handler.SessionHandler
import io.vertx.ext.web.sstore.LocalSessionStore
import io.vertx.kotlin.coroutines.CoroutineVerticle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import mu.KotlinLogging
import com.htmake.reader.utils.error
import com.htmake.reader.utils.success
import java.net.URLDecoder
import java.io.BufferedReader
import java.io.InputStreamReader
import java.util.concurrent.atomic.AtomicInteger
import java.net.ServerSocket
import java.io.File
import kotlin.random.Random


private val logger = KotlinLogging.logger {}
private val startSeq = AtomicInteger(0)

abstract class RestVerticle : CoroutineVerticle() {

    protected lateinit var router: Router

    open var port: Int = 8080
    
    // 端口重试配置
    private val maxPortRetries = 10
    private val randomPortMin = 20000
    private val randomPortMax = 50000

    override suspend fun start() {
        super.start()
        val seq = startSeq.incrementAndGet()
        logger.info("RestVerticle.start seq={} instance={} class={}", seq, System.identityHashCode(this), this::class.java.name)
        router = Router.router(vertx)
        val cookieName = "reader.session"
	    router.route().handler(
            SessionHandler.create(LocalSessionStore.create(vertx))
                            .setSessionCookieName(cookieName)
                            .setSessionTimeout(7L * 86400 * 1000)
                            .setSessionCookiePath("/")
        );
        router.route().handler {
            it.addHeadersEndHandler { _ ->
                val cookie = it.getCookie(cookieName)
                if (cookie != null) {
                    // 每次访问都延长cookie有效期
                    cookie.setMaxAge(2L * 86400 * 1000)
                    cookie.setPath("/")
                }
            }
            it.next()
        }

        // CORS support
        router.route().handler {
            it.addHeadersEndHandler { _ ->
                val origin = it.request().getHeader("Origin")
                if (origin != null && origin.isNotEmpty()) {
                    var res = it.response()
                    res.putHeader("Access-Control-Allow-Origin", origin)
                    res.putHeader("Access-Control-Allow-Credentials", "true")
                    res.putHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE")
                    res.putHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, If-Match, If-Modified-Since, If-None-Match, If-Unmodified-Since, X-Requested-With")
                }
            }
            val origin = it.request().getHeader("Origin")
            if (origin != null && origin.isNotEmpty() && it.request().method() == HttpMethod.OPTIONS) {
                it.removeCookie(cookieName)
                it.success("")
            } else {
                it.next()
            }
        }

        router.route().handler(BodyHandler.create())

        router.route().handler(LoggerHandler.create(LoggerFormat.DEFAULT));
        router.route("/reader3/*").handler {
            logger.info("{} {}", it.request().rawMethod(), URLDecoder.decode(it.request().absoluteURI(), "UTF-8"))
            if (!it.request().rawMethod().equals("PUT") && (it.fileUploads() == null || it.fileUploads().isEmpty()) && it.bodyAsString.length > 0 && it.bodyAsString.length < 1000) {
                logger.info("Request body: {}", it.bodyAsString)
            }
            it.next()
        }

        router.get("/health").handler { it.success("ok!") }

        initRouter(router)

//        router.errorHandler(500) { routerContext ->
//            logger.error { routerContext.failure().message }
//            routerContext.error(routerContext.failure())
//        }

        router.route().last().failureHandler { ctx ->
            ctx.error(ctx.failure())
        }

        logger.info("port: {}", port)
        tryBindWithRetry(port)
    }
    
    /**
     * 尝试绑定端口，失败时自动重试其他端口
     * 解决 Windows Hyper-V 动态端口保留导致的 "Address already in use" 问题
     */
    private fun tryBindWithRetry(initialPort: Int) {
        var currentPort = initialPort
        var attempt = 0
        
        fun doBind() {
            attempt++
            logger.info("Attempting to bind port {} (attempt {}/{})", currentPort, attempt, maxPortRetries + 1)
            
            vertx.createHttpServer().requestHandler(router).exceptionHandler { error ->
                onException(error)
            }.listen(currentPort, "127.0.0.1") { res ->
                if (res.succeeded()) {
                    port = currentPort
                    // 通过系统属性暴露最终端口，便于外部探测
                    System.setProperty("reader.server.actualPort", currentPort.toString())
                    // 写入端口文件，供前端发现
                    writePortFile(currentPort)
                    logger.info("Server running at: http://localhost:{}", currentPort)
                    logger.info("Web reader running at: http://localhost:{}", currentPort)
                    started()
                } else {
                    val cause = res.cause()
                    val isBindError = cause is java.net.BindException || 
                                      cause?.message?.contains("bind", ignoreCase = true) == true ||
                                      cause?.message?.contains("Address already in use", ignoreCase = true) == true
                    
                    logger.error("HTTP server listen failed on port {} (attempt {}): {}", currentPort, attempt, cause?.message)
                    
                    if (isBindError && attempt <= maxPortRetries) {
                        // 端口绑定失败，尝试随机端口
                        val nextPort = if (attempt == 1) {
                            // 第一次失败，尝试检测可用端口
                            findAvailablePort()
                        } else {
                            Random.nextInt(randomPortMin, randomPortMax)
                        }
                        logger.info("Port {} unavailable, retrying with port {}", currentPort, nextPort)
                        currentPort = nextPort
                        vertx.setTimer(100) { doBind() }
                    } else {
                        // 重试次数用尽或非绑定错误
                        if (System.getProperty("os.name").startsWith("Windows", true)) {
                            try {
                                val process = ProcessBuilder("cmd", "/c", "netstat -ano | findstr :" + currentPort).start()
                                val text = BufferedReader(InputStreamReader(process.inputStream))
                                    .readLines()
                                    .joinToString("\n")
                                if (text.isNotBlank()) {
                                    logger.error("Port {} netstat snapshot:\n{}", currentPort, text)
                                } else {
                                    logger.error("Port {} netstat snapshot is empty (likely Hyper-V reserved)", currentPort)
                                }
                            } catch (e: Exception) {
                                logger.error("Failed to collect netstat snapshot", e)
                            }
                        }
                        onStartError(cause)
                    }
                }
            }
        }
        
        doBind()
    }
    
    /**
     * 检测可用端口
     */
    private fun findAvailablePort(): Int {
        // 优先尝试原端口附近
        for (offset in 1..10) {
            val candidate = port + offset
            if (isPortAvailable(candidate)) {
                return candidate
            }
        }
        // 回退到随机端口
        for (i in 0..20) {
            val candidate = Random.nextInt(randomPortMin, randomPortMax)
            if (isPortAvailable(candidate)) {
                return candidate
            }
        }
        // 最后返回一个随机值，让系统决定
        return Random.nextInt(randomPortMin, randomPortMax)
    }
    
    /**
     * 快速检测端口是否可用（通过尝试绑定）
     */
    private fun isPortAvailable(portToCheck: Int): Boolean {
        return try {
            ServerSocket(portToCheck).use { true }
        } catch (e: Exception) {
            false
        }
    }
    
    /**
     * 写入端口文件，供前端发现后端实际监听的端口
     * 文件位置：工作目录下的 .backend-port
     */
    private fun writePortFile(actualPort: Int) {
        try {
            val workDir = System.getProperty("user.dir")
            val portFile = File(workDir, ".backend-port")
            portFile.writeText(actualPort.toString())
            logger.info("Port file written: {} -> {}", portFile.absolutePath, actualPort)
            // 设置文件删除钩子，进程退出时清理
            portFile.deleteOnExit()
        } catch (e: Exception) {
            logger.warn("Failed to write port file: {}", e.message)
        }
    }

    abstract suspend fun initRouter(router: Router);

    open fun onException(error: Throwable) {
        logger.error("vertx exception: {}", error)
    }

    open fun onStartError(cause: Throwable? = null) {
    }

    open fun started() {

    }

    open fun onHandlerError(ctx: RoutingContext, error: Exception) {
        logger.error("Error: {}", error)
        ctx.error(error)
    }

    /**
     * An extension method for simplifying coroutines usage with Vert.x Web routers
     */
    fun Route.coroutineHandler(fn: suspend (RoutingContext) -> Any) {
        handler { ctx ->
            val job = launch(Dispatchers.IO) {
                try {
                    ctx.success(fn(ctx))
//                    fn(ctx)
                } catch (e: Exception) {
                    onHandlerError(ctx, e)
                }
            }
        }
    }

    fun Route.coroutineHandlerWithoutRes(fn: suspend (RoutingContext) -> Any) {
        handler { ctx ->
            val job = launch(Dispatchers.IO) {
                try {
                    fn(ctx)
                } catch (e: Exception) {
                    onHandlerError(ctx, e)
                }
            }
        }
    }
}
