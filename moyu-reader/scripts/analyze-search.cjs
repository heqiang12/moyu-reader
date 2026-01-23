/**
 * 分析搜索结果HTML结构
 */

const http = require('http')
const iconv = require('iconv-lite')

function fetchHtml(url, postData = null) {
  return new Promise((resolve, reject) => {
    console.log(`Fetching: ${url}`)
    console.log(`POST data: ${postData || '(none)'}`)

    const req = http.request(url, {
      method: postData ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': postData ? Buffer.byteLength(postData) : 0,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.8,en;q=0.5',
        'Referer': 'http://www.qiushu.info/'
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

    if (postData) req.write(postData)
    req.end()
  })
}

async function analyzeStructure(html) {
  console.log('\n=== 分析HTML结构 ===')
  console.log(`总长度: ${html.length} 字符`)

  // 查找常见的列表容器
  const containers = [
    { name: 'ul.read_list', regex: /<ul[^>]*class="[^"]*read_list[^"]*"[^>]*>[\s\S]*?<\/ul>/gi },
    { name: 'div.read_list', regex: /<div[^>]*class="[^"]*read_list[^"]*"[^>]*>[\s\S]*?<\/div>/gi },
    { name: 'ul.list', regex: /<ul[^>]*class="[^"]*list[^"]*"[^>]*>[\s\S]*?<\/ul>/gi },
    { name: 'li in body', regex: /<li[^>]*>[\s\S]*?<\/li>/gi },
  ]

  for (const container of containers) {
    const matches = html.match(container.regex)
    if (matches && matches.length > 0) {
      console.log(`\n找到 ${matches.length} 个 ${container.name} 容器`)
      console.log(`第一个容器长度: ${matches[0].length} 字符`)
      console.log(`预览:\n${matches[0].substring(0, 500)}...`)
    }
  }

  // 查找书籍链接
  console.log('\n=== 查找书籍链接模式 ===')
  const bookLinkPatterns = [
    /href="(\/t\/\d+\/)"[^>]*>([^<]+)<\/a>/g,
    /href="(\/t\/\d+\/)"[^>]*>([^<]+)</g,
    /<a[^>]*href="(\/t\/\d+\/)"[^>]*>/g,
  ]

  for (const pattern of bookLinkPatterns) {
    const matches = html.matchAll(pattern)
    const results = Array.from(matches).slice(0, 5)
    if (results.length > 0) {
      console.log(`\n使用模式 ${pattern} 找到 ${results.length} 个结果`)
      results.forEach(m => {
        console.log(`  - URL: ${m[1]}, 名称: ${m[2]?.trim() || '(无)'}`)
      })
      break
    }
  }

  // 查找作者信息
  console.log('\n=== 查找作者信息模式 ===')
  const authorPatterns = [
    /作者[：:]\s*([^<\n]+)/g,
    /class="[^"]*t2[^"]*"[^>]*>([^<]+)</g,
  ]

  for (const pattern of authorPatterns) {
    const matches = html.matchAll(pattern)
    const results = Array.from(matches).slice(0, 5)
    if (results.length > 0) {
      console.log(`使用模式 ${pattern} 找到 ${results.length} 个结果`)
      results.forEach(m => {
        console.log(`  - ${m[1]?.trim()}`)
      })
      break
    }
  }

  // 显示完整HTML的一部分用于手动分析
  console.log('\n=== HTML片段（用于手动分析）===')
  const startMatch = html.indexOf('<body')
  if (startMatch > 0) {
    const bodyContent = html.substring(startMatch, startMatch + 3000)
    console.log(bodyContent)
  }
}

async function main() {
  console.log('========================================')
  console.log('分析搜索结果HTML结构')
  console.log('========================================')

  const html = await fetchHtml('http://www.qiushu.info/search.php', 'searchkey=修真')

  analyzeStructure(html)

  console.log('\n========================================')
  console.log('分析完成')
  console.log('========================================')
}

main().catch(console.error)
