/**
 * AI 网关：从「第三方 API 配置中心」里找可用的 AI 提供方（OpenAI 兼容接口）。
 * 约定：category = 'AI 模型'、enabled、baseUrl 填好、密钥已存 → 可用。
 * 优先级：平台 AI 网关（ai-platform）> OpenAI > DeepSeek > 其他。
 */
import { listApiProviders } from '../db/repositories/api-providers.repo'
import { getSecret } from '../db/repositories/secrets.repo'
import { getSetting } from '../db/repositories/settings.repo'

/** 解析出来的可用网关 */
export interface GatewayConfig {
  providerId: string
  name: string
  baseUrl: string
  apiKey: string
  model: string
}

/** 一条发往 chat/completions 的消息（OpenAI 兼容形状） */
export interface GatewayMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content?: string | null
  tool_calls?: unknown
  tool_call_id?: string
}

/** 网关返回：正文 + 工具调用 + 用量 */
export interface GatewayResult {
  content: string
  toolCalls: Array<{ id: string; name: string; arguments: string }>
  tokensIn: number
  tokensOut: number
  model: string
}

/** 提供方排序权重（越小越优先） */
function providerWeight(id: string): number {
  if (id === 'ai-platform') return 0
  if (id === 'openai') return 1
  if (id === 'deepseek') return 2
  return 9
}

/** 找一个可用的 AI 网关；没有返回 null */
export function resolveGateway(): GatewayConfig | null {
  const candidates = listApiProviders()
    .filter((item) => item.category === 'AI 模型' && item.enabled && item.baseUrl && item.hasSecret)
    .sort((a, b) => providerWeight(a.id) - providerWeight(b.id))
  // 用户在 AI 助手里指定了用哪个提供方就用哪个；否则按优先级取第一个
  const chosen = getSetting('ai.provider') ?? ''
  const provider = candidates.find((item) => item.id === chosen) ?? candidates[0]
  if (!provider) return null
  const apiKey = getSecret(`api.${provider.id}`)
  if (!apiKey) return null
  // 模型以该提供方自己的 config.defaultModel 为准，不再全局共用一个模型名
  const configModel = typeof provider.config.defaultModel === 'string' ? provider.config.defaultModel : ''
  const model = configModel || getSetting('ai.model') || 'gpt-4.1-mini'
  return {
    providerId: provider.id,
    name: provider.name,
    baseUrl: provider.baseUrl.replace(/\/$/, ''),
    apiKey,
    model
  }
}

/** 调一次 chat/completions（带工具定义，SSE 流式）。onDelta 每收到一段正文调用一次 */
export async function callGateway(
  cfg: GatewayConfig,
  messages: GatewayMessage[],
  tools?: Array<Record<string, unknown>>,
  onDelta?: (text: string) => void
): Promise<GatewayResult> {
  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify({
      model: cfg.model,
      messages,
      temperature: 0.3,
      // 流式：边生成边回传；stream_options 让最后一块带 usage
      stream: true,
      stream_options: { include_usage: true },
      ...(tools && tools.length > 0 ? { tools, tool_choice: 'auto' } : {})
    }),
    signal: AbortSignal.timeout(120_000)
  })

  if (!res.ok) {
    let detail = ''
    try {
      const data = (await res.json()) as { error?: { message?: string } }
      detail = data.error?.message ?? ''
    } catch {
      detail = ''
    }
    throw new Error(`AI 接口返回 HTTP ${res.status}${detail ? `：${detail.slice(0, 200)}` : ''}`)
  }

  return readStream(res, cfg.model, onDelta)
}

/** 流式工具调用的累积槽（按 index 拼接 name 与 arguments 片段） */
interface ToolAcc {
  id: string
  name: string
  arguments: string
}

/** 读 SSE 流：正文片段回调 onDelta，工具调用按 index 拼接，最后返回完整结果 */
async function readStream(res: Response, fallbackModel: string, onDelta?: (text: string) => void): Promise<GatewayResult> {
  const reader = res.body?.getReader()
  if (!reader) throw new Error('AI 接口没有返回流')
  const decoder = new TextDecoder()
  let buffer = ''
  let content = ''
  let model = fallbackModel
  let tokensIn = 0
  let tokensOut = 0
  const tools = new Map<number, ToolAcc>()

  const handleLine = (line: string): void => {
    const trimmed = line.trim()
    if (!trimmed.startsWith('data:')) return
    const payload = trimmed.slice(5).trim()
    if (!payload || payload === '[DONE]') return
    let chunk: {
      model?: string
      choices?: Array<{ delta?: { content?: string | null; tool_calls?: Array<{ index?: number; id?: string; function?: { name?: string; arguments?: string } }> } }>
      usage?: { prompt_tokens?: number; completion_tokens?: number } | null
    }
    try {
      chunk = JSON.parse(payload) as typeof chunk
    } catch {
      return
    }
    if (chunk.model) model = chunk.model
    if (chunk.usage) {
      tokensIn = chunk.usage.prompt_tokens ?? tokensIn
      tokensOut = chunk.usage.completion_tokens ?? tokensOut
    }
    const delta = chunk.choices?.[0]?.delta
    if (!delta) return
    if (delta.content) {
      content += delta.content
      onDelta?.(delta.content)
    }
    for (const call of delta.tool_calls ?? []) {
      const index = call.index ?? 0
      const acc = tools.get(index) ?? { id: '', name: '', arguments: '' }
      if (call.id) acc.id = call.id
      if (call.function?.name) acc.name += call.function.name
      if (call.function?.arguments) acc.arguments += call.function.arguments
      tools.set(index, acc)
    }
  }

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) handleLine(line)
  }
  if (buffer.trim()) handleLine(buffer)

  return {
    content,
    toolCalls: [...tools.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, call]) => ({ id: call.id, name: call.name, arguments: call.arguments || '{}' })),
    tokensIn,
    tokensOut,
    model
  }
}
