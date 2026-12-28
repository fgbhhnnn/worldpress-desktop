# Changelog

所有重要改动都记在这里。格式：`- [模块] 动词 + 做了什么`。

## [0.1.0] - 2026-12-27 · P0–P5 落地

### 新增 · 站点与装站
- [站点] 站点表与增删改查（sites 表）：名称、域名、凭据、状态、栈、目录、版本、Woo、健康信息
- [站点] 新建站点弹窗、站点列表（状态徽标 / 显式「演示数据」徽标）
- [站点] 演示站点（本地演示数据，不连服务器，含文章 / 页面 / 商品）
- [SSH] ssh2 连接封装 `SshSession`（exec / sudo 密码走 stdin / SFTP 写远程文件）
- [SSH] 连接体检 `checkConnection`：OS、内核、面板（宝塔 / 1Panel）、Nginx、PHP、MySQL、延迟
- [装站] 一键装站任务 `site.install`：环境探测 → 装 LEMP（apt / dnf）→ 建库 → WP-CLI 装 WordPress → Nginx 配置 → Let’s Encrypt → WooCommerce（可选）→ 加固 → 生成应用密码
- [装站] 支持 Ubuntu / Debian / Rocky / Alma 9；检测到宝塔 / 1Panel 走面板模式（不重装、不抢端口）
- [站点] 健康检查：任务 `site.health` + 立即检查（REST ping 或演示数据）
- [站点] 站点详情页 6 个 Tab：概览、内容、商品、快照、日志、设置
- [站点] 设置 Tab：基础信息、凭据绑定、应用密码 / WooCommerce 密钥补填（加密入库）、删除站点

### 新增 · 模板库
- [模板] 模板表 + 6 个内置站点模板（外贸 B2B / 商城 / 博客 / 作品集 / 餐饮 / 企业）
- [模板] 上传模板 zip（manifest.json 或主题目录）、启停、删除（内置不可删）
- [模板] 模板库页面：卡片、预览色块、分类、来源、套用到站点
- [模板] 套用模板任务 `template.apply`：装主题 → 装插件 → 建页面 → 设首页 → 刷新固定链接（演示站点走演示日志）

### 新增 · 模式中心（修图 · 白底图）
- [图片] 本地白底图算法 `processWhiteBg`：边缘平均色泛洪去背 → 裁主体 → 留白居中 → 指定尺寸 / 格式 / 质量（sharp，离线）
- [图片] 修图任务 `mode.white-bg`：文件 / 文件夹 / zip（防路径穿越）→ 输出目录 → 自动打 zip → 前后对比缩略图 + 报告
- [图片] 修图预设（后台图片配置）4 个：独立站 1000 / 淘宝 800 / 亚马逊 2000 / 透明 PNG；可增改删
- [模式] 模式中心页面：选来源（含路径直填）、选预设、开始、结果面板（打开输出目录）

### 新增 · 内容与商品
- [内容] WordPress REST 客户端（Application Password 基本认证）+ 内容服务（文章 / 页面列表、详情、保存、删除）
- [商品] WooCommerce REST 客户端（wc/v3）+ 商品服务（列表、保存、删除）
- [商品] CSV 批量导入：表头 name 必填，可选 sku / price / description，按 SKU 更新
- [内容] 站点详情 · 内容 Tab：文章 / 页面切换、编辑弹窗、新建、删除
- [商品] 站点详情 · 商品 Tab：列表、新增、编辑、删除
- [批量] 批量页：CSV 导入 + 解析行数预览 + 导入结果（新建 / 更新 / 失败 + 错误）

### 新增 · AI 助手与额度
- [AI] 网关解析（第三方 API 配置中心里的「AI 模型」提供方：平台网关 > OpenAI > DeepSeek）
- [AI] 工具集 9 个：list_sites / check_site_health / list_content / create_draft / list_products / update_product_price / list_templates / create_snapshot / run_system_check
- [AI] 工具循环 `sendAiMessage`：最多 6 轮工具调用、工具结果回填、用量记账（无 usage 估算）
- [AI] AI 会话与消息表、会话列表 / 切换 / 删除；AI 助手页面（工具卡片、模型设置、未配置提示）
- [额度] usage_ledger 用量账本 + 套餐目录（免费 / 专业 / 团队 / 企业）+ 账号页（额度进度、套餐切换）
- [AI] API 预设新增：OpenAI（兼容接口）、DeepSeek

