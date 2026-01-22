<script setup lang="ts">
import { onMounted, watch, onBeforeUnmount } from 'vue'
import { useSettingsStore } from '../../stores/settings'
import { useReaderStore } from '../../stores/reader'

const settingsStore = useSettingsStore()
const readerStore = useReaderStore()

// 自动保存进度定时器
let saveProgressTimer: ReturnType<typeof setTimeout> | null = null

// 监听设置变化，重新分行
watch(
  () => settingsStore.charsPerLine,
  (newCharsPerLine) => {
    readerStore.splitContent(newCharsPerLine)
  }
)

// 监听章节内容变化，重新分行
watch(
  () => readerStore.chapterContent,
  () => {
    readerStore.splitContent(settingsStore.charsPerLine)
  }
)

// 监听阅读位置变化，自动保存进度（防抖）
watch(
  () => [readerStore.currentLineIndex, readerStore.currentChapterIndex],
  () => {
    if (saveProgressTimer) {
      clearTimeout(saveProgressTimer)
    }
    saveProgressTimer = setTimeout(() => {
      readerStore.saveProgress()
    }, 2000) // 2秒后保存
  }
)

onMounted(async () => {
  // 尝试从 localStorage 加载书籍
  const savedBookStr = localStorage.getItem('moyu-reader-current-book')
  if (savedBookStr) {
    try {
      const savedBook = JSON.parse(savedBookStr)
      if (savedBook && savedBook.name) {
        readerStore.setCurrentBook({
          id: savedBook.id,
          name: savedBook.name,
          author: savedBook.author,
          coverUrl: savedBook.coverUrl,
          intro: savedBook.intro,
          sourceId: savedBook.sourceId,
          bookUrl: savedBook.bookUrl,
          chapters: savedBook.chapters || [],
        })

        // 检查是否有章节数据
        if (!savedBook.chapters || savedBook.chapters.length === 0) {
          // 暂无章节数据，显示提示内容
          console.log('[ReaderView] 书籍无章节数据，显示提示内容')
          readerStore.chapterContent = `《${savedBook.name}》\n\n` +
            `作者：${savedBook.author || '未知'}\n\n` +
            `来源：${savedBook.sourceName || savedBook.sourceId}\n\n` +
            `---\n\n` +
            `该书籍尚未获取章节列表。\n\n` +
            `功能开发中：需要先获取目录才能阅读正文内容。\n\n` +
            `您可以在书籍详情页点击"获取目录"来加载章节列表。`
          readerStore.splitContent(80)
        } else {
          // 有章节数据，尝试恢复阅读进度
          const jumpToChapter = localStorage.getItem('moyu-reader-jump-to-chapter')
          if (jumpToChapter) {
            // 有指定章节，直接跳转
            const chapterIndex = parseInt(jumpToChapter, 10)
            if (!isNaN(chapterIndex)) {
              await readerStore.loadChapter(chapterIndex)
              localStorage.removeItem('moyu-reader-jump-to-chapter')
            } else {
              await readerStore.loadChapter(0)
            }
          } else {
            // 无指定章节，恢复上次进度
            console.log('[ReaderView] 恢复上次阅读进度')
            await readerStore.restoreProgress()
            
            // 如果没有保存的进度，加载第一章
            if (readerStore.currentChapterIndex === 0 && readerStore.currentLineIndex === 0) {
              await readerStore.loadChapter(0)
            }
          }
        }
      }
    } catch (e) {
      console.error('加载书籍失败:', e)
      // 使用模拟数据
      initMockBook()
    }
  } else {
    initMockBook()
  }

  // 绑定键盘事件
  window.addEventListener('keydown', handleKeydown)
})

function initMockBook() {
  const mockBook = {
    id: 'mock-book-1',
    name: '摸鱼阅读示例小说',
    author: '摸鱼君',
    bookUrl: '',
    sourceId: 'mock-source',
    chapters: Array.from({ length: 10 }, (_, i) => ({
      url: `/chapter/${i + 1}`,
      title: `第${i + 1}章 示例章节`,
      index: i,
    })),
  }

  readerStore.setCurrentBook(mockBook)
  readerStore.loadChapter(0)
}

onBeforeUnmount(() => {
  // 清理定时器
  if (saveProgressTimer) {
    clearTimeout(saveProgressTimer)
    saveProgressTimer = null
  }

  // 移除键盘事件监听
  window.removeEventListener('keydown', handleKeydown)

  // 保存最后进度
  readerStore.saveProgress()
})

