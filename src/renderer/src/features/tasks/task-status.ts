/**
 * 任务状态 → 中文文案 + 徽标颜色。
 * 抽屉、任务中心页、首页共用这一份映射，改文案只改这里。
 */
import type { TaskStatus } from '@shared/types'
import type { BadgeTone } from '../../components/badge/Badge'

export const TASK_STATUS_META: Record<TaskStatus, { label: string; tone: BadgeTone }> = {
  queued: { label: '排队中', tone: 'neutral' },
  running: { label: '运行中', tone: 'info' },
  succeeded: { label: '已完成', tone: 'success' },
  failed: { label: '失败', tone: 'danger' },
  canceled: { label: '已取消', tone: 'warning' }
}

/** 是否是活跃状态（可取消、算「进行中」） */
export function isActiveStatus(status: TaskStatus): boolean {
  return status === 'queued' || status === 'running'
}