### 新增 · 快照 / 审计 / 运维
- [快照] 快照表 + `snapshot.create`（服务器 tar 文件 + mysqldump 尽力而为）/ `snapshot.restore` 任务
- [快照] 站点详情 · 快照 Tab：列表、打快照、回滚、删除
- [审计] audit_logs 表 + 写点（建站 / 改站 / 删站 / 装站 / 套模板 / 快照 / 回滚）
- [运维] 运维页：站点健康（全部检查）+ 操作审计列表
- [首页] 首页改版：真实统计、快捷入口、最近任务、最近操作

### 新增 · 工程
- [工程] 数据库迁移 v2：sites / templates / image_presets / ai_threads / ai_messages / usage_ledger / audit_logs / snapshots
- [工程] IPC 拆分：helpers / register-domain / register-ai；新增站点、内容、商品、模板、模式、快照、AI、账号、审计、文件选择等通道
- [工程] preload 桥扩展：sites / posts / products / templates / images / snapshots / ai / account / audit / system
- [工程] 路由支持参数（#/site/<id>）；导航新增模板库、模式中心
- [工程] 公共样式 `_data.scss`（data-table / toolbar / hint / stat-grid / 提示框）
- [工程] 测试：引入 vitest；tests/csv、tests/limits、tests/white-bg（14 条断言）
- [工程] 脚本 `npm test`；依赖新增 ssh2、sharp、adm-zip、vitest
- [文档] AGENTS.md 更新阶段说明与测试规则；README 更新

### 修复
- [工程] 修复安全提示：`sharp` 在 Electron Linux 下的兼容性警告（实测可用）
- [工程] 修复导出 `patchSite`、ssh-client 流错误类型等类型问题

### 修改
- [界面] 侧边栏版本号改为「v0.1.0 · P0–P5 落地版」
- [设置] 第三方 API 预设改为逐个 INSERT OR IGNORE：老库也能补上新增的 OpenAI / DeepSeek 预设

## [0.1.1] - 2026-12-28 · AI 模型可单独选择

### 新增
- [设置] 第三方 API 配置里，「AI 模型」分类的提供方单独出一个「模型」下拉：常用模型点选，列表里没有的选「自定义模型名」手填
- [设置] 模型存在该提供方自己的 config.defaultModel，各提供方互不影响；配置列表上直接显示当前模型
- [AI] AI 助手顶部改为下拉切换已启用的 AI 提供方（显示提供方名 + 模型），不再手填全局模型名
- [AI] 网关解析支持指定提供方（settings `ai.provider`），模型优先用该提供方的 defaultModel
- [工程] 新增 src/shared/model-catalog.ts（模型目录）与 tests/model-catalog.test.ts

## [0.1.2] - 2026-12-28 · AI 回答流式输出

### 新增
- [AI] 网关改为 SSE 流式（stream + stream_options 带 usage），正文片段边生成边回传，工具调用按 index 拼接
- [AI] 新增 ai:event 事件通道：delta / tool-start / tool-done / done，只回给发起对话的窗口
- [AI] AI 助手页面边收边显示正文，工具执行中单独提示，整轮结束用落库结果替换

## [0.1.3] - 2026-12-28 · AI 可操作用户电脑（默认关闭）

### 新增
- [AI] 本地工具 4 个：list_local_dir / read_local_file / write_local_file / run_local_command（src/main/services/ai/local-tools.ts）
- [AI] 路径沙箱：只允许用户主目录内，拒绝 .. 与符号链接逃逸；写文件与执行命令弹窗确认，读操作直接执行
- [设置] 新增「本地电脑工具」开关（settings `ai.localTools`，默认关）；关闭时这组工具不出现在 AI 的工具列表里
- [工程] tests/local-tools.test.ts 覆盖路径沙箱判定

## [0.1.4] - 2026-12-28 · 模板本地预览

