/**
 * 极简 hash 路由：#/home、#/sites……
 * 够用就不引 react-router（依赖克制）。后面要嵌套路由再换。
 */
import { useCallback, useEffect, useState } from 'react'

export type RouteId = 'home' | 'sites' | 'batch' | 'ai' | 'ops' | 'tasks' | 'account' | 'settings'

const ROUTE_IDS: RouteId[] = ['home', 'sites', 'batch', 'ai', 'ops', 'tasks', 'account', 'settings']

/** 页面跳转函数 */
export type Navigate = (route: RouteId) => void

/** 从 location.hash 解析当前页面；不认识的回退首页 */
function parseHash(): RouteId {
  const raw = window.location.hash.replace(/^#\/?/, '')
  return (ROUTE_IDS as string[]).includes(raw) ? (raw as RouteId) : 'home'
}

/** 返回 [当前页面, 跳转函数]；hash 变化时自动刷新 */
export function useHashRoute(): [RouteId, Navigate] {
  const [route, setRoute] = useState<RouteId>(parseHash)

  useEffect(() => {
    const onChange = (): void => setRoute(parseHash())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const navigate = useCallback<Navigate>((next) => {
    window.location.hash = `/${next}`
  }, [])

  return [route, navigate]
}
