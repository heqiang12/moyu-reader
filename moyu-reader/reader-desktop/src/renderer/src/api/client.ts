/**
 * 每次请求前动态获取最新 baseUrl（通过 IPC，解决后端端口与预期不符问题）
 * 不区分 DEV，统统直连动态主进程端口，因为后端也会动态分配端口并在底层开放完全跨域允许。
 */
const getBase = async (): Promise<string> => {
  try {
    const url = await (window as any).backend?.getBaseUrl()
    if (url) return url
  } catch {}
  // 降级：使用 preload 初始化时的静态值
  return (window as any).backend?.baseUrl || "http://127.0.0.1:46667"
}

type ReturnData<T> = {
  isSuccess: boolean
  errorMsg: string
  data: T
}

export const health = async (): Promise<boolean> => {
  try {
    // 优先让主进程做健康检测（主进程知道后端实际端口）
    const backendApi = (window as any).backend
    if (backendApi?.health) {
      return await backendApi.health()
    }
    // 降级：渲染进程自己检测
    const base = await getBase()
    const controller = new AbortController()
    const id = setTimeout(() => controller.abort(), 3000)
    const res = await fetch(`${base}/health`, { signal: controller.signal })
    clearTimeout(id)
    return res.ok
  } catch {
    return false
  }
}

export type Book = {
  bookUrl: string
  name: string
  author: string
  coverUrl?: string
  latestChapterTitle?: string
  durChapterTitle?: string
  durChapterIndex: number
  totalChapterNum: number
  origin: string
  originName: string
}

export type BookChapter = {
  url: string
  title: string
  index: number
  bookUrl: string
}

export type SearchBook = {
  bookUrl: string
  name: string
  author: string
  origin: string
  originName?: string
  coverUrl?: string
  tocUrl?: string
  latestChapterTitle?: string
}