// 键盘事件处理
const handleKeydown = (e: KeyboardEvent) => {
  switch (e.key) {
    case 'ArrowDown':
    case 'Enter':
    case ' ': // 空格键
      e.preventDefault()
      readerStore.nextLine()
      break
    case 'ArrowUp':
      e.preventDefault()
      readerStore.prevLine()
      break
    case 'PageDown':
      e.preventDefault()
      // 多行模式下翻页，单行模式下翻行
      const linesToNext = readerStore.multiLineMode ? readerStore.linesPerPage : 1
      for (let i = 0; i < linesToNext; i++) {
        readerStore.nextLine()
      }
      break
    case 'PageUp':
      e.preventDefault()
      // 多行模式下翻页，单行模式下翻行
      const linesToPrev = readerStore.multiLineMode ? readerStore.linesPerPage : 1
      for (let i = 0; i < linesToPrev; i++) {
        readerStore.prevLine()
      }
      break
    case 'ArrowRight':
      e.preventDefault()
      readerStore.nextChapter()
      break
    case 'ArrowLeft':
      e.preventDefault()
      readerStore.prevChapter()
      break
    case 'Escape':
      // 按 ESC 关闭阅读窗口
      const { electron } = window as any
      if (electron?.ipcRenderer) {
        electron.ipcRenderer.send(electron.ipcChannels.HIDE_READER)
      }
      break
    case 'Home':
      // 跳转到本章开头
      e.preventDefault()
      readerStore.jumpToLine(0)
      break
    case 'End':
      // 跳转到本章末尾
      e.preventDefault()
      readerStore.jumpToLine(readerStore.totalLines - 1)
      break
  }
}

// 鼠标滚轮事件处理
const handleWheel = (e: WheelEvent) => {
  e.preventDefault()
  if (e.deltaY > 0) {
    readerStore.nextLine()
  } else {
    readerStore.prevLine()
  }
}

// 点击事件处理（左侧点上一行，右侧点下一行）
const handleClick = (e: MouseEvent) => {
  const readerWindow = e.currentTarget as HTMLElement
  const rect = readerWindow.getBoundingClientRect()
  const centerX = rect.width / 2

  if (e.clientX < centerX) {
    // 点击左侧，上一行
    readerStore.prevLine()
  } else {
    // 点击右侧，下一行
    readerStore.nextLine()
  }
}
</script>

<template>
  <div
    ref="windowRef"
    class="reader-window"
    :style="{
      opacity: settingsStore.opacity / 100,
    }"
    @wheel="handleWheel"
    @click="handleClick"
  >
    <div
      class="reader-content"
      :style="{
        fontFamily: settingsStore.fontFamily,
      }"
    >
      <div
        v-for="(line, index) in readerStore.currentDisplayLines"
        :key="index"
        class="reader-line"
        :style="{
          fontSize: `${settingsStore.fontSize}px`,
          height: `${settingsStore.fontSize * 1.5}px`,
          lineHeight: `${settingsStore.fontSize * 1.5}px`,
        }"
      >
        {{ line }}
      </div>

      <!-- 空占位，确保显示至少一行 -->
      <div v-if="readerStore.currentDisplayLines.length === 0" class="empty-state">
        <span class="placeholder">正在加载...</span>
      </div>
    </div>

    <!-- 阅读信息栏（显示章节进度） -->
    <div
      v-if="readerStore.multiLineMode"
      class="info-bar"
      :style="{
        fontSize: `${Math.max(10, settingsStore.fontSize - 4)}px`,
      }"
    >
      <span v-if="readerStore.currentChapter">
        {{ readerStore.currentChapter.title }}
      </span>
      <span class="separator">|</span>
      <span>{{ readerStore.currentPage }}/{{ readerStore.totalPages }}</span>
    </div>
  </div>
</template>

<style scoped>
.reader-window {
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: transparent;
  user-select: none; /* 禁止选中文本 */
}

.reader-content {
  width: 100%;
  min-height: 100%;
  padding: 0 10px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  background: rgba(255, 255, 255, 0.9);
  backdrop-filter: blur(10px);
  transition: opacity 0.3s ease;
}

.reader-line {
  margin: 0;
  padding: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: #333;
  font-weight: normal;
}

.empty-state {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
}

.placeholder {
  color: #999;
  font-size: 14px;
  opacity: 0.5;
}

.info-bar {
  position: absolute;
  bottom: 0;
  right: 10px;
  padding: 2px 5px;
  background: rgba(0, 0, 0, 0.6);
  color: rgba(255, 255, 255, 0.9);
  border-radius: 4px 4px 0 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 80%;
  pointer-events: none;
}

.separator {
  margin: 0 5px;
}

/* 暗主题支持 */
:global(.dark) .reader-content {
  background: rgba(30, 30, 30, 0.95);
}

:global(.dark) .reader-line {
  color: #eee;
}
</style>
