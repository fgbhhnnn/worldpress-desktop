/**
 * AI 的本地电脑工具：读文件、列目录、写文件、跑命令。
 * 安全约定：
 * - 总开关 settings `ai.localTools`，默认关；关着时这组工具不出现在工具列表里。
 * - 路径只允许落在用户主目录里，拒绝 ..、符号链接逃逸和系统目录。
 * - 读操作直接执行；写文件和跑命令要用户在弹窗里点确认，拒绝就返回失败。
 */
import { execFile } from 'node:child_process'
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import { dialog } from 'electron'
import { getSetting } from '../db/repositories/settings.repo'
import { isPreviewRunning, portFor, previewInstalled, previewSitesDir } from '../preview/runtime'
import type { AiTool } from './tools'

const execFileAsync = promisify(execFile)

/** 单次读文件的上限（字符） */
const MAX_READ_CHARS = 20_000
/** 单次写文件的上限（字符） */
const MAX_WRITE_CHARS = 200_000
/** 命令超时 */
const COMMAND_TIMEOUT_MS = 60_000
/** 命令输出截断 */
const MAX_OUTPUT_CHARS = 8_000

/** 本地工具总开关是否打开（默认关） */
export function localToolsEnabled(): boolean {
  return getSetting('ai.localTools') === 'on'
}

/** 把用户给的路径收进主目录：相对路径按主目录解析，越界抛错 */
function safePath(input: string): string {
  const raw = input.trim()
  if (!raw) throw new Error('路径不能为空')
  const home = realpathSync(homedir())
  const abs = isAbsolute(raw) ? raw : resolve(home, raw)
  // 先看它自己是不是符号链接指向外面
  let real: string
  try {
    real = realpathSync(abs)
  } catch {
    // 目标还不存在（要新建文件）：解析父目录，确认父目录在主目录里
    real = resolve(realpathSync(resolve(abs, '..')), abs.split(sep).pop() ?? '')
  }
  const rel = relative(home, real)
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`只允许访问你的用户目录（${home}）里的文件`)
  }
  return real
}

/** 弹确认框；用户拒绝抛错（工具结果记为失败，模型会看到原因） */
async function confirmAction(title: string, detail: string): Promise<void> {
  const choice = await dialog.showMessageBox({
    type: 'warning',
    title,
    message: title,
    detail,
    buttons: ['允许', '拒绝'],
    defaultId: 1,
    cancelId: 1
  })
  if (choice.response !== 0) throw new Error('你拒绝了这次操作')
}

/** 按平台选 shell：Windows 用 cmd.exe，macOS/Linux 用 bash（没有 bash 就退回 /bin/sh） */
function shellCommand(command: string): { file: string; args: string[] } {
  if (process.platform === 'win32') {
    return { file: process.env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c', command] }
  }
  const bash = existsSync('/bin/bash') ? '/bin/bash' : '/bin/sh'
  return { file: bash, args: ['-lc', command] }
}

/** 跑一条命令；非零退出不抛错，把退出码和 stderr 原样返回给模型，方便它自己改写法 */
async function runShell(
  command: string,
  cwd: string
): Promise<{ ok: boolean; exitCode: number; stdout: string; stderr: string }> {
  const { file, args } = shellCommand(command)
  try {
    const { stdout, stderr } = await execFileAsync(file, args, {
      cwd,
      timeout: COMMAND_TIMEOUT_MS,
      maxBuffer: 2 * 1024 * 1024
    })
    return {
      ok: true,
      exitCode: 0,
      stdout: String(stdout).slice(0, MAX_OUTPUT_CHARS),
      stderr: String(stderr).slice(0, MAX_OUTPUT_CHARS)
    }
  } catch (error) {
    const err = error as { code?: number | string; stdout?: string; stderr?: string; message?: string }
    return {
      ok: false,
      exitCode: typeof err.code === 'number' ? err.code : 1,
      stdout: String(err.stdout ?? '').slice(0, MAX_OUTPUT_CHARS),
      stderr: (String(err.stderr ?? '') || err.message || '').slice(0, MAX_OUTPUT_CHARS)
    }
  }
}

/** 列出本机预览站点（给 AI 看状态，不用跑命令） */
function listPreviews(): Array<{ templateId: string; url: string; running: boolean }> {
  const dir = previewSitesDir()
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && previewInstalled(entry.name))
    .map((entry) => {
      const port = portFor(entry.name)
      return {
        templateId: entry.name,
        url: `http://127.0.0.1:${port}`,
        running: isPreviewRunning(entry.name)
      }
    })
}

