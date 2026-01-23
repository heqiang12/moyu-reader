/**
 * 验证狗狗书籍修复效果
 * 测试搜索、目录、正文功能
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
 * 模拟 resolveUrl 函数（修复版本）
 */
function resolveUrl(url, refererUrl) {
  console.log(`  resolveUrl("${url}", "${refererUrl}")`)

  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url
  }
  if (url.startsWith('//')) {
    return 'https:' + url
  }

  // 如果URL以/开头，直接添加到基础URL
  if (url.startsWith('/')) {
    return 'http://www.qiushu.info' + url
  }

  // 如果有referer URL，尝试从中提取路径
  if (refererUrl) {
    try {
      const referer = new URL(refererUrl)
      // 如果URL不包含协议和主机，从referer路径解析
      if (!url.startsWith('http')) {
        const refererPath = referer.pathname.replace(/\/[^\/]*$/, '/')
        const result = referer.origin + refererPath + url
        console.log(`    -> ${result}`)
        return result
      }
    } catch (e) {
      console.log(`    -> referer URL解析失败: ${e.message}`)
    }
  }

  // 默认添加到基础URL
  const result = 'http://www.qiushu.info/' + url
  console.log(`    -> ${result}`)
  return result
}

async function testSearch() {
  console.log('\n' + '='.repeat(60))
  console.log('测试1: 搜索功能')
  console.log('='.repeat(60))

  const html = await fetchHtml('http://www.qiushu.info/search.php', {
    method: 'POST',
    body: 'searchkey=修真'
  })

  console.log(`响应长度: ${html.length} 字符`)

  // 解析搜索结果
  const readListMatch = html.match(/<ul[^>]*class="[^"]*read_list[^"]*"[^>]*>([\s\S]*?)<\/ul>/)
  if (!readListMatch) {
    console.error('❌ 未找到搜索结果列表')
    return null
  }

  const bookItems = readListMatch[1].match(/<li>[\s\S]*?<\/li>/g) || []
  console.log(`找到 ${bookItems.length} 个搜索结果`)

  if (bookItems.length === 0) return null

  // 解析第一个结果
  const first = bookItems[0]
  const bookUrlMatch = first.match(/href="(\/t\/\d+\/)"/)
  const nameMatch = first.match(/class="c1"[^>]*>([^<]+)<\/a>/)

  if (!bookUrlMatch) {
    console.error('❌ 未能提取书籍URL')
    return null
  }

  console.log(`✅ 搜索成功: ${nameMatch ? nameMatch[1] : '未知书名'}`)
  return { bookUrl: bookUrlMatch[1] }
}

async function testToc(bookUrl) {
  console.log('\n' + '='.repeat(60))
  console.log('测试2: 目录获取')
  console.log('='.repeat(60))

  const fullBookUrl = 'http://www.qiushu.info' + bookUrl
  console.log(`书籍URL: ${fullBookUrl}`)

  const html = await fetchHtml(fullBookUrl)
  console.log(`响应长度: ${html.length} 字符`)

  if (html.includes('出错啦')) {
    console.error('❌ 书籍页面返回404')
    return null
  }

  // 查找章节链接 - 相对路径格式
  const chapterLinks = html.match(/href="(\d+\.html)"/g) || []
  console.log(`找到 ${chapterLinks.length} 个相对路径章节链接`)

  if (chapterLinks.length === 0) {
    console.error('❌ 未找到章节链接')
    return null
  }

  // 解析第一个章节
  const firstLink = chapterLinks[0].replace(/href="|"$/g, '')
  const firstChapterUrl = resolveUrl(firstLink, fullBookUrl)

  console.log(`\n第一个章节: ${firstChapterUrl}`)

  // 获取更多章节链接
  const chapters = chapterLinks.slice(0, 10).map((link, i) => {
    const url = link.replace(/href="|"$/g, '')
    const fullUrl = resolveUrl(url, fullBookUrl)
    return { index: i + 1, url: fullUrl }
  })

  console.log(`\n前5个章节:`)
  chapters.slice(0, 5).forEach(ch => {
    console.log(`  ${ch.index}. ${ch.url}`)
  })

  console.log('\n✅ 目录获取成功')
  return chapters
}

async function testContent(chapterUrl) {
  console.log('\n' + '='.repeat(60))
  console.log('测试3: 正文获取')
  console.log('='.repeat(60))

  console.log(`章节URL: ${chapterUrl}`)

  const html = await fetchHtml(chapterUrl)
  console.log(`响应长度: ${html.length} 字符`)

  if (html.includes('出错啦')) {
    console.error('❌ 章节页面返回404')
    return null
  }

  // 查找正文
  const contentMatch = html.match(/id="content"[^>]*>([\s\S]*?)<\/div>/)
  if (!contentMatch) {
    console.error('❌ 未找到正文内容')
    return null
  }

  const content = contentMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  console.log(`\n找到正文: ${content.length} 字符`)

  if (content.length < 50) {
    console.error('❌ 正文内容太短')
    return null
  }

  console.log(`\n正文预览:\n${content.substring(0, 300)}...`)
  console.log('\n✅ 正文获取成功')
  return content
}

async function main() {
  console.log('\n' + '█'.repeat(60))
  console.log('  狗狗书籍修复验证测试')
  console.log('  验证 resolveUrl 修复效果')
  console.log(' '.repeat(60))

  // 测试1: 搜索
  const searchResult = await testSearch()
  if (!searchResult) {
    console.error('\n❌ 搜索失败，终止测试')
    process.exit(1)
  }

  // 测试2: 目录
  const chapters = await testToc(searchResult.bookUrl)
  if (!chapters || chapters.length === 0) {
    console.error('\n❌ 目录获取失败，终止测试')
    process.exit(1)
  }

  // 测试3: 正文
  const content = await testContent(chapters[0].url)
  if (!content) {
    console.error('\n❌ 正文获取失败')
    process.exit(1)
  }

  console.log('\n' + '█'.repeat(60))
  console.log('  所有测试通过！✅')
  console.log('  修复验证成功！')
  console.log(' '.repeat(60))
}

main().catch(console.error)
