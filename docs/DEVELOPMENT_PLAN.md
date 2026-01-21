# MoyuReader 开发计划 (Development Plan)

本文档详细说明了 MoyuReader (摸鱼阅读) 项目的开发路线图、系统架构、核心模块设计及进度安排。

## 1. 🎯 项目概述

| 项目名称 | MoyuReader (摸鱼阅读) |
| :--- | :--- |
| **定位** | 专为上班族设计的隐蔽式、沉浸式小说阅读器 |
| **核心功能** | 兼容 Legado 书源、单行/多行隐蔽阅读、鼠标感应隐藏、老板键、托盘控制 |
| **技术栈** | Electron, Vue 3, TypeScript, Pinia, Vite |
| **目标平台** | Windows (优先), macOS, Linux |

**项目目标：**
打造一款极致隐蔽的阅读工具，使用户能够在工作间隙通过极小窗口或单行文字进行阅读，同时保持对 Legado 海量书源规则的完美兼容。

## 2. 🏗️ 系统架构

MoyuReader 采用 Electron 的多进程架构，主要分为主进程和渲染进程。

```text
+-------------------------------------------------------------+
|                     Electron 主进程 (Main Process)           |
|  +----------------+  +-------------------+  +-------------+ |
|  |   窗口管理器    |  |    IPC 通信中心    |  |   系统服务   | |
|  | (WindowManager) |  |   (IPC Handler)   |  | (Tray/Store)| |
|  +--------+-------+  +---------+---------+  +-------------+ |
+-----------|--------------------|----------------------------+
            |                    |
     +------+-------+    +-------+------+
     |              |    |              |
+----v-------+  +---v----v---+  +-------v--------+
|   主窗口    |  |   阅读窗口  |  |  书源解析引擎   |
| (Main Win) |  | (Reader Win)|  | (Parser Engine)|
| 管理书架/源 |  | 隐蔽模式阅读 |  | 核心规则处理   |
+------------+  +------------+  +----------------+
      ^                ^                ^
      |                |                |
      +----------------+----------------+
                       |
               +-------v-------+
               |   数据存储     |
               | (Local Storage)|
               +---------------+
```

### 组件交互说明
- **主进程**: 负责窗口创建、全局快捷键注册、系统托盘管理及本地配置存储。
- **主窗口**: 用于书籍搜索、书源管理、书架展示和系统设置。
- **阅读窗口**: 无边框、透明背景、支持置顶，负责核心阅读逻辑及鼠标感应隐藏。
- **解析引擎**: 运行在渲染进程（或单独的 Worker），负责网络请求及规则解析。

## 3. 📁 项目目录结构

```text
moyu-reader/
├── electron/ (Main process)
│   ├── main.ts             # 入口文件
│   ├── windows/            # 窗口管理逻辑
│   ├── services/           # 托盘、快捷键、存储服务
│   └── ipc/                # IPC 通信处理
├── src/ (Renderer - Vue)
│   ├── views/              # 页面 (Dashboard, Reader, Settings)
│   ├── components/         # 通用组件
│   ├── stores/             # Pinia 状态管理
│   └── utils/              # 工具函数
├── core/ (Book source parser)
│   ├── parser/             # CSS/XPath/JSONPath/Regex 解析器
│   ├── source/             # 书源管理逻辑
│   ├── book/               # 搜索、章节、内容获取
│   └── http/               # HTTP 客户端、缓存处理
└── resources/              # 静态资源 (图标等)
```

## 4. 📊 数据结构设计

### BookSource (书源定义)
```typescript
interface BookSource {
  bookSourceUrl: string;    // 唯一标识
  bookSourceName: string;   // 名称
  bookSourceGroup?: string; // 分组
  ruleSearch: SearchRule;   // 搜索规则
  ruleToc: TocRule;         // 目录规则
  ruleContent: ContentRule; // 正文规则
  enabled: boolean;         // 是否启用
}

interface SearchRule {
  bookList?: string;
  name?: string;
  author?: string;
  intro?: string;
  kind?: string;
  lastChapter?: string;
  wordCount?: string;
  coverUrl?: string;
  bookUrl?: string;
}

interface TocRule {
  chapterList?: string;
  chapterName?: string;
  chapterUrl?: string;
  nextTocUrl?: string;
}

interface ContentRule {
  content?: string;
  nextContentUrl?: string;
  replaceRegex?: string;     // 内容净化
}
```

