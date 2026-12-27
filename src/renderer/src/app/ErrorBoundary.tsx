/**
 * 渲染层错误边界：任何页面报错都不该白屏，给一句人话 + 重新加载按钮。
 */
import { Component, type ErrorInfo, type ReactNode } from 'react'
import './ErrorBoundary.scss'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // 只打到控制台，不带任何凭据（这里也没有）
    console.error('[ErrorBoundary] 界面异常', error, info)
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="error-boundary">
          <h1 className="error-boundary__title">界面出了点问题</h1>
          <p className="error-boundary__message">{this.state.error.message}</p>
          <button
            type="button"
            className="error-boundary__btn"
            onClick={() => window.location.reload()}
          >
            重新加载
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
