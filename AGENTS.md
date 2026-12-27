# WorldPress Desktop · 项目规则（AGENTS.md）

> 写任何代码之前先读完本文件。规则由 cxy 定，违反要返工。
> 产品范围与流程以《总方案 v1.1》为准；本仓库默认执行 v1.1 的决策：
> 兼容 Ubuntu / Debian / Rocky / Alma 9、兼容宝塔 / 1Panel、第一批就做 WooCommerce、
> 月度 + 按站 + AI 用量 + 云服务订阅、AI 默认走平台额度。

## 1. 项目一句话

Electron 桌面端：填服务器信息一键装 WordPress；没模板就口述让 AI 现场搭；之后用聊天管站
（内容、商品、页面、代码）；模式中心（修图等）；专业模式批量管多站。所有写操作先快照、可回滚。

## 2. 硬性规则（cxy 定）

### 2.1 文件不超过 1000 行
- 任何源码文件不得超过 1000 行（不含依赖、构建产物）。
- 到 600 行就该想拆；到 800 行必须在本次提交里拆完。
- 拆的顺序：子组件 → `hooks/` → `services/` → `constants.ts`。

### 2.2 抽象必须单独抽出去
- 能抽的抽象必须单独成文件，不许以「内联对象/内联函数」形式埋在组件或 handler 里。
- 被 2 个及以上页面用到的组件、hook、工具，放公共层：
  - 渲染层公共组件：`src/renderer/src/components/`
  - 渲染层公共 hooks：`src/renderer/src/hooks/`
  - 渲染层公共工具：`src/renderer/src/lib/`
  - 跨进程共享：`src/shared/`
- 只在一个功能里用的，放该功能目录下的 `components/`、`hooks/`、`services/`。

### 2.3 样式只用 SCSS
- 样式文件一律 `.scss`，不写 `.css`，不写内联 `style`（动态计算的值除外）。
- 颜色、圆角、阴影、字号、间距只准用主题变量（CSS custom properties），不许写死色值。
- 组件样式与组件同名同目录：`Button.tsx` ↔ `Button.scss`。

### 2.4 需要一套主题库
- 主题 = 一组 design token，集中在 `src/renderer/src/styles/themes/_themes.scss`，
  元数据在 `src/renderer/src/styles/themes/themes.ts`。
- 新增主题：加一段 `[data-theme='<id>'] { ... }` + 在 themes.ts 注册，不动任何组件代码。
- 当前内置：墨白（light）、曜夜（dark）、暖沙（sand）、松林（forest）。
- 用户选的写到 settings 的 `ui.theme`，下次启动恢复。

### 2.5 组件化、一个功能一个目录
- 渲染层功能目录：`src/renderer/src/features/<feature>/`
  - `XxxPage.tsx`：页面入口
  - `components/`：该功能私有组件
  - `hooks/`：该功能私有 hook
  - `services/`：该功能私有调用封装
- 主进程按领域拆：`src/main/services/<domain>/`；IPC 层只做转发，不写业务逻辑。
- 共享组件一个组件一个文件，PascalCase 命名，中文注释写清楚 props。

### 2.6 注释要详细
- 每个文件顶部有文件头注释：干什么用、归哪层、有什么坑。
- 导出的函数 / 组件 / 类型写 JSDoc（中文）。
- 复杂分支、魔法值、时序约束必须有行内注释。
- TODO / FIXME 要写清原因和触发条件，别写空话。

### 2.7 每次改动都要记录（CHANGELOG）
- 每次新增 / 修改 / 修复 / 移除，都往根目录 `CHANGELOG.md` 的 `## [Unreleased]` 下记一行。
- 格式：`- [模块] 动词 + 做了什么`，例如 `- [任务中心] 新增系统自检任务`。
- 小改动也要记，不记等于没做。
- 版本号按 semver；里程碑打 git tag。

### 2.8 第三方 API 必须后台可配、入库
- 所有第三方 API（阿里云、Cloudflare、AI 网关……）统一走「第三方 API 配置中心」：
  - `api_providers` 表：id、名称、分类、baseUrl、config_json、enabled
  - `secrets` 表：密钥密文（safeStorage 加密），按 `api.<id>` 命名
- 禁止把 key / secret 写进代码、.env、日志。
- 管理页能新增、编辑、启停、删除；改配置不用改代码、不用发版。
- 后续接第三方能力，**阿里云有的优先接阿里云**（cxy 要求）。
- 调用方只依赖 adapter 接口（如 `ImageMattingProvider`），按配置选实现，不散落 HTTP 调用。

## 3. 技术栈（锁定）

