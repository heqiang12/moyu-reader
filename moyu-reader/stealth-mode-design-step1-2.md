## 隐蔽模式实现设计（第 1、2 步）

### 0. 背景与目标

**目标行为**

- 在“正文阅读页”点击“隐蔽”：
  - 隐蔽窗口打开，从当前阅读位置继续阅读；
  - 主窗口隐藏/最小化，但仍停留在当前书籍的阅读页。
- 从详情页也可以直接进入隐蔽阅读：
  - 详情页选择书/章节后，直接打开隐蔽模式，不必先进入普通阅读页。
- 隐蔽模式与主阅读页共享同一份“阅读状态”，至少保证：
  - 同一本书；
  - 同一个章节；
  - 为未来“精确到某句话”保留字段。

**不做的事情（这一轮）**

- 不实现全局 Boss Key；
- 不做“强互斥”（开隐蔽时强制回书架）；
- 不实现“精确滚到某一句”的 UI 行为，只在数据结构上预留。

---

### 1. 统一“阅读状态/光标”结构（ReadingCursor）

#### 1.1 数据结构定义

设计一个统一的阅读状态结构，前后端共享语义，暂存于前端（renderer 主窗口）：

- 必要字段（当前就要用）：
  - `bookUrl: string`
  - `origin: string`（书源 URL 或 ID）
  - `chapterIndex: number`
- 预留字段（以后用来精确到句）：
  - `contentOffset?: number`（例如字符偏移）
  - 或 `sentenceIndex?: number`

建议在 `reader-desktop/src/renderer/src/App.tsx` 中用 TypeScript 类型定义，例如：

```ts
type ReadingCursor = {
  bookUrl: string
  origin: string
  chapterIndex: number
  contentOffset?: number
}
```

在 `App` 组件中增加一个 state，用来作为“单一真相来源”：

```ts
const [readingCursor, setReadingCursor] = useState<ReadingCursor | null>(null)
```

#### 1.2 与现有状态的关系

现有已有：

- `activeBook: Book | SearchBook | null`
- `activeChapterIndex: number | null`

要求：

- `readingCursor` 要与这两个保持同步：
  - 每次改变 `activeBook` / `activeChapterIndex` 时，更新 `readingCursor`；
  - 隐蔽窗口使用的是 `readingCursor`，而不是自己随意保存另一份。

最小改动方案：

- 在确定“当前章节”之后（比如 `handleStartReading` 内，或加载内容的 `useEffect` 中的某个时机），统一调用一个内部函数：

```ts
const syncReadingCursor = (book: Book | SearchBook, chapterIndex: number) => {
  setReadingCursor({
    bookUrl: book.bookUrl,
    origin: (book as SearchBook).origin || "",
    chapterIndex
  })
}
```

调用点示例（只说明场景）：

- 在 `handleStartReading(book, chapterIndex)` 设定 `activeBook` 和 `activeChapterIndex` 后调用；
- 在章节翻页行为（上一章/下一章）更新 `activeChapterIndex` 时调用；
- 在隐蔽模式内部（未来步骤）翻行/翻章节时也调用。

---

### 2. 主窗口 ↔ 隐蔽窗口：通信与软互斥机制

这里分三层：主进程、preload、renderer。

#### 2.1 主进程（Electron main）职责

假设已经有一个隐蔽窗口（stealth window）的实现雏形（`window.stealth` 的 API 已经通过 preload 暴露），这一步要确认/整理主进程提供的功能：

- 创建/销毁隐蔽窗口；
- 让隐蔽窗口显示/隐藏；
- 让主窗口隐藏/显示（最小化或者 `hide`）；
- 在两个窗口之间传递阅读状态（`ReadingCursor`）。

建议新增/确认的主进程方法（伪接口）：

- `openStealthWindow(cursor: ReadingCursor)`：创建或复用隐蔽窗口并显示，从指定 cursor 开始；
- `hideStealthWindow()`：隐藏隐蔽窗口；
- `showMainWindow()`：显示主窗口并聚焦；
- `hideMainWindow()`：隐藏/最小化主窗口。

