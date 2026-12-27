/**
 * 内存任务队列 + 落库的持久化。
 * - 任务状态全写进 tasks / task_logs，重启不丢历史
 * - 最多同时跑 MAX_CONCURRENT 个；超出的留在 queued
 * - handler 通过 ctx 上报进度、写日志、检查是否被取消
 * - 事件通过 subscribe 出去，主进程负责转发给渲染层
 */
import { randomUUID } from 'node:crypto'
import * as repo from '../db/repositories/tasks.repo'
import type { TaskEvent, TaskLogLevel, TaskRecord } from '@shared/types'

/** handler 拿到的上下文 */
export interface TaskContext {
  taskId: string
  /** 写一条日志（同时推给界面） */
  log(level: TaskLogLevel, message: string): void
  /** 上报进度 0-100，可带一句当前步骤 */
  progress(value: number, message?: string): void
  /** 用户是否点了取消（长步骤要自己找时机检查） */
  isCanceled(): boolean
}

/** 任务处理器：成功返回 result 对象，失败 throw Error */
export type TaskHandler = (
  ctx: TaskContext,
  payload: Record<string, unknown>
) => Promise<Record<string, unknown> | void>

const MAX_CONCURRENT = 2

type Listener = (event: TaskEvent) => void

class TaskQueue {
  private readonly handlers = new Map<string, TaskHandler>()
  private readonly active = new Set<string>()
  private readonly cancelRequested = new Set<string>()
  private listeners: Listener[] = []

  /** 注册一种任务类型（同 kind 覆盖） */
  register(kind: string, handler: TaskHandler): void {
    this.handlers.set(kind, handler)
  }

  /** 已注册的任务类型列表（调试用） */
  registeredKinds(): string[] {
    return Array.from(this.handlers.keys())
  }

  /** 订阅任务事件，返回取消订阅函数 */
  subscribe(listener: Listener): () => void {
    this.listeners.push(listener)
    return () => {
      this.listeners = this.listeners.filter((item) => item !== listener)
    }
  }

  /** 创建任务并入队，立即返回一条 queued 记录 */
  create(input: { kind: string; title: string; payload?: Record<string, unknown> }): TaskRecord {
    if (!this.handlers.has(input.kind)) throw new Error(`未注册的任务类型：${input.kind}`)
    const id = `task_${randomUUID().slice(0, 10)}`
    repo.insertTask(id, input.kind, input.title, input.payload ?? null)
    const task = repo.getTask(id)
    if (!task) throw new Error('创建任务失败')
    this.emit({ type: 'task', task })
    this.pump()
    return task
  }

  /** 取消任务：排队中直接取消，运行中打标记让 handler 自己退出 */
  cancel(id: string): void {
    const task = repo.getTask(id)
    if (!task) throw new Error('任务不存在')
    if (task.status === 'queued') {
      repo.finishTask(id, 'canceled', { message: '已取消' })
      this.publish(id)
    } else if (task.status === 'running') {
      this.cancelRequested.add(id)
      this.appendLog(id, 'warn', '已请求取消，等待当前步骤结束')
    }
  }

  /** 启动时调用：把上次残留的 running 任务标失败，然后把排队的拉起来 */
  resume(): void {
    repo.failInterruptedTasks()
    this.pump()
  }

  /** 手动踢一下队列（恢复排队任务时用） */
  kick(): void {
    this.pump()
  }

  // ---------- 内部实现 ----------

  private emit(event: TaskEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event)
      } catch {
        // 监听器异常不能影响队列
      }
    }
  }

  private publish(taskId: string): void {
    const task = repo.getTask(taskId)
    if (task) this.emit({ type: 'task', task })
  }

  private appendLog(taskId: string, level: TaskLogLevel, message: string): void {
    const log = repo.appendTaskLog(taskId, level, message)
    this.emit({ type: 'log', taskId, log })
  }

  private pump(): void {
    if (this.active.size >= MAX_CONCURRENT) return
    const queued = repo.listTasksByStatus('queued', MAX_CONCURRENT * 2)
    for (const task of queued) {
      if (this.active.size >= MAX_CONCURRENT) break
      if (this.active.has(task.id)) continue
      void this.run(task)
    }
  }

  private async run(task: TaskRecord): Promise<void> {
    const handler = this.handlers.get(task.kind)
    if (!handler) {
      repo.finishTask(task.id, 'failed', { error: `未注册的任务类型：${task.kind}` })
      this.publish(task.id)
      return
    }

    this.active.add(task.id)
    repo.markTaskRunning(task.id)
    this.publish(task.id)

    const ctx: TaskContext = {
      taskId: task.id,
      log: (level, message) => this.appendLog(task.id, level, message),
      progress: (value, message) => {
        repo.updateTaskProgress(task.id, value, message)
        this.publish(task.id)
      },
      isCanceled: () => this.cancelRequested.has(task.id)
    }

    try {
      const result = await handler(ctx, task.payload ?? {})
      if (this.cancelRequested.has(task.id)) {
        repo.finishTask(task.id, 'canceled', { message: '已取消' })
      } else {
        repo.finishTask(task.id, 'succeeded', { result: result ?? null, message: '已完成' })
        this.appendLog(task.id, 'info', '任务完成')
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (this.cancelRequested.has(task.id)) {
        repo.finishTask(task.id, 'canceled', { message: '已取消' })
      } else {
        repo.finishTask(task.id, 'failed', { error: message })
        this.appendLog(task.id, 'error', `失败：${message}`)
      }
    } finally {
      this.cancelRequested.delete(task.id)
      this.active.delete(task.id)
      this.publish(task.id)
      this.pump()
    }
  }
}

/** 全局单例：主进程里只用一个队列 */
export const taskQueue = new TaskQueue()
