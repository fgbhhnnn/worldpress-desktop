/**
 * 任务中心页：左边任务列表，右边选中任务的日志与错误。
 * 状态全部来自任务 store（和抽屉共用同一份数据）。
 */
import { useEffect } from 'react'
import { Button } from '../../components/button/Button'
import { Card } from '../../components/card/Card'
import { EmptyState } from '../../components/empty-state/EmptyState'
import { PageHeader } from '../../components/page-header/PageHeader'
import { useTaskStore } from '../../stores/useTaskStore'
import { TaskList } from './components/TaskList'
import { TaskLogPanel } from './components/TaskLogPanel'
import './TasksPage.scss'

export function TasksPage() {
  const tasks = useTaskStore((state) => state.tasks)
  const logs = useTaskStore((state) => state.logs)
  const selectedId = useTaskStore((state) => state.selectedId)
  const loading = useTaskStore((state) => state.loading)
  const error = useTaskStore((state) => state.error)
  const refresh = useTaskStore((state) => state.refresh)
  const selectTask = useTaskStore((state) => state.selectTask)
  const cancelTask = useTaskStore((state) => state.cancelTask)
  const createTask = useTaskStore((state) => state.createTask)

  // 进页面刷新一次（列表同时会被事件实时更新）
  useEffect(() => {
    void refresh()
  }, [refresh])

  const selected = tasks.find((task) => task.id === selectedId) ?? null
  const selectedLogs = selectedId ? (logs[selectedId] ?? []) : []

  return (
    <div className="tasks-page">
      <PageHeader
        title="任务中心"
        description="所有长任务（自检、装站、批量、快照）都在这里看进度和日志。"
        actions={
          <>
            <Button variant="outline" icon="play" onClick={() => void createTask('system-check', '系统自检')}>
              运行系统自检
            </Button>
            <Button variant="ghost" loading={loading} onClick={() => void refresh()}>
              刷新
            </Button>
          </>
        }
      />

      {error && <p className="tasks-page__error">{error}</p>}

      <div className="tasks-page__grid">
        <Card title="任务列表" subtitle={`共 ${tasks.length} 条`}>
          {tasks.length === 0 ? (
            <EmptyState
              icon="list"
              title="还没有任务"
              description="运行一次「系统自检」，看看任务队列、加密和配置是否正常。"
            />
          ) : (
            <TaskList
              tasks={tasks}
              selectedId={selectedId}
              onSelect={(id) => void selectTask(id)}
              onCancel={(id) => void cancelTask(id)}
            />
          )}
        </Card>

        <Card
          title={selected ? selected.title : '任务日志'}
          subtitle={selected ? `${selected.kind} · ${selected.id}` : '从左边选一个任务看日志'}
        >
          {selected?.error && <p className="tasks-page__error">{selected.error}</p>}
          <TaskLogPanel logs={selectedLogs} emptyText="这个任务还没有日志" />
        </Card>
      </div>
    </div>
  )
}
