import { useEffect, useLayoutEffect, useRef, useState } from "react"
import {
  health,
  getBookshelf,
  getChapterList,
  getBookContent,
  saveBookProgress,
  searchBook,
  searchBookSSE,
  getAvailableBookSource,
  changeBookSource,
  saveBookSources,
  getBookSources,
  saveBookSource,
  deleteBookSource,
  deleteBookSources,
  deleteAllBookSources,
  deleteBook,
  saveBook,
  Book,
  BookChapter,
  SearchBook,
  BookSource
} from "./api/client"
import "./App.css"

type ReadingCursor = {
  bookUrl: string
  origin: string
  chapterIndex: number
  progress?: number
}

const mapKey = (e: React.KeyboardEvent) => {
  e.preventDefault()
  e.stopPropagation()
  
  const keys: string[] = []
  if (e.ctrlKey) keys.push("Control")
  if (e.metaKey) keys.push("Meta")
  if (e.altKey) keys.push("Alt")
  if (e.shiftKey) keys.push("Shift")
  
  let key = e.key
  if (key === "Control" || key === "Alt" || key === "Shift" || key === "Meta") {
     return keys.join("+")
  }
  
  if (key === "ArrowUp") key = "Up"
  else if (key === "ArrowDown") key = "Down"
  else if (key === "ArrowLeft") key = "Left"
  else if (key === "ArrowRight") key = "Right"
  else if (key === " ") key = "Space"
  else if (key.length === 1) key = key.toUpperCase()
  
  keys.push(key)
  return keys.join("+")
}

const ShortcutInput = ({ value, onChange }: { value: string, onChange: (v: string) => void }) => {
  const [focussed, setFocussed] = useState(false)
  return (
    <div className="shortcut-input-wrapper" style={{display: 'flex', gap: 8, alignItems: 'center', flex: 1}}>
       <input 
          type="text" 
          readOnly 
          value={focussed ? "请按键..." : (value || "未设置")} 
          onFocus={() => setFocussed(true)}
          onBlur={() => setFocussed(false)}
          onKeyDown={(e) => {
             const k = mapKey(e)
             if (k && !k.endsWith("+") && k !== "Control" && k !== "Alt" && k !== "Shift") {
                 onChange(k)
                 e.currentTarget.blur()
             }
          }}
          className="form-input"
          style={{flex: 1, textAlign: 'center', cursor: 'pointer', background: focussed ? '#e2e8f0' : undefined, color: focussed ? '#334155' : undefined}}
       />
       {value && <button className="btn small secondary" onClick={() => onChange("")} title="清除" style={{padding: '0 8px'}}>×</button>}
    </div>
  )
}

