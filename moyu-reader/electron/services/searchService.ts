import { ruleEngine } from '../../core/parser'
import { httpClient } from '../../core/http'
import { BookSource, SearchBook } from '../../core/types'

export class SearchService {
  constructor() {
    console.log('SearchService initialized')
  }
  /**
   * 搜索书籍
   * @param keyword 关键词
   * @param sources 书源列表
   * @returns 搜索结果列表
   */
  async search(keyword: string, sources: BookSource[]): Promise<SearchBook[]> {
    const results: SearchBook[] = []
    
    // 过滤启用的且有搜索规则的书源
    const validSources = sources.filter(s => s.enabled && s.ruleSearch)
    
    console.log(`Start searching: keyword="${keyword}", validSources=${validSources.length}`)

    // 生成 Promise 列表
    const tasks = validSources.map(source => this.searchOne(keyword, source))
    
    // 等待所有任务完成
    const taskResults = await Promise.allSettled(tasks)
    
    taskResults.forEach(res => {
      if (res.status === 'fulfilled') {
        results.push(...res.value)
      } else {
        // 这里的错误已经被 searchOne 捕获并打印了，通常不会走到这里除非 searchOne 抛出异常
        console.error('Source search unknown error:', res.reason)
      }
    })

    console.log(`Search completed: total results=${results.length}`)
    return results
  }

  /**
   * 搜索单个书源
   */
  async searchOne(keyword: string, source: BookSource): Promise<SearchBook[]> {
    try {
      const searchRule = source.ruleSearch
      if (!searchRule.searchUrl) return []

      // 处理 URL
      // 替换关键词，支持 {{key}} 和 %key%
      // 默认进行 URI 编码
      const encodedKey = encodeURIComponent(keyword)
      let url = searchRule.searchUrl
        .replace(/{{key}}/g, encodedKey)
        .replace(/%key%/g, encodedKey)
      
      // 替换页码 (默认为 1)
      url = url.replace(/{{page}}/g, '1').replace(/%page%/g, '1')

      console.log(`[${source.bookSourceName}] Request URL: ${url}`)

      // 获取响应
      // 根据书源规则，可能需要特定的 headers (charset 等暂时忽略，假设 UTF-8)
      const content = await httpClient.fetchHtml(url)
      
      // 如果没有列表规则，无法解析
      const listRule = searchRule.bookList
      if (!listRule) {
        console.warn(`[${source.bookSourceName}] Missing bookList rule`)
        return []
      }

      // 构建 itemRules
      // 注意：SearchRule 中的字段可能是 string 或 { rule: string }
      // RuleEngine.parseList 会处理通过 detectRuleType 自动识别 string
      // 我们需要把 { rule: ... } 的形式也标准化传给 parseList 吗？
      // RuleEngine.parseList 的 itemRules 参数是 Record<string, Rule | string>
      // SearchRule 的字段 match 这个类型
      
      const itemRules: Record<string, any> = {}
      
      const itemFields = [
        'name', 'author', 'bookUrl', 'coverUrl', 'intro', 'kind', 'lastChapter', 'wordCount'
      ]
      
      itemFields.forEach(field => {
        // @ts-ignore
        const rule = searchRule[field]
        if (rule) {
          itemRules[field] = rule
        }
      })

      // 执行解析
      const items = ruleEngine.parseList<any>(content, listRule, itemRules)
      
      console.log(`[${source.bookSourceName}] Parsed ${items.length} items`)

      // 格式化结果
      return items.map(item => {
        // 必须有书名和URL
        if (!item.name || !item.bookUrl) return null

        return {
          name: item.name.trim(),
          author: item.author ? item.author.trim() : 'Unknown',
          // 处理 URL 相对路径
          bookUrl: ruleEngine.resolveUrl(source.bookSourceUrl, item.bookUrl),
          coverUrl: item.coverUrl ? ruleEngine.resolveUrl(source.bookSourceUrl, item.coverUrl) : undefined,
          intro: item.intro ? item.intro.trim() : undefined,
          kind: item.kind ? item.kind.trim() : undefined,
          lastChapter: item.lastChapter ? item.lastChapter.trim() : undefined,
          wordCount: item.wordCount ? item.wordCount.trim() : undefined,
          sourceId: source.bookSourceUrl,
          sourceName: source.bookSourceName
        } as SearchBook
      }).filter((item): item is SearchBook => item !== null)

    } catch (e: any) {
      console.error(`[${source.bookSourceName}] Search failed:`, e.message)
      return []
    }
  }
}

export const searchService = new SearchService()
