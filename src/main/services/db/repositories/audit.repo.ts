/**
 * audit_logs 表仓库：操作审计（谁在什么时候对哪个站点做了什么）。
 */
import { randomUUID } from 'node:crypto'
import { getDb } from '../database'
import type { AuditRecord } from '@shared/types'

interface AuditRow {
  id: string
  at: string
  site_id: string | null
  site_name: string | null
  action: string
  summary: string
  ok: number
}

/** 写一条审计 */
export function addAudit(input: {
  siteId?: string | null
  siteName?: string | null
  action: string
  summary: string
  ok?: boolean
}): void {
  getDb()
    .prepare('INSERT INTO audit_logs (id, at, site_id, site_name, action, summary, ok) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(
      `aud_${randomUUID().slice(0, 8)}`,
      new Date().toISOString(),
      input.siteId ?? null,
      input.siteName ?? null,
      input.action,
      input.summary,
      input.ok === false ? 0 : 1
    )
}

/** 最近的审计记录 */
export function listAudit(limit = 100): AuditRecord[] {
  const rows = getDb().prepare('SELECT * FROM audit_logs ORDER BY at DESC LIMIT ?').all(limit) as AuditRow[]
  return rows.map((row) => ({
    id: row.id,
    at: row.at,
    siteId: row.site_id,
    siteName: row.site_name,
    action: row.action,
    summary: row.summary,
    ok: Boolean(row.ok)
  }))
}

/** 审计条数 */
export function countAudit(): number {
  const row = getDb().prepare('SELECT COUNT(*) AS c FROM audit_logs').get() as { c: number }
  return row.c
}
