/**
 * usage_ledger 表仓库：AI 用量账本（按自然月统计 tokens）。
 * 说明：这是本地账本；正式版由云端计量下发，结构保持一致。
 */
import { randomUUID } from 'node:crypto'
import { getDb } from '../database'

/** 把时间戳转成「年-月」周期字符串 */
export function periodOf(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

/** 记一笔用量 */
export function addUsage(input: {
  kind?: string
  model?: string
  tokensIn: number
  tokensOut: number
  at?: Date
}): void {
  const at = input.at ?? new Date()
  getDb()
    .prepare(
      `INSERT INTO usage_ledger (id, at, period, kind, model, tokens_in, tokens_out) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      `use_${randomUUID().slice(0, 8)}`,
      at.toISOString(),
      periodOf(at),
      input.kind ?? 'chat',
      input.model ?? '',
      Math.max(0, Math.round(input.tokensIn)),
      Math.max(0, Math.round(input.tokensOut))
    )
}

/** 某周期已用 tokens（输入 + 输出） */
export function sumTokens(period: string): number {
  const row = getDb()
    .prepare('SELECT COALESCE(SUM(tokens_in + tokens_out), 0) AS total FROM usage_ledger WHERE period = ?')
    .get(period) as { total: number }
  return row.total
}

/** 最近的用量明细（账号页用） */
export function listUsage(limit = 20): Array<Record<string, unknown>> {
  return getDb()
    .prepare('SELECT id, at, period, kind, model, tokens_in AS tokensIn, tokens_out AS tokensOut FROM usage_ledger ORDER BY at DESC LIMIT ?')
    .all(limit) as Array<Record<string, unknown>>
}
