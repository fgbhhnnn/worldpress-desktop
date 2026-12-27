/**
 * 站点状态 / 站点栈 的文案与徽标色映射（多个页面共用）。
 */
import type { SiteStack, SiteStatus } from '@shared/types'
import type { BadgeTone } from '../../components/badge/Badge'

/** 状态 → 中文 + 徽标颜色 */
export const SITE_STATUS_META: Record<SiteStatus, { label: string; tone: BadgeTone }> = {
  new: { label: '待安装', tone: 'neutral' },
  installing: { label: '安装中', tone: 'info' },
  ready: { label: '已就绪', tone: 'success' },
  error: { label: '安装失败', tone: 'danger' },
  demo: { label: '演示数据', tone: 'warning' }
}

/** 站点栈 → 中文 */
export const STACK_LABEL: Record<SiteStack, string> = {
  lemp: 'LEMP 自建',
  'panel-baota': '宝塔面板',
  'panel-1panel': '1Panel 面板',
  existing: '已有 WordPress',
  demo: '演示（本地）'
}
