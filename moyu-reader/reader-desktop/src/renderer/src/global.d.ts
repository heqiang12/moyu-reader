type CloseAction = "ask" | "exit" | "hide"

type ShortcutConfig = {
  boss: string
  next: string
  prev: string
  opacityUp: string
  opacityDown: string
}

type ReadingCursorBridge = {
  bookUrl: string
  origin: string
  chapterIndex: number
  progress?: number
}

interface Window {
  backend?: {
    baseUrl?: string
    getBaseUrl?: () => Promise<string>
    health?: () => Promise<boolean>
    fetchUrl?: (url: string) => Promise<string>
  }
  stealth?: {
    setPassthrough?: (enable: boolean) => Promise<void>
    show?: () => Promise<void>
    hide?: () => Promise<void>
    state?: () => Promise<boolean>
    setBounds?: (bounds: { width?: number; height?: number }) => Promise<void>
    onVisible?: (handler: (visible: boolean) => void) => (() => void) | void
    onNav?: (handler: (direction: "next" | "prev") => void) => (() => void) | void
    onInitCursor?: (handler: (cursor: ReadingCursorBridge) => void) => (() => void) | void
  }
  app?: {
    minimizeToTray?: () => Promise<void>
    moveWindow?: (delta: { x: number; y: number }) => void
    showMain?: () => Promise<void>
    hideMain?: () => Promise<void>
    getCloseAction?: () => Promise<CloseAction>
    setCloseAction?: (action: CloseAction) => Promise<void>
    confirmClose?: (action: Exclude<CloseAction, "ask">, remember: boolean) => Promise<void>
    onRequestClose?: (handler: () => void) => (() => void) | void
    getShortcuts?: () => Promise<Partial<ShortcutConfig>>
    setShortcuts?: (shortcuts: ShortcutConfig) => Promise<void>
    openStealth?: (cursor: ReadingCursorBridge) => Promise<void>
    updateReadingCursor?: (cursor: ReadingCursorBridge) => void
    onInitReadingCursor?: (handler: (cursor: ReadingCursorBridge) => void) => (() => void) | void
  }
}
