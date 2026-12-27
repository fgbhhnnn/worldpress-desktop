/**
 * 公共弹窗组件：居中模态框，支持 ESC 关闭、点击遮罩关闭。
 * 只负责外壳；表单内容由调用方传 children，底部按钮用 footer 传。
 */
import { useEffect, type ReactNode } from 'react'
import { Icon } from '../icon/Icon'
import './Modal.scss'

export interface ModalProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  /** 底部操作区（按钮） */
  footer?: ReactNode
  /** 面板宽度（px） */
  width?: number
}

export function Modal({ open, title, onClose, children, footer, width = 560 }: ModalProps) {
  // ESC 关闭
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal__backdrop" onClick={onClose} />
      <div className="modal__panel" style={{ width }}>
        <header className="modal__header">
          <h2 className="modal__title">{title}</h2>
          <button className="modal__close" type="button" onClick={onClose} aria-label="关闭">
            <Icon name="x" size={18} />
          </button>
        </header>
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__footer">{footer}</footer>}
      </div>
    </div>
  )
}
