/**
 * 演示站点数据（只用于体验界面，不连服务器）。
 * 存在 userData/demo-site.json；内容 / 商品接口在 site.isDemo 时走这里。
 */
import { app } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { WooProduct, WooProductInput, WpPostDetail, WpPostInput, WpPostSummary } from '@shared/types'

/** 演示站点固定 id */
export const DEMO_SITE_ID = 'site_demo'

/** 演示数据形态 */
interface DemoPost {
  id: number
  type: 'post' | 'page'
  title: string
  status: string
  date: string
  content: string
  excerpt: string
}

interface DemoProduct {
  id: number
  name: string
  sku: string
  price: string
  regularPrice: string
  stockQuantity: number | null
  stockStatus: string
  status: string
  categories: string[]
  description: string
}

interface DemoData {
  posts: DemoPost[]
  products: DemoProduct[]
}

let cache: DemoData | null = null

/** 文件路径 */
function dataFile(): string {
  return join(app.getPath('userData'), 'demo-site.json')
}

/** 首次生成演示数据：两条文章、三张页面、六个商品 */
function seedData(): DemoData {
  const now = Date.now()
  const iso = (daysAgo: number): string => new Date(now - daysAgo * 86_400_000).toISOString()
  return {
    posts: [
      {
        id: 11,
        type: 'post',
        title: '如何挑选合适的狗绳：一份实用指南',
        status: 'publish',
        date: iso(2),
        content: '<p>材质、宽度、扣具是挑狗绳的三个关键。本文用三分钟讲清楚适合中大型犬的配置。</p>',
        excerpt: '材质、宽度、扣具是挑狗绳的三个关键。'
      },
      {
        id: 12,
        type: 'post',
        title: '2026 年宠物用品外贸趋势观察',
        status: 'draft',
        date: iso(1),
        content: '<p>欧美市场对环保材质和可定制包装的需求在增长，本文整理了几个值得关注的方向。</p>',
        excerpt: '欧美市场对环保材质和可定制包装的需求在增长。'
      },
      {
        id: 13,
        type: 'page',
        title: '首页',
        status: 'publish',
        date: iso(10),
        content: '<p>欢迎来到演示站点。这里是首页，展示产品分类、工厂优势和询盘入口。</p>',
        excerpt: ''
      },
      {
        id: 14,
        type: 'page',
        title: '产品中心',
        status: 'publish',
        date: iso(10),
        content: '<p>狗绳、项圈、牵引绳三大系列，支持 OEM 定制。</p>',
        excerpt: ''
      },
      {
        id: 15,
        type: 'page',
        title: '关于我们',
        status: 'publish',
        date: iso(9),
        content: '<p>我们是一家专注宠物用品的外贸工厂，支持小批量定制。</p>',
        excerpt: ''
      }
    ],
    products: [
      { id: 31, name: '尼龙反光狗绳', sku: 'LEASH-001', price: '39.00', regularPrice: '45.00', stockQuantity: 120, stockStatus: 'instock', status: 'publish', categories: ['狗绳'], description: '1.5 米标准长度，夜间反光。' },
      { id: 32, name: '加厚项圈（L 码）', sku: 'COLLAR-L', price: '29.00', regularPrice: '29.00', stockQuantity: 80, stockStatus: 'instock', status: 'publish', categories: ['项圈'], description: '加厚衬垫，适合中大型犬。' },
      { id: 33, name: '伸缩牵引绳 5 米', sku: 'RETRACT-5', price: '89.00', regularPrice: '99.00', stockQuantity: 30, stockStatus: 'instock', status: 'publish', categories: ['牵引绳'], description: '一键锁定，防滑手柄。' },
      { id: 34, name: '宠物胸背带套装', sku: 'HARNESS-01', price: '59.00', regularPrice: '59.00', stockQuantity: 0, stockStatus: 'outofstock', status: 'publish', categories: ['胸背带'], description: '三件套：胸背带 + 牵引绳 + 拾便袋。' },
      { id: 35, name: '硅胶宠物碗', sku: 'BOWL-01', price: '19.90', regularPrice: '19.90', stockQuantity: 200, stockStatus: 'instock', status: 'draft', categories: ['用品'], description: '可折叠，便携出门。' },
      { id: 36, name: '发光项圈（USB 充电）', sku: 'LIGHT-01', price: '49.00', regularPrice: '49.00', stockQuantity: 60, stockStatus: 'instock', status: 'publish', categories: ['项圈'], description: '三档亮度，夜间遛狗更安全。' }
    ]
  }
}

