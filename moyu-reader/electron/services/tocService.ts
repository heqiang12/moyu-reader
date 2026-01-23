import type { BookSource } from '../../core/types'
import { UniversalSourceEngine } from './universalSourceEngine'

// 章节类型定义
export interface Chapter {
  title: string
  url: string
  index: number
}

/**
 * 目录获取服务
 */
export class TocService {
  /**
   * 获取书籍目录
   * @param bookUrl 书籍详情页 URL
   * @param source 书源
   * @returns 章节列表
   */
  /**
    * 获取书籍目录 - 使用通用引擎
    */
  async fetchToc(bookUrl: string, source: BookSource): Promise<Chapter[]> {
    try {
      console.log(`[TocService] Fetching TOC for ${bookUrl}`)
      console.log(`[TocService] Source: ${source.bookSourceName}`)

      const tocRule = source.ruleToc
      if (!tocRule || !tocRule.chapterList) {
        throw new Error('书源缺少目录规则')
      }

      // 使用通用引擎获取章节
      const engine = new UniversalSourceEngine(source.bookSourceUrl, source.bookSourceName)
      
      const chapters = await engine.getChapters(bookUrl, {
        chapterList: tocRule.chapterList,
        chapterName: tocRule.chapterName,
        chapterUrl: tocRule.chapterUrl
      }, tocRule.chapterUrl)

      console.log(`[TocService] Total chapters: ${chapters.length}`)

      if (chapters.length === 0) {
        console.log(`[TocService] WARNING: No chapters parsed!`)
        return []
      }

      return chapters

    } catch (e: any) {
      console.error('[TocService] Failed to fetch TOC:', e)
      throw new Error(`获取目录失败: ${e.message}`)
    }
  }
  
}

export const tocService = new TocService()
