/**
 * 通用书源兼容引擎
 * 
 * 设计目标：
 * 1. 支持多种协议：HTTP/HTTPS
 * 2. 支持多种方法：GET/POST
 * 3. 支持多种响应格式：HTML/JSON
 * 4. 支持多种解析规则：CSS选择器/XPath/JSONPath/正则
 * 5. 自动探测和容错
 * 6. 支持 GBK 等编码
 */

import * as http from 'http'
import * as https from 'https'
import * as cheerio from 'cheerio'
import { JSONPath } from 'jsonpath-plus'
import * as iconv from 'iconv-lite'

// ==================== 类型定义 ====================

/** HTTP请求选项 */
export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  headers?: Record<string, string>
  body?: string | Record<string, any>
  timeout?: number
  encoding?: BufferEncoding
  charset?: string
  webView?: boolean
}

/** 解析器类型 */
export type ParserType = 'css' | 'xpath' | 'jsonpath' | 'regex' | 'auto'

/** 解析规则 */
export interface ParseRule {
  type?: ParserType
  rule: string
  replaceRegex?: string
  replacement?: string
}

/** 搜索结果项 */
export interface SearchResult {
  name: string
  author: string
  bookUrl: string
  coverUrl?: string
  intro?: string
  kind?: string
  lastChapter?: string
  wordCount?: string
  sourceId: string
  sourceName: string
}

/** 章节项 */
export interface ChapterResult {
  title: string
  url: string
  index: number
}

// ==================== 核心引擎 ====================

export class UniversalSourceEngine {
  private baseUrl: string
  private sourceName: string

  constructor(baseUrl: string, sourceName: string = 'Unknown') {
    this.baseUrl = baseUrl.replace(/\/$/, '')
    this.sourceName = sourceName
  }

  // ==================== HTTP请求 ====================

  /**
   * 发送HTTP请求
   */
  async request(url: string, options: RequestOptions = {}): Promise<string> {
    let parsedUrl: URL
    
    // 尝试处理 URL，如果失败则尝试 http
    try {
      parsedUrl = new URL(url)
    } catch {
      // 如果 https 失败，尝试 http
      const httpUrl = url.replace('https://', 'http://')
      parsedUrl = new URL(httpUrl)
    }
    
    const isHttps = parsedUrl.protocol === 'https:'
    const hostname = parsedUrl.hostname
    const port = parsedUrl.port || (isHttps ? 443 : 80)
    const path = parsedUrl.pathname + parsedUrl.search

    const method = (options.method || 'GET').toUpperCase() as 'GET' | 'POST' | 'PUT' | 'DELETE'
    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.8,en;q=0.5',
      ...options.headers
    }

    // 处理body
    let body: string | undefined
    if (options.body) {
      if (typeof options.body === 'string') {
        body = options.body
      } else {
        body = JSON.stringify(options.body)
        headers['Content-Type'] = 'application/json'
      }
    }
    if (body) {
      headers['Content-Length'] = Buffer.byteLength(body).toString()
    }

