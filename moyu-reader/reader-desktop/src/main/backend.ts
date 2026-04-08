import { spawn, execSync } from "child_process"
import type { StdioOptions } from "child_process"
import { join } from "path"
import { readdirSync, existsSync, createWriteStream, writeFileSync, readFileSync } from "fs"
import { app } from "electron"
import * as http from "http"
import type { IncomingMessage } from "http"

const DEFAULT_PORT = 46667
const RANDOM_PORT_MIN = 20000
const RANDOM_PORT_MAX = 50000
const MAX_PORT_TRIES = 50
let child: ReturnType<typeof spawn> | null = null
let actualPort: number | null = null // 后端实际监听的端口（可能与请求的端口不同）

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const debugLog = (msg: string) => {
  try {
    const base = app ? app.getPath("userData") : process.cwd()
    const logPath = join(base, "debug.log")
    writeFileSync(logPath, `[${new Date().toISOString()}] [backend] ${msg}\n`, { flag: "a" })
  } catch {}
}

const isPortListeningSync = (port: number) => {
  if (process.platform !== "win32") return false
  try {
    const output = execSync("netstat -ano", { stdio: ["ignore", "pipe", "ignore"] }).toString("utf-8")
    return output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .some((line) => line.startsWith("TCP") && line.includes(`:${port}`) && line.includes("LISTENING"))
  } catch {
    return false
  }
}

const pickBackendPort = () => {
  if (!isPortListeningSync(DEFAULT_PORT)) return DEFAULT_PORT
  const randomStart =
    RANDOM_PORT_MIN + Math.floor(Math.random() * (RANDOM_PORT_MAX - RANDOM_PORT_MIN - MAX_PORT_TRIES))
  for (let i = 0; i < MAX_PORT_TRIES; i += 1) {
    const port = randomStart + i
    if (!isPortListeningSync(port)) return port
  }
  return DEFAULT_PORT + 1
}

const REQUESTED_PORT = pickBackendPort()

export const getBackendPort = () => actualPort ?? REQUESTED_PORT
export const getBackendBaseUrl = () => `http://127.0.0.1:${getBackendPort()}`

/**
 * 读取后端写入的端口文件，获取实际监听端口
 */
const readPortFile = (cwdDir: string): number | null => {
  try {
    const portFile = join(cwdDir, ".backend-port")
    if (existsSync(portFile)) {
      const content = readFileSync(portFile, "utf-8").trim()
      const port = parseInt(content, 10)
      if (Number.isFinite(port) && port > 0 && port < 65536) {
        debugLog(`read actual port from file: ${port}`)
        return port
      }
    }
  } catch (e) {
    debugLog(`failed to read port file: ${String(e)}`)
  }
  return null
}

type HealthProbe = {
  ok: boolean
  statusCode?: number
  error?: string
}

const probe = async (path: string, port: number = getBackendPort()): Promise<HealthProbe> => {
  return new Promise<HealthProbe>((resolve) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        path,
        method: "GET",
        timeout: 3000
      },
      (res: IncomingMessage) => {
        // We treat any concrete HTTP response as a live backend process.
        const statusCode = res.statusCode ?? 0
        res.resume()
        resolve({ ok: statusCode > 0 && statusCode < 500, statusCode })
      }
    )
    req.on("timeout", () => {
      req.destroy()
      resolve({ ok: false, error: `timeout path=${path}` })
    })
    req.on("error", (e) => resolve({ ok: false, error: `error path=${path} ${String(e)}` }))
    req.end()
  })
}

const health = async (port?: number): Promise<HealthProbe> => {
  const targetPort = port ?? getBackendPort()
  const first = await probe("/health", targetPort)
  if (first.ok) return first
  const second = await probe("/reader3/getSystemInfo", targetPort)
  if (second.ok) return second
  return first.error ? first : second
}

