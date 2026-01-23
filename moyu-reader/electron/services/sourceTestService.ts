import { BookSource } from '../../core/types'
import { searchService } from './searchService'
import { tocService } from './tocService'
import { ruleEngine } from '../../core/parser'
import { httpClient } from '../../core/http'

/**
 * 书源测试结果
 */
export interface SourceTestResult {
  success: boolean
  sourceId: string
  sourceName: string
  tests: {
    search: TestStepResult
    toc: TestStepResult
    content: TestStepResult
  }
  error?: string
  duration: number
}

/**
 * 单个测试步骤结果
 */
export interface TestStepResult {
  passed: boolean
  error?: string
  data?: any
  duration: number
}

/**
 * 书源测试服务
 */
export class SourceTestService {
  /**
   * 测试书源有效性
   * 
   * 测试流程:
   * 1. 测试搜索功能 (使用 "修真" 作为关键词)
   * 2. 测试目录获取 (使用搜索结果的第一本书)
   * 3. 测试正文获取 (使用第一章)
   * 
   * @param source 要测试的书源
   * @returns 测试结果
   */
  async testSource(source: BookSource): Promise<SourceTestResult> {
    const startTime = Date.now()
    const result: SourceTestResult = {
      success: false,
      sourceId: source.bookSourceUrl,
      sourceName: source.bookSourceName,
      tests: {
        search: { passed: false, duration: 0 },
        toc: { passed: false, duration: 0 },
        content: { passed: false, duration: 0 }
      },
      duration: 0
    }

    try {
      console.log(`[SourceTest] Testing source: ${source.bookSourceName}`)

      // 第一步: 测试搜索
      const searchResult = await this.testSearch(source)
      result.tests.search = searchResult

      if (!searchResult.passed) {
        result.error = `搜索失败: ${searchResult.error}`
        result.duration = Date.now() - startTime
        return result
      }

      // 第二步: 测试目录
      const tocResult = await this.testToc(source, searchResult.data.bookUrl)
      result.tests.toc = tocResult

      if (!tocResult.passed) {
        result.error = `目录获取失败: ${tocResult.error}`
        result.duration = Date.now() - startTime
        return result
      }

      // 第三步: 测试正文
      const contentResult = await this.testContent(source, tocResult.data.chapterUrl)
      result.tests.content = contentResult

      if (!contentResult.passed) {
        result.error = `正文获取失败: ${contentResult.error}`
        result.duration = Date.now() - startTime
        return result
      }

      // 所有测试通过
      result.success = true
      result.duration = Date.now() - startTime
      console.log(`[SourceTest] Source ${source.bookSourceName} passed all tests in ${result.duration}ms`)
      return result
    } catch (e: any) {
      result.error = e.message || String(e)
      result.duration = Date.now() - startTime
      console.error(`[SourceTest] Source ${source.bookSourceName} test failed:`, e)
      return result
    }
  }

  /**
   * 测试搜索功能
   */
  private async testSearch(source: BookSource): Promise<TestStepResult> {
    const startTime = Date.now()
    const testKeyword = '修真'

    try {
      console.log(`[SourceTest] Testing search with keyword: ${testKeyword}`)

      if (!source.ruleSearch) {
        return {
          passed: false,
          error: '缺少搜索规则',
          duration: Date.now() - startTime
        }
      }

      const results = await searchService.searchOne(testKeyword, source)
      const duration = Date.now() - startTime

      if (results.length === 0) {
        return {
          passed: false,
          error: '搜索无结果',
          duration
        }
      }

      const firstBook = results[0]
      if (!firstBook.bookUrl) {
        return {
          passed: false,
          error: '搜索结果缺少书籍URL',
          duration
        }
      }

      console.log(`[SourceTest] Search passed: found ${results.length} results, using: ${firstBook.name}`)
      return {
        passed: true,
        data: {
          bookUrl: firstBook.bookUrl,
          bookName: firstBook.name
        },
        duration
      }
    } catch (e: any) {
      return {
        passed: false,
        error: e.message || String(e),
        duration: Date.now() - startTime
      }
    }
  }

