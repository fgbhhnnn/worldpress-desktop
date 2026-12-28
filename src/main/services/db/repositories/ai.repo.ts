/**
 * AI 会话与消息仓库：ai_threads / ai_messages。
 */
import { randomUUID } from 'node:crypto'
import { getDb } from '../database'
import type { AiMessage, AiThread } from '@shared/types'

interface ThreadRow {
  id: string
  title: string
  created_at: string
  updated_at: string
  codex_session: string
}

interface MessageRow {
  id: string
  thread_id: string
  role: 'user' | 'assistant'
  content: string
  tools_json: string | null
  created_at: string
}

/** 行 → 会话 */
function mapThread(row: ThreadRow): AiThread {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    codexSession: row.codex_session ?? ''
  }
}

/** 行 → 消息（工具信息解析失败就忽略） */
function mapMessage(row: MessageRow): AiMessage {
  let tools: AiMessage['tools'] = null
  if (row.tools_json) {
    try {
      tools = JSON.parse(row.tools_json) as AiMessage['tools']
    } catch {
      tools = null
    }
  }
  return {
    id: row.id,
    threadId: row.thread_id,
    role: row.role,
    content: row.content,
    tools,
    createdAt: row.created_at
  }
}

/** 会话列表（最近更新在前） */
export function listThreads(): AiThread[] {
  const rows = getDb().prepare('SELECT * FROM ai_threads ORDER BY updated_at DESC').all() as ThreadRow[]
  return rows.map(mapThread)
}

/** 单个会话 */
export function getThread(id: string): AiThread | null {
  const row = getDb().prepare('SELECT * FROM ai_threads WHERE id = ?').get(id) as ThreadRow | undefined
  return row ? mapThread(row) : null
}

/** 新建会话 */
export function createThread(title: string): AiThread {
  const id = `thread_${randomUUID().slice(0, 8)}`
  const now = new Date().toISOString()
  getDb()
    .prepare('INSERT INTO ai_threads (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)')
    .run(id, title.slice(0, 60) || '新对话', now, now)
  return getThread(id) as AiThread
}

/** 改会话标题 / 更新时间 */
export function touchThread(id: string, title?: string): void {
  const now = new Date().toISOString()
  if (title) {
    getDb().prepare('UPDATE ai_threads SET title = ?, updated_at = ? WHERE id = ?').run(title.slice(0, 60), now, id)
  } else {
    getDb().prepare('UPDATE ai_threads SET updated_at = ? WHERE id = ?').run(now, id)
  }
}

/** 记下 Codex CLI 的 session id（续聊用，空字符串表示清空） */
export function setCodexSession(id: string, sessionId: string): void {
  getDb().prepare('UPDATE ai_threads SET codex_session = ? WHERE id = ?').run(sessionId, id)
}

/** 删除会话（消息一起删） */
export function deleteThread(id: string): void {
  getDb().prepare('DELETE FROM ai_messages WHERE thread_id = ?').run(id)
  getDb().prepare('DELETE FROM ai_threads WHERE id = ?').run(id)
}

/** 某个会话的全部消息（按时间正序） */
export function listMessages(threadId: string): AiMessage[] {
  const rows = getDb()
    .prepare('SELECT * FROM ai_messages WHERE thread_id = ? ORDER BY created_at ASC, rowid ASC')
    .all(threadId) as MessageRow[]
  return rows.map(mapMessage)
}

/** 追加一条消息 */
export function appendMessage(input: {
  threadId: string
  role: 'user' | 'assistant'
  content: string
  tools?: AiMessage['tools']
}): AiMessage {
  const id = `msg_${randomUUID().slice(0, 8)}`
  const now = new Date().toISOString()
  getDb()
    .prepare('INSERT INTO ai_messages (id, thread_id, role, content, tools_json, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, input.threadId, input.role, input.content, input.tools ? JSON.stringify(input.tools) : null, now)
  return {
    id,
    threadId: input.threadId,
    role: input.role,
    content: input.content,
    tools: input.tools ?? null,
    createdAt: now
  }
}
