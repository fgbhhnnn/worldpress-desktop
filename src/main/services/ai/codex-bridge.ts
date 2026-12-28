/**
 * Codex CLI 的本地「Responses → Chat Completions」适配器。
 *
 * 背景：Codex CLI 0.180 只认 OpenAI Responses API（wire_api = "chat" 已停用），
 * 而应用里的 AI 提供方（平台网关 / DeepSeek / OpenAI 兼容接口）都是 chat/completions。
 * 所以在桌面端起一个只监听 127.0.0.1 的小服务：
 *   Codex ──(Responses API)──▶ 本适配器 ──(chat/completions)──▶ 应用里的 AI 提供方
 * 只做文本 + function 工具调用（Codex 的 exec_command / write_stdin 等都是 function 工具），
 * namespace 工具和 web_search 忽略。
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

export interface BridgeUpstream {
  baseUrl: string
  apiKey: string
  model: string
}

export interface CodexBridgeOptions {
  /** 每次请求都会调一次，取当前应用里配好的 AI 提供方（没配返回 null） */
  getUpstream: () => BridgeUpstream | null
  /** 适配器日志（可选） */
  log?: (line: string) => void
}

/** 适配器句柄 */
export interface CodexBridge {
  port: number
  baseUrl: string
  close(): Promise<void>
}

type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }> }
  | { role: 'tool'; tool_call_id: string; content: string }

interface ResponsesBody {
  model?: string
  input?: unknown
  tools?: Array<Record<string, unknown>>
  [key: string]: unknown
}

/** 把 Responses 请求转成 chat/completions 请求体 */
export function toChatRequest(
  body: ResponsesBody,
  upstream: BridgeUpstream
): { model: string; messages: ChatMessage[]; tools: unknown[]; tool_choice: 'auto'; stream: true } {
  const messages: ChatMessage[] = []
  const input = body.input
  const items: Array<Record<string, unknown>> = Array.isArray(input)
    ? (input as Array<Record<string, unknown>>)
    : typeof input === 'string'
      ? [{ type: 'message', role: 'user', content: input }]
      : []

  for (const item of items) {
    const type = String(item.type ?? '')
    if (type === 'function_call') {
      const call = {
        id: String(item.call_id ?? item.id ?? ''),
        type: 'function' as const,
        function: { name: String(item.name ?? ''), arguments: String(item.arguments ?? '') }
      }
      const last = messages[messages.length - 1]
      if (last && last.role === 'assistant') {
        last.tool_calls = [...(last.tool_calls ?? []), call]
      } else {
        messages.push({ role: 'assistant', content: null, tool_calls: [call] })
      }
      continue
    }
    if (type === 'function_call_output') {
      const output = item.output
      messages.push({
        role: 'tool',
        tool_call_id: String(item.call_id ?? ''),
        content: typeof output === 'string' ? output : JSON.stringify(output ?? '')
      })
      continue
    }
    if (type === 'message' || item.role) {
      const rawRole = String(item.role ?? 'user')
      const role = rawRole === 'assistant' ? 'assistant' : rawRole === 'system' || rawRole === 'developer' ? 'system' : 'user'
      const text = extractText(item.content)
      if (role === 'assistant') messages.push({ role: 'assistant', content: text })
      else messages.push({ role, content: text })
    }
    // reasoning、web_search_call 之类直接忽略
  }

  const tools: unknown[] = []
  for (const tool of body.tools ?? []) {
    if (tool.type === 'function' && typeof tool.name === 'string') {
      tools.push({
        type: 'function',
        function: { name: tool.name, description: tool.description ?? '', parameters: tool.parameters ?? { type: 'object', properties: {} } }
      })
    }
  }

  return {
    model: (body.model as string) || upstream.model,
    messages,
    tools,
    tool_choice: 'auto',
    stream: true
  }
}

/** message 的 content（字符串或 parts 数组）拼成纯文本 */
function extractText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts: string[] = []
  for (const part of content as Array<Record<string, unknown>>) {
    if (typeof part.text === 'string') parts.push(part.text)
    else if (part.type === 'input_image') parts.push('[图片]')
  }
  return parts.join('\n')
}