### 新增
- [模板] 模板卡片新增「本地预览」：本机用 PHP 内置服务器 + SQLite 跑一套 WordPress，装好自动打开浏览器（任务 template.preview）
- [模板] 运行时首次自动下载（PHP 约 8MB、WordPress 约 41MB、SQLite 插件、wp-cli），存在 userData/preview-runtime，之后不再下
- [模板] 每套模板一个独立预览目录 preview-sites/<templateId>，改过的内容一直留着，再点预览直接打开
- [模板] 预览后台账号 admin / worldpress，只监听 127.0.0.1，端口按模板固定（8291 起）；应用退出自动停掉全部预览
- [修复] Windows 上 PHP 运行时 404：static-php-cli 的 common 没有 Windows 包，Windows 改用 windows/spc-max 的 php-8.4.8-cli-win.zip（单文件 php.exe，含 sqlite3 / pdo_sqlite / curl / gd / zip）
- [修复] 复制预览站点目录不再依赖 tar
- [修复] 预览时整个界面卡死「未响应」：主进程复制 WordPress 改用 fs.promises.cp 异步逐个复制（原来是 cpSync 同步复制几千个文件）；下载进度最多 250ms 汇报一次（原来每收一块就写库+推界面，把任务进度和事件刷爆）
- [修复] 同一模板连点两次预览会互相踩目录：加同模板互斥，第二次直接提示等上一次跑完
- [修复] 准备预览站点步骤文案写明首次约 1 分钟、之后不再复制
- [修复] 本地预览装插件失败导致整套预览失败：插件改为一个个装，装不上或激活失败（如需要真实域名、要求 HTTPS）只告警并跳过，不中断流程
- [修复] 预览半路失败后再点会卡在「已装过」：改为装完主题、插件、页面后才写 .worldpress-ready 标记；半路失败再点会跳过内核安装继续补装，已存在的页面不重复建
- [修复] AI 本地命令在 Windows 上总报 `bash -lc ... Command failed`：run_local_command 改按系统选 shell（Windows 用 cmd.exe，macOS/Linux 用 bash，没有 bash 退回 /bin/sh）
- [修复] 命令非零退出不再抛错吞细节，改为返回退出码 + stdout + stderr 给模型，方便它看原因换写法
- [新增] AI 工具 list_local_previews：查本机预览站点地址和运行状态，不用跑命令 curl
- [修复] 应用重启后预览站点打不开（127.0.0.1 连接被拒）：启动时自动拉起已装好的预览站点
- [改进] AI 系统提示补充：命令按系统写语法、失败先看 stderr、检查预览用 list_local_previews

## [0.1.5] - 2026-12-28 · 内置 Codex CLI

### 新增
- [AI] 内置 OpenAI 官方 Codex CLI（固定版本 rust-v0.180.0）：设置页新增「Codex CLI」卡片，首次点「下载安装」从 GitHub Releases 下对应平台的预编译包（约 120–200MB，任务 codex.install，进度可见），装到 userData/codex-runtime，登录态和配置放独立的 userData/codex-home，不碰用户自己的 ~/.codex
- [AI] 两种登录：ChatGPT 账号设备码登录（自动打开浏览器，卡片上显示一次性验证码）、OpenAI API Key 登录（key 只经 stdin 交给 codex，不进我们的库）
- [AI] AI 助手提供方下拉新增「Codex CLI（本机）」：选中后整轮对话走 `codex exec --json`，续聊用 `codex exec resume`（session id 存在 ai_threads.codex_session，迁移 v3），命令和改文件边跑边显示在消息上
- [AI] Codex 只能读写设置里的「工作目录」（默认 userData/codex-workspace），sandbox 用 workspace-write，approval_policy=never（非交互环境不能弹审批）
- [工程] 任务新增 tasks:get 通道（按 id 查单个任务进度）
- [新增] Codex CLI 卡片新增「从本地安装包安装」：选 GitHub Releases 下好的 zip / tar.gz / Windows 的 codex.exe 离线装（没外网/连不上 GitHub 时用）；安装包格式校验，只支持上述三种
- [新增] Codex CLI 可直接用应用里的 AI（「模型来源」切到「应用里的 AI」）：桌面端起一个只监听 127.0.0.1 的适配器，把 Codex 的 Responses API 转成 chat/completions 发给应用配置的提供方（平台网关 / DeepSeek / OpenAI 兼容接口），config.toml 指向本地适配器（wire_api = "responses"；0.180 已停用 chat），密钥走环境变量 WORLDPRESS_AI_KEY 不进 config.toml
- [新增] 适配器 src/main/services/ai/codex-bridge.ts：文本流式 + function 工具调用（exec_command / write_stdin 等）回传，namespace 工具与 web_search 忽略；tests/codex-bridge.test.ts 单测 4 条，tests/codex-e2e.test.ts 用真实 codex 0.180 二进制联调（设 WORLDPRESS_CODEX_BIN 才跑，默认跳过）
- [修复] AI 助手选 Codex CLI 时状态和提示改按「模型来源」说明（没装 / 没登录 / 应用 AI 未配置）

### 文档
- [截图] 新增 docs/screenshots 共 14 张页面截图（首页、站点、站点详情/内容/商品、模板库、模式中心、批量、AI 助手、运维、任务中心、账号、设置、新建站点弹窗）