/** 本地工具列表（开关关闭时不注册） */
export function localTools(): AiTool[] {
  return [
    {
      name: 'list_local_dir',
      description: '列出用户电脑上某个目录里的文件和子目录（只限用户主目录内）',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string', description: '目录路径，相对路径按用户主目录算' } },
        required: ['path']
      },
      run: async (args) => {
        const dir = safePath(String(args.path ?? ''))
        const entries = readdirSync(dir, { withFileTypes: true }).slice(0, 200)
        return entries.map((entry) => ({ name: entry.name, type: entry.isDirectory() ? 'dir' : 'file' }))
      }
    },
    {
      name: 'read_local_file',
      description: '读取用户电脑上的一个文本文件（只限用户主目录内，最多 2 万字符）',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string', description: '文件路径，相对路径按用户主目录算' } },
        required: ['path']
      },
      run: async (args) => {
        const file = safePath(String(args.path ?? ''))
        if (lstatSync(file).isDirectory()) throw new Error('这是目录，请用 list_local_dir')
        const text = readFileSync(file, 'utf8')
        return { path: file, truncated: text.length > MAX_READ_CHARS, content: text.slice(0, MAX_READ_CHARS) }
      }
    },
    {
      name: 'write_local_file',
      description: '把文本写入用户电脑上的文件（覆盖写，需用户确认，只限用户主目录内）',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '文件路径' },
          content: { type: 'string', description: '要写入的文本内容' }
        },
        required: ['path', 'content']
      },
      run: async (args) => {
        const file = safePath(String(args.path ?? ''))
        const content = String(args.content ?? '')
        if (content.length > MAX_WRITE_CHARS) throw new Error(`内容超过 ${MAX_WRITE_CHARS} 字符上限`)
        await confirmAction('AI 想写入文件', `${file}\n\n共 ${content.length} 字符，会覆盖原内容。`)
        writeFileSync(file, content, 'utf8')
        return { path: file, bytes: Buffer.byteLength(content) }
      }
    },
    {
      name: 'run_local_command',
      description:
        '在用户电脑上执行一条 shell 命令（需用户确认，60 秒超时，不能提权）。' +
        'Windows 上用 cmd.exe 语法（dir、findstr、type 等），macOS/Linux 上用 bash 语法（ls、grep、cat 等）。' +
        '检查本地预览站点是否可访问不用跑命令，用 list_local_previews。',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: '要执行的命令' },
          cwd: { type: 'string', description: '工作目录，可空，默认用户主目录' }
        },
        required: ['command']
      },
      run: async (args) => {
        const command = String(args.command ?? '').trim()
        if (!command) throw new Error('命令不能为空')
        if (command.length > 2000) throw new Error('命令太长')
        const cwd = args.cwd ? safePath(String(args.cwd)) : homedir()
        await confirmAction('AI 想在你的电脑上执行命令', `目录：${cwd}\n\n${command}`)
        return runShell(command, cwd)
      }
    },
    {
      name: 'list_local_previews',
      description: '列出本机已装好的模板预览站点、访问地址和是否正在运行（不用跑命令去 curl）',
      parameters: { type: 'object', properties: {} },
      run: async () => listPreviews()
    }
  ]
}
