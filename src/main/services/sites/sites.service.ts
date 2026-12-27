/**
 * 站点服务：站点 CRUD、连接测试、健康检查、演示站点。
 * 密钥只存 secrets 表（site.<id>.app_password 等），这里只判 hasAppPassword。
 */
import { getSecret, setSecret } from '../db/repositories/secrets.repo'
import {
  createSite,
  getSite,
  listSites,
  patchSite,
  removeSite,
  updateSite
} from '../db/repositories/sites.repo'
import { addAudit } from '../db/repositories/audit.repo'
import { checkConnection } from './connection-check'
import { DEMO_SITE_ID, demoStore } from '../demo/demo-store'
import type { ConnectionCheck, SiteHealth, SiteInput, SiteRecord } from '@shared/types'

export { patchSite } from '../db/repositories/sites.repo'

/** 站点列表 */
export function listSitesSafe(): SiteRecord[] {
  return listSites()
}

/** 取站点，不存在抛错 */
export function requireSite(id: string): SiteRecord {
  const site = getSite(id)
  if (!site) throw new Error('站点不存在')
  return site
}

/** 新建站点（状态 new，等用户点「一键装站」） */
export function createSiteRecord(input: SiteInput): SiteRecord {
  if (!input.name.trim()) throw new Error('请填写站点名称')
  const site = createSite({ ...input, name: input.name.trim() })
  addAudit({ siteId: site.id, siteName: site.name, action: 'site.create', summary: `新建站点「${site.name}」` })
  return site
}

/** 修改站点基础信息 */
export function updateSiteRecord(input: SiteInput): SiteRecord {
  if (!input.id) throw new Error('缺少站点 ID')
  const site = updateSite(input)
  addAudit({ siteId: site.id, siteName: site.name, action: 'site.update', summary: `修改站点「${site.name}」` })
  return site
}

/** 删除站点 */
export function removeSiteRecord(id: string): void {
  const site = getSite(id)
  removeSite(id)
  if (site) addAudit({ siteId: site.id, siteName: site.name, action: 'site.remove', summary: `删除站点「${site.name}」` })
}

/** 测试 SSH 连接（同步等待结果，最多 40 秒） */
export async function testConnection(credentialId: string): Promise<ConnectionCheck> {
  return checkConnection(credentialId)
}

/** 创建一个演示站点（不连服务器，只用于体验界面；只能有一个） */
export function createDemoSite(name = '演示站点'): SiteRecord {
  const existing = getSite(DEMO_SITE_ID)
  if (existing) {
    patchSite(DEMO_SITE_ID, { name, is_demo: true, status: 'demo', stack: 'demo', url: 'demo://worldpress' })
    return requireSite(DEMO_SITE_ID)
  }
  demoStore.listPosts('post')
  const site = createSite({ id: DEMO_SITE_ID, name, domain: '', stack: 'demo' })
  patchSite(DEMO_SITE_ID, {
    is_demo: true,
    status: 'demo',
    stack: 'demo',
    url: 'demo://worldpress',
    wp_version: '6.7（演示）',
    php_version: '8.3（演示）',
    wp_path: '/var/www/demo',
    wp_user: 'admin'
  })
  return requireSite(site.id)
}

/** 保存站点的 WordPress 应用密码（安装流程拿到后调用） */
export function saveSiteAppPassword(siteId: string, appPassword: string): void {
  setSecret(`site.${siteId}.app_password`, appPassword)
}

/** 读取站点的 WordPress 应用密码（没有返回 null） */
export function getSiteAppPassword(siteId: string): string | null {
  return getSecret(`site.${siteId}.app_password`)
}

/** 保存 WooCommerce REST 密钥 */
export function saveSiteWooKeys(siteId: string, consumerKey: string, consumerSecret: string): void {
  setSecret(`site.${siteId}.woo_key`, consumerKey)
  setSecret(`site.${siteId}.woo_secret`, consumerSecret)
}

/** 站点健康检查：演示站点直接给演示结果；真实站点 ping 一下 REST 接口 */
export async function checkSite(siteId: string): Promise<SiteHealth> {
  const site = requireSite(siteId)
  const checkedAt = new Date().toISOString()

  if (site.isDemo) {
    const health: SiteHealth = {
      ok: true,
      checkedAt,
      wpVersion: '6.7（演示）',
      phpVersion: '8.3（演示）',
      https: true,
      sslExpiresAt: null,
      notes: ['演示站点：数据来自本地，不连服务器']
    }
    patchSite(siteId, { health_json: health, last_checked_at: checkedAt })
    return health
  }

  if (!site.url) {
    const health: SiteHealth = { ok: false, checkedAt, notes: ['站点没有配置域名或地址'] }
    patchSite(siteId, { health_json: health, last_checked_at: checkedAt })
    return health
  }

  const notes: string[] = []
  let ok = false
  try {
    const res = await fetch(`${site.url.replace(/\/$/, '')}/wp-json/`, {
      signal: AbortSignal.timeout(10_000)
    })
    ok = res.ok
    if (!res.ok) notes.push(`REST 接口返回 HTTP ${res.status}`)
  } catch (error) {
    notes.push(`访问失败：${error instanceof Error ? error.message : String(error)}`)
  }

  const health: SiteHealth = {
    ok,
    checkedAt,
    wpVersion: site.wpVersion ?? undefined,
    phpVersion: site.phpVersion ?? undefined,
    https: site.url.startsWith('https://'),
    sslExpiresAt: site.sslExpiresAt,
    notes
  }
  patchSite(siteId, { health_json: health, last_checked_at: checkedAt })
  return health
}
