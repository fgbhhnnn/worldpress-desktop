/**
 * image_presets 表仓库：修图模式的后台图片配置（预设）。
 * 首次启动播种默认预设（见 @shared/image-catalog）。
 */
import { randomUUID } from 'node:crypto'
import { getDb } from '../database'
import { DEFAULT_IMAGE_PRESETS } from '@shared/image-catalog'
import type { ImagePreset, ImagePresetInput } from '@shared/types'

interface PresetRow {
  id: string
  name: string
  width: number
  height: number
  padding_percent: number
  background: string
  format: ImagePreset['format']
  quality: number
  created_at: string
}

/** 行 → ImagePreset */
function mapRow(row: PresetRow): ImagePreset {
  return {
    id: row.id,
    name: row.name,
    width: row.width,
    height: row.height,
    paddingPercent: row.padding_percent,
    background: row.background,
    format: row.format,
    quality: row.quality,
    createdAt: row.created_at
  }
}

/** 全部预设（按创建时间） */
export function listImagePresets(): ImagePreset[] {
  const rows = getDb().prepare('SELECT * FROM image_presets ORDER BY created_at ASC').all() as PresetRow[]
  return rows.map(mapRow)
}

/** 单个预设 */
export function getImagePreset(id: string): ImagePreset | null {
  const row = getDb().prepare('SELECT * FROM image_presets WHERE id = ?').get(id) as PresetRow | undefined
  return row ? mapRow(row) : null
}

/** 新增或修改预设 */
export function saveImagePreset(input: ImagePresetInput): ImagePreset {
  const db = getDb()
  const width = Math.max(64, Math.min(8000, Math.round(input.width)))
  const height = Math.max(64, Math.min(8000, Math.round(input.height)))
  const padding = Math.max(0, Math.min(30, Math.round(input.paddingPercent)))
  const quality = Math.max(30, Math.min(100, Math.round(input.quality)))

  if (input.id) {
    db.prepare(
      `UPDATE image_presets SET name = ?, width = ?, height = ?, padding_percent = ?, background = ?, format = ?, quality = ?
        WHERE id = ?`
    ).run(input.name, width, height, padding, input.background, input.format, quality, input.id)
    const updated = getImagePreset(input.id)
    if (!updated) throw new Error('预设不存在')
    return updated
  }

  const id = `preset_${randomUUID().slice(0, 8)}`
  db.prepare(
    `INSERT INTO image_presets (id, name, width, height, padding_percent, background, format, quality, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, input.name, width, height, padding, input.background, input.format, quality, new Date().toISOString())
  return getImagePreset(id) as ImagePreset
}

/** 删除预设（至少保留一个） */
export function removeImagePreset(id: string): void {
  const count = (getDb().prepare('SELECT COUNT(*) AS c FROM image_presets').get() as { c: number }).c
  if (count <= 1) throw new Error('至少保留一个修图预设')
  getDb().prepare('DELETE FROM image_presets WHERE id = ?').run(id)
}

/** 首次启动播种默认预设 */
export function seedImagePresets(): void {
  const count = (getDb().prepare('SELECT COUNT(*) AS c FROM image_presets').get() as { c: number }).c
  if (count > 0) return
  const now = new Date().toISOString()
  const insert = getDb().prepare(
    `INSERT INTO image_presets (id, name, width, height, padding_percent, background, format, quality, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
  DEFAULT_IMAGE_PRESETS.forEach((preset, index) => {
    insert.run(`preset_${index + 1}`, preset.name, preset.width, preset.height, preset.paddingPercent, preset.background, preset.format, preset.quality, now)
  })
}
