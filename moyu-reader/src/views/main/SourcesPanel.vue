<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type { BookSource } from '../../../core/types'
import { useMessageBox } from '@/composables/useMessageBox'

const $msg = useMessageBox()

// 书源列表
const sources = ref<BookSource[]>([])
// 搜索关键词
const searchKeyword = ref('')
// 选中的书源
const selectedSource = ref<BookSource | null>(null)
// 对话框显示状态
const showImportDialog = ref(false)
const showDetailDialog = ref(false)
const showTestDialog = ref(false)

// 测试相关
const testingSource = ref<BookSource | null>(null)
const testResult = ref<any>(null)
const isTesting = ref(false)

// 批量选择相关
const selectedSources = ref<Set<string>>(new Set())
const isBatchMode = ref(false)

// 切换批量选择模式
function toggleBatchMode() {
  isBatchMode.value = !isBatchMode.value
  if (!isBatchMode.value) {
    selectedSources.value.clear()
  }
}

// 切换单个书源选中状态
function toggleSourceSelection(sourceUrl: string) {
  if (selectedSources.value.has(sourceUrl)) {
    selectedSources.value.delete(sourceUrl)
  } else {
    selectedSources.value.add(sourceUrl)
  }
}

// 全选
function selectAll() {
  filteredSources.value.forEach(source => {
    selectedSources.value.add(source.bookSourceUrl)
  })
}

// 取消全选
function deselectAll() {
  selectedSources.value.clear()
}

// 批量删除
async function batchDelete() {
  if (selectedSources.value.size === 0) {
    $msg.alert('请先选择要删除的书源')
    return
  }

  const count = selectedSources.value.size
  const confirmed = await $msg.confirm(`确定要删除选中的 ${count} 个书源吗？`, '确认删除')
  if (!confirmed) {
    return
  }

  try {
    const { electron } = window as any
    if (electron?.ipcRenderer) {
      for (const sourceUrl of selectedSources.value) {
        await electron.ipcRenderer.invoke(electron.ipcChannels.DELETE_SOURCE, sourceUrl)
      }
      await loadSources()
      selectedSources.value.clear()
      $msg.success(`成功删除 ${count} 个书源`)
    }
  } catch (e: any) {
    console.error('[SourcesPanel] 批量删除失败:', e)
    $msg.error(`删除失败: ${e.message}`)
  }
}

// 导入数据
const importData = ref('')
// 在线导入URL
const importUrl = ref('')
// 导入方式（'json' 或 'url'）
const importMode = ref<'json' | 'url'>('json')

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
  // 预置书源不可删除
  if (source.isPreset) {
    $msg.alert('预置书源不可删除')
    return
  }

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

// 测试书源
async function testSource(source: BookSource) {
  testingSource.value = source
  testResult.value = null
  showTestDialog.value = true
  isTesting.value = true

  try {
    console.log(`[SourcesPanel] Testing source: ${source.bookSourceName}`)
    const { electron } = window as any
    if (electron?.ipcRenderer) {
      const result = await electron.ipcRenderer.invoke(electron.ipcChannels.TEST_SOURCE, source.bookSourceUrl)
      testResult.value = result
      console.log('[SourcesPanel] Test result:', result)
    }
  } catch (e: any) {
    console.error('[SourcesPanel] Test error:', e)
    testResult.value = {
      success: false,
      error: e.message
    }
  } finally {
    isTesting.value = false
  }
}

// 打开导入对话框
function openImportDialog() {
  importData.value = ''
  importUrl.value = ''
  importMode.value = 'json'
  showImportDialog.value = true
}

// 导入书源（JSON模式）
async function importSources() {
  if (!importData.value.trim()) {
    $msg.alert('请输入书源数据')
    return
  }

  const { electron } = window as any
  if (electron?.ipcRenderer) {
    const result = await electron.ipcRenderer.invoke(electron.ipcChannels.IMPORT_SOURCES, importData.value)
    if (result.success) {
      $msg.success(`成功导入 ${result.count} 个书源`)
    } else {
      $msg.error(`导入失败: ${result.error}`)
    }
    await loadSources()
    showImportDialog.value = false
  }
}

