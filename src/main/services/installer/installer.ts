/**
 * 一键装站任务（site.install）。
 * 步骤：探测环境 → 装环境（LEMP / 面板模式）→ 建库 → 装 WordPress → 配 Web → SSL → 加固 → 应用密码。
 * 说明：命令面向 Ubuntu/Debian（apt）与 Rocky/Alma 9（dnf）；检测到宝塔/1Panel 走面板模式，不重装、不抢端口。
 */
import { randomBytes } from 'node:crypto'
import { SshSession, targetFromCredential } from '../ssh/ssh-client'
import { patchSite, requireSite } from '../sites/sites.service'
import { saveSiteAppPassword } from '../sites/sites.service'
import { addAudit } from '../db/repositories/audit.repo'
import type { TaskContext } from '../tasks/task-queue'
import type { ServerEnv } from './env-detect'
import { detectEnv } from './env-detect'

/** 生成随机串（数据库名、密码用） */
function randomToken(bytes = 12): string {
  return randomBytes(bytes).toString('hex')
}

/** 执行命令的包装：带日志、失败就抛错 */
async function run(ctx: TaskContext, session: SshSession, title: string, command: string, sudo = true): Promise<string> {
  ctx.log('info', `▶ ${title}`)
  const result = await session.exec(command, { sudo, timeoutMs: 10 * 60_000 })
  if (result.code !== 0) {
    const tail = (result.stderr || result.stdout).trim().split('\n').slice(-2).join(' | ')
    throw new Error(`${title} 失败：${tail || `退出码 ${result.code}`}`)
  }
  return result.stdout
}

/** 生成 Nginx 站点配置（WordPress 伪静态 + PHP-FPM） */
export function buildNginxConf(domain: string, wpPath: string, phpSocket: string): string {
  const names = domain ? `${domain} www.${domain}` : '_'
  return `# WorldPress 自动生成
server {
  listen 80;
  listen [::]:80;
  server_name ${names};
  root ${wpPath};
  index index.php index.html;

  location / {
    try_files $uri $uri/ /index.php?$args;
  }

  location ~ \\.php$ {
    include fastcgi_params;
    fastcgi_pass unix:${phpSocket};
    fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
  }

  location ~ /\\.(?!well-known) {
    deny all;
  }
}
`
}

/** 根据系统装基础环境（Nginx / PHP / MariaDB / 常用扩展） */
async function installStack(ctx: TaskContext, session: SshSession, env: ServerEnv): Promise<void> {
  if (env.panel === 'baota' || env.panel === '1panel') {
    ctx.log('info', `检测到 ${env.panel === 'baota' ? '宝塔' : '1Panel'} 面板：走面板模式，不重装 Web 服务与数据库`)
    return
  }
  if (env.panel === 'none') {
    if (env.pkg === 'apt') {
      await run(ctx, session, '更新 apt 索引', 'apt-get update -y')
      await run(
        ctx,
        session,
        '安装 Nginx / PHP / MariaDB',
        'DEBIAN_FRONTEND=noninteractive apt-get install -y nginx mariadb-server php-fpm php-mysql php-xml php-mbstring php-curl php-zip php-gd php-intl unzip curl'
      )
    } else if (env.pkg === 'dnf') {
      await run(ctx, session, '安装 Nginx / PHP / MariaDB（dnf）', 'dnf install -y epel-release && dnf install -y nginx mariadb-server php php-fpm php-mysqlnd php-xml php-mbstring php-curl php-zip php-gd php-intl unzip curl')
    } else {
      throw new Error('不支持的 Linux 发行版：需要 apt（Ubuntu/Debian）或 dnf（Rocky/Alma 9）')
    }
    await run(ctx, session, '启动 Nginx 与 MariaDB', 'systemctl enable --now nginx mariadb-server || systemctl enable --now nginx mysql')
  }
}

/** 确保 wp-cli 可用（没有就下载 phar） */
async function ensureWpCli(ctx: TaskContext, session: SshSession): Promise<void> {
  const check = await session.exec('command -v wp >/dev/null 2>&1 && echo yes || echo no')
  if (check.stdout.includes('yes')) return
  await run(
    ctx,
    session,
    '安装 WP-CLI',
    'curl -fsSL -o /usr/local/bin/wp https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar && chmod +x /usr/local/bin/wp'
  )
}

