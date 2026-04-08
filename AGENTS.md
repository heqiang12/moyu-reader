# AGENTS.md - Moyu Reader Project Guidelines

This document provides guidance for AI coding agents working in this repository.

## Project Overview

Moyu Reader is a desktop reading application with:
- **Frontend**: Electron + Vite + React + TypeScript (`moyu-reader/reader-desktop`)
- **Backend**: Kotlin + Spring Boot + Vert.x (`moyu-reader/reader-backend`)

---

## Build/Lint/Test Commands

### Frontend (reader-desktop)
```bash
cd moyu-reader/reader-desktop
npm run dev          # Development server
npm run typecheck    # TypeScript validation (no ESLint)
npm run build        # Production build
npm run dist         # Build + package distributable
```

### Backend (reader-backend)
```bash
cd moyu-reader/reader-backend
gradlew.bat bootJar  # Build JAR
gradlew.bat test     # Run all tests
gradlew.bat test --tests "com.htmake.reader.api.controller.BookControllerTest"  # Single test class
gradlew.bat test --tests "com.htmake.reader.api.controller.BookControllerTest.testMethodName"  # Single test method
```

### Quick Start (Windows)
```bash
start-backend.bat    # Start backend
start-frontend.bat   # Start frontend
```

---

## Code Style Guidelines

### TypeScript/React (Frontend)

**Imports**
```typescript
import { Book, getBookshelf } from "@renderer/api/client"  // Use @renderer alias
import { useEffect, useState, useRef } from "react"
import { app, BrowserWindow, ipcMain } from "electron"     // Node imports in main/preload
```

**Naming**
- Components: PascalCase (`App.tsx`, `ShortcutInput.tsx`)
- Functions: camelCase (`handleSearch`, `loadBookshelf`)
- Types: PascalCase (`type Book`, `type ReadingCursor`)
- Optional properties: `coverUrl?: string`

**Function Style**
```typescript
const handleSearch = () => { ... }              // Arrow functions with const
const loadBookshelf = async () => { ... }       // Async/await
getBookshelf().then(setBooks).catch(console.error)  // Promise chains
.catch(() => {})                                // Silent catch for non-critical
```

**React Patterns**
```typescript
const [books, setBooks] = useState<Book[]>([])
useEffect(() => {
  const handler = () => { ... }
  window.addEventListener("event", handler)
  return () => window.removeEventListener("event", handler)
}, [dependency])
```

**Error Handling**
```typescript
catch (e: any) {
  const message = e instanceof Error ? e.message : String(e)
  setError(message)
}
if (!json.isSuccess) throw new Error(json.errorMsg || "请求失败")
```

**Styling**: Single CSS file (`App.css`) + inline styles for dynamic values

### Kotlin (Backend)

**Logging**
```kotlin
private val logger = KotlinLogging.logger {}
logger.info { "message" }
logger.error { "error: ${e.message}" }
```

**Class Style**
```kotlin
class BookController(coroutineContext: CoroutineContext) : BaseController(coroutineContext) {
    private var webClient: WebClient
    init { webClient = SpringContextUtils.getBean("webClient", WebClient::class.java) }
}
```

**Coroutines**: Use Vert.x coroutine support (`launch`, `async`, `withContext`)

---

## Architecture Notes

### Electron Process Model
- **Main**: `src/main/main.ts` - Window management, IPC, backend lifecycle
- **Preload**: `src/preload/preload.ts` - Context bridge for secure IPC
- **Renderer**: `src/renderer/src/` - React UI

### IPC Pattern
```typescript
// Main: ipcMain.handle("channel", handler)
// Preload: contextBridge.exposeInMainWorld("namespace", { method: () => ipcRenderer.invoke("channel") })
// Renderer: await window.namespace.method()
```

### API Response Format
```json
{ "isSuccess": true, "errorMsg": "", "data": <actual data> }
```
All endpoints under `/reader3` prefix. Backend port: 43967.

---

## Key Files

```
moyu-reader/
├── reader-desktop/src/
│   ├── main/main.ts              # Electron main process
│   ├── preload/preload.ts        # IPC context bridge
│   └── renderer/src/
│       ├── api/client.ts         # Typed API client
│       ├── App.tsx               # Main React component
│       └── App.css               # Styles
├── reader-backend/src/main/java/
│   ├── com/htmake/reader/api/controller/  # HTTP handlers
│   └── io/legado/app/data/entities/       # Book/Source models
└── API_DOCUMENTATION.md          # Complete API reference
```

---

## Notes for AI Agents

1. **No ESLint**: Use `npm run typecheck` for validation
2. **Chinese comments**: Preserve when editing
3. **IPC types**: Update preload and `global.d.ts` when adding channels
4. **Security**: Use `contextIsolation: true`, preload scripts for IPC
5. **State**: React useState/useRef only, no global state library
6. **Cache**: `contentCacheRef` is Map with LRU eviction (max 40 entries)