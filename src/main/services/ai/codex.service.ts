/**
 * Codex CLI 服务：装/登录/状态查询，以及用 `codex exec --json` 跑一轮对话。
 * - 装：task kind = codex.install（首次约 120–200MB）
 * - 登录：`codex login --device-auth`（ChatGPT 账号，显示链接和一次性码）或 `codex login --with-api-key`
 * - 对话：新会话 `codex exec --json ... -`，续聊 `codex exec resume --json ... <sessionId> -`
 *   提示词走 stdin（避免 Windows 命令行长度和引号问题），JSONL 事件边跑边解析。
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { shell, app } from 'electron'
import type { AiToolCallInfo, CodexStatus } from '@shared/types'
import { getSetting, setSetting } from '../db/repositories/settings.repo'
import type { TaskContext } from '../tasks/task-queue'
import { codexBin, codexEnv, codexHomeDir, codexInstalled, ensureCodex, installCodexFromFile } from './codex-runtime'
import { resolveGateway } from './gateway'
import { startCodexBridge, type CodexBridge } from './codex-bridge'

/** 设备码登录的进行中状态 */
interface PendingLogin {
  child: ChildProcess
  url: string
  code: string
}
let pendingLogin: PendingLogin | null = null
let lastLoginError = ''

/** 跑一个 codex 子命令（短命令：--version、login status、logout） */
function execCodex(args: string[], timeoutMs = 20_000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(codexBin(), args, { env: codexEnv(), windowsHide: true })
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => child.kill(), timeoutMs)
    child.stdout.on('data', (chunk: Buffer) => { stdout += chunk.toString() })
    child.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString() })
    child.on('exit', (code) => { clearTimeout(timer); resolve({ code: code ?? 1, stdout, stderr }) })
    child.on('error', (error) => { clearTimeout(timer); resolve({ code: 1, stdout, stderr: error.message }) })
  })
}

/** 版本号（没装返回空） */
async function codexVersion(): Promise<string> {
  if (!codexInstalled()) return ''
  const result = await execCodex(['--version'])
  const match = result.stdout.match(/\d+\.\d+\.\d+[\w.-]*/)
  return match ? match[0] : result.stdout.trim()
}

/** 登录状态：`codex login status` 未登录时退出码也是 0，只能看输出文字 */
async function codexLoginInfo(): Promise<{ loggedIn: boolean; detail: string }> {
  if (!codexInstalled()) return { loggedIn: false, detail: '' }
  const result = await execCodex(['login', 'status'])
  const text = `${result.stdout}\n${result.stderr}`.trim()
  const loggedIn = !/not logged in|未登录/i.test(text) && /logged in|已登录/i.test(text)
  return { loggedIn, detail: text.split('\n')[0]?.slice(0, 160) ?? '' }
}

