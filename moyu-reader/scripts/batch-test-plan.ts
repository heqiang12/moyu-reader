/**
 * 书源批量测试计划和配置
 * 
 * 从 https://www.yckceo.com/yuedu/shuyuans/json/id/1015.json 获取的书源
 * 按分组分类，每个类型选择代表性书源进行测试
 */

import type { BookSource } from '../../core/types'

// ==================== 书源列表（按分组分类） ====================

export const BOOK_SOURCES_BY_GROUP: Record<string, BookSourcePreview[]> = {
  "🎉 精选": [
    { name: "🎉 八零小说", url: "http://www.80zw.la", tested: false },
    { name: "🎉 八一中文", url: "http://www.zwduxs.com", tested: false },
    { name: "🎉 必去小说", url: "http://www.ibiquw.info", tested: false },
    { name: "🎉 达文小说", url: "http://www.dawensk.com", tested: false },
    { name: "🎉 当阅读网", url: "https://www.dangyuedu.com", tested: false },
    { name: "🎉 独步小说", url: "https://www.dbxsd.com", tested: false },
    { name: "🎉 多多书院", url: "https://www.txtduo.com", tested: false },
    { name: "🎉 饿狼小说", url: "http://m.elkoparts.net", tested: false },
    { name: "🎉 歌书小说", url: "http://m.gashuw.com", tested: false },
    { name: "🎉 狗狗书籍", url: "http://www.qiushu.info", tested: false },
    { name: "🎉 黄易小说", url: "http://m.xhytd.com", tested: false },
    { name: "🎉 精华书阁", url: "https://m.babahome.net", tested: false },
  ],
  "优质书源": [
    { name: "书旗小说", url: "https://www.shuqi.cc", tested: false },
    { name: "笔趣阁", url: "https://www.biqigex.com", tested: false },
    { name: "起点中文", url: "https://www.qidian.com", tested: false },
  ],
  "其他": [
    // 更多分组...
  ]
}

interface BookSourcePreview {
  name: string
  url: string
  tested: boolean
  lastTestResult?: TestResult
}

interface TestResult {
  search: boolean
  toc: boolean
  content: boolean
  nextChapter: boolean
  error?: string
}

// ==================== 测试优先级 ====================

export const TEST_PRIORITY = [
  // 第一优先级：精选书源（最多样化）
  "🎉 精选",
  // 第二优先级：优质书源
  "优质书源",
  // 第三优先级：其他分组
  "其他"
]

// ==================== 测试配置 ====================

export const TEST_CONFIG = {
  // 搜索测试
  search: {
    keyword: "凡人修仙传",
    timeout: 10000,
    minResults: 1
  },
  
  // 目录测试
  toc: {
    timeout: 15000,
    minChapters: 10
  },
  
  // 正文测试
  content: {
    timeout: 15000,
    minContentLength: 100,
    tryBackupUrls: true
  },
  
  // 下一章测试
  nextChapter: {
    timeout: 15000,
    validate: true
  },
  
  // 全局超时
  globalTimeout: 60000
}

// ==================== 常见问题模式 ====================

