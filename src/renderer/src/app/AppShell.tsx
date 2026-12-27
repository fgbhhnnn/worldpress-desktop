/**
 * 应用外壳：侧边栏 + 顶栏 + 内容区 + 任务抽屉。
 * 这里只管布局与路由分派，不写业务。
 */
import { useEffect } from 'react'
import { useTaskStore } from '../stores/useTaskStore'
import { renderRoute } from './routes'
import { useHashRoute } from './router'
import { Sidebar } from './sidebar/Sidebar'
import { TaskCenterDrawer } from './task-center/TaskCenterDrawer'
import { Topbar } from './topbar/Topbar'
import './AppShell.scss'

export function AppShell() {
  const [route, navigate] = useHashRoute()
  const bootstrapTasks = useTaskStore((state) => state.bootstrap)

  // 全局只订阅一次任务事件（内部有 subscribed 标记）
  useEffect(() => {
    bootstrapTasks()
  }, [bootstrapTasks])

  /** 抽屉里点「查看全部」：关抽屉 + 跳任务中心 */
  const openAllTasks = (): void => {
    useTaskStore.getState().setDrawerOpen(false)
    navigate('tasks')
  }

  return (
    <div className="app-shell">
      <Sidebar route={route} onNavigate={navigate} />
      <div className="app-shell__main">
        <Topbar route={route} />
        <main className="app-shell__content">
          <div className="app-shell__page">{renderRoute(route, navigate)}</div>
        </main>
      </div>
      <TaskCenterDrawer onOpenAll={openAllTasks} />
    </div>
  )
}
