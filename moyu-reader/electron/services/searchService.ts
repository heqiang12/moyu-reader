import { BookSource, SearchBook } from '../../core/types'
import * as fs from 'fs'
import * as path from 'path'
import { UniversalSourceEngine } from './universalSourceEngine'

const LOG_FILE = path.join(process.cwd(), 'search_debug.log')

// 确保日志文件使用 UTF-8 编码
function logToFile(msg: string) {
  try {
    const time = new Date().toISOString()
    // 使用 UTF-8 编码写入文件
    fs.appendFileSync(LOG_FILE, `[${time}] ${msg}\n`, { encoding: 'utf8' })
  } catch {}
}

// 初始化时清理日志文件（使用 UTF-8）
fs.writeFileSync(LOG_FILE, '--- Search Service Debug Log ---\n', { encoding: 'utf8' })

// 修复 Windows 终端中文乱码
// 设置控制台输出编码为 UTF-8
try {
  if (process.platform === 'win32') {
    // 设置控制台代码页为 65001 (UTF-8)
    require('child_process').execSync('chcp 65001', { stdio: 'ignore' })
  }
} catch {}

/**
 * 从规则中提取实际的规则字符串
 * 处理字符串规则和对象格式的规则
 */
function getRuleString(rule: any): string {
  if (typeof rule === 'string') {
    return rule
  }
  if (typeof rule === 'object' && rule.rule) {
    return rule.rule
  }
  return String(rule || '')
}

export class SearchService {
  constructor() {
    // Clear log file on startup
    try {
      fs.writeFileSync(LOG_FILE, '--- Search Service Debug Log ---\n')
    } catch {}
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

    logToFile(`Start searching: keyword="${keyword}", validSources=${validSources.length}`)

    // 并发控制：每次最多 N 个请求
    const CONCURRENCY = 5 // 降低并发，提高成功率
    const BATCH_TIMEOUT = 20000 // 批次总超时（20秒）

    for (let i = 0; i < validSources.length; i += CONCURRENCY) {
      const batch = validSources.slice(i, i + CONCURRENCY)
      logToFile(`Processing batch ${Math.floor(i / CONCURRENCY) + 1} (${batch.length} sources)`)

      const tasks = batch.map(source => this.searchOne(keyword, source))

      // 增加批次超时，防止卡住
      try {
        const batchPromise = Promise.allSettled(tasks)
        const timeoutPromise = new Promise<PromiseSettledResult<SearchBook[]>[]>((resolve) => {
          setTimeout(() => {
            logToFile(`Batch ${Math.floor(i / CONCURRENCY) + 1} timed out`)
            resolve([])
          }, BATCH_TIMEOUT)
        })

        const taskResults = await Promise.race([batchPromise, timeoutPromise])

        taskResults.forEach(res => {
          if (res.status === 'fulfilled') {
            results.push(...res.value)
          }
        })
      } catch (e: any) {
        logToFile(`Batch error: ${e.message}`)
      }
    }

    logToFile(`Search completed: total results=${results.length}`)
    return results
  }