/** Codex 工作目录：Codex 只能在它里面读写（workspace-write 沙箱） */
export function getCodexCwd(): string {
  const saved = (getSetting('ai.codex.cwd') ?? '').trim()
  const dir = saved || join(app.getPath('userData'), 'codex-workspace')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

/** 改工作目录（会建目录） */
export function setCodexCwd(cwd: string): CodexStatus {
  const cleaned = cwd.trim()
  if (cleaned) mkdirSync(cleaned, { recursive: true })
  setSetting('ai.codex.cwd', cleaned)
  return getCodexStatusSync()
}

/** 后端模式：'openai' = 用 ChatGPT 账号 / OpenAI Key；'app-ai' = 用应用里配置的 AI 提供方（走本地适配器） */
export type CodexBackend = 'openai' | 'app-ai'

/** 当前后端模式 */
export function codexBackend(): CodexBackend {
  return (getSetting('ai.codex.backend') ?? 'openai') === 'app-ai' ? 'app-ai' : 'openai'
}

/** 本地适配器（app-ai 模式才启动，整个应用生命周期复用一个） */
let bridge: CodexBridge | null = null

/** 确保适配器已启动；返回适配器 */
async function ensureBridge(): Promise<CodexBridge> {
  if (bridge) return bridge
  bridge = await startCodexBridge({
    // 每次请求都现取：用户在「第三方 API 配置」里改了提供方/模型，下一次请求立即生效
    getUpstream: () => {
      const cfg = resolveGateway()
      return cfg ? { baseUrl: cfg.baseUrl, apiKey: cfg.apiKey, model: cfg.model } : null
    }
  })
  return bridge
}

/** 关掉适配器（应用退出时调） */
export function stopCodexBridge(): void {
  if (bridge) {
    void bridge.close()
    bridge = null
  }
}

/**
 * 写/删 CODEX_HOME/config.toml：
 * - app-ai：指向本机适配器（wire_api 必须是 responses，0.180 已不支持 chat）
 * - openai：删掉 config.toml，用 codex 默认的 OpenAI 提供方
 */
async function syncCodexConfig(): Promise<void> {
  const configPath = join(codexHomeDir(), 'config.toml')
  if (codexBackend() !== 'app-ai') {
    rmSync(configPath, { force: true })
    return
  }
  const cfg = resolveGateway()
  if (!cfg) throw new Error('应用里还没有可用的 AI 提供方：到「设置 → 第三方 API 配置」加一个 AI 模型提供方（平台网关 / OpenAI / DeepSeek 等）')
  const local = await ensureBridge()
  const lines = [
    `model = ${JSON.stringify(cfg.model)}`,
    'model_provider = "worldpress"',
    '',
    '[model_providers.worldpress]',
    'name = "WorldPress AI"',
    `base_url = ${JSON.stringify(local.baseUrl)}`,
    'env_key = "WORLDPRESS_AI_KEY"',
    'wire_api = "responses"',
    ''
  ]
  writeFileSync(configPath, lines.join('\n'), 'utf8')
}

/** 切换后端模式（app-ai 需要已有可用的 AI 提供方） */
export async function setCodexBackend(backend: CodexBackend): Promise<CodexStatus> {
  if (backend === 'app-ai') {
    setSetting('ai.codex.backend', 'app-ai')
    try {
      await syncCodexConfig()
    } catch (error) {
      // 写配置失败就切回 openai，避免卡在半配置状态
      setSetting('ai.codex.backend', 'openai')
      throw error
    }
  } else {
    setSetting('ai.codex.backend', 'openai')
    await syncCodexConfig()
  }
  return getCodexStatus()
}

/** 应用里的 AI 提供方信息（给状态展示用） */
function appAiInfo(): { available: boolean; label: string } {
  const cfg = resolveGateway()
  return cfg ? { available: true, label: `${cfg.name} · ${cfg.model}` } : { available: false, label: '' }
}

/** 是否正在用 Codex 当 AI 提供方 */
export function codexSelected(): boolean {
  return (getSetting('ai.provider') ?? '') === 'codex-cli'
}

/** 状态（同步部分） */
function getCodexStatusSync(): CodexStatus {
  const ai = appAiInfo()
  const backend = codexBackend()
  return {
    installed: codexInstalled(),
    version: '',
    loggedIn: false,
    loginDetail: '',
    loginPending: pendingLogin !== null,
    loginUrl: pendingLogin?.url ?? '',
    loginCode: pendingLogin?.code ?? '',
    loginError: lastLoginError,
    cwd: getCodexCwd(),
    selected: codexSelected(),
    backend,
    appAiAvailable: ai.available,
    appAiLabel: ai.label,
    ready: codexInstalled() && (backend === 'app-ai' ? ai.available : false)
  }
}

/** Codex 完整状态 */
export async function getCodexStatus(): Promise<CodexStatus> {
  const installed = codexInstalled()
  const backend = codexBackend()
  const [version, login] = installed && backend === 'openai' ? await Promise.all([codexVersion(), codexLoginInfo()]) : [installed ? await codexVersion() : '', { loggedIn: false, detail: '' }]
  const ai = appAiInfo()
  return {
    ...getCodexStatusSync(),
    installed,
    version,
    loggedIn: login.loggedIn,
    loginDetail: login.detail,
    appAiAvailable: ai.available,
    appAiLabel: ai.label,
    ready: installed && (backend === 'app-ai' ? ai.available : login.loggedIn)
  }
}

/** 安装任务：codex.install */
export async function installCodexTask(ctx: TaskContext): Promise<Record<string, unknown>> {
  ctx.progress(5, '准备下载 Codex CLI')
  if (codexInstalled()) {
    ctx.progress(100, 'Codex CLI 已经装好了')
    return { installed: true }
  }
  await ensureCodex((text) => ctx.progress(30, text))
  const status = await getCodexStatus()
  ctx.log('info', `Codex CLI 已安装${status.version ? `（v${status.version}）` : ''}`)
  ctx.progress(100, 'Codex CLI 安装完成')
  return { installed: true, version: status.version }
}

/** 用本地安装包装 Codex CLI（没外网时用）：zip / tar.gz / Windows 的 codex.exe */
export async function installCodexFromLocalFile(filePath: string): Promise<CodexStatus> {
  await installCodexFromFile(filePath)
  return getCodexStatus()
}

/** 设备码登录输出里的一次性码（兼容 ABCD-EFGH 和纯字母数字两种） */
function pickLoginCode(text: string, url: string): string {
  const dashed = text.match(/\b[A-Z0-9]{4,6}-[A-Z0-9]{4,6}\b/)
  if (dashed) return dashed[0]
  const plain = [...text.matchAll(/\b([A-Z0-9]{6,9})\b/g)]
    .map((match) => match[1])
    .find((code) => !url.includes(code))
  return plain ?? ''
}

/** 开始设备码登录：输出链接和一次性码，自动打开浏览器；进程退出即登录完成/失败 */
export async function startCodexLogin(): Promise<CodexStatus> {
  if (!codexInstalled()) throw new Error('先下载安装 Codex CLI')
  if (pendingLogin) cancelCodexLogin()
  lastLoginError = ''
  const child = spawn(codexBin(), ['login', '--device-auth'], { env: codexEnv(), windowsHide: true })
  pendingLogin = { child, url: '', code: '' }
  let buffer = ''
  const handle = (chunk: Buffer): void => {
    buffer += chunk.toString()
    if (!pendingLogin) return
    if (!pendingLogin.url) {
      const url = buffer.match(/https:\/\/\S+/)
      if (url) {
        pendingLogin.url = url[0].replace(/[),.]+$/, '')
        void shell.openExternal(pendingLogin.url)
      }
    }
    if (!pendingLogin.code) {
      const code = pickLoginCode(buffer, pendingLogin.url)
      if (code) pendingLogin.code = code
    }
  }
  child.stdout?.on('data', handle)
  child.stderr?.on('data', handle)
  child.on('exit', (code) => {
    const failed = code !== 0
    if (failed) {
      const tail = buffer.trim().split('\n').slice(-2).join(' | ')
      lastLoginError = tail || `登录进程退出码 ${code}`
    }
    if (pendingLogin?.child === child) pendingLogin = null
  })
  child.on('error', (error) => {
    lastLoginError = error.message
    if (pendingLogin?.child === child) pendingLogin = null
  })
  return getCodexStatus()
}

