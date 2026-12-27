/**
 * 服务器凭据表单弹窗（新增 / 编辑）。
 * - 编辑时密码框留空 = 不修改已保存的密钥
 * - 新建时必须填密码或私钥
 */
import { useEffect, useState } from 'react'
import type { CredentialRecord } from '@shared/types'
import { Button } from '../../../components/button/Button'
import { Field } from '../../../components/field/Field'
import { Modal } from '../../../components/modal/Modal'
import { toErrorMessage } from '../../../lib/format'
import './CredentialFormModal.scss'

export interface CredentialFormModalProps {
  open: boolean
  /** 传 null 是新增，传记录是编辑 */
  initial: CredentialRecord | null
  onClose: () => void
  /** 保存成功回调（父组件用来刷新列表） */
  onSaved: () => void
}

export function CredentialFormModal({ open, initial, onClose, onSaved }: CredentialFormModalProps) {
  const [label, setLabel] = useState('')
  const [host, setHost] = useState('')
  const [port, setPort] = useState('22')
  const [username, setUsername] = useState('')
  const [authType, setAuthType] = useState<'password' | 'key'>('password')
  const [secret, setSecret] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // 每次打开时按 initial 重置表单
  useEffect(() => {
    if (!open) return
    setLabel(initial?.label ?? '')
    setHost(initial?.host ?? '')
    setPort(String(initial?.port ?? 22))
    setUsername(initial?.username ?? '')
    setAuthType(initial?.authType ?? 'password')
    setSecret('')
    setError(null)
  }, [open, initial])

  const submit = async (): Promise<void> => {
    setSaving(true)
    setError(null)
    try {
      await window.worldpress.credentials.save({
        id: initial?.id,
        label,
        host,
        port: Number(port),
        username,
        authType,
        // 留空表示不改密钥（编辑时）或触发校验错误（新增时）
        secret: secret.length > 0 ? secret : undefined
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
      title={initial ? '编辑服务器' : '添加服务器'}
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
      <div className="credential-form__row">
        <Field label="名称" required>
          <input
            type="text"
            value={label}
            placeholder="例如：独立站 · 主服务器"
            onChange={(event) => setLabel(event.target.value)}
          />
        </Field>
        <Field label="认证方式">
          <select value={authType} onChange={(event) => setAuthType(event.target.value as 'password' | 'key')}>
            <option value="password">密码</option>
            <option value="key">私钥</option>
          </select>
        </Field>
      </div>

      <div className="credential-form__row">
        <Field label="服务器地址" required hint="IP 或域名">
          <input
            type="text"
            value={host}
            placeholder="例如：203.0.113.10"
            onChange={(event) => setHost(event.target.value)}
          />
        </Field>
        <Field label="端口" required hint="SSH 默认 22">
          <input type="number" value={port} onChange={(event) => setPort(event.target.value)} />
        </Field>
      </div>

      <Field label="用户名" required hint="Ubuntu 系统常见是 root 或 ubuntu">
        <input
          type="text"
          value={username}
          placeholder="例如：root"
          onChange={(event) => setUsername(event.target.value)}
        />
      </Field>

      <Field
        label={authType === 'key' ? '私钥（PEM）' : '密码'}
        required={!initial}
        hint={initial ? '留空表示不修改已保存的密钥' : '只会加密保存，界面不回显'}
      >
        {authType === 'key' ? (
          <textarea
            rows={4}
            value={secret}
            placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
            onChange={(event) => setSecret(event.target.value)}
          />
        ) : (
          <input
            type="password"
            value={secret}
            placeholder={initial ? '留空表示不修改' : '服务器登录密码'}
            onChange={(event) => setSecret(event.target.value)}
          />
        )}
      </Field>

      {error && <p className="credential-form__error">{error}</p>}
    </Modal>
  )
}
