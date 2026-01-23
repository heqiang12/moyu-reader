# 预置书源配置

## 概述

本项目包含预置书源功能，预置书源具有以下特点：
- 不可删除（删除后会在下次启动时重新添加）
- 不可覆盖（用户导入同名书源时不会覆盖预置书源的 `isPreset` 标记）
- 在书源列表中显示"预置"标签
- 在书源详情中显示类型信息

## 文件结构

```
core/
├── types.ts                    # BookSource 类型定义（新增 isPreset 属性）
└── presetSources/
    └── dogshu.ts              # 狗狗书籍预置书源配置

electron/
└── ipc/
    └── index.ts               # IPC 处理器（新增预置书源加载逻辑）

src/
└── views/main/
    └── SourcesPanel.vue       # 书源管理界面（禁用预置书源删除）
```

## 预置书源配置模板

```typescript
import type { BookSource } from '../types'

export const presetSource: BookSource = {
  // ==================== 基础信息 ====================
  bookSourceUrl: 'http://example.com',
  bookSourceName: '🎉 示例书源',
  bookSourceGroup: '🎉 精选',
  bookSourceIcon: '📚',

  // ==================== 搜索配置 ====================
  searchUrl: '/search?keyword={{key}}',
  ruleSearch: {
    searchUrl: '/search?keyword={{key}}',
    bookList: '.book-list@li',
    name: '.title@text',
    author: '.author@text',
    bookUrl: '.title@href'
  },

  // ==================== 书籍详情页规则 ====================
  ruleBookInfo: {
    name: 'h1@text',
    author: '.author@text',
    intro: '.intro@text',
    coverUrl: '.cover@src'
  },

  // ==================== 目录规则 ====================
  ruleToc: {
    chapterList: '.chapter-list@a',
    chapterName: 'text',
    chapterUrl: 'href'
  },

  // ==================== 正文规则 ====================
  ruleContent: {
    content: '#content@textNodes'
  },

  // ==================== 其他配置 ====================
  enabled: true,
  isPreset: true,              // 关键：标记为预置书源
  presetVersion: 1,            // 版本号，用于更新检测
  createdAt: new Date().toISOString()
}
```

## 关键实现

### 1. 类型定义 (`core/types.ts`)

```typescript
export interface BookSource {
  // ... 其他属性

  // 是否为预置书源（不可删除）
  isPreset?: boolean

  // 预置书源版本（用于更新检测）
  presetVersion?: number
}
```

### 2. IPC 处理器 (`electron/ipc/index.ts`)

```typescript
import { getPresetSources } from '../../core/presetSources/dogshu'

ipcMain.handle(IPC_CHANNELS.GET_SOURCES, () => {
  const userSources = store.get('sources', [])
  const presetSources = getPresetSources()

  // 合并书源，确保预置书源存在
  const sourceMap = new Map()

  presetSources.forEach(source => {
    sourceMap.set(source.bookSourceUrl, source)
  })

  userSources.forEach(source => {
    sourceMap.set(source.bookSourceUrl, {
      ...source,
      isPreset: sourceMap.has(source.bookSourceUrl)
        ? sourceMap.get(source.bookSourceUrl).isPreset
        : false
    })
  })

  return Array.from(sourceMap.values())
})

ipcMain.handle(IPC_CHANNELS.DELETE_SOURCE, (_, sourceId) => {
  // 预置书源不能删除
  const source = sources.find(s => s.bookSourceUrl === sourceId)
  if (source?.isPreset) {
    return sources  // 返回原列表，不删除
  }
  // 普通书源正常删除
  const filtered = sources.filter(s => s.bookSourceUrl !== sourceId)
  store.set('sources', filtered)
  return filtered
})
```

### 3. 界面显示 (`src/views/main/SourcesPanel.vue`)

```vue
<!-- 删除按钮（预置书源不显示） -->
<button
  v-if="!source.isPreset"
  class="btn-icon btn-delete"
  @click="deleteSource(source)"
>
  删除
</button>
<span v-else class="preset-badge">预置</span>
```

## 狗狗书籍预置书源配置详情

### 网站信息
- **网站**: http://www.qiushu.info
- **特点**: 老牌小说阅读网站，资源丰富

### 配置规则

#### 搜索功能
```json
{
  "searchUrl": "/search.php,{\n  \"method\": \"post\",\n  \"body\": \"searchkey={{key}}\"\n}",
  "bookList": ".read_list@li",
  "name": ".t1>a@text##《|》",
  "author": ".t2@text##作者：",
  "bookUrl": ".t1>a@href"
}
```

#### 目录获取
```json
{
  "chapterList": "a[href$='.html']",
  "chapterName": "text",
  "chapterUrl": "href"
}
```

**注意**: 章节链接是相对路径格式（如 `59706925.html`），需要配合 `resolveUrl` 方法进行解析。

#### 正文获取
```json
{
  "content": "#content@textNodes"
}
```

## 测试方法

1. 重启应用
2. 进入"书源管理"面板
3. 查看"🎉 精选"分组
4. 应该能看到"🎉 狗狗书籍"书源
5. 点击"详情"查看配置
6. 点击"检测"测试书源功能
7. 验证删除按钮是否隐藏

## 常见问题

### Q: 预置书源可以禁用吗？
A: 可以。预置书源的启用/禁用状态会跟随用户设置保存。

### Q: 导入同名书源会覆盖预置书源吗？
A: 不会。导入时如果书源已存在，会合并配置并保留 `isPreset` 标记。

### Q: 如何添加新的预置书源？
A:
1. 在 `core/presetSources/` 目录下创建新的配置文件
2. 导出 `BookSource` 对象
3. 在 `electron/ipc/index.ts` 中导入并添加到 `getPresetSources`
