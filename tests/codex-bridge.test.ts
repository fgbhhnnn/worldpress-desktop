/**
 * Codex 适配器测试：起一个假的 chat/completions 上游（SSE），
 * 用 Responses API 的请求打适配器，校验回出来的 SSE 事件。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { startCodexBridge, toChatRequest, type CodexBridge } from '../src/main/services/ai/codex-bridge'

/** 假上游：按请求里的 model 决定回文本还是回工具调用 */
function startMockUpstream(): Promise<{ server: Server; baseUrl: string; lastBody: () => Record<string, unknown> }> {
  let last: Record<string, unknown> = {}
  const server = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as Record<string, unknown>
      last = body
      if (body.model === 'broken-model') {
        res.writeHead(400, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ error: { message: '模型不存在' } }))
        return
      }
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      const send = (data: unknown): void => {
        res.write(`data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`)
      }
      if (body.model === 'tool-model') {
        send({ choices: [{ index: 0, delta: { role: 'assistant', tool_calls: [{ index: 0, id: 'call_abc', type: 'function', function: { name: 'exec_command', arguments: '{"cmd":' } }] } }] })
        send({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: '"ls"}' } }] } }] })
        send({ choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }], usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15 } })
      } else {
        send({ choices: [{ index: 0, delta: { role: 'assistant', content: '你好' } }] })
        send({ choices: [{ index: 0, delta: { content: '，世界' } }] })
        send({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 8, completion_tokens: 4, total_tokens: 12 } })
      }
      send('[DONE]')
      res.end()
    })
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      resolve({ server, baseUrl: `http://127.0.0.1:${port}/v1`, lastBody: () => last })
    })
  })
}

/** 把适配器回的 SSE 文本解析成事件数组 */
function parseSse(text: string): Array<Record<string, unknown>> {
  const events: Array<Record<string, unknown>> = []
  for (const block of text.split('\n\n')) {
    const line = block.split('\n').find((l) => l.startsWith('data:'))
    if (line) events.push(JSON.parse(line.slice(5).trim()) as Record<string, unknown>)
  }
  return events
}

describe('Codex Responses → Chat 适配器', () => {
  let upstream: Awaited<ReturnType<typeof startMockUpstream>>
  let bridge: CodexBridge

  beforeAll(async () => {
    upstream = await startMockUpstream()
    bridge = await startCodexBridge({
      getUpstream: () => ({ baseUrl: upstream.baseUrl, apiKey: 'sk-test', model: 'demo-model' })
    })
  })

  afterAll(async () => {
    await bridge.close()
    await new Promise<void>((done) => upstream.server.close(() => done()))
  })

  it('Responses 请求转成 chat 请求：消息、工具、function_call / output 配对', () => {
    const chat = toChatRequest(
      {
        model: 'demo-model',
        input: [
          { type: 'message', role: 'developer', content: [{ type: 'input_text', text: '系统提示' }] },
          { type: 'message', role: 'user', content: [{ type: 'input_text', text: '看看目录' }] },
          { type: 'function_call', call_id: 'call_1', name: 'exec_command', arguments: '{"cmd":"ls"}' },
          { type: 'function_call_output', call_id: 'call_1', output: 'a.txt' },
          { type: 'reasoning', summary: [] }
        ],
        tools: [
          { type: 'function', name: 'exec_command', description: '跑命令', parameters: { type: 'object', properties: {} } },
          { type: 'namespace', name: 'goals', tools: [{ type: 'function', name: 'get_goal' }] },
          { type: 'web_search' }
        ]
      },
      { baseUrl: 'http://127.0.0.1:1/v1', apiKey: 'k', model: 'fallback' }
    )
    expect(chat.messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'tool'])
    const assistant = chat.messages[2] as { tool_calls?: Array<{ id: string; function: { name: string; arguments: string } }> }
    expect(assistant.tool_calls?.[0].id).toBe('call_1')
    expect(assistant.tool_calls?.[0].function.arguments).toBe('{"cmd":"ls"}')
    expect(chat.tools).toHaveLength(1)
    expect(chat.model).toBe('demo-model')
  })

  it('上游回文本：适配器产出 message 输出项 + response.completed', async () => {
    const res = await fetch(`${bridge.baseUrl}/responses`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'demo-model',
        input: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: '你好' }] }]
      })
    })
    const events = parseSse(await res.text())
    const types = events.map((event) => event.type)
    expect(types).toContain('response.created')
    expect(types.filter((t) => t === 'response.output_text.delta')).toHaveLength(2)
    const completed = events.find((event) => event.type === 'response.completed') as { response: { output: Array<{ type: string; content: Array<{ text: string }> }>; usage: { input_tokens: number; output_tokens: number } } }
    expect(completed.response.output).toHaveLength(1)
    expect(completed.response.output[0].type).toBe('message')
    expect(completed.response.output[0].content[0].text).toBe('你好，世界')
    expect(completed.response.usage).toMatchObject({ input_tokens: 8, output_tokens: 4 })
    expect(upstream.lastBody().stream).toBe(true)
  })

  it('上游回工具调用：适配器产出 function_call 输出项，参数分片拼完整', async () => {
    const res = await fetch(`${bridge.baseUrl}/responses`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'tool-model',
        input: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: '列目录' }] }]
      })
    })
    const events = parseSse(await res.text())
    expect(events.filter((event) => event.type === 'response.function_call_arguments.delta')).toHaveLength(2)
    const completed = events.find((event) => event.type === 'response.completed') as { response: { output: Array<{ type: string; call_id: string; name: string; arguments: string }> } }
    const call = completed.response.output[0]
    expect(call.type).toBe('function_call')
    expect(call.call_id).toBe('call_abc')
    expect(call.name).toBe('exec_command')
    expect(call.arguments).toBe('{"cmd":"ls"}')
  })

  it('上游报错：回 response.failed 并带上游错误信息', async () => {
    const res = await fetch(`${bridge.baseUrl}/responses`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'broken-model', input: [] })
    })
    const events = parseSse(await res.text())
    const failed = events.find((event) => event.type === 'response.failed') as { response: { error: { message: string } } }
    expect(failed.response.error.message).toContain('模型不存在')
  })
})
