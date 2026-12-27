/**
 * 站点详情 · 内容：文章 / 页面的列表、编辑、新建、删除。
 * 演示站点走本地演示数据；真实站点走 WordPress REST（应用密码）。
 */
import { useCallback, useEffect, useState } from 'react'
import type { SiteRecord, WpPostSummary } from '@shared/types'
import { Badge } from '../../../../components/badge/Badge'
import { Button } from '../../../../components/button/Button'
import { Field } from '../../../../components/field/Field'
import { Modal } from '../../../../components/modal/Modal'
import { formatTime, toErrorMessage } from '../../../../lib/format'

export interface ContentTabProps {
  site: SiteRecord
}

interface Draft {
  id?: number
  title: string
  status: string
  content: string
}

export function ContentTab({ site }: ContentTabProps) {
  const [type, setType] = useState<'post' | 'page'>('post')
  const [items, setItems] = useState<WpPostSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setItems(await window.worldpress.posts.list(site.id, type))
    } catch (err) {
      setError(toErrorMessage(err))
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [site.id, type])

  useEffect(() => {
    void load()
  }, [load])

  const openEdit = async (item: WpPostSummary): Promise<void> => {
    try {
      const detail = await window.worldpress.posts.get(site.id, item.id, type)
      setDraft({ id: detail.id, title: detail.title, status: detail.status, content: detail.content })
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  const save = async (): Promise<void> => {
    if (!draft) return
    setSaving(true)
    try {
      await window.worldpress.posts.save(site.id, {
        id: draft.id,
        type,
        title: draft.title,
        content: draft.content,
        status: draft.status
      })
      setDraft(null)
      await load()
    } catch (err) {
      setError(toErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (item: WpPostSummary): Promise<void> => {
    if (!window.confirm(`确定删除「${item.title}」吗？`)) return
    try {
      await window.worldpress.posts.remove(site.id, item.id, type)
      await load()
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  return (
    <div className="form-stack">
      <div className="toolbar">
        <Button size="sm" variant={type === 'post' ? 'primary' : 'outline'} onClick={() => setType('post')}>
          文章
        </Button>
        <Button size="sm" variant={type === 'page' ? 'primary' : 'outline'} onClick={() => setType('page')}>
          页面
        </Button>
        <div className="toolbar__spacer" />
        <Button size="sm" variant="ghost" onClick={() => void load()}>
          刷新
        </Button>
        <Button size="sm" icon="plus" onClick={() => setDraft({ title: '', status: 'draft', content: '' })}>
          新建{type === 'post' ? '文章' : '页面'}
        </Button>
      </div>

      {error && <p className="error-text">{error}</p>}
      {loading && <p className="hint">加载中…</p>}

      <table className="data-table">
        <thead>
          <tr>
            <th>标题</th>
            <th>状态</th>
            <th>日期</th>
            <th aria-label="操作" />
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={4} className="data-table__empty">
                暂无内容
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr key={item.id}>
                <td>{item.title || '（无标题）'}</td>
                <td>
                  <Badge tone={item.status === 'publish' ? 'success' : 'neutral'}>
                    {item.status === 'publish' ? '已发布' : item.status === 'draft' ? '草稿' : item.status}
                  </Badge>
                </td>
                <td className="data-table__time">{formatTime(item.date)}</td>
                <td>
                  <div className="data-table__actions">
                    <Button size="sm" variant="ghost" icon="edit" onClick={() => void openEdit(item)}>
                      编辑
                    </Button>
                    <Button size="sm" variant="ghost" icon="trash" onClick={() => void remove(item)}>
                      删除
                    </Button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <Modal
        open={draft !== null}
        title={draft?.id ? `编辑${type === 'post' ? '文章' : '页面'}` : `新建${type === 'post' ? '文章' : '页面'}`}
        onClose={() => setDraft(null)}
        width={640}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              取消
            </Button>
            <Button loading={saving} onClick={() => void save()}>
              保存
            </Button>
          </>
        }
      >
        {draft && (
          <div className="form-stack">
            <Field label="标题" required>
              <input
                type="text"
                value={draft.title}
                onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              />
            </Field>
            <Field label="状态">
              <select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
                <option value="draft">草稿（不公开）</option>
                <option value="publish">发布</option>
                <option value="pending">待审</option>
                <option value="private">私密</option>
              </select>
            </Field>
            <Field label="正文（HTML）">
              <textarea
                rows={10}
                value={draft.content}
                onChange={(event) => setDraft({ ...draft, content: event.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  )
}
