/**
 * 套餐目录（本地账本用；正式版由云端下发同样的结构）。
 * 收费口径见《决策定稿》：月度订阅 / 按站 / AI 用量 / 云服务订阅。
 */
import type { PlanInfo } from './domain'

export const PLANS: PlanInfo[] = [
  {
    id: 'free',
    name: '免费版',
    priceText: '¥0',
    sitesLimit: 2,
    monthlyTokens: 60_000,
    features: ['2 个站点', '一键装站 + 基础管理', '每月 6 万 AI tokens 体验额度']
  },
  {
    id: 'pro',
    name: '专业版',
    priceText: '¥29 / 站 / 月',
    sitesLimit: 10,
    monthlyTokens: 1_000_000,
    features: ['按站点订阅', 'AI 助手 + WooCommerce', '每月 100 万 tokens', '模板库全量']
  },
  {
    id: 'team',
    name: '团队版',
    priceText: '¥199 / 月',
    sitesLimit: 50,
    monthlyTokens: 5_000_000,
    features: ['多席位、多站打包', '共享模板', '每月 500 万 tokens']
  },
  {
    id: 'enterprise',
    name: '企业版',
    priceText: '面议',
    sitesLimit: 999,
    monthlyTokens: 50_000_000,
    features: ['私有化部署', '独立额度', '专属支持']
  }
]

/** 按 id 取套餐，找不到回退免费版 */
export function getPlan(id: string | null | undefined): PlanInfo {
  return PLANS.find((plan) => plan.id === id) ?? PLANS[0]
}
