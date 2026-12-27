/**
 * 顶栏：左边当前页面标题，右边「切换主题」和「任务中心」入口。
 * 任务入口上的小数字 = 排队中 + 运行中的任务数。
 */
import { Icon } from '../../components/icon/Icon'
import { useTaskStore } from '../../stores/useTaskStore'
import { useThemeStore } from '../../stores/useThemeStore'
import { getTheme, THEMES } from '../../styles/themes/themes'
import { isActiveStatus } from '../../features/tasks/task-status'
import { ROUTE_TITLES } from '../navigation'
import type { RouteId } from '../router'
import './Topbar.scss'

export interface TopbarProps {
  route: RouteId
}

export function Topbar({ route }: TopbarProps) {
  const tasks = useTaskStore((state) => state.tasks)
  const setDrawerOpen = useTaskStore((state) => state.setDrawerOpen)
  const themeId = useThemeStore((state) => state.themeId)
  const setTheme = useThemeStore((state) => state.setTheme)

  const activeCount = tasks.filter((task) => isActiveStatus(task.status)).length
  const theme = getTheme(themeId)

  /** 点一下换下一套主题（设置页里有完整主题库可选） */
  const cycleTheme = (): void => {
    const index = THEMES.findIndex((item) => item.id === themeId)
    const next = THEMES[(index + 1) % THEMES.length]
    void setTheme(next.id)
  }

  return (
    <header className="topbar">
      <h1 className="topbar__title">{ROUTE_TITLES[route]}</h1>
      <div className="topbar__right">
        <button
          type="button"
          className="topbar__btn"
          onClick={cycleTheme}
          title={`切换主题（当前：${theme.name}）`}
          aria-label="切换主题"
        >
          <Icon name="moon" size={15} />
          <span>{theme.name}</span>
        </button>
        <button
          type="button"
          className="topbar__btn"
          onClick={() => setDrawerOpen(true)}
          aria-label="打开任务中心"
        >
          <Icon name="list" size={15} />
          <span>任务</span>
          {activeCount > 0 && <span className="topbar__count">{activeCount}</span>}
        </button>
      </div>
    </header>
  )
}
