/**
 * 狗狗书籍调试脚本 v2
 * 测试网站实际结构，查找正确的URL格式
 */

const https = require('https')
const http = require('http')
const zlib = require('zlib')
const iconv = require('iconv-lite')

function fetchHtml(url, encoding = 'utf-8') {
  return new Promise((resolve, reject) => {
    console.log(`Fetching: ${url}`)
    const req = (url.startsWith('https') ? https : http).get(url, {
      timeout: 15000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept-Encoding': 'gzip, deflate'
      }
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
        if (charsetMatch) {
          detectedEncoding = charsetMatch[1]
        }

        try {
          if (detectedEncoding.toLowerCase() !== 'utf-8') {
            const decoded = iconv.decode(buffer, detectedEncoding)
            resolve(decoded)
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
  })
}

async function testHomepage() {
  console.log('\n=== 测试首页 ===')

  const url = 'http://www.qiushu.info/'
  console.log(`测试URL: ${url}`)

  try {
    const html = await fetchHtml(url)
    console.log(`响应长度: ${html.length} 字符`)

    // 查找书籍链接
    const bookLinks = html.match(/href="\/t\/[^"]+"/g)
    if (bookLinks) {
      console.log(`找到 ${bookLinks.length} 个 /t/ 链接`)
      console.log(`示例: ${bookLinks.slice(0, 5).join('\n')}`)
    }

    // 查找分类链接
    const categoryLinks = html.match(/href="\/ls\/[^"]+"/g)
    if (categoryLinks) {
      console.log(`\n找到 ${categoryLinks.length} 个 /ls/ 链接`)
      console.log(`示例: ${categoryLinks.slice(0, 5).join('\n')}`)
    }

    console.log(`\n响应预览:\n${html.substring(0, 2000)}\n...`)
  } catch (e) {
    console.error(`请求失败: ${e.message}`)
  }
}

async function testCategoryPage() {
  console.log('\n=== 测试分类页面 ===')

  const categoryUrl = 'http://www.qiushu.info/ls/3-1.html'
  console.log(`测试URL: ${categoryUrl}`)

  try {
    const html = await fetchHtml(categoryUrl)
    console.log(`响应长度: ${html.length} 字符`)

    // 查找书籍链接
    const bookLinks = html.match(/href="\/t\/[^"]+"/g)
    if (bookLinks) {
      console.log(`找到 ${bookLinks.length} 个 /t/ 链接`)
      console.log(`示例: ${bookLinks.slice(0, 5).join('\n')}`)

      // 提取一个链接进行测试
      const firstLink = bookLinks[0].match(/href="([^"]+)"/)[1]
      console.log(`\n第一个链接: ${firstLink}`)
    }

    console.log(`\n响应预览:\n${html.substring(0, 2000)}\n...`)
  } catch (e) {
    console.error(`请求失败: ${e.message}`)
  }
}

async function testSearch() {
  console.log('\n=== 测试搜索功能 ===')

  // 测试GET请求
  const searchUrlGet = 'http://www.qiushu.info/search.php?searchkey=修真'
  console.log(`测试GET请求: ${searchUrlGet}`)

  try {
    const html1 = await fetchHtml(searchUrlGet)
    console.log(`响应长度: ${html1.length} 字符`)

    // 检查标题
    const titleMatch = html1.match(/<title>([^<]+)<\/title>/)
    console.log(`页面标题: ${titleMatch ? titleMatch[1] : '未找到'}`)

    // 查找书籍链接
    const bookLinks = html1.match(/href="\/t\/[^"]+"/g)
    if (bookLinks) {
      console.log(`找到 ${bookLinks.length} 个 /t/ 链接`)
    } else {
      console.log('未找到 /t/ 链接')
    }

    console.log(`\n响应预览:\n${html1.substring(0, 2000)}\n...`)
  } catch (e) {
    console.error(`GET请求失败: ${e.message}`)
  }
}

async function testBookPage(bookUrl) {
  console.log(`\n=== 测试书籍详情页: ${bookUrl} ===`)

  try {
    const html = await fetchHtml(bookUrl)
    console.log(`响应长度: ${html.length} 字符`)

    // 检查是否是404
    if (html.includes('出错啦') || html.includes('找不到了')) {
      console.log('⚠️  返回404错误页面')
      console.log(`\n响应预览:\n${html.substring(0, 1000)}\n...`)
      return null
    }

    // 查找章节列表
    const chapterLinks = html.match(/href="\/t\/[^"]+\/[^"]+\.html"/g)
    if (chapterLinks) {
      console.log(`找到 ${chapterLinks.length} 个章节链接`)
      console.log(`示例: ${chapterLinks.slice(0, 5).join('\n')}`)
    }

    // 查找 #content
    const hasContent = html.includes('id="content"')
    console.log(`是否有 #content: ${hasContent}`)

    console.log(`\n响应预览:\n${html.substring(0, 2000)}\n...`)

    return html
  } catch (e) {
    console.error(`请求失败: ${e.message}`)
    return null
  }
}

async function testChapterPage(chapterUrl) {
  console.log(`\n=== 测试章节页: ${chapterUrl} ===`)

  try {
    const html = await fetchHtml(chapterUrl)
    console.log(`响应长度: ${html.length} 字符`)

    // 检查是否是404
    if (html.includes('出错啦') || html.includes('找不到了')) {
      console.log('⚠️  返回404错误页面')
      return null
    }

    // 查找正文内容 - 尝试多种选择器
    const selectors = [
      { name: '#content', regex: /id="content"[^>]*>([\s\S]*?)<\/div>/ },
      { name: '.book_content', regex: /class="book_content"[^>]*>([\s\S]*?)<\/div>/ },
      { name: '.content', regex: /class="content"[^>]*>([\s\S]*?)<\/div>/ },
    ]

    for (const selector of selectors) {
      const match = html.match(selector.regex)
      if (match) {
        const text = match[1].replace(/<[^>]+>/g, '').trim()
        console.log(`${selector.name} 找到 ${text.length} 字符`)
        if (text.length > 100) {
          console.log(`预览: ${text.substring(0, 300)}...`)
        }
        return html
      }
    }

    console.log('未找到标准正文内容选择器')

    // 尝试获取页面中的主要文本内容
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/)
    if (bodyMatch) {
      const text = bodyMatch[1].replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
                              .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
                              .replace(/<[^>]+>/g, ' ')
                              .replace(/\s+/g, ' ')
                              .trim()
      console.log(`页面主体文本: ${text.length} 字符`)
      if (text.length > 100) {
        console.log(`预览: ${text.substring(0, 300)}...`)
      }
    }

    return html
  } catch (e) {
    console.error(`请求失败: ${e.message}`)
    return null
  }
}

async function main() {
  console.log('========================================')
  console.log('狗狗书籍网站结构调试 v2')
  console.log('========================================')

  await testHomepage()
  await testCategoryPage()
  await testSearch()

  console.log('\n\n========================================')
  console.log('测试从首页发现的书籍链接')
  console.log('========================================')

  // 从首页获取的典型链接格式测试
  const testUrls = [
    'http://www.qiushu.info/t/202930/',  // 雪鹰领主
    'http://www.qiushu.info/t/203820/',
    'http://www.qiushu.info/t/138357/',
    'http://www.qiushu.info/t/178671/',  // 从分类页发现
    'http://www.qiushu.info/t/206169/',
  ]

  for (const url of testUrls) {
    const html = await testBookPage(url)
    if (html) {
      // 查找章节列表或最新章节链接
      const chapterUrlMatch = html.match(/og:novel:latest_chapter_url[^>]+content="([^"]+)"/)
      if (chapterUrlMatch) {
        const latestChapterUrl = chapterUrlMatch[1]
        console.log(`\n找到最新章节URL: ${latestChapterUrl}`)
        await testChapterPage(latestChapterUrl)
      } else {
        // 尝试查找章节列表
        const chapterLinks = html.match(/href="\/t\/\d+\/\d+\.html"/g)
        if (chapterLinks && chapterLinks.length > 0) {
          const firstChapterUrl = chapterLinks[0].match(/href="([^"]+)"/)[1]
          console.log(`\n找到章节URL: ${firstChapterUrl}`)
          await testChapterPage('http://www.qiushu.info' + firstChapterUrl)
        }
      }
      break  // 只测试一个成功获取的书籍
    }
  }

  console.log('\n========================================')
  console.log('调试完成')
  console.log('========================================')
}

main().catch(console.error)
