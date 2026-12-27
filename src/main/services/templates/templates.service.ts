/**
 * 模板库服务：上传模板包、启停、套用到站点（任务 template.apply）。
 * 模板包约定：zip 里可以有 manifest.json（name/theme/plugins/pages/palette），
 * 也可以只有一个主题目录（含 style.css），这时 theme 取目录名。
 */
import { app } from 'electron'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import AdmZip from 'adm-zip'
import {
  getTemplate,
  listTemplates,
  removeTemplate,
  setTemplateEnabled,
  upsertTemplate
} from '../db/repositories/templates.repo'
import { patchSite, requireSite } from '../sites/sites.service'
import { SshSession, targetFromCredential } from '../ssh/ssh-client'
import { addAudit } from '../db/repositories/audit.repo'
import type { TaskContext } from '../tasks/task-queue'
import type { SiteTemplate, TemplateUploadInput } from '@shared/types'

/** 模板 zip 存放目录 */
function templateDir(): string {
  const dir = join(app.getPath('userData'), 'templates')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

/** 上传一个模板包（zip + manifest.json，或只有主题） */
export function uploadTemplate(input: TemplateUploadInput): SiteTemplate {
  if (!input.zipPath || !existsSync(input.zipPath)) throw new Error('找不到上传的 zip 文件')
  const zip = new AdmZip(input.zipPath)
  const entries = zip.getEntries().map((entry) => entry.entryName)
  const manifestEntry = entries.find((name) => /^([^/]+\/)?manifest\.json$/i.test(name))
  const styleEntry = entries.find((name) => /^([^/]+\/)?style\.css$/i.test(name))

  let manifest: Record<string, unknown> = {}
  if (manifestEntry) {
    try {
      manifest = JSON.parse(zip.readAsText(manifestEntry)) as Record<string, unknown>
    } catch {
      throw new Error('manifest.json 不是有效的 JSON')
    }
  }

  // 主题：优先 manifest.theme，其次 zip 里第一层目录名（含 style.css 的那个）
  const nestedTheme = styleEntry && styleEntry.includes('/') ? styleEntry.split('/')[0] : ''
  const theme = String(manifest.theme ?? nestedTheme ?? '').trim()
  if (!theme) throw new Error('模板包缺少主题：请在 manifest.json 里写 theme，或把主题目录（含 style.css）打进 zip')

  const now = new Date().toISOString()
  const id = `tpl_${randomUUID().slice(0, 8)}`
  const zipName = `${id}.zip`
  copyFileSync(input.zipPath, join(templateDir(), zipName))

  const paletteRaw = manifest.palette
  const palette: [string, string, string] =
    Array.isArray(paletteRaw) && paletteRaw.length >= 3
      ? [String(paletteRaw[0]), String(paletteRaw[1]), String(paletteRaw[2])]
      : ['#222222', '#4f7cff', '#f2f4f8']

  const template: SiteTemplate = {
    id,
    name: (input.name || String(manifest.name ?? '')).trim() || '未命名模板',
    category: (input.category || String(manifest.category ?? '')).trim() || '其他',
    description: (input.description || String(manifest.description ?? '')).trim(),
    theme,
    plugins: Array.isArray(manifest.plugins) ? manifest.plugins.map(String) : [],
    pages: Array.isArray(manifest.pages)
      ? (manifest.pages as Array<Record<string, unknown>>)
          .filter((page) => page && page.title)
          .map((page) => ({ title: String(page.title), slug: String(page.slug ?? String(page.title).toLowerCase()) }))
      : [],
    palette,
    source: 'uploaded',
    enabled: true,
    createdAt: now,
    updatedAt: now
  }
  upsertTemplate(template)
  return template
}

/** 模板库列表 */
export function listTemplatesSafe(): SiteTemplate[] {
  return listTemplates()
}

/** 启停 */
export function toggleTemplate(id: string, enabled: boolean): void {
  setTemplateEnabled(id, enabled)
}

/** 删除（内置不可删） */
export function deleteTemplate(id: string): void {
  removeTemplate(id)
}

/** 小睡（演示站点模拟套用模板时用） */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 套用模板任务：template.apply */
export async function applyTemplateTask(ctx: TaskContext, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const siteId = String(payload.siteId ?? '')
  const templateId = String(payload.templateId ?? '')
  const site = requireSite(siteId)
  const template = getTemplate(templateId)
  if (!template) throw new Error('模板不存在')
  if (!template.enabled) throw new Error('该模板已停用')

  ctx.log('info', `开始套用模板「${template.name}」→ 站点「${site.name}」`)
  const hasWoo = template.plugins.includes('woocommerce')

  // 演示站点：只演示步骤，不真的改东西
  if (site.isDemo) {
    const steps = [
      `安装主题：${template.theme}`,
      template.plugins.length > 0 ? `安装插件：${template.plugins.join('、')}` : '这个模板不需要装插件',
      ...template.pages.map((page) => `创建页面：${page.title}（/${page.slug}）`),
      '设置固定链接与首页'
    ]
    for (let index = 0; index < steps.length; index += 1) {
      ctx.log('info', `（演示）${steps[index]}`)
      ctx.progress(Math.round(((index + 1) / steps.length) * 100), steps[index])
      await sleep(200)
    }
    if (hasWoo) patchSite(siteId, { woo_enabled: true })
    addAudit({ siteId, siteName: site.name, action: 'template.apply', summary: `（演示）套用模板「${template.name}」` })
    return { applied: true, demo: true, templateId }
  }

  if (!site.wpPath) throw new Error('站点还没有装好 WordPress（缺少站点目录），请先一键装站')
  if (!site.credentialId) throw new Error('站点没有服务器凭据')
  const session = new SshSession(targetFromCredential(site.credentialId))
  await session.connect()
  const wp = `wp --path=${JSON.stringify(site.wpPath)} --allow-root`

  try {
    // 1) 主题
    ctx.progress(10, '安装主题')
    await runWp(ctx, session, `安装并启用主题 ${template.theme}`, `${wp} theme install ${template.theme} --activate --quiet`)
    // 2) 插件
    if (template.plugins.length > 0) {
      ctx.progress(35, '安装插件')
      await runWp(ctx, session, `安装插件：${template.plugins.join('、')}`, `${wp} plugin install ${template.plugins.join(' ')} --activate --quiet`)
    }
    // 3) 页面
    let homeId = ''
    for (let index = 0; index < template.pages.length; index += 1) {
      const page = template.pages[index]
      ctx.progress(50 + Math.round(((index + 1) / Math.max(1, template.pages.length)) * 35), `创建页面：${page.title}`)
      const existing = await session.exec(`${wp} post list --post_type=page --name=${JSON.stringify(page.slug)} --field=ID --format=ids`)
      const id = existing.stdout.trim().split(/\s+/)[0] ?? ''
      if (id) {
        ctx.log('info', `页面已存在，跳过：${page.title}`)
        if (page.slug === 'home') homeId = id
        continue
      }
      const created = await session.exec(
        `${wp} post create --post_type=page --post_title=${JSON.stringify(page.title)} --post_name=${JSON.stringify(page.slug)} --post_status=publish --porcelain`
      )
      const newId = created.stdout.trim().split('\n').pop() ?? ''
      ctx.log('info', `已创建页面：${page.title}${newId ? ` #${newId}` : ''}`)
      if (page.slug === 'home' && newId) homeId = newId
    }
    // 4) 首页与固定链接
    if (homeId) {
      await runWp(ctx, session, '把首页设为静态页面', `${wp} option update show_on_front page && ${wp} option update page_on_front ${homeId}`)
    }
    await runWp(ctx, session, '刷新固定链接', `${wp} rewrite flush`)
    if (hasWoo) patchSite(siteId, { woo_enabled: true })

    addAudit({ siteId, siteName: site.name, action: 'template.apply', summary: `套用模板「${template.name}」` })
    ctx.progress(100, '套用完成')
    return { applied: true, templateId }
  } catch (error) {
    addAudit({
      siteId,
      siteName: site.name,
      action: 'template.apply',
      summary: `套用模板失败：${error instanceof Error ? error.message : String(error)}`,
      ok: false
    })
    throw error
  } finally {
    session.close()
  }
}

/** 执行一条 wp 命令，失败把 stderr 带出来 */
async function runWp(ctx: TaskContext, session: SshSession, title: string, command: string): Promise<string> {
  ctx.log('info', `▶ ${title}`)
  const result = await session.exec(command, { timeoutMs: 5 * 60_000 })
  if (result.code !== 0) {
    const tail = (result.stderr || result.stdout).trim().split('\n').slice(-2).join(' | ')
    throw new Error(`${title} 失败：${tail || `退出码 ${result.code}`}`)
  }
  return result.stdout
}
