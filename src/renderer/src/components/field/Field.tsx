/**
 * 公共表单字段包装：label + 说明 + 错误 + 控件。
 * 用法：<Field label="名称"><input ... /></Field>
 */
import type { ReactNode } from 'react'
import './Field.scss'

export interface FieldProps {
  label: string
  /** 输入提示（可选） */
  hint?: string
  /** 错误文案（可选，红色） */
  error?: string
  required?: boolean
  children: ReactNode
}

export function Field({ label, hint, error, required, children }: FieldProps) {
  return (
    <label className="field">
      <span className="field__label">
        {label}
        {required && <span className="field__required">*</span>}
      </span>
      {children}
      {hint && !error && <span className="field__hint">{hint}</span>}
      {error && <span className="field__error">{error}</span>}
    </label>
  )
}
