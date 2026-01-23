<script setup lang="ts">
import { ref, onUnmounted } from 'vue'
import type { SearchBook } from '../../../core/types'
import { useMessageBox } from '@/composables/useMessageBox'

const $msg = useMessageBox()

// 状态
const keyword = ref('')
const isSearching = ref(false)
const searchResults = ref<SearchBook[]>([])
const hasSearched = ref(false)
let searchTimeout: ReturnType<typeof setTimeout> | null = null
let progressCheckInterval: ReturnType<typeof setInterval> | null = null // 用于监控进度的定时器

// 用于去重的 Set
const seenBooks = new Set<string>()

// 最后一次收到进度的时间
let lastProgressTime = Date.now()

// 添加去重逻辑的进度回调
const onProgress = (results: any[]) => {
  // 更新最后收到进度的时间
  lastProgressTime = Date.now()
  console.log('[SEARCH-FRONTEND] Received progress:', results.length, 'books')
  
  // 空数组表示一个批次完成或搜索结束标记
  if (results.length === 0) {
    console.log('[SEARCH-FRONTEND] Received empty progress (batch/session end marker)')
    return
  }
  
  // 过滤掉已经显示过的书籍（根据 bookUrl + sourceId 去重）
  const newResults = results.filter(book => {
    const key = `${book.bookUrl}::${book.sourceId}`
    if (seenBooks.has(key)) {
      console.log('[SEARCH-FRONTEND] Skipping duplicate:', book.name)
      return false
    }
    seenBooks.add(key)
    return true
  })
  
  if (newResults.length > 0) {
    searchResults.value = [...searchResults.value, ...newResults]
    console.log('[SEARCH-FRONTEND] Added', newResults.length, 'new books, total:', searchResults.value.length)
  }
}

const onComplete = (totalCount: number) => {
  console.log('[SEARCH-FRONTEND] Search complete, total count:', totalCount, 'displayed:', searchResults.value.length)
  
  // 强制结束搜索状态
  isSearching.value = false
  clearSearchListeners()
  
  // 清理超时定时器
  if (searchTimeout) {
    clearTimeout(searchTimeout)
    searchTimeout = null
  }
  
  // 清理进度监控定时器
  if (progressCheckInterval) {
    clearInterval(progressCheckInterval)
    progressCheckInterval = null
  }
}

// Register listeners once on component mount
function registerSearchListeners() {
  const { electron } = window as any
  if (!electron?.ipcRenderer) {
    console.error('[SEARCH-FRONTEND] ipcRenderer not available')
    return
  }

  const progressChannel = electron.ipcChannels.SEARCH_BOOKS_PROGRESS || 'books:search-progress'
  const completeChannel = electron.ipcChannels.SEARCH_BOOKS_COMPLETE || 'books:search-complete'

  console.log('[SEARCH-FRONTEND] Registering listeners:', progressChannel, completeChannel)
  
  electron.ipcRenderer.on(progressChannel, onProgress)
  electron.ipcRenderer.on(completeChannel, onComplete)
}

// Clear listeners
function clearSearchListeners() {
  const { electron } = window as any
  if (!electron?.ipcRenderer) return

  const progressChannel = electron.ipcChannels.SEARCH_BOOKS_PROGRESS || 'books:search-progress'
  const completeChannel = electron.ipcChannels.SEARCH_BOOKS_COMPLETE || 'books:search-complete'

  electron.ipcRenderer.removeListener(progressChannel, onProgress)
  electron.ipcRenderer.removeListener(completeChannel, onComplete)
}

// Register on mount
registerSearchListeners()

// Clean up on unmount
onUnmounted(() => {
  clearSearchListeners()
  if (searchTimeout) {
    clearTimeout(searchTimeout)
  }
  if (progressCheckInterval) {
    clearInterval(progressCheckInterval)
  }
})