/** 读完整请求体 */
function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/** 启动适配器（只监听 127.0.0.1 随机端口） */
export function startCodexBridge(options: CodexBridgeOptions): Promise<CodexBridge> {
  const server: Server = createServer((req, res) => {
    if (req.method !== 'POST' || !(req.url ?? '').endsWith('/responses')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end('{"data":[]}')
      return
    }
    void handleResponses(req, res, options).catch((error: unknown) => {
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: { message: error instanceof Error ? error.message : String(error) } }))
    })
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      resolve({
        port,
        baseUrl: `http://127.0.0.1:${port}/v1`,
        close: () => new Promise<void>((done) => server.close(() => done()))
      })
    })
  })
}

/** 处理一次 POST /v1/responses */
async function handleResponses(req: IncomingMessage, res: ServerResponse, options: CodexBridgeOptions): Promise<void> {
  const raw = await readBody(req)
  let body: ResponsesBody
  try {
    body = JSON.parse(raw) as ResponsesBody
  } catch {
    res.writeHead(400, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: { message: '请求不是合法 JSON' } }))
    return
  }
  const upstream = options.getUpstream()
  if (!upstream) {
    res.writeHead(503, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: { message: '应用里还没有配置可用的 AI 提供方' } }))
    return
  }

  const chatReq = toChatRequest(body, upstream)
  const respId = `resp_${Date.now().toString(36)}`
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' })

  const emit = (event: Record<string, unknown>): void => {
    if (res.writableEnded) return
    res.write(`event: ${String(event.type)}\ndata: ${JSON.stringify(event)}\n\n`)
  }
  const fail = (message: string): void => {
    options.log?.(`上游失败：${message}`)
    emit({
      type: 'response.failed',
      response: { id: respId, status: 'failed', error: { code: 'upstream_error', message } }
    })
    res.end()
  }

  emit({ type: 'response.created', response: { id: respId, status: 'in_progress', output: [] } })
  emit({ type: 'response.in_progress', response: { id: respId, status: 'in_progress', output: [] } })

  let upstreamRes: Response
  try {
    upstreamRes = await fetch(`${upstream.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${upstream.apiKey}` },
      body: JSON.stringify(chatReq)
    })
  } catch (error) {
    fail(`连不上 AI 提供方：${error instanceof Error ? error.message : String(error)}`)
    return
  }
  if (!upstreamRes.ok || !upstreamRes.body) {
    let detail = ''
    try {
      const text = await upstreamRes.text()
      const parsed = JSON.parse(text) as { error?: { message?: string }; message?: string }
      detail = parsed.error?.message ?? parsed.message ?? text
    } catch {
      detail = ''
    }
    fail(`AI 提供方返回 HTTP ${upstreamRes.status}${detail ? `：${detail.slice(0, 300)}` : ''}`)
    return
  }

  // 输出项：按出现顺序分配 output_index
  interface OutItem {
    outputIndex: number
    id: string
    kind: 'message' | 'function_call'
    done: boolean
    // message
    text?: string
    // function_call
    callId?: string
    name?: string
    args?: string
    added?: boolean
  }
  const out: OutItem[] = []
  let textItem: OutItem | null = null
  const toolItems = new Map<number, OutItem>()
  let finished = false
  const allocIndex = (): number => out.length

  const ensureTextItem = (): OutItem => {
    if (textItem) return textItem
    const created: OutItem = { outputIndex: allocIndex(), id: `msg_${out.length + 1}`, kind: 'message', done: false, text: '' }
    textItem = created
    out.push(created)
    emit({
      type: 'response.output_item.added',
      output_index: created.outputIndex,
      item: { id: created.id, type: 'message', status: 'in_progress', role: 'assistant', content: [] }
    })
    emit({
      type: 'response.content_part.added',
      item_id: created.id,
      output_index: created.outputIndex,
      content_index: 0,
      part: { type: 'output_text', text: '' }
    })
    return created
  }

  const finishTextItem = (): void => {
    const item = textItem
    if (!item || item.done) return
    item.done = true
    const text = item.text ?? ''
    emit({ type: 'response.output_text.done', item_id: item.id, output_index: item.outputIndex, content_index: 0, text })
    emit({
      type: 'response.content_part.done',
      item_id: item.id,
      output_index: item.outputIndex,
      content_index: 0,
      part: { type: 'output_text', text }
    })
    emit({
      type: 'response.output_item.done',
      output_index: item.outputIndex,
      item: {
        id: item.id,
        type: 'message',
        status: 'completed',
        role: 'assistant',
        content: [{ type: 'output_text', text, annotations: [] }]
      }
    })
  }

  const finishToolItem = (item: OutItem): void => {
    if (item.done) return
    item.done = true
    const args = item.args ?? ''
    emit({ type: 'response.function_call_arguments.done', item_id: item.id, output_index: item.outputIndex, arguments: args })
    emit({
      type: 'response.output_item.done',
      output_index: item.outputIndex,
      item: { id: item.id, type: 'function_call', status: 'completed', call_id: item.callId, name: item.name, arguments: args }
    })
  }

  // 读上游 SSE
  const reader = upstreamRes.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }

  const handleChatChunk = (data: string): void => {
    if (data === '[DONE]') return
    let json: Record<string, unknown>
    try {
      json = JSON.parse(data) as Record<string, unknown>
    } catch {
      return
    }
    const u = json.usage as { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | undefined
    if (u) {
      usage = {
        prompt_tokens: u.prompt_tokens ?? usage.prompt_tokens,
        completion_tokens: u.completion_tokens ?? usage.completion_tokens,
        total_tokens: u.total_tokens ?? usage.total_tokens
      }
    }
    const choices = (json.choices ?? []) as Array<Record<string, unknown>>
    const delta = (choices[0]?.delta ?? {}) as Record<string, unknown>
    if (typeof delta.content === 'string' && delta.content) {
      const item = ensureTextItem()
      item.text = (item.text ?? '') + delta.content
      emit({ type: 'response.output_text.delta', item_id: item.id, output_index: item.outputIndex, content_index: 0, delta: delta.content })
    }
    const toolCalls = (delta.tool_calls ?? []) as Array<Record<string, unknown>>
    for (const call of toolCalls) {
      const index = typeof call.index === 'number' ? call.index : 0
      let item = toolItems.get(index)
      const fn = (call.function ?? {}) as { name?: string; arguments?: string }
      if (!item) {
        item = {
          outputIndex: allocIndex(),
          id: `fc_${out.length + 1}`,
          kind: 'function_call',
          done: false,
          callId: typeof call.id === 'string' && call.id ? call.id : `call_${index}`,
          name: fn.name ?? '',
          args: ''
        }
        out.push(item)
        toolItems.set(index, item)
        emit({
          type: 'response.output_item.added',
          output_index: item.outputIndex,
          item: { id: item.id, type: 'function_call', status: 'in_progress', call_id: item.callId, name: item.name, arguments: '' }
        })
      } else if (!item.name && fn.name) {
        item.name = fn.name
      }
      if (typeof fn.arguments === 'string' && fn.arguments) {
        item.args = (item.args ?? '') + fn.arguments
        emit({ type: 'response.function_call_arguments.delta', item_id: item.id, output_index: item.outputIndex, delta: fn.arguments })
      }
    }
    const finishReason = choices[0]?.finish_reason
    if (typeof finishReason === 'string' && !finished) {
      finished = true
    }
  }

  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      buffer += decoder.decode(chunk.value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed.startsWith('data:')) continue
        handleChatChunk(trimmed.slice(5).trim())
      }
    }
    if (buffer.trim().startsWith('data:')) handleChatChunk(buffer.trim().slice(5).trim())
  } catch (error) {
    finishTextItem()
    for (const item of toolItems.values()) finishToolItem(item)
    fail(`读上游流失败：${error instanceof Error ? error.message : String(error)}`)
    return
  }

  finishTextItem()
  for (const item of toolItems.values()) finishToolItem(item)

  const output = out
    .slice()
    .sort((a, b) => a.outputIndex - b.outputIndex)
    .map((item) =>
      item.kind === 'message'
        ? {
            id: item.id,
            type: 'message',
            status: 'completed',
            role: 'assistant',
            content: [{ type: 'output_text', text: item.text ?? '', annotations: [] }]
          }
        : { id: item.id, type: 'function_call', status: 'completed', call_id: item.callId, name: item.name, arguments: item.args ?? '' }
    )

  emit({
    type: 'response.completed',
    response: {
      id: respId,
      status: 'completed',
      output,
      usage: {
        input_tokens: usage.prompt_tokens,
        output_tokens: usage.completion_tokens,
        total_tokens: usage.total_tokens || usage.prompt_tokens + usage.completion_tokens
      }
    }
  })
  res.end()
}
