/**
 * 站点详情 · 设置：基础信息、服务器凭据绑定、接入密钥（应用密码 / WooCommerce）、删除站点。
 */
import { useEffect, useState } from 'react'
import type { CredentialRecord, SiteRecord } from '@shared/types'
import { Button } from '../../../../components/button/Button'
import { Card } from '../../../../components/card/Card'
import { Field } from '../../../../components/field/Field'
import { toErrorMessage } from '../../../../lib/format'

export interface SettingsTabProps {
  site: SiteRecord
  reload: () => Promise<void>
  onDeleted: () => void
}

export function SettingsTab({ site, reload, onDeleted }: SettingsTabProps) {
  const [credentials, setCredentials] = useState<CredentialRecord[]>([])
  const [name, setName] = useState(site.name)
  const [domain, setDomain] = useState(site.domain)
  const [credentialId, setCredentialId] = useState(site.credentialId ?? '')
  const [notes, setNotes] = useState(site.notes ?? '')
  const [wpUser, setWpUser] = useState(site.wpUser ?? '')
  const [appPassword, setAppPassword] = useState('')
  const [wooKey, setWooKey] = useState('')
  const [wooSecret, setWooSecret] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void window.worldpress.credentials
      .list()
      .then(setCredentials)
      .catch(() => undefined)
  }, [])

  const saveBasic = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await window.worldpress.sites.update({
        id: site.id,
        name: name.trim(),
        domain: domain.trim(),
        credentialId: credentialId || null,
        stack: site.stack,
        notes: notes.trim() || null
      })
      await reload()
      setMessage('已保存')
    } catch (err) {
      setError(toErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const saveAccess = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await window.worldpress.sites.setAccess({
        siteId: site.id,
        wpUser: wpUser.trim() || undefined,
        appPassword: appPassword.trim() || undefined,
        wooConsumerKey: wooKey.trim() || undefined,
        wooConsumerSecret: wooSecret.trim() || undefined
      })
      setAppPassword('')
      setWooKey('')
      setWooSecret('')
      await reload()
      setMessage('接入信息已保存（密文存储）')
    } catch (err) {
      setError(toErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const removeSite = async (): Promise<void> => {
    if (!window.confirm(`确定删除站点「${site.name}」吗？该操作不可恢复（快照记录也会删掉）。`)) return
    try {
      await window.worldpress.sites.remove(site.id)
      onDeleted()
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  return (
    <>
      {error && <p className="error-text">{error}</p>}
      {message && <p className="info-box">{message}</p>}

      <Card title="基础信息">
        <div className="form-stack">
          <Field label="站点名称" required>
            <input type="text" value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="域名" hint="改了域名后记得重新申请 SSL / 刷新固定链接（换域名向导后续版本提供）">
            <input type="text" value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="example.com" />
          </Field>
          <Field label="服务器凭据">
            <select value={credentialId} onChange={(event) => setCredentialId(event.target.value)}>
              <option value="">不绑定</option>
              {credentials.map((cred) => (
                <option key={cred.id} value={cred.id}>
                  {cred.label}（{cred.username}@{cred.host}）
                </option>
              ))}
            </select>
          </Field>
          <Field label="备注">
            <input type="text" value={notes} onChange={(event) => setNotes(event.target.value)} />
          </Field>
          <div className="row-actions">
            <Button loading={busy} onClick={() => void saveBasic()}>
              保存
            </Button>
          </div>
        </div>
      </Card>

      <Card
        title="接入密钥"
        subtitle="WordPress 应用密码（REST 管理内容用）和 WooCommerce REST 密钥（管理商品用）。留空表示不改。"
      >
        <div className="form-stack">
          <Field label="WordPress 用户名">
            <input type="text" value={wpUser} onChange={(event) => setWpUser(event.target.value)} placeholder="admin" />
          </Field>
          <Field label="WordPress 应用密码" hint={site.hasAppPassword ? '已保存（不回显）' : '还没有保存过'}>
            <input
              type="password"
              value={appPassword}
              onChange={(event) => setAppPassword(event.target.value)}
              placeholder="xxxx xxxx xxxx xxxx xxxx xxxx"
            />
          </Field>
          <Field label="WooCommerce Consumer Key">
            <input type="text" value={wooKey} onChange={(event) => setWooKey(event.target.value)} placeholder="ck_..." />
          </Field>
          <Field label="WooCommerce Consumer Secret">
            <input
              type="password"
              value={wooSecret}
              onChange={(event) => setWooSecret(event.target.value)}
              placeholder="cs_..."
            />
          </Field>
          <div className="row-actions">
            <Button variant="outline" loading={busy} onClick={() => void saveAccess()}>
              保存接入信息
            </Button>
          </div>
        </div>
      </Card>

      <Card title="危险操作">
        <div className="row-actions">
          <Button variant="danger" icon="trash" onClick={() => void removeSite()}>
            删除站点
          </Button>
          <span className="hint">只删除本地记录；服务器上的 WordPress 文件不会动。</span>
        </div>
      </Card>
    </>
  )
}
