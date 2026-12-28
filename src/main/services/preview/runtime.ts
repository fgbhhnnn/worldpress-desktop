/**
 * 本地预览运行时：给每套模板在本机跑一个 WordPress（PHP 内置服务器 + SQLite）。
 * 运行时（PHP 二进制 + WordPress 源码）第一次预览时下载到 userData/preview-runtime，
 * 之后所有预览共用；每套模板一个独立目录 preview-sites/<templateId>（自己的数据库和 wp-content）。
 * 端口固定从 8291 起按模板分配，重启后同一模板还是同一个地址。
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { Transform } from 'node:stream'
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { arch, platform } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { cp } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { app, shell } from 'electron'
import AdmZip from 'adm-zip'

/** WordPress 版本（预览用，跟服务器安装版本无关） */
const WP_VERSION = '6.9'
/** 静态 PHP 版本（static-php-cli 官方预编译包，带 sqlite3 / pdo_sqlite / curl / gd / mbstring / zip） */
const PHP_VERSION = '8.4.8'

/** 每个模板的预览进程 */
interface PreviewProc {
  templateId: string
  port: number
  child: ChildProcess
}

const processes = new Map<string, PreviewProc>()

/** 运行时根目录 */
function runtimeDir(): string {
  const dir = join(app.getPath('userData'), 'preview-runtime')
  mkdirSync(dir, { recursive: true })
  return dir
}

/** 预览站点根目录 */
export function previewSitesDir(): string {
  const dir = join(app.getPath('userData'), 'preview-sites')
  mkdirSync(dir, { recursive: true })
  return dir
}

/** 某套模板的预览目录 */
export function previewSiteDir(templateId: string): string {
  return join(previewSitesDir(), templateId)
}

/** 当前平台对应的 PHP 静态包：Linux/macOS 用 common，Windows 用 spc-max（单文件 php.exe） */
function phpAsset(): { url: string; file: string; kind: 'tar.gz' | 'zip' } | null {
  const os = platform()
  const cpu = arch()
  if (os === 'win32') {
    if (cpu !== 'x64') return null
    const file = `php-${PHP_VERSION}-cli-win.zip`
    return { url: `https://dl.static-php.dev/static-php-cli/windows/spc-max/${file}`, file, kind: 'zip' }
  }
  const osName = os === 'darwin' ? 'macos' : os === 'linux' ? 'linux' : ''
  const cpuName = cpu === 'arm64' ? 'aarch64' : cpu === 'x64' ? 'x86_64' : ''
  if (!osName || !cpuName) return null
  const file = `php-${PHP_VERSION}-cli-${osName}-${cpuName}.tar.gz`
  return { url: `https://dl.static-php.dev/static-php-cli/common/${file}`, file, kind: 'tar.gz' }
}

/** PHP 可执行文件路径 */
function phpBin(): string {
  return join(runtimeDir(), 'php', platform() === 'win32' ? 'php.exe' : 'php')
}

/**
 * 带进度的下载：流式写盘，进度最多 250ms 报一次。
 * 不能每收一块就回报一次——那会把任务进度写库和界面更新刷爆，主进程直接卡死。
 */
async function download(url: string, dest: string, onProgress: (text: string) => void): Promise<void> {
  const res = await fetch(url, { signal: AbortSignal.timeout(10 * 60_000) })
  if (!res.ok || !res.body) throw new Error(`下载失败 HTTP ${res.status}：${url}`)
  const total = Number(res.headers.get('content-length') ?? 0)
  let received = 0
  let lastReport = 0
  let lastPct = -1
  const counter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      received += chunk.length
      const now = Date.now()
      if (total > 0 && (now - lastReport > 250 || received === total)) {
        const pct = Math.min(100, Math.round((received / total) * 100))
        if (pct !== lastPct) {
          lastPct = pct
          lastReport = now
          onProgress(`${pct}%`)
        }
      }
      callback(null, chunk)
    }
  })
  await pipeline(Readable.fromWeb(res.body as import('node:stream/web').ReadableStream), counter, createWriteStream(dest))
}

/** 解压 tar.gz（系统自带 tar，Windows 10 以上也有） */
async function extractTarGz(archive: string, dest: string): Promise<void> {
  mkdirSync(dest, { recursive: true })
  await new Promise<void>((resolve, reject) => {
    const child = spawn('tar', ['-xzf', archive, '-C', dest])
    child.on('error', reject)
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`解压失败，退出码 ${code}`))))
  })
}

