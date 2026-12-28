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

/** 调一次 chat/completions（带工具定义） */
export async function callGateway(
  cfg: GatewayConfig,
  messages: GatewayMessage[],
  tools?: Array<Record<string, unknown>>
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

  const data = (await res.json()) as {
    model?: string
    choices?: Array<{ message?: { content?: string | null; tool_calls?: Array<{ id: string; function?: { name?: string; arguments?: string } }> } }>
    usage?: { prompt_tokens?: number; completion_tokens?: number }
  }
  const message = data.choices?.[0]?.message
  const toolCalls = (message?.tool_calls ?? []).map((call) => ({
    id: call.id,
    name: call.function?.name ?? '',
    arguments: call.function?.arguments ?? '{}'
  }))
  return {
    content: message?.content ?? '',
    toolCalls,
    tokensIn: data.usage?.prompt_tokens ?? 0,
    tokensOut: data.usage?.completion_tokens ?? 0,
    model: data.model ?? cfg.model
  }
}
