# 书源测试流程文档

本文档描述如何测试新接入的书源，包括搜索、目录、章节内容的验证流程。

## 目录

1. [准备工作](#准备工作)
2. [搜索功能测试](#搜索功能测试)
3. [目录获取测试](#目录获取测试)
4. [章节内容测试](#章节内容测试)
5. [常见问题与调试](#常见问题与调试)
6. [书源配置模板](#书源配置模板)

---

## 准备工作

### 1. 启动开发环境

```bash
# 在项目根目录执行
npm run dev
```

### 2. 打开调试日志

搜索日志会写入项目根目录的 `search_debug.log` 文件：

```bash
# 实时查看日志（Windows PowerShell）
Get-Content .\search_debug.log -Wait -Tail 50

# 或使用 tail 命令（WSL/Git Bash）
tail -f search_debug.log
```

### 3. 准备测试数据

| 测试项 | 示例关键词 |
|--------|-----------|
| 书名搜索 | `仙葫`、`斗破苍穹`、`完美世界` |
| 作者搜索 | `忘语`、`辰东`、`耳根` |
| 模糊搜索 | `凡人`、`修仙` |

---

## 搜索功能测试

### 测试步骤

#### 步骤 1：配置书源

在应用中添加新书源，确保以下配置正确：

```json
{
  "bookSourceName": "测试书源",
  "bookSourceUrl": "https://example.com",
  "enabled": true,
  "searchUrl": "https://example.com/search?keyword={{key}}",
  "ruleSearch": {
    "bookList": ".book-list li",
    "name": ".title@text",
    "author": ".author@text",
    "bookUrl": "a@href",
    "coverUrl": "img@src",
    "intro": ".intro@text"
  }
}
```

#### 步骤 2：执行搜索测试

1. 打开应用搜索框
2. 输入测试关键词（如 `仙葫`）
3. 观察返回结果

#### 步骤 3：验证搜索结果

检查以下内容：

| 验证项 | 期望结果 | 实际结果 |
|--------|---------|---------|
| 搜索结果数量 | ≥1 条 | ____ |
| 书名是否正确 | 有实际书名 | ____ |
| 作者是否正确 | 有实际作者名 | ____ |
| 书籍链接 | 有效的 URL | ____ |
| 封面图片 | 可访问的图片 URL | ____ |

### 调试方法

如果搜索失败，检查以下内容：

```bash
# 查看搜索日志
tail -f search_debug.log | grep "书源名称"

# 常见错误模式
[ERROR] Search failed: connect ETIMEDOUT    # 网络超时
[ERROR] Search failed: 404                   # URL 错误
[ERROR] Search failed: parsing failed        # 解析规则错误
```

### 搜索规则配置说明

| 规则字段 | 说明 | 示例值 |
|---------|------|--------|
| `bookList` | 书籍列表容器选择器 | `.book-list li`、`tbody tr` |
| `name` | 书名解析规则 | `.title@text`、`h3@text` |
| `author` | 作者解析规则 | `.author@text`、`td.1@text` |
| `bookUrl` | 书籍详情页链接 | `a@href`、`td a@href` |
| `coverUrl` | 封面图片 URL | `img@src` |
| `intro` | 简介内容 | `.intro@text`、`p@text` |
| `kind` | 分类标签 | `.tag@text` |
| `lastChapter` | 最新章节 | `.last@text` |
| `wordCount` | 字数 | `.count@text` |

### 解析规则语法

支持以下解析格式：

```typescript
// CSS 选择器 + 属性
"selector@text"           // 获取文本内容
"selector@href"           // 获取 href 属性
"selector@src"            // 获取 src 属性
"selector@src,alt"        // 获取 src，若为空则取 alt

// 带索引的选择器（从 0 开始）
"tbody.1@text"            // 第二个 tbody 的文本
"li.0@text"               // 第一个 li 的文本

// JSONPath（适用于 JSON API）
"$.data[*]"               // 获取 data 数组所有元素
"$.data.bookList[*].name" // 嵌套路径
```

---

## 目录获取测试

### 测试步骤

#### 步骤 1：进入书籍详情页

从搜索结果点击一本书籍，进入详情页。

#### 步骤 2：观察目录加载

| 检查项 | 期望结果 | 实际结果 |
|--------|---------|---------|
| 目录列表是否显示 | 章节列表可见 | ____ |
| 章节数量 | ≥10 章（大部分小说） | ____ |
| 章节标题 | 正常的中文标题 | ____ |
| 章节链接 | 有效的 URL | ____ |

#### 步骤 3：验证目录规则

确保书源的 `ruleToc` 配置正确：

```json
{
  "ruleToc": {
    "chapterList": "#yulan li a",
    "chapterName": "a@text",
    "chapterUrl": "a@href"
  }
}
```

### 调试方法

```bash
# 在浏览器中打开书籍详情页
# 打开开发者工具（F12）

# 尝试在 Console 中测试选择器
document.querySelectorAll('#yulan li a').length  // 应返回章节数量
document.querySelector('#yulan li a').innerText   // 应返回第一章标题
```

### 目录规则配置说明

| 规则字段 | 说明 | 示例值 |
|---------|------|--------|
| `chapterList` | 章节列表容器选择器 | `#yulan li a`、`ul.chapter-list a` |
| `chapterName` | 章节标题解析规则 | `a@text`、`.title@text` |
| `chapterUrl` | 章节内容页链接 | `a@href` |

### 自动探测选择器

如果 `chapterList` 配置不正确，系统会自动尝试以下选择器：

```typescript
const autoSelectors = [
  '#yulan li a',      // 八零小说等
  '#yulan a',         // 部分网站
  '.chapterlist a',   // 通用章节列表
  '.mlfy_list a',     // 起点等
  'ul.chapterlist a', // 通用
  'li a[href*="/t/"]' // 章节链接包含 /t/
]
```

日志中会显示自动探测结果：
```
[书源名称] Auto-detected selector: #yulan li a (1597 items)
```

---

## 章节内容测试

### 测试步骤

#### 步骤 1：点击章节阅读

从目录列表点击任意章节进入阅读页面。

#### 步骤 2：验证内容显示

| 检查项 | 期望结果 | 实际结果 |
|--------|---------|---------|
| 正文内容 | 有实际小说内容 | ____ |
| 章节标题 | 正确的标题 | ____ |
| 下一章按钮 | 可正常点击跳转 | ____ |
| 分页/上一章 | 功能正常 | ____ |

#### 步骤 3：检查内容清洗

正文应该：
- ✅ 去除广告内容
- ✅ 去除空白行
- ✅ 去除"请收藏"等干扰文字

### 调试方法

```bash
# 在浏览器开发者工具中检查
document.querySelector('#nr1').innerText.length  // 内容长度
document.querySelector('#nr1').innerText.slice(0, 100)  // 前 100 字
```

### 内容规则配置

```json
{
  "ruleContent": {
    "content": "#nr1",
    "nextChapterUrl": "#pt_next a@href"
  }
}
```

### 支持的内容选择器

系统会自动尝试以下选择器：

```typescript
const contentSelectors = [
  '#nr1',           // 八零小说等
  '#content',       // 通用
  '.content',       // 通用
  '.nr1',           // 部分网站
  '.novelContent',  // 部分网站
  '#textbox'        // 部分网站
]
```

---

## 常见问题与调试

### 问题 1：搜索返回空结果

**可能原因：**
- ❌ `bookList` 选择器错误
- ❌ `name` 或 `bookUrl` 规则错误
- ❌ 网站返回 404 或 403
- ❌ 编码问题（非 UTF-8）

**排查步骤：**

```bash
# 1. 直接访问搜索 URL
curl "https://example.com/search?keyword=仙葫"

# 2. 检查返回内容类型
# 看是 HTML 还是 JSON

# 3. 在浏览器中测试选择器
document.querySelectorAll('.book-list li').length
```

### 问题 2：章节列表为空

**可能原因：**
- ❌ `chapterList` 选择器错误
- ❌ 书籍详情页是下载页，不是目录页
- ❌ 需要先获取书籍 ID，再请求目录页

**排查步骤：**

```bash
# 1. 检查书籍 URL 是否正确
# 八零小说的书籍 URL 可能指向下载页，需要找到目录页

# 2. 常见目录页 URL 模式
/txtml_{id}.html      # 八零小说格式
/catalog_{id}.html    // 通用格式
/book/{id}/catalog   // RESTful 格式
```

### 问题 3：章节内容读取失败

**可能原因：**
- ❌ `content` 选择器错误
- ❌ 内容需要登录/Cookie
- ❌ 章节 URL 格式需要转换

**排查步骤：**

```bash
# 1. 检查章节页面是否有内容
curl "https://example.com/t/123/456.html" | head -100

# 2. 检查是否需要 Referer 或 Cookie
# 某些网站需要设置请求头

# 3. 检查是否有反爬机制
# User-Agent、验证码等
```

### 问题 4：POST 请求失败

**搜索使用 POST 方法时的配置：**

```json
{
  "searchUrl": "https://example.com/search",
  "ruleSearch": {
    "method": "POST",
    "body": "keyword={{key}}",
    "bookList": ".result li",
    ...
  }
}
```

**注意：** 当前版本的 `searchUrl` 需要在 URL 中包含查询参数，或在 `ruleSearch` 中指定 `method` 和 `body`。

### 问题 5：编码问题（GBK）

如果网站使用 GBK 编码，当前版本需要额外处理：

```typescript
// 在 universalSourceEngine.ts 中添加编码检测
private async request(url: string, options: RequestOptions = {}): Promise<string> {
  // ... 现有代码

  // 添加 GBK 支持
  const charset = this.detectCharset(data)
  if (charset.toLowerCase() === 'gbk') {
    const iconv = await import('iconv-lite')
    data = iconv.decode(Buffer.from(data), 'gbk')
  }

  return data
}
```

---

## 书源配置模板

### 模板 1：HTML 书源（CSS 选择器）

```json
{
  "bookSourceName": "示例书源",
  "bookSourceUrl": "https://www.example.com",
  "enabled": true,
  "searchUrl": "https://www.example.com/search?q={{key}}",
  "ruleSearch": {
    "bookList": ".book-list > li",
    "name": ".book-title@text",
    "author": ".author@text",
    "bookUrl": ".book-info a@href",
    "coverUrl": ".cover img@src",
    "intro": ".desc@text"
  },
  "ruleToc": {
    "chapterList": "#chapter-list li a",
    "chapterName": "a@text",
    "chapterUrl": "a@href"
  }
}
```

### 模板 2：JSON API 书源

```json
{
  "bookSourceName": "示例 API 书源",
  "bookSourceUrl": "https://api.example.com",
  "enabled": true,
  "searchUrl": "https://api.example.com/search?q={{key}}",
  "ruleSearch": {
    "bookList": "$.data.list",
    "name": "$.book_name",
    "author": "$.author",
    "bookUrl": "$.book_id",
    "coverUrl": "$.cover",
    "intro": "$.description"
  },
  "ruleToc": {
    "chapterList": "$.data.chapters[*]",
    "chapterName": "$.title",
    "chapterUrl": "$.url"
  }
}
```

### 模板 3：POST 搜索书源

```json
{
  "bookSourceName": "示例 POST 书源",
  "bookSourceUrl": "https://www.example.com",
  "enabled": true,
  "searchUrl": "https://www.example.com/search",
  "ruleSearch": {
    "bookList": ".results .book-item",
    "name": ".title@text",
    "author": ".author@text",
    "bookUrl": "a@href"
  }
}
```

---

## 测试清单

在提交书源配置前，请确认以下项目均已测试通过：

### 搜索功能
- [ ] 使用常用书名搜索，返回 ≥1 条结果
- [ ] 书名、作者信息正确
- [ ] 书籍链接可正常访问
- [ ] 封面图片可正常显示

### 目录功能
- [ ] 目录列表正常显示
- [ ] 章节数量合理（≥10 章）
- [ ] 章节标题清晰
- [ ] 章节链接有效

### 阅读功能
- [ ] 正文内容正常显示
- [ ] 章节标题正确
- [ ] 下一章/上一章导航正常
- [ ] 无明显广告或干扰内容

### 边界测试
- [ ] 搜索特殊字符（如 `&`、`?`）
- [ ] 搜索结果为 0 的情况
- [ ] 网络超时处理
- [ ] 多次点击目录不崩溃

---

## 日志分析

### 日志文件位置

```
项目根目录/search_debug.log
```

### 日志格式

```
[2024-01-22T10:30:00.000Z] [书源名称] 开始搜索
[2024-01-22T10:30:00.100Z] [书源名称] 使用 UniversalSourceEngine
[2024-01-22T10:30:00.500Z] [书源名称] 找到 5 本书
[2024-01-22T10:30:00.600Z] [书源名称] 完成：5 条有效结果
```

### 快速过滤

```bash
# 只显示某个书源的日志
grep "书源名称" search_debug.log

# 显示错误日志
grep "ERROR" search_debug.log

# 显示某次搜索的所有日志
grep "搜索关键词" search_debug.log
```

---

## 下一步

完成书源测试后：

1. **提交配置**：将书源配置添加到系统
2. **更新文档**：在 README.md 中添加书源说明
3. **监控反馈**：收集用户使用反馈，持续优化

---

## 附录：支持的规则语法

### CSS 选择器

| 语法 | 说明 | 示例 |
|------|------|------|
| `element` | 标签选择器 | `div` |
| `.class` | 类选择器 | `.book-list` |
| `#id` | ID 选择器 | `#chapter-list` |
| `[attr]` | 属性选择器 | `a[href]` |
| `element.class` | 组合选择器 | `li.book-item` |
| `parent child` | 后代选择器 | `.book-list li` |
| `parent > child` | 子元素选择器 | `.book-list > li` |

### 属性获取

| 语法 | 说明 | 示例 |
|------|------|------|
| `@text` | 获取文本内容 | `h3@text` |
| `@href` | 获取链接地址 | `a@href` |
| `@src` | 获取图片地址 | `img@src` |
| `@alt` | 获取 alt 属性 | `img@alt` |

### 索引

| 语法 | 说明 | 示例 |
|------|------|------|
| `element.N` | 第 N 个元素（从 0 开始） | `li.0` |
| `tbody.1` | 第二个 tbody | `tbody.1` |

### JSONPath

| 语法 | 说明 | 示例 |
|------|------|------|
| `$.data` | 根节点 | `$.data` |
| `$.data.items[*]` | 数组所有元素 | `$.data.items[*]` |
| `$.data[?(@.id)]` | 过滤有 id 的项 | `$.data[?(@.visible)]` |
