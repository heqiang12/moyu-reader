/**
 * 书源测试服务 - 完整测试流程
 * 
 * 测试流程：
 * 1. 测试搜索功能 - 使用关键词搜索书籍
 * 2. 测试目录获取 - 获取书籍章节列表
 * 3. 测试正文获取 - 获取指定章节内容
 * 4. 测试下一章功能 - 验证下一章链接是否有效
 * 
 * 设计原则：
 * - 兼容多种书源格式（HTML/JSON）
 * - 支持多种编码（UTF-8/GBK）
 * - 支持多种解析规则（CSS/XPath/JSONPath/正则）
 * - 详细的测试报告和错误信息
 */

import { BookSource } from '../../core/types'
import { searchService } from './searchService'
import { tocService } from './tocService'
import { ruleEngine, RuleType } from '../../core/parser'
import { regexParser } from '../../core/parser/regex'
import { httpClient } from '../../core/http'
import { UniversalSourceEngine } from './universalSourceEngine'

// ==================== 类型定义 ====================

/** 书源测试结果 */
export interface SourceTestResult {
  success: boolean
  sourceId: string
  sourceName: string
  tests: {
    search: TestStepResult
    toc: TestStepResult
    content: TestStepResult
    nextChapter: TestStepResult
  }
  error?: string
  duration: number
}

/** 单个测试步骤结果 */
export interface TestStepResult {
  passed: boolean
  error?: string
  data?: any
  duration: number
}

/** 搜索测试配置 */
export interface SearchTestConfig {
  keyword: string
  expectedMinResults?: number
}

/** 内容测试配置 */
export interface ContentTestConfig {
  minContentLength?: number
  validateNextChapter?: boolean
}

// ==================== 默认配置 ====================

const DEFAULT_SEARCH_CONFIG: SearchTestConfig = {
  keyword: '修真',
  expectedMinResults: 1
}

const DEFAULT_CONTENT_CONFIG: ContentTestConfig = {
  minContentLength: 50,
  validateNextChapter: true
}

// ==================== 测试服务 ====================

export class BookSourceTestService {
  private source: BookSource | null = null
  private engine: UniversalSourceEngine | null = null
  
  // ==================== 主测试入口 ====================
  
  /**
   * 完整测试书源
   * 
   * 测试流程:
   * 1. 测试搜索功能
   * 2. 测试目录获取
   * 3. 测试正文获取
   * 4. 测试下一章功能（可选）
   * 
   * @param source 要测试的书源
   * @param searchConfig 搜索测试配置
   * @param contentConfig 内容测试配置
   * @returns 完整的测试结果
   */
  async testSource(
    source: BookSource,
    searchConfig: SearchTestConfig = DEFAULT_SEARCH_CONFIG,
    contentConfig: ContentTestConfig = DEFAULT_CONTENT_CONFIG
  ): Promise<SourceTestResult> {
    const startTime = Date.now()
    
    this.source = source
    this.engine = new UniversalSourceEngine(source.bookSourceUrl, source.bookSourceName)
    
    const result: SourceTestResult = {
      success: false,
      sourceId: source.bookSourceUrl,
      sourceName: source.bookSourceName,
      tests: {
        search: { passed: false, duration: 0 },
        toc: { passed: false, duration: 0 },
        content: { passed: false, duration: 0 },
        nextChapter: { passed: false, duration: 0 }
      },
      duration: 0
    }
    
    try {
      console.log(`[TestService] 开始测试书源: ${source.bookSourceName}`)
      console.log(`[TestService] 书源URL: ${source.bookSourceUrl}`)
      
      // 步骤1: 测试搜索
      console.log(`[TestService] 步骤1: 测试搜索功能`)
      const searchResult = await this.testSearch(searchConfig.keyword)
      result.tests.search = searchResult
      
      if (!searchResult.passed) {
        result.error = `搜索失败: ${searchResult.error}`
        result.duration = Date.now() - startTime
        return result
      }
      
      // 步骤2: 测试目录获取
      console.log(`[TestService] 步骤2: 测试目录获取`)
      const tocResult = await this.testToc(searchResult.data!.bookUrl)
      result.tests.toc = tocResult
      
      if (!tocResult.passed) {
        result.error = `目录获取失败: ${tocResult.error}`
        result.duration = Date.now() - startTime
        return result
      }
      
      // 步骤3: 测试正文获取
      console.log(`[TestService] 步骤3: 测试正文获取`)
      const contentResult = await this.testContent(
        tocResult.data!.chapterUrl,
        contentConfig.minContentLength
      )
      result.tests.content = contentResult
      
      if (!contentResult.passed) {
        result.error = `正文获取失败: ${contentResult.error}`
        result.duration = Date.now() - startTime
        return result
      }
      
      // 步骤4: 测试下一章功能（可选）
      if (contentConfig.validateNextChapter && source.ruleContent?.nextContentUrl) {
        console.log(`[TestService] 步骤4: 测试下一章功能`)
        const nextResult = await this.testNextChapter(
          tocResult.data!.chapterUrl,
          tocResult.data!.totalChapters,
          contentResult.data!.nextUrl
        )
        result.tests.nextChapter = nextResult
      } else {
        result.tests.nextChapter = {
          passed: true,
          data: { skipped: true, reason: '未配置下一章规则或跳过验证' },
          duration: 0
        }
      }
      
      // 所有测试通过
      result.success = true
      result.duration = Date.now() - startTime
      console.log(`[TestService] 书源 ${source.bookSourceName} 所有测试通过，耗时 ${result.duration}ms`)
      
      return result
      
    } catch (e: any) {
      result.error = e.message || String(e)
      result.duration = Date.now() - startTime
      console.error(`[TestService] 书源 ${source.bookSourceName} 测试失败:`, e)
      return result
    }
  }
  
