/**
 * preload 暴露给渲染层的桥接口（window.worldpress）。
 * preload 实现这个接口，渲染层只依赖这个类型，不直接碰 ipcRenderer。
 */
import type {
  AccountOverview,
  AiMessage,
  AiStatus,
  AiStreamEvent,
  AiThread,
  AppInfo,
  CodexStatus,
  ApiProviderConfig,
  ApiProviderInput,
  AuditRecord,
  ConnectionCheck,
  CreateTaskInput,
  CredentialInput,
  CredentialRecord,
  ImagePreset,
  ImagePresetInput,
  ImportResult,
  SiteHealth,
  SiteInput,
  SiteRecord,
  SiteTemplate,
  SnapshotRecord,
  TaskEvent,
  TaskLog,
  TaskRecord,
  TemplateUploadInput,
  WhiteBgJobInput,
  WooProduct,
  WooProductInput,
  WpPostDetail,
  WpPostInput,
  WpPostSummary
} from './types'

export interface WorldpressBridge {
  app: {
    /** 应用名称、版本、平台 */
    info(): Promise<AppInfo>
    /** 用系统文件管理器打开本地文件或目录 */
    openPath(path: string): Promise<string>
  }
  settings: {
    /** 读一个字符串设置，不存在返回 null */
    get(key: string): Promise<string | null>
    /** 写一个字符串设置 */
    set(key: string, value: string): Promise<void>
  }
  tasks: {
    /** 最近 50 条任务 */
    list(): Promise<TaskRecord[]>
    /** 创建并排队一个任务（payload 会原样带着，任务处理器按它执行） */
    create(input: CreateTaskInput): Promise<TaskRecord>
    /** 取消排队中或运行中的任务 */
    cancel(id: string): Promise<void>
    /** 某个任务的全部日志（最多 500 条） */
    logs(id: string): Promise<TaskLog[]>
    /** 订阅任务事件，返回取消订阅函数 */
    onEvent(callback: (event: TaskEvent) => void): () => void
  }
  apiConfigs: {
    list(): Promise<ApiProviderConfig[]>
    save(input: ApiProviderInput): Promise<ApiProviderConfig>
    toggle(id: string, enabled: boolean): Promise<void>
    remove(id: string): Promise<void>
  }
  credentials: {
    list(): Promise<CredentialRecord[]>
    save(input: CredentialInput): Promise<CredentialRecord>
    remove(id: string): Promise<void>
  }
  sites: {
    list(): Promise<SiteRecord[]>
    get(id: string): Promise<SiteRecord | null>
    create(input: SiteInput): Promise<SiteRecord>
    update(input: SiteInput): Promise<SiteRecord>
    remove(id: string): Promise<void>
    /** 测试连接（SSH）：同步返回延迟、系统、面板等 */
    testConnection(credentialId: string): Promise<ConnectionCheck>
    /** 创建一个本地演示站点（不连服务器） */
    createDemo(name: string): Promise<SiteRecord>
    /** 补填站点的 WordPress 应用密码 / WooCommerce REST 密钥 */
    setAccess(payload: {
      siteId: string
      wpUser?: string
      appPassword?: string
      wooConsumerKey?: string
      wooConsumerSecret?: string
    }): Promise<SiteRecord>
  }
  posts: {
    list(siteId: string, type: 'post' | 'page'): Promise<WpPostSummary[]>
    get(siteId: string, id: number, type: 'post' | 'page'): Promise<WpPostDetail>
    save(siteId: string, input: WpPostInput): Promise<WpPostDetail>
    remove(siteId: string, id: number, type: 'post' | 'page'): Promise<void>
  }
  products: {
    list(siteId: string): Promise<WooProduct[]>
    save(siteId: string, input: WooProductInput): Promise<WooProduct>
    remove(siteId: string, id: number): Promise<void>
    /** CSV 批量导入（表头需含 name，可选 sku/price/description） */
    importCsv(siteId: string, csv: string): Promise<ImportResult>
  }
  templates: {
    list(): Promise<SiteTemplate[]>
    upload(input: TemplateUploadInput): Promise<SiteTemplate>
    toggle(id: string, enabled: boolean): Promise<void>
    remove(id: string): Promise<void>
    /** 把模板应用到站点（创建任务，立即返回任务） */
    apply(siteId: string, templateId: string): Promise<TaskRecord>
    /** 本地预览：本机跑起来看效果（创建任务，立即返回任务） */
    preview(templateId: string): Promise<TaskRecord>
  }
  images: {
    presets(): Promise<ImagePreset[]>
    savePreset(input: ImagePresetInput): Promise<ImagePreset>
    removePreset(id: string): Promise<void>
    /** 开始白底图任务（创建任务，立即返回任务） */
    runWhiteBg(input: WhiteBgJobInput): Promise<TaskRecord>
    /** 弹系统文件选择框，返回选中的图片路径（取消返回空数组） */
    pickFiles(): Promise<string[]>
    /** 弹系统目录选择框，取消返回 null */
    pickDirectory(): Promise<string | null>
    /** 检查本地路径：dir / file / zip / other / missing */
    inspectPath(path: string): Promise<{ exists: boolean; kind: 'dir' | 'file' | 'zip' | 'other' | 'missing' }>
  }
  snapshots: {
    list(siteId: string): Promise<SnapshotRecord[]>
    create(siteId: string, label: string): Promise<TaskRecord>
    restore(snapshotId: string): Promise<TaskRecord>
    remove(snapshotId: string): Promise<void>
  }
  ai: {
    status(): Promise<AiStatus>
    threads(): Promise<AiThread[]>
    messages(threadId: string): Promise<AiMessage[]>
    /** 发一条消息，等 AI 答完返回整段会话消息（期间通过 onEvent 流式推送） */
    send(threadId: string | null, text: string): Promise<{ thread: AiThread; messages: AiMessage[] }>
    /** 订阅 AI 流式事件，返回取消订阅函数 */
    onEvent(callback: (event: AiStreamEvent) => void): () => void
    deleteThread(id: string): Promise<void>
    /** 切换当前使用的 AI 提供方（第三方配置的 id） */
    setProvider(providerId: string): Promise<AiStatus>
    setModel(model: string): Promise<AiStatus>
  }
  codex: {
    status(): Promise<CodexStatus>
    /** 下载安装（创建任务，立即返回任务） */
    install(): Promise<TaskRecord>
    /** 用本地安装包安装（弹文件选择框；没外网时用；取消返回 null） */
    installFromFile(): Promise<CodexStatus | null>
    /** 开始设备码登录（ChatGPT 账号，浏览器自动打开） */
    loginStart(): Promise<CodexStatus>
    /** 取消设备码登录 */
    loginCancel(): Promise<CodexStatus>
    /** 用 OpenAI API Key 登录 */
    loginApiKey(apiKey: string): Promise<CodexStatus>
    logout(): Promise<CodexStatus>
    /** 改 Codex 工作目录 */
    setCwd(cwd: string): Promise<CodexStatus>
    /** 切换模型来源：openai（ChatGPT 账号 / OpenAI Key）或 app-ai（应用里的 AI 提供方） */
    setBackend(backend: 'openai' | 'app-ai'): Promise<CodexStatus>
  }
  account: {
    overview(): Promise<AccountOverview>
    setPlan(planId: string): Promise<AccountOverview>
  }
  audit: {
    list(limit?: number): Promise<AuditRecord[]>
  }
  system: {
    /** 首页统计：站点数、任务数、快照数、额度 */
    stats(): Promise<Record<string, unknown>>
    /** 站点健康检查（创建任务） */
    healthCheck(siteId: string): Promise<TaskRecord>
    /** 更新站点健康信息（测试用：直接返回结果） */
    checkSite(siteId: string): Promise<SiteHealth>
  }
}
