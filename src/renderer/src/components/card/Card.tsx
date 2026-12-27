/**
 * 公共卡片组件：统一标题、副标题、右上角操作区的布局。
 * padded=false 时内容贴边（放表格用）。
 */
import type { HTMLAttributes, ReactNode } from 'react'
import './Card.scss'

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  padded?: boolean
}

export function Card({ title, subtitle, actions, padded = true, children, className = '', ...rest }: CardProps) {
  return (
    <section className={`card ${padded ? 'card--padded' : ''} ${className}`.trim()} {...rest}>
      {(title || subtitle || actions) && (
        <header className="card__header">
          <div className="card__heading">
            {title && <h3 className="card__title">{title}</h3>}
            {subtitle && <p className="card__subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="card__actions">{actions}</div>}
        </header>
      )}
      <div className="card__body">{children}</div>
    </section>
  )
}
