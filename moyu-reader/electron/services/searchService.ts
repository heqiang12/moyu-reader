import { ruleEngine } from '../../core/parser'
import { httpClient } from '../../core/http'
import { BookSource, SearchBook } from '../../core/types'
import { JsRuleExecutor, LegadoApiAdapter } from '../../core/js-rule'
import * as fs from 'fs'
import * as path from 'path'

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
    * 搜索单个书源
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

      // 记录原始搜索 URL（只记录前100字符）
      console.log(`[${sourceName}] Raw searchUrl: ${rawSearchUrl.substring(0, 100)}...`)
      logToFile(`[${sourceName}] Raw searchUrl: ${rawSearchUrl}`)

      // 处理 JS 规则的 searchUrl
      let url = rawSearchUrl
      let method = 'GET'
      let body: any = null
      let headers: Record<string, string> = {}

      if (JsRuleExecutor.isJsRule(rawSearchUrl)) {
        console.log(`[${sourceName}] Using JS rule for searchUrl`)
        logToFile(`[${sourceName}] Using JS rule for searchUrl`)
        const jsExecutor = new JsRuleExecutor()
        try {
          const result = await jsExecutor.executeSearchUrl(
            rawSearchUrl,
            keyword,
            1,
            source.bookSourceUrl,
            source
          )
          url = result.url
          if (result.options) {
            if (result.options.method) method = result.options.method.toUpperCase()
            if (result.options.body) body = result.options.body
            if (result.options.headers) headers = result.options.headers
          }
          console.log(`[${sourceName}] JS searchUrl executed: ${url}`)
          logToFile(`[${sourceName}] JS searchUrl executed: ${url}`)
        } catch (e: any) {
          console.log(`[${sourceName}] JS searchUrl execution failed: ${e.message}`)
          logToFile(`[${sourceName}] JS searchUrl execution failed: ${e.message}`)
          return []
        }
      } else {
        // 处理 URL (非 JS 规则)
        
        // 修复1: 清理 Legado 特殊变量语法 (如 {{cookie.removeCookie(...)}})
        url = url.replace(/\{\{[^}]*\.removeCookie[^}]*\}\}/g, '')
        url = url.replace(/\{\{[^}]*cookie[^}]*\}\}/gi, '')
        url = url.trim()
        
        // 先处理 Legado URL 格式: fullUrl,{"method":"POST","body":"key={{key}}"}
        // 这样可以确保 body 中的关键词也能正确替换
        let optionsPart = ''
        
        const urlSplit = url.split(',')
        if (urlSplit.length > 1 && urlSplit[1].trim().startsWith('{')) {
          url = urlSplit[0]
          optionsPart = urlSplit.slice(1).join(',')
          try {
            const options = JSON.parse(optionsPart)
            if (options.method) method = options.method.toUpperCase()
            if (options.body) body = options.body
            if (options.headers) headers = options.headers
            console.log(`[${sourceName}] Parsed Legado format: method=${method}, hasBody=${!!body}`)
          } catch (e) {
            console.log(`[${sourceName}] Failed to parse URL options: ${e}`)
            logToFile(`[${sourceName}] Failed to parse URL options: ${e}`)
          }
        }
        
        // URL 编码关键词
        const encodedKey = encodeURIComponent(keyword)
        
        // 替换 URL 中的关键词
        const originalUrl = url
        url = url
          .replace(/{{key}}/g, encodedKey)
          .replace(/%key%/g, encodedKey)
        
        // 替换页码 (默认为 1)
        url = url
          .replace(/{{page}}/g, '1')
          .replace(/%page%/g, '1')
        
        // 替换 body 中的关键词
        if (body && typeof body === 'string') {
          const originalBody = body
          body = body
            .replace(/{{key}}/g, encodedKey)
            .replace(/%key%/g, encodedKey)
            .replace(/{{page}}/g, '1')
            .replace(/%page%/g, '1')
          console.log(`[${sourceName}] Body replaced: ${originalBody.substring(0, 50)}... -> ${body.substring(0, 50)}...`)
        }
        
        console.log(`[${sourceName}] Final URL: ${url}`)
        console.log(`[${sourceName}] Method: ${method}, Body: ${body ? body.substring(0, 50) + '...' : 'none'}`)
      }

      // 修复2: 如果是相对路径，通过 baseUrl 补全（自动从 bookSourceUrl 提取）
      if (!url.startsWith('http')) {
        // 优先使用显式 baseUrl，否则从 bookSourceUrl 自动提取
        let base = source.baseUrl?.replace(/\/$/, '')
        
        if (!base && source.bookSourceUrl) {
          try {
            const urlObj = new URL(source.bookSourceUrl)
            base = urlObj.origin
            console.log(`[${sourceName}] Auto-extracted baseUrl: ${base}`)
            logToFile(`[${sourceName}] Auto-extracted baseUrl from bookSourceUrl: ${base}`)
          } catch (e) {
            console.log(`[${sourceName}] Failed to extract baseUrl from bookSourceUrl: ${source.bookSourceUrl}`)
          }
        }
        
        if (base) {
          const path = url.replace(/^\//, '')
          url = `${base}/${path}`
        } else {
           console.log(`[${sourceName}] Invalid relative URL (no baseUrl): ${url}`)
           logToFile(`[${sourceName}] Invalid relative URL (no baseUrl): ${url}`)
           return []
        }
      }

      console.log(`[${sourceName}] Final request: ${method} ${url}`)
      if (body) {
        console.log(`[${sourceName}] Body: ${body}`)
      }
      logToFile(`[${sourceName}] Request: ${method} ${url}${body ? ', body: ' + body : ''}`)

      // 获取响应（带超时）
      const SOURCE_TIMEOUT = 8000 // 增加到 8 秒
      let response

      try {
        const requestPromise = method === 'POST'
          ? httpClient.post(url, body, {
              headers,
              responseType: 'arraybuffer',
              timeout: SOURCE_TIMEOUT
            })
          : httpClient.get(url, {
              headers,
              responseType: 'arraybuffer',
              timeout: SOURCE_TIMEOUT
            })

        response = await requestPromise

      } catch (e: any) {
        const errorMsg = e.message || e.code || 'Network error'
        logToFile(`[${sourceName}] HTTP request failed: ${errorMsg}`)
        return []
      }

      const content = await this.decodeResponse(response)
      logToFile(`[${sourceName}] Response length: ${content.length}`)

      // 如果没有列表规则，无法解析
      const listRuleRaw = searchRule.bookList
      if (!listRuleRaw) {
        logToFile(`[${sourceName}] Missing bookList rule`)
        return []
      }

      const listRule = getRuleString(listRuleRaw)

      // 执行解析
      let items: any[] = []

      if (JsRuleExecutor.isJsRule(listRule)) {
        logToFile(`[${sourceName}] Using JS rule for bookList`)
        const jsExecutor = new JsRuleExecutor()
        try {
          const script = JsRuleExecutor.extractJsCode(listRule)
          const jsResult = await jsExecutor.execute(script, {
            key: keyword,
            page: 1,
            baseUrl: source.bookSourceUrl,
            result: content,
            url: '',
            java: new LegadoApiAdapter(source.bookSourceUrl),
            source
          })

          if (jsResult.success && jsResult.data) {
            if (Array.isArray(jsResult.data)) {
              items = jsResult.data
            } else if (typeof jsResult.data === 'string') {
              // Try to parse as JSON array
              try {
                items = JSON.parse(jsResult.data)
              } catch {
                items = []
              }
            } else {
              items = []
            }
          }
          logToFile(`[${sourceName}] JS bookList parsed ${items.length} items`)
        } catch (e: any) {
          logToFile(`[${sourceName}] JS bookList execution failed: ${e.message}`)
          items = []
        }
      } else {
        // 构建 itemRules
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

        // @ts-ignore
        items = ruleEngine.parseList<any>(content, listRule, itemRules)
        logToFile(`[${sourceName}] Parsed ${items.length} items`)
      }

      if (items.length > 0) {
        logToFile(`[${sourceName}] First item: ${JSON.stringify(items[0]).substring(0, 200)}`)
      }

      // 修复3: 格式化结果并过滤无效项
      const formatted = items.map(item => {
        // 校验：name 和 bookUrl 必须是非空字符串
        if (!item.name || !item.bookUrl) return null
        
        const name = String(item.name).trim()
        const bookUrl = String(item.bookUrl).trim()
        
        // 过滤空字符串
        if (!name || !bookUrl) return null
        
        // 过滤明显无效的书名（不包含中文字符）
        // 注意：这会过滤掉所有纯英文书籍
        if (!/[\u4e00-\u9fa5]/.test(name)) {
          console.log(`[${sourceName}] Filtered non-Chinese book: ${name}`)
          return null
        }

        // 解析完整 URL
        const resolvedBookUrl = ruleEngine.resolveUrl(source.bookSourceUrl, bookUrl)
        
        // 调试：记录 URL 解析
        if (items.indexOf(item) === 0) {
          logToFile(`[${sourceName}] URL解析示例: "${bookUrl}" => "${resolvedBookUrl}"`)
        }
        
        // 过滤无效的 bookUrl（空、/、或等于书源首页）
        if (!resolvedBookUrl || 
            resolvedBookUrl === source.bookSourceUrl || 
            resolvedBookUrl === source.bookSourceUrl + '/' ||
            resolvedBookUrl.endsWith('//')) {
          logToFile(`[${sourceName}] 过滤无效 bookUrl: ${name} - ${resolvedBookUrl}`)
          return null
        }

        return {
          name,
          author: item.author ? String(item.author).trim() : 'Unknown',
          bookUrl: resolvedBookUrl,
          coverUrl: item.coverUrl ? ruleEngine.resolveUrl(source.bookSourceUrl, item.coverUrl) : undefined,
          intro: item.intro ? String(item.intro).trim() : undefined,
          kind: item.kind ? String(item.kind).trim() : undefined,
          lastChapter: item.lastChapter ? String(item.lastChapter).trim() : undefined,
          wordCount: item.wordCount ? String(item.wordCount).trim() : undefined,
          sourceId: source.bookSourceUrl,
          sourceName: source.bookSourceName
        } as SearchBook
      }).filter((item): item is SearchBook => item !== null)

      const duration = Date.now() - startTime
      logToFile(`[${sourceName}] Completed: ${formatted.length} valid items in ${duration}ms`)

      return formatted

    } catch (e: any) {
      const duration = Date.now() - startTime
      const errorMsg = e.message || 'Unknown error'
      logToFile(`[${sourceName}] Search failed after ${duration}ms: ${errorMsg}`)
      return []
    }
  }

  /**
   * 解码响应数据 (支持 GBK)
   */
  private async decodeResponse(response: any): Promise<string> {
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

export const searchService = new SearchService()
