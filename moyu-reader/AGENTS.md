# AGENTS.md - 开发规范指南

## 构建命令

```bash
# 开发模式（Vite + Electron）
npm run dev

# 完整构建（类型检查 + Vite 构建 + Electron 打包）
npm run build

# 预览构建产物
npm run preview

# Electron 开发（等同 dev）
npm run electron:dev

# Electron 独立构建
npm run electron:build
```

**注意**：本项目无测试套件，无需运行测试。

## 代码风格

### 语言与框架
- **Vue 3** 使用 `<script setup lang="ts">` 语法
- **TypeScript** 严格模式开启
- **Pinia** 状态管理，使用选项式 API（defineStore + state/getters/actions）
- **Vite 7 + TypeScript 5.9** 构建工具链

### TypeScript 规则
```json
// tsconfig.app.json 已启用
{
  "strict": true,
  "noUnusedLocals": true,
  "noUnusedParameters": true,
  "noFallthroughCasesInSwitch": true,
  "noUncheckedSideEffectImports": true
}
```
- 禁止使用 `any` 类型推断
- 禁止使用 `@ts-ignore`
- 接口命名使用 PascalCase（如 `Chapter`、`Book`）
- 类型导出统一到 `src/stores/*.ts`

### 文件结构
```
src/
├── stores/        # Pinia stores（状态管理）
├── views/         # 页面组件
├── components/    # 公共组件
├── router/        # Vue Router 配置
├── main.ts        # 应用入口
└── App.vue        # 根组件

electron/
├── main.ts        # Electron 主进程
└── preload.ts     # 预加载脚本
```

### 命名规范
- **组件文件**：PascalCase（如 `BookshelfPanel.vue`）
- **普通文件**：kebab-case（如 `reader-view.vue`）
- **变量/函数**：camelCase
- **常量**：UPPER_SNAKE_CASE 或 camelCase
- **Store 名称**：单数形式（如 `useReaderStore` → `'reader'`）

### 导入顺序
```typescript
// 1. Vue 核心
import { ref, computed, onMounted } from 'vue'

// 2. 框架库
import { defineStore } from 'pinia'
import { useRouter } from 'vue-router'

// 3. 内部模块
import { useReaderStore } from '@/stores/reader'

// 4. 类型定义（可与实现分离）
import type { Chapter, Book } from '@/types'
```

### 错误处理
- **禁止**：空 catch 块 `catch(e) {}`
- **推荐**：明确处理或向上抛出
- **异步操作**：使用 try/catch + async/await
- **Electron IPC**：异步调用时处理可能为 null 的情况

### 样式规范
- Vue 组件使用 `<style scoped>`
- CSS 类名使用 kebab-case
- 使用 CSS 变量实现主题（如 `var(--text-color, #333)`）
- 避免全局样式污染

### Electron 集成
- 主进程在 `electron/main.ts`
- 预加载脚本在 `electron/preload.ts`
- 渲染进程通过 `window.electron.ipcRenderer` 调用 IPC
- IPC 通道名使用常量（如 `electron.ipcChannels.SET_PROGRESS`）

### 特定模式
- **Pinia Store**：使用选项式 API，分离 state/getters/actions
- **组件通信**：`defineEmits` 定义事件，`defineExpose` 暴露方法
- **本地存储**：`localStorage` 存简单数据，`electron-store` 存持久化配置
- **控制台日志**：使用带模块前缀的日志（如 `console.log('[Bookshelf] Loaded', ...)`）

### 代码质量
- 运行 `vue-tsc -b` 进行类型检查后再提交
- 确保 `lsp_diagnostics` 无错误
- 遵循现有代码模式，保持一致性
