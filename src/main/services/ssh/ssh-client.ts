/**
 * SSH 连接封装（基于 ssh2）。
 * - 凭据通过 credentials.repo + secrets.repo 读取，密码/私钥只在内存里用，不打印
 * - SshSession 可复用一条连接连续执行命令、上传内容
 * - exec 支持 sudo（用户名不是 root 时用 sudo -S，把密码走 stdin，不写进命令行）
 */
import { Client, type ClientChannel, type SFTPWrapper } from 'ssh2'
import { getCredential } from '../db/repositories/credentials.repo'
import { getSecret } from '../db/repositories/secrets.repo'

/** 连接目标（从凭据解出来的明文信息，只活在内存里） */
export interface SshTarget {
  host: string
  port: number
  username: string
  password?: string
  privateKey?: string
}

/** 命令执行结果 */
export interface ExecResult {
  code: number | null
  stdout: string
  stderr: string
}

/** 默认命令超时（毫秒） */
const DEFAULT_TIMEOUT = 120_000

/** 从本地凭据库组装连接目标 */
export function targetFromCredential(credentialId: string): SshTarget {
  const record = getCredential(credentialId)
  if (!record) throw new Error('服务器凭据不存在')
  const secret = getSecret(`cred.${credentialId}`)
  if (!secret) throw new Error('该凭据没有保存密码或私钥，请先编辑凭据补上')
  return {
    host: record.host,
    port: record.port,
    username: record.username,
    ...(record.authType === 'key' ? { privateKey: secret } : { password: secret })
  }
}

/** 把命令包成 sudo 调用：密码走 stdin，不出现在命令行里 */
function sudoCommand(command: string): string {
  return `sudo -S -p '' bash -lc ${JSON.stringify(command)}`
}

/** 一条可复用的 SSH 会话 */
export class SshSession {
  private conn: Client | null = null

  constructor(private readonly target: SshTarget) {}

  /** 建立连接（失败抛出带中文说明的 Error） */
  connect(timeoutMs = 15_000): Promise<void> {
    return new Promise((resolve, reject) => {
      const conn = new Client()
      const timer = setTimeout(() => {
        conn.end()
        reject(new Error('连接超时，请检查地址、端口和防火墙'))
      }, timeoutMs)

      conn.once('ready', () => {
        clearTimeout(timer)
        this.conn = conn
        resolve()
      })
      conn.once('error', (error) => {
        clearTimeout(timer)
        const detail = error.message || String(error)
        if (/authentication/i.test(detail)) reject(new Error('SSH 认证失败：用户名、密码或私钥不对'))
        else if (/ECONNREFUSED/i.test(detail)) reject(new Error('连接被拒绝：端口没开或服务没启动'))
        else if (/ENOTFOUND|EAI_AGAIN/i.test(detail)) reject(new Error('找不到主机：请检查 IP 或域名'))
        else reject(new Error(`SSH 连接失败：${detail}`))
      })
      conn.connect({
        host: this.target.host,
        port: this.target.port,
        username: this.target.username,
        ...(this.target.password ? { password: this.target.password } : {}),
        ...(this.target.privateKey ? { privateKey: this.target.privateKey } : {}),
        readyTimeout: timeoutMs,
        // 主机指纹不稳定时也允许首次连接（正式版会记指纹并告警变化）
        algorithms: undefined
      })
    })
  }

  /** 执行一条命令；sudo=true 时自动用 sudo（root 用户跳过） */
  exec(command: string, options: { sudo?: boolean; timeoutMs?: number; stdin?: string } = {}): Promise<ExecResult> {
    const conn = this.conn
    if (!conn) return Promise.reject(new Error('SSH 尚未连接'))
    const useSudo = Boolean(options.sudo) && this.target.username !== 'root'
    const finalCommand = useSudo ? sudoCommand(command) : command
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT

    return new Promise((resolve, reject) => {
      conn.exec(finalCommand, (error, stream) => {
        if (error) {
          reject(new Error(`执行命令失败：${error.message}`))
          return
        }
        this.collect(stream, timeoutMs, (result) => resolve(result))
        // sudo 需要密码时把密码喂到 stdin；必须在 collect 挂好监听之后立刻写
        if (useSudo && this.target.password) stream.write(`${this.target.password}\n`)
        if (options.stdin) stream.write(options.stdin)
        stream.end()
      })
    })
  }

  /** 执行命令并检查退出码，非 0 抛错（带 stderr 最后几行） */
  async execOrThrow(command: string, options: { sudo?: boolean; timeoutMs?: number } = {}): Promise<string> {
    const result = await this.exec(command, options)
    if (result.code !== 0) {
      const tail = (result.stderr || result.stdout).trim().split('\n').slice(-3).join(' | ')
      throw new Error(`命令失败（退出码 ${result.code}）：${tail || command}`)
    }
    return result.stdout
  }

  /** 上传一段文本内容到服务器指定路径（用 SFTP） */
  writeRemoteFile(remotePath: string, content: string): Promise<void> {
    const conn = this.conn
    if (!conn) return Promise.reject(new Error('SSH 尚未连接'))
    return new Promise((resolve, reject) => {
      conn.sftp((error, sftp) => {
        if (error) {
          reject(new Error(`打开 SFTP 失败：${error.message}`))
          return
        }
        const stream = (sftp as SFTPWrapper).createWriteStream(remotePath)
        stream.on('close', () => resolve())
        stream.on('error', (err: Error) => reject(new Error(`写入远程文件失败：${err.message}`)))
        stream.end(content)
      })
    })
  }

  /** 关闭连接 */
  close(): void {
    this.conn?.end()
    this.conn = null
  }

  /** 收集一条命令的 stdout / stderr / 退出码 */
  private collect(
    stream: ClientChannel,
    timeoutMs: number,
    onDone: (result: ExecResult) => void
  ): void {
    let stdout = ''
    let stderr = ''
    let done = false
    let code: number | null = null

    const finish = (): void => {
      if (done) return
      done = true
      clearTimeout(timer)
      onDone({ code, stdout, stderr })
    }
    const timer = setTimeout(() => {
      stream.close()
      finish()
    }, timeoutMs)

    stream.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8')
    })
    stream.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8')
    })
    stream.on('close', () => finish())
    stream.on('exit', (exitCode: number | null) => {
      code = exitCode
    })
  }
}

/** 一次性执行命令（内部建连、执行、断开） */
export async function sshExec(
  credentialId: string,
  command: string,
  options: { sudo?: boolean; timeoutMs?: number } = {}
): Promise<ExecResult> {
  const session = new SshSession(targetFromCredential(credentialId))
  await session.connect()
  try {
    return await session.exec(command, options)
  } finally {
    session.close()
  }
}
