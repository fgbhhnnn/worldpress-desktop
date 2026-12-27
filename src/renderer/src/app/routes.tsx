/**
 * 路由 → 页面组件 的分派表。
 * 新加页面：在 router.ts 加 RouteId，在这里加 case，在 navigation.ts 加菜单项。
 */
import type { ReactNode } from 'react'
import { AccountPage } from '../features/account/AccountPage'
import { AiAssistantPage } from '../features/ai/AiAssistantPage'
import { BatchPage } from '../features/batch/BatchPage'
import { HomePage } from '../features/home/HomePage'
import { OpsPage } from '../features/ops/OpsPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { SitesPage } from '../features/sites/SitesPage'
import { TasksPage } from '../features/tasks/TasksPage'
import type { Navigate, RouteId } from './router'

/** 渲染当前路由对应的页面 */
export function renderRoute(route: RouteId, navigate: Navigate): ReactNode {
  switch (route) {
    case 'home':
      return <HomePage navigate={navigate} />
    case 'sites':
      return <SitesPage />
    case 'batch':
      return <BatchPage />
    case 'ai':
      return <AiAssistantPage />
    case 'ops':
      return <OpsPage />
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
