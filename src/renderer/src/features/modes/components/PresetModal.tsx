/**
 * 修图预设编辑弹窗（后台图片配置）。
 */
import { useEffect, useState } from 'react'
import type { ImagePreset } from '@shared/types'
import { Button } from '../../../components/button/Button'
import { Field } from '../../../components/field/Field'
import { Modal } from '../../../components/modal/Modal'
import { toErrorMessage } from '../../../lib/format'

export interface PresetModalProps {
  open: boolean
  initial: ImagePreset | null
  onClose: () => void
  onSaved: () => void
}

export function PresetModal({ open, initial, onClose, onSaved }: PresetModalProps) {
  const [name, setName] = useState('')
  const [width, setWidth] = useState(1000)
  const [height, setHeight] = useState(1000)
  const [padding, setPadding] = useState(6)
  const [background, setBackground] = useState('#FFFFFF')
  const [format, setFormat] = useState<'jpeg' | 'webp' | 'png'>('jpeg')
  const [quality, setQuality] = useState(85)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    setName(initial?.name ?? '')
    setWidth(initial?.width ?? 1000)
    setHeight(initial?.height ?? 1000)
    setPadding(initial?.paddingPercent ?? 6)
    setBackground(initial?.background ?? '#FFFFFF')
    setFormat(initial?.format ?? 'jpeg')
    setQuality(initial?.quality ?? 85)
  }, [open, initial])

  const submit = async (): Promise<void> => {
    if (!name.trim()) {
      setError('请填写预设名称')
      return
    }
    setSaving(true)
    try {
      await window.worldpress.images.savePreset({
        id: initial?.id,
        name: name.trim(),
        width,
        height,
        paddingPercent: padding,
        background,
        format,
        quality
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
      title={initial ? '编辑修图预设' : '新增修图预设'}
      onClose={onClose}
      width={480}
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
      <div className="form-stack">
        <Field label="预设名称" required>
          <input type="text" value={name} onChange={(event) => setName(event.target.value)} placeholder="独立站主图 1000×1000 白底" />
        </Field>
        <div className="row-actions">
          <Field label="宽">
            <input type="number" value={width} onChange={(event) => setWidth(Number(event.target.value))} />
          </Field>
          <Field label="高">
            <input type="number" value={height} onChange={(event) => setHeight(Number(event.target.value))} />
          </Field>
          <Field label="留白 %">
            <input type="number" value={padding} onChange={(event) => setPadding(Number(event.target.value))} />
          </Field>
        </div>
        <div className="row-actions">
          <Field label="格式">
            <select value={format} onChange={(event) => setFormat(event.target.value as 'jpeg' | 'webp' | 'png')}>
              <option value="jpeg">JPG</option>
              <option value="webp">WebP</option>
              <option value="png">PNG（透明底）</option>
            </select>
          </Field>
          <Field label="质量 (30-100)">
            <input type="number" value={quality} onChange={(event) => setQuality(Number(event.target.value))} />
          </Field>
          <Field label="背景色">
            <input type="color" value={background} onChange={(event) => setBackground(event.target.value)} style={{ height: 36 }} />
          </Field>
        </div>
        {error && <p className="error-text">{error}</p>}
      </div>
    </Modal>
  )
}
