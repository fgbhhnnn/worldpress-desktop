/**
 * 商品服务（WooCommerce）：演示站点走本地数据，真实站点走 wc/v3 REST。
 */
import { requireSite } from '../sites/sites.service'
import { demoStore } from '../demo/demo-store'
import { wooAuthForSite, wooRequest } from './wp-rest'
import { csvToObjects } from '@shared/csv'
import type { ImportResult, WooProduct, WooProductInput } from '@shared/types'

/** wc/v3 返回的商品对象（只列出用到的字段） */
interface WooRawProduct {
  id: number
  name: string
  sku?: string
  price?: string
  regular_price?: string
  stock_quantity?: number | null
  stock_status?: string
  status?: string
  permalink?: string
  categories?: Array<{ name?: string }>
}

/** 转成界面用的商品结构 */
function mapProduct(item: WooRawProduct): WooProduct {
  return {
    id: item.id,
    name: item.name ?? '',
    sku: item.sku ?? '',
    price: item.price ?? '',
    regularPrice: item.regular_price ?? '',
    stockQuantity: item.stock_quantity ?? null,
    stockStatus: item.stock_status ?? '',
    status: item.status ?? '',
    categories: (item.categories ?? []).map((category) => category.name ?? '').filter(Boolean),
    permalink: item.permalink ?? ''
  }
}

/** 商品列表（最多 50 条） */
export async function listProducts(siteId: string): Promise<WooProduct[]> {
  const site = requireSite(siteId)
  if (site.isDemo) return demoStore.listProducts()

  const auth = wooAuthForSite(site)
  const items = await wooRequest<WooRawProduct[]>(auth, '/wp-json/wc/v3/products', { query: 'per_page=50' })
  return items.map(mapProduct)
}

/** 新建或保存商品 */
export async function saveProduct(siteId: string, input: WooProductInput): Promise<WooProduct> {
  const site = requireSite(siteId)
  if (site.isDemo) return demoStore.saveProduct(input)

  if (!input.name.trim()) throw new Error('请填写商品名称')
  const auth = wooAuthForSite(site)
  const body: Record<string, unknown> = { name: input.name }
  if (input.sku !== undefined) body.sku = input.sku
  if (input.price !== undefined) body.regular_price = input.price
  if (input.status) body.status = input.status
  if (input.description !== undefined) body.description = input.description

  const item = input.id
    ? await wooRequest<WooRawProduct>(auth, `/wp-json/wc/v3/products/${input.id}`, { method: 'PUT', body })
    : await wooRequest<WooRawProduct>(auth, '/wp-json/wc/v3/products', { method: 'POST', body })
  return mapProduct(item)
}

/** 删除商品（force=true 直接进回收站） */
export async function removeProduct(siteId: string, id: number): Promise<void> {
  const site = requireSite(siteId)
  if (site.isDemo) {
    demoStore.removeProduct(id)
    return
  }
  const auth = wooAuthForSite(site)
  await wooRequest(auth, `/wp-json/wc/v3/products/${id}`, { method: 'DELETE', query: 'force=true' })
}

/** CSV 批量导入商品：表头 name 必填，可带 sku / price / description */
export async function importProductsCsv(siteId: string, csv: string): Promise<ImportResult> {
  const rows = csvToObjects(csv)
  if (rows.length === 0) throw new Error('CSV 里没有数据行')
  if (!('name' in rows[0])) throw new Error('CSV 表头至少要有 name 列')

  const result: ImportResult = { total: rows.length, created: 0, updated: 0, failed: 0, errors: [] }
  const site = requireSite(siteId)
  const existing = site.isDemo ? demoStore.listProducts() : await listProducts(siteId)
  const skuIndex = new Map(existing.filter((p) => p.sku).map((p) => [p.sku, p]))

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]
    const name = (row.name ?? '').trim()
    if (!name) {
      result.failed += 1
      result.errors.push(`第 ${index + 2} 行：缺少 name`)
      continue
    }
    try {
      const match = row.sku ? skuIndex.get(row.sku.trim()) : undefined
      const saved = await saveProduct(siteId, {
        id: match?.id,
        name,
        sku: row.sku?.trim() ?? '',
        price: row.price?.trim() || undefined,
        description: row.description?.trim() || undefined,
        status: 'draft'
      })
      if (match) result.updated += 1
      else {
        result.created += 1
        if (saved.sku) skuIndex.set(saved.sku, saved)
      }
    } catch (error) {
      result.failed += 1
      result.errors.push(`第 ${index + 2} 行：${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return result
}
