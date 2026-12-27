/**
 * 批量页：CSV 批量导入商品（WooCommerce）。
 * 表头至少要有 name，可选 sku / price / description；填了 SKU 且已存在就更新。
 */
import { useCallback, useEffect, useState } from 'react'
import type { ImportResult, SiteRecord } from '@shared/types'
import type { Navigate } from '../../app/router'
import { Button } from '../../components/button/Button'
import { Card } from '../../components/card/Card'
import { Field } from '../../components/field/Field'
import { PageHeader } from '../../components/page-header/PageHeader'
import { parseCsv } from '@shared/csv'
import { toErrorMessage } from '../../lib/format'
import './BatchPage.scss'

export interface BatchPageProps {
  navigate: Navigate
}

const SAMPLE = `name,sku,price,description
尼龙反光狗绳 LEASH-002,LEASH-002,42.00,新颜色
加厚项圈（M 码）,COLLAR-M,25.00,中号
宠物拾便袋 100 只装,BAG-100,12.50,可降解`

export function BatchPage({ navigate }: BatchPageProps) {
  const [sites, setSites] = useState<SiteRecord[]>([])
  const [siteId, setSiteId] = useState('')
  const [csv, setCsv] = useState(SAMPLE)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const list = await window.worldpress.sites.list()
      setSites(list)
      const first = list.find((site) => site.isDemo || site.status === 'ready')
      if (first) setSiteId((current) => current || first.id)
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  /** 预览：数一下有几行数据 */
  const rows = parseCsv(csv)
  const dataRows = Math.max(0, rows.length - 1)

  const submit = async (): Promise<void> => {
    if (!siteId) {
      setError('请先选一个站点')
      return
    }
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      setResult(await window.worldpress.products.importCsv(siteId, csv))
    } catch (err) {
      setError(toErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="batch-page">
      <PageHeader
        title="批量"
        description="CSV 批量导入商品。更多批量操作：AI 助手可以批量写文案，模式中心可以批量修图。"
      />

      <Card title="批量导入商品（WooCommerce）">
        <div className="form-stack">
          <Field label="导入到哪个站点">
            <select value={siteId} onChange={(event) => setSiteId(event.target.value)}>
              <option value="">选择站点…</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}（{site.isDemo ? '演示' : site.domain || '未配置域名'}）
                </option>
              ))}
            </select>
          </Field>
          <Field label="CSV 内容" hint={`表头：name（必填）, sku, price, description。当前解析出 ${dataRows} 行数据`}>
            <textarea rows={10} value={csv} onChange={(event) => setCsv(event.target.value)} />
          </Field>
          {error && <p className="error-text">{error}</p>}
          <div className="row-actions">
            <Button icon="layers" loading={busy} onClick={() => void submit()}>
              开始导入
            </Button>
            <Button variant="ghost" onClick={() => navigate('modes')}>
              去修图模式
            </Button>
          </div>
        </div>
      </Card>

      {result && (
        <Card title="导入结果" subtitle={`共 ${result.total} 行`}>
          <div className="stat-grid">
            <div className="stat-tile">
              <div className="stat-tile__value">{result.created}</div>
              <div className="stat-tile__label">新建</div>
            </div>
            <div className="stat-tile">
              <div className="stat-tile__value">{result.updated}</div>
              <div className="stat-tile__label">更新</div>
            </div>
            <div className="stat-tile">
              <div className="stat-tile__value">{result.failed}</div>
              <div className="stat-tile__label">失败</div>
            </div>
          </div>
          {result.errors.length > 0 && (
            <div className="warn-box">
              <ul>
                {result.errors.slice(0, 10).map((message, index) => (
                  <li key={index}>{message}</li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
