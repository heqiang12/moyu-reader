/**
 * 狗狗书籍书源测试脚本
 * 使用项目实际代码模块进行完整测试
 */

import { SourceTestService } from '../electron/services/sourceTestService'
import { dogshuSource } from '../core/presetSources/dogshu'

// 测试配置
const TEST_CONFIG = {
  keyword: '修真',
  expectedMinBooks: 1,
  expectedMinChapters: 10,
  expectedMinContentLength: 50
}

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m'
}

function log(msg: string, color: keyof typeof colors = 'reset') {
  console.log(`${colors[color]}${msg}${colors.reset}`)
}

function separator(title: string) {
  log('\n' + '='.repeat(60), 'blue')
  log(title, 'blue')
  log('='.repeat(60), 'blue')
}

/**
 * 主测试函数
 */
async function runTests() {
  log('='.repeat(60), 'blue')
  log('  狗狗书籍书源测试', 'blue')
  log('='.repeat(60), 'blue')
  log(`书源: ${dogshuSource.bookSourceName}`, 'yellow')
  log(`URL: ${dogshuSource.bookSourceUrl}`, 'yellow')
  log(`搜索关键词: ${TEST_CONFIG.keyword}`, 'yellow')

  const sourceTestService = new SourceTestService()
  const results: any = {
    search: null,
    toc: null,
    content: null,
    allPassed: false
  }

  // 测试 1: 搜索
  separator('测试 1: 搜索功能')
  try {
    const searchResult = await sourceTestService.testSource(dogshuSource)
    results.search = searchResult

    if (searchResult.success) {
      log('✅ 搜索测试通过', 'green')
      log(`   耗时: ${searchResult.duration}ms`)
      log(`   搜索结果数: ${searchResult.tests.search.data?.bookName ? '1+' : '0'}`)
      log(`   第一本书: ${searchResult.tests.search.data?.bookName || 'N/A'}`)
      log(`   书籍URL: ${searchResult.tests.search.data?.bookUrl || 'N/A'}`)
    } else {
      log('❌ 搜索测试失败', 'red')
      log(`   错误: ${searchResult.error}`, 'red')
      log(`   搜索错误详情: ${searchResult.tests.search.error}`, 'red')
    }
  } catch (error: any) {
    log(`❌ 搜索测试异常: ${error.message}`, 'red')
    console.error(error)
  }

  // 如果搜索失败，终止后续测试
  if (!results.search?.success) {
    separator('测试结果')
    log('搜索: ❌', 'red')
    log('目录: 跳过', 'yellow')
    log('正文: 跳过', 'yellow')
    log('\n❌ 搜索失败，终止后续测试', 'red')
    process.exit(1)
  }

  // 测试 2: 目录
  separator('测试 2: 目录获取')
  const bookUrl = results.search.tests.search.data.bookUrl

  try {
    // 使用 tocService 获取目录
    const { tocService } = await import('../electron/services/tocService')
    const chapters = await tocService.fetchToc(bookUrl, dogshuSource)

    if (chapters.length >= TEST_CONFIG.expectedMinChapters) {
      log('✅ 目录测试通过', 'green')
      log(`   找到章节数: ${chapters.length}`)
      log(`   第一章节: ${chapters[0]?.title}`)
      log(`   第一章节URL: ${chapters[0]?.url}`)
      results.toc = { passed: true, chapters, firstChapter: chapters[0] }
    } else {
      log('❌ 目录测试失败', 'red')
      log(`   找到章节数: ${chapters.length} (期望至少 ${TEST_CONFIG.expectedMinChapters} 个)`)
      results.toc = { passed: false, error: '章节数不足' }
    }
  } catch (error: any) {
    log(`❌ 目录测试异常: ${error.message}`, 'red')
    console.error(error)
    results.toc = { passed: false, error: error.message }
  }

  // 如果目录失败，终止后续测试
  if (!results.toc?.passed) {
    separator('测试结果')
    log('搜索: ✅', 'green')
    log('目录: ❌', 'red')
    log('正文: 跳过', 'yellow')
    log('\n❌ 目录失败，终止后续测试', 'red')
    process.exit(1)
  }

  // 测试 3: 正文
  separator('测试 3: 正文获取')
  const chapterUrl = results.toc.firstChapter.url

  try {
    // 使用 bookManager 获取正文
    const { bookManager } = await import('../core/book')
    const contentRule = dogshuSource.ruleContent.content

    const content = await bookManager.getChapterContent(
      dogshuSource.bookSourceUrl,
      chapterUrl,
      contentRule
    )

    if (content.length >= TEST_CONFIG.expectedMinContentLength) {
      log('✅ 正文测试通过', 'green')
      log(`   内容长度: ${content.length} 字符`)
      log(`   内容预览: ${content.substring(0, 100)}...`)
      results.content = { passed: true, length: content.length }
    } else {
      log('❌ 正文测试失败', 'red')
      log(`   内容长度: ${content.length} (期望至少 ${TEST_CONFIG.expectedMinContentLength} 字符)`)
      log(`   内容预览: ${content.substring(0, 200)}`)
      results.content = { passed: false, error: '内容过短', length: content.length }
    }
  } catch (error: any) {
    log(`❌ 正文测试异常: ${error.message}`, 'red')
    console.error(error)
    results.content = { passed: false, error: error.message }
  }

  // 总结
  separator('测试结果汇总')
  results.allPassed = results.search?.success && results.toc?.passed && results.content?.passed

  log(`  搜索: ${results.search?.success ? '✅' : '❌'}`, results.search?.success ? 'green' : 'red')
  log(`  目录: ${results.toc?.passed ? '✅' : '❌'}`, results.toc?.passed ? 'green' : 'red')
  log(`  正文: ${results.content?.passed ? '✅' : '❌'}`, results.content?.passed ? 'green' : 'red')

  if (results.allPassed) {
    log('\n✅ 所有测试通过！', 'green')
    log('\n配置正确，代码正常工作。', 'green')
    log('如果应用中检测失败，可能是缓存问题。', 'yellow')
    log('\n解决方法:', 'yellow')
    log('1. 完全关闭应用', 'yellow')
    log('2. 删除缓存文件夹: rmdir /s /q "%APPDATA%\\moyu-reader"', 'yellow')
    log('3. 重新启动: npm run dev', 'yellow')
    log('4. 打开书源管理，点击检测', 'yellow')
  } else {
    log('\n❌ 部分测试失败', 'red')
    log('\n请检查日志和错误信息。', 'red')
  }

  // 输出详细报告
  separator('详细报告')
  console.log(JSON.stringify(results, null, 2))

  process.exit(results.allPassed ? 0 : 1)
}

// 运行测试
runTests().catch(error => {
  log(`\n❌ 测试执行失败: ${error.message}`, 'red')
  console.error(error)
  process.exit(1)
})
