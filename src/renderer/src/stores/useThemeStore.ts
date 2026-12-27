/**
 * 主题 store：管理当前主题 id，负责把 data-theme 写到 <html> 上并持久化到 settings。
 * 主题元数据与变量都在 styles/themes/ 下，这里只管切换。
 */
import { create } from 'zustand'
import { getTheme } from '../styles/themes/themes'

interface ThemeState {
  /** 当前主题 id */
  themeId: string
  /** 是否已经从设置里读完 */
  ready: boolean
  /** 启动时读设置并应用主题 */
  bootstrap: () => Promise<void>
  /** 切换主题：立即生效 + 写入设置 */
  setTheme: (id: string) => Promise<void>
}

/** 把主题挂到 <html data-theme> 上，CSS 变量随之切换 */
function applyTheme(id: string): void {
  document.documentElement.setAttribute('data-theme', getTheme(id).id)
}

export const useThemeStore = create<ThemeState>((set) => ({
  themeId: 'light',
  ready: false,

  bootstrap: async () => {
    try {
      const saved = await window.worldpress.settings.get('ui.theme')
      const id = getTheme(saved ?? 'light').id
      applyTheme(id)
      set({ themeId: id, ready: true })
    } catch {
      // 读设置失败也要能正常显示，用默认主题
      applyTheme('light')
      set({ themeId: 'light', ready: true })
    }
  },

  setTheme: async (id) => {
    const safe = getTheme(id).id
    applyTheme(safe)
    set({ themeId: safe })
    try {
      await window.worldpress.settings.set('ui.theme', safe)
    } catch {
      // 落库失败不影响本次切换（下次启动会回到旧主题）
    }
  }
}))