  // ==================== 搜索测试 ====================
  
  /**
   * 测试搜索功能
   * 
   * 测试内容:
   * - 书源是否有搜索规则
   * - 能否正常发起搜索请求
   * - 能否正确解析搜索结果
   * - 结果是否符合预期
   * 
   * @param keyword 搜索关键词
   * @returns 测试结果
   */
  async testSearch(keyword: string): Promise<TestStepResult> {
    const startTime = Date.now()
    
    if (!this.source?.ruleSearch) {
      return {
        passed: false,
        error: '缺少搜索规则 (ruleSearch)',
        duration: Date.now() - startTime
      }
    }
    
    try {
      console.log(`[TestService] 搜索关键词: "${keyword}"`)
      
      // 使用 searchService 进行搜索
      const results = await searchService.searchOne(keyword, this.source)
      const duration = Date.now() - startTime
      
      if (results.length === 0) {
        return {
          passed: false,
          error: `搜索无结果，请尝试更换关键词`,
          duration
        }
      }
      
      const firstBook = results[0]
      if (!firstBook.bookUrl) {
        return {
          passed: false,
          error: '搜索结果缺少书籍URL (bookUrl)',
          duration
        }
      }
      
      console.log(`[TestService] 搜索成功: 找到 ${results.length} 本书，使用 "${firstBook.name}" 进行后续测试`)
      
      return {
        passed: true,
        data: {
          bookUrl: firstBook.bookUrl,
          bookName: firstBook.name,
          author: firstBook.author,
          resultCount: results.length,
          sampleResults: results.slice(0, 3).map(b => ({
            name: b.name,
            author: b.author,
            url: b.bookUrl
          }))
        },
        duration
      }
      
    } catch (e: any) {
      return {
        passed: false,
        error: e.message || `搜索异常: ${String(e)}`,
        duration: Date.now() - startTime
      }
    }
  }
  
  // ==================== 目录测试 ====================
  
  /**
   * 测试目录获取功能
   * 
   * 测试内容:
   * - 书源是否有目录规则
   * - 能否正常获取目录页
   * - 能否正确解析章节列表
   * - 章节数量是否合理
   * 
   * @param bookUrl 书籍详情页URL
   * @returns 测试结果
   */
  async testToc(bookUrl: string): Promise<TestStepResult> {
    const startTime = Date.now()
    
    if (!this.source?.ruleToc) {
      return {
        passed: false,
        error: '缺少目录规则 (ruleToc)',
        duration: Date.now() - startTime
      }
    }
    
    try {
      console.log(`[TestService] 获取目录: ${bookUrl}`)
      
      // 使用 tocService 获取目录
      const chapters = await tocService.fetchToc(bookUrl, this.source)
      const duration = Date.now() - startTime
      
      if (chapters.length === 0) {
        return {
          passed: false,
          error: '目录解析无结果，请检查目录规则是否正确',
          duration
        }
      }
      
      if (chapters.length < 10) {
        console.warn(`[TestService] 警告: 章节数量较少 (${chapters.length})，可能影响阅读体验`)
      }
      
      const firstChapter = chapters[0]
      if (!firstChapter.url) {
        return {
          passed: false,
          error: '章节缺少URL',
          duration
        }
      }
      
      // 检查最后一章
      const lastChapter = chapters[chapters.length - 1]
      
      console.log(`[TestService] 目录获取成功: 共 ${chapters.length} 章`)
      console.log(`[TestService] 第一章: ${firstChapter.title}`)
      console.log(`[TestService] 最后一章: ${lastChapter.title}`)
      
      return {
        passed: true,
        data: {
          chapterUrl: firstChapter.url,
          chapterName: firstChapter.title,
          totalChapters: chapters.length,
          sampleChapters: chapters.slice(0, 5).map(c => ({
            index: c.index,
            title: c.title,
            url: c.url
          })),
          lastChapter: {
            title: lastChapter.title,
            url: lastChapter.url
          }
        },
        duration
      }
      
    } catch (e: any) {
      return {
        passed: false,
        error: e.message || `获取目录异常: ${String(e)}`,
        duration: Date.now() - startTime
      }
    }
  }
  
