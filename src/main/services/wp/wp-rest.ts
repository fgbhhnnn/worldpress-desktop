/**
 * WordPress REST API 客户端（Application Password 基本认证）。
 * 约定：site.url 是站点根地址，path 以 /wp-json/ 开头。
 */
import { getSecret } from '../db/repositories/secrets.repo'
import type { SiteRecord } from '@shared/types'

/** WordPress REST 认证信息 */
export interface WpAuth {
  url: string
  username: string
  appPassword: string
}

/** WooCommerce REST 认证信息 */
export interface WooAuth {
  url: string
  consumerKey: string
  consumerSecret: string
}

/** 把用户名和密码编码成 Basic 头的值 */
function toBasic(username: string, password: string): string {
  return `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`
}

/** 从站点记录 + secrets 里组装 WordPress REST 认证 */
export function wpAuthForSite(site: SiteRecord): WpAuth {
  if (!site.url) throw new Error('站点还没有配置地址')
  if (!site.wpUser) throw new Error('站点还没有 WordPress 用户名')
  const appPassword = getSecret(`site.${site.id}.app_password`)
  if (!appPassword) {
    throw new Error('该站点还没有保存 WordPress 应用密码：请重新执行安装流程，或在站点设置里补填')
  }
  return { url: site.url.replace(/\/$/, ''), username: site.wpUser, appPassword }
}

/** 从站点记录 + secrets 里组装 WooCommerce REST 认证 */
export function wooAuthForSite(site: SiteRecord): WooAuth {
  if (!site.url) throw new Error('站点还没有配置地址')
  const consumerKey = getSecret(`site.${site.id}.woo_key`)
  const consumerSecret = getSecret(`site.${site.id}.woo_secret`)
  if (!consumerKey || !consumerSecret) {
    throw new Error('该站点还没有配置 WooCommerce REST 密钥（安装 WooCommerce 时会自动生成）')
  }
  return { url: site.url.replace(/\/$/, ''), consumerKey, consumerSecret }
}

/** 请求入参 */
export interface WpRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  timeoutMs?: number
  /** 追加在 URL 后面的查询串（已编码好） */
  query?: string
}

/** 发一个 WP REST 请求并解析 JSON；非 2xx 抛出中文错误 */
export async function wpRequest<T>(auth: WpAuth, path: string, options: WpRequestOptions = {}): Promise<T> {
  const url = `${auth.url}${path}${options.query ? `${path.includes('?') ? '&' : '?'}${options.query}` : ''}`
  const res = await fetch(url, {
    method: options.method ?? 'GET',
    headers: {
      Authorization: toBasic(auth.username, auth.appPassword),
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: AbortSignal.timeout(options.timeoutMs ?? 30_000)
  })

  if (!res.ok) {
    let detail = ''
    try {
      const data = (await res.json()) as { message?: string; code?: string }
      detail = data.message ?? data.code ?? ''
    } catch {
      detail = ''
    }
    throw new Error(`WordPress 返回 HTTP ${res.status}${detail ? `：${detail}` : ''}`)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

/** 发一个 WooCommerce REST 请求（Basic + consumer key/secret） */
export async function wooRequest<T>(auth: WooAuth, path: string, options: WpRequestOptions = {}): Promise<T> {
  const url = `${auth.url}${path}${options.query ? `${path.includes('?') ? '&' : '?'}${options.query}` : ''}`
  const res = await fetch(url, {
    method: options.method ?? 'GET',
    headers: {
      Authorization: toBasic(auth.consumerKey, auth.consumerSecret),
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: AbortSignal.timeout(options.timeoutMs ?? 30_000)
  })

  if (!res.ok) {
    let detail = ''
    try {
      const data = (await res.json()) as { message?: string; code?: string }
      detail = data.message ?? data.code ?? ''
    } catch {
      detail = ''
    }
    throw new Error(`WooCommerce 返回 HTTP ${res.status}${detail ? `：${detail}` : ''}`)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}
