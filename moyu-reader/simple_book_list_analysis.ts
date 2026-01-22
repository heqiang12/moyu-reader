import * as fs from 'fs'

const html = fs.readFileSync('test_post_result.html', 'utf-8')

console.log('========================================')
console.log('分析书籍列表结构')
console.log('========================================\n')

// 提取所有包含"book-coverlist"的行
const bookListLines = html.split('\n').filter(line => line.includes('book-coverlist'))

if (bookListLines.length > 0) {
  console.log(`找到 ${bookListLines.length} 行包含 "book-coverlist"\n`)

  // 提取完整的 HTML 段
  const startIndex = html.indexOf('book-coverlist')
  const endIndex = html.indexOf('</div>', startIndex + 1000) // 向下搜索 1000 字符

  const bookListHtml = html.substring(startIndex, Math.min(endIndex, startIndex + 2000))

  console.log('书籍列表 HTML 片段:')
  console.log(bookListHtml)
  console.log('')

  // 提取标题
  const titleMatches = bookListHtml.match(/<h[1-6][^>]*>([^<]*)<\/h[1-6]>/g)
  if (titleMatches && titleMatches.length > 0) {
    console.log('标题:')
    titleMatches.slice(0, 5).forEach((match, i) => {
      const clean = match.replace(/<[^>]*>/g, '')
      console.log(`  ${i + 1}. ${clean}`)
    })
  }

  // 提取作者
  const authorMatches = bookListHtml.match(/class=["'][^"']*["']author["'][^>]*>([^<]*)/g)
  if (authorMatches && authorMatches.length > 0) {
    console.log('\n作者:')
    authorMatches.slice(0, 5).forEach((match, i) => {
      const clean = match.replace(/class=["'][^"']*["']author["'][^>]*>/g, '')
      console.log(`  ${i + 1}. ${clean.substring(0, 50)}...`)
    })
  }

  // 提取链接
  const linkMatches = bookListHtml.match(/href=["']([^"']*)["']/g)
  if (linkMatches && linkMatches.length > 0) {
    console.log('\n链接:')
    linkMatches.slice(0, 5).forEach((match, i) => {
      const url = match.match(/href=["']?([^"']*)["']?/)?.[1]
      console.log(`  ${i + 1}. ${url}`)
    })
  }
}

// 查找所有 h3 标签
const allH3 = html.match(/<h3[^>]*>([^<]*)<\/h3>/g)
console.log(`\n========================================`)
console.log('所有 H3 标题 (${allH3?.length || 0} 个）:')
console.log('========================================\n')

if (allH3 && allH3.length > 0) {
  allH3.slice(0, 10).forEach((match, i) => {
    console.log(`${i + 1}. ${match.replace(/<[^>]*>/g, '')}`)
  })
}
