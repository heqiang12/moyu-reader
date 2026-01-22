/**
 * JS 规则执行器 - 核心实现
 */

import * as vm from 'vm'
import * as crypto from 'crypto'
import { httpClient } from '../http'

export interface JsRuleContext {
  key: string          // 搜索关键词
  page: number         // 当前页码
  baseUrl: string      // 基础 URL
  result: string       // 当前响应内容
  url: string         // 当前 URL
  book?: any          // 书籍对象（某些规则使用）
  java: LegadoApiAdapter  // Legado API 对象
  source?: any        // 书源对象（某些规则使用）
}

export interface JsRuleResult {
  success: boolean
  data: any
  error?: string
}

/**
 * Legado API 适配器
 */
export class LegadoApiAdapter {
  private context: Map<string, any> = new Map()
  private baseUrl: string = ''
  private currentContent: string = ''

  constructor(baseUrl: string = '') {
    this.baseUrl = baseUrl
  }

  setBaseUrl(url: string): void {
    this.baseUrl = url
  }

  setContent(content: string): void {
    this.currentContent = content
  }

  getContent(): string {
    return this.currentContent
  }

  put(key: string, value: any): any {
    this.context.set(key, value)
    return value
  }

  get(key: string): any {
    return this.context.get(key)
  }

  clear(): void {
    this.context.clear()
    this.currentContent = ''
  }

  md5Encode(str: string): string {
    return crypto.createHash('md5').update(str, 'utf8').digest('hex')
  }

  md5Encode16(str: string): string {
    return crypto.createHash('md5').update(str, 'utf8').digest('hex').substring(0, 16)
  }

  base64Encode(str: string): string {
    return Buffer.from(str, 'utf-8').toString('base64')
  }

  base64Decode(str: string): string {
    return Buffer.from(str, 'base64').toString('utf-8')
  }

  base64DecodeToByteArray(str: string): Buffer {
    return Buffer.from(str, 'base64')
  }

  timeFormat(timestamp: number): string {
    const date = new Date(timestamp)
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    const hour = String(date.getHours()).padStart(2, '0')
    const minute = String(date.getMinutes()).padStart(2, '0')
    const second = String(date.getSeconds()).padStart(2, '0')
    return `${year}/${month}/${day} ${hour}:${minute}:${second}`
  }

  getWebViewUA(): string {
    return 'Mozilla/5.0 (Linux; Android 10; Pixel 3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
  }

  async ajax(url: string): Promise<string> {
    // 实现 ajax 网络请求
    try {
      const response = await httpClient.get(url, {
        responseType: 'text',
        timeout: 10000
      })
      return String(response.data)
    } catch (e: any) {
      console.error('[JS ajax error]', e.message)
      return ''
    }
  }

  async get(url: string, headers?: Record<string, string>): Promise<string> {
    try {
      const response = await httpClient.get(url, {
        headers: headers || {},
        responseType: 'text',
        timeout: 10000
      })
      return String(response.data)
    } catch (e: any) {
      console.error('[JS get error]', e.message)
      return ''
    }
  }

  async post(url: string, body: string, headers?: Record<string, string>): Promise<string> {
    try {
      const response = await httpClient.post(url, body, {
        headers: headers || {},
        responseType: 'text',
        timeout: 10000
      })
      return String(response.data)
    } catch (e: any) {
      console.error('[JS post error]', e.message)
      return ''
    }
  }
}

/**
 * JS 规则执行器
 */
export class JsRuleExecutor {
  private timeout: number

  constructor(timeout: number = 10000) {
    this.timeout = timeout
  }

