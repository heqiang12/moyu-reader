# 书源测试流程文档

## 概述

本文档描述了完整的书源测试流程，用于验证书源的搜索、目录获取、正文获取和下一章功能。

## 测试流程

### 1. 测试搜索功能

**目的**: 验证书源能否正常搜索书籍

**测试步骤**:
1. 检查书源是否配置了搜索规则 (`ruleSearch`)
2. 使用测试关键词（默认"修真"）发起搜索请求
3. 解析搜索结果，验证结果格式

**验证标准**:
- ✅ 书源有有效的搜索规则
- ✅ 搜索请求成功发送
- ✅ 解析出至少 1 本书籍
- ✅ 每本书都有有效的 `name` 和 `bookUrl`

**失败原因**:
- ❌ 缺少搜索规则配置
- ❌ 搜索请求超时或失败
- ❌ 搜索结果解析失败
- ❌ 搜索结果为空

---

### 2. 测试目录获取

**目的**: 验证书源能否正常获取书籍目录

**测试步骤**:
1. 使用搜索结果中的第一本书的 URL
2. 获取书籍详情页或目录页
3. 解析章节列表

**验证标准**:
- ✅ 书源有有效的目录规则 (`ruleToc`)
- ✅ 成功获取目录页内容
- ✅ 解析出至少 10 章（部分书源章节较少）
- ✅ 每章都有有效的 `title` 和 `url`

**失败原因**:
- ❌ 缺少目录规则配置
- ❌ 目录页访问失败
- ❌ 章节列表解析失败
- ❌ 章节数量过少

---

### 3. 测试正文获取

**目的**: 验证书源能否正常获取章节正文

**测试步骤**:
1. 使用目录中的第一章 URL
2. 获取章节页面
3. 解析正文内容
4. 应用净化规则

**验证标准**:
- ✅ 书源有有效的正文规则 (`ruleContent.content`)
- ✅ 成功获取章节页面
- ✅ 正文内容长度 ≥ 50 字符
- ✅ 标题正确解析

**失败原因**:
- ❌ 缺少正文规则配置
- ❌ 章节页面访问失败
- ❌ 正文内容为空
- ❌ 正文内容过短（可能解析了广告或无关内容）

---

### 4. 测试下一章功能（可选）

**目的**: 验证下一章链接是否有效

**测试步骤**:
1. 检查是否配置了下一章规则 (`ruleContent.nextContentUrl`)
2. 从当前章节页面提取下一章链接
3. 尝试访问下一章
4. 验证下一章内容有效

**验证标准**:
- ✅ 下一章链接存在且有效
- ✅ 下一章内容长度 ≥ 50 字符

**失败原因**:
- ❌ 未配置下一章规则
- ❌ 下一章链接提取失败
- ❌ 下一章内容无效

---

## 测试配置

### 默认测试配置

```typescript
const DEFAULT_SEARCH_CONFIG = {
  keyword: '修真',           // 测试关键词
  expectedMinResults: 1      // 最少期望结果数
}

const DEFAULT_CONTENT_CONFIG = {
  minContentLength: 50,      // 正文最小长度
  validateNextChapter: true  // 是否验证下一章
}
```

### 自定义测试配置

```typescript
// 使用自定义关键词测试搜索
await testService.testSource(source, {
  keyword: '斗破苍穹',
  expectedMinResults: 1
})

// 跳过下一章验证
await testService.testSource(source, 
  DEFAULT_SEARCH_CONFIG,
  {
    minContentLength: 100,
    validateNextChapter: false  // 只测试前三项
  }
)
```

---

## API 使用

### 测试单个书源

```typescript
import { bookSourceTestService } from './services/bookSourceTestService'

const result = await bookSourceTestService.testSource(source)

if (result.success) {
  console.log('所有测试通过!')
  console.log(`搜索: ${result.tests.search.data.resultCount} 本书`)
  console.log(`目录: ${result.tests.toc.data.totalChapters} 章`)
  console.log(`正文: ${result.tests.content.data.contentLength} 字符`)
} else {
  console.error(`测试失败: ${result.error}`)
  console.error(`失败步骤: ${Object.entries(result.tests).find(([, t]) => !t.passed)?.[0]}`)
}
```

### 获取详细测试数据

```typescript
// 搜索结果详情
result.tests.search.data.sampleResults

// 目录详情
result.tests.toc.data.sampleChapters

// 正文详情
result.tests.content.data.preview

// 下一章详情
result.tests.nextChapter.data
```

---

## 兼容性说明

本测试流程设计为兼容多种书源格式：

### 支持的搜索 URL 格式

