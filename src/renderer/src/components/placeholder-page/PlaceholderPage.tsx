/**
 * 公共占位页：还没做的功能（P1-P5）统一用它，明确写清楚「做什么、什么时候做」，
 * 不放假按钮、不假装能用。
 */
import { Badge } from '../badge/Badge'
import { Icon, type IconName } from '../icon/Icon'
import './PlaceholderPage.scss'

export interface PlaceholderPageProps {
  icon: IconName
  title: string
  /** 计划阶段，如 P1 */
  phase: string
  description: string
  /** 计划里的要点 */
  points: string[]
}

export function PlaceholderPage({ icon, title, phase, description, points }: PlaceholderPageProps) {
  return (
    <div className="placeholder">
      <div className="placeholder__badge">
        <Icon name={icon} size={28} />
      </div>
      <div className="placeholder__phase">
        <Badge tone="info">计划 {phase}</Badge>
      </div>
      <h1 className="placeholder__title">{title}</h1>
      <p className="placeholder__desc">{description}</p>
      <ul className="placeholder__list">
        {points.map((point) => (
          <li key={point} className="placeholder__item">
            <Icon name="check" size={14} />
            <span>{point}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
