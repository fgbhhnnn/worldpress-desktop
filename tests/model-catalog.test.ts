/**
 * 模型目录测试：提供方的常用模型清单、自定义哨兵值。
 */
import { describe, expect, it } from 'vitest'
import { CUSTOM_MODEL, modelOptionsFor } from '../src/shared/model-catalog'

describe('模型目录', () => {
  it('OpenAI 清单包含默认模型 gpt-4.1-mini', () => {
    const ids = modelOptionsFor('openai').map((option) => option.id)
    expect(ids).toContain('gpt-4.1-mini')
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('DeepSeek 清单是 deepseek 开头的模型', () => {
    const ids = modelOptionsFor('deepseek').map((option) => option.id)
    expect(ids).toContain('deepseek-chat')
    expect(ids.every((id) => id.startsWith('deepseek'))).toBe(true)
  })

  it('平台网关允许空模型名（用平台默认）', () => {
    expect(modelOptionsFor('ai-platform').some((option) => option.id === '')).toBe(true)
  })

  it('没有专属清单的提供方回退到 OpenAI 清单', () => {
    expect(modelOptionsFor('some-custom-gateway')).toEqual(modelOptionsFor('openai'))
  })

  it('自定义哨兵值不会和任何真实模型名撞车', () => {
    const all = ['openai', 'deepseek', 'ai-platform'].flatMap((id) => modelOptionsFor(id).map((option) => option.id))
    expect(all).not.toContain(CUSTOM_MODEL)
  })
})
