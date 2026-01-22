import { ipcMain, BrowserWindow } from 'electron'
import { windowManager } from '../services/windowManager'
import { searchService as bookSearchService } from '../services/searchService'
import { tocService } from '../services/tocService'
import { store } from '../store'

console.log('IPC Module loaded. SearchService:', bookSearchService)

// 暴露 store 供其他模块使用 (保持兼容性，虽然最好是直接引用 store.ts)
export { store }

// IPC 通道定义
export const IPC_CHANNELS = {
  // 窗口控制
  SHOW_READER: 'window:show-reader',
  HIDE_READER: 'window:hide-reader',
  TOGGLE_READER: 'window:toggle-reader',
  RESIZE_READER: 'window:resize-reader',
  QUIT_APP: 'app:quit',

  // 设置相关
  GET_SETTINGS: 'settings:get',
  SET_SETTINGS: 'settings:set',

  // 书源相关
  GET_SOURCES: 'sources:get',
  ADD_SOURCE: 'sources:add',
  DELETE_SOURCE: 'sources:delete',
  UPDATE_SOURCE: 'sources:update',
  IMPORT_SOURCES: 'sources:import',

  // 书籍相关
  GET_BOOKS: 'books:get',
  ADD_BOOK: 'books:add',
  DELETE_BOOK: 'books:delete',
  UPDATE_BOOK: 'books:update',

  // 阅读进度
  GET_PROGRESS: 'progress:get',
  SET_PROGRESS: 'progress:set',
  
  // 目录获取
  GET_TOC: 'books:get-toc',
  
  // 搜索
  SEARCH_BOOKS: 'books:search',
  SEARCH_BOOKS_PROGRESS: 'books:search-progress', // 流式搜索结果
  SEARCH_BOOKS_COMPLETE: 'books:search-complete', // 搜索完成信号
}