export const COMMON_PATTERNS = {
  // 章节URL需要转换的网站
  urlConversion: [
    { from: /wap\.\w+\.la\/t\//, to: 'www.qiushu.info/t/' },
  ],
  
  // 正文选择器模式
  contentSelectors: [
    '#content',
    '.book_content',
    '.content',
    '.article_content',
    '#nr1',
    '.novelContent',
    'id.content@textNodes',
    'id.chaptercontent@textNodes'
  ],
  
  // 编码问题
  encodings: ['utf-8', 'gbk', 'gb2312']
}

// ==================== 修复策略 ====================

export const FIX_STRATEGIES = {
  // 策略1: 备用URL
  backupUrl: {
    enabled: true,
    patterns: [
      { pattern: /wap\.\w+\.la\/t\//, replacement: 'www.qiushu.info/t/' },
      { pattern: /m\.\w+\.com\/t\//, replacement: 'www.$1.com/t/' }
    ]
  },
  
  // 策略2: 备用选择器
  backupSelector: {
    enabled: true,
    fallbackSelectors: [
      '.book_content',
      '#content',
      '.content',
      '.article_content',
      '.chapter_content',
      'id.content',
      'id.chaptercontent'
    ]
  },
  
  // 策略3: 超时重试
  retry: {
    enabled: true,
    maxRetries: 2,
    delay: 1000
  }
}

// ==================== 批量测试执行计划 ====================

export const BATCH_TEST_PLAN = {
  // 每批测试的书源数量
  batchSize: 3,
  
  // 批次间隔（避免请求过快）
  batchInterval: 2000,
  
  // 失败重试次数
  maxRetries: 2,
  
  // 跳过条件
  skipConditions: [
    { reason: "URL无法访问", check: (source: BookSourcePreview) => !source.url.startsWith('http') },
    { reason: "已测试通过", check: (source: BookSourcePreview) => source.tested && source.lastTestResult?.content }
  ],
  
  // 测试顺序
  testOrder: [
    { step: 1, name: "搜索测试", required: true },
    { step: 2, name: "目录测试", required: true },
    { step: 3, name: "正文测试", required: true },
    { step: 4, name: "下一章测试", required: false }
  ]
}

// ==================== 导出函数 ====================

/**
 * 获取待测试的书源列表（按优先级排序）
 */
export function getSourcesToTest(): BookSourcePreview[] {
  const result: BookSourcePreview[] = []
  
  for (const group of TEST_PRIORITY) {
    const sources = BOOK_SOURCES_BY_GROUP[group] || []
    for (const source of sources) {
      if (!source.tested) {
        result.push(source)
      }
    }
  }
  
  return result
}

/**
 * 获取测试状态统计
 */
export function getTestStats(): TestStats {
  let total = 0
  let passed = 0
  let failed = 0
  let pending = 0
  
  for (const sources of Object.values(BOOK_SOURCES_BY_GROUP)) {
    for (const source of sources) {
      total++
      if (source.tested) {
        if (source.lastTestResult?.content) {
          passed++
        } else {
          failed++
        }
      } else {
        pending++
      }
    }
  }
  
  return { total, passed, failed, pending }
}

interface TestStats {
  total: number
  passed: number
  failed: number
  pending: number
}

/**
 * 更新书源测试状态
 */
export function updateSourceTestStatus(name: string, result: TestResult): void {
  for (const sources of Object.values(BOOK_SOURCES_BY_GROUP)) {
    const source = sources.find(s => s.name === name)
    if (source) {
      source.tested = true
      source.lastTestResult = result
      break
    }
  }
}

/**
 * 生成测试报告
 */
export function generateTestReport(): string {
  const stats = getTestStats()
  const lines: string[] = []
  
  lines.push('# 书源测试报告')
  lines.push('')
  lines.push('## 统计')
  lines.push(`- 总数: ${stats.total}`)
  lines.push(`- 通过: ${stats.passed}`)
  lines.push(`- 失败: ${stats.failed}`)
  lines.push(`- 待测试: ${stats.pending}`)
  lines.push('')
  
  for (const [group, sources] of Object.entries(BOOK_SOURCES_BY_GROUP)) {
    lines.push(`## ${group}`)
    lines.push('')
    
    for (const source of sources) {
      const status = source.tested 
        ? (source.lastTestResult?.content ? '✅' : '❌')
        : '⏳'
      const details = source.lastTestResult 
        ? `搜索:${source.lastTestResult.search?'✅':'❌'} 目录:${source.lastTestResult.toc?'✅':'❌'} 正文:${source.lastTestResult.content?'✅':'❌'}`
        : ''
      lines.push(`- ${status} ${source.name} ${details}`)
    }
    lines.push('')
  }
  
  return lines.join('\n')
}
