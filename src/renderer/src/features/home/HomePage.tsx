/**
 * 首页：数据概览 + 快捷入口 + 最近任务 + 最近操作。
 * 数据来源：system.stats、audit.list、任务 store（事件实时更新）。
 */
import { useCallback, useEffect, useState } from 'react'
import type { AuditRecord, QuotaStatus } from '@shared/types'
import type { Navigate } from '../../app/router'
import { Button } from '../../components/button/Button'
import { Card } from '../../components/card/Card'
import { formatTime, toErrorMessage } from '../../lib/format'
import { useTaskStore } from '../../stores/useTaskStore'
import { TaskList } from '../tasks/components/TaskList'
import './HomePage.scss'

export interface HomePageProps {
  navigate: Navigate
}

interface HomeStats {
  siteCount: number
  taskCount: number
  snapshotCount: number
  api: { total: number; enabled: number }
  quota: QuotaStatus
}

export function HomePage({ navigate }: HomePageProps) {
  const [stats, setStats] = useState<HomeStats | null>(null)
  const [audit, setAudit] = useState<AuditRecord[]>([])
  const [error, setError] = useState<string | null>(null)

  const tasks = useTaskStore((state) => state.tasks)
  const createTask = useTaskStore((state) => state.createTask)
  const selectTask = useTaskStore((state) => state.selectTask)
  const setDrawerOpen = useTaskStore((state) => state.setDrawerOpen)

  const load = useCallback(async () => {
    try {
      const [raw, auditList] = await Promise.all([
        window.worldpress.system.stats(),
        window.worldpress.audit.list(6)
      ])
      setStats(raw as unknown as HomeStats)
      setAudit(auditList)
      setError(null)
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const quota = stats?.quota

  return (
    <div className="home">
      <section className="home-hero">
        <div>
          <p className="home-hero__eyebrow">填服务器 → 一键装站 → 聊天管站</p>
          <h1 className="home-hero__title">把 WordPress 交给 WorldPress</h1>
          <p className="home-hero__desc">
            小白填账号密码就能建站；没模板就在 AI 里口述；之后改内容、传商品、修白底图、打快照，都在这里。
          </p>
          <div className="home-hero__actions">
            <Button icon="globe" onClick={() => navigate('sites')}>
              站点
            </Button>
            <Button variant="outline" icon="image" onClick={() => navigate('templates')}>
              模板库
            </Button>
            <Button variant="outline" icon="wand" onClick={() => navigate('modes')}>
              修图模式
            </Button>
            <Button variant="outline" icon="spark" onClick={() => navigate('ai')}>
              AI 助手
            </Button>
            <Button variant="ghost" icon="play" onClick={() => void createTask('system.check', '系统自检')}>
              系统自检
            </Button>
          </div>
        </div>
      </section>

      {error && <p className="error-text">{error}</p>}

      <section className="stat-grid">
        <div className="stat-tile">
          <div className="stat-tile__value">{stats?.siteCount ?? '—'}</div>
          <div className="stat-tile__label">站点</div>
        </div>
        <div className="stat-tile">
          <div className="stat-tile__value">{stats?.taskCount ?? '—'}</div>
          <div className="stat-tile__label">任务总数</div>
        </div>
        <div className="stat-tile">
          <div className="stat-tile__value">{stats?.snapshotCount ?? '—'}</div>
          <div className="stat-tile__label">快照</div>
        </div>
        <div className="stat-tile">
          <div className="stat-tile__value">{stats ? `${stats.api.enabled}/${stats.api.total}` : '—'}</div>
          <div className="stat-tile__label">第三方 API 已启用</div>
        </div>
        <div className="stat-tile">
          <div className="stat-tile__value">{quota ? quota.remainingTokens.toLocaleString() : '—'}</div>
          <div className="stat-tile__label">
            AI 剩余额度（{quota?.planName ?? '—'} · {quota?.period ?? ''}）
          </div>
        </div>
      </section>

      <div className="home-grid">
        <Card
          title="最近任务"
          subtitle="点任务可以看它的逐条日志"
          actions={
            <Button size="sm" variant="ghost" onClick={() => navigate('tasks')}>
              全部
            </Button>
          }
        >
          {tasks.length === 0 ? (
            <p className="hint">还没有任务。可以先到「站点」里加一个演示站点试试。</p>
          ) : (
            <TaskList
              tasks={tasks.slice(0, 5)}
              selectedId={null}
              onSelect={(id) => {
                void selectTask(id)
                setDrawerOpen(true)
              }}
            />
          )}
        </Card>

        <Card
          title="最近操作"
          subtitle="谁在什么时候做了什么"
          actions={
            <Button size="sm" variant="ghost" onClick={() => navigate('ops')}>
              全部
            </Button>
          }
        >
          {audit.length === 0 ? (
            <p className="hint">还没有操作记录。</p>
          ) : (
            <ul className="home-audit">
              {audit.map((item) => (
                <li key={item.id} className="home-audit__item">
                  <span className="home-audit__time">{formatTime(item.at)}</span>
                  <span className="home-audit__text">{item.summary}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
