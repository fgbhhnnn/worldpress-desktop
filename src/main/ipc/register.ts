/**
 * IPC 注册（核心）：应用信息、设置、任务、第三方 API 配置、服务器凭据。
 * 业务都在 services 里；这里只做参数搬运。领域（站点/内容/商品/模板/模式/AI）在 register-domain.ts。
 */
import { app } from 'electron'
import { IPC } from '@shared/ipc'
import type { ApiProviderInput, AppInfo, CreateTaskInput, CredentialInput } from '@shared/types'
import { handle } from './helpers'
import { getSetting, setSetting } from '../services/db/repositories/settings.repo'
import { getTask, listTasks, listTaskLogs } from '../services/db/repositories/tasks.repo'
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
import { registerDomainIpc } from './register-domain'
import { registerAiIpc } from './register-ai'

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
  handle(IPC.tasksGet, (payload: { id: string }) => getTask(payload.id))
  handle(IPC.tasksList, () => listTasks(100))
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

  // ---- 领域（站点、内容、商品、模板、模式、快照）与 AI / 账号 ----
  registerDomainIpc()
  registerAiIpc()
}
