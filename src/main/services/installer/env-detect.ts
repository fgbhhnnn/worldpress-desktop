/**
 * 服务器环境探测（装站前用）：系统、包管理器、面板。
 * detectEnv 复用 connection-check 的探测思路，但对象是已经连上的 SshSession。
 */
import type { SshSession } from '../ssh/ssh-client'

/** 探测结果 */
export interface ServerEnv {
  /** 发行版 id，如 ubuntu / debian / rocky / almalinux */
  os: string
  osPretty: string
  pkg: 'apt' | 'dnf' | null
  panel: 'none' | 'baota' | '1panel'
  kernel: string
  /** 服务器上是否已有 php */
  php?: string
}

/** 探测脚本（各段用 @@ 分隔） */
const ENV_SCRIPT = [
  'echo "@@OS"', 'cat /etc/os-release 2>/dev/null | head -8',
  'echo "@@PKG"', 'command -v apt-get >/dev/null && echo apt || (command -v dnf >/dev/null && echo dnf || echo none)',
  'echo "@@BAOTA"', 'test -d /www/server/panel && echo yes || echo no',
  'echo "@@1PANEL"', 'test -d /opt/1panel && echo yes || echo no',
  'echo "@@KERNEL"', 'uname -sr',
  'echo "@@PHP"', 'command -v php >/dev/null && php -v 2>/dev/null | head -1 || echo none',
  'echo "@@END"'
].join('\n')

/** 解析 @@ 段 */
function parseSections(stdout: string): Record<string, string> {
  const out: Record<string, string> = {}
  let current = 'HEAD'
  out[current] = ''
  for (const line of stdout.split('\n')) {
    const match = /^@@(.+)$/.exec(line.trim())
    if (match) {
      current = match[1]
      out[current] = ''
    } else {
      out[current] = `${out[current] ?? ''}${line}\n`
    }
  }
  return out
}

/** 探测服务器环境 */
export async function detectEnv(session: SshSession): Promise<ServerEnv> {
  const result = await session.exec(ENV_SCRIPT, { timeoutMs: 30_000 })
  const s = parseSections(result.stdout)
  const osText = s.OS ?? ''
  const id = /^ID="?([^"\n]+)"?/m.exec(osText)?.[1]?.trim().toLowerCase() ?? ''
  const pretty = /PRETTY_NAME="?([^"\n]+)"?/.exec(osText)?.[1]?.trim() ?? ''
  const pkgRaw = (s.PKG ?? '').trim()
  const pkg: ServerEnv['pkg'] = pkgRaw === 'apt' || pkgRaw === 'dnf' ? pkgRaw : null
  const panel: ServerEnv['panel'] = s.BAOTA?.includes('yes') ? 'baota' : s['1PANEL']?.includes('yes') ? '1panel' : 'none'
  const php = (s.PHP ?? '').trim()

  return {
    os: id,
    osPretty: pretty,
    pkg,
    panel,
    kernel: (s.KERNEL ?? '').trim(),
    php: php === 'none' ? undefined : php
  }
}
