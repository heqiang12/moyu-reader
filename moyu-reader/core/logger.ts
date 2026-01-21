/**
 * 日志级别
 */
export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  FATAL = 4,
}

/**
 * 日志记录器类
 */
export class Logger {
  private static instance: Logger
  private currentLevel: LogLevel = LogLevel.INFO
  private logHistory: Array<{ level: LogLevel; message: string; timestamp: Date }> = []
  private maxHistorySize: number = 100

  private constructor() {}

  /**
   * 获取单例
   */
  static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger()
    }
    return Logger.instance
  }

  /**
   * 设置日志级别
   */
  setLevel(level: LogLevel) {
    this.currentLevel = level
  }

  /**
   * 设置日志历史记录大小
   */
  setMaxHistorySize(size: number) {
    this.maxHistorySize = size
    // 清理多余的日志
    while (this.logHistory.length > this.maxHistorySize) {
      this.logHistory.shift()
    }
  }

  /**
   * 获取日志历史
   */
  getHistory() {
    return this.logHistory
  }

  /**
   * 清空日志历史
   */
  clearHistory() {
    this.logHistory = []
  }

  /**
   * 记录日志
   */
  private log(level: LogLevel, message: string, ...args: any[]) {
    if (level < this.currentLevel) {
      return
    }

    const timestamp = new Date()
    const levelName = LogLevel[level]

    // 格式化日志输出
    const logEntry = {
      level,
      message,
      timestamp,
    }

    // 添加到历史
    this.logHistory.push(logEntry)
    if (this.logHistory.length > this.maxHistorySize) {
      this.logHistory.shift()
    }

    // 控制台输出
    const timeStr = timestamp.toLocaleTimeString('zh-CN', { hour12: false })
    const prefix = `[${timeStr}] [${levelName}]`

    switch (level) {
      case LogLevel.DEBUG:
        console.debug(prefix, message, ...args)
        break
      case LogLevel.INFO:
        console.info(prefix, message, ...args)
        break
      case LogLevel.WARN:
        console.warn(prefix, message, ...args)
        break
      case LogLevel.ERROR:
      case LogLevel.FATAL:
        console.error(prefix, message, ...args)
        break
    }
  }

  /**
   * DEBUG 级别日志
   */
  debug(message: string, ...args: any[]) {
    this.log(LogLevel.DEBUG, message, ...args)
  }

  /**
   * INFO 级别日志
   */
  info(message: string, ...args: any[]) {
    this.log(LogLevel.INFO, message, ...args)
  }

  /**
   * WARN 级别日志
   */
  warn(message: string, ...args: any[]) {
    this.log(LogLevel.WARN, message, ...args)
  }

  /**
   * ERROR 级别日志
   */
  error(message: string, ...args: any[]) {
    this.log(LogLevel.ERROR, message, ...args)
  }

  /**
   * FATAL 级别日志
   */
  fatal(message: string, ...args: any[]) {
    this.log(LogLevel.FATAL, message, ...args)
  }
}

// 导出单例
export const logger = Logger.getInstance()
