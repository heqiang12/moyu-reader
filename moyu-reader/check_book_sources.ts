import { SearchService } from './electron/services/searchService'
import { SourceManager } from './core/source'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'

const OUTPUT_FILE = 'book_source_health_report.txt'

function log(msg: string) {
  console.log(msg)
  fs.appendFileSync(OUTPUT_FILE, `[${new Date().toISOString()}] ${msg}\n`)
}

interface HealthCheckResult {
  sourceName: string
  sourceUrl: string
  status: 'healthy' | 'error' | 'no-results' | 'invalid' | 'timeout'
  duration: number
  resultCount: number
  error?: string
  issues: string[]
}

interface HealthReport {
  totalSources: number
  checkedSources: number
  healthySources: number
  errorSources: number
  noResultsSources: number
  invalidSources: number
  averageDuration: number
  timeoutSources: number
  sources: HealthCheckResult[]
  summary: {
    totalResults: number
    fastest: number
    slowest: number
    commonIssues: Record<string, number>
  }
}

class BookSourceHealthChecker {
  private searchService: SearchService
  private sourceManager: SourceManager
  private configPath: string

  constructor() {
    this.searchService = new SearchService()
    this.sourceManager = new SourceManager()
    this.configPath = path.join(os.homedir(), 'AppData/Roaming/moyu-reader/config.json')
  }

  /**
   * 加载书源配置
   */
  async loadSources(): Promise<any[]> {
    if (!fs.existsSync(this.configPath)) {
      log(`❌ 配置文件不存在: ${this.configPath}`)
      return []
    }

    const configContent = fs.readFileSync(this.configPath, 'utf-8')
    const config = JSON.parse(configContent)
    return config.sources || []
  }

  /**
   * 检查单个书源的健康状态
   */
  async checkSourceHealth(source: any, keyword: string = '龙'): Promise<HealthCheckResult> {
    const result: HealthCheckResult = {
      sourceName: source.bookSourceName || 'Unknown',
      sourceUrl: source.bookSourceUrl,
      status: 'healthy',
      duration: 0,
      resultCount: 0,
      issues: []
    }

    try {
      const startTime = Date.now()

      // 1. 检查必要的字段
      const issues: string[] = []

      if (!source.bookSourceUrl) {
        issues.push('缺少 bookSourceUrl')
      }

      if (!source.enabled) {
        issues.push('未启用')
      }

      if (!source.ruleSearch && !source.searchUrl) {
        issues.push('缺少 ruleSearch 和 searchUrl')
      }

      // 检查 searchUrl（可能在 ruleSearch 内或顶层）
      const hasSearchUrl = source.ruleSearch?.searchUrl || source.searchUrl
      if (!hasSearchUrl) {
        issues.push('缺少 searchUrl')
      }

      if (issues.length > 0) {
        result.status = 'invalid'
        result.issues = issues
        result.duration = Date.now() - startTime
        return result
      }

      // 2. 执行搜索测试
      const results = await this.searchService.searchOne(keyword, source)
      const duration = Date.now() - startTime

      result.duration = duration
      result.resultCount = results.length

      // 3. 判断状态
      if (duration > 5000) {
        result.status = 'timeout'
        issues.push(`超时 (${duration}ms)`)
      } else if (results.length === 0) {
        result.status = 'no-results'
        issues.push('无搜索结果')
      } else {
        result.status = 'healthy'
      }

    } catch (e: any) {
      result.status = 'error'
      result.issues = [`错误: ${e.message}`]
      log(`检查失败: ${source.bookSourceName}: ${e.message}`)
    }

    return result
  }

