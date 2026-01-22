import { httpClient } from './core/http'
import * as fs from 'fs'

const OUTPUT_FILE = 'test_post_request.txt'

function log(msg: string) {
  console.log(msg)
  fs.appendFileSync(OUTPUT_FILE, `[${new Date().toISOString()}] ${msg}\n`)
}

async function testPostSearch() {
  fs.writeFileSync(OUTPUT_FILE, `=== POST 搜索测试 ===\n开始时间: ${new Date().toISOString()}\n\n`)

  const url = 'https://www.shenhuazhihou.com/e/search/index.php'

  log('========================================')
  log('测试 1：POST 请求（正确格式）')
  log('========================================\n')

  const formData = new URLSearchParams()
  formData.append('tbname', 'bookname')
  formData.append('show', 'title,writer')
  formData.append('tempid', '1')
  formData.append('keyboard', '龙')

  log(`URL: ${url}`)
  log(`Method: POST`)
  log(`Body: ${formData.toString()}`)

  try {
    const response = await httpClient.post(url, formData.toString(), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      responseType: 'arraybuffer',
      timeout: 10000
    })

    const buffer = response.data as any
    const decoder = new TextDecoder('utf-8')
    const html = decoder.decode(new Uint8Array(buffer))

    log(`✅ 成功获取响应，长度: ${html.length}`)
    fs.writeFileSync('test_post_result.html', html)

    // 检查是否有结果
    const hasResults = !html.includes('没有搜索到相关的内容')
    log(`   有结果: ${hasResults}`)

    if (hasResults) {
      log('\n找到可能的选择器:')

      // 查找书籍链接
      const bookLinks = html.match(/href=["']([^"']*\.(?:html|htm))["']/gi)
      if (bookLinks && bookLinks.length > 0) {
        log(`  书籍链接: ${bookLinks.length} 个`)
        bookLinks.slice(0, 5).forEach((link, i) => {
          const url = link.match(/href=["']([^"']*)["']/)?.[1]
          log(`    ${i + 1}. ${url}`)
        })
      }

      // 查找标题
      const titles = html.match(/<h[1-6][^>]*>[^<]*(?:龙|小说|神)[^<]*<\/h[1-6]>/gi)
      if (titles && titles.length > 0) {
        log(`\n  标题: ${titles.length} 个`)
        titles.slice(0, 5).forEach((title, i) => {
          log(`    ${i + 1}. ${title.substring(0, 50)}...`)
        })
      }

      // 查找作者
      const authors = html.match(/(?:作者[:：]\s*|class=["'][^"']*author[^"']*["'])[^<\n]*/gi)
      if (authors && authors.length > 0) {
        log(`\n  作者: ${authors.length} 个匹配`)
        authors.slice(0, 5).forEach((author, i) => {
          log(`    ${i + 1}. ${author.substring(0, 30)}...`)
        })
      }

      // 保存 HTML 供手动检查
      log(`\n  HTML 已保存到: test_post_result.html`)
      log('  请用浏览器打开此文件，使用开发者工具（F12）检查实际书籍列表结构')
    }

  } catch (e: any) {
    log(`❌ 请求失败: ${e.message}`)
    log(`   可能原因：1. 网络问题 2. 网站限制 3. 参数错误`)
  }

  log('\n========================================')
  log('测试 2：尝试不同的关键词')
  log('========================================\n')

  const keywords = ['龙', '霸道', '神话']

  for (const keyword of keywords) {
    log(`测试关键词: "${keyword}"`)

    const formData2 = new URLSearchParams()
    formData2.append('tbname', 'bookname')
    formData2.append('show', 'title,writer')
    formData2.append('tempid', '1')
    formData2.append('keyboard', keyword)

    try {
      const response = await httpClient.post(url, formData2.toString(), {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        responseType: 'arraybuffer',
        timeout: 10000
      })

      const buffer = response.data as any
      const decoder = new TextDecoder('utf-8')
      const html = decoder.decode(new Uint8Array(buffer))

      const hasResults = !html.includes('没有搜索到相关的内容')

      log(`  结果: ${hasResults ? '✅ 有' : '⚠️ 无'} (${html.length} 字符)`)
    } catch (e: any) {
      log(`  ❌ 失败: ${e.message}`)
    }

    // 等待一秒，避免请求过快
    await new Promise(resolve => setTimeout(resolve, 500))
  }

  log('\n========================================')
  log('测试总结')
  log('========================================\n')

  log('发现:')
  log('  1. 搜索参数名称是 "keyboard"')
  log('  2. 需要 POST 请求')
  log('  3. 需要额外参数: tbname, show, tempid')
  log('')
  log('下一步操作:')
  log('  1. 在浏览器中打开 test_post_result.html')
  log('  2. 使用开发者工具（F12）检查书籍列表结构')
  log('  3. 确定书籍列表的选择器（如: .book-list li, .result-item）')
  log('  4. 确定标题选择器（如: .title, h3）')
  log('  5. 确定作者选择器（如: .author）')
  log('  6. 确定链接选择器（如: a@href）')
  log('  7. 更新 test_source_fixed.json 中的选择器')

  log('\n========================================')
  log('详细报告已保存到:', OUTPUT_FILE)
  log('========================================\n')
}

testPostSearch().catch(e => {
  console.error('测试失败:', e)
  fs.appendFileSync(OUTPUT_FILE, `\n\n❌ 测试执行失败: ${e.message}\n${e.stack}\n`)
  process.exit(1)
})
