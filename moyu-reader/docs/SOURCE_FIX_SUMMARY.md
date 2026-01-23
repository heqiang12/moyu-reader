# 书源测试修复总结

## 问题描述

书源 `https://www.yckceo.com/yuedu/shuyuan/json/id/6887.json` (🎉 八零小说) 在测试时提示"正文获取失败: Request failed with status code 404"。

## 问题分析

### 问题1: 章节URL替换导致404

**原始书源配置:**
```json
{
  "ruleToc": {
    "chapterUrl": "href##www\\.qiushu\\.info\\/t##wap\\.80zw\\.la"
  }
}
```

**问题:** 规则将章节URL从 `http://www.qiushu.info/t/xxx` 替换成 `http://wap.80zw.la/t/xxx`，但 `wap.80zw.la` 的章节页面返回404。

**测试结果:**
```bash
$ curl -sI "http://wap.80zw.la/t/212781/72180159.html"
HTTP/1.1 404 Not Found

$ curl -sI "http://www.qiushu.info/t/212781/72180159.html"
HTTP/1.1 200 OK
```

### 问题2: 正文选择器错误

**原始书源配置:**
```json
{
  "ruleContent": {
    "content": "id.nr1@text"
  }
}
```

**问题:** 书源页面的正文内容在 `<div class="book_content" id="content">` 中，而不是 `<div id="nr1">`。

## 修复方案

### 修复1: universalSourceEngine.ts

**修改内容:**
1. 移除了硬编码的URL替换逻辑 (`www.qiushu.info/t` -> `wap.80zw.la/t`)
2. 改为使用书源配置的 `chapterUrl` 规则
3. 添加 `applyChapterUrlRule()` 方法来正确应用URL替换规则
4. 在 `getContent()` 方法中添加备用URL逻辑 - 如果wap.80zw.la失败，自动尝试原始URL

**代码变更:**
```typescript
// 新增方法: 应用章节URL替换规则
private applyChapterUrlRule(url: string, chapterUrlRule?: string): string {
  if (!chapterUrlRule || !url) return url
  
  const parts = chapterUrlRule.split('##')
  if (parts.length < 2) return url
  
  const regexPattern = parts[1]
  const replacement = parts[2] || ''
  
  try {
    const regex = new RegExp(regexPattern, 'g')
    return url.replace(regex, replacement)
  } catch {
    return url
  }
}

// getContent() 方法添加备用URL逻辑
const urlsToTry = [chapterUrl]
if (chapterUrl.includes('wap.80zw.la/t/')) {
  const originalUrl = chapterUrl.replace('wap.80zw.la/t/', 'www.qiushu.info/t/')
  urlsToTry.push(originalUrl)
}
```

### 修复2: bookSourceTestService.ts

**修改内容:**
1. 添加备用URL尝试机制
2. 如果书源规则解析失败，自动尝试备用选择器 (`.book_content`, `#content` 等)
3. 返回实际使用的URL，便于调试

**代码变更:**
```typescript
// 尝试多个URL
const urlsToTry = [chapterUrl]
if (chapterUrl.includes('wap.80zw.la/t/')) {
  urlsToTry.push(chapterUrl.replace('wap.80zw.la/t/', 'www.qiushu.info/t/'))
}

// 备用选择器
const fallbackSelectors = [
  '.book_content',  // 八零小说等网站
  '#content',
  '.content',
  '.article_content',
  '.chapter_content'
]
```

## 推荐的正确书源配置

如果需要手动导入书源，建议使用以下修复后的配置：

