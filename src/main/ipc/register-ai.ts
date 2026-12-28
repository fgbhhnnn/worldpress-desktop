/**
 * AI 助手 / 账号 / 审计 相关 IPC。
 */
import { BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import { IPC } from '@shared/ipc'
import { handle } from './helpers'
import { getAiStatus, sendAiMessage, setAiModel, setAiProvider } from '../services/ai/agent'
import { dialog } from 'electron'
import {
  cancelCodexLogin,
  getCodexStatus,
  installCodexFromLocalFile,
  loginCodexWithApiKey,
  logoutCodex,
  setCodexBackend,
  setCodexCwd,
  startCodexLogin
} from '../services/ai/codex.service'
import { taskQueue } from '../services/tasks/task-queue'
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
  handle(IPC.aiSend, (payload: { threadId: string | null; text: string }, event: IpcMainInvokeEvent) => {
    // 流式事件只回给发起这次对话的窗口
    const sender = BrowserWindow.fromWebContents(event.sender)
    const push = (kind: string, data: unknown): void => {
      if (sender && !sender.isDestroyed()) sender.webContents.send(IPC.aiEvent, { kind, data })
    }
    return sendAiMessage(payload.threadId ?? null, payload.text, {
      onDelta: (text) => push('delta', { text }),
      onToolStart: (name) => push('tool-start', { name }),
      onToolDone: (info) => push('tool-done', info),
      onDone: (result) => push('done', result)
    })
  })
  handle(IPC.aiSetProvider, (payload: { providerId: string }) => setAiProvider(payload.providerId))
  handle(IPC.aiSetModel, (payload: { model: string }) => setAiModel(payload.model))

  // Codex CLI（本机）
  handle(IPC.codexStatus, () => getCodexStatus())
  handle(IPC.codexInstall, () => taskQueue.create({ kind: 'codex.install', title: '下载安装 Codex CLI' }))
  handle(IPC.codexInstallFromFile, async () => {
    const picked = await dialog.showOpenDialog({
      title: '选择 Codex CLI 安装包（codex-…-windows-msvc.exe.zip / .exe 或 codex-…-musl.tar.gz）',
      properties: ['openFile'],
      filters: [{ name: 'Codex CLI 安装包', extensions: ['zip', 'gz', 'tgz', 'exe'] }]
    })
    if (picked.canceled || picked.filePaths.length === 0) return null
    return installCodexFromLocalFile(picked.filePaths[0])
  })
  handle(IPC.codexLoginStart, () => startCodexLogin())
  handle(IPC.codexLoginCancel, () => cancelCodexLogin())
  handle(IPC.codexLoginApiKey, (payload: { apiKey: string }) => loginCodexWithApiKey(payload.apiKey))
  handle(IPC.codexLogout, () => logoutCodex())
  handle(IPC.codexSetCwd, (payload: { cwd: string }) => setCodexCwd(payload.cwd))
  handle(IPC.codexSetBackend, (payload: { backend: 'openai' | 'app-ai' }) => setCodexBackend(payload.backend))

  handle(IPC.accountOverview, () => getAccountOverview())
  handle(IPC.accountSetPlan, (payload: { planId: string }) => setAccountPlan(payload.planId))

  handle(IPC.auditList, (payload: { limit?: number }) => listAudit(payload.limit ?? 100))
}
