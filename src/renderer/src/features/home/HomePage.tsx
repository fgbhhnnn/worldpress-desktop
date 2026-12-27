/**
 * 首页：概览 + 快捷入口 + 最近任务 + 路线图。
 * 数据来源：凭据列表、第三方 API 配置、任务 store（刷新时实时更新）。
 */
import { useCallback, useEffect, useState } from 'react'
import type { ApiProviderConfig, CredentialRecord } from '@shared/types'
import type { Navigate } from '../../app/router'
import { Button } from '../../components/button/Button'
import { Card } from '../../components/card/Card'
import { Icon } from '../../components/icon/Icon'
import { toErrorMessage } from '../../lib/format'
import { useTaskStore } from '../../stores/useTaskStore'
import { TaskList } from '../tasks/components/TaskList'
import { isActiveStatus } from '../tasks/task-status'
import './HomePage.scss'

export interface HomePageProps {
  navigate: Navigate
}

/** 路线图（P1–P5），首页展示用 */
const ROADMAP: Array<{ phase: string; title: string; desc: string }> = [
  { phase: 'P1', title: '一键装站', desc: 'Ubuntu / Debian / Rocky / Alma 9、宝塔 / 1Panel 面板模式、域名与 SSL' },
  { phase: 'P2', title: '管理与 WooCommerce', desc: '站点详情、统一操作层、商品与订单管理' },
  { phase: 'P3', title: '批量与模式', desc: 'CSV 导入、批量商品、修图模式（白底图）' },
  { phase: 'P4', title: 'AI 助手', desc: '工具集、口述改代码、口述生成模板、平台额度' },
  { phase: 'P5', title: 'SaaS', desc: '订阅、额度、模板库、自动更新' }
]

export function HomePage({ navigate }: HomePageProps) {
  const [credentials, setCredentials] = useState<CredentialRecord[]>([])
  const [apiConfigs, setApiConfigs] = useState<ApiProviderConfig[]>([])
  const [error, setError] = useState<string | null>(null)

  const tasks = useTaskStore((state) => state.tasks)
  const createTask = useTaskStore((state) => state.createTask)
  const selectTask = useTaskStore((state) => state.selectTask)
  const setDrawerOpen = useTaskStore((state) => state.setDrawerOpen)

  /** 拉首页需要的两份列表 */
  const load = useCallback(async () => {
    try {
      const [creds, apis] = await Promise.all([
        window.worldpress.credentials.list(),
        window.worldpress.apiConfigs.list()
      ])
      setCredentials(creds)
      setApiConfigs(apis)
      setError(null)
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const activeTasks = tasks.filter((task) => isActiveStatus(task.status)).length
  const enabledApis = apiConfigs.filter((item) => item.enabled).length

  const stats = [
    { label: '已存服务器', value: String(credentials.length), hint: '凭据加密保存' },
    { label: '第三方 API', value: `${enabledApis}/${apiConfigs.length}`, hint: '已启用 / 总数' },
    { label: '任务总数', value: String(tasks.length), hint: '含历史记录' },
    { label: '进行中', value: String(activeTasks), hint: '排队 + 运行中' }
  ]

  /** 点「运行系统自检」：创建 system-check 任务（会打开任务抽屉） */
  const runSelfCheck = (): void => {
    void createTask('system-check', '系统自检')
  }

  return (
    <div className="home">
      <section className="home-hero">
        <div className="home-hero__text">
          <p className="home-hero__eyebrow">P0 骨架已就绪</p>
          <h1 className="home-hero__title">把 WordPress 交给它</h1>
          <p className="home-hero__desc">
            填上服务器信息一键装站；没模板就口述，AI 现场搭一套；之后聊天就能管内容、商品和代码。
          </p>
          <div className="home-hero__actions">
            <Button icon="plus" onClick={() => navigate('sites')}>
              添加服务器
            </Button>
            <Button variant="outline" icon="play" onClick={runSelfCheck}>
              运行系统自检
            </Button>
            <Button variant="ghost" icon="list" onClick={() => navigate('tasks')}>
              任务中心
            </Button>
          </div>
        </div>
        <div className="home-hero__art" aria-hidden="true">
          <Icon name="rocket" size={54} />
        </div>
      </section>

      {error && <p className="home-error">{error}</p>}

      <section className="home-stats">
        {stats.map((stat) => (
          <div className="home-stat" key={stat.label}>
            <span className="home-stat__label">{stat.label}</span>
            <span className="home-stat__value">{stat.value}</span>
            <span className="home-stat__hint">{stat.hint}</span>
          </div>
        ))}
      </section>

      <div className="home-grid">
        <Card
          title="最近的系统自检任务"
          subtitle="点任务可以看它的逐条日志"
          actions={
            <Button size="sm" variant="ghost" onClick={() => navigate('tasks')}>
              全部
            </Button>
          }
        >
          {tasks.length === 0 ? (
            <div className="home-empty">
              <p>还没有任务。点上面的「运行系统自检」试试。</p>
            </div>
          ) : (
            <TaskList
              tasks={tasks.slice(0, 4)}
              selectedId={null}
              onSelect={(id) => {
                void selectTask(id)
                setDrawerOpen(true)
              }}
            />
          )}
        </Card>

        <Card title="接下来做什么" subtitle="按总方案 v1.1 的排期">
          <ol className="home-roadmap">
            {ROADMAP.map((item) => (
              <li className="home-roadmap__item" key={item.phase}>
                <span className="home-roadmap__phase">{item.phase}</span>
                <div className="home-roadmap__body">
                  <p className="home-roadmap__title">{item.title}</p>
                  <p className="home-roadmap__desc">{item.desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  )
}
