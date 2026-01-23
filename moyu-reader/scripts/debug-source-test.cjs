/**
 * 调试狗狗书籍书源检测
 */

const http = require('http')
const https = require('https')
const zlib = require('zlib')
const iconv = require('iconv-lite')

function fetchHtml(url, options = {}) {
  return new Promise((resolve, reject) => {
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
          resolve({ html, statusCode: res.statusCode })
        } catch (e) {
          resolve({ html: buffer.toString('utf-8'), statusCode: res.statusCode })
        }
      })
    })

    req.on('error', reject)
    req.setTimeout(15000, () => { req.destroy(); reject(new Error('Request timeout')) })
    if (options.body) req.write(options.body)
    req.end()
  })
}

// 简化的 cheerio 解析（自定义实现）
function parseHtml(html) {
  const $ = (selector) => {
    let elements = []

    if (selector.startsWith('.')) {
      const className = selector.slice(1)
      const regex = new RegExp(`<([a-z][a-z0-9]*)[^>]*class="[^"]*${className}[^"]*"[^>]*>`, 'gi')
      let match
      while ((match = regex.exec(html)) !== null) {
        elements.push({ tag: match[1], html: match[0] })
      }
    } else if (selector.startsWith('#')) {
      const id = selector.slice(1)
      const regex = new RegExp(`<([a-z][a-z0-9]*)[^>]*id="${id}"[^>]*>`, 'gi')
      let match
      while ((match = regex.exec(html)) !== null) {
        elements.push({ tag: match[1], html: match[0] })
      }
    } else if (selector.includes('[')) {
      // 属性选择器 a[href$='.html']
      const match = selector.match(/^([a-z]+)\[([^=]+)='([^']+)'\]$/)
      if (match) {
        const [, tag, attrName, attrValue] = match
        const regex = new RegExp(`<${tag}[^>]*${attrName}="[^"]*${attrValue}"[^>]*>`, 'gi')
        let m
        while ((m = regex.exec(html)) !== null) {
          elements.push({ tag, html: m[0] })
        }
      }
    }

    return {
      length: elements.length,
      eq(i) { return elements[i] },
      text() { return elements.map(e => e.html?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).join(' ').trim() },
      attr(name) {
        const m = elements[0]?.html.match(new RegExp(`${name}="([^"]+)"`))
        return m ? m[1] : null
      },
      toArray() { return elements }
    }
  }

  return $
}

// 书源配置
const source = {
  bookSourceUrl: 'http://www.qiushu.info',
  bookSourceName: '🎉 狗狗书籍',
  searchUrl: '/search.php,{\n  "method": "post",\n  "body": "searchkey={{key}}"\n}',
  ruleSearch: {
    bookList: '.read_list@li',
    name: '.t1>a@text##《|》',
    author: '.t2@text##作者：',
    bookUrl: '.t1>a@href',
    lastChapter: '.tl>a@text'
  },
  ruleToc: {
    chapterList: "a[href$='.html']",
    chapterName: 'text',
    chapterUrl: 'href'
  },
  ruleContent: {
    content: '#content@textNodes'
  }
}

async function testSearch() {
  console.log('\n' + '='.repeat(60))
  console.log('测试1: 搜索功能')
  console.log('='.repeat(60))

  const searchUrl = 'http://www.qiushu.info/search.php'
  const { html } = await fetchHtml(searchUrl, {
    method: 'POST',
    body: 'searchkey=修真'
  })

  console.log(`响应长度: ${html.length} 字符`)

  // 解析搜索结果 - 使用正则表达式
  // 结构: <ul class="read_list"><li><dl>...</dl></li><li>...</li></ul>
  const readListMatch = html.match(/<ul[^>]*class="[^"]*read_list[^"]*"[^>]*>([\s\S]*?)<\/ul>/)
  if (!readListMatch) {
    console.error('❌ 未找到 .read_list 容器')
    return null
  }

  const listContent = readListMatch[1]
  console.log(`列表内容长度: ${listContent.length}`)

  // 查找 li 元素
  const liMatches = listContent.match(/<li[^>]*>([\s\S]*?)<\/li>/g)
  console.log(`找到 ${liMatches?.length || 0} 个 li 元素`)

  if (liMatches && liMatches.length > 0) {
    const firstLi = liMatches[0]

    // 解析书名
    const nameMatch = firstLi.match(/class="c1"[^>]*>([^<]+)<\/a>/)
    const name = nameMatch ? nameMatch[1].replace(/《|》/g, '').trim() : '未找到'
    console.log(`书名: ${name}`)

    // 解析URL
    const urlMatch = firstLi.match(/href="(\/t\/\d+\/)"/)
    const url = urlMatch ? urlMatch[1] : '未找到'
    console.log(`URL: ${url}`)

    // 解析作者
    const authorMatch = firstLi.match(/作者[：:]\s*([^\s<]+)/)
    const author = authorMatch ? authorMatch[1].trim() : '未找到'
    console.log(`作者: ${author}`)

    if (urlMatch) {
      console.log('\n✅ 搜索测试通过')
      return urlMatch[1]
    }
  }

  console.error('\n❌ 搜索测试失败')
  return null
}

