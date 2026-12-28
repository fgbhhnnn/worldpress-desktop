/**
 * 领域 IPC：站点、内容、商品、模板库、修图模式、快照、文件选择框、系统统计。
 * 全部只做参数校验 + 调 service，不写业务逻辑。
 */
import { app, dialog, shell } from 'electron'
import { existsSync, statSync } from 'node:fs'
import { IPC } from '@shared/ipc'
import { handle } from './helpers'
import type {
  ImagePresetInput,
  SiteInput,
  TemplateUploadInput,
  WhiteBgJobInput,
  WooProductInput,
  WpPostInput
} from '@shared/types'
import {
  checkSite,
  createDemoSite,
  createSiteRecord,
  listSitesSafe,
  removeSiteRecord,
  requireSite,
  saveSiteAppPassword,
  saveSiteWooKeys,
  testConnection,
  updateSiteRecord
} from '../services/sites/sites.service'
import { getPost, listPosts, removePost, savePost } from '../services/wp/content.service'
import { importProductsCsv, listProducts, removeProduct, saveProduct } from '../services/wp/woo.service'
import {
  applyTemplateTask,
  deleteTemplate,
  listTemplatesSafe,
  toggleTemplate,
  uploadTemplate
} from '../services/templates/templates.service'
import {
  listImagePresets,
  removeImagePreset,
  saveImagePreset
} from '../services/db/repositories/image-presets.repo'
import { taskQueue } from '../services/tasks/task-queue'
import {
  createSnapshotTask,
  deleteSnapshot,
  restoreSnapshotTask,
  snapshotsForSite
} from '../services/snapshots/snapshots.service'
import { countSites } from '../services/db/repositories/sites.repo'
import { countSnapshots } from '../services/db/repositories/snapshots.repo'
import { countApiProviders } from '../services/db/repositories/api-providers.repo'
import { listTasks } from '../services/db/repositories/tasks.repo'
import { getQuotaStatus } from '../services/account/quota.service'

