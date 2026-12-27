/**
 * 系统自检任务（P0 的验证任务）。
 * 依次检查：数据库、加密通道、第三方 API 配置、凭据解密。
 * 每一步都写日志、报进度，方便在任务中心里看到完整过程。
 */
import { taskQueue, type TaskContext } from '../task-queue'
import { getDb } from '../../db/database'
import { countApiProviders } from '../../db/repositories/api-providers.repo'
import { countCredentials, verifyCredentialSecrets } from '../../db/repositories/credentials.repo'
import { decryptSecret, encryptSecret, isSystemKeychainAvailable } from '../../security/secret-store'

/** 让步骤之间有肉眼可见的间隔（自检不是真耗时） */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 检查是否被取消，取消了就抛错退出（队列会把任务标成 canceled） */
function throwIfCanceled(ctx: TaskContext): void {
  if (ctx.isCanceled()) throw new Error('用户取消')
}

/** 把 system-check 注册进队列 */
export function registerSystemCheckHandler(): void {
  taskQueue.register('system-check', async (ctx) => {
    // 1. 数据库
    ctx.log('info', '检查 SQLite 数据库连接…')
    const ping = getDb().prepare('SELECT 1 AS ok').get() as { ok: number }
    if (ping.ok !== 1) throw new Error('数据库不可用')
    await sleep(250)
    throwIfCanceled(ctx)
    ctx.progress(20, '数据库正常')

    // 2. 加密通道（加解密一个随机串，验证能还原）
    const mode = isSystemKeychainAvailable() ? '系统钥匙串（safeStorage）' : '本地密钥文件（开发兜底）'
    ctx.log('info', `加密方式：${mode}`)
    const sample = `self-check-${Date.now()}`
    if (decryptSecret(encryptSecret(sample)) !== sample) {
      throw new Error('加密通道校验失败')
    }
    await sleep(250)
    throwIfCanceled(ctx)
    ctx.progress(45, '加密通道正常')

    // 3. 第三方 API 配置
    const api = countApiProviders()
    ctx.log('info', `第三方 API 配置：共 ${api.total} 条，启用 ${api.enabled} 条`)
    await sleep(250)
    throwIfCanceled(ctx)
    ctx.progress(65, '第三方配置正常')

    // 4. 服务器凭据解密
    const total = countCredentials()
    const verify = verifyCredentialSecrets()
    ctx.log(
      'info',
      `服务器凭据：${total} 条；解密校验通过 ${verify.ok} 条${verify.bad ? `，失败 ${verify.bad} 条` : ''}`
    )
    if (verify.bad > 0) {
      ctx.log('warn', '有凭据无法解密，建议到「站点」里重新保存密码')
    }
    await sleep(250)
    throwIfCanceled(ctx)
    ctx.progress(100, '自检完成')

    return {
      credentials: total,
      apiProviders: api.total,
      apiEnabled: api.enabled,
      decryptOk: verify.ok,
      decryptBad: verify.bad
    }
  })
}