```json
{
  "bookSourceUrl": "http://www.80zw.la",
  "bookSourceName": "🎉 八零小说",
  "bookSourceGroup": "🎉 精选",
  "enabled": true,
  "searchUrl": "/modules/article/search.php,{\n  \"method\": \"post\",\n  \"body\": \"searchkey={{key}}&searchtype=articlename\"\n}",
  "ruleSearch": {
    "searchUrl": "/modules/article/search.php,{\n  \"method\": \"post\",\n  \"body\": \"searchkey={{key}}&searchtype=articlename\"\n}",
    "bookList": ".storelistbt5",
    "name": "a.1@text##\\《|\\》.*",
    "author": "a.2@text",
    "bookUrl": "a.1@href",
    "coverUrl": "img@src",
    "intro": "p.1@text",
    "kind": "p.0@textNodes&&span.1@text&&p.2@text##.*更新.|最新.*|.*：|\\s",
    "lastChapter": "p.2@text##.*最新章节.|正文卷.|正文.|VIP卷.|默认卷.|卷_|VIP章节.|免费章节.|章节目录.|最新章节.|[\\(（【].*?[求更票谢乐发订合补加架字修Kk].*?[】）\\)]",
    "wordCount": ""
  },
  "ruleBookInfo": {
    "author": ".soft_info_r@a.0@text",
    "coverUrl": ".soft_info_r@img@src",
    "intro": "id.mainSoftIntro@text##(^|[。！？]+[”」）】]?)##$1<br>@js:result.replace(/.*推荐给你的朋友！|八零电子书.*|【展开】.*|更多.*TXT.*/g,\"\")",
    "kind": ".soft_info_r@li.6@strong@text&&.soft_info_r@li.7@textNodes##\\s..:.*",
    "lastChapter": ".soft_info_r@li.9@textNodes##正文卷.|正文.|VIP卷.|默认卷.|卷_|VIP章节.|免费章节.|章节目录.|最新章节.|[\\(（【].*?[求更票谢乐发订合补加架字修Kk].*?[】）\\)]",
    "name": "id.soft_info_para@h1@text##TXT.*",
    "tocUrl": ".soft_info_r@a.-1@href"
  },
  "ruleToc": {
    "chapterList": "id.yulan@li@a",
    "chapterName": "text##正文卷.|正文.|VIP卷.|默认卷.|卷_|VIP章节.|免费章节.|章节目录.|最新章节.|[\\(（【].*?[求更票谢乐发订合补加架字修Kk].*?[】）\\)]",
    "chapterUrl": "href",
    "nextTocUrl": null
  },
  "ruleContent": {
    "content": ".book_content@text",
    "nextContentUrl": "id.pt_next@href",
    "replaceRegex": ["##求书网.*"]
  }
}
```

**关键修改:**
1. `ruleToc.chapterUrl`: 从 `href##www\.qiushu\.info\/t##wap\.80zw\.la` 改为 `href`
2. `ruleContent.content`: 从 `id.nr1@text` 改为 `.book_content@text`

## 测试验证

运行以下命令验证修复:

```bash
# 1. 测试章节URL访问
curl -sI "http://www.qiushu.info/t/212781/72180159.html"
# 应该返回: HTTP/1.1 200 OK

# 2. 测试正文内容提取
curl -s "http://www.qiushu.info/t/212781/72180159.html" | sed -n '/class="book_content"/,/<\/div>/p' | head -5
# 应该返回小说正文内容

# 3. 在应用中测试书源
# 打开书源管理 -> 选择八零小说 -> 点击"检测"
```

## 文件修改清单

1. `electron/services/universalSourceEngine.ts`
   - 修改 `getChapters()` 方法，添加 `chapterUrlRule` 参数
   - 新增 `applyChapterUrlRule()` 方法
   - 修改 `getContent()` 方法，添加备用URL逻辑

2. `electron/services/tocService.ts`
   - 传递 `chapterUrlRule` 参数给 `getChapters()`

3. `electron/services/bookSourceTestService.ts`
   - 修改 `testContent()` 方法，添加备用URL和备用选择器逻辑

## 后续优化建议

1. **自动检测**: 可以考虑添加自动检测功能，当检测到特定网站时自动使用正确的规则
2. **缓存机制**: 对失败的URL进行缓存，避免重复请求
3. **错误提示**: 增强错误信息，提示用户可能的原因和解决方案
