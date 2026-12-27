/**
 * credentials 表仓库：服务器凭据（SSH）。
 * 用户名、主机、端口明文存；密码 / 私钥在 secrets 表（name = cred.<id>）。
 */
import { randomUUID } from 'node:crypto'
import { getDb } from '../database'
import { deleteSecret, getSecret, hasSecret, setSecret } from './secrets.repo'
import type { CredentialInput, CredentialRecord } from '@shared/types'

interface CredentialRow {
  id: string
  label: string
  host: string
  port: number
  username: string
  auth_type: 'password' | 'key'
  created_at: string
  updated_at: string
}

/** 行 → 对外结构 */
function mapRow(row: CredentialRow): CredentialRecord {
  return {
    id: row.id,
    label: row.label,
    host: row.host,
    port: row.port,
    username: row.username,
    authType: row.auth_type,
    hasSecret: hasSecret(`cred.${row.id}`),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

/** 列出全部服务器凭据（不含明文） */
export function listCredentials(): CredentialRecord[] {
  const rows = getDb()
    .prepare('SELECT * FROM credentials ORDER BY updated_at DESC')
    .all() as CredentialRow[]
  return rows.map(mapRow)
}

/** 按 id 取一条 */
export function getCredential(id: string): CredentialRecord | null {
  const row = getDb().prepare('SELECT * FROM credentials WHERE id = ?').get(id) as CredentialRow | undefined
  return row ? mapRow(row) : null
}

/**
 * 新增或更新服务器凭据。
 * - 没有 id → 生成一个
 * - secret 有值才写密钥；为空表示保留原密钥
 * - 新建时必须提供 secret
 */
export function saveCredential(input: CredentialInput): CredentialRecord {
  const label = input.label.trim()
  const host = input.host.trim()
  const username = input.username.trim()
  const port = Number(input.port)

  if (!label) throw new Error('请填写名称')
  if (!host) throw new Error('请填写服务器地址')
  if (!username) throw new Error('请填写用户名')
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('端口需在 1–65535 之间')

  const db = getDb()
  const now = new Date().toISOString()
  const id = input.id?.trim() || `srv_${randomUUID().slice(0, 8)}`
  const existing = db.prepare('SELECT id FROM credentials WHERE id = ?').get(id) as { id: string } | undefined

  if (existing) {
    db.prepare(
      `UPDATE credentials SET label = ?, host = ?, port = ?, username = ?, auth_type = ?, updated_at = ? WHERE id = ?`
    ).run(label, host, port, username, input.authType, now, id)
  } else {
    if (!input.secret) throw new Error('请填写密码或私钥')
    db.prepare(
      `INSERT INTO credentials (id, label, host, port, username, auth_type, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, label, host, port, username, input.authType, now, now)
  }

  if (input.secret && input.secret.length > 0) {
    setSecret(`cred.${id}`, input.secret)
  }

  const saved = getCredential(id)
  if (!saved) throw new Error('保存失败：读不到刚写入的凭据')
  return saved
}

/** 删除凭据连同密钥 */
export function removeCredential(id: string): void {
  getDb().prepare('DELETE FROM credentials WHERE id = ?').run(id)
  deleteSecret(`cred.${id}`)
}

/** 凭据总数（首页统计） */
export function countCredentials(): number {
  const row = getDb().prepare('SELECT COUNT(*) AS c FROM credentials').get() as { c: number }
  return row.c
}

/** 自检用：逐条解密校验，返回成功/失败条数（不输出明文） */
export function verifyCredentialSecrets(): { ok: number; bad: number } {
  const db = getDb()
  const rows = db.prepare('SELECT id FROM credentials').all() as Array<{ id: string }>
  let ok = 0
  let bad = 0
  for (const row of rows) {
    try {
      const value = getSecret(`cred.${row.id}`)
      if (value) ok += 1
      else bad += 1
    } catch {
      bad += 1
    }
  }
  return { ok, bad }
}
