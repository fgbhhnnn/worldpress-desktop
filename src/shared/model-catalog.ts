/**
 * AI 模型目录：第三方配置里「模型」下拉的选项，按提供方分组。
 * 只是方便点选的常用清单，不是限制：列表里没有的可以手填，
 * 手填的名字原样存进该提供方的 config.defaultModel。
 */

/** 一个可选模型 */
export interface ModelOption {
  /** 发给接口的模型名 */
  id: string
  /** 下拉里给人看的名字 */
  label: string
}

/** 按提供方 id 列出的常用模型 */
export const MODEL_OPTIONS: Record<string, ModelOption[]> = {
  openai: [
    { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini（便宜，默认）' },
    { id: 'gpt-4.1', label: 'GPT-4.1' },
    { id: 'gpt-4o', label: 'GPT-4o' },
    { id: 'gpt-4o-mini', label: 'GPT-4o mini' },
    { id: 'o4-mini', label: 'o4-mini（推理）' }
  ],
  deepseek: [
    { id: 'deepseek-chat', label: 'DeepSeek Chat（默认）' },
    { id: 'deepseek-reasoner', label: 'DeepSeek Reasoner（推理）' }
  ],
  'ai-platform': [
    { id: '', label: '平台默认模型' },
    { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini' },
    { id: 'gpt-4.1', label: 'GPT-4.1' },
    { id: 'deepseek-chat', label: 'DeepSeek Chat' }
  ]
}

/** 下拉里「不在列表中」的哨兵值，选中后显示手填框 */
export const CUSTOM_MODEL = '__custom__'

/** 取某个提供方的常用模型；没有专属清单就用 OpenAI 兼容的通用清单 */
export function modelOptionsFor(providerId: string): ModelOption[] {
  return MODEL_OPTIONS[providerId] ?? MODEL_OPTIONS.openai
}
