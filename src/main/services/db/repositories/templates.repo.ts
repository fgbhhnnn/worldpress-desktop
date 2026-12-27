/**
 * templates 表仓库：站点模板库。
 * 首次启动把内置模板写进去；上传的模板 source = uploaded。
 */
import { getDb } from '../database'
import { BUILTIN_TEMPLATES } from '@shared/template-catalog'
import type { SiteTemplate } from '@shared/types'

interface TemplateRow {
  id: string
  name: string
  category: string
  description: string
  theme: string
  plugins_json: string
  pages_json: string
  palette_json: string
  source: 'builtin' | 'uploaded' | 'ai'
  enabled: number
  created_at: string
  updated_at: string
}

/** 安全解析 JSON，失败用兜底值 */
function parseJson<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T
  } catch {
    return fallback
  }
}

/** 行 → SiteTemplate */
function mapRow(row: TemplateRow): SiteTemplate {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    description: row.description,
    theme: row.theme,
    plugins: parseJson<string[]>(row.plugins_json, []),
    pages: parseJson<SiteTemplate['pages']>(row.pages_json, []),
    palette: parseJson<SiteTemplate['palette']>(row.palette_json, ['#222222', '#4f7cff', '#f2f4f8']),
    source: row.source,
    enabled: Boolean(row.enabled),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

/** 列表：启用的在前，内置在前 */
export function listTemplates(): SiteTemplate[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM templates ORDER BY enabled DESC,
         CASE source WHEN 'builtin' THEN 0 ELSE 1 END, updated_at DESC`
    )
    .all() as TemplateRow[]
  return rows.map(mapRow)
}

/** 单个模板 */
export function getTemplate(id: string): SiteTemplate | null {
  const row = getDb().prepare('SELECT * FROM templates WHERE id = ?').get(id) as TemplateRow | undefined
  return row ? mapRow(row) : null
}

/** 保存一个模板（新增或按 id 覆盖） */
export function upsertTemplate(template: SiteTemplate): void {
  getDb()
    .prepare(
      `INSERT INTO templates
        (id, name, category, description, theme, plugins_json, pages_json, palette_json, source, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name, category = excluded.category, description = excluded.description,
         theme = excluded.theme, plugins_json = excluded.plugins_json, pages_json = excluded.pages_json,
         palette_json = excluded.palette_json, source = excluded.source, enabled = excluded.enabled,
         updated_at = excluded.updated_at`
    )
    .run(
      template.id,
      template.name,
      template.category,
      template.description,
      template.theme,
      JSON.stringify(template.plugins),
      JSON.stringify(template.pages),
      JSON.stringify(template.palette),
      template.source,
      template.enabled ? 1 : 0,
      template.createdAt,
      template.updatedAt
    )
}

/** 启停模板 */
export function setTemplateEnabled(id: string, enabled: boolean): void {
  getDb()
    .prepare('UPDATE templates SET enabled = ?, updated_at = ? WHERE id = ?')
    .run(enabled ? 1 : 0, new Date().toISOString(), id)
}

/** 删除模板（只允许删非内置的） */
export function removeTemplate(id: string): void {
  const template = getTemplate(id)
  if (!template) return
  if (template.source === 'builtin') throw new Error('内置模板不能删除，可以停用')
  getDb().prepare('DELETE FROM templates WHERE id = ?').run(id)
}

/** 首次启动播种：只插入 DB 里还没有的内置模板 */
export function seedBuiltinTemplates(): void {
  const db = getDb()
  const insert = db.prepare('SELECT id FROM templates WHERE id = ?')
  for (const template of BUILTIN_TEMPLATES) {
    const exists = insert.get(template.id)
    if (!exists) upsertTemplate(template)
  }
}
