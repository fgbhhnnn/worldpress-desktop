/**
 * 站点详情 · 商品：WooCommerce 商品列表、增改、删除。
 * 没装 WooCommerce / 没配密钥时，把后端返回的中文错误直接提示出来。
 */
import { useCallback, useEffect, useState } from 'react'
import type { SiteRecord, WooProduct } from '@shared/types'
import type { Navigate } from '../../../../app/router'
import { Badge } from '../../../../components/badge/Badge'
import { Button } from '../../../../components/button/Button'
import { Field } from '../../../../components/field/Field'
import { Modal } from '../../../../components/modal/Modal'
import { toErrorMessage } from '../../../../lib/format'

export interface ProductsTabProps {
  site: SiteRecord
  navigate: Navigate
}

interface Draft {
  id?: number
  name: string
  sku: string
  price: string
  status: string
  description: string
}

export function ProductsTab({ site, navigate }: ProductsTabProps) {
  const [items, setItems] = useState<WooProduct[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setItems(await window.worldpress.products.list(site.id))
      setError(null)
    } catch (err) {
      setError(toErrorMessage(err))
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [site.id])

  useEffect(() => {
    void load()
  }, [load])

  const save = async (): Promise<void> => {
    if (!draft) return
    setSaving(true)
    try {
      await window.worldpress.products.save(site.id, {
        id: draft.id,
        name: draft.name,
        sku: draft.sku,
        price: draft.price || undefined,
        status: draft.status || undefined,
        description: draft.description || undefined
      })
      setDraft(null)
      await load()
    } catch (err) {
      setError(toErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (item: WooProduct): Promise<void> => {
    if (!window.confirm(`确定删除商品「${item.name}」吗？`)) return
    try {
      await window.worldpress.products.remove(site.id, item.id)
      await load()
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  return (
    <div className="form-stack">
      <div className="toolbar">
        <Button size="sm" variant="ghost" onClick={() => void load()}>
          刷新
        </Button>
        <div className="toolbar__spacer" />
        <Button size="sm" variant="outline" onClick={() => navigate('batch')}>
          批量导入 CSV
        </Button>
        <Button
          size="sm"
          icon="plus"
          onClick={() => setDraft({ name: '', sku: '', price: '', status: 'draft', description: '' })}
        >
          新增商品
        </Button>
      </div>

      {error && (
        <div className="warn-box">
          {error}
          {!site.wooEnabled && '（可在一键装站时勾选「同时安装 WooCommerce」，或到「设置」Tab 补填 WooCommerce 密钥）'}
        </div>
      )}
      {loading && <p className="hint">加载中…</p>}

      <table className="data-table">
        <thead>
          <tr>
            <th>商品</th>
            <th>SKU</th>
            <th>价格</th>
            <th>库存</th>
            <th>状态</th>
            <th aria-label="操作" />
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={6} className="data-table__empty">
                暂无商品
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr key={item.id}>
                <td>{item.name}</td>
                <td className="data-table__mono">{item.sku || '—'}</td>
                <td className="data-table__mono">{item.price || '—'}</td>
                <td>{item.stockQuantity === null ? '—' : item.stockQuantity}</td>
                <td>
                  <Badge tone={item.status === 'publish' ? 'success' : 'neutral'}>
                    {item.status === 'publish' ? '上架' : item.status === 'draft' ? '草稿' : item.status}
                  </Badge>
                </td>
                <td>
                  <div className="data-table__actions">
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="edit"
                      onClick={() =>
                        setDraft({
                          id: item.id,
                          name: item.name,
                          sku: item.sku,
                          price: item.price,
                          status: item.status,
                          description: ''
                        })
                      }
                    >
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
        title={draft?.id ? '编辑商品' : '新增商品'}
        onClose={() => setDraft(null)}
        width={560}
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
            <Field label="商品名称" required>
              <input type="text" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            </Field>
            <Field label="SKU">
              <input type="text" value={draft.sku} onChange={(event) => setDraft({ ...draft, sku: event.target.value })} />
            </Field>
            <Field label="价格">
              <input type="text" value={draft.price} onChange={(event) => setDraft({ ...draft, price: event.target.value })} placeholder="39.00" />
            </Field>
            <Field label="状态">
              <select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
                <option value="draft">草稿</option>
                <option value="publish">上架</option>
              </select>
            </Field>
            <Field label="描述">
              <textarea
                rows={4}
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  )
}
