/**
 * 验证修复后的书源规则
 */

const http = require('http')
const https = require('https')
const zlib = require('zlib')
const iconv = require('iconv-lite')

function fetchHtml(url, options = {}) {
  return new Promise((resolve, reject) => {
    console.log(`[HTTP] ${options.method || 'GET'} ${url}`)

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
          resolve(html)
        } catch (e) {
          resolve(buffer.toString('utf-8'))
        }
      })
    })

    req.on('error', reject)
    req.setTimeout(15000, () => { req.destroy(); reject(new Error('Request timeout')) })
    if (options.body) req.write(options.body)
    req.end()
  })
}

/**
 * 解析选择器（简化版）
 */
function parseList(html, selector) {
  console.log(`\n[Parse] selector: "${selector}"`)

  const items = []

  if (selector.includes('@')) {
    const [elementSelector, attr] = selector.split('@')
    const cleanSelector = elementSelector.trim()

    console.log(`  -> element: "${cleanSelector}", attr: "${attr}"`)

    // 构建正则表达式
    let regexStr
    if (cleanSelector.startsWith('.')) {
      const className = cleanSelector.slice(1)
      regexStr = `<([a-z][a-z0-9]*)[^>]*class="[^"]*${className}[^"]*"[^>]*>([\\s\\S]*?)</\\1>`
    } else if (cleanSelector.startsWith('#')) {
      const id = cleanSelector.slice(1)
      regexStr = `<([a-z][a-z0-9]*)[^>]*id="${id}"[^>]*>([\\s\\S]*?)</\\1>`
    } else if (cleanSelector.includes('[')) {
      // 属性选择器，如 a[href$='.html']
      const match = cleanSelector.match(/^([a-z]+)\[([^=]+)='([^']+)'\]$/)
      if (match) {
        const [, tag, attrName, attrValue] = match
        console.log(`  -> tag: "${tag}", attr: "${attrName}", value ends with: "${attrValue}"`)
        regexStr = `<${tag}[^>]*${attrName}="[^"]*${attrValue}"[^>]*>([\\s\\S]*?)</${tag}>`
      }
    }

    if (regexStr) {
      const regex = new RegExp(regexStr, 'gi')
      const matches = html.match(regex)

      if (matches) {
        console.log(`  -> Found ${matches.length} matches`)

        for (const match of matches.slice(0, 10)) {
          let value = ''

          if (attr === 'text') {
            value = match.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
          } else if (attr === 'href') {
            const hrefMatch = match.match(/href="([^"]+)"/)
            value = hrefMatch ? hrefMatch[1] : ''
          } else {
            const attrMatch = match.match(new RegExp(`${attr}="([^"]+)"`, 'i'))
            value = attrMatch ? attrMatch[1] : ''
          }

          if (value) {
            items.push(value)
            console.log(`  -> Item: "${value.substring(0, 50)}..."`)
          }
        }
      } else {
        console.log(`  -> No matches found`)
      }
    }
  }

  return items
}

async function testSearch() {
  console.log('\n' + '='.repeat(70))
  console.log('测试1: 搜索功能（使用修复后的规则）')
  console.log('='.repeat(70))

  const searchUrl = 'http://www.qiushu.info/search.php'
  const html = await fetchHtml(searchUrl, {
    method: 'POST',
    body: 'searchkey=修真'
  })

  console.log(`\n响应长度: ${html.length} 字符`)

  // 使用修复后的规则
  const bookList = parseList(html, '.read_list@li')

  if (bookList.length > 0) {
    console.log(`\n✅ 搜索解析成功: ${bookList.length} 个结果`)
    return true
  } else {
    console.error('\n❌ 搜索解析失败')
    return false
  }
}

async function testToc() {
  console.log('\n' + '='.repeat(70))
  console.log('测试2: 目录获取（使用修复后的规则）')
  console.log('='.repeat(70))

  const bookUrl = 'http://www.qiushu.info/t/171465/'
  const html = await fetchHtml(bookUrl)

  console.log(`\n响应长度: ${html.length} 字符`)

  // 使用修复后的规则
  const chapters = parseList(html, "a[href$='.html']")

  if (chapters.length > 0) {
    console.log(`\n✅ 目录解析成功: ${chapters.length} 个章节`)
    console.log(`示例章节:`)
    chapters.slice(0, 5).forEach((url, i) => {
      console.log(`  ${i + 1}. ${url}`)
    })

    // 验证URL解析
    if (chapters[0].match(/^\d+\.html$/)) {
      console.log(`\n✅ 章节URL是相对路径（如预期）`)
      console.log(`   需要与书籍URL拼接: ${bookUrl} + ${chapters[0]}`)
      console.log(`   结果: ${bookUrl}${chapters[0]}`)
    }

    return true
  } else {
    console.error('\n❌ 目录解析失败')
    return false
  }
}

async function testContent() {
  console.log('\n' + '='.repeat(70))
  console.log('测试3: 正文获取')
  console.log('='.repeat(70))

  const chapterUrl = 'http://www.qiushu.info/t/171465/59756906.html'
  const html = await fetchHtml(chapterUrl)

  console.log(`\n响应长度: ${html.length} 字符`)

  // 查找正文
  const contentMatch = html.match(/id="content"[^>]*>([\s\S]*?)<\/div>/)
  if (contentMatch) {
    const content = contentMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    console.log(`\n✅ 正文解析成功: ${content.length} 字符`)
    console.log(`预览: ${content.substring(0, 200)}...`)
    return true
  } else {
    console.error('\n❌ 正文解析失败')
    return false
  }
}

async function main() {
  console.log('\n' + '█'.repeat(70))
  console.log('  验证修复后的狗狗书籍书源规则')
  console.log(' ')
  console.log('  修复前 ruleToc.chapterList: ".book_con_list@li>a, #yulan@li@a"')
  console.log('  修复后 ruleToc.chapterList: "a[href$=\'.html\']"')
  console.log(' '.repeat(70))

  const searchOk = await testSearch()
  const tocOk = await testToc()
  const contentOk = await testContent()

  console.log('\n' + '█'.repeat(70))
  console.log('  测试结果汇总')
  console.log(' '.repeat(70))
  console.log(`  搜索功能: ${searchOk ? '✅ 通过' : '❌ 失败'}`)
  console.log(`  目录获取: ${tocOk ? '✅ 通过' : '❌ 失败'}`)
  console.log(`  正文获取: ${contentOk ? '✅ 通过' : '❌ 失败'}`)
  console.log(' '.repeat(70))

  if (searchOk && tocOk && contentOk) {
    console.log('\n✅ 所有测试通过！')
    console.log('\n修复方案:')
    console.log('1. 更新书源配置中的 ruleToc.chapterList 为 "a[href$=\'.html\']"')
    console.log('2. 修复 universalSourceEngine.ts 的 resolveUrl 方法（已修复）')
    console.log('3. 确保 getChapters 传入书籍URL作为referer（已修复）')
  } else {
    console.log('\n❌ 部分测试失败，需要进一步调查')
  }
}

main().catch(console.error)
