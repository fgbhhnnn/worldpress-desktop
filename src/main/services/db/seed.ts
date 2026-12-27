/**
 * 首次启动的默认数据：
 * - 默认主题（ui.theme = light）
 * - 第三方 API 预设（来自 @shared/api-catalog 的 API_PRESETS）
 * 只在表为空的时候插入，不会覆盖用户已经改过的配置。
 */
import { getDb } from './database'
import { API_PRESETS } from '@shared/api-catalog'

/** 幂等的启动初始化（每次启动都可以调） */
export function seedDefaults(): void {
  const db = getDb()
  const now = new Date().toISOString()

  // 默认主题
  db.prepare(
    `INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES ('ui.theme', 'light', ?)`
  ).run(now)

  // 第三方 API 预设
  const count = (db.prepare('SELECT COUNT(*) AS c FROM api_providers').get() as { c: number }).c
  if (count > 0) return

  const insert = db.prepare(
    `INSERT OR IGNORE INTO api_providers
      (id, name, category, base_url, config_json, enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
  )
  for (const preset of API_PRESETS) {
    insert.run(preset.id, preset.name, preset.category, preset.baseUrl, JSON.stringify(preset.config), now, now)
  }
}