  /**
   * 生成健康报告
   */
  async generateHealthReport(keyword: string = '龙'): Promise<HealthReport> {
    log('========================================')
    log('开始书源健康检查')
    log('========================================\n')

    // 加载书源
    const sources = await this.loadSources()
    const totalSources = sources.length

    if (totalSources === 0) {
      return {
        totalSources: 0,
        checkedSources: 0,
        healthySources: 0,
        errorSources: 0,
        noResultsSources: 0,
        invalidSources: 0,
        averageDuration: 0,
        timeoutSources: 0,
        sources: [],
        summary: {
          totalResults: 0,
          fastest: 0,
          slowest: 0,
          commonIssues: {}
        }
      }
    }

    log(`✅ 加载了 ${totalSources} 个书源`)

    // 导入到 SourceManager
    this.sourceManager.addSources(sources)

    // 过滤启用的书源
    const enabledSources = sources.filter((s: any) => s.enabled)

    // 筛选有 searchUrl 的源（支持 ruleSearch.searchUrl 或 顶层 searchUrl）
    const searchableSources = enabledSources.filter((s: any) =>
      s.ruleSearch?.searchUrl || s.searchUrl
    )

    const checkedSources = searchableSources.slice(0, 30) // 先检查前 30 个

    log(`总启用的书源数: ${enabledSources.length}`)
    log(`支持搜索的书源数: ${searchableSources.length}`)
    log(`检查书源数: ${checkedSources.length}\n`)

    const healthResults: HealthCheckResult[] = []
    let totalResults = 0

    // 检查每个书源
    for (const source of checkedSources) {
      log(`检查书源: ${source.bookSourceName}...`)

      const result = await this.checkSourceHealth(source, keyword)
      healthResults.push(result)

      totalResults += result.resultCount

      // 显示结果
      if (result.status === 'healthy') {
        log(`  ✅ 健康 - ${result.resultCount} 本书，耗时 ${result.duration}ms`)
      } else if (result.status === 'no-results') {
        log(`  ⚠️  无结果 - 耗时 ${result.duration}ms，问题: ${result.issues.join(', ')}`)
      } else if (result.status === 'timeout') {
        log(`  ⏱️  超时 - ${result.duration}ms`)
      } else if (result.status === 'error') {
        log(`  ❌ 错误 - ${result.error}`)
      } else {
        log(`  ⚠️  无效 - ${result.issues.join(', ')}`)
      }
    }

    // 统计
    const healthyCount = healthResults.filter(s => s.status === 'healthy').length
    const errorCount = healthResults.filter(s => s.status === 'error').length
    const noResultsCount = healthResults.filter(s => s.status === 'no-results').length
    const invalidCount = healthResults.filter(s => s.status === 'invalid').length
    const timeoutCount = healthResults.filter(s => s.status === 'timeout').length

    const durations = healthResults
      .filter(s => s.status === 'healthy' || s.status === 'no-results')
      .map(s => s.duration)
    const avgDuration = durations.length > 0
      ? durations.reduce((a, b) => a + b, 0) / durations.length
      : 0

    const fastest = durations.length > 0 ? Math.min(...durations) : 0
    const slowest = durations.length > 0 ? Math.max(...durations) : 0

    // 统计常见问题
    const allIssues = sources.flatMap(s => s.issues)
    const commonIssuesMap: Record<string, number> = {}

    allIssues.forEach(issue => {
      commonIssuesMap[issue] = (commonIssuesMap[issue] || 0) + 1
    })

    const commonIssues = Object.entries(commonIssuesMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)

    // 生成报告
    const report: HealthReport = {
      totalSources,
      checkedSources: checkedSources.length,
      healthySources: healthyCount,
      errorSources: errorCount,
      noResultsSources: noResultsCount,
      invalidSources: invalidCount,
      timeoutSources: timeoutCount,
      averageDuration: avgDuration,
      sources: healthResults,
      summary: {
        totalResults,
        fastest,
        slowest,
        commonIssues: Object.fromEntries(commonIssues)
      }
    }

    return report
  }

