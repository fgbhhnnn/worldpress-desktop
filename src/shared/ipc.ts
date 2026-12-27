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
  credentialsRemove: 'credentials:remove'
} as const

export type IpcChannel = (typeof IPC)[keyof typeof IPC]
