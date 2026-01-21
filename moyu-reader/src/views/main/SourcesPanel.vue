<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type { BookSource } from '../../../core/types'

// 书源列表
const sources = ref<BookSource[]>([])
// 搜索关键词
const searchKeyword = ref('')
// 选中的书源
const selectedSource = ref<BookSource | null>(null)
// 对话框显示状态
const showImportDialog = ref(false)
const showDetailDialog = ref(false)

// 导入数据
const importData = ref('')

// 过滤后的书源列表
const filteredSources = computed(() => {
  if (!searchKeyword.value) {
    return sources.value
  }
  const keyword = searchKeyword.value.toLowerCase()
  return sources.value.filter(
    (source) =>
      source.bookSourceName.toLowerCase().includes(keyword) ||
      source.bookSourceUrl.toLowerCase().includes(keyword) ||
      (source.bookSourceGroup && source.bookSourceGroup.toLowerCase().includes(keyword))
  )
})

// 按分组分组的书源
const groupedSources = computed(() => {
  const groups = new Map<string, BookSource[]>()
  
  filteredSources.value.forEach((source) => {
    const group = source.bookSourceGroup || '未分组'
    if (!groups.has(group)) {
      groups.set(group, [])
    }
    groups.get(group)!.push(source)
  })
  
  return groups
})

// 统计信息
const totalCount = computed(() => sources.value.length)
const enabledCount = computed(() => sources.value.filter(s => s.enabled).length)
const disabledCount = computed(() => sources.value.filter(s => !s.enabled).length)

onMounted(async () => {
  await loadSources()
})

// 加载书源列表
async function loadSources() {
  const { electron } = window as any
  if (electron?.ipcRenderer) {
    sources.value = await electron.ipcRenderer.invoke(electron.ipcChannels.GET_SOURCES)
  }
}

// 切换书源状态
async function toggleSource(source: BookSource) {
  source.enabled = !source.enabled
  
  const { electron } = window as any
  if (electron?.ipcRenderer) {
    await electron.ipcRenderer.invoke(electron.ipcChannels.UPDATE_SOURCE, source)
  }
}

// 删除书源
async function deleteSource(source: BookSource) {
  if (!confirm(`确定要删除书源"${source.bookSourceName}"吗？`)) {
    return
  }
  
  const { electron } = window as any
  if (electron?.ipcRenderer) {
    await electron.ipcRenderer.invoke(electron.ipcChannels.DELETE_SOURCE, source.bookSourceUrl)
    await loadSources()
  }
}

// 显示书源详情
function showSourceDetail(source: BookSource) {
  selectedSource.value = source
  showDetailDialog.value = true
}

// 打开导入对话框
function openImportDialog() {
  importData.value = ''
  showImportDialog.value = true
}

// 导入书源
async function importSources() {
  if (!importData.value.trim()) {
    alert('请输入书源数据')
    return
  }
  
  const { electron } = window as any
  if (electron?.ipcRenderer) {
    await electron.ipcRenderer.invoke(electron.ipcChannels.IMPORT_SOURCES, importData.value)
    // TODO: 显示导入结果
    await loadSources()
    showImportDialog.value = false
  }
}

// 导出书源
function exportSources() {
  const { electron } = window as any
  if (electron?.ipcRenderer) {
    const json = JSON.stringify(filteredSources.value, null, 2)
    // TODO: 下载文件
    console.log('导出:', json)
  }
}

// 启用所有书源
async function enableAll() {
  for (const source of sources.value) {
    source.enabled = true
    const { electron } = window as any
    if (electron?.ipcRenderer) {
      await electron.ipcRenderer.invoke(electron.ipcChannels.UPDATE_SOURCE, source)
    }
  }
  await loadSources()
}

// 禁用所有书源
async function disableAll() {
  for (const source of sources.value) {
    source.enabled = false
    const { electron } = window as any
    if (electron?.ipcRenderer) {
      await electron.ipcRenderer.invoke(electron.ipcChannels.UPDATE_SOURCE, source)
    }
  }
  await loadSources()
}
</script>

