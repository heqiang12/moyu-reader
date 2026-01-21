import { defineStore } from 'pinia'

export interface AppSettings {
  fontSize: number
  fontFamily: string
  theme: 'light' | 'dark'
  opacity: number
  charsPerLine: number
  hideDelay: number
}

export const useSettingsStore = defineStore('settings', {
  state: (): AppSettings => ({
    fontSize: 16,
    fontFamily: 'sans-serif',
    theme: 'light',
    opacity: 90,
    charsPerLine: 80,
    hideDelay: 500,
  }),

  getters: {
    // 根据 charsPerLine 计算窗口宽度
    windowWidth: (state) => {
      // 估算：每个字符大约是 0.6em，加上一些 padding
      return Math.floor(state.charsPerLine * state.fontSize * 0.6) + 20
    },
  },

  actions: {
    updateSettings(settings: Partial<AppSettings>) {
      Object.assign(this.$state, settings)
    },
  },
})