    return new Promise((resolve, reject) => {
      const reqOptions: http.RequestOptions & { rejectUnauthorized?: boolean } = { 
        hostname, 
        port, 
        path, 
        method, 
        headers, 
        timeout: options.timeout || 15000,
        // 跳过 SSL 证书验证（处理过期证书）
        rejectUnauthorized: false
      }
      
      const req = (isHttps ? https : http).request(reqOptions, (res) => {
        const chunks: Buffer[] = []
        res.on('data', chunk => chunks.push(chunk))
        res.on('end', () => {
          const buffer = Buffer.concat(chunks)
          let content = buffer.toString()
          
          // 尝试检测并转换 GBK 编码
          if (options.charset && options.charset.toLowerCase() === 'gbk') {
            try {
              content = iconv.decode(buffer, 'GBK')
            } catch (e) {
              console.warn(`[${this.sourceName}] GBK decode failed:`, e)
            }
          } else {
            // 自动检测编码
            const charset = this.detectCharset(buffer, res.headers as Record<string, string>)
            if (charset && charset.toLowerCase() !== 'utf-8') {
              try {
                content = iconv.decode(buffer, charset)
              } catch (e) {
                console.warn(`[${this.sourceName}] Charset ${charset} decode failed:`, e)
              }
            }
          }
          
          resolve(content)
        })
        res.on('error', reject)
      })

      req.on('error', reject)
      req.setTimeout(options.timeout || 15000, () => {
        req.destroy()
        reject(new Error('Request timeout'))
      })

      if (body) req.write(body)
      req.end()
    })
  }

  /**
   * 检测响应编码
   */
  private detectCharset(buffer: Buffer, headers: Record<string, string>): string | null {
    // 1. 从 Content-Type 头获取
    const contentType = headers['content-type'] || headers['Content-Type'] || ''
    const charsetMatch = contentType.match(/charset=([\w-]+)/i)
    if (charsetMatch) {
      return charsetMatch[1]
    }

    // 2. 从 HTML meta 标签获取
    const prefix = buffer.slice(0, 1024).toString('utf-8')
    const metaMatch = prefix.match(/charset=["']?([\w-]+)/i)
    if (metaMatch) {
      return metaMatch[1]
    }

    return null
  }

  // ==================== 响应检测 ====================

  /**
   * 检测响应类型
   */
  detectResponseType(content: string): 'html' | 'json' {
    const trimmed = content.trim()
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        JSON.parse(trimmed)
        return 'json'
      } catch {}
    }
    return 'html'
  }

  // ==================== URL处理 ====================

  /**
   * 解析URL模板
   */
  parseUrlTemplate(template: string, data: Record<string, any>): string {
    let url = template
    
    // 替换变量 {{$.field}} 或 {{field}}
    url = url.replace(/\{\{([^}]+)\}\}/g, (_, varPath) => {
      varPath = varPath.trim()
      // 移除 $ 前缀
      if (varPath.startsWith('$')) {
        varPath = varPath.slice(1)
      }
      // 处理路径 like .field.nested
      const value = this.getNestedValue(data, varPath)
      return value !== undefined ? String(value) : ''
    })
    
    return url
  }

  /**
   * 获取嵌套值
   */
  getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((o, k) => o?.[k], obj)
  }

    /**
     * 解析相对URL（支持 ## 替换规则）
     * @param url 要解析的URL
     * @param refererUrl  Referer URL，用于解析相对路径（可选）
     */
    resolveUrl(url: string, refererUrl?: string): string {
      if (url.startsWith('http://') || url.startsWith('https://')) {
        return url
      }
      if (url.startsWith('//')) {
        return 'https:' + url
      }

      // 处理 Legado 的 ## URL 替换规则
      if (url.includes('##')) {
        const parts = url.split('##')
        if (parts.length >= 2) {
          const regex = new RegExp(parts[0], 'g')
          url = url.replace(regex, parts[1] || '')
        }
      }

      // 如果URL以/开头，直接添加到基础URL
      if (url.startsWith('/')) {
        return this.baseUrl + url
      }

      // 如果有referer URL，尝试从中提取路径
      if (refererUrl) {
        try {
          const referer = new URL(refererUrl)
          // 如果URL不包含协议和主机，从referer路径解析
          if (!url.startsWith('http')) {
            const refererPath = referer.pathname.replace(/\/[^\/]*$/, '/')
            return referer.origin + refererPath + url
          }
        } catch {}
      }

      // 默认添加到基础URL
      return this.baseUrl + '/' + url
    }

  // ==================== 解析器 ====================

  /**
   * 解析单个值
   */
  parseValue(content: string, rule: ParseRule, context?: any): string {
    const { type = 'auto', rule: ruleStr, replaceRegex, replacement } = rule

    let result = ''

    // 检测响应类型
    const responseType = this.detectResponseType(content)
    
    try {
      if (type === 'jsonpath' || (type === 'auto' && responseType === 'json')) {
        const jsonData = JSON.parse(content)
        const jsonResult = JSONPath({ path: ruleStr, json: jsonData })
        result = jsonResult.length > 0 ? String(jsonResult[0]) : ''
      } else {
        // HTML 解析
        const $ = cheerio.load(content)
        
        // 处理 Legado 格式规则: element@attr 或 element@text
        if (ruleStr.includes('@')) {
          const parts = ruleStr.split('@')
          let selector = parts[0]
          const attr = parts[1]
          
          // 处理数组索引: element.0 或 element.-1
          const indexMatch = selector.match(/^([^\.\s]+)\.(-?\d+)$/)
          if (indexMatch) {
            selector = indexMatch[1]
            let index = parseInt(indexMatch[2])
            const elements = $(selector)
            
            // 处理负索引（倒数第 N 个）
            if (index < 0) {
              index = elements.length + index
            }
            
            const el = elements.eq(index)
            
            // 处理 textNodes
            if (attr === 'textNodes') {
              const textNodes: string[] = []
              el.contents().each((_, node) => {
                if (node.type === 'text') {
                  const text = node.data?.trim()
                  if (text) textNodes.push(text)
                }
              })
              result = textNodes.join(' ')
            } else if (attr === 'text') {
              result = el.text()?.trim() || ''
            } else {
              result = el.attr(attr) || ''
            }
          } else {
            const elements = $(selector)
            
            // 处理 textNodes
            if (attr === 'textNodes') {
              const textNodes: string[] = []
              elements.contents().each((_, node) => {
                if (node.type === 'text') {
                  const text = node.data?.trim()
                  if (text) textNodes.push(text)
                }
              })
              result = textNodes.join(' ')
            } else if (attr === 'text') {
              result = elements.text()?.trim() || ''
            } else if (attr === 'html') {
              result = elements.html() || ''
            } else if (attr === 'all') {
              result = elements.toString() || ''
            } else {
              result = elements.attr(attr) || ''
            }
          }
        } else {
          result = $(ruleStr).text()?.trim() || ''
        }
      }
    } catch (e) {
      // 解析失败，返回空
    }

    // 应用替换规则（##正则##替换）
    if (ruleStr.includes('##')) {
      const regexParts = ruleStr.split('##')
      if (regexParts.length >= 2) {
        try {
          const regex = new RegExp(regexParts[1], 'g')
          result = result.replace(regex, regexParts[2] || '')
        } catch {}
      }
    }

    // 应用显式替换规则
    if (replaceRegex && replacement !== undefined) {
      try {
        const regex = new RegExp(replaceRegex, 'g')
        result = result.replace(regex, replacement)
      } catch {}
    }

    return result
  }

  /**
   * 解析列表
   */
  parseList(content: string, listRule: ParseRule, itemRules: Record<string, ParseRule>): any[] {
    const items: any[] = []
    const responseType = this.detectResponseType(content)

    try {
      if (responseType === 'json') {
        // JSON 解析
        const jsonData = JSON.parse(content)
        const jsonResult = JSONPath({ path: listRule.rule, json: jsonData })
        const rawItems = jsonResult.length === 1 && Array.isArray(jsonResult[0]) ? jsonResult[0] : jsonResult

        for (const rawItem of rawItems) {
          const item: any = {}
          for (const [key, ruleObj] of Object.entries(itemRules)) {
            const ruleStr = typeof ruleObj === 'string' ? ruleObj : (ruleObj.rule || '')
            item[key] = this.parseValue(String(rawItem), { rule: ruleStr }, rawItem)
          }
          if (item.name && item.bookUrl) {
            items.push(item)
          }
        }
      } else {
        // HTML 解析 - 使用原始 cheerio 实例解析每个元素
        const $ = cheerio.load(content)
        const rawElements = $(listRule.rule).toArray()

        for (const rawElement of rawElements) {
          const item: any = {}
          const $el = $(rawElement)

          for (const [key, ruleObj] of Object.entries(itemRules)) {
            const ruleStr = typeof ruleObj === 'string' ? ruleObj : (ruleObj.rule || '')
            item[key] = this.parseElementValue($el, ruleStr)
          }

          // 过滤无效项
          if (item.name && item.bookUrl) {
            items.push(item)
          }
        }
      }
    } catch (e) {
      console.error(`[${this.sourceName}] Parse list failed:`, e)
    }

    return items
  }

  /**
   * 解析单个元素的属性值
   */
  private parseElementValue($el: cheerio.Cheerio<any>, ruleStr: string): string {
    let value = ''

    // 分离选择器和替换规则
    let selector = ruleStr
    let replacePattern = ''
    let replaceReplacement = ''

    if (ruleStr.includes('##')) {
      const parts = ruleStr.split('##')
      selector = parts[0]
      replacePattern = parts[1] || ''
      replaceReplacement = parts[2] || ''
    }

    try {
      if (selector.includes('@')) {
        const selectorParts = selector.split('@')
        let sel = selectorParts[0]
        const attr = selectorParts[1] || 'text'

        // 处理索引: element.0 或 element.-1 或 element.1
        const indexMatch = sel.match(/^([^\.\s]+)\.(\d+|-?\d+)$/)
        if (indexMatch) {
          sel = indexMatch[1]
          let index = parseInt(indexMatch[2])
          const elements = $el.find(sel)

          // 处理负索引
          if (index < 0) {
            index = Math.max(0, elements.length + index)
          }

          const el = elements.eq(index)

          if (attr === 'textNodes') {
            const textNodes: string[] = []
            el.contents().each((_, node) => {
              if (node.type === 'text') {
                const text = node.data?.trim()
                if (text) textNodes.push(text)
              }
            })
            value = textNodes.join(' ')
          } else if (attr === 'text') {
            value = el.text()?.trim() || ''
          } else if (attr === 'html') {
            value = el.html() || ''
          } else if (attr === 'all') {
            value = el.toString() || ''
          } else {
            value = el.attr(attr) || ''
          }
        } else {
          const elements = $el.find(sel)

          if (attr === 'textNodes') {
            const textNodes: string[] = []
            elements.contents().each((_, node) => {
              if (node.type === 'text') {
                const text = node.data?.trim()
                if (text) textNodes.push(text)
              }
            })
            value = textNodes.join(' ')
          } else if (attr === 'text') {
            value = elements.text()?.trim() || ''
          } else if (attr === 'html') {
            value = elements.html() || ''
          } else if (attr === 'all') {
            value = elements.toString() || ''
          } else {
            value = elements.attr(attr) || ''
          }
        }
      } else if (selector) {
        value = $el.find(selector).text()?.trim() || ''
      }
    } catch {}

    // 应用替换规则
    if (replacePattern) {
      try {
        const regex = new RegExp(replacePattern, 'g')
        value = value.replace(regex, replaceReplacement)
      } catch {}
    }

    return value
  }

  // ==================== 搜索 ====================

  /**
   * 搜索书籍
   */
  async search(keyword: string, searchUrl: string, rules: any): Promise<SearchResult[]> {
    const results: SearchResult[] = []

    try {
      // 解析 Legado 格式的 searchUrl: "URL, {method: 'post', body: '...'}"
      let finalUrl = searchUrl
      let requestOptions: RequestOptions = {}

      const jsonMatch = searchUrl.match(/^(.+?),\s*(\{.+\})$/s)
      if (jsonMatch) {
        finalUrl = jsonMatch[1].trim()
        try {
          const config = JSON.parse(jsonMatch[2])
          requestOptions = {
            method: config.method?.toUpperCase() as 'GET' | 'POST' | 'PUT' | 'DELETE' | undefined,
            body: config.body,
            headers: config.headers,
            charset: config.charset
          }
          // 为 POST 请求设置默认 Content-Type
          if (requestOptions.method === 'POST' && !requestOptions.headers?.['Content-Type']) {
            requestOptions.headers = {
              ...requestOptions.headers,
              'Content-Type': 'application/x-www-form-urlencoded'
            }
          }
        } catch (e) {
          console.warn(`[${this.sourceName}] Failed to parse searchUrl config:`, e)
        }
      }

      // 替换模板变量（不编码，因为某些服务器要求原始字符）
      finalUrl = this.parseUrlTemplate(finalUrl, { key: keyword })

      // 处理相对 URL
      if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
        finalUrl = this.resolveUrl(finalUrl)
      }

      // 如果有 body，也替换其中的变量（不编码）
      if (requestOptions.body && typeof requestOptions.body === 'string') {
        requestOptions.body = this.parseUrlTemplate(requestOptions.body, { key: keyword })
      }

      // 发送请求
      const content = await this.request(finalUrl, requestOptions)

      // 解析列表
      const items = this.parseList(content, { rule: rules.bookList }, {
        name: { rule: rules.name },
        author: { rule: rules.author },
        bookUrl: { rule: rules.bookUrl },
        coverUrl: { rule: rules.coverUrl },
        intro: { rule: rules.intro },
        kind: { rule: rules.kind },
        lastChapter: { rule: rules.lastChapter },
        wordCount: { rule: rules.wordCount }
      })

      // 处理结果
      for (const item of items) {
        results.push({
          name: item.name || 'Unknown',
          author: item.author || 'Unknown',
          bookUrl: this.resolveUrl(item.bookUrl || ''),
          coverUrl: item.coverUrl ? this.resolveUrl(item.coverUrl) : undefined,
          intro: item.intro,
          kind: item.kind,
          lastChapter: item.lastChapter,
          wordCount: item.wordCount,
          sourceId: this.baseUrl,
          sourceName: this.sourceName
        })
      }
    } catch (e) {
      console.error(`[${this.sourceName}] Search failed:`, e)
    }

    return results
  }

  // ==================== 目录 ====================

  /**
   * 获取目录
   * @param bookUrl 书籍URL
   * @param rules 解析规则
   * @param chapterUrlRule 章节URL替换规则（可选）
   */
  async getChapters(bookUrl: string, rules: any, chapterUrlRule?: string): Promise<ChapterResult[]> {
    const chapters: ChapterResult[] = []

    try {
      // 获取书籍页
      let content = await this.request(bookUrl)
      let $ = cheerio.load(content)

      // 检测是否是下载页面（有 "在线阅读_目录" 链接）
      const readLink = $('a[id="read_book"]:contains("在线阅读")').attr('href') ||
                       $('a[id="read_book"]:contains("目录")').attr('href') ||
                       $('a[href*="/txtml_"]').attr('href')

      if (readLink) {
        // 跳转到目录页面
        const catalogUrl = readLink.startsWith('http') ? readLink : this.resolveUrl(readLink)
        content = await this.request(catalogUrl)
        $ = cheerio.load(content)
      }

      const responseType = this.detectResponseType(content)

      if (responseType === 'json') {
        // JSON API 响应
        const jsonData = JSON.parse(content)

        // 如果是详情页，需要提取参数构建目录URL
        if (!Array.isArray(jsonData.data)) {
          // 构建目录URL
          const bookData = jsonData.data
          const catalogUrl = this.parseUrlTemplate(rules.chapterUrl || '/catalog', bookData)
          const catalogContent = await this.request(this.resolveUrl(catalogUrl))
          const catalogJson = JSON.parse(catalogContent)

          // 解析章节列表
          const chapterList = JSONPath({ path: rules.chapterList || '$.data', json: catalogJson })
          const chaptersData = chapterList.length === 1 && Array.isArray(chapterList[0]) ? chapterList[0] : chapterList

          for (let i = 0; i < chaptersData.length; i++) {
            const ch = chaptersData[i]
            let title = this.parseValue(String(ch), { rule: rules.chapterName }, ch)
            let url = this.parseValue(String(ch), { rule: rules.chapterUrl }, ch)

            if (title && url) {
              chapters.push({
                title,
                url: this.resolveUrl(url, bookUrl),
                index: i
              })
            }
          }
        }
      } else {
        // HTML 响应 - 查找目录列表
        // 尝试多种方式获取章节列表
        let chapterEls: any[] = []

        // 方式1: 直接使用规则
        if (rules.chapterList) {
          const chapterListEl = $(rules.chapterList)
          if (chapterListEl.length > 0) {
            chapterEls = chapterListEl.find('a').toArray()
          }
        }

        // 方式2: 自动探测
        if (chapterEls.length === 0) {
          const autoSelectors = [
            '#yulan li a',
            '#yulan a',
            '.chapterlist a',
            '.mlfy_list a',
            'ul.chapterlist a',
            'li a[href*="/t/"]',
            'li a[href*="qiushu.info"]'
          ]

          for (const selector of autoSelectors) {
            const els = $(selector)
            if (els.length > 10) {
              chapterEls = els.toArray()
              break
            }
          }
        }

        // 解析章节
        for (let i = 0; i < Math.min(chapterEls.length, 500); i++) {
          const el = chapterEls[i]
          const $el = $(el)
          let title = $el.text()?.trim() || ''
          let url = $el.attr('href') || ''

          // 清理标题
          title = title.replace(/正文卷.|正文.|VIP卷.|默认卷.|卷_|VIP章节.|免费章节./g, '').trim()

          if (title && url) {
            // URL转换：使用书源配置的规则，如果没有配置则保留原始URL
            let finalUrl = this.applyChapterUrlRule(url, chapterUrlRule)

            // 确保URL是绝对路径，传入bookUrl作为referer用于解析相对路径
            finalUrl = this.resolveUrl(finalUrl, bookUrl)
            
            chapters.push({
              title,
              url: finalUrl,
              index: chapters.length
            })
          }
        }
      }
    } catch (e) {
      console.error(`[${this.sourceName}] Get chapters failed:`, e)
    }

    return chapters
  }

  /**
   * 应用章节URL替换规则
   * 格式: href##正则##替换
   * 例如: href##www\.qiushu\.info\/t##wap\.80zw\.la
   */
  private applyChapterUrlRule(url: string, chapterUrlRule?: string): string {
    if (!chapterUrlRule || !url) return url
    
    // 解析规则: href##正则##替换
    const parts = chapterUrlRule.split('##')
    if (parts.length < 2) {
      return url
    }
    
    const regexPattern = parts[1]
    const replacement = parts[2] || ''
    
    try {
      const regex = new RegExp(regexPattern, 'g')
      return url.replace(regex, replacement)
    } catch (e) {
      console.warn(`[${this.sourceName}] Invalid chapter URL regex: ${regexPattern}`)
      return url
    }
  }

  // ==================== 正文 ====================

  /**
   * 获取正文
   */
  async getContent(chapterUrl: string, rules: any): Promise<{ title: string; content: string; nextUrl?: string }> {
    let lastError: Error | null = null
    const urlsToTry = [chapterUrl]

    // 如果URL包含 wap.80zw.la，尝试原始的 qiushu.info URL
    if (chapterUrl.includes('wap.80zw.la/t/')) {
      const originalUrl = chapterUrl.replace('wap.80zw.la/t/', 'www.qiushu.info/t/')
      urlsToTry.push(originalUrl)
    }

    for (const url of urlsToTry) {
      try {
        console.log(`[${this.sourceName}] Fetching content from: ${url}`)
        const contentHtml = await this.request(url)
        const $ = cheerio.load(contentHtml)

        let text = ''

        // 如果规则中定义了 content，使用 parseValue 解析（支持 @textNodes）
        if (rules.content) {
          text = this.parseValue(contentHtml, { rule: rules.content })
          console.log(`[${this.sourceName}] Using rule content: "${rules.content}" (${text.length} chars)`)
        }

        // 如果规则解析失败或没有规则，使用回退选择器
        if (!text || text.length < 50) {
          const contentSelectors = [
            '.book_content',  // 八零小说使用的选择器
            '#content',
            '#nr1',
            '.content',
            '.nr1',
            '.novelContent',
            '#textbox',
            '.article_content'
          ]

          for (const selector of contentSelectors) {
            const el = $(selector)
            if (el.length > 0) {
              text = el.text()?.trim() || ''
              if (text.length > 50) {  // 确保找到的内容足够长
                console.log(`[${this.sourceName}] Found content with fallback selector: ${selector} (${text.length} chars)`)
                break
              }
            }
          }
        }

        // 如果标准选择器没找到，尝试获取 body 中的主要文本
        if (!text || text.length < 50) {
          // 排除导航、脚本等非内容区域
          const mainContent = $('body').clone()
          mainContent.find('script, style, nav, header, footer, .ad, .comment').remove()
          text = mainContent.text()?.trim() || ''
          console.log(`[${this.sourceName}] Fallback content length: ${text.length} chars`)
        }

        // 清理正文 - 处理 HTML 实体
        text = text.replace(/&nbsp;/g, ' ')  // 先把 &nbsp; 替换为空格
        text = text.replace(/\s+/g, ' ').trim()

        // 应用 replaceRegex 清理规则（支持数组形式）
        if (rules.replaceRegex) {
          const regexes = Array.isArray(rules.replaceRegex) ? rules.replaceRegex : [rules.replaceRegex]
          for (const regexPattern of regexes) {
            if (typeof regexPattern === 'string') {
              try {
                // 支持格式: "pattern" 或 "pattern##replacement"
                const parts = regexPattern.split('##')
                const pattern = parts[0]
                const replacement = parts[1] || ''
                const regex = new RegExp(pattern, 'g')
                text = text.replace(regex, replacement)
                console.log(`[${this.sourceName}] Applied replaceRegex: ${pattern}`)
              } catch (e) {
                console.warn(`[${this.sourceName}] Invalid replaceRegex: ${regexPattern}`, e)
              }
            }
          }
        }

        // 如果内容仍然为空，跳过此URL尝试下一个
        if (!text || text.length < 50) {
          console.log(`[${this.sourceName}] Content too short or empty, trying next URL`)
          continue
        }

        // 获取标题
        const titleEl = $('h1, .chapter_title, .title, #pt_next, .book_title')
        const title = titleEl.text()?.trim() || ''

        // 获取下一章URL
        let nextUrl: string | undefined
        const nextSelectors = [
          '#pt_next a',
          '.pt_next a',
          'a:contains("下一章")',
          'a:contains("下一页")',
          '.next_chapter a'
        ]

        for (const selector of nextSelectors) {
          const nextEl = $(selector)
          if (nextEl.length > 0) {
            nextUrl = nextEl.attr('href')
            if (nextUrl) {
              nextUrl = this.resolveUrl(nextUrl)
              break
            }
          }
        }

        return { title, content: text, nextUrl }
      } catch (e) {
        lastError = e as Error
        console.warn(`[${this.sourceName}] Failed to fetch from ${url}:`, e)
        // 继续尝试下一个URL
      }
    }

    // 所有URL都失败了
    throw lastError || new Error('Failed to fetch chapter content from all URLs')
  }
}

export const universalSourceEngine = new UniversalSourceEngine('')
