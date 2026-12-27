/**
 * 站点详情页：#/site/<id>
 * 六个 Tab：概览、内容、商品、快照、日志、设置。数据由各 Tab 自己拉。
 */
import { useCallback, useEffect, useState } from 'react'
import type { SiteRecord } from '@shared/types'
import type { Navigate } from '../../../app/router'
import { Badge } from '../../../components/badge/Badge'
import { Button } from '../../../components/button/Button'
import { PageHeader } from '../../../components/page-header/PageHeader'
import { toErrorMessage } from '../../../lib/format'
import { SITE_STATUS_META, STACK_LABEL } from '../site-status'
import { ContentTab } from './tabs/ContentTab'
import { LogsTab } from './tabs/LogsTab'
import { OverviewTab } from './tabs/OverviewTab'
import { ProductsTab } from './tabs/ProductsTab'
import { SettingsTab } from './tabs/SettingsTab'
import { SnapshotsTab } from './tabs/SnapshotsTab'
import './SiteDetailPage.scss'

export interface SiteDetailPageProps {
  siteId: string
  navigate: Navigate
}

type TabId = 'overview' | 'content' | 'products' | 'snapshots' | 'logs' | 'settings'

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'overview', label: '概览' },
  { id: 'content', label: '内容' },
  { id: 'products', label: '商品' },
  { id: 'snapshots', label: '快照' },
  { id: 'logs', label: '日志' },
  { id: 'settings', label: '设置' }
]

export function SiteDetailPage({ siteId, navigate }: SiteDetailPageProps) {
  const [site, setSite] = useState<SiteRecord | null>(null)
  const [tab, setTab] = useState<TabId>('overview')
  const [error, setError] = useState<string | null>(null)

  /** 重新拉站点（子 Tab 操作后也会调） */
  const reload = useCallback(async () => {
    try {
      const fresh = await window.worldpress.sites.get(siteId)
      setSite(fresh)
      setError(null)
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [siteId])

  useEffect(() => {
    setTab('overview')
    void reload()
  }, [reload])

  if (error) {
    return (
      <div className="site-detail">
        <p className="error-text">{error}</p>
        <Button variant="outline" onClick={() => navigate('sites')}>
          返回站点列表
        </Button>
      </div>
    )
  }

  if (!site) {
    return <p className="hint">加载中…</p>
  }

  const meta = SITE_STATUS_META[site.status]

  return (
    <div className="site-detail">
      <PageHeader
        title={site.name}
        description={`${site.domain || site.url || '未配置域名'} · ${STACK_LABEL[site.stack]}`}
        actions={
          <>
            <Badge tone={meta.tone}>{meta.label}</Badge>
            <Button variant="outline" icon="chevron-right" onClick={() => navigate('sites')}>
              全部站点
            </Button>
          </>
        }
      />

      <div className="site-detail__tabs" role="tablist">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`site-detail__tab ${tab === item.id ? 'site-detail__tab--active' : ''}`.trim()}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="site-detail__body">
        {tab === 'overview' && <OverviewTab site={site} reload={reload} />}
        {tab === 'content' && <ContentTab site={site} />}
        {tab === 'products' && <ProductsTab site={site} navigate={navigate} />}
        {tab === 'snapshots' && <SnapshotsTab site={site} />}
        {tab === 'logs' && <LogsTab siteId={site.id} />}
        {tab === 'settings' && (
          <SettingsTab
            site={site}
            reload={reload}
            onDeleted={() => {
              navigate('sites')
            }}
          />
        )}
      </div>
    </div>
  )
}