```json
// 格式1: 简单 GET 请求
"searchUrl": "/search?q={{key}}"

// 格式2: 带参数的 POST 请求（Legado 格式）
"searchUrl": "/search.php,{\n  \"method\": \"post\",\n  \"body\": \"key={{key}}\"\n}"
```

### 支持的解析规则类型

| 类型 | 示例 | 说明 |
|------|------|------|
| CSS 选择器 | `.book-list li` | 标准 CSS 选择器 |
| Legado 格式 | `a.1@text@href` | 带属性和索引的简写 |
| JSONPath | `$.data.bookList` | JSON 数据查询 |
| XPath | `//div[@class="list"]//a` | XML 路径查询 |
| 正则表达式 | `/<a[^>]*>([^<]+)<\/a>/g` | 文本匹配 |

### 支持的编码

- UTF-8（默认）
- GBK/GB2312（自动检测）
- 其他常见编码（通过 meta 标签检测）

---

## 故障排查

### 常见问题

#### 1. 搜索无结果

**可能原因**:
- 搜索关键词过于特殊
- 书源网站结构变化
- 网络连接问题

**排查步骤**:
1. 手动访问书源网站测试搜索功能
2. 检查搜索 URL 格式是否正确
3. 查看浏览器控制台是否有错误

#### 2. 目录解析失败

**可能原因**:
- 目录规则选择器不正确
- 书源网站使用了 JavaScript 渲染
- 目录页需要登录

**排查步骤**:
1. 访问书籍详情页查看实际 HTML 结构
2. 调整 `ruleToc.chapterList` 选择器
3. 尝试使用 XPath 或正则表达式

#### 3. 正文内容异常

**可能原因**:
- 正文规则选择器包含广告或无关内容
- 章节内容被压缩或加密
- 需要特殊的解码处理

**排查步骤**:
1. 查看获取到的原始 HTML
2. 调整 `ruleContent.content` 选择器
3. 配置 `ruleContent.replaceRegex` 净化规则

---

## 测试报告示例

```json
{
  "success": true,
  "sourceId": "http://www.80zw.la",
  "sourceName": "🎉 八零小说",
  "duration": 12500,
  "tests": {
    "search": {
      "passed": true,
      "duration": 3200,
      "data": {
        "resultCount": 15,
        "bookName": "凡人修仙传",
        "sampleResults": [
          { "name": "凡人修仙传", "author": "忘语", "url": "..." }
        ]
      }
    },
    "toc": {
      "passed": true,
      "duration": 4500,
      "data": {
        "totalChapters": 1500,
        "chapterName": "第一章 灰色奇遇",
        "sampleChapters": [
          { "index": 0, "title": "第一章 灰色奇遇", "url": "..." }
        ]
      }
    },
    "content": {
      "passed": true,
      "duration": 2800,
      "data": {
        "contentLength": 5234,
        "title": "第一章 灰色奇遇",
        "preview": "..."
      }
    },
    "nextChapter": {
      "passed": true,
      "duration": 2000,
      "data": {
        "nextTitle": "第二章 空间节点",
        "contentLength": 4892
      }
    }
  }
}
```

---

## 性能考虑

### 超时设置

| 步骤 | 默认超时 | 可配置 |
|------|----------|--------|
| 搜索请求 | 6 秒 | ✅ |
| 目录请求 | 10 秒 | ✅ |
| 正文请求 | 10 秒 | ✅ |
| 下一章请求 | 10 秒 | ✅ |
| 全局超时 | 45 秒 | ❌ |

### 重试机制

- 搜索请求自动重试 2 次
- 其他请求不自动重试（防止重复请求）
- 可通过配置调整重试次数

---

## 扩展测试

### 添加自定义测试步骤

```typescript
class CustomTestService extends BookSourceTestService {
  async testCustomFeature(source: BookSource): Promise<TestStepResult> {
    // 自定义测试逻辑
    return { passed: true, duration: 100 }
  }
  
  async testWithCustomConfig(
    source: BookSource,
    config: { timeout: number; retries: number }
  ): Promise<SourceTestResult> {
    // 自定义配置测试
    return super.testSource(source, config)
  }
}
```

### 批量测试

```typescript
async function batchTestSources(sources: BookSource[]): Promise<SourceTestResult[]> {
  const results: SourceTestResult[] = []
  
  for (const source of sources) {
    const result = await bookSourceTestService.testSource(source)
    results.push(result)
    
    // 打印进度
    console.log(`[${results.length}/${sources.length}] ${source.bookSourceName}: ${result.success ? '✅' : '❌'}`)
  }
  
  return results
}
```
