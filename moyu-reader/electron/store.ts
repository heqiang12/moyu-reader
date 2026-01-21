import Store from 'electron-store'

// 初始化 electron-store
export const store = new Store({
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
