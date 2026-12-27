/**
 * 站点详情 · 日志：这张站点的操作审计（装站、套模板、快照、改价……）。
 */
import { useCallback, useEffect, useState } from 'react'
import type { AuditRecord } from '@shared/types'
import { Badge } from '../../../../components/badge/Badge'
import { Button } from '../../../../components/button/Button'
import { formatTime, toErrorMessage } from '../../../../lib/format'

export interface LogsTabProps {
  siteId: string
}

export function LogsTab({ siteId }: LogsTabProps) {
  const [items, setItems] = useState<AuditRecord[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const all = await window.worldpress.audit.list(200)
      setItems(all.filter((item) => item.siteId === siteId))
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [siteId])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="form-stack">
      <div className="toolbar">
        <Button size="sm" variant="ghost" onClick={() => void load()}>
          刷新
        </Button>
      </div>
      {error && <p className="error-text">{error}</p>}
      <table className="data-table">
        <thead>
          <tr>
            <th>时间</th>
            <th>动作</th>
            <th>结果</th>
            <th>说明</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={4} className="data-table__empty">
                暂无操作记录
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr key={item.id}>
                <td className="data-table__time">{formatTime(item.at)}</td>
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
    </div>
  )
}
