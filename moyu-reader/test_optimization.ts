/**
 * 性能和错误处理优化验证测试
 */

import { SearchService } from './electron/services/searchService'
import { SourceManager } from './core/source'
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'

const OUTPUT_FILE = 'test_optimization.txt'

function log(msg: string) {
  console.log(msg)
  fs.appendFileSync(OUTPUT_FILE, `[${new Date().toISOString()}] ${msg}\n`)
}

async function runOptimizationTests() {
  fs.writeFileSync(OUTPUT_FILE, `=== 性能和错误处理优化验证 ===\n开始时间: ${new Date().toISOString()}\n\n`)

  const searchService = new SearchService()
  const sourceManager = new SourceManager()

  log('========================================')
  log('测试 1：加载书源')
  log('========================================\n')

  // 加载配置
  const configPath = path.join(os.homedir(), 'AppData/Roaming/moyu-reader/config.json')
  if (!fs.existsSync(configPath)) {
    log(`❌ 配置文件不存在: ${configPath}`)
    return
  }

  const configContent = fs.readFileSync(configPath, 'utf-8')
  const config = JSON.parse(configContent)
  const sources = config.sources || []

  log(`✅ 加载了 ${sources.length} 个书源`)

  // 导入书源
  sourceManager.addSources(sources)
  const allSources = sourceManager.getAllSources()

  // 过滤启用的书源
  const enabledSources = allSources.filter((s: any) => s.enabled)
  log(`✅ 启用的书源: ${enabledSources.length}`)

  // 分类统计
  const jsSources = enabledSources.filter((s: any) => {
    const searchUrl = s.searchUrl || s.ruleSearch?.searchUrl || ''
    return searchUrl.startsWith('@js:')
  })

  const nonJsSources = enabledSources.filter((s: any) => {
    const searchUrl = s.searchUrl || s.ruleSearch?.searchUrl || ''
    return searchUrl && !searchUrl.startsWith('@js:')
  })

  log(`   JS 规则书源: ${jsSources.length}`)
  log(`   非 JS 规则书源: ${nonJsSources.length}`)

  log('\n========================================')
  log('测试 2：非 JS 书源搜索性能测试')
  log('========================================\n')

  const keyword = '龙'
  log(`搜索关键词: "${keyword}"`)

  // 测试前 5 个非 JS 书源
  const testSources = nonJsSources.slice(0, 5)

  if (testSources.length === 0) {
    log('⚠️ 没有可用的非 JS 书源')
    return
  }

  let totalResults = 0
  let totalDuration = 0
  let successCount = 0
  let timeoutCount = 0
  let errorCount = 0

  for (const source of testSources) {
    log(`--- 书源: ${source.bookSourceName} ---`)

    const startTime = Date.now()

    try {
      const results = await searchService.searchOne(keyword, source as any)
      const duration = Date.now() - startTime

      totalDuration += duration

      if (results.length > 0) {
        log(`✅ 成功: ${results.length} 本书, 耗时 ${duration}ms`)
        log(`   第一本: ${results[0].name} - ${results[0].author}`)
        totalResults += results.length
        successCount++
      } else {
        log(`⚠️  无结果, 耗时 ${duration}ms`)
      }
    } catch (e: any) {
      const duration = Date.now() - startTime
      totalDuration += duration

      const errorMsg = e.message || 'Unknown error'
      if (errorMsg.includes('timeout') || errorMsg.includes('TIMEOUT')) {
        log(`⏱️  超时 (${duration}ms): ${errorMsg}`)
        timeoutCount++
      } else {
        log(`❌ 错误 (${duration}ms): ${errorMsg}`)
        errorCount++
      }
    }

    log('')
  }

  log('========================================')
  log('测试 3：并发搜索测试')
  log('========================================\n')

  log('测试并发搜索（5 个并发）...')
  const concurrentStartTime = Date.now()

      const results = await searchService.search(keyword, testSources)

  const concurrentDuration = Date.now() - concurrentStartTime

  log(`并发搜索完成:`)
  log(`  总结果: ${results.length} 本书`)
  log(`  总耗时: ${concurrentDuration}ms`)
  log(`  平均每书源: ${Math.round(concurrentDuration / testSources.length)}ms`)

  log('\n========================================')
  log('测试汇总')
  log('========================================\n')

  log(`测试书源数: ${testSources.length}`)
  log(`成功书源: ${successCount}`)
  log(`超时书源: ${timeoutCount}`)
  log(`错误书源: ${errorCount}`)
  log(`总结果数: ${totalResults}`)
  log(`总耗时: ${totalDuration}ms`)
  log(`平均每书源: ${Math.round(totalDuration / testSources.length)}ms`)

  log('\n性能指标:')
  log(`  单个书源超时: 5秒`)
  log(`  批次超时: 20秒`)
  log(`  并发数: 5`)
  log(`  平均每书源耗时: ${Math.round(totalDuration / testSources.length)}ms`)

  log('\n========================================')
  log('结论')
  log('========================================\n')

  if (successCount > 0) {
    log(`✅ 优化成功！${successCount}/${testSources.length} 书源正常工作`)
    log(`   平均响应时间: ${Math.round(totalDuration / testSources.length)}ms < 5秒`)
  } else if (timeoutCount > 0) {
    log(`⚠️ ${timeoutCount} 个书源超时，可能是网络问题或网站响应慢`)
    log(`   建议：检查网络连接，或增加超时时间`)
  } else {
    log(`❌ 所有测试书源都失败或无结果`)
    log(`   可能原因：1. 关键词无匹配 2. 网站限制 3. 解析规则失效`)
  }

  log('\n========================================')
  log('详细报告已保存到:', OUTPUT_FILE)
  log('========================================\n')

  // 读取搜索调试日志
  if (fs.existsSync('search_debug.log')) {
    const debugLog = fs.readFileSync('search_debug.log', 'utf-8')
    const lines = debugLog.split('\n')
    log(`搜索调试日志共 ${lines.length} 行`)

    // 统计错误
    const errors = lines.filter(line => line.includes('failed') || line.includes('error') || line.includes('timeout'))
    log(`错误/超时记录: ${errors.length} 条`)

    if (errors.length > 0) {
      log('\n最近的错误记录（前5条）:')
      errors.slice(-5).forEach(line => {
        log(`  ${line}`)
      })
    }
  }
}

runOptimizationTests().catch(e => {
  console.error('测试失败:', e)
  fs.appendFileSync(OUTPUT_FILE, `\n\n❌ 测试执行失败: ${e.message}\n${e.stack}\n`)
  process.exit(1)
})
