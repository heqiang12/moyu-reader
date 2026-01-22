import { httpClient } from './core/http'
import * as fs from 'fs'

const OUTPUT_FILE = 'test_source_analysis.txt'

function log(msg: string) {
  console.log(msg)
  fs.appendFileSync(OUTPUT_FILE, `[${new Date().toISOString()}] ${msg}\n`)
}

async function analyzeTestSource() {
  fs.writeFileSync(OUTPUT_FILE, `=== 测试书源 HTML 分析 ===\n开始时间: ${new Date().toISOString()}\n\n`)

  const testUrl = 'https://www.shenhuazhihou.com/e/search/index.php?key=龙'

  log('========================================')
  log('测试 1：获取测试网站 HTML')
  log('========================================\n')

  log(`请求 URL: ${testUrl}`)

  try {
    const response = await httpClient.get(testUrl, {
      responseType: 'arraybuffer',
      timeout: 10000
    })

    const buffer = response.data as any
    const decoder = new TextDecoder('utf-8')
    const html = decoder.decode(new Uint8Array(buffer))

    log(`✅ 成功获取 HTML，长度: ${html.length}`)

    // 保存完整 HTML 到文件
    fs.writeFileSync('test_source_html.html', html)
    log(`   HTML 已保存到: test_source_html.html`)

    // 分析 HTML 结构
    log('\n========================================')
    log('测试 2：分析 HTML 结构')
    log('========================================\n')

    // 查找书籍列表容器
    const listPatterns = [
      /class=["'][^"']*["']book[^"']*["']/gi,
      /class=['"][^']*["']book[^"']*['']/gi,
      /<article[^>]*class=["'][^"']*book/gi,
      /<div[^>]*class=["'][^"']*book/gi
    ]

    log('尝试匹配书籍列表容器:')
    const foundPatterns: string[] = []
    listPatterns.forEach((pattern, i) => {
      const matches = html.match(pattern)
      if (matches && matches.length > 0) {
        log(`  ${i + 1}. Pattern ${i}: 找到 ${matches.length} 个匹配`)
        foundPatterns.push(...matches.slice(0, 3)) // 只显示前 3 个
      }
    })

    if (foundPatterns.length === 0) {
      log('  ⚠️ 未找到明显的书籍列表容器')
      log('  建议：使用浏览器开发者工具手动检查 HTML 结构')
    }

    // 查找书籍项目
    const itemPatterns = [
      /<a[^>]*href=["'][^"']*\.html/gi,
      /<h[1-6][^>]*>[^<]*(小说|龙|书)[^<]*<\/h[1-6]>/gi,
      /class=["'][^"']*["']title["'][^"']*["']/gi
    ]

    log('\n尝试匹配书籍标题:')
    const titleMatches = html.match(/<h[1-6][^>]*>[^<]*(龙|小说)[^<]*<\/h[1-6]>/gi)
    if (titleMatches && titleMatches.length > 0) {
      log(`  找到 ${titleMatches.length} 个匹配`)
      titleMatches.slice(0, 5).forEach((match, i) => {
        log(`    ${i + 1}. ${match.substring(0, 100)}...`)
      })
    } else {
      log('  ⚠️ 未找到书籍标题')
    }

    // 查找作者
    const authorPatterns = [
      /作者[：:]\s*([^<\n]*)/gi,
      /class=["'][^"']*["']author["'][^"']*["'][^>]*>([^<]*)/gi
    ]

    log('\n尝试匹配作者:')
    const authorMatches = html.match(/作者[：:]\s*([^<\n]*)/gi)
    if (authorMatches && authorMatches.length > 0) {
      log(`  找到 ${authorMatches.length} 个匹配`)
      authorMatches.slice(0, 5).forEach((match, i) => {
        log(`    ${i + 1}. ${match.substring(0, 50)}...`)
      })
    } else {
      log('  ⚠️ 未找到作者信息')
    }

    // 查找链接
    const linkMatches = html.match(/href=["']([^"']*\.html)["']/gi)
    if (linkMatches && linkMatches.length > 0) {
      log(`\n找到 ${linkMatches.length} 个链接`)
      log('  前 5 个链接:')
      linkMatches.slice(0, 5).forEach((match, i) => {
        const url = match.match(/href=["']([^"']*)["']/)?.[1]
        log(`    ${i + 1}. ${url}`)
      })
    }

    // 尝试不同的选择器
    log('\n========================================')
    log('测试 3：测试不同选择器')
    log('========================================\n')

    const selectors = [
      '.book-list a',
      '.book-list li',
      '.article-list-item',
      'article h3',
      'h3 a',
      '.list-item',
      '.book-item',
      '.result-item',
      '.search-result'
    ]

    selectors.forEach(selector => {
      const count = (html.match(new RegExp(selector.replace(/[.]/g, '\\$&'), 'gi')) || []).length
      if (count > 0) {
        log(`  ${selector}: ${count} 个匹配`)
      }
    })

    log('\n========================================')
    log('分析完成')
    log('========================================\n')

    log('建议的下一步操作:')
    log('  1. 在浏览器中打开 test_source_html.html')
    log('  2. 使用开发者工具 (F12) 检查书籍列表结构')
    log('  3. 找到书籍标题、作者、链接的选择器')
    log('  4. 更新 test_source.json 中的 ruleSearch')

  } catch (e: any) {
    log(`❌ 请求失败: ${e.message}`)
    log(`   可能原因：1. 网络问题 2. 网站限制 3. URL 错误`)

    // 尝试不带参数的 URL
    log('\n========================================')
    log('测试 4：尝试不带参数的 URL')
    log('========================================\n')

    try {
      const simpleUrl = 'https://www.shenhuazhihou.com/e/search/index.php'
      log(`尝试 URL: ${simpleUrl}`)

      const response2 = await httpClient.get(simpleUrl, {
        responseType: 'arraybuffer',
        timeout: 10000
      })

      const buffer2 = response2.data as any
      const decoder2 = new TextDecoder('utf-8')
      const html2 = decoder2.decode(new Uint8Array(buffer2))

      log(`✅ 成功获取 HTML，长度: ${html2.length}`)
      fs.writeFileSync('test_source_html_simple.html', html2)
      log(`   HTML 已保存到: test_source_html_simple.html`)

      const titleMatches2 = html2.match(/<h[1-6][^>]*>[^<]*(龙|小说)[^<]*<\/h[1-6]>/gi)
      if (titleMatches2 && titleMatches2.length > 0) {
        log(`   找到 ${titleMatches2.length} 个可能的标题`)
      }

    } catch (e2: any) {
      log(`❌ 简单 URL 也失败: ${e2.message}`)
    }
  }

  log('\n========================================')
  log('详细报告已保存到:', OUTPUT_FILE)
  log('========================================\n')
}

analyzeTestSource().catch(e => {
  console.error('分析失败:', e)
  fs.appendFileSync(OUTPUT_FILE, `\n\n❌ 分析执行失败: ${e.message}\n${e.stack}\n`)
  process.exit(1)
})
