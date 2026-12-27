/**
 * 极简 hash 路由：#/home、#/sites、#/site/<id>……
 * 够用就不引 react-router（依赖克制）。后面要嵌套路由再换。
 */
import { useCallback, useEffect, useState } from 'react'

export type RouteId =
  | 'home'
  | 'sites'
  | 'site'
  | 'templates'
  | 'modes'
  | 'batch'
  | 'ai'
  | 'ops'
  | 'tasks'
  | 'account'
  | 'settings'

const ROUTE_IDS: RouteId[] = [
  'home',
  'sites',
  'site',
  'templates',
  'modes',
  'batch',
  'ai',
  'ops',
  'tasks',
  'account',
  'settings'
]

/** 当前路由状态：页面 id + 可选的参数（如站点 id） */
export interface RouteState {
  route: RouteId
  param: string | null
}

/** 页面跳转函数：navigate('site', 'site_xxx') → #/site/site_xxx */
export type Navigate = (route: RouteId, param?: string) => void

/** 从 location.hash 解析当前页面；不认识的回退首页 */
function parseHash(): RouteState {
  const raw = window.location.hash.replace(/^#\/?/, '')
  const [routePart, ...rest] = raw.split('/')
  if ((ROUTE_IDS as string[]).includes(routePart)) {
    return { route: routePart as RouteId, param: rest.length > 0 ? decodeURIComponent(rest.join('/')) : null }
  }
  return { route: 'home', param: null }
}

/** 返回 [当前路由状态, 跳转函数]；hash 变化时自动刷新 */
export function useHashRoute(): [RouteState, Navigate] {
  const [state, setState] = useState<RouteState>(parseHash)

  useEffect(() => {
    const onChange = (): void => setState(parseHash())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const navigate = useCallback<Navigate>((next, param) => {
    window.location.hash = param ? `/${next}/${encodeURIComponent(param)}` : `/${next}`
  }, [])

  return [state, navigate]
}
