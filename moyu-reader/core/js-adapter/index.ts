import { createHash } from 'crypto'
import * as cheerio from 'cheerio'
import { httpClient } from '../http'

/**
 * Legado Java API 适配层
 * 模拟阅读 app 的 JavaScript 环境
 */
export class LegadoApiAdapter {
  private context: Map<string, any> = new Map()
  private baseUrl: string = ''
  private currentContent: string = ''
  private headers: Record<string, string> = {}

  constructor(baseUrl: string = '') {
    this.baseUrl = baseUrl
  }

  /**
   * 设置上下文变量
   */
  setBaseUrl(url: string): void {
    this.baseUrl = url
  }

  /**
   * 设置当前内容（用于 @get:, @put: 规则）
   */
  setContent(content: string): void {
    this.currentContent = content
  }

  /**
   * 获取当前内容
   */
  getContent(): string {
    return this.currentContent
  }

  /**
   * 存储值（模拟 java.put()）
   * @returns 存储的值
   */
  put(key: string, value: any): any {
    this.context.set(key, value)
    return value  // 返回存储的值
  }

  /**
   * 获取存储的值（模拟 java.get()）
   */
  get(key: string): any {
    return this.context.get(key)
  }

  /**
   * MD5 编码
   */
  md5Encode(str: string): string {
    return createHash('md5').update(str, 'utf8').digest('hex')
  }

  /**
   * 从 JSONPath 获取字符串
   * 简化实现，实际需要 JSONPath 库
   */
  getString(path: string): string {
    try {
      const json = JSON.parse(this.currentContent)
      // 简单的 JSONPath 实现
      if (path.startsWith('$.')) {
        const keys = path.substring(2).split('.')
        let result = json
        for (const key of keys) {
          if (result === undefined || result === null) return ''
          result = result[key]
        }
        return String(result || '')
      }
      return String(json[path] || '')
    } catch (e) {
      return ''
    }
  }

  /**
   * 发送 HTTP 请求
   * 支持格式: "url" 或 "url,{options}"
   */
  async ajax(urlOrOptions: string): Promise<string> {
    try {
      // 解析 URL 和选项
      let url: string
      let options: any = {}

      if (urlOrOptions.includes(',')) {
        const parts = urlOrOptions.split(',')
        url = parts[0]
        try {
          options = JSON.parse(parts.slice(1).join(','))
        } catch {
          // JSON 解析失败，忽略选项
        }
      } else {
        url = urlOrOptions
      }

      // 处理相对路径
      if (!url.startsWith('http') && this.baseUrl) {
        url = this.resolveUrl(this.baseUrl, url)
      }

      // 合并 headers
      const requestHeaders = {
        ...this.headers,
        ...(options.headers || {})
      }

      // 发送请求
      let response
      if (options.method === 'POST') {
        response = await httpClient.post(url, options.body, {
          headers: requestHeaders,
          responseType: 'arraybuffer'
        })
      } else {
        response = await httpClient.get(url, {
          headers: requestHeaders,
          responseType: 'arraybuffer'
        })
      }

      // 解码响应
      const buffer = response.data as any
      const decoder = new TextDecoder('utf-8')
      return decoder.decode(new Uint8Array(buffer))
    } catch (e: any) {
      throw new Error(`ajax failed: ${e.message}`)
    }
  }

  /**
   * 获取 WebView User-Agent
   */
  getWebViewUA(): string {
    return 'Mozilla/5.0 (Linux; Android 10; Pixel 3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
  }

  /**
   * 时间格式化
   * 简化实现，支持时间戳到字符串的转换
   */
  timeFormat(timestamp: number): string {
    const date = new Date(timestamp)
    return date.toISOString().split('T')[0] // 返回 YYYY-MM-DD
  }

  /**
   * Hex 解码为字符串
   */
  hexDecodeToString(hex: string): string {
    try {
      const bytes: number[] = []
      for (let i = 0; i < hex.length; i += 2) {
        bytes.push(parseInt(hex.substr(i, 2), 16))
      }
      return Buffer.from(bytes).toString('utf8')
    } catch (e) {
      return ''
    }
  }

  /**
   * UTF8 编码为 hex 字符串
   */
  hexEncodeToString(utf8: string): string {
    return Buffer.from(utf8, 'utf8').toString('hex')
  }

  /**
   * Base64 解码
   */
  base64DecodeToString(base64: string): string {
    try {
      return Buffer.from(base64, 'base64').toString('utf8')
    } catch (e) {
      return ''
    }
  }

  /**
   * Base64 编码
   */
  base64EncodeToString(utf8: string): string {
    return Buffer.from(utf8, 'utf8').toString('base64')
  }

  /**
   * 文本转简体（简化实现，仅返回原文本）
   * 实际需要 opencc 或类似库
   */
  t2s(text: string): string {
    // TODO: 实现简繁转换
    return text
  }

  /**
   * AES Base64 解密
   */
  async aesBase64DecodeToString(
    encryptedData: string,
    key: string,
    algorithm: string = 'AES/CBC/PKCS5Padding',
    iv?: string
  ): Promise<string> {
    try {
      // 这里需要 crypto 库支持
      // 简化实现，返回空字符串
      console.warn('aesBase64DecodeToString not fully implemented')
      return ''
    } catch (e) {
      return ''
    }
  }

  /**
   * 日志输出
   */
  log(...args: any[]): void {
    console.log('[Legado API]', ...args)
  }

  /**
   * 获取规则 URL
   */
  getRuleUrl(): string {
    return this.baseUrl
  }

  /**
   * 解析 URL（处理相对路径）
   */
  private resolveUrl(baseUrl: string, url: string): string {
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('//')) {
      return url.startsWith('//') ? 'https:' + url : url
    }

    if (url.startsWith('/')) {
      const base = new URL(baseUrl)
      return base.origin + url
    }

    return new URL(url, baseUrl).href
  }

  /**
   * 清空上下文
   */
  clear(): void {
    this.context.clear()
    this.currentContent = ''
    this.headers = {}
  }

  /**
   * 设置请求头
   */
  setHeaders(headers: Record<string, string>): void {
    this.headers = headers
  }

  /**
   * 获取请求头
   */
  getHeaders(): Record<string, string> {
    return this.headers
  }
}
