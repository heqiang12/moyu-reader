<script setup lang="ts">
import { ref, watch, onMounted, nextTick } from 'vue'
import { useSettingsStore } from '../../stores/settings'
import { useReaderStore } from '../../stores/reader'
import SourcesPanel from './SourcesPanel.vue'
import BookshelfPanel from './BookshelfPanel.vue'
import NetworkSearchPanel from './NetworkSearchPanel.vue'
import BookDetailPanel from './BookDetailPanel.vue'

const settingsStore = useSettingsStore()
const readerStore = useReaderStore()

// 标签页
const activeTab = ref('bookshelf') // 默认显示书架

// 书籍详情
const selectedBook = ref<any>(null)
const showDetail = ref(false)

// 书架组件引用（用于刷新）
const bookshelfPanelRef = ref<InstanceType<typeof BookshelfPanel> | null>(null)

// 阅读器设置表单
const fontSize = ref(settingsStore.fontSize)
const charsPerLine = ref(settingsStore.charsPerLine)
const fontFamily = ref(settingsStore.fontFamily)
const opacity = ref(settingsStore.opacity)
const hideDelay = ref(settingsStore.hideDelay)
const multiLineMode = ref(readerStore.multiLineMode)

// 应用设置
const applySettings = async () => {
  settingsStore.updateSettings({
    fontSize: fontSize.value,
    charsPerLine: charsPerLine.value,
    fontFamily: fontFamily.value,
    opacity: opacity.value,
    hideDelay: hideDelay.value,
  })
  readerStore.toggleMultiLineMode(multiLineMode.value)

  // 调整阅读窗口大小
  const { electron } = window as any
  if (electron?.ipcRenderer) {
    await electron.ipcRenderer.invoke(electron.ipcChannels.SET_SETTINGS, settingsStore.$state)
    electron.ipcRenderer.send(electron.ipcChannels.RESIZE_READER, {
      charsPerLine: charsPerLine.value,
      fontSize: fontSize.value,
      multiLineMode: multiLineMode.value,
    })
  }
}