const App = () => {
  const [backendReady, setBackendReady] = useState<boolean | null>(null)
  const [books, setBooks] = useState<Book[]>([])
  const [chapters, setChapters] = useState<BookChapter[]>([])
  
  const [viewMode, setViewMode] = useState<"bookshelf" | "discovery" | "detail" | "reading" | "source" | "settings">("bookshelf")
  const [previousView, setPreviousView] = useState<"bookshelf" | "discovery">("bookshelf")
  const [readingReturnView, setReadingReturnView] = useState<"bookshelf" | "detail" | "discovery" | null>(null)
  
  const [activeBook, setActiveBook] = useState<Book | SearchBook | null>(null)
  const [activeChapterIndex, setActiveChapterIndex] = useState<number | null>(null)
  const [readingCursor, setReadingCursor] = useState<ReadingCursor | null>(null)
  
  // 详情页专用状态
  const [detailChapters, setDetailChapters] = useState<BookChapter[]>([])
  const [detailLoading, setDetailLoading] = useState(false)

  const [content, setContent] = useState("")
  const [contentLoading, setContentLoading] = useState(false)
  const [contentError, setContentError] = useState("")
  const contentCacheRef = useRef<Map<string, string>>(new Map())
  const lastProgressKeyRef = useRef<string>("")
  const maxCacheSize = 40
  const [stealthLineIndex, setStealthLineIndex] = useState(0)
  const [stealthVisible, setStealthVisible] = useState(false)
  const [stealthDragging, setStealthDragging] = useState(false)
  const pendingStealthIndexRef = useRef<"last" | "first" | null>(null)
  const stealthLineIndexRef = useRef(0)
  const stealthBoundsTimerRef = useRef<number | null>(null)
  const stealthDraggingRef = useRef(false)
  const stealthDragCleanupRef = useRef<(() => void) | null>(null)
  const availableSourcesRequestRef = useRef(0)
  const stealthHoverRef = useRef(false)
  const stealthBoundariesRef = useRef<Array<{ start: number; end: number }>>([])
  const [stealthSettings, setStealthSettings] = useState({
    width: 480,
    height: 80,
    fontSize: 20,
    lineChars: 80,
    background: "#0F172A",
    backgroundOpacity: 0.45,
    textColor: "#f8fafc",
    textOpacity: 1
  })

  // 关闭行为管理
  const [closeAction, setGlobalCloseAction] = useState<'ask' | 'exit' | 'hide'>('ask')
  const [showCloseDialog, setShowCloseDialog] = useState(false)
  const [rememberClose, setRememberClose] = useState(false)
  const [shortcuts, setShortcuts] = useState({
    boss: "Control+Alt+M",
    next: "Control+Alt+Right",
    prev: "Control+Alt+Left",
    opacityUp: "Control+Alt+Up",
    opacityDown: "Control+Alt+Down"
  })

  const handleConfirmClose = (action: 'exit' | 'hide') => {
    if ((window as any).app?.confirmClose) {
      (window as any).app.confirmClose(action, rememberClose)
    }
    setShowCloseDialog(false)
  }
  
  const [searchKey, setSearchKey] = useState("")
  const [searchResults, setSearchResults] = useState<SearchBook[]>([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState("")
  const [savingBookUrl, setSavingBookUrl] = useState("")
  
  const [bookSourceText, setBookSourceText] = useState("")
  const [importUrl, setImportUrl] = useState("")
  const [bookSourceStatus, setBookSourceStatus] = useState<"idle" | "success" | "error">("idle")
  const [bookSourceMessage, setBookSourceMessage] = useState("")
  const [bookSources, setBookSources] = useState<BookSource[]>([])
  const [selectedSources, setSelectedSources] = useState<string[]>([])
  const [bookSourceLoading, setBookSourceLoading] = useState(false)
  const [bookSourceError, setBookSourceError] = useState("")
  const [deletingSourceUrl, setDeletingSourceUrl] = useState("")
  const [theme, setTheme] = useState<"light" | "sepia" | "dark">("light")
  const [actualPort, setActualPort] = useState<string>("46667")
  const [fontSize, setFontSize] = useState(18)
  const [showToc, setShowToc] = useState(false)
  const [readingSourceLoading, setReadingSourceLoading] = useState(false)
  const readerBodyRef = useRef<HTMLDivElement | null>(null)
  const suppressScrollResetRef = useRef(false)

  // 模态框状态
  const [modalConfig, setModalConfig] = useState<{
        open: boolean;
        title: string;
        content: React.ReactNode;
        type: 'confirm' | 'alert';
        onConfirm?: () => void;
  }>({ open: false, title: "", content: "", type: "alert" })

  // Toast 状态
  const [toast, setToast] = useState<{show: boolean, message: string}>({show: false, message: ""})

  const showToast = (msg: string) => {
      setToast({ show: true, message: msg })
      setTimeout(() => setToast({ show: false, message: "" }), 3000)
  }

  const isStealthMode = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("mode") === "stealth"

  const clampAlpha = (value: number) => Math.max(0, Math.min(1, value))

  const normalizeColor = (color: string, alpha?: number, fallback = "rgba(15, 23, 42, 0.45)") => {
    const raw = (color || "").trim()
    if (!raw) return fallback
    const hex = raw.startsWith("#") ? raw.slice(1) : ""
    if (hex) {
      const expand = (s: string) => s.length === 1 ? `${s}${s}` : s
      let r = ""
      let g = ""
      let b = ""
      let a = "ff"
      if (hex.length === 3 || hex.length === 4) {
        r = expand(hex[0])
        g = expand(hex[1])
        b = expand(hex[2])
        if (hex.length === 4) a = expand(hex[3])
      } else if (hex.length === 6 || hex.length === 8) {
        r = hex.slice(0, 2)
        g = hex.slice(2, 4)
        b = hex.slice(4, 6)
        if (hex.length === 8) a = hex.slice(6, 8)
      } else {
        return fallback
      }
      const aValue = alpha !== undefined ? clampAlpha(alpha) : parseInt(a, 16) / 255
      return `rgba(${parseInt(r, 16)}, ${parseInt(g, 16)}, ${parseInt(b, 16)}, ${clampAlpha(aValue)})`
    }
    const rgbMatch = raw.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+)\s*)?\)$/i)
    if (rgbMatch) {
      const r = Number(rgbMatch[1])
      const g = Number(rgbMatch[2])
      const b = Number(rgbMatch[3])
      const aValue = alpha !== undefined ? clampAlpha(alpha) : (rgbMatch[4] ? clampAlpha(Number(rgbMatch[4])) : 1)
      return `rgba(${r}, ${g}, ${b}, ${aValue})`
    }
    if (alpha !== undefined) return fallback
    return raw
  }

  const normalizeStealthSettings = (raw: any) => {
    const next = { ...(raw || {}) }
    
    // 迁移旧的背景设置
    if (typeof next.background === "string") {
      const bg = next.background.trim()
      // 如果是 rgba 格式，尝试提取透明度
      if (bg.startsWith("rgba")) {
        const match = bg.match(/rgba?\(.+,\s*([\d.]+)\)/)
        if (match) {
          next.backgroundOpacity = parseFloat(match[1])
          // 尝试提取 RGB 部分转为 Hex 或 RGB，简单起见重置为默认深色，因为从 rgba 字符串还原 rgb 比较繁琐且原来的值通常是默认值
          // 为了更好的体验，如果原来的颜色是默认的 rgba(15, 23, 42, 0.45)，我们设为 #0F172A
          if (bg.includes("15, 23, 42") || bg.includes("15,23,42")) {
             next.background = "#0F172A"
          } else {
             // 无法解析出纯色，为了避免错误，重置为默认
             next.background = "#0F172A"
          }
        } else {
           // 可能是 rgb，默认为 1
           next.backgroundOpacity = 1
        }
      } else if (!next.background.startsWith("#")) {
         // 其他格式暂不支持，重置
         next.background = "#0F172A"
         next.backgroundOpacity = 0.45
      }
    }
    
    if (next.backgroundOpacity === undefined) next.backgroundOpacity = 0.45
    if ("opacity" in next) delete next.opacity
    
    return next
  }

  const computeStealthBoundaries = (text: string, maxChars: number) => {
    const boundaries: Array<{ start: number; end: number }> = []
    let start = 0
    let lastBreakPos = -1
    const isPunct = (ch: string) => "，,。！？!?；;：:、".includes(ch)
    let len = 0
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]
      len++
      if (isPunct(ch)) lastBreakPos = i + 1
      const softBreak = isPunct(ch) && len >= Math.max(6, Math.floor(maxChars * 0.5))
      if (len >= maxChars || softBreak) {
        if (lastBreakPos > 0 && len >= maxChars) {
          const headEnd = lastBreakPos
          if (headEnd > start) boundaries.push({ start, end: headEnd })
          start = headEnd
        } else {
          boundaries.push({ start, end: i + 1 })
          start = i + 1
        }
        lastBreakPos = -1
        len = 0
      }
    }
    if (start < text.length) boundaries.push({ start, end: text.length })
    return boundaries
  }

  const showAlert = (title: string, msg: string) => {
      setModalConfig({
          open: true,
          title,
          content: msg,
          type: "alert",
          onConfirm: () => setModalConfig(prev => ({...prev, open: false}))
      })
  }

  const confirmAction = (title: string, msg: string, action: () => void) => {
      setModalConfig({
          open: true,
          title,
          content: msg,
          type: "confirm",
          onConfirm: () => {
              action()
              setModalConfig(prev => ({...prev, open: false}))
          }
      })
  }

  // 初始化检查（轮询重试，直到后端就绪）
  useEffect(() => {
    let cancelled = false
    let retries = 0
    const checkHealth = async () => {
      // 1. 先验证可用性
      const ok = await health()
      if (cancelled) return
      setBackendReady(ok)

      if (ok) {
          // 2. 如果可用了，就去拉一次真实端口，用于 UI 显示
          try {
             const url = await (window as any).backend?.getBaseUrl?.()
             if (url) setActualPort(url.split(":").at(-1) || "46667")
          } catch {}
      }

      if (!ok && retries < 30) {
        retries++
        setTimeout(checkHealth, 3000) // 每 3 秒重试，最多 30 次（约 90 秒）
      }
    }
    checkHealth()
    loadBookshelf()

    const appApi = (window as any).app
    if (appApi?.getShortcuts) {
      appApi.getShortcuts().then((s: any) => setShortcuts((prev: any) => ({ ...prev, ...s })))
    }
    if (appApi?.getCloseAction) {
      appApi.getCloseAction().then(setGlobalCloseAction)
    }
    if (appApi?.onRequestClose) {
      appApi.onRequestClose(() => {
        console.log("Renderer received close request")
        setShowCloseDialog(true)
      })
    }
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    try {
      const raw = localStorage.getItem("moyu:stealthSettings")
      if (raw) {
        const parsed = normalizeStealthSettings(JSON.parse(raw))
        setStealthSettings((prev) => ({
          ...prev,
          ...parsed
        }))
      }
    } catch {}
  }, [])

  useEffect(() => {
    const handler = (event: StorageEvent) => {
      if (event.key !== "moyu:stealthSettings" || !event.newValue) return
      try {
        const parsed = normalizeStealthSettings(JSON.parse(event.newValue))
        setStealthSettings((prev) => ({
          ...prev,
          ...parsed
        }))
      } catch {}
    }
    window.addEventListener("storage", handler)
    return () => window.removeEventListener("storage", handler)
  }, [])

  useEffect(() => {
    if (!isStealthMode) return
    setViewMode("reading")
    document.body.style.background = "transparent"
  }, [isStealthMode])

  useEffect(() => {
    if (!isStealthMode) return
    if (!readingCursor) return
    const appApi = (window as any).app
    if (!appApi || !appApi.updateReadingCursor) return
    appApi.updateReadingCursor(readingCursor)
  }, [isStealthMode, readingCursor])

  useEffect(() => {
    if (!isStealthMode) return
    const stealthApi = (window as any).stealth
    if (!stealthApi || !stealthApi.onInitCursor) return
    const off = stealthApi.onInitCursor((cursor: ReadingCursor) => {
      if (!cursor) return
      setContentLoading(true)
      setContentError("")
      setContent("")
      setChapters([])
      setDetailChapters([])
      setReadingCursor(cursor)
      setActiveChapterIndex(cursor.chapterIndex)
      setActiveBook(prev => {
        if (prev && prev.bookUrl === cursor.bookUrl) return prev
        const fromShelf = books.find(b => b.bookUrl === cursor.bookUrl)
        if (fromShelf) return { ...fromShelf, origin: cursor.origin } as any
        return {
          ...(prev || {}),
          bookUrl: cursor.bookUrl,
          origin: cursor.origin
        } as any
      })
      getChapterList(cursor.bookUrl, cursor.origin)
        .then((list) => {
          setDetailChapters(list)
          setChapters(list)
        })
        .catch((e: any) => {
          const message = e instanceof Error ? e.message : String(e)
          setContentError(message)
          setContent(`获取目录失败：${message}`)
          setContentLoading(false)
        })
    })
    return off
  }, [isStealthMode, books])

  useEffect(() => {
    if (viewMode !== "reading") return
    if (!activeBook) return
    if (activeChapterIndex === null) return
    const origin = (activeBook as SearchBook).origin || ""
    setReadingCursor(prev => {
      if (prev && prev.bookUrl === activeBook.bookUrl && prev.origin === origin && prev.chapterIndex === activeChapterIndex) {
        return prev
      }
      return {
        bookUrl: activeBook.bookUrl,
        origin,
        chapterIndex: activeChapterIndex
      }
    })
  }, [viewMode, activeBook, activeChapterIndex])

  useLayoutEffect(() => {
    if (viewMode !== "reading") return
    if (!readingCursor) return
    const progress = readingCursor.progress
    if (progress === undefined) return
    const body = readerBodyRef.current
    if (!body) return
    const maxScroll = body.scrollHeight - body.clientHeight
    if (maxScroll <= 0) return
    const target = Math.max(0, Math.min(maxScroll, Math.round(maxScroll * progress)))
    body.scrollTop = target
  }, [viewMode, content, readingCursor?.progress])

  useLayoutEffect(() => {
    if (viewMode !== "reading") return
    if (isStealthMode) return
    if (readingCursor?.progress !== undefined) return
    const body = readerBodyRef.current
    if (!body) return
    if (suppressScrollResetRef.current) {
      suppressScrollResetRef.current = false
      return
    }
    body.scrollTop = 0
  }, [viewMode, activeBook?.bookUrl, activeChapterIndex, isStealthMode, readingCursor?.progress])

  useEffect(() => {
    if (isStealthMode) return
    const appApi = (window as any).app
    if (!appApi || !appApi.onInitReadingCursor) return
    const off = appApi.onInitReadingCursor((cursor: ReadingCursor) => {
      if (!cursor) return
      suppressScrollResetRef.current = true
      setReadingCursor(cursor)
      const book = books.find(b => b.bookUrl === cursor.bookUrl)
      if (!book) return
      setActiveBook(book)
      setActiveChapterIndex(cursor.chapterIndex)
      setViewMode("reading")
    })
    return off
  }, [books, isStealthMode])

  const loadBookshelf = () => {
    getBookshelf().then(setBooks).catch(console.error)
  }

  useEffect(() => {
    if (!isStealthMode) return
    if (activeBook || books.length === 0) return
    let saved: { bookUrl: string; chapterIndex: number } | null = null
    try {
      saved = JSON.parse(localStorage.getItem("moyu:lastReading") || "null")
    } catch {
      saved = null
    }
    const target = books.find(b => b.bookUrl === saved?.bookUrl) || books[0]
    if (!target) return
    const targetIndex = saved?.chapterIndex ?? Math.max(target.durChapterIndex || 0, 0)
    setActiveBook(target)
    setActiveChapterIndex(targetIndex)
    getChapterList(target.bookUrl, target.origin).then(setChapters).catch(() => {})
  }, [isStealthMode, books, activeBook])

  useEffect(() => {
    try {
      localStorage.setItem("moyu:stealthSettings", JSON.stringify(stealthSettings))
    } catch {}
    const stealthApi = (window as any).stealth
    if (!stealthApi?.setBounds) return
    if (stealthBoundsTimerRef.current !== null) {
      window.clearTimeout(stealthBoundsTimerRef.current)
    }
    stealthBoundsTimerRef.current = window.setTimeout(() => {
      stealthApi.setBounds({ width: stealthSettings.width, height: stealthSettings.height })
    }, 120)
  }, [stealthSettings])

  const loadBookSources = () => {
    setBookSourceLoading(true)
    getBookSources()
      .then(setBookSources)
      .catch((e) => setBookSourceError(e.message))
      .finally(() => setBookSourceLoading(false))
  }

  // 监听导航切换
  useEffect(() => {
    if (viewMode === "source") loadBookSources()
  }, [viewMode])

  // 进入详情页


  const handleStartReading = (book: Book | SearchBook, chapterIndex: number) => {
    if (viewMode === "detail") {
      setReadingReturnView("detail")
    } else if (viewMode === "bookshelf" || viewMode === "discovery") {
      setReadingReturnView(viewMode)
    } else {
      setReadingReturnView(null)
    }
    const startIndex = "durChapterIndex" in book && book.durChapterIndex > 0 && chapterIndex === 0
      ? book.durChapterIndex
      : chapterIndex
    setActiveBook(book)
    setActiveChapterIndex(startIndex)
    setChapters(detailChapters.length > 0 ? detailChapters : []) // 如果从详情页进，复用目录
    setViewMode("reading")
    
    // 如果没有目录，重新拉取（针对直接从书架进的情况）
    if (detailChapters.length === 0) {
      const sourceUrl = (book as SearchBook).origin
      getChapterList(book.bookUrl, sourceUrl).then(setChapters)
    }
  }

  const handleExitReading = () => {
    if (readingReturnView) {
      setViewMode(readingReturnView)
    } else {
      setViewMode("bookshelf")
    }
  }

  // 加载章节内容
  useEffect(() => {
    if (viewMode !== "reading" || !activeBook || activeChapterIndex === null) return
    
    // 确保有章节列表
    const currentChapters = chapters.length > 0 ? chapters : detailChapters
    if (currentChapters.length === 0) return

    const chapter = currentChapters.find(c => c.index === activeChapterIndex)
    if (!chapter) return

    const sourceUrl = activeBook.origin
    const cacheKey = `${activeBook.bookUrl}::${chapter.index}::${sourceUrl}`
    const progressKey = `${activeBook.bookUrl}::${chapter.index}`
    const cacheStore = contentCacheRef.current
    const isInShelf = books.some(b => b.bookUrl === activeBook.bookUrl)
    const updateProgress = () => {
      if (!isInShelf) return
      if (lastProgressKeyRef.current === progressKey) return
      lastProgressKeyRef.current = progressKey
      const currentBook = books.find(b => b.bookUrl === activeBook.bookUrl)
      if (!currentBook || currentBook.durChapterIndex !== chapter.index || currentBook.durChapterTitle !== chapter.title) {
        setBooks(prev => prev.map(b => b.bookUrl === activeBook.bookUrl ? {
          ...b,
          durChapterIndex: chapter.index,
          durChapterTitle: chapter.title
        } : b))
      }
      try {
        localStorage.setItem("moyu:lastReading", JSON.stringify({ bookUrl: activeBook.bookUrl, chapterIndex: chapter.index }))
      } catch {}
      saveBookProgress({ bookUrl: activeBook.bookUrl, index: chapter.index }).catch(() => {})
    }
    const touchCache = (key: string, value: string) => {
      if (cacheStore.has(key)) cacheStore.delete(key)
      cacheStore.set(key, value)
      if (cacheStore.size > maxCacheSize) {
        const oldestKey = cacheStore.keys().next().value
        if (oldestKey !== undefined) {
          cacheStore.delete(oldestKey)
        }
      }
    }
    const prefetchChapter = (targetIndex: number) => {
      const target = currentChapters.find(c => c.index === targetIndex)
      if (!target) return
      const targetKey = `${activeBook.bookUrl}::${target.index}::${sourceUrl}`
      if (cacheStore.has(targetKey)) return
      getBookContent({
        bookUrl: activeBook.bookUrl,
        chapterUrl: target.url,
        index: target.index,
        cache: 1,
        bookSourceUrl: sourceUrl
      })
        .then((text) => {
          touchCache(targetKey, text)
        })
        .catch(() => {})
    }

    if (cacheStore.has(cacheKey)) {
      const cached = cacheStore.get(cacheKey) || ""
      cacheStore.delete(cacheKey)
      cacheStore.set(cacheKey, cached)
      setContent(cached)
      setContentError("")
      setContentLoading(false)
      updateProgress()
      prefetchChapter(chapter.index - 1)
      prefetchChapter(chapter.index + 1)
      return
    }

    setContentLoading(true)
    setContentError("")
    getBookContent({ 
      bookUrl: activeBook.bookUrl, 
      chapterUrl: chapter.url, 
      index: chapter.index,
      bookSourceUrl: sourceUrl 
    })
      .then((text) => {
        setContent(text)
        touchCache(cacheKey, text)
        updateProgress()
        prefetchChapter(chapter.index - 1)
        prefetchChapter(chapter.index + 1)
      })
      .catch((e) => {
        setContentError(e.message)
        setContent(`获取章节内容失败：${e.message}`)
      })
      .finally(() => setContentLoading(false))
  }, [viewMode, activeBook, activeChapterIndex, chapters, detailChapters, books])

  useEffect(() => {
    if (!isStealthMode) return
    const normalized = content.replace(/\r/g, "").replace(/\n+/g, "")
    const baseText = normalized || content
    const boundaries = baseText ? computeStealthBoundaries(baseText, stealthSettings.lineChars) : []
    stealthBoundariesRef.current = boundaries
    const pending = pendingStealthIndexRef.current
    if (pending === "last") {
      const nextIndex = Math.max(boundaries.length - 1, 0)
      setStealthLineIndex(nextIndex)
      stealthLineIndexRef.current = nextIndex
    } else if (pending === "first") {
      setStealthLineIndex(0)
      stealthLineIndexRef.current = 0
    } else {
      const progress = readingCursor?.progress
      if (typeof progress === "number" && boundaries.length > 0) {
        const idx = Math.max(0, Math.min(boundaries.length - 1, Math.round(progress * (boundaries.length - 1))))
        setStealthLineIndex(idx)
        stealthLineIndexRef.current = idx
      } else {
        setStealthLineIndex(0)
        stealthLineIndexRef.current = 0
      }
    }
    pendingStealthIndexRef.current = null
  }, [content, isStealthMode, stealthSettings.lineChars])

  const handleStealthNext = () => {
    const total = stealthBoundariesRef.current.length
    if (stealthLineIndexRef.current < total - 1) {
      const next = stealthLineIndexRef.current + 1
      stealthLineIndexRef.current = next
      setStealthLineIndex(next)
      if (isStealthMode && readingCursor) {
        const progress = total > 1 ? next / (total - 1) : 0
        setReadingCursor(prev => prev ? { ...prev, progress } : prev)
      }
      return
    }
    setActiveChapterIndex(i => (i ?? 0) + 1)
    pendingStealthIndexRef.current = "first"
  }

  const handleStealthPrev = () => {
    const total = stealthBoundariesRef.current.length
    if (stealthLineIndexRef.current > 0) {
      const next = stealthLineIndexRef.current - 1
      stealthLineIndexRef.current = next
      setStealthLineIndex(next)
      if (isStealthMode && readingCursor) {
        const progress = total > 1 ? next / (total - 1) : 0
        setReadingCursor(prev => prev ? { ...prev, progress } : prev)
      }
      return
    }
    if ((activeChapterIndex ?? 0) > 0) {
      setActiveChapterIndex(i => Math.max((i ?? 0) - 1, 0))
      pendingStealthIndexRef.current = "last"
    }
  }

  useEffect(() => {
    if (!isStealthMode) return
    const stealthApi = (window as any).stealth
    if (!stealthApi) return
    stealthApi.onVisible((visible: boolean) => {
      setStealthVisible(visible)
    })
    stealthApi.onNav((direction: "next" | "prev") => {
      if (direction === "next") {
        handleStealthNext()
      } else {
        handleStealthPrev()
      }
    })
    if (stealthApi.state) {
      stealthApi.state().then((visible: boolean) => {
        setStealthVisible(visible)
      })
    }
  }, [isStealthMode])

  useEffect(() => {
     if (viewMode === "reading" && activeBook) {
         const requestId = ++availableSourcesRequestRef.current
         const currentBook = activeBook as SearchBook
         getAvailableBookSource(activeBook.bookUrl)
             .then(list => {
                 if (availableSourcesRequestRef.current !== requestId) return
                 setAvailableSources(mergeBookWithSources(currentBook, list))
              })
             .catch(() => {
                 if (availableSourcesRequestRef.current !== requestId) return
                 setAvailableSources(mergeBookWithSources(currentBook, []))
             })
     }
  }, [viewMode, activeBook?.bookUrl])

  useEffect(() => {
    if (viewMode !== "detail") return
    if (!activeBook) return
    const requestId = ++availableSourcesRequestRef.current
    const currentBook = activeBook as SearchBook
    getAvailableBookSource(activeBook.bookUrl)
      .then(list => {
        if (availableSourcesRequestRef.current !== requestId) return
        setAvailableSources(mergeBookWithSources(currentBook, list))
      })
      .catch(() => {
        if (availableSourcesRequestRef.current !== requestId) return
        setAvailableSources(mergeBookWithSources(currentBook, []))
      })
  }, [viewMode, activeBook?.bookUrl])

  // Ref to hold the close function
  const searchCloseRef = useRef<(() => void) | null>(null)

  const handleSearch = async () => {
    if (!searchKey.trim()) return
    
    if (searchCloseRef.current) {
        searchCloseRef.current()
        searchCloseRef.current = null
    }

    setSearchLoading(true)
    setSearchError("")
    setSearchResults([]) 
    setViewMode("discovery")

    // 先获取最新 baseUrl，确保 SSE 用正确端口
    const baseUrl = await (window as any).backend?.getBaseUrl?.().catch(() => "") || ""

    // Map to store grouped results: key -> { primary: book, sources: [book] }
    const resultMap = new Map<string, SearchBook & { sources?: SearchBook[] }>()

    searchCloseRef.current = searchBookSSE(
        searchKey.trim(),
        (data) => {
            setSearchResults(prev => {
                const nextMap = new Map<string, SearchBook & { sources?: SearchBook[] }>()
                prev.forEach(b => nextMap.set(b.name + "_" + b.author, b))
                
                data.forEach(book => {
                    const key = book.name + "_" + book.author
                    if (nextMap.has(key)) {
                         const existing = nextMap.get(key)!
                         if (!existing.sources) existing.sources = [existing]
                         // Avoid duplicates in sources
                         if (!existing.sources.some(s => s.origin === book.origin)) {
                             existing.sources.push(book)
                         }
                    } else {
                         nextMap.set(key, { ...book, sources: [book] })
                    }
                })
                
                return Array.from(nextMap.values())
            })
        },
        () => {
            setSearchLoading(false)
            searchCloseRef.current = null
        },
        (msg) => {
             setSearchError(msg)
             if (msg.includes("未配置书源")) setViewMode("source")
             setSearchLoading(false)
             searchCloseRef.current = null
        },
        baseUrl
    )
  }

  const handleSaveBook = (book: SearchBook & { sources?: SearchBook[] }) => {
    setSavingBookUrl(book.bookUrl)
    // 优先使用传入的 sources，如果没有则使用当前聚合的 availableSources
    const targetSources = (book.sources && book.sources.length > 0) ? book.sources : availableSources
    
    saveBook(book, targetSources)
      .then((saved) => {
        setBooks(prev => [saved, ...prev])
        showToast(`《${saved.name}》已加入书架`)
      })
      .catch(e => showAlert("加入失败", e.message))
      .finally(() => setSavingBookUrl(""))
  }

  function mergeSources(prev: SearchBook[], next: SearchBook[]) {
    const keyOf = (s: SearchBook) => `${s.origin || ""}||${s.bookUrl || ""}`
    const map = new Map<string, SearchBook>()
    next.forEach((s) => map.set(keyOf(s), s))
    prev.forEach((s) => {
      const k = keyOf(s)
      if (!map.has(k)) map.set(k, s)
    })
    return Array.from(map.values())
  }

  const mergeBookWithSources = (book: SearchBook, list: SearchBook[]) => {
    const fromBook = ((book as SearchBook & { sources?: SearchBook[] }).sources || [])
    return mergeSources(mergeSources([book], fromBook), list)
  }

  const handleStartStealthReadingFromDetail = () => {
    if (!activeBook) return
    const startIndex = detailChapters.length > 0 ? detailChapters[0].index : 0
    handleStartReading(activeBook, startIndex)
    void handleOpenStealth()
  }
  const handleOpenDetail = (book: Book | SearchBook) => {
    // 记录来源，用于返回和左侧菜单高亮
    if (viewMode === "bookshelf" || viewMode === "discovery") {
      setPreviousView(viewMode)
    }
    setActiveBook(book)
    setViewMode("detail")
    setDetailLoading(true)
    setDetailChapters([])
    availableSourcesRequestRef.current += 1
    setAvailableSources(mergeSources([book as SearchBook], []))
    
    // 如果是搜索结果，可能需要传 origin 作为 sourceUrl
    const sourceUrl = (book as SearchBook).origin
    
    getChapterList(book.bookUrl, sourceUrl)
      .then((list) => {
        setDetailChapters(list)
      })
      .catch(console.error)
      .finally(() => setDetailLoading(false))

    // 关键逻辑：填充可用书源
    const searchBook = book as SearchBook & { sources?: SearchBook[] }
    if (searchBook.sources && searchBook.sources.length > 0) {
        availableSourcesRequestRef.current += 1
        setAvailableSources(mergeBookWithSources(book as SearchBook, searchBook.sources || []))
    } else {
        const requestId = ++availableSourcesRequestRef.current
        getAvailableBookSource(book.bookUrl)
            .then(list => {
                if (availableSourcesRequestRef.current !== requestId) return
                setAvailableSources(mergeBookWithSources(book as SearchBook, list))
            })
            .catch(() => {
                if (availableSourcesRequestRef.current !== requestId) return
                setAvailableSources(mergeBookWithSources(book as SearchBook, []))
            })
    }
  }

  const [availableSources, setAvailableSources] = useState<SearchBook[]>([])
  const [sourcesRefreshing, setSourcesRefreshing] = useState(false)
  
  const pickChapterIndexAfterSourceSwitch = (nextChapters: BookChapter[]) => {
      if (nextChapters.length === 0) return null
      const currentList = chapters.length > 0 ? chapters : detailChapters
      const currentChapter = currentList.find((c) => c.index === activeChapterIndex)
      if (currentChapter) {
          const sameTitle = nextChapters.find((c) => c.title === currentChapter.title)
          if (sameTitle) return sameTitle.index
      }
      if (activeChapterIndex !== null) {
          const sameIndex = nextChapters.find((c) => c.index === activeChapterIndex)
          if (sameIndex) return sameIndex.index
      }
      return nextChapters[0].index
  }
  
  const handleSwitchSource = async (targetSource: SearchBook) => {
      if (!activeBook) return
      if (activeBook.bookUrl === targetSource.bookUrl && activeBook.origin === targetSource.origin) return

      try {
          availableSourcesRequestRef.current += 1
          setReadingSourceLoading(true)
          setDetailLoading(true)
          const isSaved = books.some(b => b.bookUrl === activeBook.bookUrl)
          
          if (isSaved) {
              const updatedBook = await changeBookSource(activeBook.bookUrl, targetSource.bookUrl, targetSource.origin)
              setActiveBook(updatedBook)
              setBooks(prev => prev.map(b => b.bookUrl === activeBook.bookUrl ? updatedBook : b))
              showToast("换源成功")
              
              setDetailLoading(true)
              const list = await getChapterList(updatedBook.bookUrl, updatedBook.origin)
              const nextChapterIndex = pickChapterIndexAfterSourceSwitch(list)
              setDetailChapters(list)
              if (viewMode === "reading" && nextChapterIndex !== null) setActiveChapterIndex(nextChapterIndex)
              setAvailableSources((prev) => mergeSources([updatedBook as SearchBook], prev))
              if (viewMode === "reading") setChapters(list) // 关键：如果在阅读中，同步更新阅读目录
              setDetailLoading(false)
          } else {
              setActiveBook(targetSource)
              setDetailLoading(true)
              const list = await getChapterList(targetSource.bookUrl, targetSource.origin)
              const nextChapterIndex = pickChapterIndexAfterSourceSwitch(list)
              setDetailChapters(list)
              if (viewMode === "reading" && nextChapterIndex !== null) setActiveChapterIndex(nextChapterIndex)
              setAvailableSources((prev) => mergeSources([targetSource], prev))
              if (viewMode === "reading") setChapters(list) // 关键：同步更新
              setDetailLoading(false)
          }
      } catch (e: any) {
          showAlert("换源失败", e.message)
      } finally {
          setDetailLoading(false)
          setReadingSourceLoading(false)
      }
  }

  const processSources = (raw: string) => {
    try {
      const trimmed = raw.trim().replace(/^\uFEFF/, "")
      let parsed: unknown = JSON.parse(trimmed)
      if (typeof parsed === "string") {
        parsed = JSON.parse(parsed)
      }
      if (parsed && typeof parsed === "object") {
        const container = parsed as Record<string, unknown>
        parsed = container.bookSource ?? container.bookSources ?? container
      }
      const list = Array.isArray(parsed) ? parsed : [parsed]
      const payload = list.map((item) => {
        if (typeof item === "string") {
          return JSON.parse(item)
        }
        return item
      })

      setBookSourceStatus("idle")
      setBookSourceMessage("正在导入...")
      saveBookSources(payload)
        .then(() => {
          setBookSourceStatus("success")
          setBookSourceMessage(`成功导入 ${payload.length} 条书源`)
          loadBookSources()
          setBookSourceText("")
          setImportUrl("")
        })
        .catch(e => {
          setBookSourceStatus("error")
          setBookSourceMessage(e.message)
        })
    } catch (e: any) {
      setBookSourceStatus("error")
      setBookSourceMessage(`解析失败: ${e.message}`)
    }
  }

  // 书源导入逻辑维持不变...
  const handleImportSources = () => {
    const raw = bookSourceText.trim()
    if (!raw) return
    processSources(raw)
  }

  const handleImportUrl = () => {
    let url = importUrl.trim()
    if (!url) return
    
    setBookSourceStatus("idle")
    setBookSourceMessage("正在获取书源...")

    // 尝试解开 allorigins 代理，如果在桌面端则直接请求原地址
    if ((window as any).backend?.fetchUrl) {
      if (url.includes('api.allorigins.win/raw?url=')) {
        try {
          const searchParams = new URL(url).searchParams
          const targetUrl = searchParams.get('url')
          if (targetUrl) url = targetUrl
        } catch (e) {
          // ignore
        }
      }
    }
    
    const fetchPromise = (window as any).backend?.fetchUrl 
      ? (window as any).backend.fetchUrl(url)
      : fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`).then(res => {
          if (!res.ok) {
            if (res.status === 500 || res.status === 502 || res.status === 522) {
              throw new Error(`代理服务器错误 (${res.status})，请尝试直接在桌面端运行或更换网络`)
            }
            throw new Error(`HTTP error! status: ${res.status}`)
          }
          return res.text()
        })

    fetchPromise
      .then((text: string) => {
        processSources(text)
      })
      .catch((e: any) => {
        setBookSourceStatus("error")
        setBookSourceMessage(`获取失败: ${e.message}`)
      })
  }
  
  const handleDeleteSource = (source: BookSource) => {
      setDeletingSourceUrl(source.bookSourceUrl)
      deleteBookSource(source.bookSourceUrl)
        .then(() => setBookSources(prev => prev.filter(s => s.bookSourceUrl !== source.bookSourceUrl)))
        .catch(e => setBookSourceError(e.message))
        .finally(() => setDeletingSourceUrl(""))
  }

  const handleToggleSource = (source: BookSource) => {
      const nextEnabled = source.enabled === false
      const next = { ...source, enabled: nextEnabled }
      setBookSources((prev) =>
        prev.map((item) => (item.bookSourceUrl === source.bookSourceUrl ? next : item))
      )
      saveBookSource(next).catch((error) => {
        const message = error instanceof Error ? error.message : "更新失败"
        setBookSourceError(message)
        setBookSources((prev) =>
          prev.map((item) => (item.bookSourceUrl === source.bookSourceUrl ? source : item))
        )
      })
  }
  
  const handleDeleteBook = async (e: React.MouseEvent, book: Book | SearchBook) => {
    e.stopPropagation() 
    confirmAction("删除书籍", `确定要删除《${book.name}》吗？此操作无法撤销。`, async () => {
        try {
            await deleteBook(book)
            setBooks(prev => prev.filter(b => b.bookUrl !== book.bookUrl))
            showToast("删除成功")
        } catch (error: any) {
            showAlert("删除失败", error.message)
        }
    })
  }


  const handleOpenStealth = async () => {
    if (!activeBook || activeChapterIndex === null) {
      showAlert("无法打开隐蔽窗口", "当前未处于阅读状态")
      return
    }
    const origin = (activeBook as SearchBook).origin || ""
    let progress: number | undefined
    const body = readerBodyRef.current
    if (body) {
      const maxScroll = body.scrollHeight - body.clientHeight
      if (maxScroll > 0) {
        progress = body.scrollTop / maxScroll
      } else {
        progress = 0
      }
    }
    const cursor: ReadingCursor = {
      bookUrl: activeBook.bookUrl,
      origin,
      chapterIndex: activeChapterIndex,
      progress
    }
    const appApi = (window as any).app
    if (appApi?.openStealth && appApi?.hideMain) {
      setReadingCursor(cursor)
      try {
        await appApi.openStealth(cursor)
        await appApi.hideMain()
        return
      } catch {}
    }
    const stealthApi = (window as any).stealth
    if (stealthApi?.show) {
      await stealthApi.show()
      return
    }
    showAlert("无法打开隐蔽窗口", "当前环境不支持隐蔽窗口")
  }

  const hideStealthWindow = () => {
    ;(window as any).stealth?.hide?.()
  }

  const finishStealthDragging = () => {
    stealthDragCleanupRef.current?.()
    stealthDragCleanupRef.current = null
    if (!stealthDraggingRef.current) return
    stealthDraggingRef.current = false
    setStealthDragging(false)
    if (!stealthHoverRef.current) {
      hideStealthWindow()
    }
  }

  const handleStealthLeave = () => {
    stealthHoverRef.current = false
    if (stealthDraggingRef.current) return
    hideStealthWindow()
  }

  useEffect(() => {
    return () => {
      finishStealthDragging()
    }
  }, [])

  const isReading = viewMode === "reading"
  const normalizedContent = content.replace(/\r/g, "").replace(/\n+/g, "")
  const contentParagraphs = (normalizedContent.match(/[^。！？!?]+[。！？!?]+|[^。！？!?]+$/g) || [])
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)

  if (isStealthMode) {
    const stealthText = (() => {
      if (contentLoading) return "加载中..."
      if (contentError) return contentError
      const boundaries = stealthBoundariesRef.current
      const b = boundaries[stealthLineIndex]
      if (!b) return ""
      const normalized = content.replace(/\r/g, "").replace(/\n+/g, "")
      const baseText = normalized || content
      return baseText.slice(b.start, b.end)
    })()
    const stealthBackground = normalizeColor(stealthSettings.background, stealthSettings.backgroundOpacity, "rgba(15, 23, 42, 0.45)")
    const stealthTextColor = normalizeColor(stealthSettings.textColor, stealthSettings.textOpacity, "rgba(248, 250, 252, 1)")
    return (
      <div
        className={`stealth-root ${stealthVisible ? "visible" : ""} ${stealthDragging ? "dragging" : ""}`}
        style={{ color: stealthTextColor }}
        onMouseEnter={(e) => {
          stealthHoverRef.current = true
          if (stealthDraggingRef.current && e.buttons === 0) {
            finishStealthDragging()
          }
        }}
        onMouseLeave={handleStealthLeave}
        onPointerLeave={handleStealthLeave}
      >
        <div className="stealth-bg" style={{ background: stealthBackground }} />
        <div className="stealth-content">
          <div 
             className="stealth-drag-bar" 
             onMouseDown={(e) => {
                e.preventDefault()
                stealthDragCleanupRef.current?.()
                stealthDragCleanupRef.current = null
                stealthDraggingRef.current = true
                setStealthDragging(true)
                let lastScreenX = e.screenX
                let lastScreenY = e.screenY
               
               const moveHandler = (ev: MouseEvent) => {
                   const dx = ev.screenX - lastScreenX
                   const dy = ev.screenY - lastScreenY
                   if (dx !== 0 || dy !== 0) {
                       (window as any).app?.moveWindow?.({ x: dx, y: dy })
                       lastScreenX = ev.screenX
                       lastScreenY = ev.screenY
                   }
               }
               
                const upHandler = () => {
                    finishStealthDragging()
                }
                const blurHandler = () => {
                    finishStealthDragging()
                }
                
                window.addEventListener('mousemove', moveHandler, true)
                window.addEventListener('mouseup', upHandler, true)
                window.addEventListener('blur', blurHandler)
                stealthDragCleanupRef.current = () => {
                    window.removeEventListener('mousemove', moveHandler, true)
                    window.removeEventListener('mouseup', upHandler, true)
                    window.removeEventListener('blur', blurHandler)
                }
              }}
          />

          <div
            className="stealth-line"
            style={{ fontSize: `${stealthSettings.fontSize}px` }}
            onMouseDown={(e) => {
              e.preventDefault()
              e.stopPropagation()
            }}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              handleStealthNext()
            }}
            onWheel={(e) => {
              e.preventDefault()
              e.stopPropagation()
              e.deltaY > 0 ? handleStealthNext() : handleStealthPrev()
            }}
          >
            {stealthText}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="app" data-theme={theme}>
      {readingSourceLoading && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ alignItems: "center", gap: 16 }}>
            <div className="loader" />
            <div className="modal-header">正在切换书源</div>
          </div>
        </div>
      )}
      {!isReading && (
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-badge" />
            Moyu Reader
          </div>
          <nav className="nav">
            <button 
              className={viewMode === "bookshelf" || (viewMode === "detail" && previousView === "bookshelf") ? "active" : ""} 
              onClick={() => setViewMode("bookshelf")}
            >
              书架
            </button>
            <button 
              className={viewMode === "discovery" || (viewMode === "detail" && previousView === "discovery") ? "active" : ""} 
              onClick={() => setViewMode("discovery")}
            >
              发现
            </button>
            <button className={viewMode === "source" ? "active" : ""} onClick={() => setViewMode("source")}>
              书源
            </button>
            <button className={viewMode === "settings" ? "active" : ""} onClick={() => setViewMode("settings")}>
              设置
            </button>
          </nav>
          <div className="status">
             <div>后端: {backendReady ? `正常 (${actualPort})` : "未就绪"} | 前端: {window.location.port}</div>
          </div>
        </aside>
      )}

      <main className="content">
        {!isReading && (
          <div className="topbar">
            <div style={{display: 'flex', gap: '8px', flex: 1}}>
              <div className="search" style={{flex: 1}}>
                <input
                  placeholder="搜索书名或作者..."
                  value={searchKey}
                  onChange={(e) => setSearchKey(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                />
              </div>
              <button className="btn" onClick={handleSearch} disabled={!searchKey.trim() || searchLoading}>
                 {searchLoading ? "搜索中..." : "搜索"}
              </button>
            </div>
          </div>
        )}

        {viewMode === "bookshelf" && (
          <section className="panel">
            <h3>我的书架</h3>
            {books.length > 0 ? (
              <div className="book-grid">
                {books.map((book) => {
                  const hasProgress = Boolean(book.durChapterTitle) || book.durChapterIndex > 0
                  return (
                  <div
                    key={book.bookUrl}
                    className="book-item"
                    onClick={() => hasProgress ? handleStartReading(book, book.durChapterIndex) : handleOpenDetail(book)}
                  >
                    <div className="book-delete-btn" onClick={(e) => handleDeleteBook(e, book)}>×</div>
                    <div className="book-cover">
                      {book.coverUrl ? <img src={book.coverUrl} /> : <div className="cover-placeholder">{book.name[0]}</div>}
                    </div>
                    <div className="book-info">
                      <div className="book-name">{book.name}</div>
                      <div className="book-author">{book.author}</div>
                    </div>
                  </div>
                )})}
              </div>
            ) : (
              <div className="empty-state">
                  <div className="empty-icon">📚</div>
                  <h3>书架空空如也</h3>
                  <p>您的书架还没有书籍，快去书库挑选心仪的作品吧</p>
                  <button className="btn" onClick={() => setViewMode("discovery")}>去发现好书</button>
              </div>
            )}
          </section>
        )}

        {viewMode === "discovery" && (
          <section className="panel">
            <h3>搜索结果</h3>
            {searchLoading && <div className="chip">搜索中...</div>}
            {searchError && <div className="chip danger">{searchError}</div>}
            {searchResults.length > 0 ? (
              <div className="book-grid">
                {searchResults.map((book) => (
                  <div key={book.bookUrl} className="book-item" onClick={() => handleOpenDetail(book)}>
                    <div className="book-cover">
                       {book.coverUrl ? <img src={book.coverUrl} /> : <div className="cover-placeholder">{book.name[0]}</div>}
                       <div className="book-origin-badge">
                           {(book as any).sources?.length > 1 ? `${(book as any).sources.length}个源` : book.originName || "未知源"}
                       </div>
                    </div>
                    <div className="book-info">
                      <div className="book-name">{book.name}</div>
                      <div className="book-author">{book.author}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : !searchLoading ? (
                <div className="empty-state">
                   <div className="empty-icon">🔭</div>
                   <h3>探索阅读新世界</h3>
                   <p>输入书名或作者，在海量书源中寻找您的下一本读物</p>
                   <div className="search-tags">
                      {["斗破苍穹", "诡秘之主", "凡人修仙传", "三体", "雪中悍刀行", "剑来"].map(k => (
                         <span key={k} className="search-tag" onClick={() => {setSearchKey(k); setTimeout(handleSearch, 0);}}>{k}</span>
                      ))}
                   </div>
                </div>
            ) : null}
          </section>
        )}

        {viewMode === "detail" && activeBook && (
          <section className="panel detail-panel redesign">
            <div className="detail-nav">
              <button className="btn secondary small" onClick={() => setViewMode(previousView)}>
                 ← 返回{previousView === "bookshelf" ? "书架" : "主页"}
              </button>
            </div>
            
            <div className="detail-hero">
                <div className="book-cover large">
                   {activeBook.coverUrl ? <img src={activeBook.coverUrl} /> : <div className="cover-placeholder">{activeBook.name[0]}</div>}
                </div>
                <div className="detail-info-card">
                   <h1 className="detail-title">{activeBook.name}</h1>
                   <div className="detail-meta-row">
                      <span className="detail-author">{activeBook.author}</span>
                      <span className="meta-sep">•</span>
                      <div className="detail-source-chip">
                        <span className="label">当前源:</span>
                        {availableSources.length > 1 ? (
                            <select 
                                className="source-picker"
                                value={activeBook.origin} 
                                onChange={(e) => {
                                    const target = availableSources.find(s => s.origin === e.target.value)
                                    if(target) handleSwitchSource(target)
                                }}
                            >
                                {availableSources.map(s => (
                                    <option key={s.origin} value={s.origin}>{s.originName}</option>
                                ))}
                            </select>
                        ) : (
                            <span className="source-name">{(activeBook as SearchBook).originName || "内置"}</span>
                        )}
                        <button 
                           className="btn-refresh" 
                           title="刷新书源" 
                           onClick={() => {
                               if (sourcesRefreshing) return
                               setSourcesRefreshing(true)
                               const requestId = ++availableSourcesRequestRef.current
                                getAvailableBookSource(activeBook.bookUrl, 1)
                                    .then(list => {
                                       if (availableSourcesRequestRef.current !== requestId) return
                                        setAvailableSources(mergeBookWithSources(activeBook as SearchBook, list))
                                       showToast(`已发现 ${list.length} 个书源`)
                                    })
                                   .catch(e => showAlert("刷新失败", e.message))
                                   .finally(() => setSourcesRefreshing(false))
                           }}
                        >
                           🔄
                        </button>
                      </div>
                   </div>
                   
                   <div className="detail-actions-bar">
                      <button className="btn primary" onClick={() => handleSaveBook(activeBook as SearchBook)}>
                        {books.some(b => b.bookUrl === activeBook.bookUrl) ? "已在书架" : "加入书架"}
                      </button>
                      <button className="btn btn-outline" onClick={() => handleStartReading(activeBook, 0)}>开始阅读</button>
                      <button className="btn btn-outline" onClick={handleStartStealthReadingFromDetail}>隐蔽阅读</button>
                   </div>

                   <div className="detail-description">
                      <h3>内容简介</h3>
                      <p>{(activeBook as any).intro || "正在努力加载书籍简介..."}</p>
                   </div>
                </div>
             </div>

             <div className="detail-toc-section">
                <div className="section-header">
                   <h3>正文目录 <span className="chapter-count">({detailChapters.length})</span></h3>
                </div>
                {detailLoading ? (
                  <div className="detail-loading">
                    <div className="loader"></div>
                    <span>由于目录较多，请耐心等待...</span>
                  </div>
                ) : (
                  <div className="toc-grid-container">
                    {detailChapters.map((c) => (
                      <div key={c.index} className="toc-grid-item" onClick={() => handleStartReading(activeBook, c.index)}>
                        {c.title}
                      </div>
                    ))}
                  </div>
                )}
             </div>
          </section>
        )}
        
        {viewMode === "source" && (
           <section className="panel">
             <h3>书源管理</h3>
             <div className="import-section">
                <div className="import-group">
                    <input 
                      className="url-input" 
                      value={importUrl} 
                      onChange={e => setImportUrl(e.target.value)} 
                      placeholder="输入书源 URL (例如 https://.../shuyuan.json)" 
                    />
                    <button className="btn" onClick={handleImportUrl}>URL 导入</button>
                </div>
                <div className="divider"><span>或</span></div>
                <textarea 
                  className="input-area" 
                  value={bookSourceText} 
                  onChange={e => setBookSourceText(e.target.value)} 
                  placeholder="粘贴书源 JSON 内容..." 
                />
                <div className="actions">
                    <button className="btn secondary" onClick={handleImportSources}>粘贴导入</button>
                    {bookSourceMessage && <div className={`chip ${bookSourceStatus === "error" ? "danger" : ""}`}>{bookSourceMessage}</div>}
                </div>
             </div>
              <div className="search-results-toolbar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                 <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn small secondary" onClick={() => {
                        if (selectedSources.length === bookSources.length) {
                            setSelectedSources([])
                        } else {
                            setSelectedSources(bookSources.map(s => s.bookSourceUrl))
                        }
                    }}>
                        {selectedSources.length === bookSources.length && bookSources.length > 0 ? "取消全选" : "全选"}
                    </button>
                    {selectedSources.length > 0 && (
                        <button className="btn small danger" onClick={() => {
                             confirmAction("批量删除", `确定要删除选中的 ${selectedSources.length} 个书源吗？`, () => {
                                 const targets = bookSources.filter(s => selectedSources.includes(s.bookSourceUrl))
                                 setBookSourceLoading(true)
                                 deleteBookSources(targets)
                                    .then(() => {
                                        showToast(`成功删除 ${targets.length} 个书源`)
                                        setBookSources(prev => prev.filter(s => !selectedSources.includes(s.bookSourceUrl)))
                                        setSelectedSources([])
                                    })
                                    .catch(e => showAlert("删除失败", e.message))
                                    .finally(() => setBookSourceLoading(false))
                             })
                        }}>
                           删除选中 ({selectedSources.length})
                        </button>
                    )}
                 </div>
                 <button className="btn small danger" onClick={() => {
                     confirmAction("清空书源", "确定要清空所有书源吗？此操作无法撤销！", () => {
                         setBookSourceLoading(true)
                         deleteAllBookSources()
                             .then(() => {
                                 showToast("书源已清空")
                                 setBookSources([])
                                 setSelectedSources([])
                             })
                             .catch((e) => showAlert("清空失败", e.message))
                             .finally(() => setBookSourceLoading(false))
                     })
                 }}>
                    清空所有书源
                 </button>
              </div>
             <div className="search-results">
                {bookSources.map(s => (
                   <div key={s.bookSourceUrl} className={`result-card ${s.enabled === false ? "disabled" : ""}`} style={{ opacity: s.enabled === false ? 0.6 : 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <input 
                              type="checkbox" 
                              checked={selectedSources.includes(s.bookSourceUrl)} 
                              onChange={(e) => {
                                  if (e.target.checked) {
                                      setSelectedSources(prev => [...prev, s.bookSourceUrl])
                                  } else {
                                      setSelectedSources(prev => prev.filter(url => url !== s.bookSourceUrl))
                                  }
                              }}
                          />
                          <span>{s.bookSourceName}</span>
                      </div>
                      <div className="result-actions">
                         <button className={`btn small ${s.enabled === false ? "primary" : "secondary"}`} onClick={() => handleToggleSource(s)}>{s.enabled === false ? "启用" : "禁用"}</button>
                         <button className="btn small danger" onClick={() => handleDeleteSource(s)}>删除</button>
                      </div>
                   </div>
                ))}
             </div>
           </section>
        )}

        {viewMode === "reading" && activeBook && (
          <div className={`reader-view ${showToc ? "with-toc" : ""}`}>
             {showToc && (
               <>
                 <div className="reader-overlay" onClick={() => setShowToc(false)}></div>
                 <div className="reader-sidebar">
                    <div className="panel toc-panel">
                       <div className="toc-list">
                          {chapters.map(c => (
                             <div 
                               key={c.index} 
                               className={`toc-item ${c.index === activeChapterIndex ? "active" : ""}`} 
                               onClick={() => {
                                 setActiveChapterIndex(c.index)
                                 setShowToc(false)
                               }}
                             >
                                {c.title}
                             </div>
                          ))}
                       </div>
                    </div>
                 </div>
               </>
             )}
             <div className="reader-main">
                <div className="reader-header">
                   <button className="btn secondary small" onClick={handleExitReading}>退出阅读</button>
                   <div className="reader-info">
                      <h3>{activeBook.name}</h3>
                      <span>{(chapters.find(c => c.index === activeChapterIndex))?.title}</span>
                   </div>
                   <div className="reader-settings">
                      <button className="btn small" onClick={handleOpenStealth} disabled={readingSourceLoading}>隐蔽</button>
                      {readingSourceLoading && <span className="chip">换源中...</span>}
                      <button className="btn small" onClick={() => setShowToc(!showToc)}>目录</button>
                      {availableSources.length > 0 && (
                           <div className="reader-source-switch">
                               <select 
                                  value={activeBook.origin} 
                                  disabled={readingSourceLoading}
                                   onChange={(e) => {
                                       const target = availableSources.find(s => s.origin === e.target.value)
                                       if(target) handleSwitchSource(target)
                                   }}
                               >
                                   {availableSources.map(s => (
                                       <option key={s.origin} value={s.origin}>{s.originName}</option>
                                   ))}
                               </select>
                           </div>
                      )}
                      <div className="setting-group theme-toggles">
                         <button className={`theme-btn light ${theme==="light"?"active":""}`} onClick={()=>setTheme("light")}></button>
                         <button className={`theme-btn sepia ${theme==="sepia"?"active":""}`} onClick={()=>setTheme("sepia")}></button>
                         <button className={`theme-btn dark ${theme==="dark"?"active":""}`} onClick={()=>setTheme("dark")}></button>
                      </div>
                      <div className="setting-group font-setup">
                         <button className="btn small" onClick={() => setFontSize(s => s-2)}>A-</button>
                         <button className="btn small" onClick={() => setFontSize(s => s+2)}>A+</button>
                      </div>
                   </div>
                </div>
               <div className="reader-body" ref={readerBodyRef} style={{fontSize: `${fontSize}px`}}>
                  {contentLoading ? "加载中..." : contentError ? contentError : (
                    <div className="content-text">
                      {contentParagraphs.length > 0 ? (
                        contentParagraphs.map((paragraph, index) => (
                          <p key={`${index}-${paragraph.slice(0, 8)}`} className="content-paragraph">
                            {paragraph}
                          </p>
                        ))
                      ) : (
                        content && (
                          <p className="content-paragraph" style={{ whiteSpace: "pre-wrap" }}>
                            {content}
                          </p>
                        )
                      )}
                    </div>
                  )}
               </div>
                <div className="reader-footer">
                   <button
                     className="btn secondary"
                     disabled={activeChapterIndex===0}
                     onClick={()=>{
                       setActiveChapterIndex(i => (i||0)-1)
                     }}>
                     上一章
                   </button>
                   <button
                     className="btn secondary"
                     onClick={()=>{
                       setActiveChapterIndex(i => (i||0)+1)
                     }}>
                     下一章
                   </button>
                </div>
             </div>
          </div>
        )}

        {viewMode === "settings" && (
          <div className="panel settings-panel">
            <h3>应用设置</h3>
            <section className="setting-section">
              <h4>窗口关闭行为</h4>
              <div className="setting-options">
                <label className="radio-label">
                  <input 
                    type="radio" 
                    name="closeAction" 
                    value="ask" 
                    checked={closeAction === 'ask'} 
                    onChange={() => {
                      setGlobalCloseAction('ask')
                      ;(window as any).app?.setCloseAction('ask')
                    }} 
                  />
                  每次询问
                </label>
                <label className="radio-label">
                  <input 
                    type="radio" 
                    name="closeAction" 
                    value="hide" 
                    checked={closeAction === 'hide'} 
                    onChange={() => {
                      setGlobalCloseAction('hide')
                      ;(window as any).app?.setCloseAction('hide')
                    }} 
                  />
                  最小化至托盘
                </label>
                <label className="radio-label">
                  <input 
                    type="radio" 
                    name="closeAction" 
                    value="exit" 
                    checked={closeAction === 'exit'} 
                    onChange={() => {
                      setGlobalCloseAction('exit')
                      ;(window as any).app?.setCloseAction('exit')
                    }} 
                  />
                  直接退出程序
                </label>
              </div>
            </section>
            <section className="setting-section">
              <h4>数据管理</h4>
              <button className="btn secondary small" onClick={() => confirmAction("清空缓存", "确定要清空所有已缓存的章节内容吗？", () => contentCacheRef.current.clear())}>清空正文缓存</button>
            </section>
            <section className="setting-section">
              <h4>隐蔽窗口</h4>
              <div className="setting-options stealth-setting-options">
                <div className="stealth-setting-row">
                  <label>字体大小</label>
                  <input type="range" min={12} max={36} value={stealthSettings.fontSize} onChange={(e) => setStealthSettings(prev => ({ ...prev, fontSize: Number(e.target.value) }))} />
                  <input type="number" min={12} max={36} value={stealthSettings.fontSize} onChange={(e) => setStealthSettings(prev => ({ ...prev, fontSize: Number(e.target.value) }))} />
                </div>
                <div className="stealth-setting-row">
                  <label>单行字数</label>
                  <input type="range" min={10} max={200} value={stealthSettings.lineChars} onChange={(e) => setStealthSettings(prev => ({ ...prev, lineChars: Number(e.target.value) }))} />
                  <input type="number" min={10} max={200} value={stealthSettings.lineChars} onChange={(e) => setStealthSettings(prev => ({ ...prev, lineChars: Number(e.target.value) }))} />
                </div>
                <div className="stealth-setting-row">
                  <label>背景颜色</label>
                  <div style={{display: 'flex', alignItems: 'center', gap: '8px', flex: 1}}>
                      <input type="color" value={stealthSettings.background} onChange={(e) => setStealthSettings(prev => ({ ...prev, background: e.target.value }))} style={{width: '60px', padding: 0, height: '30px'}} />
                      <span className="stealth-setting-hint" style={{flex: 1}}>{stealthSettings.background.toUpperCase()}</span>
                  </div>
                </div>
                <div className="stealth-setting-row">
                  <label>背景透明</label>
                  <input type="range" min={0} max={1} step={0.05} value={stealthSettings.backgroundOpacity} onChange={(e) => setStealthSettings(prev => ({ ...prev, backgroundOpacity: Number(e.target.value) }))} />
                  <input type="number" min={0} max={1} step={0.05} value={stealthSettings.backgroundOpacity} onChange={(e) => setStealthSettings(prev => ({ ...prev, backgroundOpacity: Number(e.target.value) }))} />
                </div>
                <div className="stealth-setting-row">
                  <label>文字颜色</label>
                  <div style={{display: 'flex', alignItems: 'center', gap: '8px', flex: 1}}>
                      <input type="color" value={stealthSettings.textColor} onChange={(e) => setStealthSettings(prev => ({ ...prev, textColor: e.target.value }))} style={{width: '60px', padding: 0, height: '30px'}} />
                      <span className="stealth-setting-hint" style={{flex: 1}}>{stealthSettings.textColor.toUpperCase()}</span>
                  </div>
                </div>
                <div className="stealth-setting-row">
                  <label>文字透明</label>
                  <input type="range" min={0} max={1} step={0.05} value={stealthSettings.textOpacity} onChange={(e) => setStealthSettings(prev => ({ ...prev, textOpacity: Number(e.target.value) }))} />
                  <input type="number" min={0} max={1} step={0.05} value={stealthSettings.textOpacity} onChange={(e) => setStealthSettings(prev => ({ ...prev, textOpacity: Number(e.target.value) }))} />
                </div>
                <div className="stealth-setting-row">
                  <label>窗口宽度</label>
                  <input type="range" min={280} max={3000} value={stealthSettings.width} onChange={(e) => setStealthSettings(prev => ({ ...prev, width: Number(e.target.value) }))} />
                  <input type="number" min={280} max={3000} value={stealthSettings.width} onChange={(e) => setStealthSettings(prev => ({ ...prev, width: Number(e.target.value) }))} />
                </div>
                <div className="stealth-setting-row">
                  <label>窗口高度</label>
                  <input type="range" min={50} max={200} value={stealthSettings.height} onChange={(e) => setStealthSettings(prev => ({ ...prev, height: Number(e.target.value) }))} />
                  <input type="number" min={50} max={200} value={stealthSettings.height} onChange={(e) => setStealthSettings(prev => ({ ...prev, height: Number(e.target.value) }))} />
                </div>
              </div>
            </section>
            
            <section className="setting-section">
              <h4>快捷键设置</h4>
              <div className="setting-options stealth-setting-options">
                <div className="stealth-setting-row">
                  <label>老板键 (显示/隐藏)</label>
                  <ShortcutInput value={shortcuts.boss} onChange={(v) => {
                    const next = { ...shortcuts, boss: v }
                    setShortcuts(next)
                    ;(window as any).app?.setShortcuts(next)
                  }} />
                </div>
                <div className="stealth-setting-row">
                  <label>上一页/行</label>
                  <ShortcutInput value={shortcuts.prev} onChange={(v) => {
                    const next = { ...shortcuts, prev: v }
                    setShortcuts(next)
                    ;(window as any).app?.setShortcuts(next)
                  }} />
                </div>
                <div className="stealth-setting-row">
                  <label>下一页/行</label>
                  <ShortcutInput value={shortcuts.next} onChange={(v) => {
                    const next = { ...shortcuts, next: v }
                    setShortcuts(next)
                    ;(window as any).app?.setShortcuts(next)
                  }} />
                </div>
                 <div className="stealth-setting-row">
                  <label>增加透明度</label>
                  <ShortcutInput value={shortcuts.opacityUp} onChange={(v) => {
                    const next = { ...shortcuts, opacityUp: v }
                    setShortcuts(next)
                    ;(window as any).app?.setShortcuts(next)
                  }} />
                </div>
                 <div className="stealth-setting-row">
                  <label>减少透明度</label>
                  <ShortcutInput value={shortcuts.opacityDown} onChange={(v) => {
                    const next = { ...shortcuts, opacityDown: v }
                    setShortcuts(next)
                    ;(window as any).app?.setShortcuts(next)
                  }} />
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Global Modal */}
      {modalConfig.open && (
        <div className="modal-overlay" onClick={() => setModalConfig(prev => ({...prev, open: false}))}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <div className="modal-header">{modalConfig.title}</div>
                <div className="modal-body">{modalConfig.content}</div>
                <div className="modal-actions">
                    {modalConfig.type === "confirm" && (
                        <button className="btn secondary" onClick={() => setModalConfig(prev => ({...prev, open: false}))}>取消</button>
                    )}
                    <button className="btn" onClick={() => modalConfig.onConfirm && modalConfig.onConfirm()}>
                        {modalConfig.type === "confirm" ? "确认" : "知道了"}
                    </button>
                </div>
            </div>
        </div>
      )}

      {/* Close Action Dialog */}
      {showCloseDialog && (
        <div className="modal-overlay">
          <div className="modal-content close-confirm-modal">
            <div className="modal-header">退出确认</div>
            <div className="modal-body">
              <p>您确定要退出 Moyu Reader 吗？</p>
              <div className="close-choice">
                <button className="btn secondary btn-block" onClick={() => handleConfirmClose('hide')}>
                  最小化至托盘 (后台运行)
                </button>
                <button className="btn danger btn-block" onClick={() => handleConfirmClose('exit')}>
                  直接退出程序
                </button>
              </div>
              <label className="remember-choice">
                <input 
                  type="checkbox" 
                  checked={rememberClose} 
                  onChange={e => setRememberClose(e.target.checked)} 
                />
                下次不再询问（可在设置中更改）
              </label>
            </div>
            <div className="modal-actions">
              <button className="btn secondary" onClick={() => setShowCloseDialog(false)}>取消</button>
            </div>
          </div>
        </div>
      )}

      {/* Global Toast */}
      {toast.show && (
          <div className="toast-container">
              <div className="toast">
                  <span>✨</span> {toast.message}
              </div>
          </div>
      )}
    </div>
  )
}

export default App
