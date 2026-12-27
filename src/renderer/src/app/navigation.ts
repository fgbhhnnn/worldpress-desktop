/**
 * 导航配置：侧边栏菜单、页面标题。
 * 新增页面：先在 router.ts 的 RouteId 加一个，再在这里补一条。
 */
import type { IconName } from '../components/icon/Icon'
import type { RouteId } from './router'

export interface NavItem {
  id: RouteId
  label: string
  icon: IconName
  /** 分组：main 主要功能，system 系统功能 */
  group: 'main' | 'system'
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: '首页', icon: 'home', group: 'main' },
  { id: 'sites', label: '站点', icon: 'globe', group: 'main' },
  { id: 'templates', label: '模板库', icon: 'image', group: 'main' },
  { id: 'modes', label: '模式中心', icon: 'wand', group: 'main' },
  { id: 'batch', label: '批量', icon: 'layers', group: 'main' },
  { id: 'ai', label: 'AI 助手', icon: 'spark', group: 'main' },
  { id: 'ops', label: '运维', icon: 'shield', group: 'main' },
  { id: 'tasks', label: '任务中心', icon: 'list', group: 'system' },
  { id: 'account', label: '账号', icon: 'user', group: 'system' },
  { id: 'settings', label: '设置', icon: 'sliders', group: 'system' }
]

/** 顶栏标题 */
export const ROUTE_TITLES: Record<RouteId, string> = {
  home: '首页',
  sites: '站点',
  site: '站点详情',
  templates: '模板库',
  modes: '模式中心',
  batch: '批量',
  ai: 'AI 助手',
  ops: '运维',
  tasks: '任务中心',
  account: '账号',
  settings: '设置'
}
