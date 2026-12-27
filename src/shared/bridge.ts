/**
 * preload 暴露给渲染层的桥接口（window.worldpress）。
 * preload 实现这个接口，渲染层只依赖这个类型，不直接碰 ipcRenderer。
 */
import type {
  AppInfo,
  ApiProviderConfig,
  ApiProviderInput,
  CreateTaskInput,
  CredentialInput,
  CredentialRecord,
  TaskEvent,
  TaskLog,
  TaskRecord
} from './types'

export interface WorldpressBridge {
  app: {
    /** 应用名称、版本、平台 */
    info(): Promise<AppInfo>
  }
  settings: {
    /** 读一个字符串设置，不存在返回 null */
    get(key: string): Promise<string | null>
    /** 写一个字符串设置 */
    set(key: string, value: string): Promise<void>
  }
  tasks: {
    /** 最近 50 条任务 */
    list(): Promise<TaskRecord[]>
    /** 创建并排队一个任务 */
    create(input: CreateTaskInput): Promise<TaskRecord>
    /** 取消排队中或运行中的任务 */
    cancel(id: string): Promise<void>
    /** 某个任务的全部日志（最多 500 条） */
    logs(id: string): Promise<TaskLog[]>
    /** 订阅任务事件，返回取消订阅函数 */
    onEvent(callback: (event: TaskEvent) => void): () => void
  }
  apiConfigs: {
    list(): Promise<ApiProviderConfig[]>
    save(input: ApiProviderInput): Promise<ApiProviderConfig>
    toggle(id: string, enabled: boolean): Promise<void>
    remove(id: string): Promise<void>
  }
  credentials: {
    list(): Promise<CredentialRecord[]>
    save(input: CredentialInput): Promise<CredentialRecord>
    remove(id: string): Promise<void>
  }
}
