/**
 * 公共进度条组件：0-100 的百分比，支持三种语义色。
 */
import './ProgressBar.scss'

export interface ProgressBarProps {
  /** 0-100 */
  value: number
  tone?: 'primary' | 'success' | 'danger'
  /** 是否在右侧显示百分比文字 */
  showLabel?: boolean
}

export function ProgressBar({ value, tone = 'primary', showLabel = false }: ProgressBarProps) {
  const safe = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <div className="progress">
      <div className="progress__track" role="progressbar" aria-valuenow={safe} aria-valuemin={0} aria-valuemax={100}>
        <div className={`progress__fill progress__fill--${tone}`} style={{ width: `${safe}%` }} />
      </div>
      {showLabel && <span className="progress__label">{safe}%</span>}
    </div>
  )
}
