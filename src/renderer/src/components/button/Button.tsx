/**
 * 公共按钮组件。
 * 变体：primary（主操作）、outline（次操作）、ghost（弱操作）、danger（危险操作）
 * 支持图标、加载中状态；其余属性透传给原生 <button>。
 */
import type { ButtonHTMLAttributes } from 'react'
import { Icon, type IconName } from '../icon/Icon'
import './Button.scss'

export type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** 左侧图标 */
  icon?: IconName
  /** 加载中：禁用点击并显示转圈 */
  loading?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  children,
  className = '',
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  const classes = ['btn', `btn--${variant}`, `btn--${size}`, className].filter(Boolean).join(' ')
  return (
    <button className={classes} disabled={disabled || loading} type={type} {...rest}>
      {loading ? (
        <span className="btn__spinner" aria-hidden="true" />
      ) : icon ? (
        <Icon name={icon} size={size === 'sm' ? 14 : 16} />
      ) : null}
      {children ? <span className="btn__label">{children}</span> : null}
    </button>
  )
}