  /**
   * 搜索书籍 (流式返回结果)
   * @param keyword 关键词
   * @param sources 书源列表
   * @param onProgress 每个书源搜索完成时的回调
   * @returns 搜索结果列表
   */
  async searchWithProgress(
    keyword: string,
    sources: BookSource[],
    onProgress: (results: SearchBook[]) => void
  ): Promise<SearchBook[]> {
    const allResults: SearchBook[] = []

    // 过滤启用的且有搜索规则的书源
    const validSources = sources.filter(s => s.enabled && s.ruleSearch)

    console.log(`[SEARCH-SERVICE] Start streaming search: keyword="${keyword}", validSources=${validSources.length}`)
    logToFile(`Start streaming search: keyword="${keyword}", validSources=${validSources.length}`)

    if (validSources.length === 0) {
      console.log('[SEARCH-SERVICE] No valid sources found!')
      logToFile('No valid sources found (need enabled source with ruleSearch)')
      onProgress([])
      return []
    }

    // 限制最多处理 30 个书源（避免搜索时间过长）
    const MAX_SOURCES = 30
    const sourcesToProcess = validSources.slice(0, MAX_SOURCES)
    const remainingCount = validSources.length - MAX_SOURCES
    
    console.log(`[SEARCH-SERVICE] Processing ${sourcesToProcess.length} sources${remainingCount > 0 ? ` (${remainingCount} more skipped)` : ''}`)
    logToFile(`Processing ${sourcesToProcess.length} sources (total: ${validSources.length})`)

    // 全局超时控制（45秒后强制结束）
    const GLOBAL_TIMEOUT = 45000
    const startTime = Date.now()
    
    const isTimeout = () => (Date.now() - startTime) > GLOBAL_TIMEOUT

    // 并发控制：每批最多 5 个源
    const CONCURRENCY = 5

    for (let i = 0; i < sourcesToProcess.length && !isTimeout(); i += CONCURRENCY) {
      const batch = sourcesToProcess.slice(i, i + CONCURRENCY)
      const batchNum = Math.floor(i / CONCURRENCY) + 1
      const totalBatches = Math.ceil(sourcesToProcess.length / CONCURRENCY)
      
      console.log(`[SEARCH-SERVICE] Batch ${batchNum}/${totalBatches}: ${batch.map(s => s.bookSourceName).join(', ')}`)
      logToFile(`Processing batch ${batchNum}/${totalBatches}`)

      // 并发处理这一批的每个源
      const batchPromises = batch.map(async (source) => {
        if (isTimeout()) {
          console.log(`[SEARCH-SERVICE] Timeout, skipping ${source.bookSourceName}`)
          return []
        }

        try {
          // 单个源的超时控制（6秒）
          const results = await Promise.race([
            this.searchOne(keyword, source),
            new Promise(resolve => setTimeout(resolve, 6000)).then(() => {
              console.log(`[SEARCH-SERVICE] Source timeout: ${source.bookSourceName}`)
              return [] as SearchBook[]
            })
          ])
          
          onProgress(results)
          console.log(`[SEARCH-SERVICE] ${source.bookSourceName}: ${results.length} results (${(Date.now() - startTime)}ms)`)
          
          if (results.length > 0) {
            allResults.push(...results)
          }
          return results
        } catch (e: any) {
          console.error(`[SEARCH-SERVICE] Source error ${source.bookSourceName}:`, e.message)
          logToFile(`[${source.bookSourceName}] Error: ${e.message}`)
          onProgress([])
          return []
        }
      })

      // 等待这一批完成（带批次超时）
      const batchResult = await Promise.race([
        Promise.all(batchPromises),
        new Promise(resolve => setTimeout(resolve, 10000)).then(() => 'timeout' as const)
      ])
      
      console.log(`[SEARCH-SERVICE] Batch ${batchNum}/${totalBatches} completed`)
    }

    const elapsed = Date.now() - startTime
    console.log(`[SEARCH-SERVICE] Search completed: ${allResults.length} results in ${elapsed}ms`)
    logToFile(`Streaming search completed: total results=${allResults.length}, time=${elapsed}ms`)
    
    // 发送完成标记
    onProgress([])
    
    return allResults
  }

  /**
     * 搜索单个书源 - 使用通用引擎
     */
  async searchOne(keyword: string, source: BookSource): Promise<SearchBook[]> {
     const sourceName = source.bookSourceName || 'Unknown'
     const startTime = Date.now()

     try {
       const searchRule = source.ruleSearch
       const rawSearchUrl = source.searchUrl || searchRule.searchUrl

       if (!rawSearchUrl) {
          console.log(`[${sourceName}] No searchUrl found`)
          logToFile(`[${sourceName}] No searchUrl found`)
          return []
       }

       console.log(`[${sourceName}] Using UniversalSourceEngine`)
       logToFile(`[${sourceName}] Using UniversalSourceEngine`)

       // 使用通用引擎搜索（引擎会解析 Legado 格式的 searchUrl）
       const engine = new UniversalSourceEngine(source.bookSourceUrl, sourceName)
       
       const results = await engine.search(keyword, rawSearchUrl, {
         bookList: searchRule.bookList,
         name: searchRule.name,
         author: searchRule.author,
         bookUrl: searchRule.bookUrl,
         coverUrl: searchRule.coverUrl,
         intro: searchRule.intro,
         kind: searchRule.kind,
         lastChapter: searchRule.lastChapter,
         wordCount: searchRule.wordCount
       })

      const duration = Date.now() - startTime
      logToFile(`[${sourceName}] Completed: ${results.length} valid items in ${duration}ms`)

      console.log(`[${sourceName}] Found ${results.length} books in ${duration}ms`)

      return results

    } catch (e: any) {
      const duration = Date.now() - startTime
      const errorMsg = e.message || 'Unknown error'
      logToFile(`[${sourceName}] Search failed after ${duration}ms: ${errorMsg}`)
      console.error(`[${sourceName}] Search error:`, errorMsg)
      return []
    }
  }

}

export const searchService = new SearchService()
