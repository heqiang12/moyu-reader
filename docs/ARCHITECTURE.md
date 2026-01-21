# MoyuReader 架构设计 (ARCHITECTURE)

## 1. 整体架构 (Overall Architecture)

MoyuReader 采用 Electron 的多进程架构，结合 Vue 3 构建高性能、高隐蔽性的跨平台阅读体验。系统主要由三个核心层级组成：

### 架构图 (Architecture Diagram)

```mermaid
graph TD
    subgraph "Renderer Layer (Vue 3 + TS)"
        MainWin[主窗口: 书架/书源管理]
        ReaderWin[阅读窗口: 隐蔽式阅读]
    end

    subgraph "Main Process Layer (Electron)"
        WinMgr[窗口管理: windows/]
        SysInt[系统集成: services/]
        IPC[进程通信: ipc/]
    end

    subgraph "Core Parser Layer (Common TS)"
        Parser[解析器: parser/ CSS, XPath, JSONPath]
        Source[书源管理: source/ BookSource, SourceManager]
        Book[书籍逻辑: book/ Search, Chapters, Content]
        Http[网络请求: http/ HttpClient]
    end

    MainWin <--> IPC
    ReaderWin <--> IPC
    IPC <--> WinMgr
    IPC <--> SysInt
    IPC <--> Core
    Core --- Parser
    Core --- Source
    Core --- Book
    Core --- Http
```

### 层级说明
1.  **Electron 主进程层 (Main Process Layer)**: 负责应用生命周期、窗口调度、系统托盘、全局快捷键以及底层存储。
2.  **渲染进程层 (Renderer Layer)**: 提供用户界面。主窗口用于书籍发现与书架管理，阅读窗口专为隐蔽设计。
3.  **核心解析层 (Core Parser Layer)**: 跨进程共享的业务逻辑，负责处理 Legado 兼容的书源解析、网络请求与数据建模。

---

## 2. 模块职责说明 (Module Responsibilities)

### 主进程模块 (Main Process)
-   **窗口管理 (`src/main/windows/`)**:
    -   `MainWindow`: 负责主界面的创建与生命周期管理。
    -   `ReaderWindow`: 负责无边框、透明、常驻顶层的阅读界面。
-   **系统集成 (`src/main/services/`)**:
    -   `Tray`: 系统托盘图标与右键菜单。
    -   `Shortcuts`: 全局快捷键处理（如老板键）。
    -   `Store`: 基于 `electron-store` 的本地数据持久化（设置、书架、进度）。
-   **进程通信 (`src/main/ipc/`)**:
    -   统一管理所有 `ipcMain.handle`，协调渲染进程发出的各种指令。

### 渲染进程模块 (Renderer Process)
-   **主窗口 (`src/renderer/main/`)**:
    -   提供书源导入、搜索书籍、添加书架、阅读进度同步等功能。
-   **阅读窗口 (`src/renderer/reader/`)**:
    -   核心功能为“单行/隐蔽阅读”。
    -   实现鼠标感应显示/隐藏逻辑。
    -   支持快捷键翻页与样式实时调整。

### 核心解析层 (Core Parser Layer)
-   **解析器 (`src/common/parser/`)**: 实现 CSS、XPath、JSONPath 和正则解析器，适配 Legado 书源规则。
-   **书源 (`src/common/source/`)**: `BookSource` 类封装了书源的元数据与操作逻辑；`SourceManager` 管理书源的加载与冲突。
-   **书籍 (`src/common/book/`)**: 统一的书籍对象模型，处理搜索结果、目录结构及正文内容的标准化。
-   **网络 (`src/common/http/`)**: `HttpClient` 封装 `axios` 或原生 `fetch`，处理 Cookie 模拟与缓存策略。

---

## 3. 数据流图 (Data Flow)

用户发起操作（如点击搜索）后的典型数据流动路径：

1.  **用户动作**: 用户在渲染进程（主窗口）输入关键词并点击搜索。
2.  **IPC 发送**: 渲染进程调用 `ipcRenderer.invoke('book:search', keyword)`。
3.  **主进程接收**: `ipcMain` 拦截请求，转发至核心解析层。
4.  **核心解析**: `SourceManager` 选择可用书源，调用 `BookSource.search()`。
5.  **网络请求**: `HttpClient` 根据书源规则构造 HTTP 请求并获取响应。
6.  **解析处理**: 对应的 `RuleParser`（如 XPathParser）将 HTML 提取为书籍列表。
7.  **结果返回**: 主进程将处理后的 JSON 结果通过 IPC 返回给渲染进程。
8.  **UI 更新**: Vue 3 响应式更新界面显示。

---

## 4. 进程间通信 (IPC Channels)

### 窗口控制 (`window:`)
-   `window:show-reader`: 显示阅读器窗口。
-   `window:hide-reader`: 隐藏阅读器窗口。
-   `window:toggle-reader`: 切换阅读器窗口显示状态（老板键触发）。
-   `window:set-opacity`: 动态调整阅读窗口透明度。

### 书源操作 (`source:`)
-   `source:import`: 导入新的书源 JSON。
-   `source:list`: 获取当前已加载的所有书源。
-   `source:enable`: 开启/关闭特定书源。
-   `source:delete`: 移除书源。

### 书籍操作 (`book:`)
-   `book:search`: 在启用书源中进行全局搜索。
-   `book:get-chapters`: 获取特定书籍的目录列表。
-   `book:get-content`: 获取章节正文。
-   `book:add-shelf`: 将书籍添加到书架。

### 设置操作 (`settings:`)
-   `settings:get`: 获取全局配置。
-   `settings:update`: 更新样式、隐蔽模式等配置。

---

## 5. 窗口管理策略 (Window Strategies)

### 主窗口 (MainWindow)
-   标准窗口，带边框与标题栏。
-   支持最小化至系统托盘，不影响后台任务。
-   应用运行期间仅存在单实例。

### 阅读窗口 (ReaderWindow)
-   **样式**: 无边框 (frameless)、透明 (transparent)、始终置顶 (always-on-top)。
-   **感应**: 实现 `mouseenter` 和 `mouseleave` 事件监听。当鼠标移入时提升不透明度，移出时降至近乎透明或完全隐藏。
-   **布局**: 支持固定位置或随鼠标拖动位置。
-   **交互**: 优化快捷键交互，确保在无焦点状态下（老板键模式）仍能通过全局热键操作。
