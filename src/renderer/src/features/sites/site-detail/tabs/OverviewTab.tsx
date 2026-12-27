/**
 * 站点详情 · 概览：基础信息、健康状态、一键装站、套模板、健康检查。
 */
import { useEffect, useState } from 'react'
import type { SiteRecord, SiteTemplate } from '@shared/types'
import { Badge } from '../../../../components/badge/Badge'
import { Button } from '../../../../components/button/Button'
import { Card } from '../../../../components/card/Card'
import { Field } from '../../../../components/field/Field'
import { formatTime, toErrorMessage } from '../../../../lib/format'
import { useTaskStore } from '../../../../stores/useTaskStore'
import { STACK_LABEL } from '../../site-status'

export interface OverviewTabProps {
  site: SiteRecord
  reload: () => Promise<void>
}

export function OverviewTab({ site, reload }: OverviewTabProps) {
  const createTask = useTaskStore((state) => state.createTask)
  const [templates, setTemplates] = useState<SiteTemplate[]>([])
  const [templateId, setTemplateId] = useState('')
  const [withWoo, setWithWoo] = useState(site.wooEnabled)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [healthNote, setHealthNote] = useState<string | null>(null)

  useEffect(() => {
    void window.worldpress.templates
      .list()
      .then((list) => {
        setTemplates(list.filter((item) => item.enabled))
        if (list.length > 0) setTemplateId((current) => current || list.find((item) => item.enabled)?.id || '')
      })
      .catch(() => undefined)
  }, [])

  const installing = site.status === 'installing'
  const canInstall = !site.isDemo && (site.status === 'new' || site.status === 'error')

  /** 启动一键装站任务 */
  const startInstall = async (): Promise<void> => {
    setError(null)
    if (!site.credentialId) {
      setError('还没有选服务器凭据：到「设置」Tab 先绑定一台服务器')
      return
    }
    setBusy('install')
    await createTask('site.install', `一键装站：${site.name}`, { siteId: site.id, withWoo })
    setBusy(null)
    await reload()
  }

  /** 健康检查（任务里跑） */
  const runHealth = async (): Promise<void> => {
    setBusy('health')
    await createTask('site.health', `健康检查：${site.name}`, { siteId: site.id })
    setBusy(null)
  }

  /** 立即看一次（同步返回，不等任务） */
  const quickCheck = async (): Promise<void> => {
    try {
      const health = await window.worldpress.system.checkSite(site.id)
      setHealthNote(health.ok ? '站点可访问' : (health.notes ?? ['检查未通过']).join('；'))
      await reload()
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  /** 套用模板（任务） */
  const applyTemplate = async (): Promise<void> => {
    if (!templateId) return
    setBusy('template')
    await createTask('template.apply', `套用模板：${site.name}`, { siteId: site.id, templateId })
    setBusy(null)
  }

  return (
    <>
      {site.isDemo && (
        <p className="info-box">
          这是演示站点：数据来自本地演示数据（不连服务器），用来体验内容、商品、AI 助手等功能。
        </p>
      )}
      {error && <p className="error-text">{error}</p>}

      <Card title="基础信息">
        <div className="kv-grid">
          <div className="kv-grid__item">
            <span className="kv-grid__label">域名 / 地址</span>
            <span className="kv-grid__value">{site.domain || site.url || '未配置'}</span>
          </div>
          <div className="kv-grid__item">
            <span className="kv-grid__label">安装方式</span>
            <span className="kv-grid__value">{STACK_LABEL[site.stack]}</span>
          </div>
          <div className="kv-grid__item">
            <span className="kv-grid__label">站点目录</span>
            <span className="kv-grid__value kv-grid__value--mono">{site.wpPath ?? '—'}</span>
          </div>
          <div className="kv-grid__item">
            <span className="kv-grid__label">WordPress 版本</span>
            <span className="kv-grid__value">{site.wpVersion ?? '—'}</span>
          </div>
          <div className="kv-grid__item">
            <span className="kv-grid__label">PHP 版本</span>
            <span className="kv-grid__value">{site.phpVersion ?? '—'}</span>
          </div>
          <div className="kv-grid__item">
            <span className="kv-grid__label">管理员</span>
            <span className="kv-grid__value">{site.wpUser ?? '—'}</span>
          </div>
          <div className="kv-grid__item">
            <span className="kv-grid__label">WooCommerce</span>
            <span className="kv-grid__value">{site.wooEnabled ? '已启用' : '未启用'}</span>
          </div>
          <div className="kv-grid__item">
            <span className="kv-grid__label">REST 接入</span>
            <span className="kv-grid__value">
              <Badge tone={site.hasAppPassword ? 'success' : 'neutral'}>
                {site.hasAppPassword ? '应用密码已保存' : '未配置应用密码'}
              </Badge>
            </span>
          </div>
          <div className="kv-grid__item">
            <span className="kv-grid__label">最近检查</span>
            <span className="kv-grid__value">{formatTime(site.lastCheckedAt)}</span>
          </div>
          <div className="kv-grid__item">
            <span className="kv-grid__label">健康状态</span>
            <span className="kv-grid__value">
              {site.health ? (
                <Badge tone={site.health.ok ? 'success' : 'danger'}>{site.health.ok ? '正常' : '异常'}</Badge>
              ) : (
                '—'
              )}
            </span>
          </div>
        </div>
        {site.health?.notes && site.health.notes.length > 0 && (
          <p className="hint">检查备注：{site.health.notes.join('；')}</p>
        )}
        {healthNote && <p className="hint">{healthNote}</p>}
        <div className="row-actions">
          <Button variant="outline" loading={busy === 'health'} onClick={() => void runHealth()}>
            健康检查（任务）
          </Button>
          <Button variant="ghost" onClick={() => void quickCheck()}>
            立即检查一次
          </Button>
        </div>
      </Card>

      {canInstall && (
        <Card title="一键装站" subtitle="装环境 → 建库 → 装 WordPress → 配 Nginx → SSL → 应用密码；支持 Ubuntu / Debian / Rocky / Alma 9，检测到宝塔 / 1Panel 走面板模式">
          <div className="form-stack">
            <label className="row-actions">
              <input type="checkbox" checked={withWoo} onChange={(event) => setWithWoo(event.target.checked)} />
              <span>同时安装 WooCommerce（商城 / 商品管理需要）</span>
            </label>
            <div className="row-actions">
              <Button icon="rocket" loading={busy === 'install' || installing} onClick={() => void startInstall()}>
                {installing ? '安装中…' : '一键装站'}
              </Button>
              <span className="hint">进度和日志在右下角任务中心里看</span>
            </div>
          </div>
        </Card>
      )}

      {!site.isDemo && site.status === 'ready' && (
        <Card title="套用模板" subtitle="主题 + 插件 + 示例页面，一键应用到当前站点">
          <div className="row-actions">
            <select value={templateId} onChange={(event) => setTemplateId(event.target.value)} style={{ maxWidth: 320 }}>
              {templates.length === 0 && <option value="">模板库是空的</option>}
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name}（{tpl.category}）
                </option>
              ))}
            </select>
            <Button variant="outline" loading={busy === 'template'} disabled={!templateId} onClick={() => void applyTemplate()}>
              套用模板
            </Button>
          </div>
        </Card>
      )}

      <Card title="更多操作">
        <div className="row-actions">
          <Button
            variant="outline"
            onClick={() => {
              const label = window.prompt('快照备注', '手动快照')
              if (label === null) return
              void createTask('snapshot.create', `打快照：${site.name}`, { siteId: site.id, label })
            }}
          >
            创建快照
          </Button>
        </div>
      </Card>
    </>
  )
}
