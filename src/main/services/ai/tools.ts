/**
 * AI 可用的工具集（OpenAI function calling 格式）。
 * 原则：只给「受控」的读写能力；破坏性动作不在工具里直接做，交给任务队列/用户确认。
 */
import { checkSite, requireSite, listSitesSafe } from '../sites/sites.service'
import { listPosts, savePost } from '../wp/content.service'
import { listProducts, saveProduct } from '../wp/woo.service'
import { listTemplates } from '../db/repositories/templates.repo'
import { taskQueue } from '../tasks/task-queue'
import { localTools, localToolsEnabled } from './local-tools'

/** 一个 AI 工具定义 */
export interface AiTool {
  name: string
  description: string
  /** JSON Schema（type: object） */
  parameters: Record<string, unknown>
  run(args: Record<string, unknown>): Promise<unknown>
}

/** 安全取字符串参数 */
function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/** 安全取数字参数 */
function num(value: unknown): number {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN
  return Number.isFinite(n) ? n : 0
}

/** 工具执行结果（给界面和模型看的摘要） */
export interface AiToolOutcome {
  ok: boolean
  summary: string
  /** 喂回给模型的 JSON 结果（会截断） */
  result: unknown
}

/** 注册给 AI 的全部工具 */
export const AI_TOOLS: AiTool[] = [
  {
    name: 'list_sites',
    description: '列出当前所有站点：id、名称、域名、状态、是否演示站点',
    parameters: { type: 'object', properties: {} },
    run: async () =>
      listSitesSafe().map((site) => ({
        id: site.id,
        name: site.name,
        domain: site.domain,
        status: site.status,
        stack: site.stack,
        isDemo: site.isDemo,
        wpVersion: site.wpVersion
      }))
  },
  {
    name: 'check_site_health',
    description: '检查一个站点的健康状况（是否可访问、HTTPS 等）',
    parameters: {
      type: 'object',
      properties: { siteId: { type: 'string', description: '站点 id' } },
      required: ['siteId']
    },
    run: async (args) => checkSite(str(args.siteId))
  },
  {
    name: 'list_content',
    description: '列出站点的文章或页面（最多 30 条）',
    parameters: {
      type: 'object',
      properties: {
        siteId: { type: 'string' },
        type: { type: 'string', enum: ['post', 'page'], description: 'post=文章，page=页面' }
      },
      required: ['siteId']
    },
    run: async (args) => {
      const type = str(args.type) === 'page' ? 'page' : 'post'
      const items = await listPosts(str(args.siteId), type)
      return items.slice(0, 30).map((item) => ({ id: item.id, title: item.title, status: item.status, date: item.date }))
    }
  },
  {
    name: 'create_draft',
    description: '在站点里新建一篇草稿（文章或页面），用户确认后再去发布',
    parameters: {
      type: 'object',
      properties: {
        siteId: { type: 'string' },
        type: { type: 'string', enum: ['post', 'page'] },
        title: { type: 'string' },
        content: { type: 'string', description: 'HTML 正文' }
      },
      required: ['siteId', 'title', 'content']
    },
    run: async (args) => {
      const type = str(args.type) === 'page' ? 'page' : 'post'
      const saved = await savePost(str(args.siteId), {
        type,
        title: str(args.title) || '未命名草稿',
        content: str(args.content),
        status: 'draft'
      })
      return { id: saved.id, type: saved.type, title: saved.title, status: saved.status }
    }
  },
  {
    name: 'list_products',
    description: '列出站点的商品（WooCommerce，最多 30 条）',
    parameters: {
      type: 'object',
      properties: { siteId: { type: 'string' } },
      required: ['siteId']
    },
    run: async (args) => {
      const items = await listProducts(str(args.siteId))
      return items.slice(0, 30).map((item) => ({
        id: item.id,
        name: item.name,
        sku: item.sku,
        price: item.price,
        stockQuantity: item.stockQuantity,
        status: item.status
      }))
    }
  },
  {
    name: 'update_product_price',
    description: '修改一个商品的价格',
    parameters: {
      type: 'object',
      properties: {
        siteId: { type: 'string' },
        productId: { type: 'number' },
        price: { type: 'string', description: '新价格，如 39.00' }
      },
      required: ['siteId', 'productId', 'price']
    },
    run: async (args) => {
      const siteId = str(args.siteId)
      const productId = num(args.productId)
      const items = await listProducts(siteId)
      const found = items.find((item) => item.id === productId)
      if (!found) throw new Error(`没有找到 id=${productId} 的商品`)
      const saved = await saveProduct(siteId, {
        id: found.id,
        name: found.name,
        sku: found.sku,
        price: str(args.price)
      })
      return { id: saved.id, name: saved.name, price: saved.price }
    }
  },
  {
    name: 'list_templates',
    description: '列出模板库里的站点模板',
    parameters: { type: 'object', properties: {} },
    run: async () => listTemplates().map((tpl) => ({ id: tpl.id, name: tpl.name, category: tpl.category, theme: tpl.theme }))
  },
  {
    name: 'create_snapshot',
    description: '给站点创建一个快照（备份），返回任务 id',
    parameters: {
      type: 'object',
      properties: {
        siteId: { type: 'string' },
        label: { type: 'string', description: '快照备注' }
      },
      required: ['siteId']
    },
    run: async (args) => {
      const site = requireSite(str(args.siteId))
      const label = str(args.label) || 'AI 创建的快照'
      const task = taskQueue.create({
        kind: 'snapshot.create',
        title: `快照：${site.name}`,
        payload: { siteId: site.id, label }
      })
      return { taskId: task.id, label }
    }
  },
  {
    name: 'run_system_check',
    description: '运行一次系统自检（数据库、加密、API 配置、凭据），返回任务 id',
    parameters: { type: 'object', properties: {} },
    run: async () => {
      const task = taskQueue.create({ kind: 'system.check', title: '系统自检' })
      return { taskId: task.id }
    }
  }
]

