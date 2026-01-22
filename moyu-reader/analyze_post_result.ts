import * as fs from 'fs'

const html = fs.readFileSync('test_post_result.html', 'utf-8')

console.log('========================================')
console.log('分析 POST 搜索结果 HTML 结构')
console.log('========================================\n')

// 查找所有 class 属性
const classMatches = html.match(/class=["']?([^"']*)["']/g)

if (classMatches && classMatches.length > 0) {
  console.log('找到的所有 class (前 50 个）:')
  const uniqueClasses = [...new Set(classMatches.map(m => m.match(/class=["']?([^"']*)["']/)?.[1] || ''))].filter(c => c.length > 0)
  
  uniqueClasses.slice(0, 50).forEach((className, i) => {
    console.log(`${i + 1}. ${className}`)
  })
  console.log(`\n总共: ${uniqueClasses.length} 个唯一 class`)
}

// 查找包含"book"、"list"、"result"、"item" 的 class
const bookRelatedClasses = uniqueClasses.filter(c => 
  /book|list|result|item|cover|name|author|intro/i.test(c)
)

if (bookRelatedClasses.length > 0) {
  console.log('\n========================================')
  console.log('可能相关的 class:')
  console.log('========================================\n')
  bookRelatedClasses.forEach((className, i) => {
    console.log(`${i + 1}. ${className}`)
  })
}

// 查找包含关键词的文本（用于验证结果）
const keywords = ['龙', '神话', '霸道']
console.log('\n========================================')
console.log('查找包含关键词的元素')
console.log('========================================\n')

keywords.forEach(keyword => {
  const regex = new RegExp(`>[^<]*(?:${keyword}|${keyword}[^<]*)<`, 'gi')
  const matches = html.match(regex)
  
  if (matches && matches.length > 0) {
    console.log(`关键词 "${keyword}": 找到 ${matches.length} 个匹配`)
    matches.slice(0, 3).forEach((match, i) => {
      const clean = match.replace(/<[^>]*>/g, '').trim()
      if (clean.length > 0 && clean.length < 100) {
        console.log(`  ${i + 1}. ${clean}`)
      }
    })
  }
})

// 查找链接
const links = html.match(/href=["']([^"']*\.(?:html|htm))["']/g)
if (links && links.length > 0) {
  console.log('\n========================================')
  console.log('书籍链接 (前 10 个）:')
  console.log('========================================\n')
  links.slice(0, 10).forEach((link, i) => {
    const url = link.match(/href=["']?([^"']*)["']?/)?.[1]
    console.log(`${i + 1}. ${url}`)
  })
  console.log(`\n总共: ${links.length} 个链接`)
}

// 查找标题
const h3Matches = html.match(/<h3[^>]*>([^<]*)<\/h3>/g)
if (h3Matches && h3Matches.length > 0) {
  console.log('\n========================================')
  console.log('H3 标题:')
  console.log('========================================\n')
  h3Matches.slice(0, 10).forEach((match, i) => {
    console.log(`${i + 1}. ${match.replace(/<[^>]*>/g, '')}`)
  })
  console.log(`\n总共: ${h3Matches.length} 个标题`)
}

// 查找包含作者的元素
const authorElements = html.match(/class=["'][^"']*["']author[^"']*["'][^>]*>([^<]*)/g)
if (authorElements && authorElements.length > 0) {
  console.log('\n========================================')
  console.log('作者信息:')
  console.log('========================================\n')
  authorElements.slice(0, 5).forEach((match, i) => {
    const clean = match.replace(/class=["'][^"']*["']author[^"']*["'][^>]*>/g, '')
    console.log(`${i + 1}. ${clean.substring(0, 50)}...`)
  })
}
