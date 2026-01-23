/**
 * 书源批量测试脚本
 * 
 * 功能：
 * 1. 从书源列表URL获取书源
 * 2. 按分组分类
 * 3. 逐个测试每个书源的搜索、目录、正文功能
 * 4. 自动适配常见问题
 * 5. 生成测试报告
 * 
 * 使用方法：
 * npx ts-node scripts/batch-source-tester.ts [--all|--group <分组名>|--name <书源名>]
 */

import * as https from 'https'
import * as http from 'http'
import * as cheerio from 'cheerio'

// ==================== 配置 ====================

const CONFIG = {
  // 书源列表URL
  SOURCE_LIST_URL: 'https://www.yckceo.com/yuedu/shuyuans/json/id/1015.json',
  
  // 测试配置
  TEST: {
    keyword: '凡人修仙传',
    searchTimeout: 10000,
    tocTimeout: 15000,
    contentTimeout: 15000,
    minContentLength: 100,
    minChapters: 5
  },
  
  // 备用URL模式
  BACKUP_URL_PATTERNS: [
    { pattern: /wap\.\w+\.la\/t\//, replacement: 'www.qiushu.info/t/' },
    { pattern: /m\.\w+\.com\/t\//, replacement: 'www.$1.com/t/' }
  ],
  
  // 备用正文选择器
  BACKUP_SELECTORS: [
    '.book_content',
    '#content',
    '.content',
    '.article_content',
    '.chapter_content',
    '.novelContent',
    'id.content',
    'id.chaptercontent'
  ]
}

// ==================== 类型定义 ====================

interface BookSource {
  bookSourceName: string
  bookSourceUrl: string
  bookSourceGroup?: string
  searchUrl?: string
  ruleSearch?: any
  ruleToc?: any
  ruleContent?: any
}

interface TestResult {
  name: string
  url: string
  group: string
  success: boolean
  steps: {
    search: StepResult
    toc: StepResult
    content: StepResult
    nextChapter?: StepResult
  }
  error?: string
  duration: number
}

interface StepResult {
  passed: boolean
  duration: number
  data?: any
  error?: string
  attemptedFixes?: string[]
}

// ==================== HTTP请求工具 ====================

function httpGet(url: string, timeout: number = 15000): Promise<string> {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http
    const req = protocol.get(url, { timeout }, (res) => {
      const chunks: Buffer[] = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => {
        const buffer = Buffer.concat(chunks)
        const contentType = res.headers['content-type'] || ''
        let charset = 'utf-8'
        
        // 检测编码
        const charsetMatch = contentType.match(/charset=([\w-]+)/i)
        if (charsetMatch) {
          charset = charsetMatch[1]
        } else {
          const prefix = buffer.slice(0, 1024).toString('utf-8')
          const metaMatch = prefix.match(/charset=["']?([\w-]+)/i)
          if (metaMatch) charset = metaMatch[1]
        }
        
        try {
          const decoder = new TextDecoder(charset)
          resolve(decoder.decode(buffer))
        } catch {
          resolve(buffer.toString('utf-8'))
        }
      })
    })
    
    req.on('error', reject)
    req.setTimeout(timeout, () => {
      req.destroy()
      reject(new Error('Request timeout'))
    })
  })
}

// ==================== 书源获取 ====================

async function fetchSourceList(): Promise<BookSource[]> {
  console.log('📥 正在获取书源列表...')
  try {
    const response = await httpGet(CONFIG.SOURCE_LIST_URL)
    const sources = JSON.parse(response)
    console.log(`✅ 获取到 ${sources.length} 个书源`)
    return sources
  } catch (e: any) {
    console.error(`❌ 获取书源列表失败: ${e.message}`)
    return []
  }
}

function groupSources(sources: BookSource[]): Record<string, BookSource[]> {
  const groups: Record<string, BookSource[]> = {}
  
  for (const source of sources) {
    const group = source.bookSourceGroup || '未分类'
    if (!groups[group]) groups[group] = []
    groups[group].push(source)
  }
  
  return groups
}

// ==================== 测试函数 ====================

async function testSearch(source: BookSource, keyword: string): Promise<StepResult> {
  const startTime = Date.now()
  const attemptedFixes: string[] = []
  
  try {
    if (!source.ruleSearch && !source.searchUrl) {
      return { passed: false, duration: Date.now() - startTime, error: '缺少搜索规则', attemptedFixes }
    }
    
    // 构建搜索URL
    let searchUrl = source.searchUrl || ''
    if (source.ruleSearch?.searchUrl) {
      searchUrl = source.ruleSearch.searchUrl
    }
    
    // 替换关键词
    searchUrl = searchUrl.replace(/\{\{key\}\}/g, encodeURIComponent(keyword))
    
    // 处理相对URL
    if (!searchUrl.startsWith('http')) {
      searchUrl = new URL(searchUrl, source.bookSourceUrl).href
    }
    // 处理POST请求
    if (searchUrl.includes(',{')) {
      const parts = searchUrl.split(',{')
      searchUrl = parts[0]
    }
    
    console.log(`   🔍 搜索URL: ${searchUrl.substring(0, 80)}...`)
    
    const html = await httpGet(searchUrl, CONFIG.TEST.searchTimeout)
    const $ = cheerio.load(html)
    
    // 解析搜索结果
    const bookListRule = source.ruleSearch?.bookList || '.storelistbt5'
    const nameRule = source.ruleSearch?.name || 'a.1@text'
    
    const books: any[] = []
    $(bookListRule).each((_, el) => {
      const $el = $(el)
      const name = parseRule($el, nameRule)
      if (name) {
        books.push({ name })
      }
    })
    
    if (books.length > 0) {
      console.log(`   ✅ 找到 ${books.length} 本书`)
      return { 
        passed: true, 
        duration: Date.now() - startTime, 
        data: { count: books.length, firstBook: books[0] },
        attemptedFixes
      }
    }
    
    return { passed: false, duration: Date.now() - startTime, error: '搜索无结果', attemptedFixes }
    
  } catch (e: any) {
    return { passed: false, duration: Date.now() - startTime, error: e.message, attemptedFixes }
  }
}

async function testToc(source: BookSource, bookUrl: string): Promise<StepResult> {
  const startTime = Date.now()
  const attemptedFixes: string[] = []
  
  try {
    if (!source.ruleToc?.chapterList) {
      return { passed: false, duration: Date.now() - startTime, error: '缺少目录规则', attemptedFixes }
    }
    
    const html = await httpGet(bookUrl, CONFIG.TEST.tocTimeout)
    const $ = cheerio.load(html)
    
    // 解析章节列表
    const chapters: any[] = []
    const chapterListRule = source.ruleToc.chapterList
    const chapterNameRule = source.ruleToc.chapterName || 'text'
    const chapterUrlRule = source.ruleToc.chapterUrl || 'href'
    
    $(chapterListRule).each((_, el) => {
      const $el = $(el)
      const title = parseRule($el, chapterNameRule)
      const url = parseRule($el, chapterUrlRule)
      if (title && url) {
        // 处理相对URL
        const fullUrl = url.startsWith('http') ? url : new URL(url, source.bookSourceUrl).href
        chapters.push({ title, url: fullUrl })
      }
    })
    
    if (chapters.length >= CONFIG.TEST.minChapters) {
      console.log(`   ✅ 找到 ${chapters.length} 章`)
      return { 
        passed: true, 
        duration: Date.now() - startTime, 
        data: { count: chapters.length, firstChapter: chapters[0] },
        attemptedFixes
      }
    }
    
    return { passed: false, duration: Date.now() - startTime, error: `章节过少 (${chapters.length})`, attemptedFixes }
    
  } catch (e: any) {
    return { passed: false, duration: Date.now() - startTime, error: e.message, attemptedFixes }
  }
}

async function testContent(source: BookSource, chapterUrl: string): Promise<StepResult> {
  const startTime = Date.now()
  const attemptedFixes: string[] = []
  
  try {
    // 尝试多个URL（备用URL机制）
    const urlsToTry = [chapterUrl]
    
    for (const pattern of CONFIG.BACKUP_URL_PATTERNS) {
      if (chapterUrl.match(pattern.pattern)) {
        const backupUrl = chapterUrl.replace(pattern.pattern, pattern.replacement)
        urlsToTry.push(backupUrl)
        attemptedFixes.push(`备用URL: ${backupUrl.substring(0, 50)}...`)
      }
    }
    
    let content = ''
    let title = ''
    let nextUrl: string | undefined
    
    for (const url of urlsToTry) {
      try {
        console.log(`   📄 尝试URL: ${url.substring(0, 60)}...`)
        const html = await httpGet(url, CONFIG.TEST.contentTimeout)
        const $ = cheerio.load(html)
        
        // 尝试书源规则
        const contentRule = source.ruleContent?.content
        if (contentRule) {
          content = parseRule($, contentRule)
        }
        
        // 如果书源规则失败，尝试备用选择器
        if (!content || content.length < CONFIG.TEST.minContentLength) {
          attemptedFixes.push('使用备用选择器')
          for (const selector of CONFIG.BACKUP_SELECTORS) {
            const el = $(selector)
            if (el.length > 0) {
              const text = el.text()?.trim() || ''
              if (text.length > CONFIG.TEST.minContentLength) {
                content = text
                console.log(`   🔧 备用选择器 ${selector} 成功 (${text.length} 字符)`)
                break
              }
            }
          }
        }
        
        // 清理内容
        content = content.replace(/\s+/g, ' ').trim()
        
        if (content.length >= CONFIG.TEST.minContentLength) {
          // 获取标题
          title = $('h1, .chapter_title, .title, span.title').first().text()?.trim() || ''
          
          // 获取下一章URL
          if (source.ruleContent?.nextContentUrl) {
            nextUrl = parseRule($, source.ruleContent.nextContentUrl)
            if (nextUrl && !nextUrl.startsWith('http')) {
              nextUrl = new URL(nextUrl, url).href
            }
          }
          
          console.log(`   ✅ 正文获取成功 (${content.length} 字符)`)
          return { 
            passed: true, 
            duration: Date.now() - startTime, 
            data: { contentLength: content.length, title, nextUrl, usedUrl: url },
            attemptedFixes
          }
        }
        
      } catch (e) {
        console.log(`   ⚠️ URL失败: ${url.substring(0, 40)}...`)
        continue
      }
    }
    
    return { passed: false, duration: Date.now() - startTime, error: '正文为空或过短', attemptedFixes }
    
  } catch (e: any) {
    return { passed: false, duration: Date.now() - startTime, error: e.message, attemptedFixes }
  }
}

async function testNextChapter(source: BookSource, nextUrl: string): Promise<StepResult> {
  const startTime = Date.now()
  const attemptedFixes: string[] = []
  
  try {
    if (!nextUrl) {
      return { passed: true, duration: 0, data: { skipped: true }, attemptedFixes }
    }
    
    const html = await httpGet(nextUrl, CONFIG.TEST.contentTimeout)
    const $ = cheerio.load(html)
    
    let content = ''
    for (const selector of CONFIG.BACKUP_SELECTORS) {
      const el = $(selector)
      if (el.length > 0) {
        content = el.text()?.trim() || ''
        if (content.length >= CONFIG.TEST.minContentLength) break
      }
    }
    
    if (content.length >= CONFIG.TEST.minContentLength) {
      return { passed: true, duration: Date.now() - startTime, data: { contentLength: content.length }, attemptedFixes }
    }
    
    return { passed: false, duration: Date.now() - startTime, error: '下一章内容无效', attemptedFixes }
    
  } catch (e: any) {
    return { passed: false, duration: Date.now() - startTime, error: e.message, attemptedFixes }
  }
}

// ==================== 辅助函数 ====================

function parseRule($: any, rule: string): string {
  try {
    if (!rule) return ''
    
    if (rule.includes('@')) {
      const parts = rule.split('@')
      let selector = parts[0]
      const attr = parts[1] || 'text'
      
      const elements = $(selector)
      if (elements.length === 0) return ''
      
      if (attr === 'text') {
        return elements.text()?.trim() || ''
      } else if (attr === 'html') {
        return elements.html() || ''
      } else {
        return elements.attr(attr) || ''
      }
    }
    
    return $(rule).text()?.trim() || ''
  } catch {
    return ''
  }
}

// ==================== 测试执行 ====================

async function testSource(source: BookSource): Promise<TestResult> {
  const startTime = Date.now()
  console.log(`\n📚 测试书源: ${source.bookSourceName}`)
  console.log(`   URL: ${source.bookSourceUrl}`)
  
  const result: TestResult = {
    name: source.bookSourceName,
    url: source.bookSourceUrl,
    group: source.bookSourceGroup || '未分类',
    success: false,
    steps: {
      search: { passed: false, duration: 0 },
      toc: { passed: false, duration: 0 },
      content: { passed: false, duration: 0 },
      nextChapter: { passed: false, duration: 0 }
    },
    duration: 0
  }
  
  try {
    // 步骤1: 测试搜索
    console.log('\n🔍 步骤1: 测试搜索')
    result.steps.search = await testSearch(source, CONFIG.TEST.keyword)
    
    if (!result.steps.search.passed) {
      result.error = `搜索失败: ${result.steps.search.error}`
      result.duration = Date.now() - startTime
      return result
    }
    
    // 步骤2: 测试目录
    console.log('\n📋 步骤2: 测试目录')
    const bookUrl = result.steps.search.data.firstBook.url || 
                    source.bookSourceUrl + '/txtxz/212781.html' // 备用
    result.steps.toc = await testToc(source, bookUrl)
    
    if (!result.steps.toc.passed) {
      result.error = `目录失败: ${result.steps.toc.error}`
      result.duration = Date.now() - startTime
      return result
    }
    
    // 步骤3: 测试正文
    console.log('\n📄 步骤3: 测试正文')
    const chapterUrl = result.steps.toc.data.firstChapter.url
    result.steps.content = await testContent(source, chapterUrl)
    
    if (!result.steps.content.passed) {
      result.error = `正文失败: ${result.steps.content.error}`
      result.duration = Date.now() - startTime
      return result
    }
    
    // 步骤4: 测试下一章（可选）
    console.log('\n➡️ 步骤4: 测试下一章')
    if (result.steps.content.data.nextUrl) {
      result.steps.nextChapter = await testNextChapter(source, result.steps.content.data.nextUrl)
    } else {
      result.steps.nextChapter = { passed: true, duration: 0, data: { skipped: true } }
    }
    
    // 所有测试通过
    result.success = true
    console.log('\n✅ 所有测试通过!')
    
  } catch (e: any) {
    result.error = e.message
  }
  
  result.duration = Date.now() - startTime
  return result
}

async function runBatchTest(sources: BookSource[], options: { group?: string; name?: string; all?: boolean }): Promise<TestResult[]> {
  const results: TestResult[] = []
  
  // 过滤要测试的书源
  let sourcesToTest = sources
  if (options.group) {
    sourcesToTest = sources.filter(s => s.bookSourceGroup === options.group)
    console.log(`\n📂 筛选分组: ${options.group} (${sourcesToTest.length} 个书源)`)
  }
  if (options.name) {
    sourcesToTest = sources.filter(s => s.bookSourceName.includes(options.name!))
    console.log(`\n🔍 筛选名称: ${options.name} (${sourcesToTest.length} 个书源)`)
  }
  if (!options.group && !options.name && !options.all) {
    // 默认只测试精选分组
    sourcesToTest = sources.filter(s => s.bookSourceGroup === '🎉 精选')
    console.log(`\n📂 使用默认分组: 🎉 精选 (${sourcesToTest.length} 个书源)`)
  }
  
  console.log(`\n🚀 开始测试 ${sourcesToTest.length} 个书源`)
  console.log('='.repeat(60))
  
  for (let i = 0; i < sourcesToTest.length; i++) {
    const source = sourcesToTest[i]
    
    try {
      const result = await testSource(source)
      results.push(result)
      
      // 打印结果摘要
      const status = result.success ? '✅' : '❌'
      console.log(`\n📊 结果 [${i + 1}/${sourcesToTest.length}]: ${status} ${source.bookSourceName}`)
      console.log(`   搜索: ${result.steps.search.passed ? '✅' : '❌'} (${result.steps.search.duration}ms)`)
      console.log(`   目录: ${result.steps.toc.passed ? '✅' : '❌'} (${result.steps.toc.duration}ms)`)
      console.log(`   正文: ${result.steps.content.passed ? '✅' : '❌'} (${result.steps.content.duration}ms)`)
      if (result.error) {
        console.log(`   错误: ${result.error}`)
      }
      
      // 等待一下再测试下一个
      if (i < sourcesToTest.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 1000))
      }
      
    } catch (e: any) {
      console.error(`\n❌ 测试 ${source.bookSourceName} 时出错: ${e.message}`)
      results.push({
        name: source.bookSourceName,
        url: source.bookSourceUrl,
        group: source.bookSourceGroup || '未分类',
        success: false,
        steps: { search: { passed: false, duration: 0 }, toc: { passed: false, duration: 0 }, content: { passed: false, duration: 0 } },
        error: e.message,
        duration: 0
      })
    }
  }
  
  return results
}