// 从URL导入书源
async function importFromUrl() {
  if (!importUrl.value.trim()) {
    $msg.alert('请输入书源URL')
    return
  }

  try {
    console.log('[SourcesPanel] 从URL导入:', importUrl.value)
    const { electron } = window as any
    if (electron?.ipcRenderer) {
      // 调试：检查通道是否存在
      const channel = electron.ipcChannels.FETCH_URL
      console.log('[SourcesPanel] FETCH_URL channel:', channel)

      if (!channel) {
        throw new Error('FETCH_URL 通道未定义，请重启应用')
      }

      const result = await electron.ipcRenderer.invoke(channel, importUrl.value)
      console.log('[SourcesPanel] FETCH_URL result:', result)

      if (!result.success) {
        throw new Error(result.error || '请求失败')
      }

      let json = result.data

      // 如果返回的是字符串（JSON格式），尝试解析
      if (typeof json === 'string') {
        try {
          json = JSON.parse(json)
        } catch (e) {
          throw new Error('解析JSON失败')
        }
      }

      const jsonString = JSON.stringify(json)
      const importResult = await electron.ipcRenderer.invoke(electron.ipcChannels.IMPORT_SOURCES, jsonString)

      if (importResult.success) {
        $msg.success(`成功从URL导入 ${importResult.count} 个书源`)
      } else {
        $msg.error(`导入失败: ${importResult.error}`)
      }
      await loadSources()
      showImportDialog.value = false
    }
  } catch (e: any) {
    console.error('[SourcesPanel] URL导入失败:', e)
    $msg.error(`从URL导入失败: ${e.message}`)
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
        <button
          v-if="!isBatchMode"
          class="btn btn-secondary"
          @click="toggleBatchMode"
        >
          选择
        </button>
        <template v-else>
          <button class="btn btn-secondary" @click="selectAll">全选</button>
          <button class="btn btn-secondary" @click="deselectAll">取消</button>
          <button
            class="btn btn-danger"
            :disabled="selectedSources.size === 0"
            @click="batchDelete"
          >
            删除选中 ({{ selectedSources.size }})
          </button>
          <button class="btn btn-secondary" @click="toggleBatchMode">取消选择</button>
        </template>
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
            :class="{ disabled: !source.enabled, selected: selectedSources.has(source.bookSourceUrl) }"
          >
            <div v-if="isBatchMode" class="source-checkbox">
              <input
                type="checkbox"
                :checked="selectedSources.has(source.bookSourceUrl)"
                @change="toggleSourceSelection(source.bookSourceUrl)"
              />
            </div>
            <div class="source-info">
              <div class="source-name">{{ source.bookSourceName }}</div>
              <div class="source-url">{{ source.bookSourceUrl }}</div>
            </div>
              <div v-if="!isBatchMode" class="source-actions">
                <button
                  class="btn-icon"
                  :class="{ active: source.enabled }"
                  @click="toggleSource(source)"
                  title="启用/禁用"
                >
                  {{ source.enabled ? '✓' : '✗' }}
                </button>
                <button
                  class="btn-icon btn-detail"
                  @click="showSourceDetail(source)"
                  title="查看详情"
                >
                  详情
                </button>
                <button
                  class="btn-icon btn-test"
                  @click="testSource(source)"
                  title="检测有效性"
                >
                  检测
                </button>
                <button
                  v-if="!source.isPreset"
                  class="btn-icon btn-delete"
                  @click="deleteSource(source)"
                  title="删除"
                >
                  删除
                </button>
                <span
                  v-else
                  class="preset-badge"
                  title="预置书源，不可删除"
                >
                  预置
                </span>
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
        
        <!-- 导入模式切换 -->
        <div class="import-tabs">
          <button
            class="tab-button"
            :class="{ active: importMode === 'json' }"
            @click="importMode = 'json'"
          >
            粘贴JSON
          </button>
          <button
            class="tab-button"
            :class="{ active: importMode === 'url' }"
            @click="importMode = 'url'"
          >
            在线导入
          </button>
        </div>
        
        <!-- JSON模式 -->
        <div v-if="importMode === 'json'" class="import-mode">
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
        
        <!-- URL模式 -->
        <div v-if="importMode === 'url'" class="import-mode">
          <p class="dialog-hint">请输入书源JSON文件的URL地址</p>
          <input
            v-model="importUrl"
            type="text"
            class="import-url-input"
            placeholder="https://example.com/sources.json"
          />
          <p class="dialog-hint-small">示例: https://www.yckceo.com/yuedu/shuyuans/json/id/1035.json</p>
          <div class="dialog-actions">
            <button class="btn btn-secondary" @click="showImportDialog = false">取消</button>
            <button class="btn btn-primary" @click="importFromUrl">从URL导入</button>
          </div>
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
            <div v-if="selectedSource.isPreset" class="detail-row">
              <span class="label">类型:</span>
              <span class="value preset">预置书源（不可删除）</span>
            </div>
            <div v-if="selectedSource.presetVersion" class="detail-row">
              <span class="label">版本:</span>
              <span class="value">{{ selectedSource.presetVersion }}</span>
            </div>
          <div class="detail-row" v-if="selectedSource.baseUrl">
            <span class="label">基础URL:</span>
            <span class="value">{{ selectedSource.baseUrl }}</span>
          </div>
          
          <!-- 搜索规则 -->
          <div class="detail-section" v-if="selectedSource.ruleSearch">
            <h4>搜索规则</h4>
            <div class="rule-detail">
              <div class="detail-row" v-if="selectedSource.ruleSearch.searchUrl">
                <span class="label">搜索URL:</span>
                <span class="value code">{{ selectedSource.ruleSearch.searchUrl }}</span>
              </div>
              <div class="detail-row" v-if="selectedSource.ruleSearch.bookList">
                <span class="label">书籍列表:</span>
                <span class="value code">{{ selectedSource.ruleSearch.bookList }}</span>
              </div>
            </div>
          </div>
          
          <!-- 目录规则 -->
          <div class="detail-section" v-if="selectedSource.ruleToc">
            <h4>目录规则</h4>
            <div class="rule-detail">
              <div class="detail-row" v-if="selectedSource.ruleToc.chapterList">
                <span class="label">章节列表:</span>
                <span class="value code">{{ selectedSource.ruleToc.chapterList }}</span>
              </div>
              <div class="detail-row" v-if="selectedSource.ruleToc.chapterName">
                <span class="label">章节名称:</span>
                <span class="value code">{{ selectedSource.ruleToc.chapterName }}</span>
              </div>
              <div class="detail-row" v-if="selectedSource.ruleToc.chapterUrl">
                <span class="label">章节URL:</span>
                <span class="value code">{{ selectedSource.ruleToc.chapterUrl }}</span>
              </div>
            </div>
          </div>
          
          <!-- 原始JSON -->
          <div class="detail-section">
            <h4>原始JSON</h4>
            <pre class="json-preview">{{ JSON.stringify(selectedSource, null, 2) }}</pre>
          </div>
        </div>
        <div class="dialog-actions">
          <button class="btn btn-secondary" @click="showDetailDialog = false">关闭</button>
        </div>
      </div>
    </div>

    <!-- 检测对话框 -->
    <div v-if="showTestDialog && testingSource" class="dialog-overlay" @click="showTestDialog = false">
      <div class="dialog dialog-large" @click.stop>
        <h3>书源检测 - {{ testingSource.bookSourceName }}</h3>

        <div v-if="isTesting" class="test-loading">
          <p>正在检测书源有效性...</p>
          <p class="test-hint">这可能需要 10-30 秒</p>
        </div>

        <div v-else-if="testResult" class="test-result">
          <div class="test-summary">
            <div class="summary-item" :class="{ success: testResult.success, failed: !testResult.success }">
              <span class="summary-label">总体结果:</span>
              <span class="summary-value">{{ testResult.success ? '通过' : '失败' }}</span>
            </div>
            <div class="summary-item" v-if="testResult.error">
              <span class="summary-label">错误信息:</span>
              <span class="summary-value error">{{ testResult.error }}</span>
            </div>
            <div class="summary-item">
              <span class="summary-label">检测耗时:</span>
              <span class="summary-value">{{ testResult.duration }}ms</span>
            </div>
          </div>

          <div class="test-steps">
            <h4>详细步骤</h4>

            <div class="step-item" :class="{ success: testResult.tests.search.passed, failed: !testResult.tests.search.passed }">
              <div class="step-header">
                <span class="step-status">{{ testResult.tests.search.passed ? '✓' : '✗' }}</span>
                <span class="step-name">搜索功能</span>
                <span class="step-time">{{ testResult.tests.search.duration }}ms</span>
              </div>
              <div v-if="testResult.tests.search.data" class="step-data">
                <p>找到书籍: {{ testResult.tests.search.data.bookName }}</p>
              </div>
              <div v-if="testResult.tests.search.error" class="step-error">
                {{ testResult.tests.search.error }}
              </div>
            </div>

            <div class="step-item" :class="{ success: testResult.tests.toc.passed, failed: !testResult.tests.toc.passed }">
              <div class="step-header">
                <span class="step-status">{{ testResult.tests.toc.passed ? '✓' : '✗' }}</span>
                <span class="step-name">目录获取</span>
                <span class="step-time">{{ testResult.tests.toc.duration }}ms</span>
              </div>
              <div v-if="testResult.tests.toc.data" class="step-data">
                <p>章节: {{ testResult.tests.toc.data.chapterName }}</p>
                <p>总计: {{ testResult.tests.toc.data.totalChapters }} 章</p>
              </div>
              <div v-if="testResult.tests.toc.error" class="step-error">
                {{ testResult.tests.toc.error }}
              </div>
            </div>

            <div class="step-item" :class="{ success: testResult.tests.content.passed, failed: !testResult.tests.content.passed }">
              <div class="step-header">
                <span class="step-status">{{ testResult.tests.content.passed ? '✓' : '✗' }}</span>
                <span class="step-name">正文获取</span>
                <span class="step-time">{{ testResult.tests.content.duration }}ms</span>
              </div>
              <div v-if="testResult.tests.content.data" class="step-data">
                <p>正文长度: {{ testResult.tests.content.data.contentLength }} 字符</p>
                <p>预览: {{ testResult.tests.content.data.preview }}...</p>
              </div>
              <div v-if="testResult.tests.content.error" class="step-error">
                {{ testResult.tests.content.error }}
              </div>
            </div>
          </div>
        </div>

        <div class="dialog-actions">
          <button class="btn btn-secondary" @click="showTestDialog = false">关闭</button>
          <button
            v-if="!isTesting && testingSource"
            class="btn btn-primary"
            @click="testSource(testingSource)"
          >
            重新检测
          </button>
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

.btn-danger {
  background: #f56c6c;
  color: #fff;
}

.btn-danger:hover {
  background: #f23c3c;
}

.btn-danger:disabled {
  background: #fab6b6;
  cursor: not-allowed;
}

.btn-icon {
  padding: 4px 8px;
  background: transparent;
  border: 1px solid #ddd;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  transition: all 0.2s;
  color: #333;
}

.btn-icon:hover {
  background: #f5f5f5;
}

.btn-icon.active {
  border-color: #42b883;
  color: #42b883;
}

.btn-icon.btn-detail {
  color: #409eff;
}

.btn-icon.btn-detail:hover {
  background: #ecf5ff;
  border-color: #409eff;
  color: #409eff;
}

.btn-icon.btn-test {
  color: #e6a23c;
}

.btn-icon.btn-test:hover {
  background: #fdf6ec;
  border-color: #e6a23c;
  color: #e6a23c;
}

.btn-icon.btn-delete:hover {
  border-color: #f56c6c;
  color: #f56c6c;
}

.preset-badge {
  display: inline-flex;
  align-items: center;
  padding: 4px 8px;
  background: #e6a23c;
  color: #fff;
  border-radius: 4px;
  font-size: 12px;
  cursor: help;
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

.source-item.selected {
  border-color: #409eff;
  background: #ecf5ff;
}

.source-checkbox {
  margin-right: 12px;
}

.source-checkbox input {
  width: 18px;
  height: 18px;
  cursor: pointer;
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

.detail-row .value.preset {
  color: #e6a23c;
  font-weight: 500;
}

.dialog-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

.detail-section {
  margin-top: 20px;
  padding-top: 15px;
  border-top: 1px solid #eee;
}

.detail-section h4 {
  margin: 0 0 10px 0;
  font-size: 14px;
  color: #666;
}

.rule-detail {
  background: #f8f9fa;
  border-radius: 4px;
  padding: 10px;
}

.rule-detail .detail-row {
  margin-bottom: 8px;
}

.rule-detail .detail-row:last-child {
  margin-bottom: 0;
}

.rule-detail .label {
  min-width: 100px;
}

.rule-detail .code {
  font-family: monospace;
  font-size: 12px;
  word-break: break-all;
  color: #e83e8c;
}

.json-preview {
  background: #f8f9fa;
  border-radius: 4px;
  padding: 10px;
  font-family: monospace;
  font-size: 11px;
  max-height: 300px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
}

.import-tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 15px;
  border-bottom: 2px solid #f0f0f0;
}

.tab-button {
  padding: 8px 16px;
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  cursor: pointer;
  font-size: 14px;
  color: #666;
  transition: all 0.2s;
  margin-bottom: -2px;
}

.tab-button:hover {
  color: #42b883;
}

.tab-button.active {
  color: #42b883;
  border-bottom-color: #42b883;
  font-weight: 500;
}

.import-mode {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.import-url-input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--border-color, #ddd);
  border-radius: 4px;
  font-size: 14px;
}

.dialog-hint-small {
  color: #999;
  font-size: 12px;
  margin: -8px 0 0 0;
}

.test-loading {
  text-align: center;
  padding: 40px 20px;
  color: #666;
}

.test-hint {
  font-size: 14px;
  color: #999;
  margin-top: 8px;
}

.test-result {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.test-summary {
  background: #f8f9fa;
  border-radius: 8px;
  padding: 16px;
}

.summary-item {
  display: flex;
  gap: 12px;
  margin-bottom: 8px;
}

.summary-item:last-child {
  margin-bottom: 0;
}

.summary-label {
  font-weight: 500;
  color: #666;
  min-width: 80px;
}

.summary-value {
  flex: 1;
  color: var(--text-color, #333);
}

.summary-value.error {
  color: #f56c6c;
}

.test-steps h4 {
  margin: 0 0 12px 0;
  font-size: 14px;
  color: #666;
}

.step-item {
  background: #fff;
  border: 1px solid #ddd;
  border-radius: 6px;
  padding: 12px;
  margin-bottom: 12px;
}

.step-item.success {
  border-color: #42b883;
  background: #f0fdf4;
}

.step-item.failed {
  border-color: #f56c6c;
  background: #fef2f2;
}

.step-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.step-status {
  font-size: 18px;
  font-weight: bold;
  min-width: 20px;
}

.step-item.success .step-status {
  color: #42b883;
}

.step-item.failed .step-status {
  color: #f56c6c;
}

.step-name {
  font-weight: 500;
  flex: 1;
  color: var(--text-color, #333);
}

.step-time {
  font-size: 12px;
  color: #999;
}

.step-data {
  padding: 8px 0 0 28px;
  font-size: 13px;
  color: #666;
}

.step-data p {
  margin: 4px 0;
}

.step-error {
  padding: 8px 0 0 28px;
  font-size: 13px;
  color: #f56c6c;
}
</style>
