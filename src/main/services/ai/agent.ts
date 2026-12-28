/**
 * AI 助手：会话、工具循环、用量记账。
 * 流程：用户消息 → 调网关（带工具）→ 有 tool_calls 就执行 → 把结果喂回 → 直到给出正文。
 */
import * as repo from '../db/repositories/ai.repo'
import { addUsage } from '../db/repositories/usage.repo'
import { getSetting, setSetting } from '../db/repositories/settings.repo'
import { getQuotaStatus } from '../account/quota.service'
import { callGateway, resolveGateway, type GatewayMessage } from './gateway'
import { localToolsEnabled } from './local-tools'
import { codexBackend, codexSelected, getCodexCwd, runCodexTurn } from './codex.service'
import { codexInstalled } from './codex-runtime'
import { runAiTool, toOpenAiTools } from './tools'
import type { AiMessage, AiStatus, AiThread, AiToolCallInfo } from '@shared/types'

/** 系统提示词：告诉模型它是谁、能做什么、怎么说话 */
const SYSTEM_PROMPT_BASE = [
  '你是 WorldPress 桌面端里的 AI 助手，帮用户管理 WordPress 站点。',
  '你可以调用工具：查站点、查内容、建草稿、查商品、改价格、看模板、建快照、跑自检。',
  '规则：',
  '1. 需要站点数据时先调用工具，不要编造 id 或数据。',
  '2. 删除、发布这类不可逆操作不要直接做，先告诉用户去哪里点。',
  '3. 回答用中文，简短直白；用户是小白时少说术语。',
  '4. 如果还没配置 AI 或没有额度，直接说明。'
].join('\n')

/** 本地工具开启时追加的说明 */
const SYSTEM_PROMPT_LOCAL = [
  '另外你还能操作用户自己的电脑：列目录、读文件、写文件、执行命令，但只能碰用户主目录里的东西。',
  '写文件和执行命令会弹窗让用户确认，被拒绝就如实告诉用户，不要反复重试同一条命令。',
  '执行命令按系统选写法：Windows 是 cmd.exe，macOS/Linux 是 bash。命令失败先看 stderr 再决定要不要换写法，同一写法别反复试。',
  '要确认本地预览站点能不能打开，用 list_local_previews 工具，不要用命令去 curl 127.0.0.1。'
].join('\n')

/** 按当前开关拼系统提示词 */
function systemPrompt(): string {
  return localToolsEnabled() ? `${SYSTEM_PROMPT_BASE}\n${SYSTEM_PROMPT_LOCAL}` : SYSTEM_PROMPT_BASE
}

/** 最多调用几轮工具 */
const MAX_TOOL_ROUNDS = 6

/** AI 当前状态（是否已配置、用的哪个提供方和模型、额度） */
export function getAiStatus(): AiStatus {
  const quota = getQuotaStatus()
  // Codex CLI 当提供方时：不走向量网关，状态看装没装 + 模型来源
  if (codexSelected()) {
    const backend = codexBackend()
    const ai = resolveGateway()
    const installed = codexInstalled()
    const usable = installed && (backend === 'app-ai' ? Boolean(ai) : true)
    return {
      configured: usable,
      providerId: 'codex-cli',
      model: backend === 'app-ai' ? (ai?.model ?? '') : 'codex-cli',
      baseUrl: '',
      quota,
      hint: !installed
        ? 'Codex CLI 还没安装：到「设置 → Codex CLI」下载安装'
        : backend === 'app-ai'
          ? ai
            ? `当前使用：Codex CLI（本机）· 模型来源：应用里的 AI（${ai.name} · ${ai.model}）`
            : 'Codex CLI 用应用里的 AI，但还没配置 AI 提供方：到「设置 → 第三方 API 配置」加一个'
          : '当前使用：Codex CLI（本机）· 用 ChatGPT 账号 / OpenAI Key（没登录就到「设置 → Codex CLI」登录）'
    }
  }
  const cfg = resolveGateway()
  const savedModel = getSetting('ai.model') ?? ''
  return {
    configured: Boolean(cfg),
    providerId: cfg?.providerId ?? (getSetting('ai.provider') ?? ''),
    model: cfg?.model ?? savedModel,
    baseUrl: cfg?.baseUrl ?? '',
    quota,
    hint: cfg
      ? `当前使用：${cfg.name} · 模型 ${cfg.model || '平台默认'}`
      : '还没有配置 AI：到「设置 → 第三方 API 配置」把「平台 AI 网关」或 OpenAI / DeepSeek 预设填上接口地址和密钥'
  }
}

/** 切换当前使用的提供方（存 settings，下次对话生效） */
export function setAiProvider(providerId: string): AiStatus {
  setSetting('ai.provider', providerId.trim())
  return getAiStatus()
}

/** 切换模型（存 settings，下次对话生效；模型优先看提供方自己的配置） */
export function setAiModel(model: string): AiStatus {
  setSetting('ai.model', model.trim())
  return getAiStatus()
}

/** 估算 tokens（网关没返回 usage 时兜底） */
function estimateTokens(messages: GatewayMessage[], answer: string): number {
  const text = JSON.stringify(messages) + answer
  return Math.max(1, Math.ceil(text.length / 4))
}

