/**
 * 测试书源检测 - 使用实际代码逻辑
 */

// 狗狗书籍书源配置
const dogshuSource = {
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
    content: '#content@textNodes',
    nextContentUrl: '',
    replaceRegex: [
      '&nbsp;## ',
      '&lt;##<',
      '&gt;##>',
      '&amp;##&'
    ]
  }
}

// 模拟 http 请求
const http = require('http')
const https = require('https')
const zlib = require('zlib')
const iconv = require('iconv-lite')

async function fetchHtml(url, options = {}) {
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
    if (options.body) req.write(options.body)
    req.end()
  })
}

// 导入 cheerio
const cheerio = require('cheerio')

/**
 * 解析 CSS 选择器（简化版，模拟实际代码逻辑）
 */
function parseRule(html, rule) {
  const $ = cheerio.load(html)

  // 处理替换规则 ##pattern##replacement
  let replacePattern = ''
  let replaceReplacement = ''
  if (rule.includes('##')) {
    const parts = rule.split('##')
    rule = parts[0]
    if (parts.length >= 2) {
      replacePattern = parts[1]
      replaceReplacement = parts[2] || ''
    }
  }

  if (rule.includes('@')) {
    const ruleParts = rule.split('@')
    let selector = ruleParts[0]
    const attr = ruleParts[1]

    // 处理 textNodes - 这是关键！
    if (attr === 'textNodes') {
      const elements = $(selector)
      if (elements.length > 0) {
        const textNodes = []
        elements.contents().each((_, node) => {
          if (node.type === 'text') {
            const text = node.data?.trim()
            if (text) textNodes.push(text)
          }
        })
        let result = textNodes.join(' ')
        // 应用替换
        if (replacePattern) {
          try {
            result = result.replace(new RegExp(replacePattern, 'g'), replaceReplacement)
          } catch {}
        }
        return result
      }
      return ''
    }

    // 处理 text - 只取第一个匹配
    if (attr === 'text') {
      let result = $(selector).first().text()?.trim() || ''
      // 应用替换
      if (replacePattern) {
        try {
          result = result.replace(new RegExp(replacePattern, 'g'), replaceReplacement)
        } catch {}
      }
      return result
    }

    // 处理 href 等属性 - 只取第一个匹配
    let result = $(selector).first().attr(attr) || ''
    // 应用替换
    if (replacePattern) {
      try {
        result = result.replace(new RegExp(replacePattern, 'g'), replaceReplacement)
      } catch {}
    }
    return result
  }

  // 没有 @，当作 text 处理
  let result = $(rule).text()?.trim() || ''
  // 应用替换
  if (replacePattern) {
    try {
      result = result.replace(new RegExp(replacePattern, 'g'), replaceReplacement)
    } catch {}
  }
  return result
}

/**
 * 应用替换规则（模拟实际代码逻辑）
 */
function applyReplace(content, replaceRegex) {
  if (!replaceRegex) return content

  const regexList = Array.isArray(replaceRegex) ? replaceRegex : [replaceRegex]

  for (const regexPattern of regexList) {
    if (typeof regexPattern === 'string') {
      try {
        // 支持格式: "pattern" 或 "pattern##replacement"
        const parts = regexPattern.split('##')
        const pattern = parts[0]
        const replacement = parts[1] || ''
        const regex = new RegExp(pattern, 'g')
        content = content.replace(regex, replacement)
        console.log(`[Test] Applied replaceRegex: ${pattern} -> "${replacement}"`)
      } catch (e) {
        console.warn(`[Test] Invalid replaceRegex: ${regexPattern}`, e)
      }
    }
  }

  return content
}

/**
 * 清理 HTML 实体和空白（模拟实际代码逻辑）
 */
function cleanContent(content) {
  content = content.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
  return content
}

/**
 * 测试搜索
 */
async function testSearch(source) {
  console.log('\n' + '='.repeat(60))
  console.log('测试1: 搜索功能')
  console.log('='.repeat(60))

  try {
    // 解析 searchUrl
    let searchUrl = source.searchUrl
    let requestOptions = {}

    const jsonMatch = searchUrl.match(/^(.+?),\s*(\{.+\})$/s)
    if (jsonMatch) {
      searchUrl = jsonMatch[1].trim()
      try {
        const config = JSON.parse(jsonMatch[2])
        requestOptions = {
          method: config.method?.toUpperCase(),
          body: config.body
        }
      } catch (e) {
        console.warn('解析 searchUrl 配置失败:', e)
      }
    }

    // 替换变量
    const keyword = '修真'
    searchUrl = searchUrl.replace(/{{key}}/g, keyword)

    // 处理相对 URL
    if (!searchUrl.startsWith('http')) {
      searchUrl = source.bookSourceUrl + searchUrl
    }

    // 处理 body
    if (requestOptions.body) {
      requestOptions.body = requestOptions.body.replace(/{{key}}/g, keyword)
    }

    console.log(`搜索 URL: ${searchUrl}`)
    const { html } = await fetchHtml(searchUrl, requestOptions)
    console.log(`响应长度: ${html.length} 字符`)

    // 解析书名
    const name = parseRule(html, source.ruleSearch.name)
    const author = parseRule(html, source.ruleSearch.author)
    const bookUrl = parseRule(html, source.ruleSearch.bookUrl)

    console.log(`书名: ${name}`)
    console.log(`作者: ${author}`)
    console.log(`URL: ${bookUrl}`)

    if (name && bookUrl) {
      console.log('\n✅ 搜索测试通过')
      return bookUrl.startsWith('http') ? bookUrl : source.bookSourceUrl + bookUrl
    }

    console.error('\n❌ 搜索测试失败')
    return null
  } catch (e) {
    console.error('\n❌ 搜索测试异常:', e.message)
    return null
  }
}

