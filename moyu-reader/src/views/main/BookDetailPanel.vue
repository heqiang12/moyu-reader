<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import type { Chapter } from '../../stores/reader'

// Props
const props = defineProps<{
  book: any
}>()

// Emits
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'startReading', chapterIndex: number): void
}>()

// 状态
const chapters = ref<Chapter[]>([])
const isLoadingToc = ref(false)
const readingProgress = ref<{ chapterIndex: number; pageIndex: number } | null>(null)

onMounted(async () => {
  // 加载章节列表（如果已有）
  if (props.book.chapters && props.book.chapters.length > 0) {
    chapters.value = props.book.chapters
  }
  
  // 加载阅读进度
  await loadProgress()
})

// 加载阅读进度
async function loadProgress() {
  const { electron } = window as any
  if (electron?.ipcRenderer && props.book.id) {
    try {
      const progress = await electron.ipcRenderer.invoke(
        electron.ipcChannels.GET_PROGRESS,
        props.book.id
      )
      if (progress) {
        readingProgress.value = progress
      }
    } catch (e) {
      console.error('[BookDetail] Failed to load progress:', e)
    }
  }
}

// 获取目录
async function fetchToc() {
  isLoadingToc.value = true
  const { electron } = window as any
  
  try {
    // 调试：打印书籍所有字段
    console.log('[BookDetail] Book object:', JSON.stringify(props.book, null, 2))
    
    // 获取书籍 URL（兼容多种字段名）
    const bookData = props.book
    const bookUrl = bookData?.bookUrl || bookData?.url || bookData?.detailUrl || ''
    const sourceId = bookData?.sourceId || bookData?.bookSourceUrl || ''
    
    // 参数校验
    if (!bookUrl) {
      throw new Error(`书籍缺少 URL 信息。可用字段: ${Object.keys(bookData || {}).join(', ')}`)
    }
    if (!sourceId) {
      throw new Error(`书籍缺少书源信息。可用字段: ${Object.keys(bookData || {}).join(', ')}`)
    }
    
    console.log('[BookDetail] Fetching TOC:', { bookUrl, sourceId })
    
    // 详细检查 electron 对象
    if (!electron) {
      throw new Error('window.electron 未定义')
    }
    if (!electron.ipcRenderer) {
      throw new Error('electron.ipcRenderer 未定义')
    }
    if (!electron.ipcChannels) {
      throw new Error('electron.ipcChannels 未定义')
    }
    const tocChannel = electron.ipcChannels.GET_TOC || 'books:get-toc'
    console.log('[BookDetail] Using channel:', tocChannel)
    
    if (electron?.ipcRenderer) {
      // 1. 获取目录
      let result;
      try {
        // 使用 JSON 字符串传递，彻底规避 IPC 序列化问题
        const paramsObj = { bookUrl, sourceId }
        console.log('[BookDetail] Params object:', paramsObj)
        
        const paramsStr = JSON.stringify(paramsObj)
        console.log('[BookDetail] Params string:', paramsStr)
        
        if (paramsStr === undefined) {
          throw new Error('JSON.stringify 返回 undefined')
        }
        
        // 再次确认参数是有效的字符串
        if (typeof paramsStr !== 'string') {
          throw new Error(`paramsStr 类型错误: ${typeof paramsStr}`)
        }
        
        result = await electron.ipcRenderer.invoke(
          tocChannel, 
          paramsStr
        )
        console.log('[BookDetail] IPC result:', result)
      } catch (err: any) {
        console.error('[BookDetail] IPC invoke failed:', err)
        throw new Error(`IPC 调用失败: ${err.message}`)
      }
      
      if (result.success) {
        console.log('[BookDetail] TOC success, chapters count:', result.chapters?.length || 0)
        if (result.chapters?.length > 0) {
          console.log('[BookDetail] First 3 chapters:', JSON.stringify(result.chapters.slice(0, 3), null, 2))
        }
        chapters.value = result.chapters
        
        // 2. 更新书籍 (分离 try-catch)
        try {
          const updatedBook = JSON.parse(JSON.stringify({ ...props.book, chapters: result.chapters }))
          await electron.ipcRenderer.invoke(electron.ipcChannels.UPDATE_BOOK, updatedBook)
        } catch (updateErr) {
          console.error('[BookDetail] Failed to update book:', updateErr)
          // 更新失败不影响阅读，只打印日志
        }
      } else {
        console.error('[BookDetail] TOC failed:', result.error)
        throw new Error(result.error || '获取目录服务端报错')
      }
    }
  } catch (e: any) {
    console.error('[BookDetail] Failed to fetch TOC:', e)
    alert(`获取目录出错步骤: ${e.message || '未知错误'}`)
  } finally {
    isLoadingToc.value = false
  }
}

// 继续阅读（从上次位置）
function continueReading() {
  if (readingProgress.value) {
    startReading(readingProgress.value.chapterIndex)
  } else {
    startReading(0)
  }
}

// 开始阅读指定章节
function startReading(chapterIndex: number) {
  // 保存书籍和章节信息到 localStorage
  const bookWithChapters = { ...props.book, chapters: chapters.value }
  localStorage.setItem('moyu-reader-current-book', JSON.stringify(bookWithChapters))
  localStorage.setItem('moyu-reader-jump-to-chapter', String(chapterIndex))
  
  // 显示阅读窗口
  const { electron } = window as any
  if (electron?.ipcRenderer) {
    electron.ipcRenderer.send(electron.ipcChannels.SHOW_READER)
  }
  
  emit('startReading', chapterIndex)
}