主进程可以通过 `ipcMain.handle` 注册这些命令，具体代码实现按现有结构来写。

#### 2.2 preload 层：window.app / window.stealth API

`preload/api.ts` 中已经有：

- `stealth.onVisible(handler)`
- `stealth.onNav(handler)`
- `stealth.state()`
- `stealth.setBounds(...)`
- `stealth.setPassthrough(...)`
- `stealth.hide()`

在此基础上，建议补全两个方向的 API。

1）给 renderer 主窗口使用的 API（操作隐蔽与主窗的显示）

- `window.app.openStealth(cursor: ReadingCursor)`：
  - 通过 IPC 调用主进程的 `openStealthWindow`；
- `window.app.hideMainWindow()` / `window.app.showMainWindow()`：
  - 对应主进程 API；
- `window.app.closeStealth()`（可选）：
  - 主动关闭隐蔽窗口。

2）隐蔽窗口用来回写阅读状态的 API

- `window.app.updateReadingCursor(cursor: ReadingCursor)`：
  - 隐蔽窗口调用，通知主进程更新“全局读取状态”；
  - 主进程再转发给主窗口（或者写到共享 store / 本地存储）。

简单路径：

- 主窗口负责维护 `readingCursor`；
- 隐蔽窗口通过 `ipcRenderer.send` 把 `ReadingCursor` 发给主进程，主进程立刻 `webContents.send` 给主窗口；
- 主窗口监听这个 channel，调用 `setReadingCursor` 和 `setActiveChapterIndex` 等。

#### 2.3 软互斥策略（显示/隐藏）

在 renderer 主窗口中，定义一个“开启隐蔽”的流程函数，例如 `handleOpenStealth`（在阅读页调用）：

它应该做的事：

1. 确保当前正在阅读：
   - 若不在 `viewMode === "reading"`，可以：
     - 先跳到阅读页再调用；
     - 或直接提示“请先进入阅读页”。
2. 根据当前 `activeBook` 和 `activeChapterIndex`，构造 `ReadingCursor`，调用 `setReadingCursor`。
3. 调用 `window.app.openStealth(readingCursor)` 打开隐蔽窗口。
4. 调用 `window.app.hideMainWindow()` 将主窗口隐藏/最小化。

主窗口重新出现时的行为：

- 主窗口获得焦点（通过托盘菜单或任务栏点击）：
  - 在主进程中监听主窗口的 `show` 或 `focus` 事件；
  - 在事件回调中：
    - 调用 `hideStealthWindow()` 隐藏隐蔽；
    - 可向主窗口发送一个“隐蔽已关闭”的通知。

阅读状态一直在主窗口中，不随窗口显隐而丢失。

---

### 3. 隐蔽窗口内部：基于 ReadingCursor 渲染

#### 3.1 启动时读取 cursor

隐蔽窗口启动时需要拿到初始 cursor，有两种常见方式：

1. 主进程在 `BrowserWindow.loadURL` 时附加 query 参数；
2. 通过 `ipcRenderer.once('initCursor')` 之类的方式从主进程拉。

隐蔽窗口拿到 cursor 后：

- 请求对应书籍/章节内容（可沿用现有 `getBookContent` 逻辑，或者通过主窗口共享缓存）；
- 拆分为行数组/句子数组，渲染到隐蔽视图。

#### 3.2 导航时更新 cursor

隐蔽模式的“下一行/上一行/下一章/上一章”：

- 本地更新当前行 index；
- 根据当前章节和行 index 推导出一个新的 `ReadingCursor`：
  - 短期内至少更新 `chapterIndex`；
  - 以后可以附带 `contentOffset` 或 `sentenceIndex`；
- 调用 `window.app.updateReadingCursor(cursor)` 将新的 cursor 发回主窗口。

短期内，只做到“当前在哪个章节”即可：

- 隐蔽模式翻进下一章时更新 `chapterIndex`；
- 主窗口只需要在“回到主窗”时滚到章节顶部。

---

### 4. 详情页新增“隐蔽阅读”入口（第 2 步）

