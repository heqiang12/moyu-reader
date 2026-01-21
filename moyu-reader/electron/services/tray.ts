import { app, Tray, Menu, nativeImage, BrowserWindow, ipcMain } from 'electron'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// 系统托盘管理类
export class TrayManager {
  private tray: Tray | null = null

  /**
   * 创建系统托盘
   */
  createTray() {
    // Windows 使用 .ico，macOS 和 Linux 使用 PNG
    let iconPath: string

    if (process.platform === 'win32') {
      // 使用内置的图标或者自定义图标
      // 这里使用一个简单的 base64 图标
      const iconData = this.getBase64Icon()
      const image = nativeImage.createFromDataURL(iconData)
      this.tray = new Tray(image)
    } else {
      // macOS/Linux 图标路径
      iconPath = path.join(__dirname, '../../resources/icon.png')
      this.tray = new Tray(iconPath)
    }

    // 设置托盘提示
    this.tray.setToolTip('摸鱼阅读')

    // 创建托盘菜单
    this.createContextMenu()

    // 托盘点击事件
    this.tray.on('click', () => {
      this.showMainWindow()
    })

    // Windows 特有的双击事件
    if (process.platform === 'win32') {
      this.tray.on('double-click', () => {
        this.showMainWindow()
      })
    }
  }

  /**
   * 创建右键菜单
   */
  private createContextMenu() {
    if (!this.tray) return

    const contextMenu = Menu.buildFromTemplate([
      {
        label: '显示主窗口',
        click: () => {
          this.showMainWindow()
        },
      },
      {
        label: '显示/隐藏阅读器',
        click: () => {
          const { ipcChannels } = require('../ipc')
          ipcMain.emit?.(`${ipcChannels.TOGGLE_READER}-internal`)
        },
      },
      {
        type: 'separator',
      },
      {
        label: '关于',
        click: () => {
          app.showAboutPanel()
        },
      },
      {
        type: 'separator',
      },
      {
        label: '退出',
        click: () => {
          app.quit()
        },
      },
    ])

    this.tray.setContextMenu(contextMenu)
  }

  /**
   * 显示主窗口
   */
  private showMainWindow() {
    const mainWindow = BrowserWindow.getAllWindows().find(
      (win) => win.getTitle() === 'Electron' || !win.getTitle().includes('阅读')
    )
    if (mainWindow) {
      mainWindow.show()
      mainWindow.focus()
    } else {
      // 如果主窗口不存在，创建一个新的
      const { createMainWindow } = require('../main')
      createMainWindow()
    }
  }

  /**
   * 更新托盘菜单
   */
  updateContextMenu() {
    this.createContextMenu()
  }

  /**
   * 设置托盘气泡提示
   */
  private flashBalloon(title: string, content: string) {
    if (this.tray && process.platform === 'win32') {
      // Windows 使用 displayBalloon
      this.tray.displayBalloon({
        title,
        content,
      })
    } else if (this.tray) {
      // macOS/Linux 使用 setToolTip
      this.tray.setToolTip(`${title}: ${content}`)
    }
  }

  /**
   * 获取内置图标的 base64 数据（简单的书图标）
   */
  private getBase64Icon(): string {
    // 简单的 16x16 图标 base64 数据（Windows ICO 格式的简化版）
    const iconBase64 =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAABGdBTUEAALGPC/xhBQAAACBjSFJNAAB6JgAAgIQAAPoAAACA6AAAdTAAAOpgAAA6mAAAF3CculE8AAAACXBIWXMAABJ0AAASdAHeZh94AAAAiklEQVQ4y62TUQqAMAxDH7/z2JQKJ8I6tJ+1aESEwE4O6+K4mP6M7lQ0g0Q9I4CgAa4C7gYxgR1gAaoQcYY8YYI8YYw8YYo4YY44YZY5YZJYZJ4YZJwYZIoYZIsYZIsYcIwYcIwYTIYTKYTKITKITKITKMTKMTKMTKMTKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKITKMT/AP8BBgCAXY9VzQAAAABJRU5ErkJggg=='

    return iconBase64
  }

  /**
   * 发送通知
   */
  notify(title: string, body: string) {
    this.flashBalloon(title, body)
  }

  /**
   * 销毁托盘
   */
  destroy() {
    if (this.tray) {
      this.tray.destroy()
      this.tray = null
    }
  }
}

// 导出单例
export const trayManager = new TrayManager()