/** 确保运行时就绪：PHP + WordPress 源码 + SQLite 插件，缺哪个补哪个 */
export async function ensureRuntime(onProgress: (text: string) => void): Promise<void> {
  const dir = runtimeDir()
  if (!existsSync(phpBin())) {
    const asset = phpAsset()
    if (!asset) throw new Error(`本地预览暂不支持这个系统（${platform()} ${arch()}）`)
    onProgress('下载 PHP 运行时（约 9MB，只需一次）')
    const archive = join(dir, asset.file)
    await download(asset.url, archive, (pct) => onProgress(`下载 PHP 运行时 ${pct}`))
    if (asset.kind === 'zip') {
      mkdirSync(join(dir, 'php'), { recursive: true })
      new AdmZip(archive).extractAllTo(join(dir, 'php'), true)
    } else {
      await extractTarGz(archive, join(dir, 'php'))
    }
  }
  const wpSrc = join(dir, 'wordpress')
  if (!existsSync(join(wpSrc, 'wp-includes', 'version.php'))) {
    onProgress('下载 WordPress（约 41MB，只需一次）')
    const archive = join(dir, 'wordpress.tar.gz')
    await download(`https://wordpress.org/wordpress-${WP_VERSION}.tar.gz`, archive, (pct) => onProgress(`下载 WordPress ${pct}`))
    await extractTarGz(archive, dir)
  }
  const pluginZip = join(dir, 'sqlite.zip')
  if (!existsSync(pluginZip)) {
    onProgress('下载 SQLite 数据库插件')
    await download('https://downloads.wordpress.org/plugin/sqlite-database-integration.latest-stable.zip', pluginZip, () => {})
  }
}

/** 由模板 id 得出固定端口（8291–8499），同一模板每次都是同一个端口 */
export function portFor(templateId: string): number {
  let hash = 0
  for (const char of templateId) hash = (hash * 33 + char.charCodeAt(0)) % 209
  return 8291 + hash
}

/** 预览站点的 wp-config.php（SQLite，不需要 MySQL） */
function wpConfig(port: number): string {
  const salt = 'worldpress-local-preview'
  return `<?php
define('DB_NAME', 'wp');
define('DB_USER', 'wp');
define('DB_PASSWORD', 'wp');
define('DB_HOST', 'localhost');
define('DB_CHARSET', 'utf8');
define('DB_COLLATE', '');
define('DB_ENGINE', 'sqlite');
define('AUTH_KEY', '${salt}');
define('SECURE_AUTH_KEY', '${salt}');
define('LOGGED_IN_KEY', '${salt}');
define('NONCE_KEY', '${salt}');
define('AUTH_SALT', '${salt}');
define('SECURE_AUTH_SALT', '${salt}');
define('LOGGED_IN_SALT', '${salt}');
define('NONCE_SALT', '${salt}');
\$table_prefix = 'wp_';
define('WP_DEBUG', false);
define('WP_ENVIRONMENT_TYPE', 'local');
if (!defined('ABSPATH')) define('ABSPATH', __DIR__ . '/');
require_once ABSPATH . 'wp-settings.php';
`
}

/**
 * 复制目录：用 fs.promises.cp（异步逐个复制），不能用 cpSync——
 * WordPress 有几千个文件，同步复制会把主进程卡住十几秒，界面就「未响应」。
 */
async function copyDir(from: string, to: string): Promise<void> {
  mkdirSync(to, { recursive: true })
  await cp(from, to, { recursive: true, force: true })
}

/** 准备某套模板的预览站点目录（已存在则直接复用，改动都留着） */
export async function prepareSite(templateId: string, port: number): Promise<string> {
  const dir = previewSiteDir(templateId)
  if (existsSync(join(dir, 'wp-config.php'))) return dir
  await copyDir(join(runtimeDir(), 'wordpress'), dir)
  // SQLite 插件 + db.php drop-in
  // 只解 sqlite 插件（几十个文件），体积很小
  const zip = new AdmZip(join(runtimeDir(), 'sqlite.zip'))
  zip.extractAllTo(join(dir, 'wp-content', 'plugins'), true)
  const dropin = readFileSync(join(dir, 'wp-content', 'plugins', 'sqlite-database-integration', 'db.copy'), 'utf8')
  writeFileSync(join(dir, 'wp-content', 'db.php'), dropin)
  writeFileSync(join(dir, 'wp-config.php'), wpConfig(port))
  return dir
}

