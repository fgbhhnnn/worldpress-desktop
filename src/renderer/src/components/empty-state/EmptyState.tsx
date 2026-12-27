/**
 * 公共空状态组件：列表没数据时给一句人话 + 一个可执行的下一步。
 */
import type { ReactNode } from 'react'
import { Icon, type IconName } from '../icon/Icon'
import './EmptyState.scss'

export interface EmptyStateProps {
  icon?: IconName
  title: string
  description?: string
  /** 右下角的按钮 / 链接（可选） */
  action?: ReactNode
}

export function EmptyState({ icon = 'layers', title, description, action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <div className="empty-state__icon">
        <Icon name={icon} size={26} />
      </div>
      <p className="empty-state__title">{title}</p>
      {description && <p className="empty-state__desc">{description}</p>}
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  )
}