- Electron + electron-vite + React + TypeScript（strict）+ SCSS（sass）+ zustand
- 本地库：SQLite（better-sqlite3），迁移集中 `src/main/services/db/migrations.ts`，只增不改
- 凭据加密：Electron safeStorage；不可用时退到本地 key 文件（仅开发兜底）
- 云端：Cloudflare Workers + D1 + R2（P5）
- 包管理：npm，提交 package-lock.json

## 4. 目录结构

```
src/
  shared/                       # 三端共用：IPC 通道、类型、桥接口、API 预设
  main/                         # 主进程
    index.ts                    # 入口：生命周期、窗口、装配
    window.ts                   # 创建窗口
    ipc/                        # IPC 注册（只转发）
    services/
      db/                       # 连接、迁移、repositories/
      security/                 # secret-store（加密）
      tasks/                    # 任务队列 + handlers
  preload/                      # contextBridge，暴露 window.worldpress
  renderer/
    index.html
    src/
      App.tsx, main.tsx
      app/                      # 壳：AppShell、Sidebar、Topbar、router、TaskCenter
      components/               # 公共组件（Button、Card、Modal…）
      features/                 # 功能模块：home、sites、tasks、settings、batch、ai、ops、account
      stores/                   # zustand：主题、任务
      styles/                   # global.scss、_base.scss、themes/
      lib/                      # 渲染层工具函数
      types/                    # 全局类型声明
```

## 5. IPC 约定

- 通道名只写在 `src/shared/ipc.ts`；类型只写在 `src/shared/types.ts`；桥接口在 `src/shared/bridge.ts`。
- 渲染层只能通过 `window.worldpress.*` 调主进程；`contextIsolation: true`、`nodeIntegration: false`。
- 主进程统一返回 `{ ok, data?, error? }`；preload 解包，失败抛中文 Error。
- 主进程 → 渲染层的事件统一走 `tasks:event` 一个通道，用 `type` 区分。

## 6. 数据库约定

- 表都带 `created_at` / `updated_at`（ISO 字符串）。
- 迁移版本号递增；已发布的迁移禁止修改，只能追加新迁移。
- SQL 只写在 repositories 里，handler / service 不直接拼 SQL。
- 所有 SQL 用参数绑定，禁止字符串拼接。

## 7. 安全红线

- 凭据 / 密钥不落日志；日志里只允许出现 host、id、名称。
- 渲染进程永远拿不到明文密钥；明文只在主进程内存里用完即弃。
- 删除操作 UI 二次确认。
- 外链一律 `shell.openExternal` 打开，不在应用内开新窗口。

## 8. 提交（如本机可提交）

- Conventional Commits：`feat(scope): ...`、`fix(scope): ...`、`chore: ...`
- 提交前先跑 `npm run typecheck && npm test`。
- 小步提交，一个功能一次提交。

## 9. 规则补充（worldpress bot 建议，默认生效，可随时改）

1. **状态管理**：全局状态用 zustand（一个 store 一个文件）；仅组件内部状态用 `useState`。
2. **统一错误结构**：IPC 一律 `{ ok, data?, error? }`，错误文案中文、可操作，不抛英文堆栈给用户。
3. **依赖克制**：能不加包就不加；新依赖要写理由；锁版本（提交 lock 文件）。
4. **错误兜底**：渲染层 ErrorBoundary；主进程 `uncaughtException` 打日志。
5. **命名**：文件名 kebab-case，组件 PascalCase，常量 UPPER_SNAKE，类型 PascalCase。
6. **日志控量**：单个任务日志最多保留 500 条，超了截断；列表默认分页 / 限制条数。
7. **完成定义（DoD）**：跑得起来 + `npm run typecheck` 通过 + 注释齐全 + CHANGELOG 有一行。
8. **不要假装做完**：P0 写死范围；没做的功能在 UI 上明确写「P? 开放」，不做假按钮。
9. **样式作用域**：每个组件自己的 scss，类名带模块前缀（如 `.btn`、`.task-drawer`），不用全局标签选择器。
10. **单元测试**：核心纯逻辑（解析、映射、图片处理等）在 `tests/` 下补 vitest 单测，`npm test` 必须过。后续可加：i18n（文案集中）；Ctrl+K 命令面板。

## 10. 当前阶段：P0–P5 已落地（v0.1.0，2026-12-27）

已实现：站点（SSH 连接测试、一键装站、健康检查）、模板库（6 个内置模板 + 上传 zip + 套用）、
模式中心（修图 · 白底图：本地 sharp 抠图/白底/裁切/压缩/打包 zip）、内容与商品管理（WP REST / Woo REST，
演示站点走本地数据）、批量 CSV 导入商品、AI 助手（工具循环 + 平台额度账本）、快照、操作审计、
账号/套餐（本地账本）、第三方 API 配置中心、界面主题库（4 套）。

尚未接真实云端的部分：授权/额度云端下发、模板库 CDN 分发、云备份、DNS API 自动改解析。
