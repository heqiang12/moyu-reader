# 摸鱼阅读 (MoyuReader)

一款专为上班族设计的隐蔽式小说阅读器，支持 Legado（阅读）书源规则。

## 🌟 核心特性

- 🧩 **兼容 Legado 书源**：支持基于 CSS/XPath/JSONPath/Regex 的规则引擎，海量书源随心导入。
- 👁️ **隐蔽式阅读**：
  - **单行模式**：支持单行文字显示，自定义每行字数。
  - **鼠标感应**：鼠标移入显示，移出即隐，完美融入桌面环境。
  - **老板键**：一键快速隐藏窗口。
- 📦 **桌面整合**：
  - **系统托盘**：常驻系统托盘，支持快速操作。
  - **多窗口架构**：主窗口进行书架和书源管理，阅读窗口专注于低调阅读。
- ⚙️ **高度自定义**：字体、颜色、透明度、行宽等均可灵活配置。

## 📸 软件截图

*(此处预留软件截图占位符)*

## 🛠️ 技术栈

- **前端框架**: Vue 3 + TypeScript
- **跨平台外壳**: Electron
- **构建工具**: Vite
- **数据持久化**: electron-store
- **解析引擎**: 
  - CSS 选择器
  - XPath
  - JSONPath
  - 正则表达式 (Regex)

## 📁 项目结构

```text
yuedu/
├── src/
│   ├── main/           # Electron 主进程代码
│   │   ├── index.ts    # 入口文件
│   │   ├── ipc.ts      # IPC 通信处理
│   │   └── window.ts   # 窗口管理
│   ├── renderer/       # Electron 渲染进程 (Vue 3)
│   │   ├── main/       # 主窗口管理页面
│   │   ├── reader/     # 阅读器窗口页面
│   │   ├── components/ # 通用组件
│   │   └── store/      # 状态管理
│   └── common/         # 公用工具类与接口定义
├── docs/               # 项目文档
├── public/             # 静态资源
└── package.json        # 项目配置
```

## 🚀 快速开始

### 前置要求

- [Node.js](https://nodejs.org/) (建议 v16+)
- [pnpm](https://pnpm.io/) (推荐) 或 npm

### 安装与运行

1. 克隆项目
   ```bash
   git clone https://github.com/your-repo/yuedu.git
   cd yuedu
   ```

2. 安装依赖
   ```bash
   pnpm install
   ```

3. 开发环境运行
   ```bash
   pnpm dev
   ```

4. 打包构建
   ```bash
   pnpm build
   ```

## 📄 许可证

本项目采用 [MIT License](LICENSE) 开源。

---

*注意：本项目仅供学习交流使用，请勿用于任何商业用途。*
