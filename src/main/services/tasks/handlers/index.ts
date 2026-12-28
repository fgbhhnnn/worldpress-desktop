/**
 * 任务处理器注册入口。
 * 新加任务类型：在 handlers/ 下加一个文件导出 register 函数，在这里调用。
 */
import { taskQueue } from '../task-queue'
import { registerSystemCheckHandler } from './system-check'
import { installSiteTask } from '../../installer/installer'
import { applyTemplateTask } from '../../templates/templates.service'
import { previewTemplateTask } from '../../preview/preview.service'
import { installCodexTask } from '../../ai/codex.service'
import { createSnapshotTask, restoreSnapshotTask } from '../../snapshots/snapshots.service'
import { whiteBgTask } from '../../images/white-bg-task'
import { checkSite, requireSite } from '../../sites/sites.service'
import type { TaskContext } from '../task-queue'

/** 站点健康检查任务（system.check-site 的处理器） */
async function siteHealthTask(ctx: TaskContext, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const site = requireSite(String(payload.siteId ?? ''))
  ctx.log('info', `检查站点「${site.name}」是否可访问`)
  ctx.progress(30, '检查中')
  const health = await checkSite(site.id)
  ctx.log(health.ok ? 'info' : 'warn', health.ok ? '站点正常' : `检查未通过：${(health.notes ?? []).join('；')}`)
  ctx.progress(100, '完成')
  return health as unknown as Record<string, unknown>
}

/** 主进程启动时调用一次 */
export function registerTaskHandlers(): void {
  registerSystemCheckHandler()
  taskQueue.register('site.install', installSiteTask)
  taskQueue.register('site.health', siteHealthTask)
  taskQueue.register('template.apply', applyTemplateTask)
  taskQueue.register('template.preview', previewTemplateTask)
  taskQueue.register('codex.install', installCodexTask as unknown as (c: TaskContext, p: Record<string, unknown>) => Promise<Record<string, unknown> | void>)
  taskQueue.register('snapshot.create', createSnapshotTask as unknown as (c: TaskContext, p: Record<string, unknown>) => Promise<Record<string, unknown> | void>)
  taskQueue.register('snapshot.restore', restoreSnapshotTask)
  taskQueue.register('mode.white-bg', whiteBgTask as unknown as (c: TaskContext, p: Record<string, unknown>) => Promise<Record<string, unknown> | void>)
}