/** 用 PHP 跑一条 wp-cli 命令（装主题、建页面都走这里） */
export async function runWpCli(siteDir: string, args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  const phar = join(runtimeDir(), 'wp-cli.phar')
  if (!existsSync(phar)) {
    const res = await fetch('https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar')
    if (!res.ok || !res.body) throw new Error('下载 wp-cli 失败')
    await pipeline(Readable.fromWeb(res.body as import('node:stream/web').ReadableStream), createWriteStream(phar))
  }
  return new Promise((resolve) => {
    const child = spawn(phpBin(), [phar, `--path=${siteDir}`, ...args], { cwd: siteDir })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk: Buffer) => { stdout += chunk.toString() })
    child.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString() })
    child.on('exit', (code) => resolve({ code: code ?? 1, stdout, stderr }))
    child.on('error', (error) => resolve({ code: 1, stdout, stderr: error.message }))
  })
}

/** 启动（或复用）某套模板的预览服务器，返回访问地址 */
export async function startPreviewServer(templateId: string): Promise<{ port: number; url: string }> {
  const existing = processes.get(templateId)
  if (existing && existing.child.exitCode === null) {
    return { port: existing.port, url: `http://127.0.0.1:${existing.port}` }
  }
  const port = portFor(templateId)
  const dir = previewSiteDir(templateId)
  const child = spawn(phpBin(), ['-S', `127.0.0.1:${port}`, '-t', dir], { cwd: dir })
  child.on('exit', () => {
    if (processes.get(templateId)?.child === child) processes.delete(templateId)
  })
  processes.set(templateId, { templateId, port, child })
  // 给内置服务器一点启动时间
  await new Promise((resolve) => setTimeout(resolve, 600))
  return { port, url: `http://127.0.0.1:${port}` }
}

/** 停掉某套模板的预览 */
export function stopPreviewServer(templateId: string): void {
  const existing = processes.get(templateId)
  if (!existing) return
  existing.child.kill()
  processes.delete(templateId)
}

/** 某个模板的预览服务器是否在跑 */
export function isPreviewRunning(templateId: string): boolean {
  const proc = processes.get(templateId)
  return Boolean(proc && proc.child.exitCode === null)
}

/** 应用启动时把已经装好的预览站点拉起来（重启后不用重新点预览也能访问） */
export async function resumeInstalledPreviews(): Promise<void> {
  const dir = previewSitesDir()
  if (!existsSync(dir)) return
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && previewInstalled(entry.name)) {
      try {
        await startPreviewServer(entry.name)
      } catch {
        // 单个站点起不来不影响应用启动
      }
    }
  }
}

/** 应用退出时停掉全部预览 */
export function stopAllPreviews(): void {
  for (const proc of processes.values()) proc.child.kill()
  processes.clear()
}

/** 删掉某套模板的本地预览站点（改动会丢，下次重新装） */
export function removePreviewSite(templateId: string): void {
  stopPreviewServer(templateId)
  rmSync(previewSiteDir(templateId), { recursive: true, force: true })
}

/** 用系统浏览器打开预览地址 */
export async function openPreview(url: string): Promise<void> {
  await shell.openExternal(url)
}

/** 预览站点是否已经完整装好（装完主题、插件、页面后才写标记文件） */
export function previewInstalled(templateId: string): boolean {
  return existsSync(join(previewSiteDir(templateId), '.worldpress-ready'))
}

/** 装完后写标记：上次半路失败的话，下次会跳过 WordPress 内核安装继续补装 */
export function markPreviewReady(templateId: string): void {
  writeFileSync(join(previewSiteDir(templateId), '.worldpress-ready'), new Date().toISOString())
}

/** WordPress 内核是否已装过（看数据库文件在不在） */
export function previewCoreInstalled(templateId: string): boolean {
  return existsSync(join(previewSiteDir(templateId), 'wp-content', 'database', '.ht.sqlite'))
}
