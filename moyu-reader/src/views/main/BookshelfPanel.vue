<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useMessageBox } from '@/composables/useMessageBox'

const $msg = useMessageBox()

// 定义事件
const emit = defineEmits<{
  (e: 'openBook', book: any): void
  (e: 'openDetail', book: any): void
}>()

// 搜索相关
const searchKeyword = ref('')

// 书架相关
const bookshelf = ref<any[]>([])

// 批量选择相关
const selectedBooks = ref<Set<string>>(new Set())
const isBatchMode = ref(false)

// 切换批量选择模式
function toggleBatchMode() {
  isBatchMode.value = !isBatchMode.value
  if (!isBatchMode.value) {
    selectedBooks.value.clear()
  }
}

// 切换单个书籍选中状态
function toggleBookSelection(bookUrl: string) {
  if (selectedBooks.value.has(bookUrl)) {
    selectedBooks.value.delete(bookUrl)
  } else {
    selectedBooks.value.add(bookUrl)
  }
}

// 全选
function selectAllBooks() {
  filteredBookshelf.value.forEach(book => {
    selectedBooks.value.add(book.bookUrl)
  })
}

// 取消全选
function deselectAllBooks() {
  selectedBooks.value.clear()
}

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

// 删除单个书籍
async function deleteBook(book: any) {
  if (!confirm(`确定要删除《${book.name}》吗？`)) {
    return
  }
  
  const { electron } = window as any
  if (electron?.ipcRenderer) {
    await electron.ipcRenderer.invoke(electron.ipcChannels.DELETE_BOOK, book.id)
    await loadBookshelf()
  }
}

// 批量删除
async function batchDeleteBooks() {
  if (selectedBooks.value.size === 0) {
    $msg.alert('请先选择要删除的书籍')
    return
  }

  const confirmed = await $msg.confirm(`确定要删除选中的 ${selectedBooks.value.size} 本书吗？`, '确认删除')
  if (!confirmed) {
    return
  }

  try {
    const { electron } = window as any
    if (electron?.ipcRenderer) {
      for (const bookUrl of selectedBooks.value) {
        // 需要找到对应的 book id
        const book = bookshelf.value.find(b => b.bookUrl === bookUrl)
        if (book) {
          await electron.ipcRenderer.invoke(electron.ipcChannels.DELETE_BOOK, book.id)
        }
      }
      await loadBookshelf()
      selectedBooks.value.clear()
      isBatchMode.value = false
      $msg.success(`成功删除 ${selectedBooks.value.size} 本书`)
    }
  } catch (e: any) {
    console.error('[Bookshelf] 批量删除失败:', e)
    $msg.error(`删除失败: ${e.message}`)
  }
}

// 暴露方法给父组件
defineExpose({
  refreshBookshelf
})
</script>

<template>
  <div class="bookshelf-panel">
    <h2>书架</h2>
    
    <div class="toolbar">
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
      <div class="actions">
        <template v-if="!isBatchMode">
          <button class="btn btn-secondary" @click="toggleBatchMode">选择</button>
        </template>
        <template v-else>
          <button class="btn btn-secondary" @click="selectAllBooks">全选</button>
          <button class="btn btn-secondary" @click="deselectAllBooks">取消</button>
          <button
            class="btn btn-danger"
            :disabled="selectedBooks.size === 0"
            @click="batchDeleteBooks"
          >
            删除选中 ({{ selectedBooks.size }})
          </button>
          <button class="btn btn-secondary" @click="toggleBatchMode">取消选择</button>
        </template>
      </div>
    </div>

    <div v-if="filteredBookshelf.length > 0" class="book-list">
      <div
        v-for="book in filteredBookshelf"
        :key="book.bookUrl"
        class="book-item"
        :class="{ selected: selectedBooks.has(book.bookUrl) }"
      >
        <div v-if="isBatchMode" class="book-checkbox">
          <input
            type="checkbox"
            :checked="selectedBooks.has(book.bookUrl)"
            @change="toggleBookSelection(book.bookUrl)"
          />
        </div>
        <div class="book-cover">
          <span>{{ book.name.charAt(0) }}</span>
        </div>
        <div class="book-info">
          <div class="book-name">{{ book.name }}</div>
          <div class="book-author">{{ book.author }}</div>
          <div class="book-source">{{ book.sourceName }}</div>
        </div>
        <div v-if="!isBatchMode" class="book-actions">
          <button class="btn btn-primary" @click="startReading(book)">开始阅读</button>
          <button class="btn btn-secondary" @click="showDetails(book)">详情</button>
          <button class="btn btn-danger" @click="deleteBook(book)">删除</button>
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

.toolbar {
  display: flex;
  gap: 15px;
  margin-bottom: 20px;
  align-items: center;
}

.search-section {
  flex: 1;
  display: flex;
  gap: 10px;
}

.search-input { flex: 1; }

.actions {
  display: flex;
  gap: 8px;
}

.btn { padding: 8px 16px; border: none; border-radius: 4px; cursor: pointer; }
.btn-primary { background: #42b883; color: white; }
.btn-secondary { background: #f0f0f0; color: #333; }
.btn-danger { background: #f56c6c; color: white; }
.btn-danger:hover { background: #f23c3c; }
.btn-danger:disabled { background: #fab6b6; cursor: not-allowed; }

.book-list { display: flex; flex-direction: column; gap: 12px; }
.book-item {
  display: flex;
  gap: 15px;
  padding: 15px;
  background: var(--header-bg, white);
  border-radius: 8px;
  color: var(--text-color, #333);
  border: 1px solid var(--border-color, #eee);
  transition: all 0.2s;
}

.book-item:hover {
  border-color: #42b883;
}

.book-item.selected {
  border-color: #409eff;
  background: #ecf5ff;
}

.book-checkbox {
  display: flex;
  align-items: center;
}

.book-checkbox input {
  width: 18px;
  height: 18px;
  cursor: pointer;
}

.book-cover { width: 60px; height: 80px; background: #f5f5f5; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: bold; color: #999; }
.book-info { flex: 1; }
.book-name { font-weight: 600; font-size: 16px; margin-bottom: 4px; }
.book-author { color: var(--text-color, #666); opacity: 0.8; font-size: 14px; margin-bottom: 4px; }
.book-source { color: #999; font-size: 12px; }
.book-actions { display: flex; gap: 8px; flex-direction: column; justify-content: center; }
.empty-state { text-align: center; padding: 60px 20px; color: #999; }
</style>
