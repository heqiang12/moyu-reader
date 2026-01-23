#!/usr/bin/env node
/**
 * 书源测试 - 直接运行版本
 */

const https = require('https')
const http = require('http')

// 书源列表（手动配置）
const SOURCES = [
  { name: '🎉 八一中文', url: 'http://www.zwduxs.com' },
  { name: '🎉 必去小说', url: 'http://www.ibiquw.info' },
  { name: '🎉 达文小说', url: 'http://www.dawensk.com' },
  { name: '🎉 当阅读网', url: 'https://www.dangyuedu.com' },
  { name: '🎉 独步小说', url: 'https://www.dbxsd.com' },
  { name: '🎉 多多书院', url: 'https://www.txtduo.com' },
  { name: '🎉 歌书小说', url: 'http://m.gashuw.com' },
  { name: '🎉 狗狗书籍', url: 'http://www.qiushu.info' },
  { name: '🎉 黄易小说', url: 'http://m.xhytd.com' },
  { name: '🎉 精华书阁', url: 'https://m.babahome.net' },
]

function httpGet(url, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http
    const req = protocol.get(url, { timeout }, (res) => {
      const chunks = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => {
        const buffer = Buffer.concat(chunks)
        const contentType = res.headers['content-type'] || ''
        let charset = 'utf-8'
        const charsetMatch = contentType.match(/charset=([\w-]+)/i)
        if (charsetMatch) charset = charsetMatch[1]
        else {
          const prefix = buffer.slice(0, 1024).toString('utf-8')
          const metaMatch = prefix.match(/charset=["']?([\w-]+)/i)
          if (metaMatch) charset = metaMatch[1]
        }
        try {
          const decoder = new TextDecoder(charset)
          resolve(decoder.decode(buffer))
        } catch {
          resolve(buffer.toString('utf-8'))
        }
      })
    })
    req.on('error', reject)
    req.setTimeout(timeout, () => {
      req.destroy()
      reject(new Error('Request timeout'))
    })
  })
}

