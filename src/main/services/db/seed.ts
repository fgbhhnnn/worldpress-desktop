/**
 * 首次启动的默认数据：
 * - 默认主题（ui.theme = light）
 * - 第三方 API 预设（来自 @shared/api-catalog 的 API_PRESETS）
 * - 默认套餐（account.plan = free）
 * - 内置站点模板（templates 表）
 * - 默认修图预设（image_presets 表）
 * 只在表为空的时候插入，不会覆盖用户已经改过的配置。
 */
import { getDb } from './database'
import { API_PRESETS } from '@shared/api-catalog'
import { seedBuiltinTemplates } from './repositories/templates.repo'
import { seedImagePresets } from './repositories/image-presets.repo'

/** 幂等的启动初始化（每次启动都可以调） */
export function seedDefaults(): void {
  const db = getDb()
  const now = new Date().toISOString()

  // 默认主题、默认套餐、AI 模型
  db.prepare(
    `INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES ('ui.theme', 'light', ?)`
  ).run(now)
  db.prepare(
    `INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES ('account.plan', 'free', ?)`
  ).run(now)

  // 第三方 API 预设：逐个 INSERT OR IGNORE，新版本新增的预设也能自动补齐（不覆盖用户改过的）
  const insert = db.prepare(
    `INSERT OR IGNORE INTO api_providers
      (id, name, category, base_url, config_json, enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
  )
  for (const preset of API_PRESETS) {
    insert.run(preset.id, preset.name, preset.category, preset.baseUrl, JSON.stringify(preset.config), now, now)
  }

  // 模板库与修图预设（各自幂等）
  seedBuiltinTemplates()
  seedImagePresets()
}
