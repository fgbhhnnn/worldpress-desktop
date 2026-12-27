# Changelog

所有重要改动都记在这里。格式：`- [模块] 动词 + 做了什么`。

## [Unreleased]

### 新增
- [工程] 从 0 搭起 Electron + electron-vite + React + TypeScript + SCSS 骨架
- [规则] 新增 AGENTS.md 项目规则（文件行数、抽象、SCSS、主题库、组件化、注释、变更记录、第三方 API 配置）
- [主进程] SQLite 初始化与版本化迁移（settings / secrets / api_providers / credentials / tasks / task_logs）
- [安全] secret-store：safeStorage 加密，开发环境兜底本地 key 文件 AES-256-GCM
- [任务] 持久任务队列（排队 → 运行 → 成功/失败/取消），事件推送到渲染层
- [任务] 系统自检任务：数据库、加密通道、第三方 API 配置、凭据解密校验
- [IPC] 统一通道表 + preload 桥（window.worldpress）+ Result 结构
- [第三方 API] 配置中心：列表、新增/编辑、启停、删除，密钥加密入库，内置阿里云抠图等预设
- [凭据] 服务器凭据存储（加密密码/私钥，不回传明文）
- [界面] AppShell：侧边栏、顶栏、任务中心抽屉、页面路由
- [界面] 主题库：墨白 / 曜夜 / 暖沙 / 松林四套，设置里可切换并持久化
- [界面] 首页、站点、任务中心、设置页；批量 / AI / 运维 / 账号占位页
- [公共组件] Button、Card、Badge、Field、Modal、EmptyState、PageHeader、ProgressBar、Icon
- [主进程] 未捕获异常 / 未处理 Promise 拒绝兜底日志

### 修复
- [工程] 修复 tsconfig 的 baseUrl 在 TypeScript 7 下被移除的报错，改用相对 paths
- [工程] 修复 features 子组件里相对路径多了一层导致找不到公共组件的问题
- [工程] 补充 `*.scss` 模块类型声明（assets.d.ts）

### 修改
- 无
