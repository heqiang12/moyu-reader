<script setup lang="ts">
import { ref } from 'vue'

// 消息框配置
interface MessageBoxOptions {
  title?: string
  message: string
  type?: 'info' | 'warning' | 'error' | 'success'
  confirmText?: string
  showCancel?: boolean
  copyable?: boolean
}

const visible = ref(false)
const pendingOptions = ref<MessageBoxOptions>({
  message: '',
  type: 'info',
})

let resolveCallback: ((value: boolean) => void) | null = null

// 显示消息框
function show(options: MessageBoxOptions): Promise<boolean> {
  pendingOptions.value = {
    title: options.title || getDefaultTitle(options.type || 'info'),
    message: options.message,
    type: options.type || 'info',
    confirmText: options.confirmText || '确定',
    showCancel: options.showCancel || false,
    copyable: options.copyable !== false,
  }
  visible.value = true

  return new Promise((resolve) => {
    resolveCallback = resolve
  })
}

// 获取默认标题
function getDefaultTitle(type: string): string {
  const titles: Record<string, string> = {
    info: '提示',
    warning: '警告',
    error: '错误',
    success: '成功',
  }
  return titles[type] || '提示'
}

// 确认
function confirm() {
  visible.value = false
  resolveCallback?.(true)
}

// 取消
function cancel() {
  visible.value = false
  resolveCallback?.(false)
}

// 复制内容
async function copyToClipboard() {
  try {
    await navigator.clipboard.writeText(pendingOptions.value.message)
    // 可以添加一个临时的成功提示
  } catch (e) {
    console.error('复制失败:', e)
  }
}

// 暴露方法
defineExpose({
  show,
  alert: (message: string, title?: string) => show({ message, title, type: 'info' }),
  error: (message: string, title?: string) => show({ message, title, type: 'error' }),
  warn: (message: string, title?: string) => show({ message, title, type: 'warning' }),
  success: (message: string, title?: string) => show({ message, title, type: 'success' }),
  confirm: (message: string, title?: string) => show({ message, title, type: 'info', showCancel: true }),
})
</script>

<template>
  <Teleport to="body">
    <Transition name="messagebox-fade">
      <div v-if="visible" class="messagebox-overlay" @click="cancel">
        <div class="messagebox" @click.stop>
          <div class="messagebox-header" :class="pendingOptions.type">
            <span class="messagebox-icon">
              {{ {
                info: 'ℹ',
                warning: '⚠',
                error: '✕',
                success: '✓',
              }[pendingOptions.type || 'info'] }}
            </span>
            <span class="messagebox-title">{{ pendingOptions.title }}</span>
          </div>
          
          <div class="messagebox-content">
            <div class="messagebox-message">{{ pendingOptions.message }}</div>
          </div>
          
          <div class="messagebox-actions">
            <button
              v-if="pendingOptions.copyable"
              class="btn btn-secondary btn-copy"
              @click="copyToClipboard"
            >
              复制
            </button>
            <button
              v-if="pendingOptions.showCancel"
              class="btn btn-secondary"
              @click="cancel"
            >
              取消
            </button>
            <button class="btn btn-primary" @click="confirm">
              {{ pendingOptions.confirmText }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.messagebox-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
}

.messagebox {
  background: #fff;
  border-radius: 8px;
  padding: 0;
  min-width: 400px;
  max-width: 600px;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.2);
  overflow: hidden;
}

.messagebox-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 16px 20px;
  border-bottom: 1px solid #f0f0f0;
}

.messagebox-header.info {
  background: #ecf5ff;
  color: #409eff;
}

.messagebox-header.warning {
  background: #fdf6ec;
  color: #e6a23c;
}

.messagebox-header.error {
  background: #fef2f2;
  color: #f56c6c;
}

.messagebox-header.success {
  background: #f0fdf4;
  color: #42b883;
}

.messagebox-icon {
  font-size: 20px;
}

.messagebox-title {
  font-size: 16px;
  font-weight: 600;
}

.messagebox-content {
  padding: 20px;
  max-height: 300px;
  overflow-y: auto;
}

.messagebox-message {
  font-size: 14px;
  line-height: 1.6;
  color: #333;
  white-space: pre-wrap;
  word-break: break-all;
  font-family: monospace;
  background: #f8f9fa;
  padding: 12px;
  border-radius: 4px;
  user-select: text;
  cursor: text;
}

.messagebox-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  padding: 16px 20px;
  border-top: 1px solid #f0f0f0;
  background: #fafafa;
}

.btn {
  padding: 8px 20px;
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

.btn-copy {
  margin-right: auto;
}

/* 过渡动画 */
.messagebox-fade-enter-active,
.messagebox-fade-leave-active {
  transition: opacity 0.2s ease;
}

.messagebox-fade-enter-from,
.messagebox-fade-leave-to {
  opacity: 0;
}

.messagebox-fade-enter-active .messagebox,
.messagebox-fade-leave-active .messagebox {
  transition: transform 0.2s ease;
}

.messagebox-fade-enter-from .messagebox,
.messagebox-fade-leave-to .messagebox {
  transform: scale(0.95);
}
</style>
