const { contextBridge, ipcRenderer } = require("electron");

// IPC 通道定义（与主进程保持一致）
const IPC_CHANNELS = {
  // 窗口控制
  SHOW_READER: "window:show-reader",
  HIDE_READER: "window:hide-reader",
  TOGGLE_READER: "window:toggle-reader",
  RESIZE_READER: "window:resize-reader",
  QUIT_APP: "app:quit",

  // 设置相关
  GET_SETTINGS: "settings:get",
  SET_SETTINGS: "settings:set",

  // 书源相关
  GET_SOURCES: "sources:get",
  ADD_SOURCE: "sources:add",
  DELETE_SOURCE: "sources:delete",
  UPDATE_SOURCE: "sources:update",
  IMPORT_SOURCES: "sources:import",
  TEST_SOURCE: "sources:test",
  FETCH_URL: "http:fetch-url",

  // 书籍相关
  GET_BOOKS: "books:get",
  ADD_BOOK: "books:add",
  DELETE_BOOK: "books:delete",
  UPDATE_BOOK: "books:update",

  // 阅读进度
  GET_PROGRESS: "progress:get",
  SET_PROGRESS: "progress:set",

  // 目录获取
  GET_TOC: "books:get-toc",

  // 搜索
  SEARCH_BOOKS: "books:search",
  SEARCH_BOOKS_PROGRESS: "books:search-progress",
  SEARCH_BOOKS_COMPLETE: "books:search-complete",
};

// 暴露给渲染进程的 API
contextBridge.exposeInMainWorld("electron", {
  // IPC 通道
  ipcChannels: IPC_CHANNELS,

  // IPC 通信
  ipcRenderer: {
    send(channel, ...args) {
      ipcRenderer.send(channel, ...args);
    },
    on(channel, func) {
      ipcRenderer.on(channel, (event, ...args) => func(...args));
    },
    once(channel, func) {
      ipcRenderer.once(channel, (event, ...args) => func(...args));
    },
    removeListener(channel, func) {
      ipcRenderer.removeListener(channel, func);
    },
    invoke(channel, ...args) {
      console.log(`[Preload] Invoking ${channel}`, args)
      return ipcRenderer.invoke(channel, ...args);
    },
  },
});