// 监听设置保存，重新应用
watch(
  () => settingsStore.theme,
  (newTheme) => {
    if (newTheme === 'dark') {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
  },
  { immediate: true }
)

// 重置为默认设置
const resetSettings = () => {
  fontSize.value = 16
  charsPerLine.value = 80
  fontFamily.value = 'sans-serif'
  opacity.value = 90
  hideDelay.value = 500
  multiLineMode.value = false

  applySettings()
}

// 预设字体
const fonts = [
  { name: '系统默认', value: 'sans-serif' },
  { name: '衬线字体', value: 'serif' },
  { name: '等宽字体', value: 'monospace' },
  { name: '微软雅黑', value: 'Microsoft YaHei, sans-serif' },
  { name: '宋体', value: 'SimSun, serif' },
]

// 快捷键说明
const shortcuts = [
  { key: 'Ctrl + `', desc: '显示/隐藏阅读窗口（老板键）' },
  { key: '↓ / Enter', desc: '下一行' },
  { key: '↑', desc: '上一行' },
  { key: 'PageDown', desc: '下一页（多行模式）' },
  { key: 'PageUp', desc: '上一页（多行模式）' },
  { key: '→', desc: '下一章' },
  { key: '←', desc: '上一章' },
  { key: 'Esc', desc: '关闭阅读窗口' },
]

// 监听 tab 切换，刷新对应面板数据
watch(activeTab, async (newTab) => {
  if (newTab === 'bookshelf' && bookshelfPanelRef.value) {
    // 切换到书架时刷新数据
    await nextTick()
    bookshelfPanelRef.value.refreshBookshelf()
  }
})

// 打开书籍详情
function openBookDetail(book: any) {
  selectedBook.value = book
  showDetail.value = true
}

// 关闭书籍详情
function closeBookDetail() {
  showDetail.value = false
  selectedBook.value = null
}

// 页面加载时初始化设置
onMounted(async () => {
  const { electron } = window as any
  if (electron?.ipcRenderer) {
    const savedSettings = await electron.ipcRenderer.invoke(electron.ipcChannels.GET_SETTINGS)
    if (savedSettings) {
      settingsStore.updateSettings(savedSettings)
      fontSize.value = savedSettings.fontSize
      charsPerLine.value = savedSettings.charsPerLine
      fontFamily.value = savedSettings.fontFamily
      opacity.value = savedSettings.opacity
      hideDelay.value = savedSettings.hideDelay

      // 调整阅读窗口大小
      electron.ipcRenderer.send(electron.ipcChannels.RESIZE_READER, {
        charsPerLine: savedSettings.charsPerLine,
        fontSize: savedSettings.fontSize,
        multiLineMode: multiLineMode.value,
      })
    }
  }
})
</script>

<template>
  <div class="main-window">
    <header class="header">
      <h1>摸鱼阅读</h1>
      <div class="header-actions">
        <button class="btn btn-primary" @click="activeTab = 'reader'">阅读器设置</button>
        <button class="btn btn-primary" @click="activeTab = 'bookshelf'">书架</button>
        <button class="btn btn-primary" @click="activeTab = 'search'">网络搜书</button>
        <button class="btn btn-primary" @click="activeTab = 'sources'">书源</button>
        <button class="btn btn-secondary" @click="activeTab = 'shortcuts'">快捷键</button>
      </div>
    </header>

    <main class="main-content">
      <!-- 阅读器设置 -->
      <div v-show="activeTab === 'reader'" class="settings-panel">
        <h2 class="panel-title">阅读器设置</h2>

        <div class="setting-group">
          <h3 class="setting-group-title">显示设置</h3>

          <div class="setting-item">
            <label>显示模式</label>
            <div class="mode-toggle">
              <label class="toggle-label">
                <input type="radio" v-model="multiLineMode" :value="false" />
                <span>单行模式</span>
              </label>
              <label class="toggle-label">
                <input type="radio" v-model="multiLineMode" :value="true" />
                <span>多行模式</span>
              </label>
            </div>
            <div class="setting-hint">
              {{ multiLineMode ? '显示多行内容，适合不隐蔽时使用' : '显示单行内容，高度极小，完美隐蔽' }}
            </div>
          </div>

          <div class="setting-item">
            <label for="fontSize">字体大小: {{ fontSize }}px</label>
            <input
              id="fontSize"
              type="range"
              v-model.number="fontSize"
              min="12"
              max="32"
              step="1"
              class="setting-slider"
            />
          </div>

          <div class="setting-item">
            <label for="charsPerLine">每行字数: {{ charsPerLine }}</label>
            <input
              id="charsPerLine"
              type="range"
              v-model.number="charsPerLine"
              min="20"
              max="200"
              step="5"
              class="setting-slider"
            />
          </div>

          <div class="setting-item">
            <label for="opacity">窗口透明度: {{ opacity }}%</label>
            <input
              id="opacity"
              type="range"
              v-model.number="opacity"
              min="50"
              max="100"
              step="5"
              class="setting-slider"
            />
          </div>

          <div class="setting-item">
            <label for="fontFamily">字体</label>
            <select id="fontFamily" v-model="fontFamily" class="setting-select">
              <option v-for="font in fonts" :key="font.value" :value="font.value">
                {{ font.name }}
              </option>
            </select>
          </div>

          <div class="setting-item">
            <label for="theme">
              <input id="theme" type="checkbox" v-model="settingsStore.theme" true-value="dark" false-value="light" />
              使用暗黑主题
            </label>
          </div>

          <div class="setting-item">
            <label for="hideDelay">隐藏延迟: {{ hideDelay }}ms</label>
            <input
              id="hideDelay"
              type="range"
              v-model.number="hideDelay"
              min="100"
              max="2000"
              step="100"
              class="setting-slider"
            />
            <div class="setting-hint">鼠标离开窗口后多少毫秒自动隐藏</div>
          </div>
        </div>

        <div class="setting-actions">
          <button class="btn btn-primary" @click="applySettings">应用设置</button>
          <button class="btn btn-secondary" @click="resetSettings">重置默认</button>
        </div>
      </div>

      <!-- 书架 -->
      <div v-show="activeTab === 'bookshelf'">
        <BookDetailPanel 
          v-if="showDetail && selectedBook" 
          :book="selectedBook"
          @close="closeBookDetail"
          @startReading="closeBookDetail"
        />
        <BookshelfPanel 
          v-else
          ref="bookshelfPanelRef" 
          @openDetail="openBookDetail"
        />
      </div>

      <!-- 书源 -->
      <div v-show="activeTab === 'sources'">
        <SourcesPanel />
      </div>

      <!-- 网络搜书 -->
      <div v-show="activeTab === 'search'">
        <NetworkSearchPanel />
      </div>

      <!-- 快捷键 -->
      <div v-show="activeTab === 'shortcuts'" class="settings-panel">
        <h2 class="panel-title">快捷键说明</h2>
        <div class="shortcuts-list">
          <div v-for="(item, index) in shortcuts" :key="index" class="shortcut-item">
            <kbd class="shortcut-key">{{ item.key }}</kbd>
            <span class="shortcut-desc">{{ item.desc }}</span>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.main-window {
  width: 100%;
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg-color, #f5f5f5);
  color: var(--text-color, #333);
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1rem 2rem;
  background: var(--header-bg, #fff);
  border-bottom: 1px solid var(--border-color, #ddd);
}

.header h1 {
  margin: 0;
  font-size: 1.5rem;
}

.header-actions {
  display: flex;
  gap: 0.5rem;
}

.main-content {
  flex: 1;
  padding: 2rem;
  overflow-y: auto;
}

.panel-title {
  margin-top: 0;
  margin-bottom: 1.5rem;
  font-size: 1.5rem;
  color: var(--text-color, #333);
}

.settings-panel {
  max-width: 800px;
  margin: 0 auto;
}

.setting-group {
  background: var(--header-bg, #fff);
  border-radius: 8px;
  padding: 1.5rem;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
  margin-bottom: 1.5rem;
}

.setting-group-title {
  margin-top: 0;
  margin-bottom: 1rem;
  font-size: 1.2rem;
  color: var(--text-color, #333);
}

.setting-item {
  margin-bottom: 1.5rem;
}

.setting-item:last-child {
  margin-bottom: 0;
}

.setting-item label {
  display: block;
  font-weight: 500;
  margin-bottom: 0.5rem;
  color: var(--text-color, #333);
}

.setting-slider {
  width: 100%;
  height: 6px;
  border-radius: 3px;
  cursor: pointer;
}

.setting-select {
  width: 100%;
  padding: 0.5rem;
  border: 1px solid var(--border-color, #ddd);
  border-radius: 4px;
  background: var(--bg-color, #f5f5f5);
  color: var(--text-color, #333);
  font-size: 14px;
}

.setting-hint {
  margin-top: 0.5rem;
  font-size: 12px;
  color: #999;
}

.mode-toggle {
  display: flex;
  gap: 1.5rem;
  margin-bottom: 0.5rem;
}

.toggle-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
}

.setting-actions {
  display: flex;
  gap: 1rem;
  margin-top: 1.5rem;
}

.btn {
  padding: 0.6rem 1.2rem;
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

.placeholder {
  text-align: center;
  padding: 3rem;
}

.placeholder p {
  line-height: 1.8;
  color: #666;
}

.shortcuts-list {
  background: var(--header-bg, #fff);
  border-radius: 8px;
  padding: 1.5rem;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
}

.shortcut-item {
  display: flex;
  align-items: center;
  padding: 0.8rem 0;
  border-bottom: 1px solid var(--border-color, #eee);
}

.shortcut-item:last-child {
  border-bottom: none;
}

.shortcut-key {
  display: inline-block;
  padding: 0.3rem 0.6rem;
  background: #f0f0f0;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-family: monospace;
  font-size: 13px;
  min-width: 120px;
  text-align: center;
}

.shortcut-desc {
  margin-left: 1rem;
  color: var(--text-color, #333);
}
</style>
