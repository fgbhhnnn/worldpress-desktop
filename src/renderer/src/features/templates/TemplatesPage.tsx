/**
 * 模板库：WordPress 站点模板（主题 + 插件 + 示例页面）。
 * 用户可以套用到站点；管理员（本机）可以上传 zip 模板包、启停、删除上传的模板。
 */
import { useCallback, useEffect, useState } from 'react'
import type { SiteRecord, SiteTemplate } from '@shared/types'
import type { Navigate } from '../../app/router'
import { Badge } from '../../components/badge/Badge'
import { Button } from '../../components/button/Button'
import { EmptyState } from '../../components/empty-state/EmptyState'
import { Modal } from '../../components/modal/Modal'
import { PageHeader } from '../../components/page-header/PageHeader'
import { toErrorMessage } from '../../lib/format'
import { useTaskStore } from '../../stores/useTaskStore'
import { UploadTemplateModal } from './components/UploadTemplateModal'
import './TemplatesPage.scss'

export interface TemplatesPageProps {
  navigate: Navigate
}

/** 模板来源的中文名 */
const SOURCE_LABEL: Record<SiteTemplate['source'], string> = {
  builtin: '内置',
  uploaded: '后台上传',
  ai: 'AI 生成'
}

export function TemplatesPage({ navigate }: TemplatesPageProps) {
  const createTask = useTaskStore((state) => state.createTask)
  const [templates, setTemplates] = useState<SiteTemplate[]>([])
  const [sites, setSites] = useState<SiteRecord[]>([])
  const [error, setError] = useState<string | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [applying, setApplying] = useState<SiteTemplate | null>(null)
  const [siteId, setSiteId] = useState('')

  const load = useCallback(async () => {
    try {
      const [tpl, siteList] = await Promise.all([window.worldpress.templates.list(), window.worldpress.sites.list()])
      setTemplates(tpl)
      setSites(siteList)
      setError(null)
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const toggle = async (tpl: SiteTemplate): Promise<void> => {
    try {
      await window.worldpress.templates.toggle(tpl.id, !tpl.enabled)
      await load()
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  const remove = async (tpl: SiteTemplate): Promise<void> => {
    if (!window.confirm(`确定删除模板「${tpl.name}」吗？`)) return
    try {
      await window.worldpress.templates.remove(tpl.id)
      await load()
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  const openApply = (tpl: SiteTemplate): void => {
    const usable = sites.filter((site) => site.status === 'ready' || site.isDemo)
    setSiteId(usable[0]?.id ?? '')
    setApplying(tpl)
  }

  /** 本地预览：本机跑一套 WordPress，进度看任务中心，装好后自动打开浏览器 */
  const preview = async (tpl: SiteTemplate): Promise<void> => {
    await createTask('template.preview', `本地预览「${tpl.name}」`, { templateId: tpl.id })
  }

  const confirmApply = async (): Promise<void> => {
    if (!applying || !siteId) return
    const target = sites.find((site) => site.id === siteId)
    setApplying(null)
    await createTask('template.apply', `套用模板「${applying.name}」→ ${target?.name ?? ''}`, {
      siteId,
      templateId: applying.id
    })
  }

  return (
    <div className="templates-page">
      <PageHeader
        title="模板库"
        description="WordPress 站点模板：主题 + 插件 + 示例页面。可以先在本机预览（不用服务器），满意了再套到站点上。"
        actions={
          <Button icon="plus" onClick={() => setUploadOpen(true)}>
            上传模板
          </Button>
        }
      />

      {error && <p className="error-text">{error}</p>}

      {templates.length === 0 ? (
        <EmptyState icon="image" title="模板库是空的" description="点「上传模板」传入一个 zip 模板包。" />
      ) : (
        <div className="templates-grid">
          {templates.map((tpl) => (
            <article key={tpl.id} className={`template-card ${tpl.enabled ? '' : 'template-card--off'}`}>
              <div className="template-card__preview" style={{ background: tpl.palette[0] }}>
                <span style={{ color: tpl.palette[1] }}>{tpl.name.slice(0, 2)}</span>
                <i style={{ background: tpl.palette[2] }} />
              </div>
              <div className="template-card__body">
                <div className="template-card__title-row">
                  <h3>{tpl.name}</h3>
                  <Badge tone="neutral">{tpl.category}</Badge>
                </div>
                <p className="template-card__desc">{tpl.description || '（没有描述）'}</p>
                <div className="template-card__meta">
                  <span>主题：{tpl.theme}</span>
                  <span>插件：{tpl.plugins.length ? tpl.plugins.join('、') : '无'}</span>
                  <span>示例页面：{tpl.pages.length} 个</span>
                </div>
                <div className="template-card__footer">
                  <Badge tone={tpl.source === 'builtin' ? 'info' : 'success'}>{SOURCE_LABEL[tpl.source]}</Badge>
                  <div className="template-card__actions">
                    <Button size="sm" variant="ghost" disabled={!tpl.enabled} onClick={() => void preview(tpl)}>
                      本地预览
                    </Button>
                    <Button size="sm" disabled={!tpl.enabled} onClick={() => openApply(tpl)}>
                      套用到站点
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void toggle(tpl)}>
                      {tpl.enabled ? '停用' : '启用'}
                    </Button>
                    {tpl.source !== 'builtin' && (
                      <Button size="sm" variant="ghost" icon="trash" onClick={() => void remove(tpl)} />
                    )}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <UploadTemplateModal open={uploadOpen} onClose={() => setUploadOpen(false)} onUploaded={() => void load()} />

      <Modal
        open={applying !== null}
        title={`套用模板：${applying?.name ?? ''}`}
        onClose={() => setApplying(null)}
        width={460}
        footer={
          <>
            <Button variant="ghost" onClick={() => setApplying(null)}>
              取消
            </Button>
            <Button disabled={!siteId} onClick={() => void confirmApply()}>
              开始套用
            </Button>
          </>
        }
      >
        <div className="form-stack">
          <p className="hint">选一个已就绪的站点（演示站点也可以，会展示步骤但不改东西）。</p>
          <select value={siteId} onChange={(event) => setSiteId(event.target.value)}>
            <option value="">选择站点…</option>
            {sites
              .filter((site) => site.status === 'ready' || site.isDemo)
              .map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}（{site.domain || '演示'}）
                </option>
              ))}
          </select>
          {sites.filter((site) => site.status === 'ready' || site.isDemo).length === 0 && (
            <p className="warn-box">还没有就绪的站点，先去「站点」里建一个。</p>
          )}
          <Button variant="ghost" size="sm" onClick={() => navigate('sites')}>
            去站点列表
          </Button>
        </div>
      </Modal>
    </div>
  )
}
