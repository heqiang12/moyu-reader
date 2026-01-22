/**
 * 书源结构分析脚本
 * 检查书源的实际数据结构
 */

import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'

const configPath = path.join(os.homedir(), 'AppData/Roaming/moyu-reader/config.json')
const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'))
const sources = config.sources || []

console.log('========================================')
console.log('书源结构分析')
console.log('========================================\n')

console.log(`总书源数: ${sources.length}\n`)

if (sources.length === 0) {
  console.log('没有书源！')
  process.exit(0)
}

// 检查第一个书源的完整结构
console.log('第一个书源的完整结构：')
console.log(JSON.stringify(sources[0], null, 2))

console.log('\n========================================')
console.log('书源结构模式分析')
console.log('========================================\n')

// 统计不同字段的存在情况
const fieldStats: Record<string, number> = {}

sources.forEach(s => {
  const keys = Object.keys(s)
  keys.forEach(k => {
    fieldStats[k] = (fieldStats[k] || 0) + 1
  })
})

console.log('字段出现频率：')
Object.entries(fieldStats)
  .sort((a, b) => b[1] - a[1])
  .forEach(([field, count]) => {
    const percentage = ((count / sources.length) * 100).toFixed(1)
    console.log(`  ${field}: ${count}/${sources.length} (${percentage}%)`)
  })

console.log('\n========================================')
console.log('ruleSearch 字段检查')
console.log('========================================\n')

const withRuleSearch = sources.filter(s => s.ruleSearch)
const withSearchUrl = sources.filter(s => s.searchUrl)
const withRuleSearchSearchUrl = sources.filter(s => s.ruleSearch?.searchUrl)

console.log(`有 ruleSearch 字段的书源: ${withRuleSearch.length}`)
console.log(`有 searchUrl 字段的书源: ${withSearchUrl.length}`)
console.log(`有 ruleSearch.searchUrl 的书源: ${withRuleSearchSearchUrl.length}\n`)

if (withSearchUrl.length > 0 && withRuleSearch.length === 0) {
  console.log('⚠️  发现问题：书源使用顶层 searchUrl，而不是 ruleSearch.searchUrl！\n')

  console.log('前 5 个有 searchUrl 的书源：')
  withSearchUrl.slice(0, 5).forEach((s, i) => {
    console.log(`  ${i+1}. ${s.bookSourceName}`)
    console.log(`     searchUrl: ${s.searchUrl?.substring(0, 100)}...`)
    console.log(`     ruleSearch: ${s.ruleSearch ? '存在' : '不存在'}`)
    if (s.ruleSearch) {
      console.log(`     ruleSearch.searchUrl: ${s.ruleSearch.searchUrl || 'undefined'}`)
    }
    console.log('')
  })
}

if (withRuleSearch.length > 0) {
  console.log('前 3 个有 ruleSearch 的书源结构：')
  withRuleSearch.slice(0, 3).forEach((s, i) => {
    console.log(`\n${i+1}. ${s.bookSourceName}`)
    console.log('   ruleSearch 结构：')
    console.log(JSON.stringify(s.ruleSearch, null, 2).split('\n').map(l => '   ' + l).join('\n'))
  })
}
