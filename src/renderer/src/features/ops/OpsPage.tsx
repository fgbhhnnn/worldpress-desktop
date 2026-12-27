/**
 * 运维页：站点健康巡检（一键检查全部）+ 操作审计日志。
 */
import { useCallback, useEffect, useState } from 'react'
import type { AuditRecord, SiteHealth, SiteRecord } from '@shared/types'
import type { Navigate } from '../../app/router'
import { Badge } from '../../components/badge/Badge'
import { Button } from '../../components/button/Button'
import { Card } from '../../components/card/Card'
import { PageHeader } from '../../components/page-header/PageHeader'
import { formatTime, toErrorMessage } from '../../lib/format'
import { SITE_STATUS_META } from '../sites/site-status'
import './OpsPage.scss'

export interface OpsPageProps {
  navigate: Navigate
}

export function OpsPage({ navigate }: OpsPageProps) {
  const [sites, setSites] = useState<SiteRecord[]>([])
  const [health, setHealth] = useState<Record<string, SiteHealth>>({})
  const [audit, setAudit] = useState<AuditRecord[]>([])
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)

  const load = useCallback(async () => {
    try {
      const [siteList, auditList] = await Promise.all([
        window.worldpress.sites.list(),
        window.worldpress.audit.list(100)
      ])
      setSites(siteList)
      setAudit(auditList)
      setHealth(Object.fromEntries(siteList.filter((site) => site.health).map((site) => [site.id, site.health as SiteHealth])))
      setError(null)
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  /** 逐个站点检查（同步，串行） */
  const checkAll = async (): Promise<void> => {
    setChecking(true)
    setError(null)
    const next: Record<string, SiteHealth> = { ...health }
    for (const site of sites) {
      try {
        next[site.id] = await window.worldpress.system.checkSite(site.id)
      } catch (err) {
        next[site.id] = { ok: false, checkedAt: new Date().toISOString(), notes: [toErrorMessage(err)] }
      }
      setHealth({ ...next })
    }
    setChecking(false)
    await load()
  }

  return (
    <div className="ops-page">
      <PageHeader
        title="运维"
        description="站点健康巡检 + 操作审计。批量更新 / 安全更新等专业模式功能在站点表里按站点操作。"
        actions={
          <Button icon="shield" loading={checking} onClick={() => void checkAll()}>
            检查全部站点
          </Button>
        }
      />

      {error && <p className="error-text">{error}</p>}

      <Card title="站点健康" subtitle="点站点名进详情；健康检查会记录到站点里" padded={false}>
        <table className="data-table">
          <thead>
            <tr>
              <th>站点</th>
              <th>状态</th>
              <th>健康</th>
              <th>上次检查</th>
              <th>备注</th>
            </tr>
          </thead>
          <tbody>
            {sites.length === 0 ? (
              <tr>
                <td colSpan={5} className="data-table__empty">
                  还没有站点
                </td>
              </tr>
            ) : (
              sites.map((site) => {
                const h = health[site.id]
                const meta = SITE_STATUS_META[site.status]
                return (
                  <tr key={site.id}>
                    <td>
                      <button type="button" className="ops-page__link" onClick={() => navigate('site', site.id)}>
                        {site.name}
                      </button>
                      <div className="ops-page__sub">{site.domain || site.url || '演示'}</div>
                    </td>
                    <td>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </td>
                    <td>
                      {h ? (
                        <Badge tone={h.ok ? 'success' : 'danger'}>{h.ok ? '正常' : '异常'}</Badge>
                      ) : (
                        <span className="hint">未检查</span>
                      )}
                    </td>
                    <td className="data-table__time">{formatTime(h?.checkedAt ?? site.lastCheckedAt)}</td>
                    <td className="ops-page__notes">{(h?.notes ?? []).join('；') || '—'}</td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </Card>

      <Card title="操作审计" subtitle="最近 100 条（装站、套模板、快照、改价、建草稿等）" padded={false}>
        <table className="data-table">
          <thead>
            <tr>
              <th>时间</th>
              <th>站点</th>
              <th>动作</th>
              <th>结果</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            {audit.length === 0 ? (
              <tr>
                <td colSpan={5} className="data-table__empty">
                  还没有操作记录
                </td>
              </tr>
            ) : (
              audit.map((item) => (
                <tr key={item.id}>
                  <td className="data-table__time">{formatTime(item.at)}</td>
                  <td>{item.siteName ?? '—'}</td>
                  <td className="data-table__mono">{item.action}</td>
                  <td>
                    <Badge tone={item.ok ? 'success' : 'danger'}>{item.ok ? '成功' : '失败'}</Badge>
                  </td>
                  <td>{item.summary}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  )
}
