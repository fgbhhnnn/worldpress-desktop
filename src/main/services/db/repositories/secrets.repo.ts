/**
 * secrets 表仓库：所有密钥的加密读写。
 * 约定：明文只在主进程内存里出现，数据库只落密文。
 */
import { getDb } from '../database'
import { decryptSecret, encryptSecret } from '../../security/secret-store'

/** 写入 / 覆盖一个密钥（自动加密） */
export function setSecret(name: string, plain: string): void {
  getDb()
    .prepare(
      `INSERT INTO secrets (name, cipher, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET cipher = excluded.cipher, updated_at = excluded.updated_at`
    )
    .run(name, encryptSecret(plain), new Date().toISOString())
}

/** 读取并解密一个密钥，不存在返回 null */
export function getSecret(name: string): string | null {
  const row = getDb().prepare('SELECT cipher FROM secrets WHERE name = ?').get(name) as
    | { cipher: string }
    | undefined
  return row ? decryptSecret(row.cipher) : null
}

/** 是否存在某个密钥 */
export function hasSecret(name: string): boolean {
  const row = getDb().prepare('SELECT 1 AS one FROM secrets WHERE name = ?').get(name)
  return Boolean(row)
}

/** 删除一个密钥（幂等） */
export function deleteSecret(name: string): void {
  getDb().prepare('DELETE FROM secrets WHERE name = ?').run(name)
}

/** 统计密钥条数（自检用） */
export function countSecrets(): number {
  const row = getDb().prepare('SELECT COUNT(*) AS c FROM secrets').get() as { c: number }
  return row.c
}
