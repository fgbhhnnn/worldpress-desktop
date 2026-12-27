/**
 * 站点页（P0）：先做服务器凭据的增删改查。
 * 真正的连接、装站、体检在 P1 上线；这里明确标了「P1 开放」。
 */
import { useCallback, useEffect, useState } from 'react'
import type { CredentialRecord } from '@shared/types'
import { Badge } from '../../components/badge/Badge'
import { Button } from '../../components/button/Button'
import { Card } from '../../components/card/Card'
import { EmptyState } from '../../components/empty-state/EmptyState'
import { PageHeader } from '../../components/page-header/PageHeader'
import { formatTime, toErrorMessage } from '../../lib/format'
import { CredentialFormModal } from './components/CredentialFormModal'
import './SitesPage.scss'

export function SitesPage() {
  const [items, setItems] = useState<CredentialRecord[]>([])
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CredentialRecord | null>(null)

  /** 重新拉凭据列表 */
  const load = useCallback(async () => {
    try {
      setItems(await window.worldpress.credentials.list())
      setError(null)
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const openCreate = (): void => {
    setEditing(null)
    setModalOpen(true)
  }

  const openEdit = (item: CredentialRecord): void => {
    setEditing(item)
    setModalOpen(true)
  }

  const handleRemove = async (item: CredentialRecord): Promise<void> => {
    const ok = window.confirm(`确定删除「${item.label}」的服务器凭据吗？删除后无法恢复。`)
    if (!ok) return
    try {
      await window.worldpress.credentials.remove(item.id)
      await load()
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  return (
    <div className="sites">
      <PageHeader
        title="站点"
        description="P0 先把服务器凭据存好（加密保存，不回显明文）。连接、体检、一键装站在 P1 上线。"
        actions={
          <Button icon="plus" onClick={openCreate}>
            添加服务器
          </Button>
        }
      />

      {error && <p className="sites__error">{error}</p>}

      <Card padded={false}>
        {items.length === 0 ? (
          <EmptyState
            icon="globe"
            title="还没有服务器"
            description="先把服务器的地址、端口、账号密码存进来，P1 上线后就能一键装站。"
            action={
              <Button icon="plus" onClick={openCreate}>
                添加服务器
              </Button>
            }
          />
        ) : (
          <table className="sites-table">
            <thead>
              <tr>
                <th>名称</th>
                <th>地址</th>
                <th>用户名</th>
                <th>认证方式</th>
                <th>密钥状态</th>
                <th>更新时间</th>
                <th aria-label="操作" />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="sites-table__label">{item.label}</td>
                  <td>
                    <span className="sites-table__mono">
                      {item.host}:{item.port}
                    </span>
                  </td>
                  <td>{item.username}</td>
                  <td>
                    <Badge tone="neutral">{item.authType === 'key' ? '私钥' : '密码'}</Badge>
                  </td>
                  <td>
                    <Badge tone={item.hasSecret ? 'success' : 'danger'}>
                      {item.hasSecret ? '已加密保存' : '缺少密钥'}
                    </Badge>
                  </td>
                  <td className="sites-table__time">{formatTime(item.updatedAt)}</td>
                  <td className="sites-table__actions">
                    <Button size="sm" variant="ghost" icon="edit" onClick={() => openEdit(item)}>
                      编辑
                    </Button>
                    <Button size="sm" variant="ghost" icon="trash" onClick={() => void handleRemove(item)}>
                      删除
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <p className="sites__note">提示：密码/私钥只保存密文，界面和日志里都看不到明文。</p>

      <CredentialFormModal
        open={modalOpen}
        initial={editing}
        onClose={() => setModalOpen(false)}
        onSaved={() => void load()}
      />
    </div>
  )
}
