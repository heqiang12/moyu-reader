import { useEffect, useState } from "react"
import {
  health,
  getBookshelf,
  getChapterList,
  getBookContent,
  searchBook,
  saveBookSources,
  getBookSources,
  saveBookSource,
  deleteBookSource,
  saveBook,
  Book,
  BookChapter,
  SearchBook,
  BookSource
} from "./api/client"
import "./App.css"

const App = () => {
  const [backendReady, setBackendReady] = useState<boolean | null>(null)
  const [books, setBooks] = useState<Book[]>([])
  const [chapters, setChapters] = useState<BookChapter[]>([])
  const [activeBookUrl, setActiveBookUrl] = useState<string>("")
  const [activeChapterIndex, setActiveChapterIndex] = useState<number | null>(null)
  const [content, setContent] = useState("")
  const [contentLoading, setContentLoading] = useState(false)
  const [contentError, setContentError] = useState("")
  const [searchKey, setSearchKey] = useState("")
  const [activeNav, setActiveNav] = useState<"bookshelf" | "search" | "reading" | "source" | "settings">(
    "bookshelf"
  )
  const [searchResults, setSearchResults] = useState<SearchBook[]>([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState("")
  const [savingBookUrl, setSavingBookUrl] = useState("")
  const [bookSourceText, setBookSourceText] = useState("")
  const [bookSourceStatus, setBookSourceStatus] = useState<"idle" | "success" | "error">("idle")
  const [bookSourceMessage, setBookSourceMessage] = useState("")
  const [bookSources, setBookSources] = useState<BookSource[]>([])
  const [bookSourceLoading, setBookSourceLoading] = useState(false)
  const [bookSourceError, setBookSourceError] = useState("")
  const [deletingSourceUrl, setDeletingSourceUrl] = useState("")
  const [theme, setTheme] = useState<"light" | "sepia" | "dark">("light")
  const [fontSize, setFontSize] = useState(18)
  const [showToc, setShowToc] = useState(false)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      const btn = target.closest("nav.nav button") as HTMLButtonElement | null
      if (btn) {
        const text = btn.textContent?.trim()
        if (text === "书架") {
          console.log("Nav via global click: bookshelf")
          setActiveNav("bookshelf")
        } else if (text === "搜索") {
          console.log("Nav via global click: search")
          setActiveNav("search")
        } else if (text === "阅读") {
          console.log("Nav via global click: reading")
          setActiveNav("reading")
        } else if (text === "书源") {
          console.log("Nav via global click: source")
          setActiveNav("source")
        } else if (text === "设置") {
          console.log("Nav via global click: settings")
          setActiveNav("settings")
        }
      }
    }
    document.addEventListener("click", handler)
    return () => {
      document.removeEventListener("click", handler)
    }
  }, [])

  const loadBookSources = () => {
    setBookSourceLoading(true)
    setBookSourceError("")
    getBookSources()
      .then((list) => {
        setBookSources(list)
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : "获取书源失败"
        setBookSourceError(message)
      })
      .finally(() => setBookSourceLoading(false))
  }

  useEffect(() => {
    if (activeNav === "source") {
      loadBookSources()
    }
  }, [activeNav])

  useEffect(() => {
    console.log("App mounted, checking health...")
    health().then((ok) => {
      console.log("Health check result:", ok)
      setBackendReady(ok)
    })
  }, [])

  useEffect(() => {
    console.log("Fetching bookshelf...")
    getBookshelf()
      .then((list) => {
        console.log("Bookshelf fetched:", list.length)
        setBooks(list)
        if (list.length > 0) setActiveBookUrl(list[0].bookUrl)
      })
      .catch((err) => {
        console.error("Bookshelf fetch error:", err)
        setBooks([])
      })
  }, [])

  useEffect(() => {
    if (!activeBookUrl) return
    console.log("Fetching chapters for:", activeBookUrl)
    setChapters([])
    setActiveChapterIndex(null)
    setContent("")
    setContentError("")
    setContentLoading(false)
    getChapterList(activeBookUrl)
      .then((list) => {
        console.log("Chapters fetched:", list.length)
        setChapters(list)
        if (list.length === 0) return
        const currentBook = books.find((b) => b.bookUrl === activeBookUrl)
        const desiredIndex = currentBook?.durChapterIndex ?? 0
        const boundedIndex = Math.max(0, Math.min(desiredIndex, list.length - 1))
        setActiveChapterIndex(list[boundedIndex]?.index ?? list[0].index)
      })
      .catch((err) => {
        console.error("Chapter fetch error:", err)
        setChapters([])
      })
  }, [activeBookUrl, books])

  useEffect(() => {
    if (!activeBookUrl || activeChapterIndex === null) return
    const chapter = chapters.find((item) => item.index === activeChapterIndex) ?? chapters[0]
    if (!chapter) return
    console.log("Fetching content for chapter:", chapter.index)
    setContentLoading(true)
    setContentError("")
    getBookContent({ bookUrl: activeBookUrl, chapterUrl: chapter.url, index: chapter.index })
      .then((text) => {
        setContent(text)
        setContentError("")
      })
      .catch((error) => {
        console.error("Content fetch error:", error)
        const message = error instanceof Error ? error.message : "未知错误"
        setContent(`获取章节内容失败：${message}`)
        setContentError(message)
      })
      .finally(() => setContentLoading(false))
  }, [activeBookUrl, activeChapterIndex, chapters])

  const filteredBooks = books.filter((b) => b.name.includes(searchKey) || b.author.includes(searchKey))
  const activeBook = books.find((b) => b.bookUrl === activeBookUrl) ?? books[0]
  const activeChapter = chapters.find((item) => item.index === activeChapterIndex) ?? chapters[0]
  const isSearchTab = activeNav === "search"
  const isSourceTab = activeNav === "source"
  const isReadingTab = activeNav === "reading"

  const handleSearch = () => {
    console.log("handleSearch called with key:", searchKey)
    const key = searchKey.trim()
    if (!key) {
      setSearchError("请输入搜索关键字")
      setSearchResults([])
      return
    }
    setSearchLoading(true)
    setSearchError("")
    searchBook(key, 1)
      .then((list) => {
        console.log("Search results:", list.length)
        setSearchResults(list)
      })
      .catch((error) => {
        console.error("Search error:", error)
        const message = error instanceof Error ? error.message : "搜索失败"
        setSearchError(message)
        setSearchResults([])
        if (message.includes("未配置书源")) {
          setActiveNav("source")
        }
      })
      .finally(() => setSearchLoading(false))
  }

  const handleSaveBook = (book: SearchBook) => {
    console.log("handleSaveBook called for:", book.name)
    setSavingBookUrl(book.bookUrl)
    saveBook(book)
      .then((saved) => {
        console.log("Book saved:", saved.name)
        setBooks((prev) => {
          if (prev.some((item) => item.bookUrl === saved.bookUrl)) return prev
          return [saved, ...prev]
        })
        setActiveBookUrl(saved.bookUrl)
        setActiveNav("reading")
      })
      .catch((error) => {
        console.error("Save book error:", error)
        const message = error instanceof Error ? error.message : "加入书架失败"
        setSearchError(message)
      })
      .finally(() => setSavingBookUrl(""))
  }

  const handleImportSources = () => {
    console.log("handleImportSources called")
    const raw = bookSourceText.trim()
    if (!raw) {
      setBookSourceStatus("error")
      setBookSourceMessage("请输入书源 JSON")
      return
    }
    try {
      const parsed = JSON.parse(raw)
      const normalized = typeof parsed === "string" ? JSON.parse(parsed) : parsed
      const sources = Array.isArray(normalized) ? normalized : normalized.bookSource ?? normalized
      const payload = Array.isArray(sources) ? sources : [sources]
      if (payload.length === 0) {
        setBookSourceStatus("error")
        setBookSourceMessage("书源内容为空")
        return
      }
      setBookSourceStatus("idle")
      setBookSourceMessage("")
      console.log("Importing sources:", payload.length)
      saveBookSources(payload)
        .then(() => {
          console.log("Sources imported successfully")
          setBookSourceStatus("success")
          setBookSourceMessage(`成功导入 ${payload.length} 条书源`)
          loadBookSources()
        })
        .catch((error) => {
          console.error("Import sources error:", error)
          const message = error instanceof Error ? error.message : "导入失败"
          setBookSourceStatus("error")
          setBookSourceMessage(message)
        })
    } catch (error) {
      console.error("JSON parse error:", error)
      const message = error instanceof Error ? error.message : "解析失败"
      setBookSourceStatus("error")
      setBookSourceMessage(message)
    }
  }

  const handleNavClick = (nav: typeof activeNav) => {
    console.log("Nav clicked:", nav)
    setActiveNav(nav)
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

  const handleDeleteSource = (source: BookSource) => {
    setDeletingSourceUrl(source.bookSourceUrl)
    setBookSourceError("")
    deleteBookSource(source.bookSourceUrl)
      .then(() => {
        setBookSources((prev) => prev.filter((item) => item.bookSourceUrl !== source.bookSourceUrl))
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : "删除失败"
        setBookSourceError(message)
      })
      .finally(() => setDeletingSourceUrl(""))
  }

  const enabledSourceCount = bookSources.filter((source) => source.enabled !== false).length

  return (
    <div className="app">
      <div className="layout">
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-badge" />
            Moyu Reader v0.1.1
          </div>
          <nav className="nav">
            <button className={activeNav === "bookshelf" ? "active" : ""} onClick={() => handleNavClick("bookshelf")}>
              书架
            </button>
            <button className={activeNav === "search" ? "active" : ""} onClick={() => handleNavClick("search")}>
              搜索
            </button>
            <button className={activeNav === "reading" ? "active" : ""} onClick={() => handleNavClick("reading")}>
              阅读
            </button>
            <button className={activeNav === "source" ? "active" : ""} onClick={() => handleNavClick("source")}>
              书源
            </button>
            <button className={activeNav === "settings" ? "active" : ""} onClick={() => handleNavClick("settings")}>
              设置
            </button>
          </nav>
          <div className="status">
            <div>
              <strong>后端</strong> {backendReady === null ? "检测中" : backendReady ? "正常" : "不可用"}
            </div>
            <div>端口 43967</div>
            <div>当前菜单 {activeNav}</div>
          </div>
        </aside>
        <main className="content">
          <div className="topbar">
            <div className="search">
              <input
                placeholder={isSearchTab ? "输入关键字开始搜索" : "搜索书架书名或作者"}
                value={searchKey}
                onChange={(e) => setSearchKey(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && isSearchTab) handleSearch()
                }}
              />
            </div>
            <div className="actions">
              {isSearchTab ? (
                <button className="btn" onClick={handleSearch}>
                  {searchLoading ? "搜索中" : "搜索"}
                </button>
              ) : null}
              <button className="btn secondary" onClick={() => handleNavClick("source")}>
                导入书源
              </button>
              {!isReadingTab ? (
                <button className="btn" onClick={() => handleNavClick("reading")}>
                  开始阅读
                </button>
              ) : null}
            </div>
          </div>

          {isSearchTab ? (
            <section className="panel">
              <h3>搜索结果</h3>
              {searchError ? <div className="chip danger">{searchError}</div> : null}
              {searchLoading ? <div className="chip">搜索中...</div> : null}
              <div className="book-grid">
                {searchResults.map((book) => (
                  <div key={book.bookUrl} className="book-item search-item">
                    <div className="book-cover">
                      {book.coverUrl ? (
                        <img src={book.coverUrl} alt={book.name} />
                      ) : (
                        <div className="cover-placeholder">{book.name.charAt(0)}</div>
                      )}
                      <div className="book-origin-badge">{book.originName || book.origin}</div>
                    </div>
                    <div className="book-info">
                      <div className="book-name" title={book.name}>
                        {book.name}
                      </div>
                      <div className="book-author">{book.author}</div>
                    </div>
                    <div className="book-actions">
                      <button
                        className="btn btn-block"
                        disabled={savingBookUrl === book.bookUrl}
                        onClick={() => handleSaveBook(book)}
                      >
                        {savingBookUrl === book.bookUrl ? "加入中" : "加入书架"}
                      </button>
                    </div>
                  </div>
                ))}
                {!searchLoading && searchResults.length === 0 ? (
                  <div className="empty">暂无搜索结果</div>
                ) : null}
              </div>
            </section>
          ) : null}

          {isSourceTab ? (
            <section className="panel">
              <h3>导入书源</h3>
              <textarea
                className="input-area"
                placeholder="粘贴书源 JSON 内容"
                value={bookSourceText}
                onChange={(e) => setBookSourceText(e.target.value)}
              />
              <div className="actions">
                <button className="btn" onClick={handleImportSources}>
                  导入
                </button>
                {bookSourceStatus === "success" ? <div className="chip">{bookSourceMessage}</div> : null}
                {bookSourceStatus === "error" ? <div className="chip danger">{bookSourceMessage}</div> : null}
              </div>
              <div className="helper">支持单条书源或数组格式 JSON</div>
              <div className="actions">
                <button className="btn secondary" onClick={loadBookSources}>
                  {bookSourceLoading ? "刷新中" : "刷新列表"}
                </button>
                <div className="chip">已导入 {bookSources.length} 条，启用 {enabledSourceCount} 条</div>
              </div>
              {bookSourceError ? <div className="chip danger">{bookSourceError}</div> : null}
              <div className="search-results">
                {bookSources.map((source) => (
                  <div key={source.bookSourceUrl} className="result-card">
                    <strong>{source.bookSourceName || source.bookSourceUrl}</strong>
                    <div className="result-meta">
                      <span>{source.bookSourceGroup || "未分组"}</span>
                      <span>{source.bookSourceUrl}</span>
                    </div>
                    <div className="result-actions">
                      <button className="btn secondary" onClick={() => handleToggleSource(source)}>
                        {source.enabled === false ? "启用" : "禁用"}
                      </button>
                      <button
                        className="btn"
                        onClick={() => handleDeleteSource(source)}
                        disabled={deletingSourceUrl === source.bookSourceUrl}
                      >
                        {deletingSourceUrl === source.bookSourceUrl ? "删除中" : "删除"}
                      </button>
                    </div>
                  </div>
                ))}
                {!bookSourceLoading && bookSources.length === 0 ? <div className="empty">暂无书源</div> : null}
              </div>
            </section>
          ) : null}

          {activeNav === "settings" ? (
            <section className="panel">
              <h3>设置</h3>
              <div className="empty">功能开发中</div>
            </section>
          ) : null}

          {isReadingTab ? (
            <div className={`reader-view ${theme} ${showToc ? "with-toc" : ""}`}>
              {showToc && (
                <div className="reader-sidebar">
                  <div className="panel toc-panel">
                    <div className="panel-header">
                      <h3>目录</h3>
                      <button className="btn secondary small" onClick={() => setShowToc(false)}>
                        隐藏
                      </button>
                    </div>
                    <div className="toc-list">
                      {chapters.map((chapter) => (
                        <div
                          key={chapter.url || chapter.index}
                          className={`toc-item ${chapter.index === activeChapterIndex ? "active" : ""}`}
                          onClick={() => setActiveChapterIndex(chapter.index)}
                        >
                          <span className="toc-index">{chapter.index + 1}</span>
                          <span className="toc-title">{chapter.title}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              <div className="reader-main">
                <div className="panel reader-panel">
                  <div className="reader-header">
                    <div className="reader-info">
                      {!showToc && (
                        <button className="btn secondary small" onClick={() => setShowToc(true)}>
                          目录
                        </button>
                      )}
                      <h2>{activeBook?.name}</h2>
                      <div className="reader-meta">
                        {activeBook?.author} · 第 {activeChapter ? activeChapter.index + 1 : "-"} 章 ·{" "}
                        {activeChapter?.title}
                      </div>
                    </div>
                    <div className="reader-settings">
                      <div className="setting-group">
                        <button className="btn secondary small" onClick={() => setFontSize((f) => Math.max(12, f - 2))}>
                          A-
                        </button>
                        <span className="font-size-label">{fontSize}</span>
                        <button className="btn secondary small" onClick={() => setFontSize((f) => Math.min(32, f + 2))}>
                          A+
                        </button>
                      </div>
                      <div className="setting-group themes">
                        <button
                          className={`theme-btn light ${theme === "light" ? "active" : ""}`}
                          onClick={() => setTheme("light")}
                          title="明亮"
                        />
                        <button
                          className={`theme-btn sepia ${theme === "sepia" ? "active" : ""}`}
                          onClick={() => setTheme("sepia")}
                          title="护眼"
                        />
                        <button
                          className={`theme-btn dark ${theme === "dark" ? "active" : ""}`}
                          onClick={() => setTheme("dark")}
                          title="夜间"
                        />
                      </div>
                      <div className="reader-nav-actions">
                        <button
                          className="btn secondary small"
                          disabled={activeChapterIndex === 0}
                          onClick={() =>
                            setActiveChapterIndex((prev) => (prev !== null ? Math.max(0, prev - 1) : 0))
                          }
                        >
                          上一章
                        </button>
                        <button
                          className="btn secondary small"
                          disabled={activeChapterIndex === (chapters.length - 1)}
                          onClick={() =>
                            setActiveChapterIndex((prev) =>
                              prev !== null ? Math.min(chapters.length - 1, prev + 1) : 0
                            )
                          }
                        >
                          下一章
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="reader-body" style={{ fontSize: `${fontSize}px` }}>
                    {contentLoading ? (
                      <div className="loading-state">内容加载中...</div>
                    ) : contentError ? (
                      <div className="error-state">
                        <p>{contentError}</p>
                        <button className="btn" onClick={() => setActiveChapterIndex(activeChapterIndex)}>
                          重试
                        </button>
                      </div>
                    ) : (
                      <div className="content-text">{content || "暂无正文内容"}</div>
                    )}
                  </div>
                  <div className="reader-footer">
                    <div className="progress-info">
                      进度: {activeBook?.durChapterIndex + 1} / {activeBook?.totalChapterNum} (
                      {activeBook?.totalChapterNum
                        ? Math.round(
                            ((activeBook?.durChapterIndex + 1) / activeBook?.totalChapterNum) * 100
                          )
                        : 0}
                      %)
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}


        </main>
      </div>
    </div>
  )
}

export default App
