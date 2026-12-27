/**
 * api_providers 表仓库：第三方 API 配置中心。
 * 密钥不放这张表，统一在 secrets 表（name = api.<id>）。
 */
import { getDb } from '../database'
import { deleteSecret, hasSecret, setSecret } from './secrets.repo'
import type { ApiProviderConfig, ApiProviderInput } from '@shared/types'

interface ApiProviderRow {
  id: string
  name: string
  category: string
  base_url: string
  config_json: string
  enabled: number
  created_at: string
  updated_at: string
}

/** 把数据库行转成对外的配置对象（解析 JSON、布尔转换、补 hasSecret） */
function mapRow(row: ApiProviderRow): ApiProviderConfig {
  let config: Record<string, unknown> = {}
  try {
    config = JSON.parse(row.config_json) as Record<string, unknown>
  } catch {
    config = {}
  }
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    baseUrl: row.base_url,
    enabled: row.enabled === 1,
    config,
    hasSecret: hasSecret(`api.${row.id}`),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

/** 列出全部第三方 API 配置 */
export function listApiProviders(): ApiProviderConfig[] {
  const rows = getDb()
    .prepare('SELECT * FROM api_providers ORDER BY category ASC, name ASC')
    .all() as ApiProviderRow[]
  return rows.map(mapRow)
}

/** 按 id 取一条配置 */
export function getApiProvider(id: string): ApiProviderConfig | null {
  const row = getDb().prepare('SELECT * FROM api_providers WHERE id = ?').get(id) as
    | ApiProviderRow
    | undefined
  return row ? mapRow(row) : null
}

/**
 * 新增或更新一条配置。
 * - id 已存在 → 更新；不存在 → 插入
 * - input.secret 有值才更新密钥；为 null/undefined 表示保持原密钥
 */
export function saveApiProvider(input: ApiProviderInput): ApiProviderConfig {
  const id = input.id.trim()
  if (!id) throw new Error('配置 ID 不能为空')
  if (!input.name.trim()) throw new Error('名称不能为空')

  const db = getDb()
  const now = new Date().toISOString()
  const existing = db.prepare('SELECT id FROM api_providers WHERE id = ?').get(id) as { id: string } | undefined

  if (existing) {
    db.prepare(
      `UPDATE api_providers
          SET name = ?, category = ?, base_url = ?, config_json = ?, enabled = ?, updated_at = ?
        WHERE id = ?`
    ).run(input.name.trim(), input.category.trim(), input.baseUrl.trim(), JSON.stringify(input.config ?? {}), input.enabled ? 1 : 0, now, id)
  } else {
    db.prepare(
      `INSERT INTO api_providers (id, name, category, base_url, config_json, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, input.name.trim(), input.category.trim(), input.baseUrl.trim(), JSON.stringify(input.config ?? {}), input.enabled ? 1 : 0, now, now)
  }

  if (input.secret && input.secret.length > 0) {
    setSecret(`api.${id}`, input.secret)
  }

  const saved = getApiProvider(id)
  if (!saved) throw new Error('保存失败：读不到刚写入的配置')
  return saved
}

/** 只切启停，不动其他字段 */
export function setApiProviderEnabled(id: string, enabled: boolean): void {
  const res = getDb()
    .prepare('UPDATE api_providers SET enabled = ?, updated_at = ? WHERE id = ?')
    .run(enabled ? 1 : 0, new Date().toISOString(), id)
  if (res.changes === 0) throw new Error('配置不存在')
}

/** 删除配置连同密钥 */
export function removeApiProvider(id: string): void {
  getDb().prepare('DELETE FROM api_providers WHERE id = ?').run(id)
  deleteSecret(`api.${id}`)
}

/** 配置总数与启用数（首页 / 自检用） */
export function countApiProviders(): { total: number; enabled: number } {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN enabled = 1 THEN 1 ELSE 0 END), 0) AS enabled
         FROM api_providers`
    )
    .get() as { total: number; enabled: number }
  return row
}
