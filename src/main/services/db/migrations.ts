/**
 * 数据库迁移定义。
 * 规则：版本号递增；已发布的迁移禁止改动，只能追加新版本；
 * 每条迁移的 sql 会在一个事务里执行，失败整体回滚。
 */
export interface Migration {
  version: number
  name: string
  sql: string
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'init-core',
    sql: `
      -- 通用键值设置：ui.theme、窗口状态等
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- 加密后的密钥：name 如 api.aliyun-image-matting、cred.xxxx
      CREATE TABLE IF NOT EXISTS secrets (
        name TEXT PRIMARY KEY,
        cipher TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- 第三方 API 配置中心
      CREATE TABLE IF NOT EXISTS api_providers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        base_url TEXT NOT NULL DEFAULT '',
        config_json TEXT NOT NULL DEFAULT '{}',
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- 服务器凭据（密码/私钥在 secrets 表里）
      CREATE TABLE IF NOT EXISTS credentials (
        id TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        host TEXT NOT NULL,
        port INTEGER NOT NULL DEFAULT 22,
        username TEXT NOT NULL,
        auth_type TEXT NOT NULL DEFAULT 'password',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- 任务中心
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'queued',
        progress INTEGER NOT NULL DEFAULT 0,
        message TEXT,
        payload_json TEXT,
        result_json TEXT,
        error TEXT,
        created_at TEXT NOT NULL,
        started_at TEXT,
        finished_at TEXT
      );

      CREATE TABLE IF NOT EXISTS task_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_id TEXT NOT NULL,
        ts TEXT NOT NULL,
        level TEXT NOT NULL DEFAULT 'info',
        message TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
      CREATE INDEX IF NOT EXISTS idx_task_logs_task ON task_logs(task_id);
    `
  },
  {
    version: 2,
    name: 'sites-templates-modes-ai',
    sql: `
      -- 站点
      CREATE TABLE IF NOT EXISTS sites (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        domain TEXT NOT NULL DEFAULT '',
        url TEXT NOT NULL DEFAULT '',
        credential_id TEXT,
        status TEXT NOT NULL DEFAULT 'new',
        stack TEXT NOT NULL DEFAULT 'lemp',
        wp_path TEXT,
        wp_user TEXT,
        wp_version TEXT,
        php_version TEXT,
        woo_enabled INTEGER NOT NULL DEFAULT 0,
        ssl_expires_at TEXT,
        health_json TEXT,
        notes TEXT,
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_checked_at TEXT
      );

      -- 模板库（WordPress 站点模板）
      CREATE TABLE IF NOT EXISTS templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT '其他',
        description TEXT NOT NULL DEFAULT '',
        theme TEXT NOT NULL,
        plugins_json TEXT NOT NULL DEFAULT '[]',
        pages_json TEXT NOT NULL DEFAULT '[]',
        palette_json TEXT NOT NULL DEFAULT '["#222222","#4f7cff","#f2f4f8"]',
        source TEXT NOT NULL DEFAULT 'uploaded',
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- 修图预设（后台图片配置）
      CREATE TABLE IF NOT EXISTS image_presets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        width INTEGER NOT NULL DEFAULT 1000,
        height INTEGER NOT NULL DEFAULT 1000,
        padding_percent INTEGER NOT NULL DEFAULT 6,
        background TEXT NOT NULL DEFAULT '#FFFFFF',
        format TEXT NOT NULL DEFAULT 'jpeg',
        quality INTEGER NOT NULL DEFAULT 85,
        created_at TEXT NOT NULL
      );

      -- AI 会话与消息
      CREATE TABLE IF NOT EXISTS ai_threads (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS ai_messages (
        id TEXT PRIMARY KEY,
        thread_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        tools_json TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_ai_messages_thread ON ai_messages(thread_id);

      -- AI 用量账本（按自然月汇总）
      CREATE TABLE IF NOT EXISTS usage_ledger (
        id TEXT PRIMARY KEY,
        at TEXT NOT NULL,
        period TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'chat',
        model TEXT,
        tokens_in INTEGER NOT NULL DEFAULT 0,
        tokens_out INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_usage_period ON usage_ledger(period);

      -- 操作审计
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        at TEXT NOT NULL,
        site_id TEXT,
        site_name TEXT,
        action TEXT NOT NULL,
        summary TEXT NOT NULL,
        ok INTEGER NOT NULL DEFAULT 1
      );

      -- 快照
      CREATE TABLE IF NOT EXISTS snapshots (
        id TEXT PRIMARY KEY,
        site_id TEXT NOT NULL,
        label TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'full',
        remote_path TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_snapshots_site ON snapshots(site_id);
    `
  }
,
  {
    version: 3,
    name: 'ai-thread-codex-session',
    // Codex CLI 续聊用的 session id（普通会话为空）
    sql: `ALTER TABLE ai_threads ADD COLUMN codex_session TEXT NOT NULL DEFAULT ''`
  }
]