  /**
   * 测试目录获取
   */
  private async testToc(source: BookSource, bookUrl: string): Promise<TestStepResult> {
    const startTime = Date.now()

    try {
      console.log(`[SourceTest] Testing TOC for: ${bookUrl}`)

      if (!source.ruleToc) {
        return {
          passed: false,
          error: '缺少目录规则',
          duration: Date.now() - startTime
        }
      }

      const chapters = await tocService.fetchToc(bookUrl, source)
      const duration = Date.now() - startTime

      if (chapters.length === 0) {
        return {
          passed: false,
          error: '目录解析无结果',
          duration
        }
      }

      const firstChapter = chapters[0]
      if (!firstChapter.url) {
        return {
          passed: false,
          error: '章节缺少URL',
          duration
        }
      }

      console.log(`[SourceTest] TOC passed: found ${chapters.length} chapters, using: ${firstChapter.title}`)
      return {
        passed: true,
        data: {
          chapterUrl: firstChapter.url,
          chapterName: firstChapter.title,
          totalChapters: chapters.length
        },
        duration
      }
    } catch (e: any) {
      return {
        passed: false,
        error: e.message || String(e),
        duration: Date.now() - startTime
      }
    }
  }

  /**
   * 测试正文获取
   */
  private async testContent(source: BookSource, chapterUrl: string): Promise<TestStepResult> {
    const startTime = Date.now()

    try {
      console.log(`[SourceTest] Testing content for: ${chapterUrl}`)

      if (!source.ruleContent || !source.ruleContent.content) {
        return {
          passed: false,
          error: '缺少正文规则',
          duration: Date.now() - startTime
        }
      }

      // 获取章节 HTML
      const response = await httpClient.get(chapterUrl, {
        responseType: 'arraybuffer',
        timeout: 10000
      })

      const html = this.decodeResponse(response)
      const duration = Date.now() - startTime

      // 解析正文
      const contentRule = source.ruleContent.content
      let content: string = ''

      if (typeof contentRule === 'string') {
        const result = ruleEngine.parseRule(html, contentRule, { first: true })
        if (result.success) {
          content = result.data
        }
      }

      // 应用 replaceRegex (数组形式)
      const replaceRegexes = source.ruleContent.replaceRegex
      if (replaceRegexes) {
        const regexList = Array.isArray(replaceRegexes) ? replaceRegexes : [replaceRegexes]
        for (const regexPattern of regexList) {
          if (typeof regexPattern === 'string') {
            try {
              // 支持格式: "pattern" 或 "pattern##replacement"
              const parts = regexPattern.split('##')
              const pattern = parts[0]
              const replacement = parts[1] || ''
              const regex = new RegExp(pattern, 'g')
              content = content.replace(regex, replacement)
              console.log(`[SourceTest] Applied replaceRegex: ${pattern}`)
            } catch (e) {
              console.warn(`[SourceTest] Invalid replaceRegex: ${regexPattern}`, e)
            }
          }
        }
      }

      // 清理 HTML 实体和多余空白
      content = content.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()

      // 验证正文
      if (!content || content.trim().length === 0) {
        return {
          passed: false,
          error: '正文为空',
          duration
        }
      }

      if (content.length < 50) {
        return {
          passed: false,
          error: `正文过短 (${content.length} 字符)`,
          duration
        }
      }

      console.log(`[SourceTest] Content passed: ${content.length} characters`)
      return {
        passed: true,
        data: {
          contentLength: content.length,
          preview: content.substring(0, 100)
        },
        duration
      }
    } catch (e: any) {
      return {
        passed: false,
        error: e.message || String(e),
        duration: Date.now() - startTime
      }
    }
  }

  /**
   * 解码响应数据 (支持 GBK)
   */
  private decodeResponse(response: any): string {
    const buffer = response.data
    const headers = response.headers
    let charset = 'utf-8'

    // 1. 从 Content-Type 头获取编码
    const contentType = headers['content-type'] || headers['Content-Type']
    if (contentType && typeof contentType === 'string') {
      const match = contentType.match(/charset=([\w-]+)/i)
      if (match) {
        charset = match[1]
      }
    }

    // 2. 从 HTML meta 标签获取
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

export const sourceTestService = new SourceTestService()
