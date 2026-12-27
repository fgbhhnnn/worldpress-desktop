# WorldPress Desktop

WordPress 集成管理 SaaS 桌面端（Electron）。

## 开发

```bash
npm install          # 首次安装（electron 二进制首次运行会自动下载）
npm run dev          # 开发模式（Linux 无头环境需 ELECTRON_DISABLE_SANDBOX=1）
npm run build        # 构建
npm run typecheck    # 类型检查
```

## 先读

- `AGENTS.md`：项目规则（必须遵守，含 cxy 的硬性规则和补充）
- `CHANGELOG.md`：变更记录（每次改动都要加一行）

## 当前进度

P0：骨架（SQLite、加密、任务队列、第三方 API 配置、主题库）。详见 CHANGELOG。
