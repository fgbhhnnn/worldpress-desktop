/**
 * snapshots 表仓库：站点快照记录（文件 + 数据库备份）。
 * 快照本体在服务器上（remote_path 目录），本表只记元数据。
 */
import { randomUUID } from 'node:crypto'
import { getDb } from '../database'
import type { SnapshotRecord } from '@shared/types'

interface SnapshotRow {
  id: string
  site_id: string
  label: string
  kind: string
  remote_path: string | null
  created_at: string
}

/** 行 → SnapshotRecord */
function mapRow(row: SnapshotRow): SnapshotRecord {
  return {
    id: row.id,
    siteId: row.site_id,
    label: row.label,
    kind: row.kind,
    createdAt: row.created_at,
    remotePath: row.remote_path
  }
}

/** 某站点的快照（新的在前） */
export function listSnapshots(siteId: string): SnapshotRecord[] {
  const rows = getDb()
    .prepare('SELECT * FROM snapshots WHERE site_id = ? ORDER BY created_at DESC')
    .all(siteId) as SnapshotRow[]
  return rows.map(mapRow)
}

/** 单个快照 */
export function getSnapshot(id: string): SnapshotRecord | null {
  const row = getDb().prepare('SELECT * FROM snapshots WHERE id = ?').get(id) as SnapshotRow | undefined
  return row ? mapRow(row) : null
}

/** 新增快照记录 */
export function addSnapshot(input: { siteId: string; label: string; kind: string; remotePath: string | null }): SnapshotRecord {
  const id = `snap_${randomUUID().slice(0, 8)}`
  getDb()
    .prepare('INSERT INTO snapshots (id, site_id, label, kind, remote_path, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, input.siteId, input.label, input.kind, input.remotePath, new Date().toISOString())
  return getSnapshot(id) as SnapshotRecord
}

/** 删除快照记录 */
export function removeSnapshot(id: string): void {
  getDb().prepare('DELETE FROM snapshots WHERE id = ?').run(id)
}

/** 快照总数 */
export function countSnapshots(): number {
  const row = getDb().prepare('SELECT COUNT(*) AS c FROM snapshots').get() as { c: number }
  return row.c
}
