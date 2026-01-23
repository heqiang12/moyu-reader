/**
 * 详细分析书籍页面结构
 */

const http = require('http')
const https = require('https')
const zlib = require('zlib')
const iconv = require('iconv-lite')

function fetchHtml(url) {
  return new Promise((resolve, reject) => {
    console.log(`Fetching: ${url}`)

    const req = (url.startsWith('https') ? https : http).request(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.8,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate',
        'Referer': 'http://www.qiushu.info/'
      },
      timeout: 15000
    }, (res) => {
      const chunks = []

      const encoding = res.headers['content-encoding']
      const stream = encoding === 'gzip'
        ? res.pipe(zlib.createGunzip())
        : res

      stream.on('data', chunk => chunks.push(chunk))
      stream.on('end', () => {
        const buffer = Buffer.concat(chunks)
        resolve(buffer.toString('utf-8'))
      })
    })

    req.on('error', reject)
    req.setTimeout(15000, () => {
      req.destroy()
      reject(new Error('Request timeout'))
    })

    req.end()
  })
}

async function main() {
  console.log('========================================')
  console.log('详细分析书籍页面结构')
  console.log('========================================')

  const bookUrl = 'http://www.qiushu.info/t/171465/'
  const html = await fetchHtml(bookUrl)

  console.log(`响应长度: ${html.length} 字符`)

  // 1. 检查 Open Graph meta 标签中的章节URL
  console.log('\n=== Open Graph Meta 标签 ===')
  const latestChapterUrl = html.match(/property="og:novel:latest_chapter_url"[^>]*content="([^"]+)"/)
  const readUrl = html.match(/property="og:novel:read_url"[^>]*content="([^"]+)"/)

  console.log(`最新章节URL: ${latestChapterUrl ? latestChapterUrl[1] : '未找到'}`)
  console.log(`阅读URL: ${readUrl ? readUrl[1] : '未找到'}`)

  // 2. 查找所有链接
  console.log('\n=== 查找所有链接 ===')
  const allLinks = html.match(/href="([^"]+)"/g) || []
  console.log(`总共找到 ${allLinks.length} 个链接`)

  // 3. 查找可能的章节列表链接
  console.log('\n=== 查找章节相关链接 ===')
  const chapterPatterns = [
    { name: '章节目录', pattern: /章节目录/ },
    { name: '阅读', pattern: /阅读/ },
    { name: '在线阅读', pattern: /在线阅读/ },
    { name: '目录', pattern: />目录</ },
    { name: '最新章节', pattern: /最新章节/ },
    { name: '全部章节', pattern: /全部章节/ },
  ]

  for (const { name, pattern } of chapterPatterns) {
    if (pattern.test(html)) {
      console.log(`✓ 找到 "${name}"`)

      // 查找包含该文本的链接
      const linkMatch = html.match(new RegExp(`<a[^>]*>.*${pattern.source}.*</a>`, 'i'))
      if (linkMatch) {
        const hrefMatch = linkMatch[0].match(/href="([^"]+)"/)
        console.log(`  链接: ${hrefMatch ? hrefMatch[1] : '未找到href'}`)
      }
    }
  }

  // 4. 查找章节URL格式
  console.log('\n=== 查找章节URL格式 ===')
  const chapterUrlPattern = /href="(\/t\/\d+\/\d+\.html)"/g
  const chapterUrls = html.match(chapterUrlPattern)
  if (chapterUrls) {
    console.log(`找到 ${chapterUrls.length} 个章节URL`)
    console.log(`示例: ${chapterUrls.slice(0, 5).join(', ')}`)
  } else {
    console.log('未找到 /t/{id}/{chapterId}.html 格式的链接')

    // 查找其他可能的章节URL格式
    const otherFormats = [
      { name: '/txtml_', pattern: /href="(\/txtml_\d+\.html)"/ },
      { name: '/read/', pattern: /href="(\/read\/\d+\/\d+\.html)"/ },
      { name: '/book/', pattern: /href="(\/book\/\d+\/\d+\.html)"/ },
    ]

    for (const { name, pattern } of otherFormats) {
      const match = html.match(pattern)
      if (match) {
        console.log(`找到 ${name} 格式: ${match[1]}`)
      }
    }
  }

  // 5. 查找 #read_book 或类似链接
  console.log('\n=== 查找阅读链接 ===')
  const readLinkPattern = /id="read_book"[^>]*href="([^"]+)"|href="([^"]*read[^"]*)"/
  const readLinkMatch = html.match(readLinkPattern)
  if (readLinkMatch) {
    console.log(`找到阅读链接: ${readLinkMatch[1] || readLinkMatch[2]}`)
  } else {
    console.log('未找到 id="read_book" 链接')
  }

  // 6. 显示页面结构
  console.log('\n=== 页面结构预览 ===')
  // 查找主要容器
  const mainContent = html.match(/<div[^>]*id="main"[^>]*>([\s\S]*?)<\/div>/)
  if (mainContent) {
    console.log(`找到 main 内容，长度: ${mainContent[1].length} 字符`)
    console.log(`预览:\n${mainContent[1].substring(0, 1000)}...`)
  } else {
    console.log('未找到 id="main" 容器')
  }

  // 7. 如果有最新章节URL，直接测试
  if (latestChapterUrl) {
    console.log(`\n=== 测试最新章节URL ===`)
    const chapterHtml = await fetchHtml(latestChapterUrl[1])
    console.log(`章节页面长度: ${chapterHtml.length} 字符`)

    // 查找正文
    const contentMatch = chapterHtml.match(/id="content"[^>]*>([\s\S]*?)<\/div>/)
    if (contentMatch) {
      const text = contentMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      console.log(`正文长度: ${text.length} 字符`)
      console.log(`预览: ${text.substring(0, 200)}...`)
    } else {
      console.log('未找到 id="content"')
    }
  }

  console.log('\n========================================')
}

main().catch(console.error)
