/**
 * IPC 通道名集中定义。
 * 主进程注册 handler、preload 调用都只允许引用这里的常量，禁止手写字符串。
 */
export const IPC = {
  /** 应用信息：名称、版本、平台 */
  appInfo: 'app:info',

  /** 设置读写：key/value 都是字符串，复杂对象自行 JSON 序列化 */
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',

  /** 任务中心 */
  tasksList: 'tasks:list',
  tasksGet: 'tasks:get',
  tasksCreate: 'tasks:create',
  tasksCancel: 'tasks:cancel',
  tasksLogs: 'tasks:logs',
  /** 主进程 → 渲染层的事件通道（task 更新 / 新日志） */
  tasksEvent: 'tasks:event',

  /** 第三方 API 配置中心 */
  apiConfigsList: 'api-configs:list',
  apiConfigsSave: 'api-configs:save',
  apiConfigsToggle: 'api-configs:toggle',
  apiConfigsRemove: 'api-configs:remove',

  /** 服务器凭据 */
  credentialsList: 'credentials:list',
  credentialsSave: 'credentials:save',
  credentialsRemove: 'credentials:remove',

  /** 站点 */
  sitesList: 'sites:list',
  sitesGet: 'sites:get',
  sitesCreate: 'sites:create',
  sitesUpdate: 'sites:update',
  sitesRemove: 'sites:remove',
  sitesTestConnection: 'sites:test-connection',
  sitesCreateDemo: 'sites:create-demo',
  sitesSetAccess: 'sites:set-access',

  /** 内容（文章 / 页面） */
  postsList: 'posts:list',
  postsGet: 'posts:get',
  postsSave: 'posts:save',
  postsRemove: 'posts:remove',

  /** 商品（WooCommerce） */
  productsList: 'products:list',
  productsSave: 'products:save',
  productsRemove: 'products:remove',
  productsImport: 'products:import',

  /** 模板库 */
  templatesList: 'templates:list',
  templatesUpload: 'templates:upload',
  templatesRemove: 'templates:remove',
  templatesToggle: 'templates:toggle',
  templatesApply: 'templates:apply',
  /** 本地预览：本机装一套 WordPress 跑起来，返回任务 */
  templatesPreview: 'templates:preview',

  /** 模式：修图（白底图） */
  imagePresetsList: 'image-presets:list',
  imagePresetsSave: 'image-presets:save',
  imagePresetsRemove: 'image-presets:remove',
  imageRun: 'image:run',

  /** 打开本地文件/目录（用系统文件管理器） */
  shellOpenPath: 'shell:open-path',

  /** 系统文件选择框 */
  dialogPickFiles: 'dialog:pick-files',
  /** 检查一个本地路径是否存在、是文件还是目录 */
  dialogInspectPath: 'dialog:inspect-path',
  dialogPickDirectory: 'dialog:pick-directory',

  /** 快照 */
  snapshotsList: 'snapshots:list',
  snapshotsCreate: 'snapshots:create',
  snapshotsRestore: 'snapshots:restore',
  snapshotsRemove: 'snapshots:remove',

  /** AI 助手 */
  aiStatus: 'ai:status',
  aiThreadsList: 'ai:threads-list',
  aiThreadDelete: 'ai:thread-delete',
  aiMessages: 'ai:messages',
  aiSend: 'ai:send',
  aiSetProvider: 'ai:set-provider',
  /** 主进程 → 渲染层：AI 流式事件（正文片段 / 工具进度 / 完成） */
  aiEvent: 'ai:event',
  aiSetModel: 'ai:set-model',
  /** Codex CLI（本机） */
  codexStatus: 'codex:status',
  codexInstall: 'codex:install',
  codexInstallFromFile: 'codex:install-from-file',
  codexLoginStart: 'codex:login-start',
  codexLoginCancel: 'codex:login-cancel',
  codexLoginApiKey: 'codex:login-api-key',
  codexLogout: 'codex:logout',
  codexSetCwd: 'codex:set-cwd',
  codexSetBackend: 'codex:set-backend',

  /** 账号 / 额度 */
  accountOverview: 'account:overview',
  accountSetPlan: 'account:set-plan',

  /** 审计日志 */
  auditList: 'audit:list',

  /** 首页统计 */
  systemStats: 'system:stats',
  /** 站点健康检查（创建任务） */
  systemCheckSite: 'system:check-site',
  /** 站点健康检查（立即返回结果） */
  systemQuickCheck: 'system:quick-check'
} as const

export type IpcChannel = (typeof IPC)[keyof typeof IPC]