  /**
   * 生成人类可读的文本报告
   */
  async generateTextReport(report: HealthReport, keyword: string): Promise<void> {
    const reportFile = 'book_source_health_text_report.txt'

    fs.writeFileSync(reportFile, `=== 书源健康检查报告 ===\n`)
    fs.appendFileSync(reportFile, `检查时间: ${new Date().toISOString()}\n`)
    fs.appendFileSync(reportFile, `搜索关键词: "${keyword}"\n`)
    fs.appendFileSync(reportFile, `总书源数: ${report.totalSources}\n`)
    fs.appendFileSync(reportFile, `检查书源数: ${report.checkedSources}\n\n`)

    fs.appendFileSync(reportFile, `========================================\n`)
    fs.appendFileSync(reportFile, `健康检查汇总\n`)
    fs.appendFileSync(reportFile, `========================================\n\n`)

    fs.appendFileSync(reportFile, `总书源: ${report.totalSources}\n`)
    fs.appendFileSync(reportFile, `检查数: ${report.checkedSources}\n\n`)

    fs.appendFileSync(reportFile, `健康书源: ${report.healthySources} (${(report.healthySources / report.checkedSources * 100).toFixed(1)}%)\n`)
    fs.appendFileSync(reportFile, `错误书源: ${report.errorSources} (${(report.errorSources / report.checkedSources * 100).toFixed(1)}%)\n`)
    fs.appendFileSync(reportFile, `无结果书源: ${report.noResultsSources} (${(report.noResultsSources / report.checkedSources * 100).toFixed(1)}%)\n`)
    fs.appendFileSync(reportFile, `无效书源: ${report.invalidSources} (${(report.invalidSources / report.checkedSources * 100).toFixed(1)}%)\n`)
    fs.appendFileSync(reportFile, `超时书源: ${report.timeoutSources} (${(report.timeoutSources / report.checkedSources * 100).toFixed(1)}%)\n`)

    fs.appendFileSync(reportFile, `\n========================================`)
    fs.appendFileSync(reportFile, `性能统计\n`)
    fs.appendFileSync(reportFile, `========================================\n\n`)

    fs.appendFileSync(reportFile, `平均响应时间: ${report.averageDuration.toFixed(0)}ms\n`)
    fs.appendFileSync(reportFile, `最快书源: ${report.summary.fastest}ms`)
    fs.appendFileSync(reportFile, `最慢书源: ${report.summary.slowest}ms\n`)

    fs.appendFileSync(reportFile, `\n========================================`)
    fs.appendFileSync(reportFile, `搜索结果汇总\n`)
    fs.appendFileSync(reportFile, `========================================\n\n`)

    fs.appendFileSync(reportFile, `总搜索结果: ${report.summary.totalResults} 本书\n`)

    fs.appendFileSync(reportFile, `\n========================================`)
    fs.appendFileSync(reportFile, `常见问题（Top 10）\n`)
    fs.appendFileSync(reportFile, `========================================\n\n`)

    const commonIssues = Object.entries(report.summary.commonIssues)
      .slice(0, 10)
      .map(([issue, count]) => `${issue}: ${count} 次`)
      .join('\n')

    fs.appendFileSync(reportFile, commonIssues)

    fs.appendFileSync(reportFile, `\n========================================`)
    fs.appendFileSync(reportFile, `健康书源详情\n`)
    fs.appendFileSync(reportFile, `========================================\n\n`)

    const healthySources = report.sources.filter(s => s.status === 'healthy')

    healthySources.slice(0, 10).forEach(source => {
      fs.appendFileSync(reportFile, `${source.sourceName}`)
      fs.appendFileSync(reportFile, `  状态: 健康`)
      fs.appendFileSync(reportFile, `  搜索结果: ${source.resultCount} 本书`)
      fs.appendFileSync(reportFile, `  响应时间: ${source.duration}ms`)
      fs.appendFileSync(reportFile, `  URL: ${source.sourceUrl}`)
      fs.appendFileSync(reportFile, '')
    })

    if (healthySources.length > 10) {
      fs.appendFileSync(reportFile, `\n... 还有 ${healthySources.length - 10} 个健康书源`)
    }

    // 其他状态的书源
    const notHealthySources = report.sources.filter(s => s.status !== 'healthy')

    if (notHealthySources.length > 0) {
      fs.appendFileSync(reportFile, `\n========================================`)
      fs.appendFileSync(reportFile, `其他书源\n`)
      fs.appendFileSync(reportFile, `========================================\n\n`)

      notHealthySources.slice(0, 10).forEach(source => {
        fs.appendFileSync(reportFile, `${source.sourceName}`)
        fs.appendFileSync(reportFile, `  状态: ${source.status}`)
        if (source.issues && source.issues.length > 0) {
          fs.appendFileSync(reportFile, `  问题: ${source.issues.join('; ')}`)
        }
        fs.appendFileSync(reportFile, '')
      })

      if (notHealthySources.length > 10) {
        fs.appendFileSync(reportFile, `\n... 还有 ${notHealthySources.length - 10} 个其他书源`)
      }
    }

    fs.appendFileSync(reportFile, `\n========================================`)
    fs.appendFileSync(reportFile, `修复建议\n`)
    fs.appendFileSync(reportFile, `========================================\n\n`)

    if (report.invalidSources > 0) {
      fs.appendFileSync(reportFile, `1. 修复无效书源 (${report.invalidSources} 个）\n`)
      const invalidSources = report.sources.filter(s => s.status === 'invalid')
      invalidSources.slice(0, 5).forEach(source => {
        fs.appendFileSync(reportFile, `   ${source.sourceName} - ${source.issues.join('; ')}`)
      })
      fs.appendFileSync(reportFile, '')
    }

    if (report.noResultsSources > 0) {
      fs.appendFileSync(reportFile, `2. 修复无结果书源 (${report.noResultsSources} 个）\n`)
      const noResultsSources = report.sources.filter(s => s.status === 'no-results')
      noResultsSources.slice(0, 5).forEach(source => {
        fs.appendFileSync(reportFile, `   ${source.sourceName}`)
        if (source.issues && source.issues.length > 0) {
          fs.appendFileSync(reportFile, `   - ${source.issues.join('; ')}`)
        }
      })
      fs.appendFileSync(reportFile, '')
    }

    if (report.timeoutSources > 0) {
      fs.appendFileSync(reportFile, `3. 修复超时书源 (${report.timeoutSources} 个）\n`)
      const timeoutSources = report.sources.filter(s => s.status === 'timeout')
      timeoutSources.slice(0, 5).forEach(source => {
        fs.appendFileSync(reportFile, `   ${source.sourceName} - ${source.duration}ms 超时`)
      })
      fs.appendFileSync(reportFile, '')
    }

    fs.appendFileSync(reportFile, `\n`)
    fs.appendFileSync(reportFile, `========================================`)
    fs.appendFileSync(reportFile, `健康检查完成`)
    fs.appendFileSync(reportFile, `========================================\n`)

    log(`健康检查完成，报告已保存到: ${reportFile}`)
  }
}

