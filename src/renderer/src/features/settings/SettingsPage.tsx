/**
 * 设置页：外观主题 / 第三方 API 配置中心 / 关于。
 * 主题改动走 useThemeStore；API 配置读写走 window.worldpress.apiConfigs。
 */
import { useCallback, useEffect, useState } from 'react'
import type { ApiProviderConfig, AppInfo } from '@shared/types'
import { Badge } from '../../components/badge/Badge'
import { Button } from '../../components/button/Button'
import { Card } from '../../components/card/Card'
import { EmptyState } from '../../components/empty-state/EmptyState'
import { PageHeader } from '../../components/page-header/PageHeader'
import { toErrorMessage } from '../../lib/format'
import { ApiConfigFormModal } from './components/ApiConfigFormModal'
import { ThemePicker } from './components/ThemePicker'
import { CodexCard } from './CodexCard'
import './SettingsPage.scss'

export function SettingsPage() {
  const [apiConfigs, setApiConfigs] = useState<ApiProviderConfig[]>([])
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [localTools, setLocalTools] = useState(false)
  const [editing, setEditing] = useState<ApiProviderConfig | null>(null)

  /** 拉第三方配置 + 应用信息 */
  const load = useCallback(async () => {
    try {
      const [configs, info] = await Promise.all([
        window.worldpress.apiConfigs.list(),
        window.worldpress.app.info()
      ])
      setApiConfigs(configs)
      setAppInfo(info)
      setLocalTools((await window.worldpress.settings.get('ai.localTools')) === 'on')
      setError(null)
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const toggleEnabled = async (item: ApiProviderConfig): Promise<void> => {
    try {
      await window.worldpress.apiConfigs.toggle(item.id, !item.enabled)
      await load()
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  const removeItem = async (item: ApiProviderConfig): Promise<void> => {
    const ok = window.confirm(`确定删除「${item.name}」的配置吗？密钥也会一起删掉。`)
    if (!ok) return
    try {
      await window.worldpress.apiConfigs.remove(item.id)
      await load()
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  /** 本地电脑工具总开关：开了之后 AI 才能读写用户目录里的文件、跑命令 */
  const toggleLocalTools = async (): Promise<void> => {
    try {
      const next = !localTools
      await window.worldpress.settings.set('ai.localTools', next ? 'on' : 'off')
      setLocalTools(next)
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  const openCreate = (): void => {
    setEditing(null)
    setModalOpen(true)
  }

  const openEdit = (item: ApiProviderConfig): void => {
    setEditing(item)
    setModalOpen(true)
  }

  return (
    <div className="settings">
      <PageHeader
        title="设置"
        description="外观主题、第三方 API 配置都在这里，改完立即生效并写入本地数据库。"
      />

      {error && <p className="settings__error">{error}</p>}

      <Card title="外观主题" subtitle="主题库内置 4 套配色，切换后自动记住">
        <ThemePicker />
      </Card>

      <Card title="本地电脑工具" subtitle="让 AI 助手能读写你电脑上的文件、执行命令。默认关闭">
        <label className="api-form__check">
          <input type="checkbox" checked={localTools} onChange={() => void toggleLocalTools()} />
          允许 AI 操作用户目录（{localTools ? '已开启' : '已关闭'}）
        </label>
        <p className="hint">
          只限你自己的用户目录，碰不到系统目录。读文件直接执行；写文件和跑命令每次都会弹窗让你点确认。
        </p>
      </Card>

      <Card
        title="第三方 API 配置"
        subtitle="所有第三方接口都在这里配，密钥加密入库，不用改代码、不用发版"
        actions={
          <Button size="sm" icon="plus" onClick={openCreate}>
            新增配置
          </Button>
        }
      >
        {apiConfigs.length === 0 ? (
          <EmptyState
            icon="sliders"
            title="还没有第三方 API 配置"
            description="点「新增配置」，从阿里云抠图等预设开始。"
          />
        ) : (
          <ul className="api-list">
            {apiConfigs.map((item) => (
              <li className="api-item" key={item.id}>
                <div className="api-item__main">
                  <div className="api-item__title-row">
                    <span className="api-item__name">{item.name}</span>
                    <Badge tone="neutral">{item.category}</Badge>
                    <Badge tone={item.enabled ? 'success' : 'neutral'}>
                      {item.enabled ? '已启用' : '已停用'}
                    </Badge>
                    <Badge tone={item.hasSecret ? 'success' : 'warning'}>
                      {item.hasSecret ? '密钥已存' : '未填密钥'}
                    </Badge>
                  </div>
                  <p className="api-item__meta">
                    {item.id}
                    {item.baseUrl ? ` · ${item.baseUrl}` : ''}
                    {item.category === 'AI 模型' ? ` · 模型：${String(item.config.defaultModel || '平台默认')}` : ''}
                  </p>
                </div>
                <div className="api-item__actions">
                  <Button size="sm" variant="ghost" onClick={() => void toggleEnabled(item)}>
                    {item.enabled ? '停用' : '启用'}
                  </Button>
                  <Button size="sm" variant="ghost" icon="edit" onClick={() => openEdit(item)}>
                    编辑
                  </Button>
                  <Button size="sm" variant="ghost" icon="trash" onClick={() => void removeItem(item)}>
                    删除
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <CodexCard />

      <Card title="关于">
        <dl className="about-list">
          <div className="about-list__row">
            <dt>应用</dt>
            <dd>{appInfo?.name ?? 'WorldPress'}</dd>
          </div>
          <div className="about-list__row">
            <dt>版本</dt>
            <dd>{appInfo?.version ?? '0.1.0'}</dd>
          </div>
          <div className="about-list__row">
            <dt>平台</dt>
            <dd>{appInfo?.platform ?? '—'}</dd>
          </div>
          <div className="about-list__row">
            <dt>数据存放</dt>
            <dd>本机 SQLite（userData/worldpress.db）</dd>
          </div>
          <div className="about-list__row">
            <dt>项目规则</dt>
            <dd>仓库根目录 AGENTS.md</dd>
          </div>
        </dl>
      </Card>

      <ApiConfigFormModal
        open={modalOpen}
        initial={editing}
        onClose={() => setModalOpen(false)}
        onSaved={() => void load()}
      />
    </div>
  )
}
