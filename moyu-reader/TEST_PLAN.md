# 书源测试完整计划 v2.0

## 问题分析

### 发现的问题

1. **预置书源配置可能与原始 JSON 不完全一致**
   - 原始 JSON: `bookSourceUrl: "http://www.qiushu.info"`
   - 预置配置: `bookSourceUrl: 'http://www.qiushu.info'`
   - 某些配置项可能有细微差异

2. **parseList 方法的选择器解析**
   - 规则 `.read_list@li` 的解析可能有问题
   - 需要 验证 cheerio 选择器是否正确

3. **可能的缓存问题**
   - electron-store 可能缓存了旧的书源数据
   - 预置书源可能没有正确合并到用户书源列表

---

## 测试步骤（详细版）

### 步骤 1: 验证预置书源配置

```bash
# 检查配置文件是否包含所有必需字段
cd "D:\mywork\moyu-yuedu\moyu-reader"
type "core\presetSources\dogshu.ts" | findstr "bookSourceUrl searchUrl ruleSearch ruleToc ruleContent replaceRegex"
```

**检查项**:
- [ ] `bookSourceUrl` 存在且正确
- [ ] `searchUrl` 包含正确的 URL 和请求配置
- [ ] `ruleSearch` 包含 `bookList`, `name`, `author`, `bookUrl`, `lastChapter`
- [ ] `ruleToc` 包含 `chapterList`, `chapterName`, `chapterUrl`
- [ ] `ruleContent` 包含 `content`
- [ ] `ruleContent.replaceRegex` 包含 `&nbsp;` 清理规则

---

### 步骤 2: 运行单元测试

```bash
# 使用 tsx 运行测试脚本
cd "D:\mywork\moyu-yuedu\moyu-reader"
npx tsx scripts/test-dogshu-source.ts
```

**预期结果**:
- ✅ 搜索: 通过
- ✅ 目录: 通过
- ✅ 正文: 通过

**如果失败**，记录：
- 失败的步骤（搜索/目录/正文）
- 错误信息
- 日志中的相关警告

---

### 步骤 3: 清除应用缓存

```bash
# 运行缓存清理脚本
scripts\clear-cache.bat
```

**或手动清理**:
```powershell
# Windows PowerShell
Remove-Item -Recurse -Force "$env:APPDATA\moyu-reader"
```

**验证缓存已清除**:
- [ ] 配置目录已删除
- [ ] 备份目录已创建（如果选择了备份）

---

### 步骤 4: 重新启动应用

```bash
# 完全关闭当前应用（Ctrl+C 或关闭窗口）
# 重新启动
npm run dev
```

---

### 步骤 5: 应用内测试

1. 打开开发者工具（Ctrl+Shift+I）
2. 切换到 Console 标签
3. 打开"书源管理"页面
4. 找到"🎉 狗狗书籍"
5. 点击"检测"按钮
6. 记录每个测试步骤的结果和任何错误

**在开发者工具中查看**:
- 预置书源是否被加载（查找 `GET_SOURCES` 相关日志）
- 书源配置是否正确（查找 `isPreset` 标记）
- 检测过程中的错误信息
- 网络请求的详细信息（切换到 Network 标签）

---

### 步骤 6: 检查网络请求

**在开发者工具 Network 标签中**:

1. 搜索请求:
   - URL: `http://www.qiushu.info/search.php`
   - Method: POST
   - Status: 200 OK
   - Response: 包含搜索结果

2. 目录请求（如果搜索通过）:
   - URL: `http://www.qiushu.info/t/[书籍ID]/`
   - Status: 200 OK
   - Response: 包含章节列表

3. 正文请求（如果目录通过）:
   - URL: `http://www.qiushu.info/t/[书籍ID]/[章节ID].html`
   - Status: 200 OK
   - Response: 包含 `#content` 元素

---

## 故障排查矩阵

### 场景 1: 书源列表中找不到"🎉 狗狗书籍"

**可能原因**:
- 预置书源文件未被导入
- IPC 处理器 `GET_SOURCES` 未正确实现
- 应用未重启（配置更改需要重启）

**排查方法**:
```typescript
// 在 electron/ipc/index.ts 的 GET_SOURCES 处理器中添加日志
ipcMain.handle(IPC_CHANNELS.GET_SOURCES, () => {
  const userSources = store.get('sources', [])
  const presetSourceList = getPresetSources()

  console.log('[IPC] User sources:', userSources.length)
  console.log('[IPC] Preset sources:', presetSourceList.length)
  console.log('[IPC] Preset source URLs:', presetSourceList.map(s => s.bookSourceUrl))

  // ... 后续代码
})
```

