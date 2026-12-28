/**
 * 设置页「Codex CLI」卡片：安装、登录、工作目录、是否用它当 AI。
 * 状态轮询：安装任务跑着、设备码登录进行中时每 2 秒刷新一次。
 */
import { useCallback, useEffect, useState } from 'react'
import type { CodexStatus, TaskRecord } from '@shared/types'
import { Badge } from '../../components/badge/Badge'
import { Button } from '../../components/button/Button'
import { Card } from '../../components/card/Card'
import { toErrorMessage } from '../../lib/format'

export function CodexCard() {
  const [status, setStatus] = useState<CodexStatus | null>(null)
  const [installTask, setInstallTask] = useState<TaskRecord | null>(null)
  const [cwdDraft, setCwdDraft] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const fresh = await window.worldpress.codex.status()
      setStatus(fresh)
      setCwdDraft((prev) => prev || fresh.cwd)
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  // 安装中 / 登录中持续刷新
  const watching = Boolean(installTask && (installTask.status === 'queued' || installTask.status === 'running')) || Boolean(status?.loginPending)
  useEffect(() => {
    if (!watching) return
    const timer = setInterval(() => {
      void refresh()
      if (installTask) {
        void window.worldpress.tasks.list().then((tasks) => {
          const task = tasks.find((item) => item.id === installTask.id)
          if (task) setInstallTask(task)
        })
      }
    }, 2000)
    return () => clearInterval(timer)
  }, [watching, installTask, refresh])

  const install = async (): Promise<void> => {
    setError(null)
    try {
      setInstallTask(await window.worldpress.codex.install())
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  /** 用本地安装包装（没外网：别人下好 GitHub Releases 的文件拷过来选它） */
  const installFromFile = async (): Promise<void> => {
    setError(null)
    try {
      const fresh = await window.worldpress.codex.installFromFile()
      if (fresh) setStatus(fresh)
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  const login = async (): Promise<void> => {
    setError(null)
    try {
      setStatus(await window.worldpress.codex.loginStart())
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  const loginWithKey = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      setStatus(await window.worldpress.codex.loginApiKey(apiKey))
      setApiKey('')
      setShowKey(false)
    } catch (err) {
      setError(toErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const logout = async (): Promise<void> => {
    if (!window.confirm('退出 Codex 登录？')) return
    setError(null)
    try {
      setStatus(await window.worldpress.codex.logout())
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  const saveCwd = async (): Promise<void> => {
    setError(null)
    try {
      setStatus(await window.worldpress.codex.setCwd(cwdDraft.trim()))
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  /** 切换模型来源 */
  const switchBackend = async (backend: 'openai' | 'app-ai'): Promise<void> => {
    setError(null)
    try {
      setStatus(await window.worldpress.codex.setBackend(backend))
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  const useCodex = async (): Promise<void> => {
    setError(null)
    try {
      await window.worldpress.ai.setProvider('codex-cli')
      await refresh()
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  return (
    <Card
      title="Codex CLI（本机）"
      subtitle="OpenAI 官方 Codex 命令行，下载到本机跑。模型可以用应用里配好的 AI 提供方（平台网关 / DeepSeek / OpenAI 兼容接口），也可以用 ChatGPT 账号登录。"
      actions={
        status?.selected ? (
          <Badge tone="success">当前使用中</Badge>
        ) : status?.ready ? (
          <Button size="sm" onClick={() => void useCodex()}>
            用 Codex 当 AI
          </Button>
        ) : null
      }
    >
      {error && <p className="settings__error">{error}</p>}
      {status && (
        <dl className="about-list">
          <div className="about-list__row">
            <dt>安装</dt>
            <dd>
              {status.installed ? `已安装${status.version ? ` v${status.version}` : ''}` : '未安装'}
              {!status.installed && (
                <>
                  <Button size="sm" variant="ghost" loading={watching && !status.loginPending} onClick={() => void install()}>
                    下载安装（约 120–200MB）
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void installFromFile()}>
                    从本地安装包安装
                  </Button>
                </>
              )}
            </dd>
          </div>
          {installTask && installTask.status !== 'succeeded' && (
            <div className="about-list__row">
              <dt>进度</dt>
              <dd>
                {installTask.status === 'failed' ? `失败：${installTask.error ?? ''}` : `${installTask.progress}% ${installTask.message ?? ''}`}
              </dd>
            </div>
          )}
          <div className="about-list__row">
            <dt>模型来源</dt>
            <dd>
              {status.backend === 'app-ai' ? (
                <>
                  应用里的 AI：{status.appAiAvailable ? status.appAiLabel : '还没配置'}
                  <Button size="sm" variant="ghost" onClick={() => void switchBackend('openai')}>
                    改回 ChatGPT 账号
                  </Button>
                </>
              ) : (
                <>
                  ChatGPT 账号 / OpenAI Key
                  <Button size="sm" variant="ghost" onClick={() => void switchBackend('app-ai')}>
                    用应用里的 AI（平台网关 / DeepSeek 等）
                  </Button>
                </>
              )}
            </dd>
          </div>
          {status.backend === 'app-ai' && !status.appAiAvailable && (
            <div className="about-list__row">
              <dt>提示</dt>
              <dd className="settings__error">上面「第三方 API 配置」里还没有可用的 AI 提供方，先加一个</dd>
            </div>
          )}
          {status.backend === 'openai' && status.installed && (
            <div className="about-list__row">
              <dt>登录</dt>
              <dd>
                {status.loggedIn ? status.loginDetail || '已登录' : '未登录'}
                {status.loggedIn ? (
                  <Button size="sm" variant="ghost" onClick={() => void logout()}>
                    退出登录
                  </Button>
                ) : status.loginPending ? (
                  <Button size="sm" variant="ghost" onClick={() => void window.worldpress.codex.loginCancel().then(setStatus)}>
                    取消登录
                  </Button>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => void login()}>
                    用 ChatGPT 账号登录
                  </Button>
                )}
              </dd>
            </div>
          )}
          {status.backend === 'openai' && status.loginPending && (
            <div className="about-list__row">
              <dt>验证码</dt>
              <dd>
                {status.loginCode || '正在获取…'}
                {status.loginUrl && (
                  <>
                    {' '}
                    <a href={status.loginUrl} target="_blank" rel="noreferrer">
                      打开登录页
                    </a>
                  </>
                )}
                <span className="hint"> 浏览器已自动打开，输入上面的验证码</span>
              </dd>
            </div>
          )}
          {status.backend === 'openai' && status.loginError && (
            <div className="about-list__row">
              <dt>登录失败</dt>
              <dd className="settings__error">{status.loginError}</dd>
            </div>
          )}
          {status.backend === 'openai' && status.installed && !status.loggedIn && !status.loginPending && (
            <div className="about-list__row">
              <dt>API Key</dt>
              <dd>
                {showKey ? (
                  <>
                    <input
                      className="codex-key"
                      type="password"
                      value={apiKey}
                      placeholder="sk-…"
                      onChange={(event) => setApiKey(event.target.value)}
                    />
                    <Button size="sm" loading={busy} disabled={!apiKey.trim()} onClick={() => void loginWithKey()}>
                      用 Key 登录
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setShowKey(false)}>
                      取消
                    </Button>
                  </>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => setShowKey(true)}>
                    改用 OpenAI API Key 登录
                  </Button>
                )}
              </dd>
            </div>
          )}
          <div className="about-list__row">
            <dt>工作目录</dt>
            <dd>
              <input className="codex-cwd" value={cwdDraft} onChange={(event) => setCwdDraft(event.target.value)} />
              <Button size="sm" variant="ghost" disabled={cwdDraft.trim() === status.cwd} onClick={() => void saveCwd()}>
                保存
              </Button>
              <span className="hint"> Codex 只能读写这个目录里的文件</span>
            </dd>
          </div>
        </dl>
      )}
    </Card>
  )
}
