const http = require('http')
const https = require('https')
const zlib = require('zlib')
const iconv = require('iconv-lite')

function fetchHtml(url) {
  return new Promise((resolve, reject) => {
    const req = (url.startsWith('https') ? https : http).request(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.8,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate'
      },
      timeout: 15000
    }, (res) => {
      const chunks = []
      const stream = res.headers['content-encoding'] === 'gzip' ? res.pipe(zlib.createGunzip()) : res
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
    req.end()
  })
}

async function main() {
  const chapterUrl = 'http://www.qiushu.info/t/171465/59756906.html'
  const { html } = await fetchHtml(chapterUrl)

  // 提取 #content 的完整 HTML
  const contentMatch = html.match(/<div[^>]*id="content"[^>]*>([\s\S]*?)<\/div>/)
  if (contentMatch) {
    console.log('=== #content 完整 HTML ===')
    console.log(contentMatch[0].substring(0, 1000))
    console.log('\n... (截断)\n')

    // 使用 cheerio 解析
    const cheerio = require('cheerio')
    const $ = cheerio.load(contentMatch[0])

    console.log('=== 子元素类型 ===')
    const $content = $('#content')
    $content.contents().each(function() {
      if (this.type === 'text') {
        console.log(`[text] "${$(this).text().substring(0, 50)}"`)
      } else if (this.type === 'tag') {
        console.log(`[tag] <${this.name}>`)
      }
    })

    console.log('\n=== text() 方法 ===')
    console.log($content.text().substring(0, 200))

    console.log('\n=== textNodes (当前实现) ===')
    console.log($content.contents().filter(function() {
      return this.type === 'text'
    }).text().trim().substring(0, 200))

    console.log('\n=== 直接 text() 清理后 ===')
    let text = $content.text()
    text = text.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
    console.log(text.substring(0, 200))
  }
}

main().catch(console.error)