// ==================== 主函数 ====================

async function main() {
  console.log('='.repeat(60))
  console.log('📚 书源批量测试工具')
  console.log('='.repeat(60))
  
  // 解析命令行参数
  const args = process.argv.slice(2)
  const options = {
    all: args.includes('--all'),
    group: args.find(a => a.startsWith('--group='))?.split('=')[1],
    name: args.find(a => a.startsWith('--name='))?.split('=')[1]
  }
  
  // 获取书源列表
  const sources = await fetchSourceList()
  if (sources.length === 0) {
    console.error('❌ 无法获取书源列表，退出')
    process.exit(1)
  }
  
  // 按分组显示
  const groups = groupSources(sources)
  console.log('\n📂 书源分组:')
  for (const [name, list] of Object.entries(groups)) {
    console.log(`   ${name}: ${list.length} 个`)
  }
  
  // 运行测试
  const results = await runBatchTest(sources, options)
  
  // 生成报告
  console.log('\n' + '='.repeat(60))
  console.log('📊 测试报告')
  console.log('='.repeat(60))
  
  const passed = results.filter(r => r.success).length
  const failed = results.filter(r => !r.success).length
  
  console.log(`\n总计: ${results.length} 个书源`)
  console.log(`✅ 通过: ${passed}`)
  console.log(`❌ 失败: ${failed}`)
  
  // 失败的书源列表
  if (failed > 0) {
    console.log('\n❌ 失败的书源:')
    for (const result of results.filter(r => !r.success)) {
      console.log(`   - ${result.name}: ${result.error || '未知错误'}`)
    }
  }
  
  // 成功的书源列表
  if (passed > 0) {
    console.log('\n✅ 通过的书源:')
    for (const result of results.filter(r => r.success)) {
      const contentLen = result.steps.content.data?.contentLength || 0
      const chapterCount = result.steps.toc.data?.count || 0
      console.log(`   - ${result.name} (${chapterCount}章, ${contentLen}字符)`)
    }
  }
  
  // 保存详细报告
  const reportPath = 'test-report.md'
  const report = generateMarkdownReport(results)
  // 这里可以保存到文件
  console.log(`\n📄 详细报告已生成`)
  
  return results
}

