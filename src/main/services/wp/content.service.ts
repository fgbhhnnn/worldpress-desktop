/**
 * 内容服务（文章 / 页面）：演示站点走本地演示数据，真实站点走 WordPress REST。
 */
import { requireSite } from '../sites/sites.service'
import { demoStore } from '../demo/demo-store'
import { wpAuthForSite, wpRequest } from './wp-rest'
import type { WpPostDetail, WpPostInput, WpPostSummary } from '@shared/types'

/** 类型 → REST 资源名 */
function restBase(type: 'post' | 'page'): string {
  return type === 'page' ? 'pages' : 'posts'
}

/** 从 REST 返回的标题对象里取纯文本 */
function pickText(value: unknown): string {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object') {
    const obj = value as { raw?: string; rendered?: string }
    return obj.raw ?? obj.rendered ?? ''
  }
  return ''
}

/** 把 REST 返回的对象转成列表项 */
function mapSummary(item: Record<string, unknown>, type: 'post' | 'page'): WpPostSummary {
  return {
    id: Number(item.id),
    type,
    title: pickText(item.title),
    status: String(item.status ?? ''),
    date: String(item.date ?? ''),
    link: String(item.link ?? '')
  }
}

/** 列表：文章或页面（最多 50 条，含草稿） */
export async function listPosts(siteId: string, type: 'post' | 'page'): Promise<WpPostSummary[]> {
  const site = requireSite(siteId)
  if (site.isDemo) return demoStore.listPosts(type)

  const auth = wpAuthForSite(site)
  const items = await wpRequest<Array<Record<string, unknown>>>(
    auth,
    `/wp-json/wp/v2/${restBase(type)}`,
    { query: 'per_page=50&status=any&context=edit&_fields=id,title,status,date,link' }
  )
  return items.map((item) => mapSummary(item, type))
}

/** 详情（带正文） */
export async function getPost(siteId: string, id: number, type: 'post' | 'page'): Promise<WpPostDetail> {
  const site = requireSite(siteId)
  if (site.isDemo) return demoStore.getPost(type, id)

  const auth = wpAuthForSite(site)
  const item = await wpRequest<Record<string, unknown>>(
    auth,
    `/wp-json/wp/v2/${restBase(type)}/${id}`,
    { query: 'context=edit' }
  )
  return {
    ...mapSummary(item, type),
    content: pickText(item.content),
    excerpt: pickText(item.excerpt)
  }
}

/** 新建或保存文章 / 页面，返回最新详情 */
export async function savePost(siteId: string, input: WpPostInput): Promise<WpPostDetail> {
  const site = requireSite(siteId)
  if (site.isDemo) return demoStore.savePost(input)

  if (!input.title.trim()) throw new Error('请填写标题')
  const auth = wpAuthForSite(site)
  const base = `/wp-json/wp/v2/${restBase(input.type)}`
  const body = { title: input.title, content: input.content, status: input.status }
  const item = input.id
    ? await wpRequest<Record<string, unknown>>(auth, `${base}/${input.id}`, { method: 'POST', body, query: 'context=edit' })
    : await wpRequest<Record<string, unknown>>(auth, base, { method: 'POST', body, query: 'context=edit' })

  return {
    ...mapSummary(item, input.type),
    content: pickText(item.content),
    excerpt: pickText(item.excerpt)
  }
}

/** 删除文章 / 页面（进回收站） */
export async function removePost(siteId: string, id: number, type: 'post' | 'page'): Promise<void> {
  const site = requireSite(siteId)
  if (site.isDemo) {
    demoStore.removePost(type, id)
    return
  }
  const auth = wpAuthForSite(site)
  await wpRequest(auth, `/wp-json/wp/v2/${restBase(type)}/${id}`, { method: 'DELETE', query: 'force=true' })
}
