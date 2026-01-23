import { ruleEngine, RuleType } from '../parser'
import { httpClient } from '../http'
import type { BookSource, SearchBook, BookDetail, Chapter } from '../types'

/**
 * 书籍操作类
 */
export class BookManager {
  /**
   * 换源搜索
   * @param keyword 搜索关键词
   * @param sourceUrl 可选，指定书源URL
   * @returns 搜索结果数组
   */
  async searchBooks(keyword: string, sourceUrl?: string): Promise<SearchBook[]> {
    const results: SearchBook[] = []

    if (sourceUrl) {
      // 指定书源搜索
      const source = await this.getEffectiveSource(sourceUrl)
      if (source) {
        const books = await this.searchFromSource(keyword, source)
        results.push(...books)
      }
    } else {
      // 换源搜索（需要从存储获取启用的书源）
      const allSources = await this.getAllEnabledSources()
      for (const source of allSources) {
        try {
          const books = await this.searchFromSource(keyword, source)
          results.push(...books)
        } catch (e) {
          console.error(`书源 ${source.bookSourceName} 搜索失败:`, e)
        }
      }
    }

    return results
  }

  /**
   * 从指定书源搜索书籍
   * @param keyword 搜索关键词
   * @param source 书源对象
   * @returns 搜索结果
   */
  private async searchFromSource(keyword: string, source: BookSource): Promise<SearchBook[]> {
    const books: SearchBook[] = []

    try {
      // 构建搜索URL
      let searchUrl = source.ruleSearch.searchUrl
      if (searchUrl.includes('{{keyword}}')) {
        searchUrl = searchUrl.replace('{{keyword}}', encodeURIComponent(keyword))
      } else {
        searchUrl += encodeURIComponent(keyword)
      }

      // 处理完整URL
      const fullUrl = source.baseUrl
        ? ruleEngine.resolveUrl(source.baseUrl, searchUrl)
        : searchUrl

      // 获取搜索页面
      const html = await httpClient.fetchHtml(fullUrl)

      // 解析搜索结果
      const bookList = ruleEngine.parseList(
        html,
        source.ruleSearch.bookList,
        {
          name: source.ruleSearch.name,
          author: source.ruleSearch.author,
          bookUrl: source.ruleSearch.bookUrl,
          ...(source.ruleSearch.coverUrl && { coverUrl: source.ruleSearch.coverUrl }),
          ...(source.ruleSearch.intro && { intro: source.ruleSearch.intro }),
          ...(source.ruleSearch.kind && { kind: source.ruleSearch.kind }),
          ...(source.ruleSearch.lastChapter && { lastChapter: source.ruleSearch.lastChapter }),
          ...(source.ruleSearch.wordCount && { wordCount: source.ruleSearch.wordCount }),
        }
      )

      // 处理解析结果
      for (const book of bookList) {
        // 解析书籍 URL
        let bookUrl = book.bookUrl || ''
        if (bookUrl && source.baseUrl) {
          bookUrl = ruleEngine.resolveUrl(source.baseUrl, bookUrl)
        }
        if (bookUrl && source.bookSourceUrl) {
          bookUrl = bookUrl + '#bookSourceUrl=' + encodeURIComponent(source.bookSourceUrl)
        }

        // 解析封面 URL
        let coverUrl = book.coverUrl || ''
        if (coverUrl && source.baseUrl) {
          coverUrl = ruleEngine.resolveUrl(source.baseUrl, coverUrl)
        }

        books.push({
          name: book.name || '',
          author: book.author || '',
          bookUrl,
          coverUrl,
          intro: book.intro,
          kind: book.kind,
          lastChapter: book.lastChapter,
          wordCount: book.wordCount,
          sourceId: source.bookSourceUrl,
          sourceName: source.bookSourceName,
        })
      }
    } catch (e) {
      console.error(`书源 ${source.bookSourceName} 搜索失败:`, e)
    }

    return books
  }

  /**
   * 获取书籍详情
   * @param bookUrl 书籍URL（需包含书源信息）
   * @returns 书籍详情
   */
  async getBookDetail(bookUrl: string): Promise<BookDetail | null> {
    // 解析书源URL
    const sourceId = this.extractSourceId(bookUrl)
    const plainBookUrl = bookUrl.split('#')[0]

    if (!sourceId) {
      throw new Error('无法解析书源ID')
    }

    const source = await this.getEffectiveSource(sourceId)
    if (!source) {
      throw new Error('未找到书源')
    }

    try {
      // 获取书籍详情页
      const html = await httpClient.fetchHtml(plainBookUrl)

      // 解析书籍信息
      const bookInfo = ruleEngine.parseRules(html, {
        name: source.ruleBookInfo.name,
        author: source.ruleBookInfo.author,
        ...(source.ruleBookInfo.intro && { intro: source.ruleBookInfo.intro }),
        ...(source.ruleBookInfo.kind && { kind: source.ruleBookInfo.kind }),
        ...(source.ruleBookInfo.wordCount && { wordCount: source.ruleBookInfo.wordCount }),
        ...(source.ruleBookInfo.coverUrl && { coverUrl: source.ruleBookInfo.coverUrl }),
        ...(source.ruleBookInfo.tocUrl && { tocUrl: source.ruleBookInfo.tocUrl }),
      })

      // 解析封面 URL
      let coverUrl = bookInfo.coverUrl || ''
      if (coverUrl && source.baseUrl) {
        coverUrl = ruleEngine.resolveUrl(source.baseUrl, coverUrl)
      }

      // 获取章节目录
      let tocUrl = bookInfo.tocUrl || plainBookUrl
      if (source.baseUrl) {
        tocUrl = ruleEngine.resolveUrl(source.baseUrl, tocUrl)
      }

      const chapters = await this.getToc(source, tocUrl)

      return {
        name: bookInfo.name,
        author: bookInfo.author,
        intro: bookInfo.intro,
        kind: bookInfo.kind,
        wordCount: bookInfo.wordCount,
        coverUrl,
        bookUrl: plainBookUrl,
        sourceId: source.bookSourceUrl,
        sourceName: source.bookSourceName,
        chapters,
        tocUrl,
      }
    } catch (e) {
      console.error('获取书籍详情失败:', e)
      return null
    }
  }