// 搜索
async function handleSearch() {
  if (!keyword.value.trim()) return

  // 重置状态
  isSearching.value = true
  hasSearched.value = true
  searchResults.value = []
  seenBooks.clear() // 清理去重 Set
  lastProgressTime = Date.now() // 重置最后进度时间

  try {
    const { electron } = window as any
    if (electron?.ipcRenderer) {
      const channel = electron.ipcChannels.SEARCH_BOOKS || 'books:search'
      
      console.log('[SEARCH-FRONTEND] Starting search:', keyword.value.trim())
      
      // 清理之前的超时
      if (searchTimeout) {
        clearTimeout(searchTimeout)
      }
      
      // 发起搜索 (结果通过已注册的事件流式返回)
      electron.ipcRenderer.invoke(channel, keyword.value.trim())
        .then((allResults: SearchBook[]) => {
          console.log('[SEARCH-FRONTEND] Invoke returned:', allResults?.length || 0, 'results')
        })
        .catch((e: any) => {
          console.error('[SEARCH-FRONTEND] Search invoke error:', e)
          isSearching.value = false
        })
      
      // 启动进度监控定时器
      let progressCheckInterval: ReturnType<typeof setInterval> | null = null
      
      // 每 3 秒检查一次进度
      progressCheckInterval = setInterval(() => {
        if (!isSearching.value) {
          if (progressCheckInterval) {
            clearInterval(progressCheckInterval)
            progressCheckInterval = null
          }
          return
        }
        
        const timeSinceLastProgress = Date.now() - lastProgressTime
        
        // 如果超过 12 秒没有收到任何进度，强制结束搜索
        if (timeSinceLastProgress > 12000) {
          console.log('[SEARCH-FRONTEND] No progress for 12s, forcing complete')
          if (progressCheckInterval) {
            clearInterval(progressCheckInterval)
            progressCheckInterval = null
          }
          isSearching.value = false
        } else {
          console.log('[SEARCH-FRONTEND] Still waiting for progress:', timeSinceLastProgress, 'ms')
        }
      }, 3000)
      
      // 总超时保护：50 秒后强制结束（作为兜底）
      searchTimeout = setTimeout(() => {
        console.log('[SEARCH-FRONTEND] Total timeout (50s) reached')
        if (progressCheckInterval) {
          clearInterval(progressCheckInterval)
          progressCheckInterval = null
        }
        if (isSearching.value) {
          isSearching.value = false
        }
      }, 50000)
      
    } else {
      console.error('[SEARCH-FRONTEND] ipcRenderer not available')
      isSearching.value = false
    }
  } catch (e: any) {
    console.error('[SEARCH-FRONTEND] Search failed:', e)
    $msg.error(`Search failed: ${e.message || 'Unknown error'}`)
    isSearching.value = false
  }
}

// 添加到书架
async function addToBookshelf(book: SearchBook) {
  try {
    const { electron } = window as any
    if (electron?.ipcRenderer) {
      // 转换为 Book 对象格式
      // 生成唯一 ID（兼容各种环境）
      const generateId = () => {
        if (typeof crypto !== 'undefined' && crypto.randomUUID) {
          return crypto.randomUUID()
        }
        // 备选方案：使用时间戳 + 随机数
        return Date.now().toString(36) + Math.random().toString(36).substring(2, 9)
      }
      
      const bookToAdd = {
        ...book,
        id: generateId(),
        chapters: [] // 初始没有章节
      }

      await electron.ipcRenderer.invoke(electron.ipcChannels.ADD_BOOK, bookToAdd)
      $msg.success(`已添加 "${book.name}" 到书架`)
    }
  } catch (e) {
    console.error('Failed to add book:', e)
    $msg.error('添加失败')
  }
}

// 格式化简介
function formatIntro(intro?: string) {
  if (!intro) return '暂无简介'
  return intro.length > 100 ? intro.slice(0, 100) + '...' : intro
}
</script>