/** 流式回调：正文片段、工具开始/结束、整轮完成 */
export interface StreamHandlers {
  /** 收到一段正文 */
  onDelta(text: string): void
  /** 开始执行一个工具 */
  onToolStart(name: string): void
  /** 一个工具执行完 */
  onToolDone(info: AiToolCallInfo): void
  /** 整轮结束，落库后的完整会话 */
  onDone(result: { thread: AiThread; messages: AiMessage[] }): void
}

/** 发一条消息：没有 threadId 就新建会话；边生成边回调，最后返回整段会话消息 */
/**
 * 用本机 Codex CLI 跑一轮：续聊靠 thread.codexSession（codex exec resume）。
 * 工具明细（命令、改文件）边跑边推，整轮结束落库。
 */
async function sendViaCodex(
  thread: AiThread,
  text: string,
  handlers?: StreamHandlers
): Promise<{ thread: AiThread; messages: AiMessage[] }> {
  repo.appendMessage({ threadId: thread.id, role: 'user', content: text })
  const model = getSetting('ai.codex.model') ?? ''
  try {
    const result = await runCodexTurn(
      { prompt: text, sessionId: thread.codexSession || undefined, cwd: getCodexCwd(), model: model || undefined },
      {
        onDelta: (delta) => handlers?.onDelta(delta),
        onToolStart: (name) => handlers?.onToolStart(name),
        onToolDone: (info) => handlers?.onToolDone(info)
      }
    )
    if (result.threadId && result.threadId !== thread.codexSession) {
      repo.setCodexSession(thread.id, result.threadId)
    }
    repo.appendMessage({
      threadId: thread.id,
      role: 'assistant',
      content: result.text || '（Codex 没有返回文字）',
      tools: result.tools.length > 0 ? result.tools : undefined
    })
    addUsage({ model: model || 'codex-cli', tokensIn: result.usage.input, tokensOut: result.usage.output })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    repo.appendMessage({ threadId: thread.id, role: 'assistant', content: `Codex 出错了：${message}` })
  }
  repo.touchThread(thread.id)
  const finalThread = repo.getThread(thread.id) ?? thread
  const done = { thread: finalThread, messages: repo.listMessages(thread.id) }
  handlers?.onDone(done)
  return done
}

export async function sendAiMessage(
  threadId: string | null,
  text: string,
  handlers?: StreamHandlers
): Promise<{ thread: AiThread; messages: AiMessage[] }> {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('消息不能为空')

  const cfg = resolveGateway()
  if (!cfg) throw new Error(getAiStatus().hint)

  const quota = getQuotaStatus()
  if (quota.remainingTokens <= 0) {
    throw new Error(`本月 AI 额度（${quota.monthlyTokens.toLocaleString()} tokens）已用完，请到「账号」升级套餐`)
  }

  let thread = threadId ? repo.getThread(threadId) : null
  if (!thread) thread = repo.createThread(trimmed.slice(0, 24))

  // 选了 Codex CLI 就整轮交给本机 codex exec，不走网关
  if (codexSelected()) return sendViaCodex(thread, trimmed, handlers)

  repo.appendMessage({ threadId: thread.id, role: 'user', content: trimmed })

  const history = repo.listMessages(thread.id).slice(-20)
  const messages: GatewayMessage[] = [
    { role: 'system', content: systemPrompt() },
    ...history.map((item) => ({ role: item.role, content: item.content }) as GatewayMessage)
  ]

  const tools = toOpenAiTools()
  const toolInfos: AiToolCallInfo[] = []
  let answer = ''

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const result = await callGateway(cfg, messages, tools, (delta) => handlers?.onDelta(delta))

    // 记账：优先用网关返回的 usage，没有就估算
    const tokensIn = result.tokensIn || 0
    const tokensOut = result.tokensOut || 0
    if (tokensIn || tokensOut) addUsage({ model: result.model, tokensIn, tokensOut })
    else {
      const estimate = estimateTokens(messages, result.content)
      addUsage({ model: result.model, tokensIn: estimate, tokensOut: 0 })
    }

    if (result.toolCalls.length === 0) {
      answer = result.content.trim()
      break
    }

    // 把助手这轮的 tool_calls 按 OpenAI 格式放回上下文
    messages.push({
      role: 'assistant',
      content: result.content || '',
      tool_calls: result.toolCalls.map((call) => ({
        id: call.id,
        type: 'function',
        function: { name: call.name, arguments: call.arguments }
      }))
    })

    for (const call of result.toolCalls) {
      handlers?.onToolStart(call.name)
      const outcome = await runAiTool(call.name, call.arguments)
      const info: AiToolCallInfo = { name: call.name, ok: outcome.ok, summary: outcome.summary }
      toolInfos.push(info)
      handlers?.onToolDone(info)
      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(outcome.result).slice(0, 4000)
      })
      if (!outcome.ok) {
        // 工具失败也继续，让模型自己决定怎么回复
      }
    }
    answer = result.content.trim()
  }

  if (!answer) answer = '（这轮没有拿到回复，可以换个说法再试一次）'

  repo.appendMessage({
    threadId: thread.id,
    role: 'assistant',
    content: answer,
    tools: toolInfos.length > 0 ? toolInfos : undefined
  })
  repo.touchThread(thread.id)

  const finalThread = repo.getThread(thread.id) ?? thread
  const result = { thread: finalThread, messages: repo.listMessages(thread.id) }
  handlers?.onDone(result)
  return result
}
