# Legado 书源规则核心机制

本文档基于 Legado (阅读) 开源项目及社群教程整理，旨在为开发提供详尽的参考标准。

## 1. 核心概念与数据结构

Legado 通过 **书源 (Book Source)** 定义如何从特定网站提取书籍数据。每个书源是一个 JSON 对象，包含了一系列规则，指导 App 如何执行搜索、获取详情、解析目录和下载正文。

### 1.1 JSON 基础结构

```json
{
  "bookSourceUrl": "https://www.example.com", // [必填] 唯一标识
  "bookSourceName": "示例书源",               // [必填] 名称
  "bookSourceGroup": "分组",
  "loginUrl": "https://www.example.com/login", // 登录地址
  "bookUrlPattern": "https?://www.example.com/book/.*", // 书籍详情页正则(用于识别)
  "header": "{\"User-Agent\": \"Mozilla/5.0...\"}", // 默认请求头
  "searchUrl": "/search?k={{key}}&p={{page}}", // 搜索规则
  "ruleSearch": { ... },   // 搜索结果解析
  "ruleBookInfo": { ... }, // 详情页解析
  "ruleToc": { ... },      // 目录解析
  "ruleContent": { ... }   // 正文解析
}
```

---

## 2. 规则语法详解

Legado 支持多种选择器语法，**默认为增强版 Jsoup CSS 选择器**。

### 2.1 Jsoup CSS (Default)

格式: `类型.名称.位置@获取内容`

- **类型**: `class`, `id`, `tag`, `text`, `children` (所有子标签)。
- **位置**:
  - `0`: 第一个。
  - `-1`: 最后一个。
  - `!0`: 排除第一个。
  - `[1,3]`: 选取第 1 和第 3 个。
  - `[1:5:2]`: 切片选取 (start:end:step)。
- **获取内容 (@后)**:
  - `text`: 纯文本。
  - `html`: HTML 内容。
  - `href`: 链接 (自动补全 absolute URL)。
  - `src`: 图片链接。
  - `ownText`: 自身文本 (不含子元素)。
- **特殊用法**:
  - **正则替换**: `##正则##替换内容` (替换内容为空时第二个##可省略)。
  - **列表倒序**: 在规则最前面加 `-` (如 `-div.list` 表示获取列表后倒序)。
  - **并联/串联**: `||` (或), `&&` (与 - 极少用)。

### 2.2 其他前缀

- `@css:`: 标准 Jsoup CSS 语法 (同默认，但更严格)。
- `@xpath:`: XPath 语法 (如 `//div[@class='content']`)。
- `@json:` / `$.`: JSONPath 语法 (如 `$.data.list[*]`)。
- `@js:` / `<js>... </js>`: JavaScript 代码块。`result` 变量存储上一步结果。

---

## 3. 网络请求 (Url & Headers)

### 3.1 `searchUrl` 动态构建 (GET/POST)

Legado 并没有单独的字段定义 GET 或 POST，而是通过 **URL 字符串本身** 来定义请求方式。

1.  **标准 GET (Default)**:
    直接填写 URL，支持变量替换。
    `https://www.example.com/search.php?key={{key}}`

2.  **标准 POST**:
    使用 `,` 分隔 URL 和 JSON 配置对象。
    `https://www.example.com/search.php,{ "method": "POST", "body": "key={{key}}&type=1" }`

    - **charset**: 指定编码 (如 `gbk`，POST 数据会自动转码)。
    - **body**: 请求体，支持变量。

3.  **变量**:
    - `{{key}}`: 搜索关键词...

- `{{page}}`: 页码 (支持运算 `{{(page-1)*20}}`)。
- `{{page-1==0 ? "": page}}`: 三元表达式处理第一页逻辑。

### 3.2 高级请求格式

如果 URL 字符串无法满足需求，可使用逗号分隔的 JSON 配置：
`url, { "method": "POST", "body": "key={{key}}", "charset": "gbk", "webView": true }`

- `charset`: 强制指定编码 (gbk/utf-8)。
- `webView`: `true` 表示使用隐形浏览器加载 (应对反爬)。
- `headers`: 自定义请求头 (覆盖默认)。
- `proxy`: 代理设置 (`socks5://...`).

---

## 4. 各阶段详细规则

### 4.1 搜索 (`ruleSearch`)

解析搜索结果列表。

- `bookList`: [必填] 选择书籍列表元素 (支持 JSONPath/CSS)。
- `name`: 书名。
- `author`: 作者。
- `kind`: 分类/状态信息。
- `wordCount`: 字数。
- `lastChapter`: 最新章节名称。
- `intro`: 简介。
- `coverUrl`: 封面图片。
- `bookUrl`: 详情页链接。

### 4.2 详情页 (`ruleBookInfo`)

- **`bookInfoInit` (预处理)**: 使用 Regex 或 JS 一次性提取所有信息并返回 JSON 对象。
  - 例: `js: return { name: "...", author: "..." };`
- `tocUrl`: 目录页链接 (若与详情页一致可不填)。
- `canReName`: 布尔值。为 `true` 时优先使用详情页的书名/作者覆盖搜索结果。

### 4.3 目录 (`ruleToc`)

- `chapterList`: [必填] 章节列表选择器 (前缀 `-` 可翻转顺序)。
- `chapterName`: 章节名称。
- `chapterUrl`: 章节链接。
- `isVip`: VIP 章节标识 (结果不为 `null/false/0/""` 时视为 VIP)。
- `nextTocUrl`: 下一页目录链接 (支持数组自动合并)。

### 4.4 正文 (`ruleContent`)

- `content`: [必填] 正文内容选择器。
- `nextContentUrl`: 下一页正文链接 (用于拼接长章节)。
- `replaceRegex`: 正则净化规则 (如 `##本章完.*`).
- **Context 变量**: 在 JS/模板中可访问:
  - `book.name`, `book.author`
  - `chapter.title`, `chapter.index`
  - 例: `##{{book.name}}` 去除文中出现的书名。

---

## 5. 最佳实践建议

1.  **优先使用 JSONPath**: 现在的站点多为前后端分离，直接解析 API 响应 (`$.data`) 比解析 HTML 更稳定且高效。
2.  **善用 WebView**: 遇到强反爬 (Cloudflare) 或动态渲染页面，开启 `webView: true` 往往能“大力出奇迹”，但会牺牲性能。
3.  **正则净化**: 正文体验强依赖于 `replaceRegex`，需仔细编写以去除广告和干扰符。