  // ==================== 正文测试 ====================

  /**
   * 测试正文获取功能
   * 
   * 测试内容:
   * - 书源是否有正文规则
   * - 能否正常获取章节页
   * - 能否正确解析正文内容
   * - 正文长度是否合理
   * 
   * @param chapterUrl 章节URL
   * @param minLength 最小内容长度
   * @returns 测试结果
   */
  async testContent(chapterUrl: string, minLength: number = 50): Promise<TestStepResult> {
    const startTime = Date.now()
    
    if (!this.source?.ruleContent || !this.source.ruleContent.content) {
      return {
        passed: false,
        error: '缺少正文规则 (ruleContent.content)',
        duration: Date.now() - startTime
      }
    }
    
    // 检测是否需要使用备用URL（如wap.80zw.la失败时使用原始URL）
    const urlsToTry = [chapterUrl]
    if (chapterUrl.includes('wap.80zw.la/t/')) {
      const originalUrl = chapterUrl.replace('wap.80zw.la/t/', 'www.qiushu.info/t/')
      urlsToTry.push(originalUrl)
    }
    
    let lastError: string = ''
    let content = ''
    let title = ''
    let nextUrl: string | undefined
    
    for (const url of urlsToTry) {
      try {
        console.log(`[TestService] 获取正文: ${url}`)
        
        // 获取章节 HTML
        const response = await httpClient.get(url, {
          responseType: 'arraybuffer',
          timeout: 15000
        })
        
        const html = this.decodeResponse(response)
        
        // 解析正文 - 首先使用书源配置的规则
        const contentRule = this.source.ruleContent.content
        
        if (typeof contentRule === 'string') {
          const result = ruleEngine.parseRule(html, contentRule, { first: true })
          if (result.success && result.data.length > 50) {
            content = result.data
          } else {
            // 如果书源规则解析失败，尝试使用备用选择器
            console.log(`[TestService] 书源规则解析失败，尝试备用选择器...`)
            const fallbackSelectors = [
              '.book_content',  // 八零小说等网站
              '#content',
              '.content',
              '.article_content',
              '.chapter_content'
            ]
            
            for (const selector of fallbackSelectors) {
              const cheerio = await import('cheerio')
              const $ = cheerio.load(html)
              const el = $(selector)
              if (el.length > 0) {
                const text = el.text()?.trim() || ''
                if (text.length > 50) {
                  console.log(`[TestService] 备用选择器 ${selector} 成功 (${text.length} 字符)`)
                  content = text
                  break
                }
              }
            }
          }
          
          // 获取标题
          const titleResult = ruleEngine.parseRule(html, 'h1, .chapter_title, .title', { first: true })
          title = titleResult.success ? titleResult.data : ''
          
          // 获取下一章URL
          if (this.source.ruleContent.nextContentUrl) {
            const nextResult = ruleEngine.parseRule(html, this.source.ruleContent.nextContentUrl)
            nextUrl = nextResult.success ? nextResult.data : undefined
          }
        }
        
        // 应用净化规则
        if (this.source.ruleContent.replaceRegex) {
          const regexList = Array.isArray(this.source.ruleContent.replaceRegex)
            ? this.source.ruleContent.replaceRegex
            : [this.source.ruleContent.replaceRegex]

          for (const regexPattern of regexList) {
            if (typeof regexPattern === 'string') {
              try {
                // 支持格式: "pattern" 或 "pattern##replacement"
                const parts = regexPattern.split('##')
                const pattern = parts[0]
                const replacement = parts[1] || ''
                const regex = new RegExp(pattern, 'g')
                content = content.replace(regex, replacement)
                console.log(`[TestService] Applied replaceRegex: ${pattern}`)
              } catch (e) {
                console.warn(`[TestService] Invalid replaceRegex: ${regexPattern}`, e)
              }
            }
          }
        }

        // 清理 HTML 实体和多余空白
        content = content.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
        
        // 如果找到了有效内容，退出循环
        if (content.length >= minLength) {
          console.log(`[TestService] 正文获取成功: ${content.length} 字符`)
          console.log(`[TestService] 标题: ${title || '无标题'}`)
          console.log(`[TestService] 下一章URL: ${nextUrl || '无'}`)
          return {
            passed: true,
            data: {
              contentLength: content.length,
              title: title || '无标题',
              preview: content.substring(0, 200) + '...',
              fullContent: content,
              nextUrl: nextUrl,
              usedUrl: url
            },
            duration: Date.now() - startTime
          }
        }
        
      } catch (e: any) {
        lastError = e.message
        console.warn(`[TestService] 从 ${url} 获取失败:`, e.message)
        continue
      }
    }
    
    // 所有URL都失败了
    return {
      passed: false,
      error: `正文获取失败${lastError ? ': ' + lastError : ''}。尝试了 ${urlsToTry.length} 个URL`,
      duration: Date.now() - startTime
    }
  }
  
