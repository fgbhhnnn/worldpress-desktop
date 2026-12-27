/**
 * 渲染层根组件：启动时加载主题，渲染外壳，外层套错误边界。
 */
import { useEffect } from 'react'
import { AppShell } from './app/AppShell'
import { ErrorBoundary } from './app/ErrorBoundary'
import { useThemeStore } from './stores/useThemeStore'

export default function App() {
  const bootstrapTheme = useThemeStore((state) => state.bootstrap)

  // 只跑一次：从设置里读主题并挂到 <html data-theme>
  useEffect(() => {
    void bootstrapTheme()
  }, [bootstrapTheme])

  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  )
}