### Book & Reading Progress
```typescript
interface Book {
  bookUrl: string;
  title: string;
  author: string;
  coverUrl?: string;
  sourceUrl: string;
  currentChapterIndex: number;
  currentLineIndex: number;  // 针对单行模式的进度
  totalChapters: number;
}

interface ReaderSettings {
  fontSize: number;
  fontColor: string;
  backgroundColor: string;
  opacity: number;
  charsPerLine: number;      // 每行字数 (默认 80)
  lineHeight: number;
  alwaysOnTop: boolean;
  hotkeys: {
    bossKey: string;         // 老板键 (默认 Ctrl+`)
  };
}
```

## 5. 🔧 核心模块详细设计

### a) 阅读窗口 - 鼠标控制逻辑
```typescript
// electron/windows/ReaderWindow.ts
class ReaderWindow {
  private window: BrowserWindow | null = null;
  private hideTimer: NodeJS.Timeout | null = null;

  create() {
    this.window = new BrowserWindow({
      width: 800,
      height: 40, // 初始高度较小
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      webPreferences: { preload: ... }
    });
    this.setupMouseTracking();
  }

  private setupMouseTracking() {
    // 监听渲染进程发送的鼠标进入/离开事件
    ipcMain.on('reader-mouse-enter', () => {
      if (this.hideTimer) clearTimeout(this.hideTimer);
      this.window?.setOpacity(1.0);
    });

    ipcMain.on('reader-mouse-leave', () => {
      this.scheduleHide();
    });
  }

  private scheduleHide() {
    this.hideTimer = setTimeout(() => {
      this.window?.setOpacity(0.01); // 保持极低透明度以响应鼠标，而非直接隐藏
    }, 1500); // 1.5秒延迟隐藏
  }

  toggle() {
    if (this.window?.isVisible()) {
      this.window.hide();
    } else {
      this.window?.show();
    }
  }
}
```

### b) 分行显示组件
```vue
<!-- LineDisplay.vue -->
<template>
  <div 
    class="line-container"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
    @wheel="onWheel"
  >
    <div class="current-line">
      {{ displayLines[currentLineIndex] }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  content: string;
  charsPerLine: number;
}>();

const displayLines = computed(() => {
  // 根据 charsPerLine 将正文切割成数组
  const lines = [];
  for (let i = 0; i < props.content.length; i += props.charsPerLine) {
    lines.push(props.content.substring(i, i + props.charsPerLine));
  }
  return lines;
});

const onMouseEnter = () => ipcRenderer.send('reader-mouse-enter');
const onMouseLeave = () => ipcRenderer.send('reader-mouse-leave');

const onWheel = (e: WheelEvent) => {
  if (e.deltaY > 0) nextLine();
  else prevLine();
};
</script>
```

### c) 规则解析器
```typescript
// core/parser/RuleParser.ts
abstract class RuleParser {
  abstract parse(html: string, rule: string): any;
}

// 使用 cheerio 处理 CSS 选择器
class CssParser extends RuleParser {
  parse(html: string, rule: string) {
    const $ = cheerio.load(html);
    return $(rule).text(); // 简化示例
  }
}

