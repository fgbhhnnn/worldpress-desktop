/**
 * 上传模板弹窗：选 zip（含 manifest.json 或主题目录）+ 名称 / 分类 / 描述。
 * 对应「SaaS 后台 → 模板库上传」在本机版里的入口。
 */
import { useState } from 'react'
import { Button } from '../../../components/button/Button'
import { Field } from '../../../components/field/Field'
import { Modal } from '../../../components/modal/Modal'
import { toErrorMessage } from '../../../lib/format'

export interface UploadTemplateModalProps {
  open: boolean
  onClose: () => void
  onUploaded: () => void
}

export function UploadTemplateModal({ open, onClose, onUploaded }: UploadTemplateModalProps) {
  const [zipPath, setZipPath] = useState('')
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const pickZip = async (): Promise<void> => {
    try {
      const files = await window.worldpress.images.pickFiles()
      const zip = files.find((file) => file.toLowerCase().endsWith('.zip'))
      if (zip) setZipPath(zip)
      else if (files.length > 0) setError('请选择一个 .zip 模板包')
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  const submit = async (): Promise<void> => {
    setSaving(true)
    setError(null)
    try {
      await window.worldpress.templates.upload({
        zipPath,
        name: name.trim(),
        category: category.trim(),
        description: description.trim()
      })
      setZipPath('')
      setName('')
      setCategory('')
      setDescription('')
      onUploaded()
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
      title="上传模板包"
      onClose={onClose}
      width={520}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button loading={saving} disabled={!zipPath} onClick={() => void submit()}>
            上传
          </Button>
        </>
      }
    >
      <div className="form-stack">
        <Field label="模板包 zip" required hint="zip 里放 manifest.json（name / theme / plugins / pages），或者放一个主题目录（含 style.css）">
          <div className="row-actions">
            <Button size="sm" variant="outline" icon="image" onClick={() => void pickZip()}>
              选择 zip 文件
            </Button>
            <span className="hint">{zipPath || '未选择'}</span>
          </div>
        </Field>
        <Field label="模板名称">
          <input type="text" value={name} onChange={(event) => setName(event.target.value)} placeholder="不填则用 manifest 里的 name" />
        </Field>
        <Field label="分类">
          <input type="text" value={category} onChange={(event) => setCategory(event.target.value)} placeholder="外贸 B2B / 商城 / 博客…" />
        </Field>
        <Field label="描述">
          <textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
        </Field>
        {error && <p className="error-text">{error}</p>}
      </div>
    </Modal>
  )
}
