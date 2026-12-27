/**
 * 路由 → 页面组件 的分派表。
 * 新加页面：在 router.ts 加 RouteId，在这里加 case，在 navigation.ts 加菜单项。
 */
import type { ReactNode } from 'react'
import { AccountPage } from '../features/account/AccountPage'
import { AiAssistantPage } from '../features/ai/AiAssistantPage'
import { BatchPage } from '../features/batch/BatchPage'
import { HomePage } from '../features/home/HomePage'
import { ModesPage } from '../features/modes/ModesPage'
import { OpsPage } from '../features/ops/OpsPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { SiteDetailPage } from '../features/sites/site-detail/SiteDetailPage'
import { SitesPage } from '../features/sites/SitesPage'
import { TasksPage } from '../features/tasks/TasksPage'
import { TemplatesPage } from '../features/templates/TemplatesPage'
import type { Navigate, RouteId } from './router'

/** 渲染当前路由对应的页面（param 是路由参数，如站点 id） */
export function renderRoute(route: RouteId, param: string | null, navigate: Navigate): ReactNode {
  switch (route) {
    case 'home':
      return <HomePage navigate={navigate} />
    case 'sites':
      return <SitesPage navigate={navigate} />
    case 'site':
      return param ? <SiteDetailPage siteId={param} navigate={navigate} /> : <SitesPage navigate={navigate} />
    case 'templates':
      return <TemplatesPage navigate={navigate} />
    case 'modes':
      return <ModesPage />
    case 'batch':
      return <BatchPage navigate={navigate} />
    case 'ai':
      return <AiAssistantPage navigate={navigate} />
    case 'ops':
      return <OpsPage navigate={navigate} />
    case 'tasks':
      return <TasksPage />
    case 'account':
      return <AccountPage />
    case 'settings':
      return <SettingsPage />
    default:
      return <HomePage navigate={navigate} />
  }
}