const waitHealthy = async (timeoutMs: number, intervalMs = 1000, cwdDir?: string) => {
  const deadline = Date.now() + timeoutMs
  let tries = 0
  while (Date.now() < deadline) {
    tries += 1
    const h = await health()
    if (h.ok) {
      debugLog(`health ok after ${tries} tries, status=${String(h.statusCode)}`)
      return true
    }
    // 如果健康检查失败，尝试读取端口文件获取实际端口
    if (cwdDir && !actualPort) {
      const portFromFile = readPortFile(cwdDir)
      if (portFromFile && portFromFile !== REQUESTED_PORT) {
        debugLog(`detected port change: ${REQUESTED_PORT} -> ${portFromFile}`)
        actualPort = portFromFile
        // 用新端口重试健康检查
        const h2 = await health(portFromFile)
        if (h2.ok) {
          debugLog(`health ok on alternate port ${portFromFile}`)
          return true
        }
      }
    }
    if (tries === 1 || tries % 5 === 0) {
      debugLog(`health waiting try=${tries} reason=${h.error ?? `status=${String(h.statusCode)}`}`)
    }
    await sleep(intervalMs)
  }
  return false
}

const ensureJar = async () => {
  if (app && app.isPackaged) {
    const resDir = process.resourcesPath
    const backendResDir = join(resDir, "backend")
    if (existsSync(backendResDir)) {
      const files = readdirSync(backendResDir).filter((f) => f.startsWith("reader-backend-") && f.endsWith(".jar"))
      if (files.length > 0) return join(backendResDir, files[0])
    }
    throw new Error("packaged jar not found")
  }
  const backendDir = join(process.cwd(), "../reader-backend")
  const libsDir = join(backendDir, "build", "libs")
  if (existsSync(libsDir)) {
    const files = readdirSync(libsDir).filter((f) => f.startsWith("reader-backend-") && f.endsWith(".jar"))
    if (files.length > 0) return join(libsDir, files[0])
  }
  const gradlew = join(backendDir, "gradlew.bat")
  await new Promise<void>((resolve, reject) => {
    const p = spawn(gradlew, ["bootJar", "--info"], { cwd: backendDir, stdio: "inherit", shell: true })
    p.on("exit", (code) => {
      if (code === 0) resolve()
      else reject(new Error("bootJar failed"))
    })
  })
  const files = readdirSync(libsDir).filter((f) => f.startsWith("reader-backend-") && f.endsWith(".jar"))
  if (files.length === 0) throw new Error("jar not found")
  return join(libsDir, files[0])
}

const findStaleBackendPids = (jarPath: string) => {
  if (process.platform !== "win32") return [] as number[]
  try {
    const normalized = jarPath.replace(/\\/g, "\\\\")
    const cmd = `wmic process where "commandline like '%${normalized}%'" get ProcessId /value`
    const output = execSync(cmd, { stdio: ["ignore", "pipe", "ignore"] }).toString("utf-8")
    return output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.startsWith("ProcessId="))
      .map((line) => Number(line.split("=")[1]))
      .filter((pid) => Number.isFinite(pid) && pid > 0)
  } catch {
    return [] as number[]
  }
}

const findPortOwnerPids = (port: number) => {
  if (process.platform !== "win32") return [] as number[]
  try {
    const output = execSync("netstat -ano", { stdio: ["ignore", "pipe", "ignore"] }).toString("utf-8")
    const lines = output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.includes(`:${port}`) && line.startsWith("TCP"))
    const pids = lines
      .map((line) => line.split(/\s+/).at(-1))
      .map((pid) => Number(pid))
      .filter((pid) => Number.isFinite(pid) && pid > 0)
    return [...new Set(pids)]
  } catch {
    return [] as number[]
  }
}

const killPids = (pids: number[]) => {
  for (const pid of pids) {
    try {
      debugLog(`taskkill stale pid=${pid}`)
      execSync(`taskkill /F /PID ${pid}`, { stdio: "ignore" })
    } catch {}
  }
}

const resolveJavaCmd = () => {
  if (process.platform !== "win32") return "java"
  const bundledJava = app && app.isPackaged ? join(process.resourcesPath, "jre", "bin", "java.exe") : ""
  if (bundledJava && existsSync(bundledJava)) return bundledJava
  try {
    const whereOut = execSync("where java", { stdio: ["ignore", "pipe", "ignore"] }).toString("utf-8")
    const javaPath = whereOut
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.toLowerCase().endsWith("java.exe"))
    if (javaPath) return javaPath
  } catch {}
  return "java"
}