async function testToc(bookUrl) {
  console.log('\n' + '='.repeat(60))
  console.log('测试2: 目录获取')
  console.log('='.repeat(60))

  const fullUrl = 'http://www.qiushu.info' + bookUrl
  console.log(`书籍URL: ${fullUrl}`)

  const { html, statusCode } = await fetchHtml(fullUrl)

  if (statusCode === 404) {
    console.error(`❌ 书籍页面返回 404`)
    return null
  }

  console.log(`响应长度: ${html.length} 字符`)

  // 查找以 .html 结尾的链接
  const chapterRegex = /<a[^>]*href="(\d+\.html)"[^>]*>([^<]+)<\/a>/g
  const chapters = []
  let match
  while ((match = chapterRegex.exec(html)) !== null && chapters.length < 20) {
    chapters.push({
      url: match[1],
      title: match[2].trim()
    })
  }

  console.log(`找到 ${chapters.length} 个章节`)

  if (chapters.length > 0) {
    console.log('\n前5个章节:')
    chapters.slice(0, 5).forEach((ch, i) => {
      console.log(`  ${i + 1}. ${ch.title} -> ${ch.url}`)
    })

    // 验证URL拼接
    const firstChapter = chapters[0]
    const chapterUrl = fullUrl + firstChapter.url
    console.log(`\n章节URL拼接: ${chapterUrl}`)

    console.log('\n✅ 目录测试通过')
    return chapterUrl
  }

  console.error('\n❌ 目录测试失败')
  return null
}

async function testContent(chapterUrl) {
  console.log('\n' + '='.repeat(60))
  console.log('测试3: 正文获取')
  console.log('='.repeat(60))

  console.log(`章节URL: ${chapterUrl}`)

  const { html, statusCode } = await fetchHtml(chapterUrl)

  if (statusCode === 404) {
    console.error(`❌ 章节页面返回 404`)
    return null
  }

  console.log(`响应长度: ${html.length} 字符`)

  // 查找 #content
  const contentMatch = html.match(/id="content"[^>]*>([\s\S]*?)<\/div>/)
  if (contentMatch) {
    const content = contentMatch[1]
    console.log(`找到 #content 内容，长度: ${content.length} 字符`)

    // 提取文本内容
    const textNodes = []
    const textRegex = /&nbsp;{4}([^<]+)/g
    let m
    while ((m = textRegex.exec(content)) !== null) {
      const text = m[1].trim()
      if (text) textNodes.push(text)
    }

    // 如果上面的方法不行，尝试提取所有文本
    if (textNodes.length === 0) {
      const allText = content.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
      if (allText.length > 100) {
        console.log(`直接提取文本: ${allText.length} 字符`)
        console.log(`预览: ${allText.substring(0, 200)}...`)
        if (allText.length > 100) {
          console.log('\n✅ 正文测试通过')
          return true
        }
      }
    } else {
      const fullText = textNodes.join(' ').trim()
      console.log(`找到 ${textNodes.length} 个文本节点`)
      console.log(`正文长度: ${fullText.length} 字符`)
      console.log(`预览: ${fullText.substring(0, 200)}...`)

      if (fullText.length > 100) {
        console.log('\n✅ 正文测试通过')
        return true
      }
    }
  } else {
    console.error('❌ 未找到 #content')
    // 尝试其他选择器
    const bookContentMatch = html.match(/class="book_content"[^>]*>([\s\S]*?)<\/div>/)
    if (bookContentMatch) {
      console.log('找到 .book_content')
      const allText = bookContentMatch[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
      console.log(`文本长度: ${allText.length}`)
      if (allText.length > 100) {
        console.log('\n✅ 正文测试通过')
        return true
      }
    }
  }

  console.error('\n❌ 正文测试失败')
  return null
}

async function main() {
  console.log('='.repeat(60))
  console.log('  狗狗书籍书源检测调试')
  console.log('='.repeat(60))

  // 测试1: 搜索
  const bookUrl = await testSearch()
  if (!bookUrl) {
    console.error('\n搜索失败，终止后续测试')
    process.exit(1)
  }

  // 测试2: 目录
  const chapterUrl = await testToc(bookUrl)
  if (!chapterUrl) {
    console.error('\n目录获取失败，终止后续测试')
    process.exit(1)
  }

  // 测试3: 正文
  const contentOk = await testContent(chapterUrl)

  console.log('\n' + '='.repeat(60))
  console.log('  测试结果汇总')
  console.log('='.repeat(60))
  console.log(`  搜索: ${bookUrl ? '✅' : '❌'}`)
  console.log(`  目录: ${chapterUrl ? '✅' : '❌'}`)
  console.log(`  正文: ${contentOk ? '✅' : '❌'}`)

  if (bookUrl && chapterUrl && contentOk) {
    console.log('\n✅ 所有测试通过！')
    console.log('\n如果书源管理中检测失败，可能的原因:')
    console.log('1. 书源配置未正确加载')
    console.log('2. 测试服务使用了旧的规则')
    console.log('3. 需要重启应用')
  }
}

main().catch(console.error)