#### 4.1 UI 修改位置

文件：`reader-desktop/src/renderer/src/App.tsx`，详情页部分（`viewMode === "detail" && activeBook`）。

当前按钮区域大致是：

```tsx
<button className="btn primary" onClick={() => handleSaveBook(activeBook as SearchBook)}>
  {books.some(b => b.bookUrl === activeBook.bookUrl) ? "已在书架" : "加入书架"}
</button>
<button className="btn btn-outline" onClick={() => handleStartReading(activeBook, 0)}>开始阅读</button>
```

规划中的改动：

- 在这里新增一个按钮：

```tsx
<button className="btn btn-outline" onClick={() => handleStartStealthReadingFromDetail()}>
  隐蔽阅读
</button>
```

#### 4.2 详情页隐蔽阅读的逻辑

新建一个 handler，例如：

```ts
const handleStartStealthReadingFromDetail = () => {
  if (!activeBook) return

  const startIndex = determineDetailStartChapter(activeBook, detailChapters)

  setActiveBook(activeBook)
  setActiveChapterIndex(startIndex)
  syncReadingCursor(activeBook, startIndex)

  handleOpenStealth()
}
```

辅助函数 `determineDetailStartChapter` 可以简单处理：

- 如果 `detailChapters` 不为空：
  - 默认用首章节 index（或未来结合“最近阅读”的 index）。
- 若为空：
  - 与普通“开始阅读”保持一致策略：先拉取目录，再从第 0 章开始。

关键点：

- 尽量复用已有的 `handleStartReading` 逻辑，不再写一套重复的请求/状态设置；
- 确保 `readingCursor` 被正确设置，然后统一使用 `handleOpenStealth` 打开隐蔽。

---

### 5. 回主窗口时的行为

用户关闭隐蔽或返回主窗后：

1. 隐蔽窗口关闭/隐藏：
   - 通过主进程调用 `hideStealthWindow()`。
2. 主窗口显示，并保持在 `viewMode === "reading"`：
   - 如果此时 `readingCursor` 中的 `chapterIndex` 与当前的 `activeChapterIndex` 不一致：
     - 同步 `activeChapterIndex`；
     - 触发章节内容加载；
     - 目前可以只滚到章节顶部，未来再精细到句/行。
3. 若用户是从详情页直接走隐蔽进来的：
   - `viewMode` 仍然是 `"reading"`（在详情页调用隐蔽时，先走统一的“开始阅读”逻辑）；
   - “退出阅读”按钮回退到已有的 `readingReturnView`（详情页 / 书架 / 发现）逻辑，无需额外改动。

---

### 6. 建议的开发顺序

1. 在 `App.tsx` 中定义 `ReadingCursor` 类型 + `readingCursor` state + `syncReadingCursor` 函数，并在现有阅读流程中更新（不动隐蔽逻辑）。
2. 在主进程中整理/新增：
   - `openStealthWindow(cursor)` / `hideStealthWindow()` / `hideMainWindow()` / `showMainWindow()`。
3. 在 `preload/api.ts` 中暴露：
   - `window.app.openStealth(cursor)` / `window.app.hideMainWindow()` / `window.app.showMainWindow()` / `window.app.updateReadingCursor(cursor)`。
4. 在 `App.tsx` 中完善 `handleOpenStealth`：
   - 构造 cursor；
   - 调用 `window.app.openStealth`；
   - 然后 `window.app.hideMainWindow`。
5. 在隐蔽窗口中：
   - 启动时读取 cursor（来自 query 或 IPC）；
   - 导航时调用 `window.app.updateReadingCursor` 回写状态。
6. 在主进程捕获主窗口 `show/focus` 事件：
   - 调用 `hideStealthWindow`；
   - 主窗口根据最新 `readingCursor` 修正章节。
7. 在详情页中新增“隐蔽阅读”按钮：
   - 新增 `handleStartStealthReadingFromDetail`；
   - 复用 `handleStartReading` 或等价逻辑；
   - 最终统一走 `handleOpenStealth`。

