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
    info: () => invoke(IPC.appInfo)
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
  }
}

contextBridge.exposeInMainWorld('worldpress', bridge)
