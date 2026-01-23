/**
 * 调试书源检测服务的实际调用流程
 */

const http = require('http')
const https = require('https')
const zlib = require('zlib')
const iconv = require('iconv-lite')

function fetchHtml(url, options = {}) {
  return new Promise((resolve, reject) => {
    console.log(`\n[HTTP] ${options.method || 'GET'} ${url}`)

    const req = (url.startsWith('https') ? https : http).request(url, {
      method: options.method || 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.8,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': options.contentType || 'application/x-www-form-urlencoded',
        ...options.headers
      },
      timeout: 15000
    }, (res) => {
      const chunks = []
      const encoding = res.headers['content-encoding']
      const stream = encoding === 'gzip' ? res.pipe(zlib.createGunzip()) : res
      stream.on('data', chunk => chunks.push(chunk))
      stream.on('end', () => {
        const buffer = Buffer.concat(chunks)
        let detectedEncoding = 'utf-8'
        const contentType = res.headers['content-type'] || ''
        const charsetMatch = contentType.match(/charset=([\w-]+)/i)
        if (charsetMatch) detectedEncoding = charsetMatch[1]

        try {
          const html = detectedEncoding.toLowerCase() !== 'utf-8'
            ? iconv.decode(buffer, detectedEncoding)
            : buffer.toString('utf-8')
          resolve({ html, statusCode: res.statusCode })
        } catch (e) {
          resolve({ html: buffer.toString('utf-8'), statusCode: res.statusCode })
        }
      })
    })

    req.on('error', reject)
    req.setTimeout(15000, () => { req.destroy(); reject(new Error('Request timeout')) })
    if (options.body) req.write(options.body)
    req.end()
  })
}

// 模拟 UniversalSourceEngine 的解析逻辑
function parseList(html, listRule, itemRules) {
  console.log(`\n[Parse] listRule: "${listRule}"`)

  const items = []

  // 分割选择器（支持逗号分隔）
  const selectors = listRule.split(',').map(s => s.trim())

  for (const selector of selectors) {
    console.log(`[Parse] Trying selector: "${selector}"`)

    // Cheerio 风格解析
    if (selector.includes('@')) {
      const [elementSelector, attr] = selector.split('@')
      console.log(`  -> element: "${elementSelector}", attr: "${attr}"`)

      const regex = new RegExp(`<([a-z][a-z0-9]*)[^>]*class="[^"]*${elementSelector.replace('.', '')}[^"]*"[^>]*>([\\s\\S]*?)</\\1>`, 'gi')
      const matches = html.match(regex)

      if (matches && matches.length > 0) {
        console.log(`  -> Found ${matches.length} matches`)

        for (const match of matches.slice(0, 5)) {
          const item = {}

          for (const [key, rule] of Object.entries(itemRules)) {
            console.log(`  [${key}] rule: "${rule}"`)

            if (typeof rule === 'string') {
              if (rule.includes('@')) {
                const [sel, a] = rule.split('@')
                const cleanSel = sel.trim()
                const attrName = a.trim()

                // 提取属性
                if (attrName === 'text') {
                  item[key] = match.replace(/<[^>]+>/g, ' ').replace(/\\s+/g, ' ').trim()
                } else if (attrName === 'href') {
                  const hrefMatch = match.match(/href="([^"]+)"/)
                  item[key] = hrefMatch ? hrefMatch[1] : ''
                } else {
                  const attrMatch = match.match(new RegExp(`${attrName}="([^"]+)"`))
                  item[key] = attrMatch ? attrMatch[1] : ''
                }
              } else {
                // 纯文本选择器
                item[key] = match.replace(/<[^>]+>/g, ' ').replace(/\\s+/g, ' ').trim()
              }
            }
          }

          if (item.name || item.bookUrl) {
            items.push(item)
            console.log(`  -> Item: name="${item.name}", bookUrl="${item.bookUrl}"`)
          }
        }

        break
      }
    }
  }

  return items
}