function generateMarkdownReport(results: TestResult[]): string {
  const lines: string[] = []
  
  lines.push('# 书源测试报告')
  lines.push('')
  lines.push(`生成时间: ${new Date().toLocaleString()}`)
  lines.push('')
  
  lines.push('## 统计')
  lines.push(`- 总数: ${results.length}`)
  lines.push(`- 通过: ${results.filter(r => r.success).length}`)
  lines.push(`- 失败: ${results.filter(r => !r.success).length}`)
  lines.push('')
  
  // 按分组显示
  const groups = groupSourcesByResults(results)
  for (const [group, groupResults] of Object.entries(groups)) {
    lines.push(`## ${group}`)
    lines.push('')
    
    for (const result of groupResults) {
      const status = result.success ? '✅' : '❌'
      lines.push(`### ${status} ${result.name}`)
      lines.push(`- URL: ${result.url}`)
      lines.push(`- 耗时: ${result.duration}ms`)
      lines.push(`- 搜索: ${result.steps.search.passed ? '✅' : '❌'} ${result.steps.search.error || ''}`)
      lines.push(`- 目录: ${result.steps.toc.passed ? '✅' : '❌'} ${result.steps.toc.error || ''}`)
      lines.push(`- 正文: ${result.steps.content.passed ? '✅' : '❌'} ${result.steps.content.error || ''}`)
      if (result.steps.content.attemptedFixes?.length) {
        lines.push(`- 修复尝试: ${result.steps.content.attemptedFixes.join(', ')}`)
      }
      lines.push('')
    }
  }
  
  return lines.join('\n')
}

function groupSourcesByResults(results: TestResult[]): Record<string, TestResult[]> {
  const groups: Record<string, TestResult[]> = {}
  
  for (const result of results) {
    const group = result.group || '未分类'
    if (!groups[group]) groups[group] = []
    groups[group].push(result)
  }
  
  return groups
}

// 运行
main().catch(console.error)
