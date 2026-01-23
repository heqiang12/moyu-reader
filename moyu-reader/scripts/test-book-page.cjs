/**
 * 测试书籍页面结构
 */

const http = require('http')
const https = require('https')
const zlib = require('zlib')
const iconv = require('iconv-lite')

function fetchHtml(url, options = {}) {
  return new Promise((resolve, reject) => {
    console.log(`Fetching: ${url}`)

    const req = (url.startsWith('https') ? https : http).request(url, {
      method: options.method || 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.8,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate',
        'Referer': 'http://www.qiushu.info/'
      },
      timeout: 15000,
      followAllRedirects: true
    }, (res) => {
      console.log(`Status: ${res.statusCode}`)
      console.log(`Headers: ${JSON.stringify(res.headers, null, 2)}`)

      const chunks = []

      // 处理 gzip 压缩
      const encoding = res.headers['content-encoding']
      const stream = encoding === 'gzip'
        ? res.pipe(zlib.createGunzip())
        : res

      stream.on('data', chunk => chunks.push(chunk))
      stream.on('end', () => {
        const buffer = Buffer.concat(chunks)
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          html: buffer.toString('utf-8')
        })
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
  console.log('测试书籍页面')
  console.log('========================================')

  const bookUrl = 'http://www.qiushu.info/t/171465/'
  console.log(`\n测试URL: ${bookUrl}`)

  try {
    const response = await fetchHtml(bookUrl)

    console.log(`\n响应长度: ${response.html.length} 字符`)

    // 检查是否是404
    if (response.html.includes('出错啦') || response.html.includes('找不到了')) {
      console.error('⚠️  返回404错误页面')
    }

    // 查找章节链接
    const chapterLinks = response.html.match(/href="(\/t\/\d+\/\d+\.html)"/g)
    if (chapterLinks) {
      console.log(`\n找到 ${chapterLinks.length} 个章节链接`)
      console.log(`示例: ${chapterLinks.slice(0, 5).join('\n')}`)
    } else {
      console.log('\n未找到章节链接')

      // 查找其他链接
      const allLinks = response.html.match(/href="\/t\/\d+\/"/g)
      if (allLinks) {
        console.log(`找到 ${allLinks.length} 个 /t/ 链接`)
        console.log(`示例: ${allLinks.slice(0, 5).join('\n')}`)
      }

      // 查找 meta refresh 或 JavaScript 重定向
      const metaRefresh = response.html.match(/<meta[^>]*http-equiv="refresh"[^>]*content="[^"]*url=([^"]+)"/i)
      if (metaRefresh) {
        console.log(`\n找到 meta refresh 重定向: ${metaRefresh[1]}`)
      }

      const jsRedirect = response.html.match(/window\.location\.href\s*=\s*["']([^"']+)["']/)
      if (jsRedirect) {
        console.log(`\n找到 JavaScript 重定向: ${jsRedirect[1]}`)
      }
    }

    // 显示页面标题
    const titleMatch = response.html.match(/<title>([^<]+)<\/title>/)
    console.log(`\n页面标题: ${titleMatch ? titleMatch[1] : '未找到'}`)

    // 显示页面片段
    console.log(`\n页面HTML片段:\n${response.html.substring(0, 1500)}...`)

  } catch (e) {
    console.error(`请求失败: ${e.message}`)
  }

  console.log('\n========================================')
}

main().catch(console.error)