/** 取消设备码登录 */
export function cancelCodexLogin(): CodexStatus {
  if (pendingLogin) {
    pendingLogin.child.kill()
    pendingLogin = null
  }
  return getCodexStatusSync()
}

/** 用 OpenAI API Key 登录（key 只经 stdin 交给 codex，落它自己的 auth.json，不进我们的库） */
export async function loginCodexWithApiKey(apiKey: string): Promise<CodexStatus> {
  if (!codexInstalled()) throw new Error('先下载安装 Codex CLI')
  const key = apiKey.trim()
  if (!key) throw new Error('API Key 不能为空')
  lastLoginError = ''
  const result = await new Promise<{ code: number; stderr: string }>((resolve) => {
    const child = spawn(codexBin(), ['login', '--with-api-key'], { env: codexEnv(), windowsHide: true })
    let stderr = ''
    child.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString() })
    child.on('exit', (code) => resolve({ code: code ?? 1, stderr }))
    child.on('error', (error) => resolve({ code: 1, stderr: error.message }))
    child.stdin.write(key)
    child.stdin.end()
  })
  if (result.code !== 0) {
    lastLoginError = result.stderr.trim().split('\n').slice(-1)[0] || `退出码 ${result.code}`
    throw new Error(`用 API Key 登录失败：${lastLoginError}`)
  }
  return getCodexStatus()
}

/** 退出登录 */
export async function logoutCodex(): Promise<CodexStatus> {
  if (codexInstalled()) await execCodex(['logout'])
  return getCodexStatus()
}

