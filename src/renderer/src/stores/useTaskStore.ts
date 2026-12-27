/**
 * 任务 store：渲染层里的任务列表 / 日志 / 抽屉开关。
 * - 启动时拉一次列表，并订阅主进程推送的事件（一个全局订阅，不重复订）
 * - 任务状态更新直接 upsert；日志按 taskId 归档
 */
import { create } from 'zustand'
import type { TaskLog, TaskRecord } from '@shared/types'
import { toErrorMessage } from '../lib/format'

interface TaskState {
  tasks: TaskRecord[]
  /** taskId → 该任务的日志（最多 500 条） */
  logs: Record<string, TaskLog[]>
  selectedId: string | null
  drawerOpen: boolean
  loading: boolean
  error: string | null

  /** 首次调用：拉列表 + 订阅事件（重复调用无副作用） */
  bootstrap: () => void
  /** 手动刷新列表 */
  refresh: () => Promise<void>
  /** 创建任务（成功会自动选中并打开抽屉） */
  createTask: (kind: string, title: string, payload?: Record<string, unknown>) => Promise<TaskRecord | null>
  /** 取消任务 */
  cancelTask: (id: string) => Promise<void>
  /** 选中任务并加载它的日志 */
  selectTask: (id: string) => Promise<void>
  /** 打开/关闭任务抽屉 */
  setDrawerOpen: (open: boolean) => void
  /** 清错误 */
  clearError: () => void
}

/** 模块级标记：保证事件只订阅一次 */
let subscribed = false

/** 把一条任务合并进列表（存在则替换，否则插到最前面），按创建时间倒序 */
function upsertTask(tasks: TaskRecord[], task: TaskRecord): TaskRecord[] {
  const exists = tasks.some((item) => item.id === task.id)
  const next = exists ? tasks.map((item) => (item.id === task.id ? task : item)) : [task, ...tasks]
  return next.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
}

/** 追加日志（按 id 去重，防止和首次拉取的结果重复） */
function appendLog(logs: TaskLog[], log: TaskLog): TaskLog[] {
  if (logs.some((item) => item.id === log.id)) return logs
  return [...logs, log].slice(-500)
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: [],
  logs: {},
  selectedId: null,
  drawerOpen: false,
  loading: false,
  error: null,

  bootstrap: () => {
    if (subscribed) return
    subscribed = true

    // 订阅主进程推送的任务事件
    window.worldpress.tasks.onEvent((event) => {
      if (event.type === 'task') {
        set((state) => ({ tasks: upsertTask(state.tasks, event.task) }))
      } else if (event.type === 'log') {
        set((state) => ({
          logs: { ...state.logs, [event.taskId]: appendLog(state.logs[event.taskId] ?? [], event.log) }
        }))
      }
    })

    void get().refresh()
  },

  refresh: async () => {
    set({ loading: true, error: null })
    try {
      const tasks = await window.worldpress.tasks.list()
      set({ tasks, loading: false })
      // 默认选中第一个还在跑的任务，没有就选第一条
      const current = get().selectedId
      if (!current && tasks.length > 0) {
        const active = tasks.find((task) => task.status === 'running' || task.status === 'queued') ?? tasks[0]
        void get().selectTask(active.id)
      }
    } catch (error) {
      set({ loading: false, error: toErrorMessage(error) })
    }
  },

  createTask: async (kind, title, payload) => {
    set({ error: null })
    try {
      const task = await window.worldpress.tasks.create({ kind, title, payload })
      set((state) => ({ tasks: upsertTask(state.tasks, task), selectedId: task.id, drawerOpen: true }))
      void get().selectTask(task.id)
      return task
    } catch (error) {
      set({ error: toErrorMessage(error) })
      return null
    }
  },

  cancelTask: async (id) => {
    try {
      await window.worldpress.tasks.cancel(id)
    } catch (error) {
      set({ error: toErrorMessage(error) })
    }
  },

  selectTask: async (id) => {
    set({ selectedId: id })
    if (get().logs[id]) return
    try {
      const logs = await window.worldpress.tasks.logs(id)
      set((state) => ({ logs: { ...state.logs, [id]: logs } }))
    } catch (error) {
      set({ error: toErrorMessage(error) })
    }
  },

  setDrawerOpen: (open) => set({ drawerOpen: open }),

  clearError: () => set({ error: null })
}))