export type BookSource = {
  bookSourceName: string
  bookSourceUrl: string
  bookSourceGroup?: string | null
  bookSourceType?: number
  enabled?: boolean
  enabledExplore?: boolean
  exploreUrl?: string | null
  searchUrl?: string | null
  customOrder?: number
}

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const base = await getBase()
  const res = await fetch(`${base}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init
  })
  const json = (await res.json()) as ReturnData<T>
  if (!json.isSuccess) throw new Error(json.errorMsg || "请求失败")
  return json.data
}

export const getBookshelf = async (): Promise<Book[]> => {
  return request<Book[]>("/reader3/getBookshelf")
}

export const getChapterList = async (bookUrl: string, bookSourceUrl?: string): Promise<BookChapter[]> => {
  const params: Record<string, string> = { url: bookUrl }
  if (bookSourceUrl) params.bookSourceUrl = bookSourceUrl
  const q = new URLSearchParams(params).toString()
  return request<BookChapter[]>(`/reader3/getChapterList?${q}`)
}

export const getBookContent = async (params: {
  bookUrl: string
  chapterUrl: string
  index: number
  cache?: number
  refresh?: number
  bookSourceUrl?: string
}): Promise<string> => {
  const q = new URLSearchParams({
    url: params.bookUrl,
    chapterUrl: params.chapterUrl,
    index: String(params.index),
    ...(params.cache !== undefined ? { cache: String(params.cache) } : {}),
    ...(params.refresh !== undefined ? { refresh: String(params.refresh) } : {}),
    ...(params.bookSourceUrl ? { bookSourceUrl: params.bookSourceUrl } : {})
  }).toString()
  return request<string>(`/reader3/getBookContent?${q}`)
}

export const saveBookProgress = async (params: {
  bookUrl: string
  index: number
}): Promise<void> => {
  await request<void>("/reader3/saveBookProgress", {
    method: "POST",
    body: JSON.stringify({ url: params.bookUrl, index: params.index })
  })
}

export const searchBook = async (key: string, page = 1): Promise<SearchBook[]> => {
  const res = await request<{ list: SearchBook[]; lastIndex: number }>("/reader3/searchBookMulti", {
    method: "POST",
    body: JSON.stringify({ key, searchSize: 20 })
  })
  return res.list
}

export const saveBookSources = async (sources: unknown[]): Promise<void> => {
  await request<void>("/reader3/saveBookSources", {
    method: "POST",
    body: JSON.stringify(sources)
  })
}

export const getBookSources = async (): Promise<BookSource[]> => {
  return request<BookSource[]>("/reader3/getBookSources")
}

export const saveBookSource = async (source: BookSource): Promise<void> => {
  await request<void>("/reader3/saveBookSource", {
    method: "POST",
    body: JSON.stringify(source)
  })
}

export const deleteBook = async (book: Book | SearchBook): Promise<string> => {
  return request<string>("/reader3/deleteBook", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(book)
  })
}

export const deleteBookSource = async (bookSourceUrl: string): Promise<void> => {
  await request<void>("/reader3/deleteBookSource", {
    method: "POST",
    body: JSON.stringify({ bookSourceUrl })
  })
}

export const deleteBookSources = async (sources: BookSource[]): Promise<void> => {
  await request<void>("/reader3/deleteBookSources", {
    method: "POST",
    body: JSON.stringify(sources)
  })
}

export const deleteAllBookSources = async (): Promise<void> => {
  await request<void>("/reader3/deleteAllBookSources", {
    method: "POST",
    body: JSON.stringify({})
  })
}

export const saveBook = async (book: SearchBook, sources?: SearchBook[]): Promise<Book> => {
  return request<Book>("/reader3/saveBook", {
    method: "POST",
    body: JSON.stringify({ ...book, sources })
  })
}

export const searchBookSSE = (
  key: string,
  onData: (data: SearchBook[]) => void,
  onEnd: () => void,
  onError: (msg: string) => void,
  baseUrl?: string
): () => void => {
  // baseUrl 由调用方将 getBaseUrl()  // 即使在开发模式也使用真实的主进程端口直连（因为 Vite Proxy 经常由于目标端口偏移变动导致挂代理出 504/超时）
  const resolvedBase = baseUrl || (window as any).backend?.baseUrl || "http://127.0.0.1:46667"
  const params = new URLSearchParams({ key, searchSize: "100", concurrentCount: "20" })
  const url = `${resolvedBase}/reader3/searchBookMultiSSE?${params.toString()}`

  const es = new EventSource(url)

  es.onmessage = (event) => {
    try {
      const parsed = JSON.parse(event.data)
      if (parsed.data && Array.isArray(parsed.data)) {
        onData(parsed.data)
      }
    } catch (e) {
      console.error("Parse error", e)
    }
  }

  es.addEventListener("end", () => {
    es.close()
    onEnd()
  })

  es.addEventListener("error", (event) => {
    // EventSource error usually doesn't have details in the event object for security reasons
    // But our backend might send a specific error event type
    try {
      const parsed = JSON.parse((event as MessageEvent).data)
      if (parsed.errorMsg) {
        onError(parsed.errorMsg)
      } else {
        onError("连接中断")
      }
    } catch {
      // Only treat as error if readyState is CLOSED. CONNECTING might be just retry.
      if (es.readyState === EventSource.CLOSED) {
        onError("连接失败")
      }
    }
    es.close()
  })

  return () => es.close()
}

export const getAvailableBookSource = async (bookUrl: string, refresh = 0): Promise<SearchBook[]> => {
  return request<SearchBook[]>("/reader3/getAvailableBookSource", {
    method: "POST",
    body: JSON.stringify({ url: bookUrl, refresh })
  })
}

export const changeBookSource = async (bookUrl: string, newBookUrl: string, bookSourceUrl: string): Promise<Book> => {
  return request<Book>("/reader3/setBookSource", {
    method: "POST",
    body: JSON.stringify({ bookUrl, newUrl: newBookUrl, bookSourceUrl })
  })
}