// 使用 xpath + xmldom 处理 XPath
class XPathParser extends RuleParser {
  parse(html: string, rule: string) {
    const doc = new DOMParser().parseFromString(html);
    return xpath.select(rule, doc);
  }
}
```

### d) 内容获取流程
```typescript
// core/book/BookContent.ts
async function getContent(chapterUrl: string, rules: ContentRule) {
  // 1. 发送 HTTP 请求获取源码
  const response = await httpClient.get(chapterUrl);
  const html = response.data;

  // 2. 根据书源类型选择解析器并应用规则
  let content = parser.apply(html, rules.content);

  // 3. 处理分页 (如果存在 nextContentUrl)
  if (rules.nextContentUrl) {
    const nextUrl = parser.apply(html, rules.nextContentUrl);
    if (nextUrl) {
      const nextContent = await getContent(nextUrl, rules);
      content += nextContent;
    }
  }

  // 4. 内容净化
  content = content.replace(new RegExp(rules.replaceRegex, 'g'), '');

  // 5. 格式化输出
  return formatContent(content);
}
```

## 6. 📅 开发阶段时间表

| 阶段 | 任务 | 预计时间 | 优先级 |
| :--- | :--- | :--- | :--- |
| **P1: 初始化** | 项目脚手架搭建、多窗口管理架构、IPC 通信、基础存储封装 | 2-3天 | 🔴高 |
| **P2: 阅读核心** | 无边框透明窗口、鼠标感应逻辑、分行显示组件、老板键、托盘控制 | 3-4天 | 🔴高 |
| **P3: 解析引擎** | Legado JSON 解析、CSS/XPath/JSONPath/Regex 引擎实现、HTTP 客户端 | 3-4天 | 🔴高 |
| **P4: 书籍功能** | 搜索列表、书籍详情、目录获取、正文爬取与预处理、净化过滤 | 2-3天 | 🔴高 |
| **P5: 主窗口 UI** | 书源管理界面、书架瀑布流、搜索页、设置页 (Naive UI 驱动) | 3-4天 | 🟡中 |
| **P6: 持久化** | 书源库存储、书架进度保存、个性化配置持久化、缓存清理 | 1-2天 | 🟡中 |
| **P7: 优化打包** | 性能调优、错误捕捉告警、Windows 环境兼容性测试、构建打包 | 1-2天 | 🟡中 |

**总计预估：15-22 天**

## 7. 🔗 技术依赖

- **基础框架**: `electron`, `vue`, `pinia`, `vue-router`
- **解析库**: `cheerio` (CSS), `xpath`, `xmldom` (XPath), `jsonpath-plus` (JSONPath)
- **网络与存储**: `axios` (HTTP), `electron-store` (配置持久化)
- **UI 组件库**: `naive-ui` (由于其对 TypeScript 的良好支持)
- **开发工具**: `typescript`, `vite`, `electron-builder`

## 8. ✅ 开发检查清单

### Phase 1: 项目初始化
- [ ] 初始化 Vite + Vue 3 + TS 项目
- [ ] 集成 Electron
- [ ] 编写窗口管理类 (WindowManager)
- [ ] 定义通用的 IPC 通信协议

### Phase 2: 阅读窗口核心
- [ ] 实现阅读窗口的无边框、透明置顶设置
- [ ] 完成渲染进程鼠标事件通知 IPC
- [ ] 实现主进程延迟透明度渐变隐藏功能
- [ ] 注册全局老板键快捷键

### Phase 3: 书源解析引擎
- [ ] 实现书源 JSON 的导入导出功能
- [ ] 集成并测试 CSS、XPath 解析逻辑
- [ ] 封装支持 User-Agent、Cookie 的 HTTP 请求模块

### Phase 4: 书籍功能
- [ ] 实现搜索接口
- [ ] 实现章节列表获取与解析
- [ ] 实现正文内容获取及分页合并

### Phase 5: 主窗口界面
- [ ] 编写书源管理 CRUD 界面
- [ ] 编写书架页面，展示封面及进度
- [ ] 编写设置中心，支持调节行宽、字体、颜色等

### Phase 6: 数据持久化
- [ ] 实现本地书源数据库存储
- [ ] 定时保存阅读进度到磁盘
- [ ] 实现设置选项的即时生效与持久化

### Phase 7: 优化与打包
- [ ] 优化大数据量章节加载性能
- [ ] 处理网络异常及解析失败的错误反馈
- [ ] 配置 `electron-builder` 并生成 Windows 安装包