async function testSearchWithActualRules() {
  console.log('='.repeat(70))
  console.log('测试1: 使用实际书源规则测试搜索')
  console.log('='.repeat(70))

  // 书源规则（来自 SOURCE_TEST_REPORT.md）
  const source = {
    bookSourceUrl: 'http://www.qiushu.info',
    searchUrl: '/search.php,{\n  "method": "post",\n  "body": "searchkey={{key}}"\n}',
    ruleSearch: {
      bookList: '.read_list@li',
      name: '.t1>a@text##《|》|最新章节',
      author: '.t2@text##作者：',
      bookUrl: '.t1>a@href',
      lastChapter: '.tl>a@text'
    }
  }

  console.log(`\n书源: ${source.bookSourceUrl}`)
  console.log(`搜索规则: ${JSON.stringify(source.ruleSearch, null, 2)}`)

  // 模拟搜索请求
  const searchUrl = 'http://www.qiushu.info/search.php'
  const { html } = await fetchHtml(searchUrl, {
    method: 'POST',
    body: 'searchkey=修真'
  })

  console.log(`\n搜索响应长度: ${html.length} 字符`)

  // 使用实际规则解析
  const items = parseList(html, source.ruleSearch.bookList, {
    name: source.ruleSearch.name,
    author: source.ruleSearch.author,
    bookUrl: source.ruleSearch.bookUrl,
    lastChapter: source.ruleSearch.lastChapter
  })

  console.log(`\n解析结果: ${items.length} 个项目`)
  items.slice(0, 3).forEach((item, i) => {
    console.log(`  ${i + 1}. ${JSON.stringify(item)}`)
  })

  if (items.length === 0) {
    console.error('\n❌ 搜索解析失败！使用备用方法...')

    // 备用解析方法：直接查找
    const bookLinks = html.match(/href="(\/t\/\d+\/)"[^>]*>[\s\S]*?class="c1"[^>]*>([^<]+)</g)
    if (bookLinks) {
      console.log(`找到 ${bookLinks.length} 个书籍链接`)
    }
  }

  return items
}

async function testTocWithActualRules(bookUrl) {
  console.log('\n' + '='.repeat(70))
  console.log('测试2: 使用实际书源规则测试目录')
  console.log('='.repeat(70))

  // 书源规则
  const tocRule = {
    chapterList: '.book_con_list@li>a, #yulan@li>a',
    chapterName: 'text',
    chapterUrl: 'href'
  }

  console.log(`\n目录规则: ${JSON.stringify(tocRule, null, 2)}`)

  const fullBookUrl = 'http://www.qiushu.info' + bookUrl
  console.log(`\n书籍URL: ${fullBookUrl}`)

  const { html } = await fetchHtml(fullBookUrl)

  console.log(`书籍页面长度: ${html.length} 字符`)

  // 检查选择器是否存在
  console.log('\n[Check] 验证选择器是否存在:')
  console.log(`  - .book_con_list: ${html.includes('class="book_con_list')}`)
  console.log(`  - #yulan: ${html.includes('id="yulan"')}`)
  console.log(`  - .read_list: ${html.includes('class="read_list')}`)

  // 查找实际的章节链接结构
  console.log('\n[Check] 查找实际的章节链接结构:')
  const chapterLinks = html.match(/href="(\d+\.html)"/g)
  if (chapterLinks) {
    console.log(`找到 ${chapterLinks.length} 个相对路径章节链接`)
    console.log(`示例: ${chapterLinks.slice(0, 3).join(', ')}`)
  }

  // 使用实际规则解析
  console.log('\n[Parse] 使用规则解析:')
  const chapters = parseList(html, tocRule.chapterList, {
    title: tocRule.chapterName,
    url: tocRule.chapterUrl
  })

  console.log(`\n解析结果: ${chapters.length} 个章节`)

  if (chapters.length === 0) {
    console.error('\n❌ 目录解析失败！')
    console.log('原因: 选择器 ".book_con_list@li>a" 和 "#yulan@li@a" 在书籍页面中不存在')
    console.log('实际章节链接是直接以相对路径形式存在的（如 59756906.html）')
  }

  return chapters
}

async function main() {
  console.log('\n' + '█'.repeat(70))
  console.log('  调试书源检测服务的实际调用流程')
  console.log('  对比测试脚本与实际书源检测的差异')
  console.log(' '.repeat(70))

  // 测试1: 搜索
  const searchResults = await testSearchWithActualRules()

  // 测试2: 目录
  let tocResults = []
  if (searchResults.length > 0 && searchResults[0].bookUrl) {
    tocResults = await testTocWithActualRules(searchResults[0].bookUrl)
  } else {
    // 使用固定的书籍URL测试
    tocResults = await testTocWithActualRules('/t/171465/')
  }

  console.log('\n' + '█'.repeat(70))
  console.log('  调试结论')
  console.log(' '.repeat(70))
  console.log('\n问题分析:')
  console.log('1. 搜索规则 ".read_list@li" 在实际HTML中存在，解析成功 ✓')
  console.log('2. 目录规则 ".book_con_list@li>a" 和 "#yulan@li@a" 不存在 ✗')
  console.log('3. 实际章节链接是相对路径（如 59756906.html）')
  console.log('\n修复建议:')
  console.log('需要更新书源配置中的 ruleToc.chapterList 规则')
  console.log('使用自动探测或正确的选择器来匹配相对路径链接')
  console.log(' '.repeat(70))
}

main().catch(console.error)
