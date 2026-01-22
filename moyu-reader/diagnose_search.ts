
import { SearchService } from './electron/services/searchService'
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'

// Hack: Modify SearchService to log to console instead of file for this script, 
// OR just rely on the fact that it logs to file AND console.
// It uses `logToFile` which does console.log.

async function runDiagnosis() {
  console.log('=== STARTING AUTOMATED DIAGNOSIS ===')
  
  // 1. Locate config
  const configPath = path.join(os.homedir(), 'AppData/Roaming/moyu-reader/config.json')
  console.log(`Reading config from: ${configPath}`)
  
  if (!fs.existsSync(configPath)) {
    console.error('Config file not found!')
    return
  }

  const configContent = fs.readFileSync(configPath, 'utf-8')
  let config
  try {
    config = JSON.parse(configContent)
  } catch (e) {
    console.error('Failed to parse config.json')
    return
  }

  const sources = config.sources || []
  const enabledSources = sources.filter((s: any) => s.enabled && s.ruleSearch)
  console.log(`Total sources: ${sources.length}`)
  console.log(`Enabled & Valid Search sources: ${enabledSources.length}`)

  if (enabledSources.length === 0) {
    console.error('No enabled sources with search rules found.')
    return
  }

  // 2. Pick a few sources to test
  // Try to find a popular one, or just the first few
  const testSources = enabledSources.slice(0, 3)
  console.log(`Testing first ${testSources.length} sources: ${testSources.map((s: any) => s.bookSourceName).join(', ')}`)

  const service = new SearchService()
  
  // Mock httpClient if needed? No, use real one.

  const keyword = '龙' // Common keyword
  console.log(`Searching for keyword: "${keyword}"`)

  for (const source of testSources) {
    console.log(`\n--- Testing Source: ${source.bookSourceName} ---`)
    const start = Date.now()
    try {
      const results = await service.searchOne(keyword, source)
      const duration = Date.now() - start
      console.log(`Result: Found ${results.length} items in ${duration}ms`)
      if (results.length > 0) {
        console.log('First match:', results[0].name, results[0].author)
      } else {
        console.log('Partial warning: Source returned 0 results (might be network, parse, or no match)')
      }
    } catch (e: any) {
      console.error(`ERROR testing source ${source.bookSourceName}:`, e.message)
    }
  }

  console.log('\n=== DIAGNOSIS COMPLETE ===')
}

runDiagnosis().catch(e => console.error('Fatal Script Error:', e))
