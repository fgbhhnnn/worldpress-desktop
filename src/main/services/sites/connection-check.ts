/**
 * 服务器连接体检：SSH 连上后一次性探测系统、面板、Web 服务和 PHP。
 * 结果给「新建站点」向导展示，也决定后面走哪套安装方案。
 */
import { sshExec } from '../ssh/ssh-client'
import type { ConnectionCheck } from '@shared/types'

/** 探测脚本：每段用 @@段名 分隔，解析时按段取值 */
const PROBE_SCRIPT = [
  'echo "@@OS"',
  'cat /etc/os-release 2>/dev/null | head -8',
  'echo "@@KERNEL"',
  'uname -sr',
  'echo "@@BAOTA"',
  'test -d /www/server/panel && echo yes || echo no',
  'echo "@@ONEPANEL"',
  'test -d /opt/1panel && echo yes || echo no',
  'echo "@@NGINX"',
  'command -v nginx >/dev/null && (nginx -v 2>&1) || echo none',
  'echo "@@PHP"',
  'command -v php >/dev/null && (php -v 2>/dev/null | head -1) || echo none',
  'echo "@@MYSQL"',
  'command -v mysql >/dev/null && echo yes || (command -v mariadb >/dev/null && echo yes || echo no)',
  'echo "@@END"'
].join('\n')

/** 把 @@段名 脚本输出拆成 { 段名: 内容 } */
function parseSections(stdout: string): Record<string, string> {
  const sections: Record<string, string> = {}
  let current = 'HEAD'
  sections[current] = ''
  for (const line of stdout.split('\n')) {
    const match = /^@@(.+)$/.exec(line.trim())
    if (match) {
      current = match[1]
      sections[current] = ''
    } else {
      sections[current] = `${sections[current] ?? ''}${line}\n`
    }
  }
  return sections
}

/** 从 /etc/os-release 里取 PRETTY_NAME 和 ID */
function parseOs(text: string): { pretty: string; id: string } {
  const pretty = /PRETTY_NAME="?([^"\n]+)"?/.exec(text)?.[1]?.trim() ?? ''
  const id = /^ID="?([^"\n]+)"?/m.exec(text)?.[1]?.trim().toLowerCase() ?? ''
  return { pretty, id }
}

/** 测试一条服务器凭据：返回延迟、系统、面板和已装组件 */
export async function checkConnection(credentialId: string): Promise<ConnectionCheck> {
  const startedAt = Date.now()
  try {
    const result = await sshExec(credentialId, PROBE_SCRIPT, { timeoutMs: 40_000 })
    const latencyMs = Date.now() - startedAt
    if (result.code !== 0 && !result.stdout.includes('@@OS')) {
      return {
        ok: false,
        latencyMs,
        message: `连接上了但探测失败：${(result.stderr || '').slice(-120) || '未知错误'}`
      }
    }
    const sections = parseSections(result.stdout)
    const os = parseOs(sections.OS ?? '')
    const panel: ConnectionCheck['panel'] = sections.BAOTA?.includes('yes')
      ? 'baota'
      : sections.ONEPANEL?.includes('yes')
        ? '1panel'
        : 'none'
    const php = (sections.PHP ?? '').trim()
    const webServer = (sections.NGINX ?? '').trim()
    const hasMysql = sections.MYSQL?.includes('yes') ?? false

    const parts: string[] = []
    parts.push(os.pretty || '未知系统')
    parts.push(panel === 'baota' ? '宝塔面板' : panel === '1panel' ? '1Panel 面板' : '无面板')
    parts.push(webServer && webServer !== 'none' ? '已有 Nginx' : '未装 Web 服务')
    if (php && php !== 'none') parts.push(php.split('\n')[0].slice(0, 40))
    if (hasMysql) parts.push('已有 MySQL')

    return {
      ok: true,
      latencyMs,
      os: os.pretty || undefined,
      kernel: (sections.KERNEL ?? '').trim() || undefined,
      panel,
      webServer: webServer === 'none' ? undefined : webServer.split('\n')[0],
      php: php === 'none' ? undefined : php.split('\n')[0],
      message: `连接成功：${parts.join(' · ')}`
    }
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      message: error instanceof Error ? error.message : String(error)
    }
  }
}