**解决方法**:
1. 确认 `electron/ipc/index.ts` 顶部有正确的导入:
   ```typescript
   import { getPresetSources } from '../../core/presetSources/dogshu'
   ```

2. 确认 `GET_SOURCES` handler 正确合并预置书源和用户书源

3. 重启应用

---

### 场景 2: 搜索测试失败

**可能原因**:
- 网络连接问题
- 服务器返回错误 (403, 429, 500)
- 选择器不匹配
- POST 请求格式错误

**排查方法**:
```typescript
// 在 electron/services/sourceTestService.ts testSearch 中添加详细日志
async testSearch(source: BookSource): Promise<TestStepResult> {
  const startTime = Date.now()

  try {
    console.log(`[SourceTest] Testing search for: ${source.bookSourceName}`)
    console.log(`[SourceTest] Search URL: ${source.searchUrl}`)
    console.log(`[SourceTest] Book list selector: ${source.ruleSearch.bookList}`)

    // 发送请求
    const results = await searchService.searchOne(testKeyword, source)

    console.log(`[SourceTest] Search results count: ${results.length}`)
    if (results.length > 0) {
      console.log(`[SourceTest] First result: ${results[0].name}`)
      console.log(`[SourceTest] First result URL: ${results[0].bookUrl}`)
    }

    // ... 后续代码
  } catch (e: any) {
    console.error(`[SourceTest] Search error:`, e)
    // ... 错误处理
  }
}
```

**解决方法**:
1. 检查开发者工具 Network 标签中的搜索请求
2. 查看响应内容是否包含预期的 HTML 结构
3. 使用开发者工具 Elements 标签检查选择器是否正确匹配
4. 如果选择器不匹配，更新 `ruleSearch.bookList` 配置

---

### 场景 3: 目录测试失败

**可能原因**:
- 书籍 URL 错误
- 章节列表选择器不匹配
- 章节 URL 相对路径解析错误

**排查方法**:
```typescript
// 在 electron/services/sourceTestService.ts testToc 中添加详细日志
async testToc(source: BookSource, bookUrl: string): Promise<TestStepResult> {
  const startTime = Date.now()

  try {
    console.log(`[SourceTest] Testing TOC for: ${source.bookSourceName}`)
    console.log(`[SourceTest] Book URL: ${bookUrl}`)
    console.log(`[SourceTest] Chapter list selector: ${source.ruleToc.chapterList}`)

    const chapters = await tocService.fetchToc(bookUrl, source)

    console.log(`[SourceTest] Chapters count: ${chapters.length}`)
    if (chapters.length > 0) {
      console.log(`[SourceTest] First chapter: ${chapters[0].title}`)
      console.log(`[SourceTest] First chapter URL: ${chapters[0].url}`)
    }

    // ... 后续代码
  } catch (e: any) {
    console.error(`[SourceTest] TOC error:`, e)
    // ... 错误处理
  }
}
```

**解决方法**:
1. 检查书籍页面 URL 是否正确
2. 使用开发者工具 Elements 标签检查章节列表选择器
3. 检查章节 URL 的相对路径解析是否正确
4. 如果需要，更新 `ruleToc.chapterList` 配置

---

### 场景 4: 正文测试失败

**可能原因**:
- 章节 URL 错误
- 正文选择器不匹配
- `@textNodes` 规则不支持
- `replaceRegex` 未被应用

