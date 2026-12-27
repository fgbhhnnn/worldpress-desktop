/**
 * 快照服务：给站点打快照（文件 + 数据库）和回滚（任务 snapshot.create / snapshot.restore）。
 * 演示站点只记录不落盘；真实站点在服务器 /var/backups/worldpress 下打 tar.gz。
 */
import { randomUUID } from 'node:crypto'
import { dirname, basename } from 'node:path'
import { SshSession, targetFromCredential } from '../ssh/ssh-client'
import { requireSite } from '../sites/sites.service'
import { addSnapshot, getSnapshot, listSnapshots, removeSnapshot } from '../db/repositories/snapshots.repo'
import { addAudit } from '../db/repositories/audit.repo'
import type { TaskContext } from '../tasks/task-queue'
import type { SnapshotRecord } from '@shared/types'

/** 远程备份目录 */
const REMOTE_DIR = '/var/backups/worldpress'

/** 某站点的快照列表 */
export function snapshotsForSite(siteId: string): SnapshotRecord[] {
  return listSnapshots(siteId)
}

/** 删除快照记录 */
export function deleteSnapshot(id: string): void {
  removeSnapshot(id)
}

/** 打快照任务：snapshot.create */
export async function createSnapshotTask(ctx: TaskContext, payload: Record<string, unknown>): Promise<SnapshotRecord> {
  const siteId = String(payload.siteId ?? '')
  const label = String(payload.label ?? '').trim() || '手动快照'
  const site = requireSite(siteId)
  ctx.log('info', `给站点「${site.name}」打快照：${label}`)

  if (site.isDemo) {
    ctx.progress(100, '演示站点快照完成')
    return addSnapshot({ siteId, label, kind: 'full', remotePath: null })
  }
  if (!site.wpPath) throw new Error('站点缺少 WordPress 目录，无法打快照')
  if (!site.credentialId) throw new Error('站点没有服务器凭据')

  const snapId = `snap_${randomUUID().slice(0, 8)}`
  const remotePath = `${REMOTE_DIR}/${snapId}.tar.gz`
  const session = new SshSession(targetFromCredential(site.credentialId))
  await session.connect()
  try {
    const parent = dirname(site.wpPath)
    const base = basename(site.wpPath)
    ctx.progress(20, '打包站点文件')
    await execOrThrow(ctx, session, `mkdir -p ${REMOTE_DIR} && tar czf ${JSON.stringify(remotePath)} -C ${JSON.stringify(parent)} ${JSON.stringify(base)}`)

    // 数据库：能拿到库名就一起 dump，失败不阻塞
    ctx.progress(60, '导出数据库')
    try {
      const wp = `wp --path=${JSON.stringify(site.wpPath)} --allow-root`
      const dbNameOut = await session.exec(`${wp} config get DB_NAME`)
      const dbName = dbNameOut.stdout.trim()
      if (dbName) {
        const dbDump = `${REMOTE_DIR}/${snapId}.sql.gz`
        const dump = await session.exec(`mysqldump --single-transaction ${JSON.stringify(dbName)} | gzip > ${JSON.stringify(dbDump)}`)
        if (dump.code === 0) ctx.log('info', `数据库已导出：${dbDump}`)
        else ctx.log('warn', '数据库导出失败，只保留文件快照')
      }
    } catch (error) {
      ctx.log('warn', `数据库导出跳过：${error instanceof Error ? error.message : String(error)}`)
    }

    ctx.progress(90, '记录快照')
    const record = addSnapshot({ siteId, label, kind: 'files', remotePath })
    addAudit({ siteId, siteName: site.name, action: 'snapshot.create', summary: `创建快照：${label}` })
    ctx.log('info', `快照已保存：${remotePath}`)
    ctx.progress(100, '快照完成')
    return record
  } finally {
    session.close()
  }
}

/** 回滚任务：snapshot.restore */
export async function restoreSnapshotTask(ctx: TaskContext, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const snapshotId = String(payload.snapshotId ?? '')
  const snapshot = getSnapshot(snapshotId)
  if (!snapshot) throw new Error('快照不存在')
  const site = requireSite(snapshot.siteId)
  ctx.log('info', `把站点「${site.name}」回滚到快照「${snapshot.label}」`)

  if (site.isDemo || !snapshot.remotePath) {
    ctx.log('warn', '演示快照没有实体文件，跳过回滚')
    ctx.progress(100, '完成')
    return { restored: true, demo: true }
  }
  if (!site.wpPath || !site.credentialId) throw new Error('站点缺少目录或凭据')
  const session = new SshSession(targetFromCredential(site.credentialId))
  await session.connect()
  try {
    ctx.progress(30, '解包文件快照')
    await execOrThrow(ctx, session, `tar xzf ${JSON.stringify(snapshot.remotePath)} -C ${JSON.stringify(dirname(site.wpPath))}`)
    ctx.progress(100, '回滚完成')
    addAudit({ siteId: site.id, siteName: site.name, action: 'snapshot.restore', summary: `回滚到快照：${snapshot.label}` })
    return { restored: true }
  } finally {
    session.close()
  }
}

/** 执行命令，失败抛错 */
async function execOrThrow(ctx: TaskContext, session: SshSession, command: string): Promise<void> {
  const result = await session.exec(command, { timeoutMs: 10 * 60_000 })
  if (result.code !== 0) {
    const tail = (result.stderr || result.stdout).trim().split('\n').slice(-2).join(' | ')
    throw new Error(`快照命令失败：${tail || `退出码 ${result.code}`}`)
  }
  ctx.log('info', 'ok')
}