/**
 * 测试目录
 */
async function testToc(source, bookUrl) {
  console.log('\n' + '='.repeat(60))
  console.log('测试2: 目录获取')
  console.log('='.repeat(60))

  try {
    console.log(`书籍 URL: ${bookUrl}`)
    const { html } = await fetchHtml(bookUrl)
    console.log(`响应长度: ${html.length} 字符`)

    // 解析章节列表
    const $ = cheerio.load(html)
    const chapters = []
    const chapterLinks = $(source.ruleToc.chapterList)

    chapterLinks.each((_, el) => {
      const title = $(el).text()?.trim()
      const url = $(el).attr('href')

      // 过滤掉导航链接（如"热门榜"、"推荐榜"等）
      // 排除包含 'top'、'visit'、'recommend'、'update' 等关键词的链接
      if (title && url && !url.includes('top') && !url.includes('visit') && !url.includes('recommend') && !url.includes('update')) {
        chapters.push({ title, url })
      }
    })

    console.log(`找到 ${chapters.length} 个有效章节`)

    if (chapters.length > 0) {
      console.log('\n前5个章节:')
      chapters.slice(0, 5).forEach((ch, i) => {
        console.log(`  ${i + 1}. ${ch.title}`)
      })

      // 拼接章节 URL - 使用第二个（第一个是书名链接）
      let chapterUrl = chapters[1]?.url || chapters[0]?.url
      if (!chapterUrl) {
        console.error('\n❌ 没有找到有效的章节')
        return null
      }

      if (!chapterUrl.startsWith('http')) {
        // 从书籍 URL 提取路径
        const urlPath = bookUrl.replace(/\/[^\/]*$/, '/')
        chapterUrl = urlPath + chapterUrl
      }

      console.log(`\n章节 URL: ${chapterUrl}`)
      console.log('\n✅ 目录测试通过')
      return chapterUrl
    }

    console.error('\n❌ 目录测试失败')
    return null
  } catch (e) {
    console.error('\n❌ 目录测试异常:', e.message)
    return null
  }
}

/**
 * 测试正文
 */
async function testContent(source, chapterUrl) {
  console.log('\n' + '='.repeat(60))
  console.log('测试3: 正文获取')
  console.log('='.repeat(60))

  try {
    console.log(`章节 URL: ${chapterUrl}`)
    const { html } = await fetchHtml(chapterUrl)
    console.log(`响应长度: ${html.length} 字符`)

    // 解析正文
    let content = parseRule(html, source.ruleContent.content)
    console.log(`解析结果长度 (textNodes): ${content.length} 字符`)

    // 应用替换规则
    content = applyReplace(content, source.ruleContent.replaceRegex)

    // 清理内容
    content = cleanContent(content)

    console.log(`清理后长度: ${content.length} 字符`)
    console.log(`预览: ${content.substring(0, 200)}...`)

    if (content.length >= 50) {
      console.log('\n✅ 正文测试通过')
      return true
    }

    console.error('\n❌ 正文测试失败: 内容过短')
    return false
  } catch (e) {
    console.error('\n❌ 正文测试异常:', e.message)
    return false
  }
}

/**
 * 主函数
 */
async function main() {
  console.log('='.repeat(60))
  console.log('  书源检测测试 - 使用实际代码逻辑')
  console.log('='.repeat(60))
  console.log(`书源: ${dogshuSource.bookSourceName}`)
  console.log(`URL: ${dogshuSource.bookSourceUrl}`)

  // 测试1: 搜索
  const bookUrl = await testSearch(dogshuSource)
  if (!bookUrl) {
    console.error('\n搜索失败，终止后续测试')
    process.exit(1)
  }

  // 测试2: 目录
  const chapterUrl = await testToc(dogshuSource, bookUrl)
  if (!chapterUrl) {
    console.error('\n目录获取失败，终止后续测试')
    process.exit(1)
  }

  // 测试3: 正文
  const contentOk = await testContent(dogshuSource, chapterUrl)

  console.log('\n' + '='.repeat(60))
  console.log('  测试结果汇总')
  console.log('='.repeat(60))
  console.log(`  搜索: ${bookUrl ? '✅' : '❌'}`)
  console.log(`  目录: ${chapterUrl ? '✅' : '❌'}`)
  console.log(`  正文: ${contentOk ? '✅' : '❌'}`)

  if (bookUrl && chapterUrl && contentOk) {
    console.log('\n✅ 所有测试通过！')
    console.log('\n如果应用中检测失败，请：')
    console.log('1. 完全关闭应用')
    console.log('2. 重新运行 npm run dev')
    console.log('3. 打开书源管理，点击检测')
  }
}

main().catch(console.error)
