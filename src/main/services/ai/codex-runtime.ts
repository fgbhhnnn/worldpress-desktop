/**
 * Codex CLI 运行时：官方 openai/codex 的预编译二进制（不是 npm 包）。
 * - 装着的位置：userData/codex-runtime/codex(.exe)，首次启用时从 GitHub Releases 下载。
 * - 登录态/配置：独立 CODEX_HOME = userData/codex-home，不碰用户自己的 ~/.codex。
 * - 只按平台取对应包：Windows 用 .exe.zip，macOS / Linux 用 tar.gz。
 */
import { spawn } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, chmodSync } from 'node:fs'
import { arch, platform } from 'node:os'
import { join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { app } from 'electron'
import AdmZip from 'adm-zip'

/** 固定的 Codex CLI 版本（测过 0.180.0 的 JSONL 事件格式） */
export const CODEX_RELEASE = 'rust-v0.180.0'

/** 当前平台对应的发布包（GitHub Releases 资源名） */
export function codexAsset(
  os: NodeJS.Platform = platform(),
  cpu: string = arch()
): { name: string; kind: 'zip' | 'tar.gz' } | null {
  const isArm = cpu === 'arm64'
  const isX64 = cpu === 'x64'
  if (os === 'win32' && isX64) return { name: 'codex-x86_64-pc-windows-msvc.exe.zip', kind: 'zip' }
  if (os === 'win32' && isArm) return { name: 'codex-aarch64-pc-windows-msvc.exe.zip', kind: 'zip' }
  if (os === 'darwin' && isArm) return { name: 'codex-aarch64-apple-darwin.tar.gz', kind: 'tar.gz' }
  if (os === 'darwin' && isX64) return { name: 'codex-x86_64-apple-darwin.tar.gz', kind: 'tar.gz' }
  if (os === 'linux' && isX64) return { name: 'codex-x86_64-unknown-linux-musl.tar.gz', kind: 'tar.gz' }
  if (os === 'linux' && isArm) return { name: 'codex-aarch64-unknown-linux-musl.tar.gz', kind: 'tar.gz' }
  return null
}

/** 下载地址 */
export function codexDownloadUrl(os: NodeJS.Platform = platform(), cpu: string = arch()): string | null {
  const asset = codexAsset(os, cpu)
  if (!asset) return null
  return `https://github.com/openai/codex/releases/download/${CODEX_RELEASE}/${asset.name}`
}

/** Codex 二进制目录 */
export function codexRuntimeDir(): string {
  const dir = join(app.getPath('userData'), 'codex-runtime')
  mkdirSync(dir, { recursive: true })
  return dir
}

/** 独立 CODEX_HOME：登录态和配置都在这里 */
export function codexHomeDir(): string {
  const dir = join(app.getPath('userData'), 'codex-home')
  mkdirSync(dir, { recursive: true })
  return dir
}

/** Codex 可执行文件路径 */
export function codexBin(): string {
  return join(codexRuntimeDir(), platform() === 'win32' ? 'codex.exe' : 'codex')
}

/** 是否已装好 */
export function codexInstalled(): boolean {
  return existsSync(codexBin())
}

function formatMb(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`
}

/** 下载（流式，进度最多 250ms 报一次，带已下载/总大小） */
async function download(url: string, dest: string, onProgress: (text: string) => void): Promise<void> {
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(30 * 60_000) })
  if (!res.ok || !res.body) throw new Error(`下载 Codex CLI 失败 HTTP ${res.status}`)
  const total = Number(res.headers.get('content-length') ?? 0)
  let received = 0
  let lastReport = 0
  const counter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      received += chunk.byteLength
      const now = Date.now()
      if (now - lastReport > 250) {
        lastReport = now
        onProgress(total > 0 ? `下载 Codex CLI ${formatMb(received)} / ${formatMb(total)}` : `下载 Codex CLI ${formatMb(received)}`)
      }
      callback(null, chunk)
    }
  })
  await pipeline(res.body as unknown as NodeJS.ReadableStream, counter, createWriteStream(dest))
}

/** 下载并装好 Codex CLI（已装则直接返回） */
export async function ensureCodex(onProgress: (text: string) => void): Promise<string> {
  if (codexInstalled()) return codexBin()
  const url = codexDownloadUrl()
  const asset = codexAsset()
  if (!url || !asset) throw new Error(`Codex CLI 暂不支持这个系统（${platform()} ${arch()}）`)
  const dir = codexRuntimeDir()
  const archive = join(dir, `download-${asset.name}`)
  onProgress('下载 Codex CLI（约 120–200MB，只需一次）')
  await download(url, archive, onProgress)

  onProgress('解压 Codex CLI')
  const tmp = join(dir, 'unpack')
  rmSync(tmp, { recursive: true, force: true })
  mkdirSync(tmp, { recursive: true })
  if (asset.kind === 'zip') {
    new AdmZip(archive).extractAllTo(tmp, true)
  } else {
    await new Promise<void>((resolve, reject) => {
      const child = spawn('tar', ['-xzf', archive, '-C', tmp])
      child.on('error', reject)
      child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`解压 Codex CLI 失败，退出码 ${code}`))))
    })
  }
  // 包里就一个主程序（名字带平台后缀），找体积最大的文件当主程序
  const files = readdirSync(tmp).map((name) => ({ name, path: join(tmp, name) }))
    .filter((item) => statSync(item.path).isFile())
  const main = files.sort((a, b) => statSync(b.path).size - statSync(a.path).size)[0]
  if (!main) throw new Error('Codex CLI 压缩包里没有可执行文件')
  renameSync(main.path, codexBin())
  if (platform() !== 'win32') chmodSync(codexBin(), 0o755)
  rmSync(tmp, { recursive: true, force: true })
  rmSync(archive, { force: true })
  return codexBin()
}

/** 子进程环境：CODEX_HOME 指向应用自己的目录 */
export function codexEnv(extra?: Record<string, string>): NodeJS.ProcessEnv {
  return { ...process.env, CODEX_HOME: codexHomeDir(), ...extra }
}