/** 当前生效的工具：本地工具只在开关打开时加入 */
export function activeTools(): AiTool[] {
  return localToolsEnabled() ? [...AI_TOOLS, ...localTools()] : AI_TOOLS
}

/** 转成 OpenAI tools 数组（提供给 chat/completions） */
export function toOpenAiTools(): Array<Record<string, unknown>> {
  return activeTools().map((tool) => ({
    type: 'function',
    function: { name: tool.name, description: tool.description, parameters: tool.parameters }
  }))
}

/** 执行一个工具：解析 JSON 参数、找工具、兜住错误 */
export async function runAiTool(name: string, argsJson: string): Promise<AiToolOutcome> {
  const tool = activeTools().find((item) => item.name === name)
  if (!tool) return { ok: false, summary: `没有这个工具：${name}`, result: { error: `未知工具 ${name}` } }
  try {
    const args = argsJson ? (JSON.parse(argsJson) as Record<string, unknown>) : {}
    const result = await tool.run(args)
    const summary = summarize(name, result)
    return { ok: true, summary, result }
  } catch (error) {
    return {
      ok: false,
      summary: error instanceof Error ? error.message : String(error),
      result: { error: error instanceof Error ? error.message : String(error) }
    }
  }
}

/** 给每个工具生成一句人话摘要（界面上的工具卡片） */
function summarize(name: string, result: unknown): string {
  if (Array.isArray(result)) {
    if (name === 'list_sites') return `查到 ${result.length} 个站点`
    if (name === 'list_products') return `查到 ${result.length} 个商品`
    if (name === 'list_content') return `查到 ${result.length} 条内容`
    if (name === 'list_templates') return `模板库 ${result.length} 个模板`
    return `返回 ${result.length} 条`
  }
  if (name === 'check_site_health') {
    const health = result as { ok?: boolean }
    return health?.ok ? '站点可访问，状态正常' : '站点检查未通过'
  }
  if (name === 'create_draft') {
    const saved = result as { id?: number; title?: string }
    return `已建草稿 #${saved.id}：${saved.title}`
  }
  if (name === 'update_product_price') {
    const saved = result as { name?: string; price?: string }
    return `「${saved.name}」改价为 ${saved.price}`
  }
  if (name === 'create_snapshot') return '已提交快照任务'
  if (name === 'run_system_check') return '已提交系统自检任务'
  if (name === 'list_local_dir') return Array.isArray(result) ? `目录里 ${result.length} 项` : '已列出目录'
  if (name === 'read_local_file') return `已读取 ${(result as { path?: string }).path ?? '文件'}`
  if (name === 'write_local_file') return `已写入 ${(result as { path?: string }).path ?? '文件'}`
  if (name === 'run_local_command') {
    const r = result as { ok?: boolean; exitCode?: number }
    return r?.ok ? '命令已执行' : `命令失败（退出码 ${r?.exitCode ?? 1}）`
  }
  if (name === 'list_local_previews') return Array.isArray(result) ? `本机 ${result.length} 个预览站点` : '已查预览站点'
  return '已完成'
}
