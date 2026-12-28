/**
 * AI 助手 / 账号 / 审计 相关 IPC。
 */
import { IPC } from '@shared/ipc'
import { handle } from './helpers'
import { getAiStatus, sendAiMessage, setAiModel, setAiProvider } from '../services/ai/agent'
import * as aiRepo from '../services/db/repositories/ai.repo'
import { getAccountOverview, setAccountPlan } from '../services/account/quota.service'
import { listAudit } from '../services/db/repositories/audit.repo'

/** 注册 AI / 账号 / 审计 IPC */
export function registerAiIpc(): void {
  handle(IPC.aiStatus, () => getAiStatus())
  handle(IPC.aiThreadsList, () => aiRepo.listThreads())
  handle<null>(IPC.aiThreadDelete, (payload: { id: string }) => {
    aiRepo.deleteThread(payload.id)
    return null
  })
  handle(IPC.aiMessages, (payload: { threadId: string }) => aiRepo.listMessages(payload.threadId))
  handle(IPC.aiSend, (payload: { threadId: string | null; text: string }) =>
    sendAiMessage(payload.threadId ?? null, payload.text)
  )
  handle(IPC.aiSetProvider, (payload: { providerId: string }) => setAiProvider(payload.providerId))
  handle(IPC.aiSetModel, (payload: { model: string }) => setAiModel(payload.model))

  handle(IPC.accountOverview, () => getAccountOverview())
  handle(IPC.accountSetPlan, (payload: { planId: string }) => setAccountPlan(payload.planId))

  handle(IPC.auditList, (payload: { limit?: number }) => listAudit(payload.limit ?? 100))
}
