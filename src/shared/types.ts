/**
 * 跨进程共享类型。
 * 约定：所有 IPC 的返回值都包一层 Result<T>，由 preload 统一解包。
 */

/** IPC 统一返回结构：ok=false 时 error 是中文可读文案 */
export interface Result<T> {
  ok: boolean
  data?: T
  error?: string
}

/** 应用基础信息（设置页「关于」展示） */
export interface AppInfo {
  name: string
  version: string
  platform: string
  isPackaged: boolean
}

/** 任务状态机：排队 → 运行 → 成功 / 失败 / 取消 */
export type TaskStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled'

export type TaskLogLevel = 'info' | 'warn' | 'error'

/** 一条任务记录（tasks 表的对外形态） */
export interface TaskRecord {
  id: string
  /** 任务类型，对应 task-queue 注册的 handler 名 */
  kind: string
  title: string
  status: TaskStatus
  /** 0-100 */
  progress: number
  /** 当前步骤的一句话说明 */
  message: string | null
  error: string | null
  payload: Record<string, unknown> | null
  result: Record<string, unknown> | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
}

/** 任务日志（一个任务多条，渲染层按时间顺序画出来） */
export interface TaskLog {
  id: number
  taskId: string
  ts: string
  level: TaskLogLevel
  message: string
}

/** 主进程推给渲染层的事件：任务状态更新 / 新日志 */
export type TaskEvent =
  | { type: 'task'; task: TaskRecord }
  | { type: 'log'; taskId: string; log: TaskLog }

/** 第三方 API 配置（列表/回显用，不含明文密钥） */
export interface ApiProviderConfig {
  id: string
  name: string
  category: string
  baseUrl: string
  enabled: boolean
  /** 非敏感的配置项（JSON） */
  config: Record<string, unknown>
  /** 是否已保存过密钥 */
  hasSecret: boolean
  createdAt: string
  updatedAt: string
}

/** 保存第三方 API 配置的入参；secret 为 undefined/null 表示不改密钥 */
export interface ApiProviderInput {
  id: string
  name: string
  category: string
  baseUrl: string
  config: Record<string, unknown>
  secret?: string | null
  enabled: boolean
}

/** 服务器凭据（列表/回显用，不含明文密码） */
export interface CredentialRecord {
  id: string
  label: string
  host: string
  port: number
  username: string
  authType: 'password' | 'key'
  hasSecret: boolean
  createdAt: string
  updatedAt: string
}

/** 保存服务器凭据的入参；secret 为空表示不改密码/私钥 */
export interface CredentialInput {
  id?: string
  label: string
  host: string
  port: number
  username: string
  authType: 'password' | 'key'
  secret?: string | null
}

/** 创建任务入参 */
export interface CreateTaskInput {
  kind: string
  title: string
  payload?: Record<string, unknown>
}

// 业务领域类型（站点 / 内容 / 商品 / 模板 / 模式 / AI / 额度 / 审计 / 快照）统一从这里取
export * from './domain'
