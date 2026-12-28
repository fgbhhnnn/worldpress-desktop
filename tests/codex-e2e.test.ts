/**
 * Codex CLI ↔ 适配器 联调测试（需要真实 codex 二进制，默认跳过）。
 * 跑法：WORLDPRESS_CODEX_BIN=/path/to/codex npx vitest run tests/codex-e2e.test.ts
 * 用假的 chat/completions 上游：第一轮回工具调用 exec_command，第二轮回文本，
 * 校验 codex exec --json 能经过适配器完成一轮「工具调用 → 输出 → 文本」。
 */
import { describe, expect, it } from 'vitest'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startCodexBridge } from '../src/main/services/ai/codex-bridge'

const codexBin = process.env.WORLDPRESS_CODEX_BIN ?? ''

describe.skipIf(!codexBin)('Codex CLI 走适配器', () => {
  it('工具调用 → 文本回复整轮跑通', async () => {
    const upstream = createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (c: Buffer) => chunks.push(c))
      req.on('end', () => {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as { messages?: Array<{ role: string }> }
        const hasTool = (body.messages ?? []).some((m) => m.role === 'tool')
        res.writeHead(200, { 'content-type': 'text/event-stream' })
        const send = (d: unknown): void => { res.write(`data: ${typeof d === 'string' ? d : JSON.stringify(d)}\n\n`) }
        if (!hasTool) {
          send({ choices: [{ index: 0, delta: { role: 'assistant', tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: 'exec_command', arguments: '{"cmd":"echo hi"}' } }] } }] })
          send({ choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }] })
        } else {
          send({ choices: [{ index: 0, delta: { role: 'assistant', content: '命令跑完了' } }] })
          send({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })
        }
        send('[DONE]')
        res.end()
      })
    })
    await new Promise<void>((done) => upstream.listen(0, '127.0.0.1', () => done()))
    const upPort = (upstream.address() as AddressInfo).port
    const bridge = await startCodexBridge({
      getUpstream: () => ({ baseUrl: `http://127.0.0.1:${upPort}/v1`, apiKey: 'sk-test', model: 'demo-model' })
    })
    const home = mkdtempSync(join(tmpdir(), 'wp-codex-e2e-'))
    const ws = mkdtempSync(join(tmpdir(), 'wp-codex-ws-'))
    writeFileSync(
      join(home, 'config.toml'),
      `model = "demo-model"\nmodel_provider = "worldpress"\n[model_providers.worldpress]\nname = "WorldPress AI"\nbase_url = "${bridge.baseUrl}"\nenv_key = "WORLDPRESS_AI_KEY"\nwire_api = "responses"\n`
    )
    const result = await new Promise<{ code: number; stdout: string; stderr: string }>((resolve) => {
      const child = spawn(codexBin, ['exec', '--json', '--skip-git-repo-check', '--sandbox', 'read-only', '-C', ws, '-c', 'approval_policy="never"', '-'], {
        cwd: ws,
        env: { ...process.env, CODEX_HOME: home, WORLDPRESS_AI_KEY: 'sk-test' }
      })
      let stdout = ''
      let stderr = ''
      child.stdout.on('data', (c: Buffer) => { stdout += c.toString() })
      child.stderr.on('data', (c: Buffer) => { stderr += c.toString() })
      child.on('exit', (code) => resolve({ code: code ?? 1, stdout, stderr }))
      child.stdin.write('列个目录')
      child.stdin.end()
    })
    await bridge.close()
    await new Promise<void>((done) => upstream.close(() => done()))
    const events = result.stdout.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l) as { type: string; item?: { type: string; text?: string; name?: string } })
    const message = events.find((e) => e.type === 'item.completed' && e.item?.type === 'agent_message')
    expect(message?.item?.text).toContain('命令跑完了')
    expect(result.stderr).not.toContain('wire_api')
  }, 60_000)
})
