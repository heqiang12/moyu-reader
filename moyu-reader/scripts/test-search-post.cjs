/**
 * 测试狗狗书籍搜索功能 - POST请求
 */

const http = require('http')
const iconv = require('iconv-lite')

function postHtml(url, postData) {
  return new Promise((resolve, reject) => {
    console.log(`POST to: ${url}`)
    console.log(`POST data: ${postData}`)

    const req = http.request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData),
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.8,en;q=0.5'
      },
      timeout: 15000
    }, (res) => {
      const chunks = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => {
        const buffer = Buffer.concat(chunks)

        // 检测编码
        let encoding = 'utf-8'
        const contentType = res.headers['content-type'] || ''
        const charsetMatch = contentType.match(/charset=([\w-]+)/i)
        if (charsetMatch) encoding = charsetMatch[1]

        try {
          const html = encoding.toLowerCase() !== 'utf-8'
            ? iconv.decode(buffer, encoding)
            : buffer.toString('utf-8')

          resolve(html)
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

    req.write(postData)
    req.end()
  })
}

async function main() {
  console.log('========================================')
  console.log('测试狗狗书籍 POST 搜索')
  console.log('========================================')

  // 测试不同的搜索关键词和参数格式
  const tests = [
    { name: '修真 (searchkey)', data: 'searchkey=修真' },
    { name: '雪鹰 (searchkey)', data: 'searchkey=雪鹰' },
    { name: '苟在 (searchkey)', data: 'searchkey=苟在' },
    { name: 'GET with encoded', data: null, url: 'http://www.qiushu.info/search.php?searchkey=%E4%BF%AE%E7%9C%9F' },
  ]

  for (const test of tests) {
    console.log(`\n--- 测试: ${test.name} ---`)

    try {
      let html
      if (test.data) {
        html = await postHtml('http://www.qiushu.info/search.php', test.data)
      } else {
        // GET request
        const response = await new Promise((resolve, reject) => {
          const req = http.get(test.url, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            },
            timeout: 15000
          }, (res) => {
            const chunks = []
            res.on('data', chunk => chunks.push(chunk))
            res.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')))
          })
          req.on('error', reject)
          req.setTimeout(15000, () => {
            req.destroy()
            reject(new Error('timeout'))
          })
        })
        html = response
      }

      console.log(`响应长度: ${html.length} 字符`)

      // 检查标题
      const titleMatch = html.match(/<title>([^<]+)<\/title>/)
      console.log(`页面标题: ${titleMatch ? titleMatch[1] : '未找到'}`)

      // 查找书籍链接
      const bookLinks = html.match(/href="\/t\/\d+\/"/g)
      console.log(`找到 ${bookLinks ? bookLinks.length : 0} 个书籍链接`)

      // 查找搜索结果列表
      const hasReadList = html.includes('class="read_list"') || html.includes('class="search_list"')
      console.log(`是否有结果列表: ${hasReadList}`)

      // 查找书名
      if (bookLinks && bookLinks.length > 0) {
        const firstLink = bookLinks[0]
        const nameMatch = html.match(new RegExp(`href="${firstLink.replace(/"/g, '\\"')}"[^>]*>([^<]+)</a>`))
        if (nameMatch) {
          console.log(`第一个书名: ${nameMatch[1].trim()}`)
        }
      }

      // 只显示前500字符预览
      console.log(`\n响应预览:\n${html.substring(0, 500)}\n...`)
    } catch (e) {
      console.error(`请求失败: ${e.message}`)
    }
  }

  console.log('\n========================================')
  console.log('测试完成')
  console.log('========================================')
}

main().catch(console.error)
