import { httpClient } from './core/http'
import * as fs from 'fs'

const OUTPUT_FILE = 'test_source_discovery.txt'

function log(msg: string) {
  console.log(msg)
  fs.appendFileSync(OUTPUT_FILE, `[${new Date().toISOString()}] ${msg}\n`)
}

async function discoverTestSource() {
  fs.writeFileSync(OUTPUT_FILE, `=== 测试书源网站发现 ===\n开始时间: ${new Date().toISOString()}\n\n`)

  const baseUrl = 'https://www.shenhuazhihou.com'

  log('========================================')
  log('测试 1：检查网站主页')
  log('========================================\n')

  try {
    const homeResponse = await httpClient.get(baseUrl, {
      responseType: 'arraybuffer',
      timeout: 10000
    })

    const homeBuffer = homeResponse.data as any
    const homeDecoder = new TextDecoder('utf-8')
    const homeHtml = homeDecoder.decode(new Uint8Array(homeBuffer))

    log(`✅ 成功获取主页，长度: ${homeHtml.length}`)
    fs.writeFileSync('test_source_home.html', homeHtml)

    // 查找搜索表单
    const searchForm = homeHtml.match(/<form[^>]*action=["']?([^"']*)["']?[^>]*>/gi)
    if (searchForm && searchForm.length > 0) {
      log(`找到 ${searchForm.length} 个表单`)
      searchForm.slice(0, 3).forEach((form, i) => {
        log(`  ${i + 1}. ${form.substring(0, 100)}...`)
      })
    }

    // 查找搜索输入框
    const searchInput = homeHtml.match(/<input[^>]*type=["']?text["']?[^>]*name=["']?([^"']*)["']?[^>]*>/gi)
    if (searchInput && searchInput.length > 0) {
      log(`找到 ${searchInput.length} 个输入框`)
      searchInput.slice(0, 3).forEach((input, i) => {
        log(`  ${i + 1}. ${input.substring(0, 100)}...`)
      })
    }

    // 查找搜索链接
    const searchLinks = homeHtml.match(/<a[^>]*href=["']?([^"']*search[^"']*)["']?[^>]*>/gi)
    if (searchLinks && searchLinks.length > 0) {
      log(`找到 ${searchLinks.length} 个搜索链接`)
      searchLinks.slice(0, 5).forEach((link, i) => {
        const url = link.match(/href=["']?([^"']*)["']?/)?.[1]
        if (url) {
          log(`  ${i + 1}. ${url}`)
        }
      })
    }

  } catch (e: any) {
    log(`❌ 主页请求失败: ${e.message}`)
  }

  log('\n========================================')
  log('测试 2：尝试不同的搜索关键词')
  log('========================================\n')

  const keywords = ['龙', '霸道', '神', '玄幻']
  const searchPath = '/e/search/index.php'

  for (const keyword of keywords) {
    const searchUrl = `${baseUrl}${searchPath}?key=${encodeURIComponent(keyword)}`
    log(`搜索: "${keyword}" -> ${searchUrl}`)

    try {
      const response = await httpClient.get(searchUrl, {
        responseType: 'arraybuffer',
        timeout: 10000
      })

      const buffer = response.data as any
      const decoder = new TextDecoder('utf-8')
      const html = decoder.decode(new Uint8Array(buffer))

      const hasResults = !html.includes('没有搜索到相关的内容')

      if (hasResults) {
        log(`  ✅ 有结果，HTML 长度: ${html.length}`)

        // 查找可能的书籍列表
        const bookItems = html.match(/<a[^>]*href=["']?([^"']*\.html)["']?[^>]*>/gi)
        if (bookItems && bookItems.length > 0) {
          log(`     找到 ${bookItems.length} 个链接`)
          bookItems.slice(0, 3).forEach((item, i) => {
            const url = item.match(/href=["']?([^"']*)["']?/)?.[1]
            if (url) {
              log(`       ${i + 1}. ${url}`)
            }
          })
        }
      } else {
        log(`  ⚠️  无结果，HTML 长度: ${html.length}`)
      }

    } catch (e: any) {
      log(`  ❌ 失败: ${e.message}`)
    }

    // 等待一小段时间，避免被封
    await new Promise(resolve => setTimeout(resolve, 500))
  }

  log('\n========================================')
  log('测试 3：检查其他可能的搜索 URL 格式')
  log('========================================\n')

  const possibleUrls = [
    '/e/search/index.php?key=',
    '/search.php?key=',
    '/e/search/?keyword=',
    '/search/index.php?keyword='
  ]

  for (const path of possibleUrls) {
    const url = `${baseUrl}${path}龙`
    log(`尝试: ${url}`)

    try {
      const response = await httpClient.get(url, {
        responseType: 'arraybuffer',
        timeout: 10000
      })

      const buffer = response.data as any
      const decoder = new TextDecoder('utf-8')
      const html = decoder.decode(new Uint8Array(buffer))

      const hasResults = !html.includes('没有搜索到相关的内容')

      if (hasResults) {
        log(`  ✅ 有效，HTML 长度: ${html.length}`)
      } else {
        log(`  ⚠️  无结果`)
      }

    } catch (e: any) {
      log(`  ❌ 失败: ${e.message}`)
    }
  }

  log('\n========================================')
  log('发现总结')
  log('========================================\n')

  log('建议的下一步操作:')
  log('  1. 在浏览器中访问网站主页，检查搜索功能')
  log('  2. 使用开发者工具（F12）检查搜索请求')
  log('  3. 确认正确的搜索 URL 和参数格式')
  log('  4. 查看实际有结果时的 HTML 结构')
  log('  5. 根据实际结构更新选择器')

  log('\n========================================')
  log('详细报告已保存到:', OUTPUT_FILE)
  log('========================================\n')
}

discoverTestSource().catch(e => {
  console.error('发现失败:', e)
  fs.appendFileSync(OUTPUT_FILE, `\n\n❌ 发现执行失败: ${e.message}\n${e.stack}\n`)
  process.exit(1)
})
