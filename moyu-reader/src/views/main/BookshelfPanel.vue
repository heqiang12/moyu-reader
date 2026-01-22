<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'

// 定义事件
const emit = defineEmits<{
  (e: 'openBook', book: any): void
  (e: 'openDetail', book: any): void
}>()

// 搜索相关
const searchKeyword = ref('')

// 书架相关
const bookshelf = ref<any[]>([])

// 过滤后的书架列表
const filteredBookshelf = computed(() => {
  if (!searchKeyword.value.trim()) {
    return bookshelf.value
  }
  const keyword = searchKeyword.value.toLowerCase().trim()
  return bookshelf.value.filter(book => 
    book.name.toLowerCase().includes(keyword) || 
    (book.author && book.author.toLowerCase().includes(keyword))
  )
})

onMounted(async () => {
  await loadBookshelf()
})

// 加载书架
async function loadBookshelf() {
  const { electron } = window as any
  if (electron?.ipcRenderer) {
    bookshelf.value = await electron.ipcRenderer.invoke(electron.ipcChannels.GET_BOOKS)
    console.log('[Bookshelf] Loaded', bookshelf.value.length, 'books')
  }
}

// 刷新书架方法
function refreshBookshelf() {
  console.log('[Bookshelf] Refreshing bookshelf...')
  loadBookshelf()
}

// 供按钮调用的搜索方法
function handleSearch() {
  loadBookshelf()
}

// 开始阅读
async function startReading(book: any) {
  console.log('[Bookshelf] Start reading:', book.name)
  
  // 将书籍信息保存到 localStorage，供 ReaderView 读取
  localStorage.setItem('moyu-reader-current-book', JSON.stringify(book))
  
  // 显示阅读窗口
  const { electron } = window as any
  if (electron?.ipcRenderer) {
    electron.ipcRenderer.send(electron.ipcChannels.SHOW_READER)
  }
  
  // 触发事件通知父组件
  emit('openBook', book)
}

// 查看详情
function showDetails(book: any) {
  console.log('[Bookshelf] Show details:', book.name)
  emit('openDetail', book)
}

// 暴露方法给父组件
defineExpose({
  refreshBookshelf
})
</script>

<template>
  <div class="bookshelf-panel">
    <h2>书架</h2>
    <div class="search-section">
      <input 
        v-model="searchKeyword" 
        type="text" 
        placeholder="在书架中搜索已收藏的书籍..." 
        class="search-input" 
        @keyup.enter="handleSearch"
      />
      <button class="btn btn-primary" @click="handleSearch">搜索</button>
    </div>
    
    <div v-if="filteredBookshelf.length > 0" class="book-list">
      <div v-for="book in filteredBookshelf" :key="book.bookUrl" class="book-item">
        <div class="book-cover">
          <span>{{ book.name.charAt(0) }}</span>
        </div>
        <div class="book-info">
          <div class="book-name">{{ book.name }}</div>
          <div class="book-author">{{ book.author }}</div>
          <div class="book-source">{{ book.sourceName }}</div>
        </div>
        <div class="book-actions">
          <button class="btn btn-primary" @click="startReading(book)">开始阅读</button>
          <button class="btn btn-secondary" @click="showDetails(book)">详情</button>
        </div>
      </div>
    </div>
    
    <div v-else class="empty-state">
      <p>书架空空如也</p>
      <p>添加书籍到书架吧！</p>
    </div>
  </div>
</template>

<style scoped>
.bookshelf-panel { padding: 20px; }
h2 { margin-top: 0; color: var(--text-color, #333); }
.search-section { display: flex; gap: 10px; margin-bottom: 20px; }
.search-input { flex: 1; /* Other styles inherited from global */ }
.btn { padding: 8px 16px; border: none; border-radius: 4px; cursor: pointer; }
.btn-primary { background: #42b883; color: white; }
.btn-secondary { background: #f0f0f0; color: #333; }
.book-list { display: flex; flex-direction: column; gap: 12px; }
.book-item { display: flex; gap: 15px; padding: 15px; background: var(--header-bg, white); border-radius: 8px; color: var(--text-color, #333); border: 1px solid var(--border-color, #eee); }
.book-cover { width: 60px; height: 80px; background: #f5f5f5; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: bold; color: #999; }
.book-info { flex: 1; }
.book-name { font-weight: 600; font-size: 16px; margin-bottom: 4px; }
.book-author { color: var(--text-color, #666); opacity: 0.8; font-size: 14px; margin-bottom: 4px; }
.book-source { color: #999; font-size: 12px; }
.book-actions { display: flex; gap: 8px; flex-direction: column; justify-content: center; }
.empty-state { text-align: center; padding: 60px 20px; color: #999; }
</style>