  /**
   * 获取章节目录
   * @param source 书源对象
   * @param tocUrl 目录URL
   * @returns 章节数组
   */
  async getToc(source: BookSource, tocUrl: string): Promise<Chapter[]> {
    const chapters: Chapter[] = []

    try {
      const html = await httpClient.fetchHtml(tocUrl)

      // 解析章节列表
      const chapterList = ruleEngine.parseList(html, source.ruleToc.chapterList || 'class.chapter', {
        name: source.ruleToc.chapterName,
        url: source.ruleToc.chapterUrl,
      })

      // 处理章节 URL
      for (let i = 0; i < chapterList.length; i++) {
        const chapter = chapterList[i]
        let chapterUrl = chapter.url

        if (chapterUrl && source.baseUrl) {
          chapterUrl = ruleEngine.resolveUrl(source.baseUrl, chapterUrl)
        }

        chapters.push({
          name: chapter.name || `第${i + 1}章`,
          url: chapterUrl,
          index: i,
        })
      }
    } catch (e) {
      console.error('获取章节目录失败:', e)
    }

    return chapters
  }

  /**
   * 获取章节内容
   * @param sourceUrl 书源URL
   * @param chapterUrl 章节URL
   * @param contentRule 正文规则
   * @returns 章节内容
   */
  async getChapterContent(
    sourceUrl: string,
    chapterUrl: string,
    contentRule: any
  ): Promise<string> {
    const source = await this.getEffectiveSource(sourceUrl)
    if (!source) {
      throw new Error('未找到书源')
    }

    // 获取章节内容
    let content = ''

    try {
      const html = await httpClient.fetchHtml(chapterUrl)
      content = ruleEngine.parseRule(html, contentRule).data

      // 应用净化规则（支持数组格式和 ## 替换格式）
      if (source.ruleContent.replaceRegex) {
        const regexList = Array.isArray(source.ruleContent.replaceRegex)
          ? source.ruleContent.replaceRegex
          : [source.ruleContent.replaceRegex]

        for (const regexPattern of regexList) {
          if (typeof regexPattern === 'string') {
            try {
              // 支持格式: "pattern" 或 "pattern##replacement"
              const parts = regexPattern.split('##')
              const pattern = parts[0]
              const replacement = parts[1] || ''
              const regex = new RegExp(pattern, 'g')
              content = content.replace(regex, replacement)
              console.log(`[BookManager] Applied replaceRegex: ${pattern}`)
            } catch (e) {
              console.warn(`[BookManager] Invalid replaceRegex: ${regexPattern}`, e)
            }
          }
        }
      }

      // 清理 HTML 实体和多余空白
      content = content.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
    } catch (e) {
      console.error('获取章节内容失败:', e)
    }

    return content
  }

  /**
   * 从书籍 URL 中提取书源 ID
   * @param bookUrl 书籍URL
   * @returns 书源ID
   */
  private extractSourceId(bookUrl: string): string | null {
    const match = bookUrl.match(/#bookSourceUrl=([^&]+)/)
    if (match && match[1]) {
      return decodeURIComponent(match[1])
    }
    return null
  }

  /**
   * 获取有效的书源（从存储）
   * @param sourceUrl 书源URL
   * @returns 书源对象
   */
  private async getEffectiveSource(sourceUrl: string): Promise<BookSource | null> {
    // TODO: 从 electron-store 或 Pinia store 获取书源
    // 这里需要调用 IPC 与主进程通信
    const { electron } = window as any
    if (electron?.ipcRenderer) {
      const sources = await electron.ipcRenderer.invoke(electron.ipcChannels.GET_SOURCES)
      return sources.find((s: BookSource) => s.bookSourceUrl === sourceUrl) || null
    }
    return null
  }

  /**
   * 获取所有启用的书源
   * @returns 书源数组
   */
  private async getAllEnabledSources(): Promise<BookSource[]> {
    const { electron } = window as any
    if (electron?.ipcRenderer) {
      const sources = await electron.ipcRenderer.invoke(electron.ipcChannels.GET_SOURCES)
      return sources.filter((s: BookSource) => s.enabled)
    }
    return []
  }
}

// 导出单例
export const bookManager = new BookManager()
