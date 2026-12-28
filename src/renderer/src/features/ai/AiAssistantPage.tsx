/**
 * AI 助手：左侧会话列表，右侧聊天。
 * 模型、额度来自主进程（平台额度 / 第三方 API 配置中心里的 AI 提供方）。
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { AiMessage, AiStatus, AiThread, ApiProviderConfig, CodexStatus } from '@shared/types'
import type { Navigate } from '../../app/router'
import { Badge } from '../../components/badge/Badge'
import { Button } from '../../components/button/Button'
import { PageHeader } from '../../components/page-header/PageHeader'
import { formatTime, toErrorMessage } from '../../lib/format'
import './AiAssistantPage.scss'

export interface AiAssistantPageProps {
  navigate: Navigate
}

export function AiAssistantPage({ navigate }: AiAssistantPageProps) {
  const [status, setStatus] = useState<AiStatus | null>(null)
  const [threads, setThreads] = useState<AiThread[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [messages, setMessages] = useState<AiMessage[]>([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  /** 正在流式输出的正文（还没落库，直接拼在消息列表后面） */
  const [streaming, setStreaming] = useState('')
  /** 正在执行的工具名 */
  const [runningTool, setRunningTool] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [providers, setProviders] = useState<ApiProviderConfig[]>([])
  const [codex, setCodex] = useState<CodexStatus | null>(null)
  const endRef = useRef<HTMLDivElement | null>(null)

  const refreshStatus = useCallback(async () => {
    try {
      const [fresh, configs, codexStatus] = await Promise.all([
        window.worldpress.ai.status(),
        window.worldpress.apiConfigs.list(),
        window.worldpress.codex.status()
      ])
      setStatus(fresh)
      setCodex(codexStatus)
      // 只列出能用的 AI 提供方（已启用、填了接口地址和密钥）
      setProviders(
        configs.filter((item) => item.category === 'AI 模型' && item.enabled && item.baseUrl && item.hasSecret)
      )
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [])

  const refreshThreads = useCallback(async () => {
    try {
      setThreads(await window.worldpress.ai.threads())
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [])

  useEffect(() => {
    void refreshStatus()
    void refreshThreads()
  }, [refreshStatus, refreshThreads])

  // 流式事件：正文片段往上拼，工具进度单独显示，整轮结束用落库结果替换
  useEffect(() => {
    return window.worldpress.ai.onEvent((event) => {
      if (event.kind === 'delta') setStreaming((prev) => prev + event.data.text)
      else if (event.kind === 'tool-start') setRunningTool(event.data.name)
      else if (event.kind === 'tool-done') setRunningTool(null)
      else if (event.kind === 'done') {
        setActiveId(event.data.thread.id)
        setMessages(event.data.messages)
        setStreaming('')
        setRunningTool(null)
      }
    })
  }, [])

  // 新消息出来滚到底
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, streaming, runningTool])

  const openThread = async (id: string): Promise<void> => {
    setActiveId(id)
    try {
      setMessages(await window.worldpress.ai.messages(id))
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  const newThread = (): void => {
    setActiveId(null)
    setMessages([])
    setError(null)
  }

  const send = async (): Promise<void> => {
    const content = text.trim()
    if (!content || sending) return
    setSending(true)
    setError(null)
    setText('')
    // 先把用户这句挂上，等主进程返回整段会话再替换
    const optimistic: AiMessage = {
      id: `tmp_${Date.now()}`,
      threadId: activeId ?? '',
      role: 'user',
      content,
      tools: null,
      createdAt: new Date().toISOString()
    }
    setMessages((prev) => [...prev, optimistic])
    try {
      const result = await window.worldpress.ai.send(activeId, content)
      setActiveId(result.thread.id)
      setMessages(result.messages)
      setStreaming('')
      setRunningTool(null)
      await refreshThreads()
      await refreshStatus()
    } catch (err) {
      setError(toErrorMessage(err))
      setText(content)
      setMessages((prev) => prev.filter((item) => item.id !== optimistic.id))
    } finally {
      setSending(false)
    }
  }

  const removeThread = async (thread: AiThread): Promise<void> => {
    if (!window.confirm(`删除会话「${thread.title}」？`)) return
    try {
      await window.worldpress.ai.deleteThread(thread.id)
      if (activeId === thread.id) newThread()
      await refreshThreads()
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  /** 切换当前使用的 AI 提供方（每个提供方的模型在「第三方 API 配置」里单独选） */
  const changeProvider = async (providerId: string): Promise<void> => {
    try {
      setStatus(await window.worldpress.ai.setProvider(providerId))
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  return (
    <div className="ai-page">
      <PageHeader
        title="AI 助手"
        description="用聊天管站：查站点、写草稿、改价格、建快照。默认走平台额度，模型可以在下面改。"
        actions={
          <Button variant="outline" icon="sliders" onClick={() => navigate('settings')}>
            第三方 API 配置
          </Button>
        }
      />

      {status && !status.configured && status.providerId !== 'codex-cli' && (
        <div className="warn-box">
          {status.hint}
          <Button size="sm" variant="ghost" onClick={() => navigate('settings')}>
            去设置
          </Button>
        </div>
      )}
      {error && <p className="error-text">{error}</p>}

      <div className="ai-page__layout">
        <aside className="ai-page__threads">
          <Button size="sm" icon="plus" onClick={newThread}>
            新对话
          </Button>
          <ul className="ai-thread-list">
            {threads.length === 0 && <li className="hint">还没有会话</li>}
            {threads.map((thread) => (
              <li
                key={thread.id}
                className={`ai-thread ${thread.id === activeId ? 'ai-thread--active' : ''}`.trim()}
                onClick={() => void openThread(thread.id)}
              >
                <span className="ai-thread__title">{thread.title}</span>
                <span className="ai-thread__meta">{formatTime(thread.updatedAt)}</span>
                <button
                  type="button"
                  className="ai-thread__del"
                  aria-label="删除会话"
                  onClick={(event) => {
                    event.stopPropagation()
                    void removeThread(thread)
                  }}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="ai-page__chat">
          <div className="ai-chat__bar">
            {status && (
              <>
                <Badge tone={status.configured ? 'success' : 'warning'}>
                  {status.configured ? '已配置' : '未配置'}
                </Badge>
                <span className="hint">
                  额度：{status.quota.remainingTokens.toLocaleString()} / {status.quota.monthlyTokens.toLocaleString()} tokens（{status.quota.period}）
                </span>
              </>
            )}
            <div className="toolbar__spacer" />
            {(providers.length > 0 || codex?.installed) && (
              <select
                className="ai-chat__provider"
                value={status?.providerId ?? ''}
                title="当前使用的 AI 提供方"
                onChange={(event) => void changeProvider(event.target.value)}
              >
                {providers.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {String(item.config.defaultModel || '默认模型')}
                  </option>
                ))}
                {codex?.installed && (
                  <option value="codex-cli">
                    Codex CLI（本机）{codex.loggedIn ? '' : '· 未登录'}
                  </option>
                )}
              </select>
            )}
          </div>

          <div className="ai-chat__messages">
            {messages.length === 0 && (
              <div className="ai-chat__empty">
                <p>试试问它：</p>
                <ul>
                  <li>「我有哪些站点？帮我查一下健康状态」</li>
                  <li>「给演示站点写一篇草稿：怎么挑狗绳」</li>
                  <li>「把演示站里 39 块那个狗绳改成 42 块」</li>
                  <li>「给宠物用品站建一个快照」</li>
                </ul>
              </div>
            )}
            {messages.map((message) => (
              <div key={message.id} className={`ai-msg ai-msg--${message.role}`}>
                <div className="ai-msg__bubble">
                  {message.tools && message.tools.length > 0 && (
                    <div className="ai-msg__tools">
                      {message.tools.map((tool, index) => (
                        <span key={index} className={`ai-tool ${tool.ok ? '' : 'ai-tool--fail'}`.trim()}>
                          {tool.ok ? '✓' : '✗'} {tool.name} · {tool.summary}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="ai-msg__content">{message.content}</div>
                </div>
              </div>
            ))}
            {sending && (streaming || runningTool) && (
              <div className="ai-msg ai-msg--assistant">
                <div className="ai-msg__bubble">
                  {runningTool && (
                    <div className="ai-msg__tools">
                      <span className="ai-tool">… {runningTool} 执行中</span>
                    </div>
                  )}
                  {streaming && <div className="ai-msg__content">{streaming}</div>}
                </div>
              </div>
            )}
            {sending && !streaming && !runningTool && <div className="hint">AI 正在思考…</div>}
            <div ref={endRef} />
          </div>

          <div className="ai-chat__composer">
            <textarea
              rows={2}
              value={text}
              disabled={status?.providerId === 'codex-cli' && !codex?.loggedIn}
              onChange={(event) => setText(event.target.value)}
              placeholder="说一句话，比如：给演示站点写一篇草稿…"
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault()
                  void send()
                }
              }}
            />
            <Button icon="spark" loading={sending} onClick={() => void send()}>
              发送
            </Button>
          </div>
          <p className="hint">Ctrl / ⌘ + Enter 发送。工具执行结果会显示在消息上方。</p>
        </section>
      </div>
    </div>
  )
}