export const ensureBackend = async () => {
  debugLog(`ensureBackend begin target=${getBackendBaseUrl()}`)
  // Fast path: already healthy.
  if (await waitHealthy(2500, 500)) {
    debugLog("fast-path healthy, skip spawn")
    return
  }
  const jar = await ensureJar()
  debugLog(`jar resolved: ${jar}`)
  // If unhealthy but stale backend processes exist, clear them before respawn.
  const stalePids = findStaleBackendPids(jar)
  const portOwnerPids = findPortOwnerPids(REQUESTED_PORT)
  const cleanupPids = [...new Set([...stalePids, ...portOwnerPids])]
  if (cleanupPids.length > 0) {
    debugLog(`cleanup pids before spawn: ${cleanupPids.join(",")}`)
    killPids(cleanupPids)
    await sleep(1200)
    if (await waitHealthy(2500, 500)) {
      debugLog("became healthy after cleanup")
      return
    }
  }

  // 关键：在启动后端进程之前，必须删除残留的旧 .backend-port 文件
  // 否则轮询时可能瞬间读到上次运行的旧端口，并将其永远缓存到全局 actualPort 中！
  const cwdDir = app && app.isPackaged ? join(process.resourcesPath, "backend") : join(process.cwd(), "../reader-backend")
  try {
     const portFile = join(cwdDir, ".backend-port")
     if (existsSync(portFile)) {
         require("fs").unlinkSync(portFile)
         debugLog(`deleted stale port file`)
     }
  } catch (e) {
      debugLog(`failed to delete staled port file: ${String(e)}`)
  }

  // 打包模式：使用用户数据目录下的 storage；开发模式：使用项目相对路径
  const storagePath = (app && app.isPackaged)
    ? join(app.getPath("userData"), "storage")
    : join(process.cwd(), "..", "..", "storage")
  const storageArg = existsSync(storagePath) ? [`-Dreader.app.storagePath=${storagePath}`] : []
  const jvmArgs = [
    "--add-opens",
    "java.base/java.io=ALL-UNNAMED",
    "-Djava.net.preferIPv4Stack=true",
    "-Djdk.net.usePlainSocketImpl=true",
    "-Xms64m",
    "-Xmx256m",
    "-XX:+UseG1GC",
    "-XX:MaxGCPauseMillis=200"
  ]
  const isPackaged = Boolean(app && app.isPackaged)
  const javaCmd = resolveJavaCmd()
  const args = [...jvmArgs, ...storageArg, "-jar", jar, `--reader.server.port=${REQUESTED_PORT}`]
  const stdio: StdioOptions = isPackaged ? ["ignore", "pipe", "pipe"] : "inherit"
  debugLog(`spawn backend: cmd=${javaCmd} cwd=${cwdDir} args=${JSON.stringify(args)}`)

  const spawnOnce = (cmd: string) =>
    spawn(cmd, args, {
      cwd: cwdDir,
      stdio,
      shell: false,
      windowsHide: true
    })

  const attachLog = (proc: ReturnType<typeof spawn>) => {
    if (!isPackaged) return
    if (!proc.stdout || !proc.stderr) return
    const logPath = join(app.getPath("userData"), "backend.log")
    const stream = createWriteStream(logPath, { flags: "a" })
    proc.stdout.pipe(stream)
    proc.stderr.pipe(stream)
    proc.on("close", () => {
      stream.end()
    })
  }

  let proc = spawnOnce(javaCmd)
  child = proc
  attachLog(proc)
  let exited = false
  let exitInfo = "unknown"

  proc.on("exit", (code, signal) => {
    exited = true
    exitInfo = `code=${String(code)} signal=${String(signal)}`
    debugLog(`backend process exit ${exitInfo}`)
  })

  proc.on("error", (err) => {
    debugLog(`backend spawn error with cmd=${javaCmd}: ${String(err)}`)
  })

// Primary startup window.
  if (await waitHealthy(30000, 1000, cwdDir)) return

  // If process already exited, fail fast with explicit reason.
  if (exited) {
    throw new Error(`backend process exited before healthy (${exitInfo})`)
  }

  // Extra grace window for cold machines / slow disks / AV scans.
  if (await waitHealthy(45000, 1500, cwdDir)) return

  debugLog("backend still unhealthy after 75s")
  throw new Error("backend not healthy after 75s")
}

export const stopBackend = async () => {
  if (child && !child.killed) {
    child.kill()
    await sleep(300)
    child = null
  }
}