<template>
  <div class="sources-panel">
    <header class="panel-header">
      <h2>书源管理</h2>
      <div class="header-stats">
        <span class="stat">总计: {{ totalCount }}</span>
        <span class="stat enabled">启用: {{ enabledCount }}</span>
        <span class="stat disabled">禁用: {{ disabledCount }}</span>
      </div>
    </header>

    <div class="toolbar">
      <div class="search-box">
        <input
          v-model="searchKeyword"
          type="text"
          placeholder="筛选已导入的书源..."
          class="search-input"
        />
      </div>
      <div class="actions">
        <button class="btn btn-secondary" @click="enableAll">启用全部</button>
        <button class="btn btn-secondary" @click="disableAll">禁用全部</button>
        <button class="btn btn-primary" @click="exportSources">导出</button>
        <button class="btn btn-primary" @click="openImportDialog">导入</button>
      </div>
    </div>

    <div class="sources-content">
      <div v-for="([group, groupSources]) in groupedSources" :key="group" class="group">
        <h3 class="group-title">{{ group }}</h3>
        <div class="source-list">
          <div
            v-for="source in groupSources"
            :key="source.bookSourceUrl"
            class="source-item"
            :class="{ disabled: !source.enabled }"
          >
            <div class="source-info">
              <div class="source-name">{{ source.bookSourceName }}</div>
              <div class="source-url">{{ source.bookSourceUrl }}</div>
            </div>
            <div class="source-actions">
              <button
                class="btn-icon"
                :class="{ active: source.enabled }"
                @click="toggleSource(source)"
                title="启用/禁用"
              >
                {{ source.enabled ? '✓' : '✗' }}
              </button>
              <button
                class="btn-icon"
                @click="showSourceDetail(source)"
                title="查看详情"
              >
                ℹ
              </button>
              <button
                class="btn-icon delete"
                @click="deleteSource(source)"
                title="删除"
              >
                🗑
              </button>
            </div>
          </div>
        </div>
      </div>
      
      <div v-if="filteredSources.length === 0" class="empty-state">
        <p>没有找到书源</p>
        <p>点击"导入"按钮添加书源</p>
      </div>
    </div>

    <!-- 导入对话框 -->
    <div v-if="showImportDialog" class="dialog-overlay" @click="showImportDialog = false">
      <div class="dialog" @click.stop>
        <h3>导入书源</h3>
        <p class="dialog-hint">请粘贴书源 JSON 数据（支持 Legado 格式）</p>
        <textarea
          v-model="importData"
          class="import-textarea"
          rows="10"
          placeholder='{"bookSourceUrl": "...", "bookSourceName": "..."}'
        ></textarea>
        <div class="dialog-actions">
          <button class="btn btn-secondary" @click="showImportDialog = false">取消</button>
          <button class="btn btn-primary" @click="importSources">导入</button>
        </div>
      </div>
    </div>

    <!-- 详情对话框 -->
    <div v-if="showDetailDialog && selectedSource" class="dialog-overlay" @click="showDetailDialog = false">
      <div class="dialog dialog-large" @click.stop>
        <h3>书源详情</h3>
        <div class="source-detail">
          <div class="detail-row">
            <span class="label">名称:</span>
            <span class="value">{{ selectedSource.bookSourceName }}</span>
          </div>
          <div class="detail-row">
            <span class="label">URL:</span>
            <span class="value">{{ selectedSource.bookSourceUrl }}</span>
          </div>
          <div class="detail-row" v-if="selectedSource.bookSourceGroup">
            <span class="label">分组:</span>
            <span class="value">{{ selectedSource.bookSourceGroup }}</span>
          </div>
          <div class="detail-row">
            <span class="label">状态:</span>
            <span class="value" :class="{ enabled: selectedSource.enabled }">
              {{ selectedSource.enabled ? '启用' : '禁用' }}
            </span>
          </div>
          <div class="detail-row" v-if="selectedSource.baseUrl">
            <span class="label">基础URL:</span>
            <span class="value">{{ selectedSource.baseUrl }}</span>
          </div>
        </div>
        <div class="dialog-actions">
          <button class="btn btn-secondary" @click="showDetailDialog = false">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sources-panel {
  padding: 20px;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
  padding-bottom: 15px;
  border-bottom: 1px solid var(--border-color, #ddd);
}

.panel-header h2 {
  margin: 0;
  font-size: 1.5rem;
  color: var(--text-color, #333);
}

.header-stats {
  display: flex;
  gap: 15px;
}

.stat {
  font-size: 14px;
  color: #666;
}

.stat.enabled {
  color: #42b883;
}

.stat.disabled {
  color: #f56c6c;
}

.toolbar {
  display: flex;
  gap: 15px;
  margin-bottom: 20px;
  align-items: center;
}

.search-box {
  flex: 1;
}

.search-input {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid var(--border-color, #ddd);
  border-radius: 4px;
  font-size: 14px;
}

.actions {
  display: flex;
  gap: 8px;
}

.btn {
  padding: 8px 16px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  transition: all 0.2s;
}

.btn-primary {
  background: #42b883;
  color: #fff;
}

.btn-primary:hover {
  background: #3aa876;
}

.btn-secondary {
  background: #f0f0f0;
  color: #333;
}

.btn-secondary:hover {
  background: #e0e0e0;
}

.btn-icon {
  padding: 4px 8px;
  background: transparent;
  border: 1px solid #ddd;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  transition: all 0.2s;
}

.btn-icon:hover {
  background: #f5f5f5;
}

.btn-icon.active {
  border-color: #42b883;
  color: #42b883;
}

.btn-icon.delete:hover {
  border-color: #f56c6c;
  color: #f56c6c;
}

.sources-content {
  max-height: calc(100vh - 250px);
  overflow-y: auto;
}

.group {
  margin-bottom: 30px;
}

.group-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-color, #333);
  margin: 0 0 10px 0;
  padding: 10px 0;
  border-bottom: 2px solid #f0f0f0;
}

.source-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.source-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  background: #fff;
  border-radius: 8px;
  transition: all 0.2s;
  border: 1px solid transparent;
}

.source-item:hover {
  border-color: #42b883;
  box-shadow: 0 2px 8px rgba(66, 184, 131, 0.1);
}

.source-item.disabled {
  opacity: 0.6;
}

.source-info {
  flex: 1;
  min-width: 0;
}

.source-name {
  font-size: 15px;
  font-weight: 500;
  color: var(--text-color, #333);
  margin-bottom: 4px;
}

.source-url {
  font-size: 12px;
  color: #999;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.source-actions {
  display: flex;
  gap: 4px;
}

.empty-state {
  text-align: center;
  padding: 60px 20px;
  color: #999;
}

.empty-state p {
  margin: 8px 0;
}

.dialog-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.dialog {
  background: #fff;
  border-radius: 8px;
  padding: 24px;
  max-width: 600px;
  width: 90%;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.2);
}

.dialog-large {
  max-width: 800px;
}

.dialog h3 {
  margin-top: 0;
  margin-bottom: 15px;
  font-size: 1.25rem;
  color: var(--text-color, #333);
}

.dialog-hint {
  color: #666;
  font-size: 14px;
  margin-bottom: 15px;
}

.import-textarea {
  width: 100%;
  padding: 12px;
  border: 1px solid var(--border-color, #ddd);
  border-radius: 4px;
  font-family: monospace;
  font-size: 13px;
  resize: vertical;
}

.source-detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 20px;
}

.detail-row {
  display: flex;
  gap: 12px;
}

.detail-row .label {
  min-width: 80px;
  font-weight: 500;
  color: #666;
}

.detail-row .value {
  flex: 1;
  color: var(--text-color, #333);
}

.detail-row .value.enabled {
  color: #42b883;
  font-weight: 500;
}

.dialog-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
</style>
