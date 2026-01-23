const cheerio = require('cheerio')

// 模拟 #content 中的 HTML 内容
const html = `
<div id="content">
    <p>&nbsp;&nbsp;&nbsp;&nbsp;这是第一段内容</p>
    <p>&nbsp;&nbsp;&nbsp;&nbsp;这是第二段内容</p>
    <p>&nbsp;&nbsp;&nbsp;&nbsp;这是第三段内容</p>
</div>
`

console.log('HTML 内容:')
console.log(html)
console.log('\n' + '='.repeat(60))

const $ = cheerio.load(html)
const $content = $('#content')

console.log('\n方法1: 直接使用 .text()')
const text1 = $content.text()
console.log('结果:', text1.replace(/\s+/g, ' ').trim())

console.log('\n方法2: textNodes (当前实现)')
const text2 = $content.contents().filter(function() {
  return this.type === 'text'
}).text().trim()
console.log('结果:', text2)

console.log('\n方法3: textNodes + 手动处理')
const text3 = $content.contents().filter(function() {
  return this.type === 'text'
}).text().trim()
// 处理 HTML 实体
const decoded = text3.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
console.log('结果:', decoded)

console.log('\n方法4: 从 p 标签获取文本')
const text4 = []
$content.find('p').each(function() {
  const t = $(this).text().trim()
  if (t) text4.push(t)
})
console.log('结果:', text4.join(' '))

console.log('\n方法5: 获取所有文本节点（包括空白）')
const textNodes = []
$content.contents().each(function() {
  if (this.type === 'text') {
    const t = $(this).text()
    if (t.trim()) textNodes.push(t.trim())
  }
})
console.log('结果:', textNodes.join(' '))