/** 读取演示数据（首次自动生成并落盘） */
function load(): DemoData {
  if (cache) return cache
  const file = dataFile()
  if (existsSync(file)) {
    try {
      cache = JSON.parse(readFileSync(file, 'utf8')) as DemoData
      return cache
    } catch {
      // 文件损坏就重新生成
    }
  }
  cache = seedData()
  persist()
  return cache
}

/** 落盘 */
function persist(): void {
  if (!cache) return
  try {
    writeFileSync(dataFile(), JSON.stringify(cache, null, 2), 'utf8')
  } catch {
    // 写盘失败不影响演示
  }
}

/** 把演示文章转成统一形态 */
function toPostDetail(post: DemoPost): WpPostDetail {
  return {
    id: post.id,
    type: post.type,
    title: post.title,
    status: post.status,
    date: post.date,
    link: `demo://${post.type}/${post.id}`,
    content: post.content,
    excerpt: post.excerpt
  }
}

/** 演示站点的内容接口 */
export const demoStore = {
  listPosts(type: 'post' | 'page'): WpPostSummary[] {
    const data = load()
    const all = [...data.posts]
    return all
      .filter((post) => post.type === type)
      .map((post) => {
        const detail = toPostDetail(post)
        return {
          id: detail.id,
          type: detail.type,
          title: detail.title,
          status: detail.status,
          date: detail.date,
          link: detail.link
        }
      })
  },

  getPost(type: 'post' | 'page', id: number): WpPostDetail {
    const found = load().posts.find((post) => post.id === id && post.type === type)
    if (!found) throw new Error('演示文章不存在')
    return toPostDetail(found)
  },

  savePost(input: WpPostInput): WpPostDetail {
    const data = load()
    if (input.id) {
      const found = data.posts.find((post) => post.id === input.id)
      if (!found) throw new Error('演示文章不存在')
      found.title = input.title
      found.content = input.content
      found.status = input.status
      persist()
      return toPostDetail(found)
    }
    const maxId = data.posts.reduce((max, post) => Math.max(max, post.id), 100)
    const created: DemoPost = {
      id: maxId + 1,
      type: input.type,
      title: input.title,
      status: input.status,
      date: new Date().toISOString(),
      content: input.content,
      excerpt: ''
    }
    data.posts.push(created)
    persist()
    return toPostDetail(created)
  },

  removePost(type: 'post' | 'page', id: number): void {
    const data = load()
    data.posts = data.posts.filter((post) => !(post.id === id && post.type === type))
    persist()
  },

  listProducts(): WooProduct[] {
    return load().products.map((product) => ({
      id: product.id,
      name: product.name,
      sku: product.sku,
      price: product.price,
      regularPrice: product.regularPrice,
      stockQuantity: product.stockQuantity,
      stockStatus: product.stockStatus,
      status: product.status,
      categories: product.categories,
      permalink: `demo://product/${product.id}`
    }))
  },

  saveProduct(input: WooProductInput): WooProduct {
    const data = load()
    let target: DemoProduct | undefined
    if (input.id) {
      target = data.products.find((product) => product.id === input.id)
      if (!target) throw new Error('演示商品不存在')
    }
    if (!target) {
      const maxId = data.products.reduce((max, product) => Math.max(max, product.id), 100)
      target = {
        id: maxId + 1,
        name: input.name,
        sku: input.sku ?? '',
        price: input.price ?? '0',
        regularPrice: input.price ?? '0',
        stockQuantity: 0,
        stockStatus: 'instock',
        status: input.status ?? 'draft',
        categories: [],
        description: input.description ?? ''
      }
      data.products.push(target)
    }
    target.name = input.name
    if (input.sku !== undefined) target.sku = input.sku
    if (input.price !== undefined) {
      target.price = input.price
      target.regularPrice = input.price
    }
    if (input.status) target.status = input.status
    if (input.description !== undefined) target.description = input.description
    persist()
    const saved = target
    return {
      id: saved.id,
      name: saved.name,
      sku: saved.sku,
      price: saved.price,
      regularPrice: saved.regularPrice,
      stockQuantity: saved.stockQuantity,
      stockStatus: saved.stockStatus,
      status: saved.status,
      categories: saved.categories,
      permalink: `demo://product/${saved.id}`
    }
  },

  removeProduct(id: number): void {
    const data = load()
    data.products = data.products.filter((product) => product.id !== id)
    persist()
  }
}