<template>
  <div class="search-panel">
    <div class="search-header">
      <h2 class="panel-title">网络搜书</h2>
      <div class="search-box">
        <input 
          v-model="keyword" 
          type="text" 
          class="search-input" 
          placeholder="输入书名或作者..." 
          @keyup.enter="handleSearch"
          :disabled="isSearching"
        />
        <button 
          class="btn btn-primary search-btn" 
          @click="handleSearch"
          :disabled="isSearching"
        >
          {{ isSearching ? '搜索中...' : '搜索' }}
        </button>
      </div>
    </div>

    <div class="search-content">
      <!-- Loading -->
      <div v-if="isSearching" class="loading-state">
        <div class="spinner"></div>
        <p>正在全力搜索全网书源，请稍候...</p>
      </div>

      <!-- Results -->
      <div v-else-if="searchResults.length > 0" class="results-list">
        <div v-for="book in searchResults" :key="book.bookUrl + book.sourceId" class="book-card">
          <div class="book-cover">
            <img v-if="book.coverUrl" :src="book.coverUrl" alt="cover" @error="($event.target as HTMLImageElement).style.display='none'" />
            <div v-else class="no-cover">无封面</div>
          </div>
          <div class="book-info">
            <h3 class="book-title">{{ book.name }}</h3>
            <div class="book-meta">
              <span class="author">👤 {{ book.author }}</span>
              <span class="kind" v-if="book.kind">🏷️ {{ book.kind }}</span>
              <span class="source">🌐 {{ book.sourceName }}</span>
            </div>
            <div class="last-chapter" v-if="book.lastChapter">最新: {{ book.lastChapter }}</div>
            <p class="book-intro">{{ formatIntro(book.intro) }}</p>
          </div>
          <div class="book-actions">
            <button class="btn btn-outline" @click="addToBookshelf(book)">+ 加入书架</button>
          </div>
        </div>
      </div>

      <!-- Empty State -->
      <div v-else-if="hasSearched" class="empty-state">
        <p>未找到相关书籍</p>
        <p class="hint">尝试更换关键词，或在书源管理中导入更多有效书源</p>
      </div>

      <!-- Initial State -->
      <div v-else class="initial-state">
        <p>🔍 输入关键词开始搜索</p>
        <p class="hint">搜索将聚合所有已启用书源的结果</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.search-panel {
  padding: 20px;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.search-header {
  margin-bottom: 20px;
}

.panel-title {
  margin-top: 0;
  margin-bottom: 1.5rem;
  font-size: 1.5rem;
  color: var(--text-color, #333);
}

.search-box {
  display: flex;
  gap: 10px;
  max-width: 600px;
}

.search-input {
  flex: 1;
  padding: 10px 15px;
  border: 1px solid var(--border-color, #ddd);
  border-radius: 4px;
  font-size: 16px;
  background: var(--bg-color, #fff);
  color: var(--text-color, #333);
}

.search-btn {
  padding: 0 25px;
  white-space: nowrap;
}

.search-content {
  flex: 1;
  overflow-y: auto;
}

.results-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
  gap: 20px;
  padding-bottom: 20px;
}

.book-card {
  display: flex;
  background: var(--bg-color, #fff);
  border: 1px solid var(--border-color, #eee);
  border-radius: 8px;
  padding: 15px;
  gap: 15px;
  transition: all 0.2s;
}

.book-card:hover {
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
  border-color: #42b883;
}

.book-cover {
  width: 80px;
  height: 110px;
  flex-shrink: 0;
  background: #f0f0f0;
  border-radius: 4px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.book-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.no-cover {
  font-size: 12px;
  color: #999;
  text-align: center;
}

.book-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.book-title {
  margin: 0 0 5px 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--text-color, #333);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.book-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: #666;
  margin-bottom: 5px;
}

.kind {
  background: #f0f0f0;
  padding: 1px 4px;
  border-radius: 3px;
}

.last-chapter {
  font-size: 12px;
  color: #888;
  margin-bottom: 5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.book-intro {
  font-size: 13px;
  color: #555;
  line-height: 1.4;
  margin: 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.book-actions {
  display: flex;
  align-items: center; /* 垂直居中 */
  justify-content: center; /* 如果只有按钮，也可以居中，或者 flex-start */
  padding-left: 5px;
}

.btn {
  padding: 8px 16px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
}

.btn-primary {
  background: #42b883;
  color: #fff;
}

.btn-primary:active {
  background: #3aa876;
}

.btn-primary:disabled {
  background: #a0dcc2;
  cursor: not-allowed;
}

.btn-outline {
  background: transparent;
  border: 1px solid #42b883;
  color: #42b883;
  padding: 6px 12px; /* 稍微小一点 */
  font-size: 13px;
  white-space: nowrap;
}

.btn-outline:hover {
  background: #f0f9f5;
}

.loading-state, .empty-state, .initial-state {
  text-align: center;
  padding: 60px 0;
  color: #666;
}

.spinner {
  width: 30px;
  height: 30px;
  border: 3px solid #f3f3f3;
  border-top: 3px solid #42b883;
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin: 0 auto 15px;
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

.hint {
  font-size: 14px;
  color: #999;
}
</style>
