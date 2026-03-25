import { spawn } from "child_process"
import type { StdioOptions } from "child_process"
import { join } from "path"
import { readdirSync, existsSync, createWriteStream } from "fs"
import { app } from "electron"

const PORT = 43967
let child: ReturnType<typeof spawn> | null = null

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const health = async () => {
  try {
    const controller = new AbortController()
    const id = setTimeout(() => controller.abort(), 3000)
    const res = await fetch(`http://localhost:${PORT}/health`, { signal: controller.signal })
    clearTimeout(id)
    return res.ok
  } catch {
    return false
  }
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

export const ensureBackend = async () => {
  if (await health()) return
  const jar = await ensureJar()
  const storagePath = join(process.cwd(), "..", "..", "storage")
  const storageArg = existsSync(storagePath) ? [`-Dreader.app.storagePath=${storagePath}`] : []
  const jvmArgs = [
    "--add-opens",
    "java.base/java.io=ALL-UNNAMED",
    "-Xms64m",
    "-Xmx256m",
    "-XX:+UseG1GC",
    "-XX:MaxGCPauseMillis=200"
  ]
  const cwdDir = app && app.isPackaged ? join(process.resourcesPath, "backend") : join(process.cwd(), "../reader-backend")
  const isPackaged = Boolean(app && app.isPackaged)
  const javaCmd = process.platform === "win32" && isPackaged ? "javaw" : "java"
  const args = [...jvmArgs, ...storageArg, "-jar", jar, `--reader.server.port=${PORT}`]
  const stdio: StdioOptions = isPackaged ? ["ignore", "pipe", "pipe"] : "inherit"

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

  proc.on("error", () => {
    if (javaCmd !== "javaw") return
    const next = spawnOnce("java")
    child = next
    proc = next
    attachLog(next)
  })

  for (let i = 0; i < 20; i++) {
    if (await health()) return
    await sleep(500)
  }
  throw new Error("backend not healthy")
}

export const stopBackend = async () => {
  if (child && !child.killed) {
    child.kill()
    await sleep(300)
    child = null
  }
}
