/**
 * preload：把主进程能力包装成 window.worldpress。
 * 约定：所有调用返回 Promise；主进程 Result.ok=false 时抛出 Error（中文文案）。
 */
import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '@shared/ipc'
import type { Result, TaskEvent } from '@shared/types'
import type { WorldpressBridge } from '@shared/bridge'

/** 调主进程并解包 Result：失败抛错，成功返回 data */
async function invoke<T>(channel: string, payload?: unknown): Promise<T> {
  const result = (await ipcRenderer.invoke(channel, payload)) as Result<T> | undefined
  if (!result) throw new Error('主进程没有返回结果')
  if (!result.ok) throw new Error(result.error ?? '操作失败')
  return result.data as T
}

const bridge: WorldpressBridge = {
  app: {
    info: () => invoke(IPC.appInfo),
    openPath: (path) => invoke(IPC.shellOpenPath, { path })
  },
  settings: {
    get: (key) => invoke(IPC.settingsGet, { key }),
    set: (key, value) => invoke(IPC.settingsSet, { key, value })
  },
  tasks: {
    list: () => invoke(IPC.tasksList),
    create: (input) => invoke(IPC.tasksCreate, input),
    cancel: (id) => invoke(IPC.tasksCancel, { id }),
    logs: (id) => invoke(IPC.tasksLogs, { id }),
    onEvent: (callback) => {
      const listener = (_event: unknown, taskEvent: TaskEvent) => callback(taskEvent)
      ipcRenderer.on(IPC.tasksEvent, listener)
      return () => ipcRenderer.removeListener(IPC.tasksEvent, listener)
    }
  },
  apiConfigs: {
    list: () => invoke(IPC.apiConfigsList),
    save: (input) => invoke(IPC.apiConfigsSave, input),
    toggle: (id, enabled) => invoke(IPC.apiConfigsToggle, { id, enabled }),
    remove: (id) => invoke(IPC.apiConfigsRemove, { id })
  },
  credentials: {
    list: () => invoke(IPC.credentialsList),
    save: (input) => invoke(IPC.credentialsSave, input),
    remove: (id) => invoke(IPC.credentialsRemove, { id })
  },
  sites: {
    list: () => invoke(IPC.sitesList),
    get: (id) => invoke(IPC.sitesGet, { id }),
    create: (input) => invoke(IPC.sitesCreate, input),
    update: (input) => invoke(IPC.sitesUpdate, input),
    remove: (id) => invoke(IPC.sitesRemove, { id }),
    testConnection: (credentialId) => invoke(IPC.sitesTestConnection, { credentialId }),
    createDemo: (name) => invoke(IPC.sitesCreateDemo, { name }),
    setAccess: (payload) => invoke(IPC.sitesSetAccess, payload)
  },
  posts: {
    list: (siteId, type) => invoke(IPC.postsList, { siteId, type }),
    get: (siteId, id, type) => invoke(IPC.postsGet, { siteId, id, type }),
    save: (siteId, input) => invoke(IPC.postsSave, { siteId, input }),
    remove: (siteId, id, type) => invoke(IPC.postsRemove, { siteId, id, type })
  },
  products: {
    list: (siteId) => invoke(IPC.productsList, { siteId }),
    save: (siteId, input) => invoke(IPC.productsSave, { siteId, input }),
    remove: (siteId, id) => invoke(IPC.productsRemove, { siteId, id }),
    importCsv: (siteId, csv) => invoke(IPC.productsImport, { siteId, csv })
  },
  templates: {
    list: () => invoke(IPC.templatesList),
    upload: (input) => invoke(IPC.templatesUpload, input),
    toggle: (id, enabled) => invoke(IPC.templatesToggle, { id, enabled }),
    remove: (id) => invoke(IPC.templatesRemove, { id }),
    apply: (siteId, templateId) => invoke(IPC.templatesApply, { siteId, templateId }),
    preview: (templateId) => invoke(IPC.templatesPreview, { templateId })
  },
  images: {
    presets: () => invoke(IPC.imagePresetsList),
    savePreset: (input) => invoke(IPC.imagePresetsSave, input),
    removePreset: (id) => invoke(IPC.imagePresetsRemove, { id }),
    runWhiteBg: (input) => invoke(IPC.imageRun, input),
    pickFiles: () => invoke(IPC.dialogPickFiles),
    pickDirectory: () => invoke(IPC.dialogPickDirectory),
    inspectPath: (path) => invoke(IPC.dialogInspectPath, { path })
  },
  snapshots: {
    list: (siteId) => invoke(IPC.snapshotsList, { siteId }),
    create: (siteId, label) => invoke(IPC.snapshotsCreate, { siteId, label }),
    restore: (snapshotId) => invoke(IPC.snapshotsRestore, { snapshotId }),
    remove: (snapshotId) => invoke(IPC.snapshotsRemove, { snapshotId })
  },
  ai: {
    status: () => invoke(IPC.aiStatus),
    threads: () => invoke(IPC.aiThreadsList),
    messages: (threadId) => invoke(IPC.aiMessages, { threadId }),
    send: (threadId, text) => invoke(IPC.aiSend, { threadId, text }),
    onEvent: (callback) => {
      const listener = (_event: unknown, aiEvent: import('@shared/types').AiStreamEvent) => callback(aiEvent)
      ipcRenderer.on(IPC.aiEvent, listener)
      return () => ipcRenderer.removeListener(IPC.aiEvent, listener)
    },
    setProvider: (providerId) => invoke(IPC.aiSetProvider, { providerId }),
    deleteThread: (id) => invoke(IPC.aiThreadDelete, { id }),
    setModel: (model) => invoke(IPC.aiSetModel, { model })
  },
  codex: {
    status: () => invoke(IPC.codexStatus),
    install: () => invoke(IPC.codexInstall),
    installFromFile: () => invoke(IPC.codexInstallFromFile),
    loginStart: () => invoke(IPC.codexLoginStart),
    loginCancel: () => invoke(IPC.codexLoginCancel),
    loginApiKey: (apiKey) => invoke(IPC.codexLoginApiKey, { apiKey }),
    logout: () => invoke(IPC.codexLogout),
    setCwd: (cwd) => invoke(IPC.codexSetCwd, { cwd }),
    setBackend: (backend) => invoke(IPC.codexSetBackend, { backend })
  },
  account: {
    overview: () => invoke(IPC.accountOverview),
    setPlan: (planId) => invoke(IPC.accountSetPlan, { planId })
  },
  audit: {
    list: (limit) => invoke(IPC.auditList, { limit })
  },
  system: {
    stats: () => invoke(IPC.systemStats),
    healthCheck: (siteId) => invoke(IPC.systemCheckSite, { siteId }),
    checkSite: (siteId) => invoke(IPC.systemQuickCheck, { siteId })
  }
}

contextBridge.exposeInMainWorld('worldpress', bridge)
