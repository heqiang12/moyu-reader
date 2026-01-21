import { ipcMain, BrowserWindow } from 'electron'
import Store from 'electron-store'
import { windowManager } from '../services/windowManager'
import { searchService } from '../services/searchService'

// 初始化 electron-store
const store = new Store({
  defaults: {
    settings: {
      fontSize: 16,
      fontFamily: 'sans-serif',
      theme: 'light',
      opacity: 90,
      charsPerLine: 80,
      hideDelay: 500,
    },
    sources: [],
    books: [],
    readingProgress: {},
  },
})

// 暴露 store 供其他模块使用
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
  
  // 搜索
  SEARCH_BOOKS: 'books:search',
}

// 注册 IPC 处理器
export function registerIpcHandlers() {
  // 窗口控制
  ipcMain.on(IPC_CHANNELS.SHOW_READER, () => {
    const readerWindow = BrowserWindow.getAllWindows().find(
      (win) => win.getTitle() === '摸鱼阅读器'
    )
    if (readerWindow) {
      readerWindow.show()
      readerWindow.setOpacity(1)
    }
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

  // 网络搜书
  ipcMain.handle(IPC_CHANNELS.SEARCH_BOOKS, async (_, keyword: string) => {
    const sources = store.get('sources', []) as any[]
    return await searchService.search(keyword, sources)
  })
}
