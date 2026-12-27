/**
 * 任务中心抽屉：从右侧滑出的全局面板。
 * 上半是最近任务（可点选、可取消），下半是选中任务的日志。
 * 「查看全部」跳到任务中心页。
 */
import { Icon } from '../../components/icon/Icon'
import { TaskList } from '../../features/tasks/components/TaskList'
import { TaskLogPanel } from '../../features/tasks/components/TaskLogPanel'
import { useTaskStore } from '../../stores/useTaskStore'
import './TaskCenterDrawer.scss'

export interface TaskCenterDrawerProps {
  /** 点「查看全部」时由外壳负责关抽屉 + 跳路由 */
  onOpenAll: () => void
}

export function TaskCenterDrawer({ onOpenAll }: TaskCenterDrawerProps) {
  const drawerOpen = useTaskStore((state) => state.drawerOpen)
  const tasks = useTaskStore((state) => state.tasks)
  const logs = useTaskStore((state) => state.logs)
  const selectedId = useTaskStore((state) => state.selectedId)
  const setDrawerOpen = useTaskStore((state) => state.setDrawerOpen)
  const selectTask = useTaskStore((state) => state.selectTask)
  const cancelTask = useTaskStore((state) => state.cancelTask)

  if (!drawerOpen) return null

  const selectedLogs = selectedId ? (logs[selectedId] ?? []) : []

  return (
    <aside className="task-drawer" aria-label="任务中心">
      <header className="task-drawer__header">
        <div className="task-drawer__heading">
          <Icon name="list" size={17} />
          <span>任务中心</span>
        </div>
        <button
          type="button"
          className="task-drawer__close"
          onClick={() => setDrawerOpen(false)}
          aria-label="关闭任务中心"
        >
          <Icon name="x" size={17} />
        </button>
      </header>

      <div className="task-drawer__body">
        <div className="task-drawer__list">
          {tasks.length === 0 ? (
            <p className="task-drawer__empty">还没有任务</p>
          ) : (
            <TaskList
              tasks={tasks.slice(0, 12)}
              selectedId={selectedId}
              onSelect={(id) => void selectTask(id)}
              onCancel={(id) => void cancelTask(id)}
              compact
            />
          )}
        </div>

        <div className="task-drawer__logs">
          <p className="task-drawer__logs-title">日志</p>
          <TaskLogPanel logs={selectedLogs} emptyText="选一个任务看日志" />
        </div>
      </div>

      <footer className="task-drawer__footer">
        <button type="button" className="task-drawer__all" onClick={onOpenAll}>
          查看全部任务
        </button>
      </footer>
    </aside>
  )
}