/** 截断长文本 */
function clip(text: string, max = 70): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max)}…` : flat
}

/** 一轮对话里给界面/落库用的回调 */
export interface CodexTurnHandlers {
  onDelta(text: string): void
  onToolStart(name: string): void
  onToolDone(info: AiToolCallInfo): void
}

/** 一轮对话结果 */
export interface CodexTurnResult {
  threadId: string
  text: string
  tools: AiToolCallInfo[]
  usage: { input: number; output: number }
}

/** JSONL 事件里提到的一个 item（只取用得到的字段） */
interface CodexItem {
  id?: string
  type?: string
  text?: string
  command?: string
  exit_code?: number | null
  status?: string
  message?: string
  severity?: string
  changes?: Array<{ path?: string }>
  aggregated_output?: string
}

/**
 * 用 codex exec 跑一轮：新会话或续聊（sessionId）。
 * 事件从 stdout 的 JSONL 里解析，stderr 只留尾部报错用。
 */
export async function runCodexTurn(
  input: { prompt: string; sessionId?: string; cwd: string; model?: string },
  handlers: CodexTurnHandlers
): Promise<CodexTurnResult> {
  if (!codexInstalled()) throw new Error('还没装 Codex CLI：到「设置 → Codex CLI」点下载安装')
  // app-ai 模式：每轮前同步 config.toml（模型/提供方可能变了），并把密钥经环境变量给子进程
  let env = codexEnv()
  if (codexBackend() === 'app-ai') {
    await syncCodexConfig()
    const cfg = resolveGateway()
    if (!cfg) throw new Error('应用里还没有可用的 AI 提供方：到「设置 → 第三方 API 配置」加一个 AI 模型提供方')
    env = codexEnv({ WORLDPRESS_AI_KEY: cfg.apiKey })
  }
  return new Promise((resolve, reject) => {
    const common = ['-c', 'approval_policy="never"', '--skip-git-repo-check', '--json']
    const args = input.sessionId
      ? ['exec', 'resume', ...common, ...(input.model ? ['-m', input.model] : []), input.sessionId, '-']
      : [
          'exec', ...common,
          '--sandbox', 'workspace-write',
          '-C', input.cwd,
          ...(input.model ? ['-m', input.model] : []),
          '-'
        ]
    const child = spawn(codexBin(), args, { cwd: input.cwd, env, windowsHide: true })

    let buffer = ''
    let stderr = ''
    let threadId = input.sessionId ?? ''
    let text = ''
    let failMessage = ''
    const tools: AiToolCallInfo[] = []
    const usage = { input: 0, output: 0 }
    // 正在跑的 item：id -> 工具名（started 时 push start，completed 时 push done）
    const runningItems = new Map<string, string>()

    const handleEvent = (event: Record<string, unknown>): void => {
      const type = String(event.type ?? '')
      if (type === 'thread.started' && typeof event.thread_id === 'string') {
        threadId = event.thread_id
      } else if (type === 'item.started' || type === 'item.completed') {
        const item = (event.item ?? {}) as CodexItem
        const id = item.id ?? `${item.type}-${tools.length}`
        if (type === 'item.started') {
          if (item.type === 'command_execution') {
            runningItems.set(id, 'codex · 命令')
            handlers.onToolStart('codex · 命令')
          } else if (item.type === 'file_change') {
            runningItems.set(id, 'codex · 改文件')
            handlers.onToolStart('codex · 改文件')
          }
          return
        }
        if (item.type === 'agent_message' && item.text) {
          text += item.text
          handlers.onDelta(item.text)
        } else if (item.type === 'command_execution') {
          const info: AiToolCallInfo = {
            name: 'codex · 命令',
            ok: item.exit_code === 0 || item.exit_code === null || item.exit_code === undefined,
            summary: clip(item.command ?? '')
          }
          tools.push(info)
          runningItems.delete(id)
          handlers.onToolDone(info)
        } else if (item.type === 'file_change') {
          const paths = (item.changes ?? []).map((change) => change.path ?? '').filter(Boolean)
          const info: AiToolCallInfo = {
            name: 'codex · 改文件',
            ok: item.status !== 'failed',
            summary: clip(paths.join('、') || '已改文件')
          }
          tools.push(info)
          runningItems.delete(id)
          handlers.onToolDone(info)
        } else if (item.type === 'error') {
          // 警告（如 code mode host 缺失）不算失败
          if (item.severity !== 'warning' && item.message) failMessage = item.message
        }
      } else if (type === 'turn.completed') {
        const u = (event.usage ?? {}) as { input_tokens?: number; output_tokens?: number }
        usage.input = u.input_tokens ?? 0
        usage.output = u.output_tokens ?? 0
      } else if (type === 'turn.failed') {
        const err = (event.error ?? {}) as { message?: string }
        failMessage = err.message ?? failMessage
      } else if (type === 'error' && typeof event.message === 'string') {
        failMessage = event.message
      }
    }

    child.stdout?.on('data', (chunk: Buffer) => {
      buffer += chunk.toString()
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed.startsWith('{')) continue
        try {
          handleEvent(JSON.parse(trimmed) as Record<string, unknown>)
        } catch {
          // 非 JSON 行忽略
        }
      }
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
      if (stderr.length > 8000) stderr = stderr.slice(-8000)
    })

    child.on('error', (error) => reject(new Error(`启动 Codex CLI 失败：${error.message}`)))
    child.on('exit', (code) => {
      if (buffer.trim().startsWith('{')) {
        try {
          handleEvent(JSON.parse(buffer.trim()) as Record<string, unknown>)
        } catch {
          // 忽略
        }
      }
      if (failMessage) {
        reject(new Error(humanizeCodexError(failMessage)))
        return
      }
      if (code !== 0 && !text) {
        const tail = stderr.trim().split('\n').filter((line) => !line.startsWith('WARNING')).slice(-2).join(' | ')
        reject(new Error(humanizeCodexError(tail || `Codex CLI 退出码 ${code}`)))
        return
      }
      resolve({ threadId, text: text.trim(), tools, usage })
    })

    // 提示词走 stdin
    child.stdin.write(input.prompt)
    child.stdin.end()
  })
}

/** 把常见报错翻成人话 */
function humanizeCodexError(message: string): string {
  if (/not logged in|login|401|unauthorized|Missing environment variable: `OPENAI_API_KEY`/i.test(message)) {
    return `Codex 还没登录或登录失效：到「设置 → Codex CLI」重新登录。原始信息：${message}`
  }
  return message
}
