/**
 * 任务列表（功能内共用组件）：任务中心页和右侧抽屉都用它。
 * compact=true 时字体更小、间距更紧，用于抽屉。
 */
import type { TaskRecord } from '@shared/types'
import { Badge } from '../../../components/badge/Badge'
import { Button } from '../../../components/button/Button'
import { ProgressBar } from '../../../components/progress-bar/ProgressBar'
import { formatTime } from '../../../lib/format'
import { isActiveStatus, TASK_STATUS_META } from '../task-status'
import './TaskList.scss'

export interface TaskListProps {
  tasks: TaskRecord[]
  selectedId: string | null
  onSelect: (id: string) => void
  /** 传了才显示「取消」按钮 */
  onCancel?: (id: string) => void
  compact?: boolean
}

export function TaskList({ tasks, selectedId, onSelect, onCancel, compact = false }: TaskListProps) {
  return (
    <ul className={`task-list ${compact ? 'task-list--compact' : ''}`.trim()}>
      {tasks.map((task) => {
        const meta = TASK_STATUS_META[task.status]
        const active = isActiveStatus(task.status)
        return (
          <li
            key={task.id}
            className={`task-item ${task.id === selectedId ? 'task-item--active' : ''}`.trim()}
            onClick={() => onSelect(task.id)}
          >
            <div className="task-item__top">
              <span className="task-item__title">{task.title}</span>
              <Badge tone={meta.tone}>{meta.label}</Badge>
            </div>
            <div className="task-item__meta">
              <span>{task.kind}</span>
              <span>{formatTime(task.createdAt)}</span>
            </div>

            {task.status === 'running' && (
              <div className="task-item__progress">
                <ProgressBar value={task.progress} showLabel />
                {task.message && <p className="task-item__message">{task.message}</p>}
              </div>
            )}

            {task.error && <p className="task-item__error">{task.error}</p>}

            {onCancel && active && (
              <div className="task-item__actions">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={(event) => {
                    event.stopPropagation()
                    onCancel(task.id)
                  }}
                >
                  取消
                </Button>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