/** 主任务：site.install */
export async function installSiteTask(ctx: TaskContext, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const siteId = String(payload.siteId ?? '')
  if (!siteId) throw new Error('缺少站点 ID')
  const withWoo = Boolean(payload.withWoo)
  const site = requireSite(siteId)
  if (site.isDemo) throw new Error('演示站点不需要安装')
  if (!site.credentialId) throw new Error('请先在站点设置里选择服务器凭据')

  patchSite(siteId, { status: 'installing' })
  ctx.progress(2, '连接服务器')
  const session = new SshSession(targetFromCredential(site.credentialId))
  await session.connect()
  ctx.log('info', `已连接服务器 ${site.credentialId ? '' : ''}${site.domain || site.url}`)

  try {
    // 1. 环境探测
    ctx.progress(8, '探测服务器环境')
    const env = await detectEnv(session)
    ctx.log('info', `系统：${env.osPretty || env.os} · 包管理：${env.pkg ?? '未知'} · 面板：${env.panel}`)

    // 2. 安装环境
    ctx.progress(18, '安装 Web 环境')
    await installStack(ctx, session, env)

    // 3. PHP / 目录 / 数据库
    ctx.progress(30, '准备 WordPress 目录与数据库')
    const domain = site.domain.trim()
    const wpPath = env.panel === 'baota'
      ? `/www/wwwroot/${domain || site.name}`
      : env.panel === '1panel'
        ? `/opt/1panel/www/sites/${domain || site.name}`
        : `/var/www/${domain || site.name.replace(/[^a-zA-Z0-9-]/g, '-').toLowerCase() || 'site'}`

    const phpVersionOut = await session.exec('php -r "echo PHP_VERSION;"')
    const phpVersion = phpVersionOut.stdout.trim() || undefined
    const phpSocket = env.pkg === 'dnf' ? '/run/php-fpm/www.sock' : `/run/php/php${(phpVersion ?? '8.2').split('.').slice(0, 2).join('.')}-fpm.sock`

    await run(ctx, session, '创建站点目录', `mkdir -p ${JSON.stringify(wpPath)}`)

    const dbName = `wp_${randomToken(4)}`
    const dbUser = `wp_${randomToken(4)}`
    const dbPass = randomToken(10)
    await run(
      ctx,
      session,
      '创建数据库与用户',
      `mysql -N -B -e "CREATE DATABASE IF NOT EXISTS ${dbName} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE USER IF NOT EXISTS '${dbUser}'@'localhost' IDENTIFIED BY '${dbPass}'; GRANT ALL PRIVILEGES ON ${dbName}.* TO '${dbUser}'@'localhost'; FLUSH PRIVILEGES;"`,
      env.panel === 'none'
    )

    // 4. wp-cli + WordPress
    ctx.progress(45, '下载并安装 WordPress')
    await ensureWpCli(ctx, session)

    const adminUser = 'admin'
    const adminPass = randomToken(8)
    const adminEmail = domain ? `admin@${domain}` : 'admin@example.com'
    const wp = `wp --path=${JSON.stringify(wpPath)} --allow-root`

    const alreadyInstalled = await session.exec(`test -f ${JSON.stringify(`${wpPath}/wp-config.php`)} && echo yes || echo no`)
    if (!alreadyInstalled.stdout.includes('yes')) {
      await run(ctx, session, '下载 WordPress 核心', `${wp} core download --quiet`, false)
      await run(
        ctx,
        session,
        '生成 wp-config.php',
        `${wp} config create --dbname=${JSON.stringify(dbName)} --dbuser=${JSON.stringify(dbUser)} --dbpass=${JSON.stringify(dbPass)} --dbhost=127.0.0.1 --skip-check --quiet`,
        false
      )
      await run(
        ctx,
        session,
        '执行 WordPress 安装',
        `${wp} core install --url=${JSON.stringify(site.url || `http://${domain}`)} --title=${JSON.stringify(site.name)} --admin_user=${JSON.stringify(adminUser)} --admin_password=${JSON.stringify(adminPass)} --admin_email=${JSON.stringify(adminEmail)} --skip-email --quiet`,
        false
      )
    } else {
      ctx.log('warn', '检测到已有 wp-config.php，跳过 WordPress 安装')
    }

    await run(ctx, session, '设置固定链接', `${wp} rewrite structure '/%postname%/' --quiet`, false)

    // 5. Web 配置
    ctx.progress(62, '配置 Nginx 与路径')
    if (env.panel === 'none') {
      const conf = buildNginxConf(domain, wpPath, phpSocket)
      const tmpConf = `/tmp/worldpress-${siteId}.conf`
      await session.writeRemoteFile(tmpConf, conf)
      await run(ctx, session, '写入 Nginx 站点配置', `mv ${JSON.stringify(tmpConf)} /etc/nginx/conf.d/worldpress-${siteId}.conf`)
      await run(ctx, session, '检查并重载 Nginx', 'nginx -t && systemctl reload nginx')
      const webUser = env.pkg === 'dnf' ? 'nginx' : 'www-data'
      await run(ctx, session, '设置站点目录权限', `chown -R ${webUser}:${webUser} ${JSON.stringify(wpPath)} && find ${JSON.stringify(wpPath)} -type d -exec chmod 755 {} \\;`)
    } else {
      ctx.log('warn', `面板模式：请确认站点 ${domain || site.name} 的站点目录指向 ${wpPath}，并选择 PHP + WordPress 伪静态`)
    }

    // 6. SSL（有域名才做）
    let sslNote = '未申请证书（没有域名）'
    if (domain) {
      ctx.progress(72, '申请 SSL 证书')
      try {
        if (env.pkg === 'apt') {
          await run(ctx, session, '安装 certbot', 'DEBIAN_FRONTEND=noninteractive apt-get install -y certbot python3-certbot-nginx')
        } else if (env.pkg === 'dnf') {
          await run(ctx, session, '安装 certbot', 'dnf install -y certbot python3-certbot-nginx')
        }
        await run(ctx, session, '申请 Let’s Encrypt 证书', `certbot --nginx -d ${JSON.stringify(domain)} -d ${JSON.stringify(`www.${domain}`)} --non-interactive --agree-tos -m ${JSON.stringify(adminEmail)} --redirect`)
        sslNote = '已申请 Let’s Encrypt 证书并强制 HTTPS'
      } catch (error) {
        ctx.log('warn', `SSL 申请失败（不影响站点）：${error instanceof Error ? error.message : String(error)}`)
        sslNote = 'SSL 申请失败，可稍后在站点里重试'
      }
    }

    // 7. WooCommerce（可选）
    if (withWoo) {
      ctx.progress(82, '安装 WooCommerce')
      await run(ctx, session, '安装并启用 WooCommerce', `${wp} plugin install woocommerce --activate --quiet`, false)
      patchSite(siteId, { woo_enabled: true })
    }

    // 8. 加固 + 应用密码
    ctx.progress(90, '安全加固与应用密码')
    await run(ctx, session, '禁止后台编辑主题/插件文件', `${wp} config set DISALLOW_FILE_EDIT true --raw --quiet`, false)
    const appPassOut = await run(ctx, session, '生成 WordPress 应用密码', `${wp} user application-password create ${JSON.stringify(adminUser)} worldpress --porcelain`, false)
    const appPassword = appPassOut.trim().split('\n').pop()?.trim() ?? ''
    if (appPassword) saveSiteAppPassword(siteId, appPassword)
    else ctx.log('warn', '没有拿到应用密码，后续 REST 管理需手动补填')

    const versionOut = await session.exec(`${wp} core version`)
    const wpVersion = versionOut.stdout.trim() || undefined

    patchSite(siteId, {
      status: 'ready',
      stack: env.panel === 'baota' ? 'panel-baota' : env.panel === '1panel' ? 'panel-1panel' : 'lemp',
      wp_path: wpPath,
      wp_user: adminUser,
      wp_version: wpVersion,
      php_version: phpVersion,
      ssl_expires_at: null
    })

    addAudit({ siteId, siteName: site.name, action: 'site.install', summary: `一键装站完成：${site.name}`, ok: true })
    ctx.progress(100, '安装完成')
    return { siteId, wpPath, wpVersion, phpVersion, adminUser, ssl: sslNote }
  } catch (error) {
    patchSite(siteId, { status: 'error' })
    addAudit({
      siteId,
      siteName: site.name,
      action: 'site.install',
      summary: `一键装站失败：${error instanceof Error ? error.message : String(error)}`,
      ok: false
    })
    throw error
  } finally {
    session.close()
  }
}
