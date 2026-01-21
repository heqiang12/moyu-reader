import { defineStore } from 'pinia'

export interface Chapter {
  url: string
  title: string
  index: number
}

export interface Book {
  id: string
  name: string
  author: string
  coverUrl?: string
  intro?: string
  sourceId: string
  bookUrl: string
  chapters: Chapter[]
}

export const useReaderStore = defineStore('reader', {
  state: () => ({
    // 当前阅读的书籍
    currentBook: null as Book | null,
    // 当前章节（索引）
    currentChapterIndex: 0,
    // 当前显示的行（索引）
    currentLineIndex: 0,
    // 章节内容（原始文本）
    chapterContent: '',
    // 分行后的文本数组
    displayLines: [] as string[],
    // 每页显示的行数
    linesPerPage: 1,
    // 多行模式（false = 单行模式，true = 多行模式）
    multiLineMode: false,
  }),

  getters: {
    // 当前章节
    currentChapter: (state) => {
      if (!state.currentBook) return null
      return state.currentBook.chapters[state.currentChapterIndex] || null
    },

    // 总章节数
    totalChapters: (state) => {
      return state.currentBook?.chapters.length || 0
    },

    // 总行数
    totalLines: (state) => {
      return state.displayLines.length
    },

    // 当前页数（多行模式下）
    currentPage: (state) => {
      return Math.floor(state.currentLineIndex / state.linesPerPage) + 1
    },

    // 总页数
    totalPages: (state) => {
      return Math.ceil(state.displayLines.length / state.linesPerPage) || 1
    },

    // 当前页显示的行
    currentDisplayLines: (state) => {
      if (state.multiLineMode) {
        const start = state.currentLineIndex
        const end = Math.min(start + state.linesPerPage, state.displayLines.length)
        return state.displayLines.slice(start, end)
      }
      // 单行模式只显示当前行
      return state.displayLines[state.currentLineIndex] ? [state.displayLines[state.currentLineIndex]] : []
    },
  },

  actions: {
    // 设置当前书籍
    setCurrentBook(book: Book) {
      this.currentBook = book
      this.currentChapterIndex = 0
      this.currentLineIndex = 0
    },

    // 加载章节
    async loadChapter(chapterIndex: number) {
      if (!this.currentBook) return

      if (chapterIndex < 0 || chapterIndex >= this.currentBook.chapters.length) {
        return
      }

      this.currentChapterIndex = chapterIndex
      this.currentLineIndex = 0

      // TODO: 这里需要调用解析引擎获取章节内容
      // 暂时使用模拟数据
      const chapter = this.currentBook.chapters[chapterIndex]
      if (chapter) {
        this.chapterContent = this.getMockContent(chapter.title)
      }

      // 保存阅读进度
      await this.saveProgress()
    },

    // 模拟章节内容（实际开发时替换为真实内容获取）
    getMockContent(title: string): string {
      return title + '\n\n' +
        '这是第一章的示例内容。在实际应用中，这里将通过书源规则引擎爬取真实的小说内容。\n\n' +
        '阅读器支持单行和多行两种显示模式。单行模式下，窗口高度可以设置得很小，完美隐蔽在桌面上。多行模式下可以显示多行内容，适合不介意被发现时使用。\n\n' +
        '鼠标移入窗口时会显示内容，移出后会自动隐藏。按 Ctrl + ` 键可以快速隐藏窗口，这是您的老板键。\n\n' +
        '每行显示的字数可以在设置中调整，默认 80 字。您可以根据窗口大小自由调整。\n\n' +
        '继续阅读更多模拟内容...\n\n' +
        '摸鱼阅读支持 Legado 阅读书源的规则格式，这意味着您可以导入海量的书源。支持的规则类型包括：\n' +
        '1. CSS 选择器 - 用于解析 HTML 元素\n' +
        '2. XPath - 基于路径的 XML/HTML 查询语言\n' +
        '3. JSONPath - 用于解析 JSON 数据\n' +
        '4. 正则表达式 - 最灵活的文本匹配规则\n\n' +
        '您可以自由切换不同的书源，搜索自己喜欢的小说。所有书源都可以通过主窗口导入和管理。\n\n' +
        '阅读进度会自动保存，下次打开时会恢复到上次阅读的位置。您也可以手动跳转到任意章节。\n\n' +
        '字体大小、字体家族、主题颜色、透明度等都可以自定义，打造专属您的阅读体验。\n\n' +
        '希望您喜欢摸鱼阅读！'
    },

    // 分行处理
    splitContent(charsPerLine: number) {
      if (!this.chapterContent) {
        this.displayLines = []
        return
      }

      const lines: string[] = []
      let currentLine = ''

      for (const char of this.chapterContent) {
        // 处理换行符
        if (char === '\n') {
          lines.push(currentLine)
          currentLine = ''
          continue
        }

        currentLine += char

        // 达到每行字数限制
        if (currentLine.length >= charsPerLine) {
          lines.push(currentLine)
          currentLine = ''
        }
      }

      // 添加最后一行
      if (currentLine) {
        lines.push(currentLine)
      }

      this.displayLines = lines
    },

    // 下一行
    nextLine() {
      if (this.currentLineIndex < this.displayLines.length - 1) {
        this.currentLineIndex++
      } else if (this.currentChapterIndex < this.totalChapters - 1) {
        // 当前章节读完了，自动进入下一章
        this.loadChapter(this.currentChapterIndex + 1)
      }
    },

    // 上一行
    prevLine() {
      if (this.currentLineIndex > 0) {
        this.currentLineIndex--
      }
    },

    // 下一章
    nextChapter() {
      if (this.currentChapterIndex < this.totalChapters - 1) {
        this.loadChapter(this.currentChapterIndex + 1)
      }
    },

    // 上一章
    prevChapter() {
      if (this.currentChapterIndex > 0) {
        this.loadChapter(this.currentChapterIndex - 1)
      }
    },

    // 跳转到指定行
    jumpToLine(lineIndex: number) {
      if (lineIndex >= 0 && lineIndex < this.displayLines.length) {
        this.currentLineIndex = lineIndex
      }
    },

    // 跳转到指定章节
    jumpToChapter(chapterIndex: number) {
      this.loadChapter(chapterIndex)
    },

    // 切换多行/单行模式
    toggleMultiLineMode(mode?: boolean) {
      this.multiLineMode = mode !== undefined ? mode : !this.multiLineMode
      this.linesPerPage = this.multiLineMode ? 5 : 1
    },

    // 保存阅读进度
    async saveProgress() {
      if (!this.currentBook) return

      // 调用 IPC 保存进度到 electron-store
      const { electron } = window as any
      if (electron?.ipcRenderer) {
        await electron.ipcRenderer.invoke(electron.ipcChannels.SET_PROGRESS, {
          bookId: this.currentBook.id,
          chapterIndex: this.currentChapterIndex,
          pageIndex: Math.floor(this.currentLineIndex / this.linesPerPage),
        })
      }
    },

    // 恢复阅读进度
    async restoreProgress() {
      if (!this.currentBook) return

      const { electron } = window as any
      if (electron?.ipcRenderer) {
        const progress = await electron.ipcRenderer.invoke(
          electron.ipcChannels.GET_PROGRESS,
          this.currentBook.id
        )
        if (progress && progress.chapterIndex >= 0) {
          this.currentChapterIndex = progress.chapterIndex
          this.currentLineIndex = progress.pageIndex * this.linesPerPage
          await this.loadChapter(this.currentChapterIndex)
        }
      }
    },
  },
})
