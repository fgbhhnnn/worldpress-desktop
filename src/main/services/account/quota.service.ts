/**
 * 账号与额度（本地账本）：套餐、月度 tokens 用量、账号总览。
 * 正式版由云端计量下发；本地版结构保持一致，方便以后直接换数据源。
 */
import { getSetting, setSetting } from '../db/repositories/settings.repo'
import { periodOf, sumTokens } from '../db/repositories/usage.repo'
import { countSites } from '../db/repositories/sites.repo'
import { listTasks } from '../db/repositories/tasks.repo'
import { getPlan, PLANS } from '@shared/limits'
import type { AccountOverview, QuotaStatus } from '@shared/types'

/** 当前套餐 id（默认 free） */
export function currentPlanId(): string {
  return getSetting('account.plan') ?? 'free'
}

/** 当前额度状态（按自然月统计） */
export function getQuotaStatus(now: Date = new Date()): QuotaStatus {
  const planId = currentPlanId()
  const plan = getPlan(planId)
  const period = periodOf(now)
  const usedTokens = sumTokens(period)
  return {
    planId: plan.id,
    planName: plan.name,
    sitesLimit: plan.sitesLimit,
    monthlyTokens: plan.monthlyTokens,
    usedTokens,
    remainingTokens: Math.max(0, plan.monthlyTokens - usedTokens),
    period
  }
}

/** 账号页总览 */
export function getAccountOverview(): AccountOverview {
  const planId = currentPlanId()
  const plan = getPlan(planId)
  return {
    plan,
    quota: getQuotaStatus(),
    siteCount: countSites(),
    taskCount: listTasks(1000).length,
    plans: PLANS
  }
}

/** 切换套餐（本地账本：用于测试各档限制；正式版由云端授权） */
export function setAccountPlan(planId: string): AccountOverview {
  getPlan(planId)
  if (!PLANS.some((plan) => plan.id === planId)) throw new Error('没有这个套餐')
  setSetting('account.plan', planId)
  return getAccountOverview()
}
