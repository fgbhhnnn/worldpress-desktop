/**
 * 账号页：当前套餐、AI 额度、用量、套餐切换（本地账本，用于测试各档限制）。
 * 收费口径：按站点订阅 + 按 AI 用量 + 云服务订阅，月度计费。
 */
import { useCallback, useEffect, useState } from 'react'
import type { AccountOverview } from '@shared/types'
import { Badge } from '../../components/badge/Badge'
import { Button } from '../../components/button/Button'
import { Card } from '../../components/card/Card'
import { PageHeader } from '../../components/page-header/PageHeader'
import { ProgressBar } from '../../components/progress-bar/ProgressBar'
import { toErrorMessage } from '../../lib/format'
import './AccountPage.scss'

export function AccountPage() {
  const [data, setData] = useState<AccountOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await window.worldpress.account.overview())
      setError(null)
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const switchPlan = async (planId: string): Promise<void> => {
    setBusy(planId)
    try {
      setData(await window.worldpress.account.setPlan(planId))
    } catch (err) {
      setError(toErrorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  if (!data) {
    return <p className="hint">加载中…</p>
  }

  const { quota } = data
  const usedPercent = quota.monthlyTokens > 0 ? (quota.usedTokens / quota.monthlyTokens) * 100 : 0

  return (
    <div className="account-page">
      <PageHeader
        title="账号"
        description="本地账本：套餐切换仅用于测试限制；正式版由云端授权与计量下发。"
      />

      {error && <p className="error-text">{error}</p>}

      <Card title="当前套餐" subtitle={`计费周期：${quota.period}（按自然月）`}>
        <div className="account-page__plan-row">
          <Badge tone="info">{quota.planName}</Badge>
          <span className="hint">站点上限：{quota.sitesLimit} · 已用 {data.siteCount} 个</span>
          <span className="hint">任务总数：{data.taskCount}</span>
        </div>
        <div className="account-page__quota">
          <div className="account-page__quota-head">
            <span>AI 额度（{quota.period}）</span>
            <span className="data-table__mono">
              {quota.usedTokens.toLocaleString()} / {quota.monthlyTokens.toLocaleString()} tokens，剩余{' '}
              {quota.remainingTokens.toLocaleString()}
            </span>
          </div>
          <ProgressBar value={usedPercent} tone={usedPercent > 90 ? 'danger' : 'primary'} showLabel />
          <p className="hint">用量按 token 记账（网关返回的 usage，没有就按字符估算）。</p>
        </div>
      </Card>

      <Card title="套餐" subtitle="按站点订阅 + 按 AI 用量 + 云服务订阅（月度）">
        <div className="account-page__plans">
          {data.plans.map((plan) => (
            <article
              key={plan.id}
              className={`plan-card ${plan.id === quota.planId ? 'plan-card--current' : ''}`.trim()}
            >
              <div className="plan-card__head">
                <h3>{plan.name}</h3>
                <span className="plan-card__price">{plan.priceText}</span>
              </div>
              <ul className="plan-card__features">
                <li>站点上限 {plan.sitesLimit}</li>
                <li>每月 {plan.monthlyTokens.toLocaleString()} tokens</li>
                {plan.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              <Button
                size="sm"
                variant={plan.id === quota.planId ? 'ghost' : 'outline'}
                disabled={plan.id === quota.planId}
                loading={busy === plan.id}
                onClick={() => void switchPlan(plan.id)}
              >
                {plan.id === quota.planId ? '当前套餐' : '切换到此套餐（测试）'}
              </Button>
            </article>
          ))}
        </div>
      </Card>
    </div>
  )
}
