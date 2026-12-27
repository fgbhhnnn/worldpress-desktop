/**
 * 套餐目录测试：id、赠送额度、未知套餐回退。
 */
import { describe, expect, it } from 'vitest'
import { PLANS, getPlan } from '../src/shared/limits'

describe('套餐目录', () => {
  it('id 不重复', () => {
    const ids = PLANS.map((plan) => plan.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('免费版 2 个站、6 万 tokens', () => {
    const free = getPlan('free')
    expect(free.sitesLimit).toBe(2)
    expect(free.monthlyTokens).toBe(60_000)
  })

  it('额度随档位递增', () => {
    const order = ['free', 'pro', 'team', 'enterprise']
    const tokens = order.map((id) => getPlan(id).monthlyTokens)
    for (let i = 1; i < tokens.length; i += 1) {
      expect(tokens[i]).toBeGreaterThan(tokens[i - 1])
    }
  })

  it('未知 id 回退免费版', () => {
    expect(getPlan('nope').id).toBe('free')
    expect(getPlan(null).id).toBe('free')
  })
})