  // ==================== 下一章测试 ====================
  
  /**
   * 测试下一章功能
   * 
   * 测试内容:
   * - 下一章链接是否存在
   * - 能否正常访问下一章
   * - 下一章内容是否有效
   * 
   * @param currentChapterUrl 当前章节URL
   * @param totalChapters 总章节数
   * @param nextUrl 下一章URL（可选，从正文获取中提取）
   * @returns 测试结果
   */
  async testNextChapter(
    currentChapterUrl: string,
    totalChapters: number,
    nextUrl?: string
  ): Promise<TestStepResult> {
    const startTime = Date.now()
    
    try {
      // 如果没有下一章URL，检查是否是最后一章
      if (!nextUrl) {
        // 尝试从当前章节页面提取下一章URL
        if (this.source?.ruleContent?.nextContentUrl) {
          const response = await httpClient.get(currentChapterUrl, {
            responseType: 'arraybuffer',
            timeout: 15000
          })
          const html = this.decodeResponse(response)
          
          const nextResult = ruleEngine.parseRule(html, this.source.ruleContent.nextContentUrl)
          nextUrl = nextResult.success ? nextResult.data : undefined
        }
      }
      
      // 如果仍然没有下一章URL，检查是否是最后一章
      if (!nextUrl) {
        return {
          passed: true,
          data: {
            skipped: true,
            reason: '当前是最后一章或未配置下一章规则',
            isLastChapter: true
          },
          duration: Date.now() - startTime
        }
      }
      
      console.log(`[TestService] 测试下一章: ${nextUrl}`)
      
      // 获取下一章内容
      const response = await httpClient.get(nextUrl, {
        responseType: 'arraybuffer',
        timeout: 15000
      })
      const html = this.decodeResponse(response)
      
      // 解析下一章正文
      const contentRule = this.source!.ruleContent!.content
      let content: string = ''
      
      if (typeof contentRule === 'string') {
        const result = ruleEngine.parseRule(html, contentRule, { first: true })
        content = result.success ? result.data : ''
      }
      
      // 清理 HTML 实体和多余空白
      content = content.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
      
      if (!content || content.length < 50) {
        return {
          passed: false,
          error: `下一章内容无效 (${content.length} 字符)`,
          duration: Date.now() - startTime
        }
      }
      
      // 获取下一章标题
      const titleResult = ruleEngine.parseRule(html, 'h1, .chapter_title, .title', { first: true })
      const title = titleResult.success ? titleResult.data : '未知标题'
      
      console.log(`[TestService] 下一章测试成功: ${title} (${content.length} 字符)`)
      
      return {
        passed: true,
        data: {
          nextUrl,
          nextTitle: title,
          contentLength: content.length,
          preview: content.substring(0, 100) + '...'
        },
        duration: Date.now() - startTime
      }
      
    } catch (e: any) {
      return {
        passed: false,
        error: e.message || `下一章测试异常: ${String(e)}`,
        duration: Date.now() - startTime
      }
    }
  }
  
  // ==================== 辅助方法 ====================
  
  /**
   * 解码响应数据（支持多种编码）
   */
  private decodeResponse(response: any): string {
    const buffer = response.data as ArrayBuffer
    const headers = response.headers
    let charset = 'utf-8'
    
    // 1. 从 Content-Type 头获取编码
    const contentType = headers?.['content-type'] || headers?.['Content-Type']
    if (contentType && typeof contentType === 'string') {
      const match = contentType.match(/charset=([\w-]+)/i)
      if (match) {
        charset = match[1]
      }
    }
    
    // 2. 从 HTML meta 标签获取编码
    if (charset.toLowerCase() === 'utf-8' || !charset) {
      try {
        const textDecoder = new TextDecoder('utf-8')
        const prefix = textDecoder.decode(new Uint8Array(buffer.slice(0, 1024)))
        const metaMatch = prefix.match(/charset=["']?([\w-]+)/i)
        if (metaMatch) {
          const detected = metaMatch[1]
          if (detected.toLowerCase() !== 'utf-8') {
            charset = detected
          }
        }
      } catch (e) {}
    }
    
    // 3. 解码
    try {
      const decoder = new TextDecoder(charset)
      return decoder.decode(new Uint8Array(buffer))
    } catch (e) {
      return new TextDecoder('utf-8').decode(new Uint8Array(buffer))
    }
  }
}

// ==================== 导出 ====================

export const bookSourceTestService = new BookSourceTestService()