// 格式化进度文本
const progressText = computed(() => {
  if (!readingProgress.value || !chapters.value.length) return '未开始阅读'
  const chapter = chapters.value[readingProgress.value.chapterIndex]
  return chapter ? `${chapter.title}` : `第 ${readingProgress.value.chapterIndex + 1} 章`
})
</script>

<template>
  <div class="book-detail-panel">
    <div class="detail-header">
      <button class="btn-back" @click="emit('close')">← 返回书架</button>
      <h2>{{ book.name }}</h2>
    </div>

    <div class="detail-content">
      <!-- 书籍信息 -->
      <div class="book-info-section">
        <div class="book-cover-large">
          <div v-if="book.coverUrl" class="cover-img">
            <img :src="book.coverUrl" :alt="book.name" @error="($event.target as HTMLImageElement).style.display='none'" />
          </div>
          <div v-else class="no-cover">{{ book.name.charAt(0) }}</div>
        </div>
        <div class="book-meta">
          <h3>{{ book.name }}</h3>
          <p class="author">作者：{{ book.author || '未知' }}</p>
          <p class="source">来源：{{ book.sourceName || book.sourceId }}</p>
          <p v-if="book.kind" class="kind">分类：{{ book.kind }}</p>
          <p v-if="book.intro" class="intro">{{ book.intro }}</p>
          
          <div class="action-buttons">
            <!-- 调试信息 -->
            <div style="font-size: 10px; color: #666; margin-top: 5px; background: #eee; padding: 5px; border-radius: 4px;">
              <div>URL: {{ book.bookUrl || '未定义' }}</div>
              <div>Source: {{ book.sourceId || book.bookSourceUrl || '未定义' }}</div>
            </div>
            
            <button 
              v-if="chapters.length > 0" 
              class="btn btn-primary" 
              @click="continueReading"
            >
              {{ readingProgress ? '继续阅读' : '开始阅读' }}
            </button>
            <button 
              v-if="chapters.length === 0" 
              class="btn btn-primary" 
              @click="fetchToc"
              :disabled="isLoadingToc"
            >
              {{ isLoadingToc ? '获取中...' : '获取目录' }}
            </button>
          </div>
          
          <p v-if="readingProgress" class="progress-info">
            上次阅读：{{ progressText }}
          </p>
        </div>
      </div>

      <!-- 目录列表 -->
      <div v-if="chapters.length > 0" class="toc-section">
        <h3>目录 ({{ chapters.length }} 章)</h3>
        <div class="chapter-list">
          <div 
            v-for="(chapter, index) in chapters" 
            :key="chapter.url"
            class="chapter-item"
            :class="{ 'is-current': readingProgress?.chapterIndex === index }"
            @click="startReading(index)"
          >
            <span class="chapter-index">{{ index + 1 }}</span>
            <span class="chapter-title">{{ chapter.title }}</span>
            <span v-if="readingProgress?.chapterIndex === index" class="current-badge">当前</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.book-detail-panel {
  padding: 20px;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.detail-header {
  margin-bottom: 20px;
}

.btn-back {
  background: transparent;
  border: 1px solid var(--border-color, #ddd);
  padding: 6px 12px;
  border-radius: 4px;
  cursor: pointer;
  margin-bottom: 10px;
  color: var(--text-color, #333);
}

.btn-back:hover {
  background: var(--bg-color, #f5f5f5);
}

.detail-header h2 {
  margin: 0;
  color: var(--text-color, #333);
}

.detail-content {
  flex: 1;
  overflow-y: auto;
}

.book-info-section {
  display: flex;
  gap: 20px;
  margin-bottom: 30px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--border-color, #eee);
}

.book-cover-large {
  width: 150px;
  height: 200px;
  flex-shrink: 0;
}

.cover-img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 8px;
}

.no-cover {
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 48px;
  font-weight: bold;
  color: white;
}

.book-meta {
  flex: 1;
}

.book-meta h3 {
  margin: 0 0 10px 0;
  font-size: 24px;
  color: var(--text-color, #333);
}

.book-meta p {
  margin: 5px 0;
  color: var(--text-color, #666);
  font-size: 14px;
}

.intro {
  margin-top: 10px;
  line-height: 1.6;
  color: var(--text-color, #555);
}

.action-buttons {
  margin-top: 15px;
  display: flex;
  gap: 10px;
}

.btn {
  padding: 10px 20px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
}

.btn-primary {
  background: #42b883;
  color: white;
}

.btn-primary:hover {
  background: #3aa876;
}

.btn-primary:disabled {
  background: #a0dcc2;
  cursor: not-allowed;
}

.progress-info {
  margin-top: 10px;
  padding: 8px 12px;
  background: #f0f9f5;
  border-left: 3px solid #42b883;
  color: #333;
  font-size: 13px;
}

.toc-section h3 {
  margin: 0 0 15px 0;
  color: var(--text-color, #333);
}

.chapter-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.chapter-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 15px;
  background: var(--bg-color, white);
  border: 1px solid var(--border-color, #eee);
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
}

.chapter-item:hover {
  background: #f0f9f5;
  border-color: #42b883;
}

.chapter-item.is-current {
  background: #e8f5f0;
  border-color: #42b883;
}

.chapter-index {
  width: 40px;
  text-align: center;
  font-weight: 600;
  color: #999;
  font-size: 13px;
}

.chapter-title {
  flex: 1;
  color: var(--text-color, #333);
  font-size: 14px;
}

.current-badge {
  padding: 2px 8px;
  background: #42b883;
  color: white;
  border-radius: 3px;
  font-size: 12px;
}
</style>
