/**
 * 新建站点弹窗：名称、域名、服务器凭据。
 * 栈类型先不选（装站时会自动探测是裸机 / 宝塔 / 1Panel），建好后在详情页一键装站。
 */
import { useState } from 'react'
import type { CredentialRecord, SiteRecord } from '@shared/types'
import { Button } from '../../../components/button/Button'
import { Field } from '../../../components/field/Field'
import { Modal } from '../../../components/modal/Modal'
import { toErrorMessage } from '../../../lib/format'

export interface SiteCreateModalProps {
  open: boolean
  credentials: CredentialRecord[]
  onClose: () => void
  onCreated: (site: SiteRecord) => void
}

export function SiteCreateModal({ open, credentials, onClose, onCreated }: SiteCreateModalProps) {
  const [name, setName] = useState('')
  const [domain, setDomain] = useState('')
  const [credentialId, setCredentialId] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async (): Promise<void> => {
    if (!name.trim()) {
      setError('请填写站点名称')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const site = await window.worldpress.sites.create({
        name: name.trim(),
        domain: domain.trim(),
        credentialId: credentialId || null,
        stack: 'lemp',
        notes: notes.trim() || null
      })
      setName('')
      setDomain('')
      setCredentialId('')
      setNotes('')
      onCreated(site)
    } catch (err) {
      setError(toErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title="新建站点"
      onClose={onClose}
      width={520}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button loading={saving} onClick={() => void submit()}>
            创建站点
          </Button>
        </>
      }
    >
      <div className="site-create">
        <Field label="站点名称" required hint="比如「宠物用品外贸站」">
          <input type="text" value={name} onChange={(event) => setName(event.target.value)} placeholder="我的站点" />
        </Field>
        <Field label="域名" hint="有域名就填（建议先解析到服务器 IP）；没有可以先空着">
          <input type="text" value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="example.com" />
        </Field>
        <Field
          label="服务器凭据"
          hint={
            credentials.length === 0
              ? '还没有服务器凭据，可以先创建站点，再去「站点 → 服务器凭据」里补'
              : '选好后再去详情页点「一键装站」'
          }
        >
          <select value={credentialId} onChange={(event) => setCredentialId(event.target.value)}>
            <option value="">暂不绑定</option>
            {credentials.map((cred) => (
              <option key={cred.id} value={cred.id}>
                {cred.label}（{cred.username}@{cred.host}）
              </option>
            ))}
          </select>
        </Field>
        <Field label="备注">
          <input type="text" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="可选" />
        </Field>
        {error && <p className="error-text">{error}</p>}
      </div>
    </Modal>
  )
}
