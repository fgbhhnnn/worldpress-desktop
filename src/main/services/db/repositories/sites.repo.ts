/**
 * sites 表仓库：站点增删改查。
 * 密钥（WordPress 应用密码、Woo key）在 secrets 表：
 *   site.<id>.app_password  →  WordPress 应用密码
 *   site.<id>.woo_key / .woo_secret → WooCommerce REST 密钥
 */
import { randomUUID } from 'node:crypto'
import { getDb } from '../database'
import { hasSecret } from './secrets.repo'
import type { SiteInput, SiteRecord, SiteStack, SiteStatus } from '@shared/types'

interface SiteRow {
  id: string
  name: string
  domain: string
  url: string
  credential_id: string | null
  status: SiteStatus
  stack: SiteStack
  wp_path: string | null
  wp_user: string | null
  wp_version: string | null
  php_version: string | null
  woo_enabled: number
  ssl_expires_at: string | null
  health_json: string | null
  notes: string | null
  is_demo: number
  created_at: string
  updated_at: string
  last_checked_at: string | null
}

/** 行 → SiteRecord */
function mapRow(row: SiteRow): SiteRecord {
  let health: SiteRecord['health'] = null
  if (row.health_json) {
    try {
      health = JSON.parse(row.health_json) as SiteRecord['health']
    } catch {
      health = null
    }
  }
  return {
    id: row.id,
    name: row.name,
    domain: row.domain,
    url: row.url,
    credentialId: row.credential_id,
    status: row.status,
    stack: row.stack,
    wpPath: row.wp_path,
    wpUser: row.wp_user,
    wpVersion: row.wp_version,
    phpVersion: row.php_version,
    wooEnabled: Boolean(row.woo_enabled),
    sslExpiresAt: row.ssl_expires_at,
    health,
    notes: row.notes,
    isDemo: Boolean(row.is_demo),
    hasAppPassword: hasSecret(`site.${row.id}.app_password`),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastCheckedAt: row.last_checked_at
  }
}

/** 列名 → 字段映射（用于 patch 生成 SET 子句） */
const PATCHABLE = new Set([
  'name',
  'domain',
  'url',
  'credential_id',
  'status',
  'stack',
  'wp_path',
  'wp_user',
  'wp_version',
  'php_version',
  'woo_enabled',
  'ssl_expires_at',
  'health_json',
  'notes',
  'is_demo',
  'last_checked_at'
])

/** 站点列表（最近更新在前） */
export function listSites(): SiteRecord[] {
  const rows = getDb().prepare('SELECT * FROM sites ORDER BY updated_at DESC').all() as SiteRow[]
  return rows.map(mapRow)
}

/** 单个站点 */
export function getSite(id: string): SiteRecord | null {
  const row = getDb().prepare('SELECT * FROM sites WHERE id = ?').get(id) as SiteRow | undefined
  return row ? mapRow(row) : null
}

/** 新建站点（状态 new，url 由域名推断） */
export function createSite(input: SiteInput): SiteRecord {
  const id = input.id ?? `site_${randomUUID().slice(0, 8)}`
  const now = new Date().toISOString()
  const url = input.domain ? `https://${input.domain}` : ''
  getDb()
    .prepare(
      `INSERT INTO sites (id, name, domain, url, credential_id, status, stack, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'new', ?, ?, ?, ?)`
    )
    .run(id, input.name, input.domain, url, input.credentialId ?? null, input.stack, input.notes ?? null, now, now)
  return getSite(id) as SiteRecord
}

/** 修改站点基础信息（名称 / 域名 / 凭据 / 备注） */
export function updateSite(input: SiteInput): SiteRecord {
  if (!input.id) throw new Error('缺少站点 ID')
  const now = new Date().toISOString()
  const url = input.domain ? `https://${input.domain}` : ''
  getDb()
    .prepare(
      `UPDATE sites SET name = ?, domain = ?, url = ?, credential_id = ?, stack = ?, notes = ?, updated_at = ?
        WHERE id = ?`
    )
    .run(input.name, input.domain, url, input.credentialId ?? null, input.stack, input.notes ?? null, now, input.id)
  const site = getSite(input.id)
  if (!site) throw new Error('站点不存在')
  return site
}

/** 局部更新（服务层用于回写安装结果、健康信息等） */
export function patchSite(id: string, patch: Record<string, unknown>): void {
  const keys = Object.keys(patch).filter((key) => PATCHABLE.has(key))
  if (keys.length === 0) return
  const sets = keys.map((key) => `${key} = ?`).join(', ')
  const values = keys.map((key) => {
    const value = patch[key]
    if (typeof value === 'boolean') return value ? 1 : 0
    if (value !== null && typeof value === 'object') return JSON.stringify(value)
    return value ?? null
  })
  getDb()
    .prepare(`UPDATE sites SET ${sets}, updated_at = ? WHERE id = ?`)
    .run(...values, new Date().toISOString(), id)
}

/** 删除站点（同时清掉它的站点级密钥） */
export function removeSite(id: string): void {
  const db = getDb()
  db.prepare('DELETE FROM sites WHERE id = ?').run(id)
  db.prepare("DELETE FROM secrets WHERE name LIKE ?").run(`site.${id}.%`)
  db.prepare('DELETE FROM snapshots WHERE site_id = ?').run(id)
}

/** 站点数量 */
export function countSites(): number {
  const row = getDb().prepare('SELECT COUNT(*) AS c FROM sites').get() as { c: number }
  return row.c
}
