/**
 * 第三方 API 配置弹窗（新增 / 编辑）。
 * - 新增时可以从预设里选（阿里云抠图、阿里云 DNS、Cloudflare、平台 AI 网关）
 * - 配置项是 JSON 文本，保存前校验能不能解析成对象
 * - 密钥留空 = 不修改已有密钥
 */
import { useEffect, useState } from 'react'
import { API_PRESETS, findApiPreset } from '@shared/api-catalog'
import { CUSTOM_MODEL, modelOptionsFor } from '@shared/model-catalog'
import type { ApiProviderConfig } from '@shared/types'
import { Button } from '../../../components/button/Button'
import { Field } from '../../../components/field/Field'
import { Modal } from '../../../components/modal/Modal'
import { toErrorMessage } from '../../../lib/format'
import './ApiConfigFormModal.scss'

export interface ApiConfigFormModalProps {
  open: boolean
  /** null = 新增，有值 = 编辑 */
  initial: ApiProviderConfig | null
  onClose: () => void
  onSaved: () => void
}

export function ApiConfigFormModal({ open, initial, onClose, onSaved }: ApiConfigFormModalProps) {
  const [presetId, setPresetId] = useState('')
  const [id, setId] = useState('')
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [configText, setConfigText] = useState('{}')
  const [modelChoice, setModelChoice] = useState('')
  const [customModel, setCustomModel] = useState('')
  const [secret, setSecret] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  /** 把 config.defaultModel 填进模型下拉：在常用清单里就选中，否则归到自定义 */
  const applyModelState = (providerIdValue: string, config: Record<string, unknown>): void => {
    const current = typeof config.defaultModel === 'string' ? config.defaultModel : ''
    const known = modelOptionsFor(providerIdValue).some((option) => option.id === current)
    setModelChoice(known ? current : CUSTOM_MODEL)
    setCustomModel(known ? '' : current)
  }

  /** 模型下拉变更：选中的模型写回 config.defaultModel，JSON 文本同步更新 */
  const changeModel = (choice: string): void => {
    setModelChoice(choice)
    const model = choice === CUSTOM_MODEL ? customModel.trim() : choice
    setConfigText(mergeDefaultModel(configText, model))
  }

  /** 自定义模型名变更 */
  const changeCustomModel = (value: string): void => {
    setCustomModel(value)
    setConfigText(mergeDefaultModel(configText, value.trim()))
  }

  /** 把预设填进表单 */
  const applyPreset = (presetIdValue: string): void => {
    const preset = findApiPreset(presetIdValue)
    if (!preset) return
    setId(preset.id)
    setName(preset.name)
    setCategory(preset.category)
    setBaseUrl(preset.baseUrl)
    setConfigText(JSON.stringify(preset.config, null, 2))
    applyModelState(preset.id, preset.config)
    setSecret('')
  }

  // 每次打开时重置表单
  useEffect(() => {
    if (!open) return
    setError(null)
    if (initial) {
      setPresetId('')
      setId(initial.id)
      setName(initial.name)
      setCategory(initial.category)
      setBaseUrl(initial.baseUrl)
      setConfigText(JSON.stringify(initial.config, null, 2))
      applyModelState(initial.id, initial.config)
      setSecret('')
      setEnabled(initial.enabled)
    } else {
      const first = API_PRESETS[0]
      setPresetId(first?.id ?? '')
      if (first) {
        applyPreset(first.id)
      } else {
        setId('')
        setName('')
        setCategory('')
        setBaseUrl('')
        setConfigText('{}')
        setModelChoice('')
        setCustomModel('')
        setSecret('')
      }
      setEnabled(true)
    }
  }, [open, initial])

  const submit = async (): Promise<void> => {
    setError(null)
    let config: Record<string, unknown>
    try {
      const parsed = JSON.parse(configText || '{}') as unknown
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('配置必须是 JSON 对象')
      }
      config = parsed as Record<string, unknown>
    } catch (err) {
      setError(err instanceof Error ? `配置 JSON 格式不对：${err.message}` : '配置 JSON 格式不对')
      return
    }

    setSaving(true)
    try {
      await window.worldpress.apiConfigs.save({
        id,
        name,
        category,
        baseUrl,
        config,
        // 留空 = 不修改已有密钥
        secret: secret.length > 0 ? secret : undefined,
        enabled
      })
      onSaved()
      onClose()
    } catch (err) {
      setError(toErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title={initial ? '编辑第三方 API 配置' : '新增第三方 API 配置'}
      width={620}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button loading={saving} onClick={() => void submit()}>
            保存
          </Button>
        </>
      }
    >
      {!initial && (
        <Field label="从预设开始" hint="后续新接第三方 API 时，优先接阿里云的同类能力">
          <select
            value={presetId}
            onChange={(event) => {
              setPresetId(event.target.value)
              applyPreset(event.target.value)
            }}
          >
            {API_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>
        </Field>
      )}

      <div className="api-form__row">
        <Field label="配置 ID" required hint="字母、数字、点、横线；保存后不建议再改" >
          <input
            type="text"
            value={id}
            placeholder="aliyun-image-matting"
            onChange={(event) => setId(event.target.value)}
          />
        </Field>
        <Field label="名称" required>
          <input type="text" value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
      </div>

      <div className="api-form__row">
        <Field label="分类" hint="如：图片处理、域名 / DNS、AI 模型">
          <input type="text" value={category} onChange={(event) => setCategory(event.target.value)} />
        </Field>
        <Field label="接口地址（Base URL）">
          <input type="text" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
        </Field>
      </div>


      {category.trim() === 'AI 模型' && (
        <Field label="模型" hint="这个提供方自己用的模型，不影响其他提供方；列表里没有的选「自定义模型名」手填">
          <select value={modelChoice} onChange={(event) => changeModel(event.target.value)}>
            {modelOptionsFor(id).map((option) => (
              <option key={option.id || 'default'} value={option.id}>
                {option.label}
              </option>
            ))}
            <option value={CUSTOM_MODEL}>自定义模型名…</option>
          </select>
          {modelChoice === CUSTOM_MODEL && (
            <input
              type="text"
              className="api-form__custom-model"
              value={customModel}
              placeholder="例如 gpt-4.1、qwen-plus"
              onChange={(event) => changeCustomModel(event.target.value)}
            />
          )}
        </Field>
      )}

      <Field label="配置项（JSON）" hint="非敏感参数，例如 region、targetWidth">
        <textarea rows={6} value={configText} onChange={(event) => setConfigText(event.target.value)} />
      </Field>

      <Field
        label="密钥"
        hint={initial?.hasSecret ? '已保存过密钥；留空表示不修改' : '会加密保存，界面不回显'}
      >
        <input
          type="password"
          value={secret}
          placeholder={initial?.hasSecret ? '留空表示不修改' : 'AccessKey Secret / API Token'}
          onChange={(event) => setSecret(event.target.value)}
        />
      </Field>

      <label className="api-form__check">
        <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
        <span>启用这条配置</span>
      </label>

      {error && <p className="api-form__error">{error}</p>}
    </Modal>
  )
}

/** 把 defaultModel 写进配置 JSON 文本；文本不是合法 JSON 时原样返回 */
function mergeDefaultModel(configText: string, model: string): string {
  try {
    const parsed = JSON.parse(configText || '{}') as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return configText
    return JSON.stringify({ ...(parsed as Record<string, unknown>), defaultModel: model }, null, 2)
  } catch {
    return configText
  }
}
