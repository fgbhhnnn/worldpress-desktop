/**
 * IPC 注册：只做参数搬运和 Result 包装，不写业务逻辑。
 * 业务都在 services 里；handler 出错统一转成 { ok: false, error }。
 */
import { app, ipcMain } from 'electron'
import { IPC } from '@shared/ipc'
import type {
  ApiProviderInput,
  AppInfo,
  CreateTaskInput,
  CredentialInput,
  Result
} from '@shared/types'
import { getSetting, setSetting } from '../services/db/repositories/settings.repo'
import { listTasks, listTaskLogs } from '../services/db/repositories/tasks.repo'
import { taskQueue } from '../services/tasks/task-queue'
import {
  listApiProviders,
  removeApiProvider,
  saveApiProvider,
  setApiProviderEnabled
} from '../services/db/repositories/api-providers.repo'
import {
  listCredentials,
  removeCredential,
  saveCredential
} from '../services/db/repositories/credentials.repo'

/** 成功返回 */
function ok<T>(data: T): Result<T> {
  return { ok: true, data }
}

/** 失败返回：Error.message 直接给用户看，必须是中文可读文案 */
function fail(error: unknown): Result<never> {
  return { ok: false, error: error instanceof Error ? error.message : String(error) }
}

/** 统一注册一个 handle：自动 try/catch + 包装 Result */
function handle<T>(channel: string, fn: (payload: any) => T | Promise<T>): void {
  ipcMain.handle(channel, async (_event, payload) => {
    try {
      return ok(await fn(payload ?? {}))
    } catch (error) {
      return fail(error)
    }
  })
}

/** 注册全部 IPC（主进程启动时调一次） */
export function registerIpcHandlers(): void {
  // ---- 应用信息 ----
  handle<AppInfo>(IPC.appInfo, () => ({
    name: 'WorldPress',
    version: app.getVersion(),
    platform: process.platform,
    isPackaged: app.isPackaged
  }))

  // ---- 设置 ----
  handle<string | null>(IPC.settingsGet, (payload: { key: string }) => {
    if (!payload?.key) throw new Error('缺少设置项名称')
    return getSetting(payload.key)
  })
  handle<null>(IPC.settingsSet, (payload: { key: string; value: string }) => {
    if (!payload?.key) throw new Error('缺少设置项名称')
    setSetting(payload.key, String(payload.value ?? ''))
    return null
  })

  // ---- 任务中心 ----
  handle(IPC.tasksList, () => listTasks(50))
  handle(IPC.tasksCreate, (input: CreateTaskInput) => {
    if (!input?.kind) throw new Error('缺少任务类型')
    return taskQueue.create({
      kind: input.kind,
      title: input.title || input.kind,
      payload: input.payload
    })
  })
  handle<null>(IPC.tasksCancel, (payload: { id: string }) => {
    if (!payload?.id) throw new Error('缺少任务 ID')
    taskQueue.cancel(payload.id)
    return null
  })
  handle(IPC.tasksLogs, (payload: { id: string }) => {
    if (!payload?.id) throw new Error('缺少任务 ID')
    return listTaskLogs(payload.id, 500)
  })

  // ---- 第三方 API 配置中心 ----
  handle(IPC.apiConfigsList, () => listApiProviders())
  handle(IPC.apiConfigsSave, (input: ApiProviderInput) => {
    if (!/^[a-zA-Z0-9._-]+$/.test(input?.id ?? '')) {
      throw new Error('配置 ID 只能用字母、数字、点、横线、下划线')
    }
    return saveApiProvider(input)
  })
  handle<null>(IPC.apiConfigsToggle, (payload: { id: string; enabled: boolean }) => {
    setApiProviderEnabled(payload.id, Boolean(payload.enabled))
    return null
  })
  handle<null>(IPC.apiConfigsRemove, (payload: { id: string }) => {
    removeApiProvider(payload.id)
    return null
  })

  // ---- 服务器凭据 ----
  handle(IPC.credentialsList, () => listCredentials())
  handle(IPC.credentialsSave, (input: CredentialInput) => saveCredential(input))
  handle<null>(IPC.credentialsRemove, (payload: { id: string }) => {
    removeCredential(payload.id)
    return null
  })
}
