# WorldPress Desktop

WordPress 集成管理 SaaS 桌面端（Electron）。

## 开发

```bash
npm install          # 首次安装
npm run dev          # 开发模式（Linux 无头环境需 ELECTRON_DISABLE_SANDBOX=1）
npm run build        # 构建
npm run typecheck    # 类型检查（node + web 两份 tsconfig）
npm test             # vitest 单元测试（tests/）
```

## 先读

- `AGENTS.md`：项目规则（必须遵守，含 cxy 的硬性规则和补充）
- `CHANGELOG.md`：变更记录（每次改动都要加一行）

## 当前进度

v0.1.0 · P0–P5 落地（2026-12-27）：

- 站点：SSH 连接体检、一键装站（Ubuntu/Debian/Rocky/Alma 9，兼容宝塔/1Panel 面板模式）、健康检查
- 模板库：6 个内置模板 + 上传 zip + 套用到站点
- 模式中心：修图 · 白底图（本地离线，前后对比，自动打 zip）
- 内容 / 商品：WordPress REST（应用密码）+ WooCommerce REST；CSV 批量导入商品
- AI 助手：工具循环（9 个工具）+ 平台额度账本；模型可改
- 快照 / 审计 / 运维 / 账号（套餐切换用于测试）/ 第三方 API 配置中心
- 界面主题库 4 套

### 没有服务器的测试方式

「站点」页 → 「添加演示站点」：不连服务器，内容 / 商品 / 套模板 / 健康检查都能走一遍；
修图模式可以直接用本地图片、文件夹或 zip 跑真流程（输出在 文档/WorldPress输出/）。
