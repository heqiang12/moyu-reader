/**
 * 调试请求和响应
 */

import { httpClient } from './core/http'
import { cssParser } from './core/parser/css'

async function debugRequest() {
  const searchUrl = 'https://www.shenhuazhihou.com/e/search/index.php'
  const keyword = '龙'
  const page = '1'

  // 简单的 GET 请求，带参数
  const url = `${searchUrl}?keyboard=${encodeURIComponent(keyword)}&page=${page}`

  console.log('========================================')
  console.log('调试 HTTP 请求')
  console.log('========================================\n')

  console.log(`请求 URL: ${url}\n`)

  try {
    const response = await httpClient.get(url, { responseType: 'arraybuffer' })
    const decoder = new TextDecoder('utf-8')
    const html = decoder.decode(new Uint8Array(response.data))

    console.log(`✅ 响应成功，HTML 长度: ${html.length}\n`)

    // 保存 HTML 以便分析
    const fs = await import('fs')
    fs.writeFileSync('debug_response.html', html, 'utf-8')
    console.log('✅ HTML 已保存到 debug_response.html\n')

    // 尝试解析
    const listRule = '.book-coverlist'
    const list = cssParser.parseList(html, listRule)

    console.log('========================================')
    console.log('解析结果')
    console.log('========================================\n')

    console.log(`列表规则: ${listRule}`)
    console.log(`找到列表项: ${list.length}\n`)

    if (list.length > 0) {
      const firstItem = list.first()
      console.log('第一个列表项 HTML:')
      console.log(firstItem.html()?.substring(0, 500))
    } else {
      console.log('❌ 没有找到列表项\n')

      // 尝试查找其他可能的规则
      console.log('尝试其他规则...\n')

      const alternativeRules = [
        '.book-list li',
        'li.book-item',
        '.result-item',
        'tr[align="center"]'
      ]

      for (const rule of alternativeRules) {
        const result = cssParser.parseList(html, rule)
        console.log(`规则 "${rule}": ${result.length} 项`)
      }

      // 打印 HTML 片段
      console.log('\nHTML 片段（前2000字符）:')
      console.log(html.substring(0, 2000))
    }

  } catch (e: any) {
    console.error('❌ 请求失败:', e.message)
    console.error(e.stack?.substring(0, 500))
  }
}

debugRequest()