/** 注册领域相关 IPC */
export function registerDomainIpc(): void {
  // ---------- 站点 ----------
  handle(IPC.sitesList, () => listSitesSafe())
  handle(IPC.sitesGet, (payload: { id: string }) => requireSite(payload.id))
  handle(IPC.sitesCreate, (input: SiteInput) => createSiteRecord(input))
  handle(IPC.sitesUpdate, (input: SiteInput) => updateSiteRecord(input))
  handle<null>(IPC.sitesRemove, (payload: { id: string }) => {
    removeSiteRecord(payload.id)
    return null
  })
  handle(IPC.sitesTestConnection, (payload: { credentialId: string }) => testConnection(payload.credentialId))
  handle(IPC.sitesCreateDemo, (payload: { name?: string }) => createDemoSite(payload?.name || '演示站点'))

  // 站点接入信息：应用到 WordPress 的密码 / WooCommerce 密钥（用户在站点详情里补填）
  handle(IPC.sitesSetAccess, (payload: {
    siteId: string
    wpUser?: string
    appPassword?: string
    wooConsumerKey?: string
    wooConsumerSecret?: string
  }) => {
    requireSite(payload.siteId)
    if (payload.appPassword) saveSiteAppPassword(payload.siteId, payload.appPassword.trim())
    if (payload.wooConsumerKey && payload.wooConsumerSecret) {
      saveSiteWooKeys(payload.siteId, payload.wooConsumerKey.trim(), payload.wooConsumerSecret.trim())
    }
    return requireSite(payload.siteId)
  })

  // ---------- 内容 ----------
  handle(IPC.postsList, (payload: { siteId: string; type: 'post' | 'page' }) =>
    listPosts(payload.siteId, payload.type === 'page' ? 'page' : 'post')
  )
  handle(IPC.postsGet, (payload: { siteId: string; id: number; type: 'post' | 'page' }) =>
    getPost(payload.siteId, Number(payload.id), payload.type === 'page' ? 'page' : 'post')
  )
  handle(IPC.postsSave, (payload: { siteId: string; input: WpPostInput }) => savePost(payload.siteId, payload.input))
  handle<null>(IPC.postsRemove, (payload: { siteId: string; id: number; type: 'post' | 'page' }) => {
    return removePost(payload.siteId, Number(payload.id), payload.type === 'page' ? 'page' : 'post').then(() => null)
  })

  // ---------- 商品（WooCommerce） ----------
  handle(IPC.productsList, (payload: { siteId: string }) => listProducts(payload.siteId))
  handle(IPC.productsSave, (payload: { siteId: string; input: WooProductInput }) => saveProduct(payload.siteId, payload.input))
  handle<null>(IPC.productsRemove, (payload: { siteId: string; id: number }) =>
    removeProduct(payload.siteId, Number(payload.id)).then(() => null)
  )
  handle(IPC.productsImport, (payload: { siteId: string; csv: string }) => importProductsCsv(payload.siteId, payload.csv))

  // ---------- 模板库 ----------
  handle(IPC.templatesList, () => listTemplatesSafe())
  handle(IPC.templatesUpload, (input: TemplateUploadInput) => uploadTemplate(input))
  handle<null>(IPC.templatesToggle, (payload: { id: string; enabled: boolean }) => {
    toggleTemplate(payload.id, Boolean(payload.enabled))
    return null
  })
  handle<null>(IPC.templatesRemove, (payload: { id: string }) => {
    deleteTemplate(payload.id)
    return null
  })
  handle(IPC.templatesApply, (payload: { siteId: string; templateId: string }) =>
    taskQueue.create({
      kind: 'template.apply',
      title: `套用模板到站点`,
      payload: { siteId: payload.siteId, templateId: payload.templateId }
    })
  )
  handle(IPC.templatesPreview, (payload: { templateId: string }) =>
    taskQueue.create({
      kind: 'template.preview',
      title: '本地预览模板',
      payload: { templateId: payload.templateId }
    })
  )

  // ---------- 修图模式 ----------
  handle(IPC.imagePresetsList, () => listImagePresets())
  handle(IPC.imagePresetsSave, (input: ImagePresetInput) => saveImagePreset(input))
  handle<null>(IPC.imagePresetsRemove, (payload: { id: string }) => {
    removeImagePreset(payload.id)
    return null
  })
  handle(IPC.imageRun, (input: WhiteBgJobInput) =>
    taskQueue.create({
      kind: 'mode.white-bg',
      title: '修图模式 · 白底图',
      payload: input as unknown as Record<string, unknown>
    })
  )

  // ---------- 文件选择框 ----------
  handle(IPC.dialogPickFiles, async () => {
    const result = await dialog.showOpenDialog({
      title: '选择图片',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: '图片', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'tif', 'tiff', 'zip'] }]
    })
    return result.canceled ? [] : result.filePaths
  })
  handle(IPC.dialogPickDirectory, async () => {
    const result = await dialog.showOpenDialog({ title: '选择文件夹', properties: ['openDirectory'] })
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]
  })
  handle(IPC.dialogInspectPath, async (payload: { path: string }) => {
    const target = (payload?.path ?? '').trim()
    if (!target || !existsSync(target)) return { exists: false, kind: 'missing' }
    try {
      const stat = statSync(target)
      if (stat.isDirectory()) return { exists: true, kind: 'dir' }
      if (/\.zip$/i.test(target)) return { exists: true, kind: 'zip' }
      if (/\.(jpe?g|png|webp|bmp|tiff?)$/i.test(target)) return { exists: true, kind: 'file' }
      return { exists: true, kind: 'other' }
    } catch {
      return { exists: false, kind: 'missing' }
    }
  })
  handle(IPC.shellOpenPath, async (payload: { path: string }) => {
    if (!payload?.path) throw new Error('缺少路径')
    return shell.openPath(payload.path)
  })

  // ---------- 快照 ----------
  handle(IPC.snapshotsList, (payload: { siteId: string }) => snapshotsForSite(payload.siteId))
  handle(IPC.snapshotsCreate, (payload: { siteId: string; label: string }) =>
    taskQueue.create({ kind: 'snapshot.create', title: `打快照：${payload.label || '手动快照'}`, payload })
  )
  handle(IPC.snapshotsRestore, (payload: { snapshotId: string }) =>
    taskQueue.create({ kind: 'snapshot.restore', title: '回滚到快照', payload })
  )
  handle<null>(IPC.snapshotsRemove, (payload: { snapshotId: string }) => {
    deleteSnapshot(payload.snapshotId)
    return null
  })

  // ---------- 系统统计 ----------
  handle(IPC.systemStats, () => ({
    siteCount: countSites(),
    taskCount: listTasks(1000).length,
    snapshotCount: countSnapshots(),
    api: countApiProviders(),
    quota: getQuotaStatus(),
    version: app.getVersion()
  }))

  // ---------- 站点健康检查（创建任务） ----------
  handle(IPC.systemCheckSite, (payload: { siteId: string }) =>
    taskQueue.create({ kind: 'site.health', title: '站点健康检查', payload })
  )
  handle(IPC.systemQuickCheck, (payload: { siteId: string }) => checkSite(payload.siteId))

  // 应用默认未使用 electron.app 时保持引用，方便将来读取路径
  void app
}
