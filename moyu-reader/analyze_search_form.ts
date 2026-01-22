import * as fs from 'fs'

const homeHtml = fs.readFileSync('test_source_home.html', 'utf-8')

console.log('========================================')
console.log('分析搜索表单结构')
console.log('========================================\n')

// 提取所有表单
const forms = homeHtml.match(/<form[^>]*>[\s\S]*?<\/form>/gi)

if (forms && forms.length > 0) {
  console.log(`找到 ${forms.length} 个表单:\n`)

  forms.forEach((form, i) => {
    console.log(`表单 ${i + 1}:`)
    console.log(form.substring(0, 300) + '...')

    // 提取 action
    const action = form.match(/action=["']?([^"']*)["']?/)?.[1]
    console.log(`  Action: ${action}`)

    // 提取 method
    const method = form.match(/method=["']?([^"']*)["']?/)?.[1]
    console.log(`  Method: ${method}`)

    // 提取所有输入框
    const inputs = form.match(/<input[^>]*>/gi)
    console.log(`  Input 字段: ${inputs.length}`)
    inputs.slice(0, 5).forEach((input, j) => {
      const name = input.match(/name=["']?([^"']*)["']?/)?.[1]
      const type = input.match(/type=["']?([^"']*)["']?/)?.[1]
      const placeholder = input.match(/placeholder=["']?([^"']*)["']?/)?.[1]
      console.log(`    ${j + 1}. name="${name}", type="${type}"${placeholder ? `, placeholder="${placeholder}"` : ''}`)
    })

    console.log('')
  })
} else {
  console.log('未找到表单')
}

// 提取所有搜索相关的链接
const searchLinks = homeHtml.match(/<a[^>]*(search|搜索)[^>]*>/gi)

if (searchLinks && searchLinks.length > 0) {
  console.log('========================================')
  console.log('搜索相关链接')
  console.log('========================================\n')

  searchLinks.slice(0, 10).forEach((link, i) => {
    const href = link.match(/href=["']?([^"']*)["']?/)?.[1]
    const text = link.replace(/<[^>]*>/g, '').trim()
    console.log(`${i + 1}. ${text} -> ${href}`)
  })
  console.log('')
}

// 检查是否有 JavaScript 搜索逻辑
const jsSearch = homeHtml.match(/function.*search|search.*function/gi)

if (jsSearch && jsSearch.length > 0) {
  console.log('========================================')
  console.log('JavaScript 搜索逻辑')
  console.log('========================================\n')

  jsSearch.slice(0, 5).forEach((match, i) => {
    console.log(`${i + 1}. ${match.substring(0, 100)}...`)
  })
  console.log('')
}

console.log('========================================')
console.log('建议的搜索 URL 格式')
console.log('========================================\n')

console.log('根据表单分析，可能的搜索 URL:')
console.log('1. POST 请求（推荐）:')
console.log('   URL: https://www.shenhuazhihou.com/e/search/index.php')
console.log('   Method: POST')
console.log('   Body: {keyboard: "龙"}')
console.log('')
console.log('2. GET 请求（如果支持）:')
console.log('   URL: https://www.shenhuazhihou.com/e/search/index.php?keyboard=龙')
console.log('')
console.log('3. GET 请求（URL 编码）:')
console.log('   URL: https://www.shenhuazhihou.com/e/search/index.php?keyboard=' + encodeURIComponent('龙'))
