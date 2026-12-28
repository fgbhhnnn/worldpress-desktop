/**
 * 本地预览服务：把一套模板装进本机 WordPress 并启动预览。
 * 流程：准备运行时（首次下载）→ 复制站点目录 → wp core install → 装主题插件、建页面 →
 * 启动 PHP 内置服务器 → 打开浏览器。
 * 装好的站点一直留在本地，用户可以在浏览器里改；推送到服务器见 publish.service。
 */
import { addAudit } from '../db/repositories/audit.repo'
import { getTemplate } from '../db/repositories/templates.repo'
import type { TaskContext } from '../tasks/task-queue'
import {
  ensureRuntime,
  markPreviewReady,
  openPreview,
  portFor,
  prepareSite,
  previewCoreInstalled,
  previewInstalled,
  runWpCli,
  startPreviewServer
} from './runtime'

/** 本地预览的固定管理员（只在 127.0.0.1，不外发） */
const PREVIEW_ADMIN = { user: 'admin', password: 'worldpress', email: 'admin@local.test' }

/** 跑一条 wp-cli，失败带上尾部输出抛错 */
async function wp(siteDir: string, args: string[], title: string): Promise<string> {
  const result = await runWpCli(siteDir, args)
  if (result.code !== 0) {
    const tail = (result.stderr || result.stdout).trim().split('\n').slice(-3).join(' | ')
    throw new Error(`${title}失败：${tail || `退出码 ${result.code}`}`)
  }
  return result.stdout.trim()
}

/** 正在跑的预览任务：同一模板同时只允许一个（连点两下不会互相踩目录） */
const running = new Map<string, Promise<void>>()

/** 本地预览任务：template.preview */
export async function previewTemplateTask(ctx: TaskContext, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const templateId = String(payload.templateId ?? '')
  const template = getTemplate(templateId)
  if (!template) throw new Error('模板不存在')
  if (running.has(templateId)) throw new Error('这套模板正在准备预览，等刚才那次跑完（或先取消它）')
  const gate = (async () => {})()
  running.set(templateId, gate)
  void gate
  try {
    return await runPreview(ctx, templateId, template)
  } finally {
    running.delete(templateId)
  }
}

/** 真正的预览流程 */
async function runPreview(ctx: TaskContext, templateId: string, template: NonNullable<ReturnType<typeof getTemplate>>): Promise<Record<string, unknown>> {

  const port = portFor(templateId)
  ctx.progress(5, '准备本地运行环境')
  if (ctx.isCanceled()) throw new Error('已取消')
  await ensureRuntime((text) => ctx.progress(10, text))

  ctx.progress(30, '复制 WordPress 文件到预览目录（首次约 1 分钟，之后不再复制）')
  const siteDir = await prepareSite(templateId, port)
  if (!previewInstalled(templateId)) {
    if (previewCoreInstalled(templateId)) {
      ctx.log('info', 'WordPress 上次已经装过，继续补装主题、插件和页面')
    } else {
      ctx.progress(45, '安装 WordPress')
      await wp(
        siteDir,
        [
          'core', 'install',
          `--url=http://127.0.0.1:${port}`,
          `--title=${template.name}`,
          `--admin_user=${PREVIEW_ADMIN.user}`,
          `--admin_password=${PREVIEW_ADMIN.password}`,
          `--admin_email=${PREVIEW_ADMIN.email}`,
          '--skip-email'
        ],
        '安装 WordPress'
      )
    }
    ctx.progress(60, `安装主题 ${template.theme}`)
    await wp(siteDir, ['theme', 'install', template.theme, '--activate'], '安装主题')
    // 插件一个个装：某个装不上或激活失败（比如需要真实域名、要求 HTTPS）只告警不中断，
    // 本地预览以看效果为主，不能因为一个插件把整套预览搞挂
    for (const plugin of template.plugins) {
      ctx.progress(72, `安装插件 ${plugin}`)
      try {
        await wp(siteDir, ['plugin', 'install', plugin, '--no-activate'], `安装插件 ${plugin}`)
        const activated = await runWpCli(siteDir, ['plugin', 'activate', plugin])
        if (activated.code !== 0) {
          const tail = (activated.stderr || activated.stdout).trim().split('\n').slice(-2).join(' | ')
          ctx.log('warn', `插件 ${plugin} 装好了但激活失败，先跳过激活：${tail}`)
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        ctx.log('warn', `插件 ${plugin} 本地装不上，已跳过：${reason}`)
      }
    }
    let homeId = ''
    for (const page of template.pages) {
      ctx.progress(85, `创建页面：${page.title}`)
      const existing = await runWpCli(siteDir, ['post', 'list', '--post_type=page', `--name=${page.slug}`, '--field=ID', '--format=ids'])
      const existingId = existing.stdout.trim().split(/\s+/)[0] ?? ''
      if (existingId) {
        ctx.log('info', `页面已存在，跳过：${page.title}`)
        if (page.slug === 'home') homeId = existingId
        continue
      }
      const id = await wp(
        siteDir,
        ['post', 'create', '--post_type=page', `--post_title=${page.title}`, `--post_name=${page.slug}`, '--post_status=publish', '--porcelain'],
        `创建页面 ${page.title}`
      )
      if (page.slug === 'home') homeId = id.split('\n').pop() ?? ''
    }
    if (homeId) {
      await wp(siteDir, ['option', 'update', 'show_on_front', 'page'], '设置首页')
      await wp(siteDir, ['option', 'update', 'page_on_front', homeId], '设置首页')
    }
    await wp(siteDir, ['rewrite', 'structure', '/%postname%/', '--hard'], '设置固定链接')
    await wp(siteDir, ['rewrite', 'flush', '--hard'], '刷新固定链接')
    markPreviewReady(templateId)
    ctx.log('info', `本地预览装好了。后台：http://127.0.0.1:${port}/wp-admin  账号 ${PREVIEW_ADMIN.user} / ${PREVIEW_ADMIN.password}`)
    await wp(siteDir, ['rewrite', 'flush', '--hard'], '刷新固定链接')
    ctx.log('info', `本地预览装好了。后台：http://127.0.0.1:${port}/wp-admin  账号 ${PREVIEW_ADMIN.user} / ${PREVIEW_ADMIN.password}`)
  } else {
    ctx.log('info', '这套模板已经在本地装过，直接打开（你改过的内容都还在）')
  }

  ctx.progress(95, '启动预览')
  const { url } = await startPreviewServer(templateId)
  await openPreview(url)
  addAudit({ siteId: null, siteName: '本地预览', action: 'template.preview', summary: `本地预览模板「${template.name}」${url}` })
  ctx.progress(100, '预览已打开')
  return { url, port, user: PREVIEW_ADMIN.user, password: PREVIEW_ADMIN.password }
}
