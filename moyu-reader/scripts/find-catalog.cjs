/**
 * 查找章节目录链接
 */

const http = require('http')
const https = require('https')
const zlib = require('zlib')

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
      const stream = encoding === 'gzip' ? res.pipe(zlib.createGunzip()) : res
      stream.on('data', chunk => chunks.push(chunk))
      stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')))
    })

    req.on('error', reject)
    req.setTimeout(15000, () => { req.destroy(); reject(new Error('timeout')) })
    req.end()
  })
}

async function main() {
  console.log('========================================')
  console.log('查找章节目录链接')
  console.log('========================================')

  const bookUrl = 'http://www.qiushu.info/t/171465/'
  const html = await fetchHtml(bookUrl)

  console.log(`\n书籍页面长度: ${html.length} 字符`)

  // 1. 查找"章节目录"链接
  console.log('\n=== 查找"章节目录"相关链接 ===')
  const catalogLinkMatch = html.match(/章节目录[^<]*<a[^>]*href="([^"]+)"[^>]*>/)
  if (catalogLinkMatch) {
    console.log(`找到章节目录链接: ${catalogLinkMatch[1]}`)
    // 测试章节目录页面
    const catalogUrl = 'http://www.qiushu.info' + catalogLinkMatch[1]
    const catalogHtml = await fetchHtml(catalogUrl)
    console.log(`章节目录页面长度: ${catalogHtml.length} 字符`)

    // 查找章节列表
    const chapterLinks = catalogHtml.match(/href="(\/t\/\d+\/\d+\.html)"/g)
    if (chapterLinks) {
      console.log(`找到 ${chapterLinks.length} 个章节链接`)
    }
  } else {
    console.log('未找到"章节目录"链接')

    // 2. 查找所有 <a> 标签中包含"目录"或"阅读"的
    console.log('\n=== 查找所有相关链接 ===')
    const allATags = html.match(/<a[^>]*>[\s\S]*?<\/a>/g) || []

    const relevantLinks = allATags.filter(a =>
      a.includes('目录') ||
      a.includes('阅读') ||
      a.includes('章') ||
      a.includes('列表')
    )

    console.log(`找到 ${relevantLinks.length} 个相关链接`)
    relevantLinks.slice(0, 10).forEach((link, i) => {
      const hrefMatch = link.match(/href="([^"]+)"/)
      const textMatch = link.match(/>([^<]+)</)
      console.log(`  ${i + 1}. ${textMatch ? textMatch[1].trim() : '(无文本)'} -> ${hrefMatch ? hrefMatch[1] : '(无链接)'}`)
    })
  }

  // 3. 尝试查找可能的章节列表URL
  console.log('\n=== 尝试可能的章节列表URL ===')
  const possibleUrls = [
    `/txtml_${bookUrl.match(/\/t\/(\d+)\//)[1]}.html`,
    `/modules/article/reader.php?aid=${bookUrl.match(/\/t\/(\d+)\//)[1]}`,
    `/book/${bookUrl.match(/\/t\/(\d+)\//)[1]}/`,
    `/read/${bookUrl.match(/\/t\/(\d+)\//)[1]}/`,
  ]

  for (const url of possibleUrls) {
    const fullUrl = 'http://www.qiushu.info' + url
    try {
      const testHtml = await fetchHtml(fullUrl)
      console.log(`\n测试: ${url}`)
      console.log(`  长度: ${testHtml.length} 字符`)

      if (testHtml.length > 10000) {
        const chapterLinks = testHtml.match(/href="(\/t\/\d+\/\d+\.html)"/g)
        if (chapterLinks && chapterLinks.length > 10) {
          console.log(`  ✓ 找到 ${chapterLinks.length} 个章节链接！`)
          console.log(`  示例: ${chapterLinks.slice(0, 3).join(', ')}`)
          break
        }
      }
    } catch (e) {
      console.log(`  ✗ 请求失败`)
    }
  }

  console.log('\n========================================')
}

main().catch(console.error)
