// 检查书源规则格式
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'

const configPath = path.join(os.homedir(), 'AppData/Roaming/moyu-reader/config.json')
const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'))

// 找到神话之后书源
const source = config.sources.find((s: any) => s.bookSourceName?.includes('神话'))

if (source) {
  console.log('=== 书源信息 ===')
  console.log('名称:', source.bookSourceName)
  console.log('URL:', source.bookSourceUrl)
  console.log('baseUrl:', source.baseUrl)
  console.log('searchUrl:', source.searchUrl)
  
  console.log('\n=== 搜索规则 (ruleSearch) ===')
  console.log(JSON.stringify(source.ruleSearch, null, 2))
} else {
  console.log('未找到匹配书源')
  
  // 打印第一个有效的书源作为参考
  const validSource = config.sources.find((s: any) => s.enabled && s.ruleSearch && !s.searchUrl?.startsWith('@js'))
  if (validSource) {
    console.log('\n=== 第一个有效书源 ===')
    console.log('名称:', validSource.bookSourceName)
    console.log('searchUrl:', validSource.searchUrl)
    console.log('ruleSearch:', JSON.stringify(validSource.ruleSearch, null, 2))
  }
}