  async execute(
    script: string,
    context: JsRuleContext
  ): Promise<JsRuleResult> {
    try {
      // 准备编码加密函数
      function md5Encode(str: string): string {
        return crypto.createHash('md5').update(str, 'utf8').digest('hex')
      }
      const base64Encode = (str: string) => Buffer.from(str, 'utf-8').toString('base64')
      const base64Decode = (str: string) => Buffer.from(str, 'base64').toString('utf-8')
      const hexEncode = (str: string) => Buffer.from(str, 'utf-8').toString('hex')
      const hexDecode = (hex: string) => Buffer.from(hex, 'hex').toString('utf-8')

      // 模拟 cookie 对象
      const cookie = {
        removeCookie: (url: string) => {
          console.log('[JS] cookie.removeCookie:', url)
          // Legado 会清除对应域名的 cookie，这里只是模拟
        }
      }

      // 模拟 source 对象
      const source = context.source || {}
      // 添加常用方法
      if (!source.getKey && source.bookSourceUrl) {
        source.getKey = () => source.bookSourceUrl
      }
      if (!source.get && source.bookSourceUrl) {
        source.get = () => source.bookSourceUrl
      }
      if (!source.key && source.bookSourceUrl) {
        source.key = source.bookSourceUrl
      }

      // 创建沙箱上下文
      const sandbox = {
        ...context,
        console: {
          log: (...args: any[]) => console.log('[JS]', ...args),
          error: (...args: any[]) => console.error('[JS]', ...args),
          warn: (...args: any[]) => console.warn('[JS]', ...args)
        },
        // 常用内置函数
        encodeURIComponent,
        decodeURIComponent,
        Math,
        Date,
        JSON,
        parseInt,
        parseFloat,
        String,
        Number,
        Array,
        Object,
        RegExp,
        // 加密编码函数
        md5Encode,
        base64Encode,
        base64Decode,
        hexEncode,
        hexDecode,
        // cookie 对象
        cookie,
        // source 对象
        source,
        // java 对象（包装编码函数）
        java: new Proxy({}, {
          get: (target, prop: string | symbol) => {
            if (typeof prop !== 'string') {
              return undefined
            }

            const methods: Record<string, Function> = {
              md5Encode,
              base64Encode,
              base64Decode,
              hexEncode,
              hexDecode,
              put: (key: string, value: any) => {
                context.java.put(key, value)
                return value
              },
              get: (key: string) => context.java.get(key)
            }
            if (prop in methods) {
              return methods[prop]
            }
            // Delegate to original LegadoApiAdapter for other methods
            return (...args: any[]) => {
              if (typeof context.java[prop as string] === 'function') {
                return (context.java[prop as any])(...args)
              }
              return context.java[prop]
            }
          }
        })
      }

      const vmContext = vm.createContext(sandbox)

      // 创建并执行脚本
      const scriptObj = new vm.Script(script)
      const result = scriptObj.runInContext(vmContext, {
        timeout: this.timeout
      })

      // 等待异步操作完成
      let execution = result
      if (execution instanceof Promise) {
        execution = await execution
      }

      return {
        success: true,
        data: execution
      }
    } catch (e: any) {
      console.error('JS execution error:', e.message, e.stack)
      return {
        success: false,
        data: null,
        error: e.message
      }
    }
  }

  async executeSearchUrl(
    searchUrl: string,
    keyword: string,
    page: number = 1,
    baseUrl: string,
    source?: any
  ): Promise<{ url: string; options: any }> {
    const context: JsRuleContext = {
      key: keyword,
      page,
      baseUrl,
      result: '',
      url: '',
      java: new LegadoApiAdapter(baseUrl),
      source
    }

    // 提取 JS 代码（去掉前缀）
    const script = JsRuleExecutor.extractJsCode(searchUrl)

    const result = await this.execute(script, context)

    if (!result.success) {
      throw new Error(`JS searchUrl execution failed: ${result.error}`)
    }

    // 解析返回值
    let url: string = ''
    let options: any = {}

    const data = result.data

    if (typeof data === 'string') {
      if (data.includes(',')) {
        const parts = data.split(',')
        url = parts[0]
        try {
          options = JSON.parse(parts.slice(1).join(','))
        } catch {
          // JSON 解析失败，忽略选项
        }
      } else {
        url = data
      }
    } else if (data !== undefined && data !== null) {
      if (data.url && typeof data.url === 'string') {
        url = data.url
      } else if (typeof data === 'object' && data.url) {
        url = data.url
      } else {
        url = String(data)
      }
      options = data.options || {}
    }

    return { url, options }
  }

  static isJsRule(rule: string): boolean {
    return rule.startsWith('@js:') || rule.startsWith('<js>') || rule.startsWith('js:')
  }

  static extractJsCode(rule: string): string {
    if (rule.startsWith('@js:')) {
      return rule.substring(4)
    }
    if (rule.startsWith('<js>')) {
      return rule.substring(5).replace('</js>', '')
    }
    if (rule.startsWith('js:')) {
      return rule.substring(3)
    }
    return rule
  }

  async executeFieldRule(
    rule: string,
    itemContent: string,
    context: Partial<JsRuleContext>
  ): Promise<string> {
    const fullContext: JsRuleContext = {
      key: context.key || '',
      page: context.page || 1,
      baseUrl: context.baseUrl || '',
      result: itemContent,
      url: '',
      java: new LegadoApiAdapter(context.baseUrl || ''),
      book: context.book || {},
      source: context.source
    }

    // 提取 JS 代码（去掉前缀）
    const script = JsRuleExecutor.extractJsCode(rule)

    const result = await this.execute(script, fullContext)

    if (!result.success) {
      console.warn(`JS field rule execution failed: ${result.error}`)
      return ''
    }

    return String(result.data || '')
  }
}

// 导出单例
export const jsRuleExecutor = new JsRuleExecutor(10000)
