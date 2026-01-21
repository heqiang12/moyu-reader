import { BrowserWindow } from 'electron'
import { store } from '../store'

// 窗口管理服务
export class WindowManager {
  private mainWindow: BrowserWindow | null = null
  private readerWindow: BrowserWindow | null = null
  private hideTimeout: NodeJS.Timeout | null = null

  setMainWindow(win: BrowserWindow) {
    this.mainWindow = win
  }

  setReaderWindow(win: BrowserWindow) {
    this.readerWindow = win
  }

  // 显示阅读窗口
  showReaderWindow() {
    if (this.readerWindow) {
      this.readerWindow.show()
      this.readerWindow.setOpacity(1)
      this.cancelHide()
    }
  }

  // 隐藏阅读窗口（带平滑过渡）
  hideReaderWindow(delay?: number) {
    if (this.readerWindow && this.readerWindow.isVisible()) {
      const settings = store.get('settings') as any
      const hideDelay = settings?.hideDelay || 500

      this.hideTimeout = setTimeout(() => {
        if (this.readerWindow && this.readerWindow.isVisible()) {
          this.readerWindow.setOpacity(0)
          setTimeout(() => {
            if (this.readerWindow) {
              this.readerWindow.hide()
            }
          }, 300)
        }
      }, delay || hideDelay)
    }
  }

  // 取消隐藏
  cancelHide() {
    if (this.hideTimeout) {
      clearTimeout(this.hideTimeout)
      this.hideTimeout = null
    }
  }

  // 设置阅读窗口大小（根据每行字数和字体）
  resizeReaderWindow(charsPerLine: number, fontSize: number, multiLineMode: boolean) {
    if (this.readerWindow) {
      // 估算宽度：每字符约 0.6em + 20px padding
      const width = Math.floor(charsPerLine * fontSize * 0.6) + 20

      // 估算高度：单行模式 30px，多行模式 5 行
      const height = multiLineMode ? fontSize * 1.5 * 5 + 10 : 30

      const [currentX, currentY] = this.readerWindow.getPosition()
      this.readerWindow.setBounds({
        x: currentX,
        y: currentY,
        width: Math.max(width, 300),
        height: Math.max(height, 30),
      })
    }
  }

  // 切换阅读窗口显示状态
  toggleReaderWindow() {
    if (this.readerWindow) {
      if (this.readerWindow.isVisible()) {
        this.hideReaderWindow()
      } else {
        this.showReaderWindow()
      }
    }
  }

  // 清理资源
  cleanup() {
    this.cancelHide()
  }
}

// 导出单例
export const windowManager = new WindowManager()
