import { spawn } from "child_process"
import { join } from "path"
import { readdirSync, existsSync } from "fs"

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
  child = spawn(
    "java",
    ["--add-opens", "java.base/java.io=ALL-UNNAMED", ...storageArg, "-jar", jar, `--reader.server.port=${PORT}`],
    {
    cwd: join(process.cwd(), "../reader-backend"),
    stdio: "inherit",
    shell: true
    }
  )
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
