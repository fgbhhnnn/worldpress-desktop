/**
 * 任务日志面板：一行一条日志（时间 + 级别颜色 + 文案）。
 * 任务中心页和抽屉共用。
 */
import type { TaskLog } from '@shared/types'
import { formatTime } from '../../../lib/format'
import './TaskLogPanel.scss'

export interface TaskLogPanelProps {
  logs: TaskLog[]
  /** 没有日志时显示的文案 */
  emptyText?: string
}

export function TaskLogPanel({ logs, emptyText = '还没有日志' }: TaskLogPanelProps) {
  if (logs.length === 0) {
    return <p className="task-log__empty">{emptyText}</p>
  }
  return (
    <ul className="task-log">
      {logs.map((log) => (
        <li key={log.id} className={`task-log__line task-log__line--${log.level}`}>
          <span className="task-log__time">{formatTime(log.ts)}</span>
          <span className="task-log__msg">{log.message}</span>
        </li>
      ))}
    </ul>
  )
}