async function runHealthCheck() {
  const checker = new BookSourceHealthChecker()

  try {
    const report = await checker.generateHealthReport('龙')
    const textReport = await checker.generateTextReport(report, '龙')

    console.log('\n========================================')
    console.log('书源健康检查完成')
    console.log('========================================\n')

    console.log(`总书源数: ${report.totalSources}`)
    console.log(`检查书源数: ${report.checkedSources}`)
    console.log(`健康书源: ${report.healthySources} (${(report.healthySources / report.checkedSources * 100).toFixed(1)}%)`)
    console.log(`错误书源: ${report.errorSources} (${(report.errorSources / report.checkedSources * 100).toFixed(1)}%)`)
    console.log(`无结果书源: ${report.noResultsSources} (${(report.noResultsSources / report.checkedSources * 100).toFixed(1)}%)`)
    console.log(`平均响应时间: ${report.averageDuration.toFixed(0)}ms`)
    console.log(`总搜索结果: ${report.summary.totalResults} 本书`)

    if (report.timeoutSources > 0) {
      console.log(`超时书源数: ${report.timeoutSources}`)
      const timeoutSources = report.sources.filter(s => s.status === 'timeout')
      timeoutSources.slice(0, 5).forEach(s => {
        console.log(`  - ${s.sourceName} (${s.duration}ms)`)
      })
    }

    console.log('\n常见问题（Top 10）:')
    Object.entries(report.summary.commonIssues)
      .slice(0, 10)
      .forEach(([issue, count]) => {
        console.log(`  ${issue}: ${count} 次`)
      })

  } catch (e: any) {
    console.error('健康检查失败:', e)
    process.exit(1)
  }
}

// 运行健康检查
runHealthCheck().catch(e => {
  console.error('健康检查失败:', e)
  process.exit(1)
})
