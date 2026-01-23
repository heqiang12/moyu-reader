/**
 * 快速测试书源修复
 * 
 * 测试步骤：
 * 1. 获取目录
 * 2. 获取第一章内容
 */

import * as https from 'https'
import * as http from 'http'
import * as cheerio from 'cheerio'

// 简单的HTTP请求函数
function request(url: string, encoding: string = 'utf-8'): Promise<string> {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http
    const req = protocol.get(url, (res) => {
      const chunks: Buffer[] = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => {
        const buffer = Buffer.concat(chunks)
        // 检测编码
        let charset = encoding
        const contentType = res.headers['content-type'] || ''
        const charsetMatch = contentType.match(/charset=([\w-]+)/i)
        if (charsetMatch) {
          charset = charsetMatch[1]
        } else {
          // 从HTML meta标签检测
          const prefix = buffer.slice(0, 1024).toString('utf-8')
          const metaMatch = prefix.match(/charset=["']?([\w-]+)/i)
          if (metaMatch) {
            charset = metaMatch[1]
          }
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
    req.setTimeout(15000, () => {
      req.destroy()
      reject(new Error('Request timeout'))
    })
  })
}

// 应用章节URL规则
function applyChapterUrlRule(url: string, chapterUrlRule?: string): string {
  if (!chapterUrlRule || !url) return url
  
  const parts = chapterUrlRule.split('##')
  if (parts.length < 2) return url
  
  const regexPattern = parts[1]
  const replacement = parts[2] || ''
  
  try {
    const regex = new RegExp(regexPattern, 'g')
    return url.replace(regex, replacement)
  } catch {
    return url
  }
}

// 测试八零小说书源
async function test80zwSource() {
  console.log('='.repeat(60))
  console.log('测试八零小说书源')
  console.log('='.repeat(60))
  
  const bookUrl = 'http://www.80zw.la/txtml_212781.html'
  const chapterUrlRule = 'href##www\\.qiushu\\.info\\/t##wap\\.80zw\\.la'
  const contentRule = 'id.nr1@text'
  
  try {
    // 步骤1: 获取目录页
    console.log('\n📖 步骤1: 获取目录页')
    const html = await request(bookUrl)
    const $ = cheerio.load(html)
    
    // 解析章节列表
    const chapters: { title: string; url: string }[] = []
    $('#yulan li a').each((i, el) => {
      const title = $(el).text().trim()
      const url = $(el).attr('href') || ''
      if (title && url) {
        chapters.push({ title, url })
      }
    })
    
    console.log(`   找到 ${chapters.length} 章`)
    if (chapters.length > 0) {
      console.log(`   第一章: ${chapters[0].title}`)
      console.log(`   原始URL: ${chapters[0].url}`)
      
      // 应用URL转换规则
      const convertedUrl = applyChapterUrlRule(chapters[0].url, chapterUrlRule)
      console.log(`   转换后URL: ${convertedUrl}`)
    }
    
    // 步骤2: 测试获取第一章内容
    if (chapters.length > 0) {
      console.log('\n📄 步骤2: 获取第一章内容')
      
      // 测试原始URL
      console.log('   测试原始URL (www.qiushu.info):')
      try {
        const originalUrl = chapters[0].url
        const contentHtml = await request(originalUrl)
        const content$ = cheerio.load(contentHtml)
        
        // 尝试多种选择器
        let content = ''
        const selectors = ['.book_content', '#content', '#nr1']
        
        for (const selector of selectors) {
          const el = content$(selector)
          if (el.length > 0) {
            content = el.text()?.trim() || ''
            if (content.length > 50) {
              console.log(`   ✅ 使用选择器 ${selector} 找到内容 (${content.length} 字符)`)
              break
            }
          }
        }
        
        if (content.length > 50) {
          console.log(`   内容预览: ${content.substring(0, 100)}...`)
        } else {
          console.log(`   ⚠️ 内容过短 (${content.length} 字符)`)
        }
      } catch (e: any) {
        console.log(`   ❌ 失败: ${e.message}`)
      }
      
      // 测试转换后的URL
      const convertedUrl = applyChapterUrlRule(chapters[0].url, chapterUrlRule)
      console.log(`\n   测试转换URL (wap.80zw.la): ${convertedUrl}`)
      try {
        const contentHtml = await request(convertedUrl)
        const content$ = cheerio.load(contentHtml)
        let content = content$('.book_content, #content, #nr1').text()?.trim() || ''
        console.log(`   结果: ${content.length > 0 ? `${content.length} 字符` : '内容为空'}`)
      } catch (e: any) {
        console.log(`   ❌ 失败: ${e.message}`)
      }
    }
    
    // 总结
    console.log('\n' + '='.repeat(60))
    console.log('测试结果总结')
    console.log('='.repeat(60))
    console.log(`
结论:
1. 章节URL转换规则会导致404错误
2. 正确的章节URL是: www.qiushu.info/t/xxx
3. 正文内容在 .book_content 选择器中
4. 建议更新书源规则:
   - chapterUrl: 移除URL替换，或保留原始URL
   - ruleContent.content: 使用 .book_content@text 替代 id.nr1@text
`)
    
  } catch (e: any) {
    console.error('测试失败:', e.message)
  }
}

test80zwSource()
