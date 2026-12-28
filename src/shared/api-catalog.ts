/**
 * 第三方 API 预设目录。
 * 用途：管理后台「第三方 API 配置中心」里快速新增一条配置；用户仍然可以改成任意值。
 * 约定：阿里云有的能力优先用阿里云（cxy 要求）。
 */

/** 一个预设配置项 */
export interface ApiPreset {
  /** 建议的配置 id（也是存储主键） */
  id: string
  /** 展示名 */
  name: string
  /** 分类 */
  category: string
  /** 默认接口地址 */
  baseUrl: string
  /** 密钥输入框的标签 */
  secretLabel: string
  /** 默认的非敏感配置（展示为 JSON 文本，可改） */
  config: Record<string, unknown>
}

/** 内置预设：只用于快速填充表单，不是强绑定 */
export const API_PRESETS: ApiPreset[] = [
  {
    id: 'aliyun-image-matting',
    name: '阿里云 · 智能抠图',
    category: '图片处理',
    baseUrl: 'https://aidge.cn-hangzhou.aliyuncs.com',
    secretLabel: 'AccessKey Secret',
    config: {
      action: 'ImageMatting',
      region: 'cn-hangzhou',
      backgroundType: 'WHITE_BACKGROUND',
      targetWidth: 1000,
      targetHeight: 1000
    }
  },
  {
    id: 'aliyun-dns',
    name: '阿里云 · 云解析 DNS',
    category: '域名 / DNS',
    baseUrl: 'https://alidns.cn-hangzhou.aliyuncs.com',
    secretLabel: 'AccessKey Secret',
    config: { region: 'cn-hangzhou' }
  },
  {
    id: 'cloudflare-dns',
    name: 'Cloudflare · DNS',
    category: '域名 / DNS',
    baseUrl: 'https://api.cloudflare.com/client/v4',
    secretLabel: 'API Token（Zone DNS Edit）',
    config: { zoneId: '', proxied: false }
  },
  {
    id: 'openai',
    name: 'OpenAI（兼容接口）',
    category: 'AI 模型',
    baseUrl: 'https://api.openai.com/v1',
    secretLabel: 'API Key',
    config: { defaultModel: 'gpt-4.1-mini', models: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o', 'gpt-4o-mini', 'o4-mini'] }
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    category: 'AI 模型',
    baseUrl: 'https://api.deepseek.com/v1',
    secretLabel: 'API Key',
    config: { defaultModel: 'deepseek-chat', models: ['deepseek-chat', 'deepseek-reasoner'] }
  },
  {
    id: 'ai-platform',
    name: '平台 AI 网关',
    category: 'AI 模型',
    baseUrl: '',
    secretLabel: '平台签发（留空即可）',
    config: { defaultModel: '', models: ['', 'gpt-4.1-mini', 'gpt-4.1', 'deepseek-chat'], monthlyQuota: 0 }
  }
]

/** 按 id 找预设，找不到返回 undefined */
export function findApiPreset(id: string): ApiPreset | undefined {
  return API_PRESETS.find((p) => p.id === id)
}
