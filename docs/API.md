# MoyuReader API 接口文档

## 1. IPC 通信接口 (IPC API)

渲染进程通过 `ipcRenderer.invoke` 与主进程通信。以下是核心接口定义：

### 窗口控制 (Window Control)

#### `window:show-reader`
显示阅读器窗口。
- **参数**: `params?: { x?: number, y?: number }`
- **返回值**: `Promise<void>`
- **示例**:
```typescript
await window.electron.ipcRenderer.invoke('window:show-reader', { x: 100, y: 100 });
```

#### `window:set-opacity`
设置阅读窗口透明度。
- **参数**: `opacity: number` (0.0 - 1.0)
- **返回值**: `Promise<void>`

---

### 书源管理 (Source Management)

#### `source:import`
导入书源。
- **参数**: `sourceJson: string | object`
- **返回值**: `Promise<{ success: boolean, count: number }>`

#### `source:list`
获取所有已导入的书源。
- **返回值**: `Promise<BookSourceJSON[]>`

---

### 书籍操作 (Book Operations)

#### `book:search`
搜索书籍。
- **参数**: `keyword: string`
- **返回值**: `Promise<Book[]>`
- **示例**:
```typescript
const books = await ipcRenderer.invoke('book:search', '凡人修仙传');
```

#### `book:get-chapters`
获取书籍目录。
- **参数**: `bookUrl: string`
- **返回值**: `Promise<Chapter[]>`

#### `book:get-content`
获取章节内容。
- **参数**: `chapterUrl: string`
- **返回值**: `Promise<string>`

---

## 2. 核心模块接口 (Core Interfaces)

### RuleParser (解析器接口)
所有解析器（CSS/XPath/JSONPath）必须实现的基础类。
```typescript
/**
 * 规则解析基类
 */
abstract class RuleParser {
  /**
   * 解析内容
   * @param content 原始文本/HTML/JSON
   * @param rule Legado 格式的规则字符串
   * @returns 解析后的字符串或字符串数组
   */
  abstract parse(content: string, rule: string): string | string[];
}
```

### BookSource (书源类)
封装了单个书源的全部逻辑。
```typescript
class BookSource {
  constructor(json: BookSourceJSON);
  
  /** 搜索书籍 */
  search(keyword: string): Promise<Book[]>;
  
  /** 获取目录 */
  getChapters(bookUrl: string): Promise<Chapter[]>;
  
  /** 获取章节正文 */
  getContent(chapterUrl: string): Promise<string>;
}
```

### HttpClient (网络请求)
```typescript
class HttpClient {
  /** 发送 GET 请求 */
  get(url: string, options?: RequestOptions): Promise<string>;
  
  /** 发送 POST 请求 */
  post(url: string, data: any, options?: RequestOptions): Promise<string>;
}
```

### 数据存储架构 (Store Schema)
`electron-store` 中存储的数据结构。
```typescript
interface StoreSchema {
  sources: BookSourceJSON[];    // 已导入的书源列表
  bookshelf: Book[];            // 已加入书架的书籍
  progress: Record<string, ReadingProgress>; // 书籍 URL 到进度的映射
  settings: {
    theme: string;              // 主题
    fontSize: number;           // 字体大小
    opacity: number;            // 默认透明度
    hideOnMouseOut: boolean;    // 鼠标移出时隐藏
    bossKey: string;            // 老板键配置
  };
}
```

---

## 3. 使用示例 (Code Examples)

### 搜索并添加书籍到书架
```typescript
async function searchAndAdd(keyword: string) {
  // 1. 搜索书籍
  const results = await ipcRenderer.invoke('book:search', keyword);
  if (results.length > 0) {
    const firstBook = results[0];
    
    // 2. 添加到书架
    await ipcRenderer.invoke('book:add-shelf', firstBook);
    console.log(`已添加: ${firstBook.name}`);
  }
}
```

### 阅读章节内容
```typescript
async function readChapter(chapter: Chapter) {
  // 1. 获取正文
  const content = await ipcRenderer.invoke('book:get-content', chapter.url);
  
  // 2. 更新 UI（渲染进程逻辑）
  renderContent(content);
  
  // 3. 保存进度
  await ipcRenderer.invoke('settings:update-progress', {
    bookUrl: chapter.bookUrl,
    chapterUrl: chapter.url,
    index: chapter.index
  });
}
```

### 导入 Legado 书源
```typescript
async function importFromUrl(url: string) {
  const response = await fetch(url);
  const sourceList = await response.json();
  
  const result = await ipcRenderer.invoke('source:import', sourceList);
  alert(`成功导入 ${result.count} 个书源`);
}
```
