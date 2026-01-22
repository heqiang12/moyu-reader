import { ruleEngine } from '../../core/parser'
import { httpClient } from '../../core/http'
import type { BookSource } from '../../core/types'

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
  async fetchToc(bookUrl: string, source: BookSource): Promise<Chapter[]> {
    try {
      console.log(`[TocService] Fetching TOC for ${bookUrl}`)
      
      // 1. 获取书籍详情页 HTML
      const response = await httpClient.get(bookUrl, {
        responseType: 'arraybuffer',
        timeout: 10000
      })
      
      const content = this.decodeResponse(response)
      
      // 2. 解析目录规则
      const tocRule = source.ruleToc
      if (!tocRule || !tocRule.chapterList) {
        throw new Error('书源缺少目录规则')
      }
      
      // 3. 解析章节列表
      const chapterItems = ruleEngine.parseList(
        content,
        tocRule.chapterList,
        {
          name: tocRule.chapterName,
          url: tocRule.chapterUrl
        }
      )
      
      console.log(`[TocService] Parsed ${chapterItems.length} chapters`)
      
      // 4. 格式化章节数据
      const chapters: Chapter[] = chapterItems.map((item, index) => ({
        title: item.name || `第 ${index + 1} 章`,
        url: ruleEngine.resolveUrl(source.bookSourceUrl, item.url),
        index
      }))
      
      return chapters
      
    } catch (e: any) {
      console.error('[TocService] Failed to fetch TOC:', e)
      throw new Error(`获取目录失败: ${e.message}`)
    }
  }
  
  /**
   * 解码响应数据 (支持 GBK)
   */
  private decodeResponse(response: any): string {
    const buffer = response.data
    const headers = response.headers
    let charset = 'utf-8'

    // 1. 尝试从 Content-Type 头获取编码
    const contentType = headers['content-type'] || headers['Content-Type']
    if (contentType && typeof contentType === 'string') {
      const match = contentType.match(/charset=([\w-]+)/i)
      if (match) {
        charset = match[1]
      }
    }

    // 2. 尝试从 HTML meta 标签获取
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

export const tocService = new TocService()
