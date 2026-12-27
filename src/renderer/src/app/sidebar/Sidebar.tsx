/**
 * 侧边栏：品牌区 + 导航（主要功能 / 系统功能两组）+ 底部版本号。
 * 只负责展示和回调，路由状态由 AppShell 传进来。
 */
import { Icon } from '../../components/icon/Icon'
import { NAV_ITEMS } from '../navigation'
import type { Navigate, RouteId } from '../router'
import './Sidebar.scss'

export interface SidebarProps {
  route: RouteId
  onNavigate: Navigate
}

export function Sidebar({ route, onNavigate }: SidebarProps) {
  const mainItems = NAV_ITEMS.filter((item) => item.group === 'main')
  const systemItems = NAV_ITEMS.filter((item) => item.group === 'system')

  const renderItem = (item: (typeof NAV_ITEMS)[number]) => (
    <button
      key={item.id}
      type="button"
      className={`sidebar__item ${route === item.id ? 'sidebar__item--active' : ''}`.trim()}
      onClick={() => onNavigate(item.id)}
      aria-current={route === item.id ? 'page' : undefined}
    >
      <Icon name={item.icon} size={17} />
      <span>{item.label}</span>
    </button>
  )

  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <div className="sidebar__logo">
          <Icon name="rocket" size={18} />
        </div>
        <div className="sidebar__brand-text">
          <span className="sidebar__name">WorldPress</span>
          <span className="sidebar__tag">WordPress 桌面管家</span>
        </div>
      </div>

      <nav className="sidebar__nav" aria-label="主导航">
        {mainItems.map(renderItem)}
        <div className="sidebar__divider" />
        {systemItems.map(renderItem)}
      </nav>

      <div className="sidebar__footer">
        <span className="sidebar__version">v0.1.0 · P0–P5 落地版</span>
      </div>
    </aside>
  )
}
