/**
 * 主题库元数据（渲染层）。
 * 规则：主题 = 一组 design token，定义在 _themes.scss 的 [data-theme='<id>'] 里；
 * 新增主题：在 _themes.scss 加一块变量，再在下面的 THEMES 里追加一条。
 */
export interface ThemeMeta {
  id: string
  /** 中文名 */
  name: string
  /** 一句话描述 */
  description: string
  /** 预览色块：[背景, 主色, 文字] */
  swatch: [string, string, string]
  /** 是否深色主题（用于 color-scheme） */
  dark: boolean
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'light',
    name: '墨白',
    description: '清爽的浅色，默认主题',
    swatch: ['#f3f5fa', '#3d5afe', '#1b2030'],
    dark: false
  },
  {
    id: 'dark',
    name: '曜夜',
    description: '夜里不刺眼的深色',
    swatch: ['#0e1015', '#6c8cff', '#e8ecf6'],
    dark: true
  },
  {
    id: 'sand',
    name: '暖沙',
    description: '暖色调，像牛皮纸',
    swatch: ['#f6f1e7', '#c2571a', '#2e2618'],
    dark: false
  },
  {
    id: 'forest',
    name: '松林',
    description: '安静的墨绿色',
    swatch: ['#eef3ec', '#2f6b46', '#1c2a1e'],
    dark: false
  }
]

/** 按 id 找主题，找不到回退到第一套（墨白） */
export function getTheme(id: string | null | undefined): ThemeMeta {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0]
}