**排查方法**:
```typescript
// 在 electron/services/sourceTestService.ts testContent 中添加详细日志
async testContent(source: BookSource, chapterUrl: string): Promise<TestStepResult> {
  const startTime = Date.now()

  try {
    console.log(`[SourceTest] Testing content for: ${source.bookSourceName}`)
    console.log(`[SourceTest] Chapter URL: ${chapterUrl}`)
    console.log(`[SourceTest] Content rule: ${source.ruleContent.content}`)
    console.log(`[SourceTest] Replace regex:`, source.ruleContent.replaceRegex)

    // 获取章节 HTML
    const response = await httpClient.get(chapterUrl, {
      responseType: 'arraybuffer',
      timeout: 10000
    })

    const html = this.decodeResponse(response)
    console.log(`[SourceTest] HTML length: ${html.length}`)

    // 解析正文
    const contentRule = source.ruleContent.content
    const result = ruleEngine.parseRule(html, contentRule, { first: true })

    console.log(`[SourceTest] Parse result success: ${result.success}`)
    console.log(`[SourceTest] Parse result data length: ${result.data.length}`)
    console.log(`[SourceTest] Parse result preview: ${result.data.substring(0, 100)}`)

    // 应用替换规则
    let content = result.data
    if (source.ruleContent.replaceRegex) {
      const regexes = Array.isArray(source.ruleContent.replaceRegex)
        ? source.ruleContent.replaceRegex
        : [source.ruleContent.replaceRegex]

      for (const regexPattern of regexes) {
        if (typeof regexPattern === 'string') {
          try {
            const parts = regexPattern.split('##')
            const pattern = parts[0]
            const replacement = parts[1] || ''
            const regex = new RegExp(pattern, 'g')
            const beforeLength = content.length
            content = content.replace(regex, replacement)
            console.log(`[SourceTest] Applied regex: ${pattern} -> replaced ${beforeLength - content.length} chars`)
          } catch (e) {
            console.warn(`[SourceTest] Invalid regex: ${regexPattern}`, e)
          }
        }
      }
    }

    // 清理内容
    content = content.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
    console.log(`[SourceTest] Final content length: ${content.length}`)

    // ... 后续代码
  } catch (e: any) {
    console.error(`[SourceTest] Content error:`, e)
    // ... 错误处理
  }
}
```

**解决方法**:
1. 检查章节页面 URL 是否正确
2. 使用开发者工具 Elements 标签检查正文选择器
3. 验证 `@textNodes` 规则是否被正确支持
4. 检查 `replaceRegex` 是否被正确应用
5. 如果需要，更新 `ruleContent.content` 配置

---

## 缓存清理解决方案

### 方法 1: 使用提供的脚本

```bash
# 直接运行
scripts\clear-cache.bat
```

### 方法 2: 手动删除（Windows）

```powershell
# PowerShell
$MoyuReaderDir = "$env:APPDATA\moyu-reader"
if (Test-Path $MoyuReaderDir) {
    Write-Host "删除配置目录: $MoyuReaderDir"
    Remove-Item -Recurse -Force $MoyuReaderDir
    Write-Host "✅ 配置已删除"
} else {
    Write-Host "ℹ️  配置目录不存在"
}
```

### 方法 3: 在应用中添加重置功能

**添加 IPC handler 到 `electron/ipc/index.ts`**:
```typescript
ipcMain.handle('app:reset', () => {
  console.log('[IPC] Resetting app data')
  store.clear()
  return { success: true, message: '应用数据已重置' }
})
```

**在渲染进程中调用**:
```typescript
const { electron } = window as any
if (electron?.ipcRenderer) {
  await electron.ipcRenderer.invoke('app:reset')
  console.log('应用已重置，请重新加载页面')
}
```

---

## 预期测试结果

### 成功标准

- **搜索**: 找到至少 1 本书
- **目录**: 找到至少 10 个章节
- **正文**: 提取至少 50 字符的内容

### 失败标志

- 任何步骤返回错误信息
- 内容长度为 0 或小于阈值
- 超时 (超过 15 秒)
- 预置书源未在列表中显示

---

## 下一步行动

### 如果所有测试通过 ✅

1. **提交代码更改**
   ```bash
   git add .
   git commit -m "fix: 修复狗狗书籍书源检测问题

   - 修复 replaceRegex 未被应用的问题
   - 添加 HTML 实体清理
   - 修复 resolveUrl 方法支持相对路径
   - 更新预置书源配置"
   ```

2. **更新文档**
   - 更新 `TEST_PLAN.md` 记录测试结果
   - 如果需要，添加书源配置指南

3. **关闭相关 Issue**

### 如果测试失败 ❌

1. **收集详细日志**
   - 开发者工具 Console 输出
   - 开发者工具 Network 请求/响应
   - 任何错误堆栈

2. **分析失败原因**
   - 确定是配置问题、代码问题还是缓存问题

3. **修复问题**
   - 更新配置或代码
   - 重新运行测试

4. **验证修复**
   - 确保修复不会引入新问题
   - 运行完整的测试套件

---

## 附录: 快速诊断命令

```bash
# 1. 检查类型错误
npm run build

# 2. 运行测试脚本
npx tsx scripts/test-dogshu-source.ts

# 3. 检查预置书源配置
type "D:\mywork\moyu-yuedu\moyu-reader\core\presetSources\dogshu.ts"

# 4. 清除缓存
scripts\clear-cache.bat

# 5. 重新启动应用
npm run dev
```

---

**测试执行日期**: [填写日期]
**测试执行人**: [填写]
**测试结果**: [待填写]
**问题记录**: [填写]
**修复方案**: [填写]
