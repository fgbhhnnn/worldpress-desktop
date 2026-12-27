/**
 * tasks / task_logs 表仓库。
 * 任务队列只通过这里读写任务状态，保证状态落库、重启后能恢复列表。
 */
import { getDb } from '../database'
import type { TaskLog, TaskLogLevel, TaskRecord, TaskStatus } from '@shared/types'

interface TaskRow {
  id: string
  kind: string
  title: string
  status: TaskStatus
  progress: number
  message: string | null
  payload_json: string | null
  result_json: string | null
  error: string | null
  created_at: string
  started_at: string | null
  finished_at: string | null
}

/** 数据库行 → TaskRecord（JSON 字段解析失败时退成 null，不让列表崩） */
function mapTask(row: TaskRow): TaskRecord {
  const parse = (text: string | null): Record<string, unknown> | null => {
    if (!text) return null
    try {
      return JSON.parse(text) as Record<string, unknown>
    } catch {
      return null
    }
  }
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    status: row.status,
    progress: row.progress,
    message: row.message,
    error: row.error,
    payload: parse(row.payload_json),
    result: parse(row.result_json),
    createdAt: row.created_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at
  }
}

/** 插入一条排队中的任务 */
export function insertTask(id: string, kind: string, title: string, payload: Record<string, unknown> | null): void {
  getDb()
    .prepare(
      `INSERT INTO tasks (id, kind, title, status, progress, payload_json, created_at)
       VALUES (?, ?, ?, 'queued', 0, ?, ?)`
    )
    .run(id, kind, title, payload ? JSON.stringify(payload) : null, new Date().toISOString())
}

/** 取单条任务 */
export function getTask(id: string): TaskRecord | null {
  const row = getDb().prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined
  return row ? mapTask(row) : null
}

/** 最近的 N 条任务（新的在前） */
export function listTasks(limit = 50): TaskRecord[] {
  const rows = getDb().prepare('SELECT * FROM tasks ORDER BY created_at DESC LIMIT ?').all(limit) as TaskRow[]
  return rows.map(mapTask)
}

/** 按状态取任务（队列调度用） */
export function listTasksByStatus(status: TaskStatus, limit = 20): TaskRecord[] {
  const rows = getDb()
    .prepare('SELECT * FROM tasks WHERE status = ? ORDER BY created_at ASC LIMIT ?')
    .all(status, limit) as TaskRow[]
  return rows.map(mapTask)
}

/** 开始运行：状态 running + 记录开始时间 */
export function markTaskRunning(id: string): void {
  getDb()
    .prepare(`UPDATE tasks SET status = 'running', started_at = ?, message = ? WHERE id = ?`)
    .run(new Date().toISOString(), '已开始', id)
}

/** 更新进度与当前步骤说明 */
export function updateTaskProgress(id: string, progress: number, message?: string): void {
  const bounded = Math.max(0, Math.min(100, Math.round(progress)))
  if (message === undefined) {
    getDb().prepare('UPDATE tasks SET progress = ? WHERE id = ?').run(bounded, id)
  } else {
    getDb().prepare('UPDATE tasks SET progress = ?, message = ? WHERE id = ?').run(bounded, message, id)
  }
}

/** 结束任务：成功 / 失败 / 取消 */
export function finishTask(
  id: string,
  status: Extract<TaskStatus, 'succeeded' | 'failed' | 'canceled'>,
  options: { result?: Record<string, unknown> | null; error?: string | null; message?: string | null } = {}
): void {
  const progress = status === 'succeeded' ? 100 : undefined
  getDb()
    .prepare(
      `UPDATE tasks
          SET status = ?, finished_at = ?, result_json = ?, error = ?, message = COALESCE(?, message),
              progress = COALESCE(?, progress)
        WHERE id = ?`
    )
    .run(
      status,
      new Date().toISOString(),
      options.result ? JSON.stringify(options.result) : null,
      options.error ?? null,
      options.message ?? null,
      progress ?? null,
      id
    )
}

/** 追加一条任务日志，返回落库后的日志对象 */
export function appendTaskLog(taskId: string, level: TaskLogLevel, message: string): TaskLog {
  const ts = new Date().toISOString()
  const info = getDb()
    .prepare('INSERT INTO task_logs (task_id, ts, level, message) VALUES (?, ?, ?, ?)')
    .run(taskId, ts, level, message)
  return { id: Number(info.lastInsertRowid), taskId, ts, level, message }
}

/** 取某个任务的日志（按时间正序，最多 limit 条） */
export function listTaskLogs(taskId: string, limit = 500): TaskLog[] {
  const rows = getDb()
    .prepare('SELECT id, task_id AS taskId, ts, level, message FROM task_logs WHERE task_id = ? ORDER BY id ASC LIMIT ?')
    .all(taskId, limit) as TaskLog[]
  return rows
}

/** 启动时把上次没跑完的 running 任务标成失败（进程被杀留下的孤儿） */
export function failInterruptedTasks(): number {
  const info = getDb()
    .prepare(
      `UPDATE tasks SET status = 'failed', error = '应用上次退出，任务被中断', finished_at = ?
        WHERE status = 'running'`
    )
    .run(new Date().toISOString())
  return info.changes
}
