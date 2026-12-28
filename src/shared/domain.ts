/**
 * 业务领域类型（站点、内容、商品、模板、模式、AI、额度、审计、快照）。
 * 由 @shared/types 统一 re-export，渲染层与主进程都从这里取类型。
 */

// ---------------------------------------------------------------
// 站点
// ---------------------------------------------------------------

/** 站点状态：新建 → 安装中 → 就绪 / 失败；演示站点单独一个状态 */
export type SiteStatus = 'new' | 'installing' | 'ready' | 'error' | 'demo'

/** 站点栈类型：裸机 LEMP、宝塔、1Panel、已有 WP、演示 */
export type SiteStack = 'lemp' | 'panel-baota' | 'panel-1panel' | 'existing' | 'demo'

/** 站点健康信息（最近一次体检结果） */
export interface SiteHealth {
  ok: boolean
  checkedAt: string
  wpVersion?: string
  phpVersion?: string
  https?: boolean
  sslExpiresAt?: string | null
  notes?: string[]
}

/** 站点记录（sites 表对外形态，不含任何密钥） */
export interface SiteRecord {
  id: string
  name: string
  /** 域名（可空，空则用 IP 访问） */
  domain: string
  /** 站点根地址，如 https://example.com */
  url: string
  credentialId: string | null
  status: SiteStatus
  stack: SiteStack
  /** WordPress 文件目录（服务器上） */
  wpPath: string | null
  /** WordPress 管理员用户名 */
  wpUser: string | null
  wpVersion: string | null
  phpVersion: string | null
  wooEnabled: boolean
  sslExpiresAt: string | null
  health: SiteHealth | null
  notes: string | null
  /** 演示站点：不连服务器，用本地演示数据，只用于体验界面 */
  isDemo: boolean
  /** 是否已保存应用密码（REST 接入用） */
  hasAppPassword: boolean
  createdAt: string
  updatedAt: string
  lastCheckedAt: string | null
}

/** 新建 / 修改站点的入参 */
export interface SiteInput {
  id?: string
  name: string
  domain: string
  credentialId?: string | null
  stack: SiteStack
  notes?: string | null
}

/** 连接测试 / 服务器体检结果 */
export interface ConnectionCheck {
  ok: boolean
  latencyMs: number
  os?: string
  kernel?: string
  panel?: 'none' | 'baota' | '1panel'
  webServer?: string
  php?: string
  message: string
}

// ---------------------------------------------------------------
// 内容（文章 / 页面）
// ---------------------------------------------------------------

/** 一篇文章或页面（列表用，不带正文） */
export interface WpPostSummary {
  id: number
  type: 'post' | 'page'
  title: string
  status: string
  date: string
  link: string
}

/** 文章 / 页面详情（带正文，编辑用） */
export interface WpPostDetail extends WpPostSummary {
  content: string
  excerpt: string
}

/** 新建 / 保存文章页面的入参 */
export interface WpPostInput {
  id?: number
  type: 'post' | 'page'
  title: string
  content: string
  status: string
}

// ---------------------------------------------------------------
// 商品（WooCommerce）
// ---------------------------------------------------------------

/** 商品列表项 */
export interface WooProduct {
  id: number
  name: string
  sku: string
  price: string
  regularPrice: string
  stockQuantity: number | null
  stockStatus: string
  status: string
  categories: string[]
  permalink: string
}

/** 新建 / 修改商品的入参 */
export interface WooProductInput {
  id?: number
  name: string
  sku?: string
  price?: string
  status?: string
  description?: string
}

/** CSV 批量导入结果 */
export interface ImportResult {
  total: number
  created: number
  updated: number
  failed: number
  errors: string[]
}

// ---------------------------------------------------------------
// 模板库（WordPress 站点模板，不是界面主题）
// ---------------------------------------------------------------

/** 一个站点模板：主题 + 插件 + 示例页面 */
export interface SiteTemplate {
  id: string
  name: string
  category: string
  description: string
  /** wp.org 主题 slug，或上传包里的主题目录名 */
  theme: string
  plugins: string[]
  pages: Array<{ title: string; slug: string }>
  /** 卡片色块：[背景, 主色, 文字] */
  palette: [string, string, string]
  source: 'builtin' | 'uploaded' | 'ai'
  enabled: boolean
  createdAt: string
  updatedAt: string
}

/** 上传模板包的入参（zip 路径由文件选择框给出） */
export interface TemplateUploadInput {
  zipPath: string
  name: string
  category: string
  description: string
}

// ---------------------------------------------------------------
// 模式：修图（白底图）
// ---------------------------------------------------------------

/** 修图预设（尺寸、边距、格式） */
export interface ImagePreset {
  id: string
  name: string
  width: number
  height: number
  /** 主体四周留白百分比（0-30） */
  paddingPercent: number
  /** 背景色，#FFFFFF */
  background: string
  format: 'jpeg' | 'webp' | 'png'
  /** 0-100 */
  quality: number
  createdAt: string
}

