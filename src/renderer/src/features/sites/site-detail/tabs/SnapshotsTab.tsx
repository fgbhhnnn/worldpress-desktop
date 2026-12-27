/**
 * 站点详情 · 快照：列表、创建（任务）、回滚（任务）、删除。
 * 快照本体在服务器 /var/backups/worldpress，这里只显示记录。
 */
import { useCallback, useEffect, useState } from 'react'
import type { SiteRecord, SnapshotRecord } from '@shared/types'
import { Button } from '../../../../components/button/Button'
import { formatTime, toErrorMessage } from '../../../../lib/format'
import { useTaskStore } from '../../../../stores/useTaskStore'

export interface SnapshotsTabProps {
  site: SiteRecord
}

export function SnapshotsTab({ site }: SnapshotsTabProps) {
  const createTask = useTaskStore((state) => state.createTask)
  const [items, setItems] = useState<SnapshotRecord[]>([])
  const [label, setLabel] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setItems(await window.worldpress.snapshots.list(site.id))
      setError(null)
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [site.id])

  useEffect(() => {
    void load()
  }, [load])

  const create = async (): Promise<void> => {
    await createTask('snapshot.create', `打快照：${site.name}`, { siteId: site.id, label: label.trim() || '手动快照' })
    setLabel('')
    // 任务完成后再刷新（延迟一下，任务一般很快）
    setTimeout(() => void load(), 1500)
  }

  const restore = async (snapshot: SnapshotRecord): Promise<void> => {
    if (!window.confirm(`确定回滚到「${snapshot.label}」吗？当前内容会被覆盖。`)) return
    await createTask('snapshot.restore', `回滚快照：${snapshot.label}`, { snapshotId: snapshot.id })
  }

  const remove = async (snapshot: SnapshotRecord): Promise<void> => {
    if (!window.confirm('删除这条快照记录？')) return
    try {
      await window.worldpress.snapshots.remove(snapshot.id)
      await load()
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  return (
    <div className="form-stack">
      <div className="toolbar">
        <input
          type="text"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="快照备注（如：改版前）"
          style={{ maxWidth: 260 }}
        />
        <Button size="sm" icon="plus" onClick={() => void create()}>
          打快照
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void load()}>
          刷新
        </Button>
      </div>

      {error && <p className="error-text">{error}</p>}

      <table className="data-table">
        <thead>
          <tr>
            <th>备注</th>
            <th>类型</th>
            <th>创建时间</th>
            <th>服务器路径</th>
            <th aria-label="操作" />
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={5} className="data-table__empty">
                还没有快照
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr key={item.id}>
                <td>{item.label}</td>
                <td>{item.kind}</td>
                <td className="data-table__time">{formatTime(item.createdAt)}</td>
                <td className="data-table__mono">{item.remotePath ?? '（演示/仅记录）'}</td>
                <td>
                  <div className="data-table__actions">
                    <Button size="sm" variant="ghost" onClick={() => void restore(item)}>
                      回滚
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
    </div>
  )
}
