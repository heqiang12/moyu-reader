import { getCurrentInstance } from 'vue'

// 消息框类型定义
interface MessageBoxInterface {
  show(options: any): Promise<boolean>
  alert(message: string, title?: string): Promise<boolean>
  error(message: string, title?: string): Promise<boolean>
  warn(message: string, title?: string): Promise<boolean>
  success(message: string, title?: string): Promise<boolean>
  confirm(message: string, title?: string): Promise<boolean>
}

// 全局消息框实例引用
let messageBoxInstance: MessageBoxInterface | null = null

// 消息框方法
export function useMessageBox(): MessageBoxInterface {
  const instance = getCurrentInstance()

  // 尝试从全局获取，否则从当前组件
  const box = messageBoxInstance || (instance?.proxy as any)?.$refs?.messageBox

  if (!box) {
    console.warn('MessageBox instance not found')
    return createFallbackMessageBox()
  }

  return {
    show: (options: any) => box.show(options),
    alert: (message: string, title?: string) => box.alert(message, title),
    error: (message: string, title?: string) => box.error(message, title),
    warn: (message: string, title?: string) => box.warn(message, title),
    success: (message: string, title?: string) => box.success(message, title),
    confirm: (message: string, title?: string) => box.confirm(message, title),
  }
}

// 创建回退的消息框实现
function createFallbackMessageBox(): MessageBoxInterface {
  const fallback = async (): Promise<false> => false
  return {
    show: fallback,
    alert: fallback,
    error: fallback,
    warn: fallback,
    success: fallback,
    confirm: fallback,
  }
}