/** 新建 / 修改修图预设的入参 */
export interface ImagePresetInput {
  id?: string
  name: string
  width: number
  height: number
  paddingPercent: number
  background: string
  format: 'jpeg' | 'webp' | 'png'
  quality: number
}

/** 修图输入来源：若干文件 / 一个目录 / 一个 zip */
export type WhiteBgSource =
  | { kind: 'files'; files: string[] }
  | { kind: 'dir'; dir: string }
  | { kind: 'zip'; zipPath: string }

/** 一次修图任务的入参 payload */
export interface WhiteBgJobInput {
  presetId: string
  source: WhiteBgSource
  /** 留空则自动放到用户文档目录/WorldPress输出/<时间> */
  outputDir?: string
}

/** 修图结果（任务 result 也是它） */
export interface WhiteBgResult {
  total: number
  ok: number
  failed: number
  skipped: number
  outputDir: string
  zipPath: string | null
  previews: Array<{ name: string; before: string; after: string }>
  errors: string[]
}

// ---------------------------------------------------------------
// AI 助手
// ---------------------------------------------------------------

/** 会话 */
export interface AiThread {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  /** Codex CLI 的 session id（续聊用，普通会话为空） */
  codexSession: string
}

/** AI 调用过的一个工具（界面展示成小卡片） */
export interface AiToolCallInfo {
  name: string
  ok: boolean
  summary: string
}

/** 一条消息 */
export interface AiMessage {
  id: string
  threadId: string
  role: 'user' | 'assistant'
  content: string
  tools: AiToolCallInfo[] | null
  createdAt: string
}

/** Codex CLI（本机）的状态 */
export interface CodexStatus {
  /** 二进制是否已下载安装 */
  installed: boolean
  /** 版本号，没装为空 */
  version: string
  /** 是否已登录（ChatGPT 账号或 API Key） */
  loggedIn: boolean
  /** 登录详情（账号名等，没登录为空） */
  loginDetail: string
  /** 设备码登录是否进行中 */
  loginPending: boolean
  /** 设备码登录要打开的链接 */
  loginUrl: string
  /** 设备码登录的一次性码 */
  loginCode: string
  /** 最近一次登录失败原因 */
  loginError: string
  /** Codex 工作目录（只能在里面读写） */
  cwd: string
  /** 当前 AI 提供方是不是 Codex CLI */
  selected: boolean
  /** 模型来源：openai = ChatGPT 账号 / OpenAI Key；app-ai = 应用里配置的 AI 提供方（走本机适配器） */
  backend: 'openai' | 'app-ai'
  /** app-ai 模式：应用里是否已有可用的 AI 提供方 */
  appAiAvailable: boolean
  /** app-ai 模式：当前提供方和模型（展示用） */
  appAiLabel: string
  /** 能不能直接用了（已装 + 当前后端可用） */
  ready: boolean
}

/** AI 是否已配置 + 额度 */
/** AI 流式事件：正文片段、工具开始/结束、整轮完成 */
export type AiStreamEvent =
  | { kind: 'delta'; data: { text: string } }
  | { kind: 'tool-start'; data: { name: string } }
  | { kind: 'tool-done'; data: AiToolCallInfo }
  | { kind: 'done'; data: { thread: AiThread; messages: AiMessage[] } }

export interface AiStatus {
  configured: boolean
  /** 当前用的第三方配置 id（如 openai / deepseek / ai-platform），没选为空 */
  providerId: string
  model: string
  baseUrl: string
  quota: QuotaStatus
  /** 给用户看的提示（未配置时说明去哪配） */
  hint: string
}

// ---------------------------------------------------------------
// 额度 / 套餐
// ---------------------------------------------------------------

/** 当前额度状态（按自然月统计） */
export interface QuotaStatus {
  planId: string
  planName: string
  sitesLimit: number
  monthlyTokens: number
  usedTokens: number
  remainingTokens: number
  /** 统计周期，如 2026-12 */
  period: string
}

/** 套餐定义 */
export interface PlanInfo {
  id: string
  name: string
  priceText: string
  sitesLimit: number
  monthlyTokens: number
  features: string[]
}

/** 账号页总览 */
export interface AccountOverview {
  plan: PlanInfo
  quota: QuotaStatus
  siteCount: number
  taskCount: number
  plans: PlanInfo[]
}

// ---------------------------------------------------------------
// 审计与快照
// ---------------------------------------------------------------

/** 一条操作审计记录 */
export interface AuditRecord {
  id: string
  at: string
  siteId: string | null
  siteName: string | null
  action: string
  summary: string
  ok: boolean
}

/** 一个站点快照记录 */
export interface SnapshotRecord {
  id: string
  siteId: string
  label: string
  /** files / db / full */
  kind: string
  createdAt: string
  /** 服务器上的存放路径 */
  remotePath: string | null
}
