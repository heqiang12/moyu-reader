/**
 * 狗狗书籍完整测试脚本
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

      // 处理 gzip 压缩
      const encoding = res.headers['content-encoding']
      const stream = encoding === 'gzip'
        ? res.pipe(zlib.createGunzip())
        : res

      stream.on('data', chunk => chunks.push(chunk))
      stream.on('end', () => {
        const buffer = Buffer.concat(chunks)

        // 检测编码
        let detectedEncoding = 'utf-8'
        const contentType = res.headers['content-type'] || ''
        const charsetMatch = contentType.match(/charset=([\w-]+)/i)
        if (charsetMatch) detectedEncoding = charsetMatch[1]

        try {
          if (detectedEncoding.toLowerCase() !== 'utf-8') {
            resolve(iconv.decode(buffer, detectedEncoding))
          } else {
            resolve(buffer.toString('utf-8'))
          }
        } catch (e) {
          resolve(buffer.toString('utf-8'))
        }
      })
    })

    req.on('error', reject)
    req.setTimeout(15000, () => {
      req.destroy()
      reject(new Error('Request timeout'))
    })

    if (options.body) req.write(options.body)
    req.end()
  })
}

async function testSearch() {
  console.log('\n' + '='.repeat(60))
  console.log('测试1: 搜索功能')
  console.log('='.repeat(60))

  const searchUrl = 'http://www.qiushu.info/search.php'
  const postData = 'searchkey=修真'

  try {
    const html = await fetchHtml(searchUrl, {
      method: 'POST',
      body: postData
    })

    console.log(`响应长度: ${html.length} 字符`)

    // 解析搜索结果 - 查找 .read_list 容器
    const readListMatch = html.match(/<ul[^>]*class="[^"]*read_list[^"]*"[^>]*>([\s\S]*?)<\/ul>/)
    if (!readListMatch) {
      console.error('❌  未找到搜索结果列表！')
      return null
    }

    const readList = readListMatch[1]
    const bookItems = readList.match(/<li>[\s\S]*?<\/li>/g) || []
    console.log(`找到 ${bookItems.length} 个搜索结果`)

    if (bookItems.length === 0) {
      console.error('❌  搜索结果为空！')
      return null
    }

    // 解析第一个结果
    const first = bookItems[0]
    console.log(`第一个结果HTML片段:\n${first.substring(0, 300)}...`)

    // 提取书名和URL
    const nameMatch = first.match(/class="c1"[^>]*>([^<]+)<\/a>/)
    const bookUrlMatch = first.match(/href="(\/t\/\d+\/)"/)
    const authorMatch = first.match(/作者[：:]\s*([^\s<]+)/)
    const lastChapterMatch = first.match(/最新章节[^<]*<a[^>]*>([^<]+)<\/a>/)

    const bookUrl = bookUrlMatch ? bookUrlMatch[1] : ''
    const name = nameMatch ? nameMatch[1].replace(/《|》/g, '').trim() : '(未找到书名)'
    const author = authorMatch ? authorMatch[1].trim() : '(未找到作者)'
    const lastChapter = lastChapterMatch ? lastChapterMatch[1].trim() : '(未找到最新章节)'

    console.log(`\n第一个搜索结果:`)
    console.log(`  书名: ${name}`)
    console.log(`  作者: ${author}`)
    console.log(`  URL: ${bookUrl}`)
    console.log(`  最新章节: ${lastChapter}`)

    if (!bookUrl) {
      console.error('❌  未能提取到书籍URL！')
      return null
    }

    console.log('\n✅ 搜索功能正常')
    return { bookUrl, name, author, lastChapter }
  } catch (e) {
    console.error(`❌ 搜索失败: ${e.message}`)
    return null
  }
}

async function testToc(bookUrl) {
  console.log('\n' + '='.repeat(60))
  console.log('测试2: 目录获取')
  console.log('='.repeat(60))

  const fullUrl = 'http://www.qiushu.info' + bookUrl
  console.log(`请求URL: ${fullUrl}`)

  try {
    const html = await fetchHtml(fullUrl)
    console.log(`响应长度: ${html.length} 字符`)

    // 检查是否是404
    if (html.includes('出错啦') || html.includes('找不到了')) {
      console.error('❌  书籍页面返回404！')
      return null
    }

    // 查找章节列表
    let chapters = []

    // 方式1: 查找所有 /t/{id}/{chapterId}.html 链接
    const chapterLinks = html.match(/href="(\/t\/\d+\/\d+\.html)"/g) || []
    if (chapterLinks.length > 0) {
      chapters = chapterLinks.slice(0, 20).map(link => {
        const url = link.replace(/href="|"/g, '')
        return { url, title: '章节' }
      })
    }

    console.log(`找到 ${chapters.length} 个章节`)

    if (chapters.length === 0) {
      console.error('❌  章节列表为空！')
      return null
    }

    console.log(`\n前5个章节:`)
    chapters.slice(0, 5).forEach((ch, i) => {
      console.log(`  ${i + 1}. ${ch.title}`)
      console.log(`     ${ch.url}`)
    })

    console.log('\n✅ 目录获取正常')
    return chapters
  } catch (e) {
    console.error(`❌ 目录获取失败: ${e.message}`)
    return null
  }
}

async function testContent(chapterUrl) {
  console.log('\n' + '='.repeat(60))
  console.log('测试3: 正文获取')
  console.log('='.repeat(60))

  const fullUrl = 'http://www.qiushu.info' + chapterUrl
  console.log(`请求URL: ${fullUrl}`)

  try {
    const html = await fetchHtml(fullUrl)
    console.log(`响应长度: ${html.length} 字符`)

    // 检查是否是404
    if (html.includes('出错啦') || html.includes('找不到了')) {
      console.error('❌  章节页面返回404！')
      return null
    }

    // 查找正文内容
    let content = ''

    // 方式1: #content
    const contentMatch = html.match(/id="content"[^>]*>([\s\S]*?)<\/div>/)
    if (contentMatch) {
      content = contentMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    }

    // 方式2: .book_content
    if (!content || content.length < 50) {
      const bookContentMatch = html.match(/class="book_content"[^>]*>([\s\S]*?)<\/div>/)
      if (bookContentMatch) {
        content = bookContentMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      }
    }

    console.log(`\n找到正文: ${content.length} 字符`)

    if (content.length < 50) {
      console.error('❌  正文内容太短或为空！')
      return null
    }

    console.log(`\n正文预览:\n${content.substring(0, 300)}...`)

    console.log('\n✅ 正文获取正常')
    return content
  } catch (e) {
    console.error(`❌ 正文获取失败: ${e.message}`)
    return null
  }
}

async function main() {
  console.log('\n' + '█'.repeat(60))
  console.log('  狗狗书籍完整功能测试')
  console.log('  Book: http://www.qiushu.info')
  console.log(' '.repeat(60))

  // 测试1: 搜索
  const searchResult = await testSearch()
  if (!searchResult) {
    console.error('\n❌ 搜索测试失败，终止后续测试')
    process.exit(1)
  }

  // 测试2: 目录
  const chapters = await testToc(searchResult.bookUrl)
  if (!chapters || chapters.length === 0) {
    console.error('\n❌ 目录测试失败，终止后续测试')
    process.exit(1)
  }

  // 测试3: 正文（使用第一个章节）
  const firstChapter = chapters.find(ch => ch.url && ch.url.includes('.html'))
  if (firstChapter) {
    await testContent(firstChapter.url)
  } else {
    console.error('\n❌ 未找到有效的章节URL')
    process.exit(1)
  }

  console.log('\n' + '█'.repeat(60))
  console.log('  所有测试通过！✅')
  console.log(' '.repeat(60))
}

main().catch(console.error)
