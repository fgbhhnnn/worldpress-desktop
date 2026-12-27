/**
 * 站点页：站点列表 + 新建站点 + 演示站点 + 服务器凭据管理（SSH）。
 * 点「详情」进站点详情（#/site/<id>），装站、内容、商品、快照都在详情页里。
 */
import { useCallback, useEffect, useState } from 'react'
import type { CredentialRecord, SiteRecord } from '@shared/types'
import type { Navigate } from '../../app/router'
import { Badge } from '../../components/badge/Badge'
import { Button } from '../../components/button/Button'
import { Card } from '../../components/card/Card'
import { EmptyState } from '../../components/empty-state/EmptyState'
import { PageHeader } from '../../components/page-header/PageHeader'
import { formatTime, toErrorMessage } from '../../lib/format'
import { CredentialFormModal } from './components/CredentialFormModal'
import { SiteCreateModal } from './components/SiteCreateModal'
import { SITE_STATUS_META, STACK_LABEL } from './site-status'
import './SitesPage.scss'

export interface SitesPageProps {
  navigate: Navigate
}

export function SitesPage({ navigate }: SitesPageProps) {
  const [sites, setSites] = useState<SiteRecord[]>([])
  const [credentials, setCredentials] = useState<CredentialRecord[]>([])
  const [error, setError] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [credOpen, setCredOpen] = useState(false)
  const [editingCred, setEditingCred] = useState<CredentialRecord | null>(null)
  const [busy, setBusy] = useState(false)

  /** 拉站点 + 凭据 */
  const load = useCallback(async () => {
    try {
      const [siteList, credList] = await Promise.all([
        window.worldpress.sites.list(),
        window.worldpress.credentials.list()
      ])
      setSites(siteList)
      setCredentials(credList)
      setError(null)
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  /** 建演示站点（不连服务器，本地数据） */
  const createDemo = async (): Promise<void> => {
    setBusy(true)
    try {
      const site = await window.worldpress.sites.createDemo('演示站点')
      await load()
      navigate('site', site.id)
    } catch (err) {
      setError(toErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const removeSite = async (site: SiteRecord): Promise<void> => {
    if (!window.confirm(`确定删除站点「${site.name}」吗？快照记录也会一起删。`)) return
    try {
      await window.worldpress.sites.remove(site.id)
      await load()
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  const removeCred = async (cred: CredentialRecord): Promise<void> => {
    if (!window.confirm(`确定删除服务器凭据「${cred.label}」吗？`)) return
    try {
      await window.worldpress.credentials.remove(cred.id)
      await load()
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  return (
    <div className="sites-page">
      <PageHeader
        title="站点"
        description="一个站点 = 一台服务器上的一个 WordPress。没有服务器就先点「添加演示站点」体验界面。"
        actions={
          <>
            <Button variant="outline" icon="rocket" loading={busy} onClick={() => void createDemo()}>
              添加演示站点
            </Button>
            <Button icon="plus" onClick={() => setCreateOpen(true)}>
              新建站点
            </Button>
          </>
        }
      />

      {error && <p className="error-text">{error}</p>}

      <Card padded={false}>
        {sites.length === 0 ? (
          <EmptyState
            icon="globe"
            title="还没有站点"
            description="先新建一个站点（选服务器凭据 + 域名），或者加一个本地演示站点看看各项功能。"
            action={
              <Button icon="plus" onClick={() => setCreateOpen(true)}>
                新建站点
              </Button>
            }
          />
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>站点</th>
                <th>状态</th>
                <th>方式</th>
                <th>WordPress</th>
                <th>最近检查</th>
                <th aria-label="操作" />
              </tr>
            </thead>
            <tbody>
              {sites.map((site) => {
                const meta = SITE_STATUS_META[site.status]
                return (
                  <tr key={site.id}>
                    <td>
                      <button type="button" className="sites-page__link" onClick={() => navigate('site', site.id)}>
                        {site.name}
                      </button>
                      <div className="sites-page__sub">{site.domain || site.url || '未配置域名'}</div>
                    </td>
                    <td>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </td>
                    <td>{STACK_LABEL[site.stack]}</td>
                    <td className="data-table__mono">{site.wpVersion ?? '—'}</td>
                    <td className="data-table__time">{formatTime(site.lastCheckedAt)}</td>
                    <td>
                      <div className="data-table__actions">
                        <Button size="sm" variant="ghost" onClick={() => navigate('site', site.id)}>
                          详情
                        </Button>
                        <Button size="sm" variant="ghost" icon="trash" onClick={() => void removeSite(site)}>
                          删除
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>

      <Card
        title="服务器凭据（SSH）"
        subtitle="密码 / 私钥只存密文（系统钥匙串加密），界面和日志里都看不到明文"
        actions={
          <Button
            size="sm"
            variant="outline"
            icon="plus"
            onClick={() => {
              setEditingCred(null)
              setCredOpen(true)
            }}
          >
            添加凭据
          </Button>
        }
        padded={false}
      >
        {credentials.length === 0 ? (
          <p className="sites-page__empty">还没有服务器凭据。新建站点之前先在这里存一台服务器的 SSH 账号。</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>名称</th>
                <th>地址</th>
                <th>用户名</th>
                <th>认证</th>
                <th>密钥</th>
                <th aria-label="操作" />
              </tr>
            </thead>
            <tbody>
              {credentials.map((cred) => (
                <tr key={cred.id}>
                  <td>{cred.label}</td>
                  <td className="data-table__mono">
                    {cred.host}:{cred.port}
                  </td>
                  <td>{cred.username}</td>
                  <td>
                    <Badge tone="neutral">{cred.authType === 'key' ? '私钥' : '密码'}</Badge>
                  </td>
                  <td>
                    <Badge tone={cred.hasSecret ? 'success' : 'danger'}>{cred.hasSecret ? '已加密' : '缺失'}</Badge>
                  </td>
                  <td>
                    <div className="data-table__actions">
                      <Button
                        size="sm"
                        variant="ghost"
                        icon="edit"
                        onClick={() => {
                          setEditingCred(cred)
                          setCredOpen(true)
                        }}
                      >
                        编辑
                      </Button>
                      <Button size="sm" variant="ghost" icon="trash" onClick={() => void removeCred(cred)}>
                        删除
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <SiteCreateModal
        open={createOpen}
        credentials={credentials}
        onClose={() => setCreateOpen(false)}
        onCreated={(site) => {
          setCreateOpen(false)
          void load()
          navigate('site', site.id)
        }}
      />

      <CredentialFormModal
        open={credOpen}
        initial={editingCred}
        onClose={() => setCredOpen(false)}
        onSaved={() => void load()}
      />
    </div>
  )
}