// 注册 IPC 处理器
export function registerIpcHandlers() {
  // 窗口控制
  ipcMain.on(IPC_CHANNELS.SHOW_READER, () => {
    console.log('[IPC] SHOW_READER received')
    windowManager.showReaderWindow()
  })

  ipcMain.on(IPC_CHANNELS.HIDE_READER, () => {
    windowManager.hideReaderWindow()
  })

  ipcMain.on(IPC_CHANNELS.TOGGLE_READER, () => {
    windowManager.toggleReaderWindow()
  })

  // 内部使用的 IPC，用于托盘菜单调用
  ipcMain.on(`${IPC_CHANNELS.TOGGLE_READER}-internal`, () => {
    windowManager.toggleReaderWindow()
  })

  ipcMain.on(IPC_CHANNELS.RESIZE_READER, (_, { charsPerLine, fontSize, multiLineMode }) => {
    windowManager.resizeReaderWindow(charsPerLine, fontSize, multiLineMode)
  })

  ipcMain.on(IPC_CHANNELS.QUIT_APP, () => {
    // 这里可以添加一些清理逻辑
    BrowserWindow.getAllWindows().forEach((win) => {
      win.close()
    })
  })

  // 设置相关
  ipcMain.handle(IPC_CHANNELS.GET_SETTINGS, () => {
    return store.get('settings')
  })

  ipcMain.handle(IPC_CHANNELS.SET_SETTINGS, (_, settings) => {
    store.set('settings', settings)
    return store.get('settings')
  })

  // 书源相关
  ipcMain.handle(IPC_CHANNELS.GET_SOURCES, () => {
    return store.get('sources', [])
  })

  ipcMain.handle(IPC_CHANNELS.ADD_SOURCE, (_, source) => {
    const sources = store.get('sources', [])
    sources.push(source)
    store.set('sources', sources)
    return sources
  })

  ipcMain.handle(IPC_CHANNELS.DELETE_SOURCE, (_, sourceId) => {
    const sources = store.get('sources', [])
    const filtered = sources.filter((s: any) => s.id !== sourceId)
    store.set('sources', filtered)
    return filtered
  })

  ipcMain.handle(IPC_CHANNELS.UPDATE_SOURCE, (_, source) => {
    const sources = store.get('sources', [])
    const index = sources.findIndex((s: any) => s.bookSourceUrl === source.bookSourceUrl)
    if (index !== -1) {
      sources[index] = source
      store.set('sources', sources)
    }
    return sources
  })

  ipcMain.handle(IPC_CHANNELS.IMPORT_SOURCES, (_, sourcesJson) => {
    try {
      const imported = JSON.parse(sourcesJson)
      const sources = store.get('sources', [])
      const sourcesToAdd = Array.isArray(imported) ? imported : [imported]
      
      // 合并书源，避免重复
      sourcesToAdd.forEach((newSource: any) => {
        const exists = sources.some((s: any) => s.bookSourceUrl === newSource.bookSourceUrl)
        if (!exists) {
          sources.push({
            ...newSource,
            enabled: newSource.enabled !== undefined ? newSource.enabled : true,
          })
        }
      })
      
      store.set('sources', sources)
      return {
        success: true,
        count: sourcesToAdd.length,
      }
    } catch (e: any) {
      return {
        success: false,
        error: e.message,
      }
    }
  })

  // 书籍相关
  ipcMain.handle(IPC_CHANNELS.GET_BOOKS, () => {
    return store.get('books', [])
  })

  ipcMain.handle(IPC_CHANNELS.ADD_BOOK, (_, book) => {
    const books = store.get('books', [])
    books.push(book)
    store.set('books', books)
    return books
  })

  ipcMain.handle(IPC_CHANNELS.DELETE_BOOK, (_, bookId) => {
    const books = store.get('books', [])
    const filtered = books.filter((b: any) => b.id !== bookId)
    store.set('books', filtered)
    return filtered
  })

  ipcMain.handle(IPC_CHANNELS.UPDATE_BOOK, (_, book) => {
    const books = store.get('books', [])
    const index = books.findIndex((b: any) => b.id === book.id)
    if (index !== -1) {
      books[index] = book
      store.set('books', books)
    }
    return books
  })

  // 阅读进度
  ipcMain.handle(IPC_CHANNELS.GET_PROGRESS, (_, bookId: string) => {
    const progress = store.get('readingProgress', {})
    return progress[bookId] || { chapterIndex: 0, pageIndex: 0 }
  })

  ipcMain.handle(IPC_CHANNELS.SET_PROGRESS, (_, { bookId, chapterIndex, pageIndex }) => {
    const progress = store.get('readingProgress', {})
    progress[bookId] = { chapterIndex, pageIndex }
    store.set('readingProgress', progress)
    return progress[bookId]
  })

  // 获取目录
  ipcMain.handle(IPC_CHANNELS.GET_TOC, async (_, params) => {
    console.log('[IPC] GET_TOC called with params:', params, typeof params)
    try {
      let args = params
      // 如果是字符串，尝试解析
      if (typeof params === 'string') {
        try {
          args = JSON.parse(params)
        } catch (e) {
          throw new Error(`参数解析失败: ${params}`)
        }
      }

      // 参数校验
      if (!args || typeof args !== 'object') {
        throw new Error(`无效的参数: ${JSON.stringify(args)}`)
      }
      
      const { bookUrl, sourceId } = args
      
      if (!bookUrl) {
        throw new Error('缺少 bookUrl 参数')
      }
      if (!sourceId) {
        throw new Error('缺少 sourceId 参数')
      }
      
      const sources = store.get('sources', []) as any[]
      const source = sources.find((s: any) => s.bookSourceUrl === sourceId)
      
      if (!source) {
        throw new Error(`未找到对应书源: ${sourceId}`)
      }
      
      console.log(`[IPC] GET_TOC: 找到书源 ${source.bookSourceName}`)
      
      const chapters = await tocService.fetchToc(bookUrl, source)
      return { success: true, chapters }
    } catch (e: any) {
      console.error('[IPC] GET_TOC error:', e)
      return { success: false, error: e.message || String(e) }
    }
  })

  // 网络搜书 - 流式返回结果
  ipcMain.handle(IPC_CHANNELS.SEARCH_BOOKS, async (event: any, keyword: string) => {
    const sources = store.get('sources', []) as any[]

    console.log('SEARCH_BOOKS invoked, sources:', sources.length, 'keyword:', keyword)

    // 使用回调函数流式返回结果
    const onProgress = (results: any[]) => {
      // 每次发送前检查 webContents 是否有效
      try {
        if (event.sender && !event.sender.isDestroyed?.()) {
          event.sender.send(IPC_CHANNELS.SEARCH_BOOKS_PROGRESS, results)
          console.log('[SEARCH] Progress sent:', results.length, 'books')
        } else {
          console.log('[SEARCH] WebContents destroyed, skipping progress update')
        }
      } catch (e) {
        console.error('[SEARCH] Error sending progress:', e)
      }
    }

    try {
      const allResults = await bookSearchService.searchWithProgress(keyword, sources, onProgress)

      // 发送完成信号前再次检查
      try {
        if (event.sender && !event.sender.isDestroyed?.()) {
          event.sender.send(IPC_CHANNELS.SEARCH_BOOKS_COMPLETE, allResults.length)
          console.log('[SEARCH] Completed, sent total results:', allResults.length)
        } else {
          console.log('[SEARCH] WebContents destroyed, skipping complete signal')
        }
      } catch (e) {
        console.error('[SEARCH] Error sending complete:', e)
      }

      return allResults
    } catch (e: any) {
      console.error('SEARCH_BOOKS error:', e)

      // 发送错误信号前检查
      try {
        if (event.sender && !event.sender.isDestroyed?.()) {
          event.sender.send(IPC_CHANNELS.SEARCH_BOOKS_COMPLETE, 0)
        }
      } catch (err) {
        console.error('[SEARCH] Error sending error complete:', err)
      }

      return []
    }
  })
}