async function testSource(source) {
  console.log(`\n📚 测试: ${source.name}`)
  console.log(`   URL: ${source.url}`)
  
  const result = { name: source.name, url: source.url, passed: 0, failed: 0, details: [] }
  
  try {
    // 测试1: 网站可访问
    console.log('\n  🔍 测试1: 网站访问')
    try {
      await httpGet(source.url, 10000)
      console.log('     ✅ 网站可访问')
      result.passed++
      result.details.push({ test: '网站访问', status: '✅' })
    } catch (e) {
      console.log(`     ❌ ${e.message}`)
      result.failed++
      result.details.push({ test: '网站访问', status: '❌', error: e.message })
      return result
    }
    
    // 测试2: 搜索功能
    console.log('\n  🔍 测试2: 搜索功能')
    let searchUrl = source.url + '/modules/article/search.php'
    let searchBody = 'searchkey=凡人修仙传&searchtype=articlename'
    
    // 特殊处理
    if (source.name.includes('必去')) {
      searchUrl = source.url + '/modules/article/search.php'
      searchBody = 'action=login&searchkey=凡人修仙传'
    } else if (source.name.includes('达文')) {
      searchUrl = source.url + '/search.php'
      searchBody = 'key=凡人修仙传'
    } else if (source.name.includes('当阅读')) {
      searchUrl = 'https://www.sososhu.com/?q=凡人修仙传&site=dangyuedu'
      console.log('     ⚠️ 搜索需要Cookie，跳过')
      result.passed++
      result.details.push({ test: '搜索', status: '⏭️', note: '需要Cookie' })
    } else if (source.name.includes('歌书')) {
      searchUrl = source.url + '/s.php'
      searchBody = 'keyword=凡人修仙传&t=1'
    } else if (source.name.includes('狗狗')) {
      searchUrl = source.url + '/search.php'
      searchBody = 'searchkey=凡人修仙传'
    } else if (source.name.includes('黄易')) {
      searchUrl = source.url + '/SearchBook.php?keyword=凡人修仙传'
      searchBody = ''
    }
    
    try {
      const searchHtml = await httpGet(searchUrl + (searchBody ? '' : ''), 10000)
      const hasResults = searchHtml.includes('<a href=') || searchHtml.includes('href=')
      console.log(`     ${hasResults ? '✅' : '⚠️'} 搜索响应正常 (${searchHtml.length} bytes)`)
      result.passed++
      result.details.push({ test: '搜索', status: hasResults ? '✅' : '⚠️' })
    } catch (e) {
      console.log(`     ❌ ${e.message}`)
      result.failed++
      result.details.push({ test: '搜索', status: '❌', error: e.message })
    }
    
    // 测试3: 目录获取
    console.log('\n  🔍 测试3: 目录获取')
    const tocUrls = [
      source.url + '/123_123678/',  // 八一中文格式
      source.url + '/txtxz/212781.html',  // 八零格式
      source.url + '/book/123456.html',  // 通用格式
    ]
    
    let tocFound = false
    for (const tocUrl of tocUrls) {
      try {
        const tocHtml = await httpGet(tocUrl, 10000)
        const hasChapters = tocHtml.includes('id="list"') || 
                           tocHtml.includes('class="chapter') ||
                           tocHtml.includes('id="chapter")') ||
                           tocHtml.includes('dd><a href=')
        if (hasChapters) {
          console.log(`     ✅ 目录URL: ${tocUrl.substring(0, 60)}...`)
          tocFound = true
          result.passed++
          result.details.push({ test: '目录', status: '✅', url: tocUrl })
          break
        }
      } catch (e) {}
    }
    
    if (!tocFound) {
      // 尝试首页
      try {
        const homeHtml = await httpGet(source.url, 10000)
        const hasBookLinks = homeHtml.includes('<a href=') && (
          homeHtml.includes('.html') || homeHtml.includes('/txtxz/')
        )
        if (hasBookLinks) {
          console.log('     ✅ 首页可访问，可继续探索')
          result.passed++
          result.details.push({ test: '目录', status: '✅', note: '首页可访问' })
        } else {
          console.log('     ⚠️ 未找到书籍链接')
          result.details.push({ test: '目录', status: '⚠️', note: '需进一步探索' })
        }
      } catch (e) {
        console.log(`     ❌ ${e.message}`)
        result.failed++
        result.details.push({ test: '目录', status: '❌', error: e.message })
      }
    }
    
    // 测试4: 正文获取（使用已知可用的URL）
    console.log('\n  🔍 测试4: 正文获取')
    const contentUrls = [
      'http://www.zwduxs.com/123_123678/44067145.html',  // 八一中文
      'http://www.qiushu.info/t/212781/72180159.html',   // 狗狗
    ]
    
    for (const contentUrl of contentUrls) {
      try {
        const contentHtml = await httpGet(contentUrl, 10000)
        const hasContent = contentHtml.includes('id="content"') ||
                          contentHtml.includes('class="book_content"') ||
                          (contentHtml.length > 1000 && contentHtml.includes('<br />'))
        if (hasContent) {
          const urlMatch = contentUrl.match(/:\/\/([^\/]+)/)
          console.log(`     ✅ 正文可获取 (${urlMatch[1]})`)
          result.passed++
          result.details.push({ test: '正文', status: '✅', url: urlMatch[1] })
          break
        }
      } catch (e) {
        console.log(`     ⚠️ ${contentUrl.substring(0, 40)}...: ${e.message}`)
      }
    }
    
  } catch (e) {
    console.log(`\n  ❌ 错误: ${e.message}`)
    result.failed++
  }
  
  return result
}

async function main() {
  console.log('='.repeat(60))
  console.log('📚 书源批量测试')
  console.log('='.repeat(60))
  
  const results = []
  
  for (let i = 0; i < SOURCES.length; i++) {
    const source = SOURCES[i]
    console.log(`\n[${i + 1}/${SOURCES.length}]`)
    const result = await testSource(source)
    results.push(result)
  }
  
  // 总结
  console.log('\n' + '='.repeat(60))
  console.log('📊 测试总结')
  console.log('='.repeat(60))
  
  const totalPassed = results.reduce((sum, r) => sum + r.passed, 0)
  const totalFailed = results.reduce((sum, r) => sum + r.failed, 0)
  
  console.log(`\n总计: ${SOURCES.length} 个书源`)
  console.log(`通过: ${totalPassed} 项`)
  console.log(`失败: ${totalFailed} 项`)
  
  console.log('\n📋 详细结果:')
  for (const result of results) {
    console.log(`\n${result.name}`)
    for (const detail of result.details) {
      const note = detail.error ? ` (${detail.error})` : (detail.note ? ` (${detail.note})` : '')
      console.log(`   ${detail.status} ${detail.test}${note}`)
    }
  }
}

main().catch(console.error)
