/**
 * SQLite 连接与迁移执行。
 * 数据库文件默认放在 userData/worldpress.db；测试时可用 WORLDPRESS_DB 覆盖。
 * 只在这里打开连接，其他模块统一用 getDb()。
 */
import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'node:path'
import { MIGRATIONS } from './migrations'

let db: Database.Database | null = null

/** 打开（或复用）数据库连接并跑完未应用的迁移 */
export function initDatabase(): Database.Database {
  if (db) return db
  const file = process.env.WORLDPRESS_DB || join(app.getPath('userData'), 'worldpress.db')
  db = new Database(file)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  applyMigrations(db)
  return db
}

/** 拿已初始化的数据库；没初始化就调用属于编码错误 */
export function getDb(): Database.Database {
  if (!db) throw new Error('数据库尚未初始化')
  return db
}

/** 关闭连接（应用退出 / 测试清理用） */
export function closeDatabase(): void {
  if (db) {
    db.close()
    db = null
  }
}

/**
 * 逐条执行未应用的迁移。
 * schema_migrations 记录已应用的版本号，重跑是幂等的。
 */
function applyMigrations(conn: Database.Database): void {
  conn.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  )`)

  const rows = conn.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>
  const applied = new Set(rows.map((row) => row.version))

  const mark = conn.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)')

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue
    const run = conn.transaction(() => {
      conn.exec(migration.sql)
      mark.run(migration.version, migration.name, new Date().toISOString())
    })
    run()
  }
}
