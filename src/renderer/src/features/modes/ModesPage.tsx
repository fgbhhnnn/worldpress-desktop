/**
 * 模式中心：现在开放「修图模式」（白底图）。
 * 选图 / 选文件夹 / 选 zip → 选预设 → 开始，进度去任务中心看，结果（前后对比）在这里看。
 */
import { useCallback, useEffect, useState } from 'react'
import type { ImagePreset, WhiteBgResult, WhiteBgSource } from '@shared/types'
import { Badge } from '../../components/badge/Badge'
import { Button } from '../../components/button/Button'
import { Card } from '../../components/card/Card'
import { PageHeader } from '../../components/page-header/PageHeader'
import { toErrorMessage } from '../../lib/format'
import { useTaskStore } from '../../stores/useTaskStore'
import { PresetModal } from './components/PresetModal'
import { WhiteBgResultPanel } from './components/WhiteBgResultPanel'
import './ModesPage.scss'

/** 当前选中的输入来源（界面展示用） */
interface SourceState {
  label: string
  source: WhiteBgSource
}

export function ModesPage() {
  const createTask = useTaskStore((state) => state.createTask)
  const tasks = useTaskStore((state) => state.tasks)
  const [presets, setPresets] = useState<ImagePreset[]>([])
  const [presetId, setPresetId] = useState('')
  const [source, setSource] = useState<SourceState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [manualPath, setManualPath] = useState('')
  const [presetModalOpen, setPresetModalOpen] = useState(false)
  const [editingPreset, setEditingPreset] = useState<ImagePreset | null>(null)

  const load = useCallback(async () => {
    try {
      const list = await window.worldpress.images.presets()
      setPresets(list)
      setPresetId((current) => current || list[0]?.id || '')
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  /** 最近一次成功的修图结果（从任务里取） */
  const lastResult = (() => {
    const task = tasks.find(
      (item) => item.kind === 'mode.white-bg' && item.status === 'succeeded' && item.result
    )
    return task?.result ? (task.result as unknown as WhiteBgResult) : null
  })()
  const lastTask = tasks.find((item) => item.kind === 'mode.white-bg')
  const running = lastTask !== undefined && (lastTask.status === 'running' || lastTask.status === 'queued')

  const pickImages = async (): Promise<void> => {
    setError(null)
    try {
      const files = await window.worldpress.images.pickFiles()
      if (files.length === 0) return
      if (files.length === 1 && files[0].toLowerCase().endsWith('.zip')) {
        setSource({ label: `压缩包：${files[0].split(/[\\/]/).pop()}`, source: { kind: 'zip', zipPath: files[0] } })
      } else {
        setSource({ label: `${files.length} 张图片`, source: { kind: 'files', files } })
      }
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  const pickDirectory = async (): Promise<void> => {
    setError(null)
    try {
      const dir = await window.worldpress.images.pickDirectory()
      if (!dir) return
      setSource({ label: `文件夹：${dir}`, source: { kind: 'dir', dir } })
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  /** 手动粘贴路径：目录 / zip / 单张图片 */
  const useManualPath = async (): Promise<void> => {
    const target = manualPath.trim()
    if (!target) return
    setError(null)
    try {
      const info = await window.worldpress.images.inspectPath(target)
      if (!info.exists) {
        setError(`路径不存在：${target}`)
        return
      }
      if (info.kind === 'dir') setSource({ label: `文件夹：${target}`, source: { kind: 'dir', dir: target } })
      else if (info.kind === 'zip') setSource({ label: `压缩包：${target}`, source: { kind: 'zip', zipPath: target } })
      else if (info.kind === 'file') setSource({ label: `1 张图片：${target}`, source: { kind: 'files', files: [target] } })
      else setError('这个路径不是图片、文件夹或 zip')
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  const run = async (): Promise<void> => {
    if (!source || !presetId) {
      setError('请先选一个输入来源和修图预设')
      return
    }
    setError(null)
    await createTask('mode.white-bg', '修图模式 · 白底图', { presetId, source: source.source })
  }

  const removePreset = async (preset: ImagePreset): Promise<void> => {
    if (!window.confirm(`确定删除预设「${preset.name}」吗？`)) return
    try {
      await window.worldpress.images.removePreset(preset.id)
      await load()
      setPresetId((current) => (current === preset.id ? '' : current))
    } catch (err) {
      setError(toErrorMessage(err))
    }
  }

  return (
    <div className="modes-page">
      <PageHeader
        title="模式中心"
        description="一键模式：修图（白底图）已开放。后续口述建站、改代码在 AI 助手里。"
      />

      {error && <p className="error-text">{error}</p>}

      <Card title="修图模式 · 白底图" subtitle="拖不进来的话，用下面按钮选图片、文件夹或 zip 压缩包">
        <div className="modes-page__steps">
          <div className="modes-page__step">
            <span className="modes-page__step-no">1</span>
            <div>
              <h4>选输入</h4>
              <div className="row-actions">
                <Button variant="outline" size="sm" icon="image" onClick={() => void pickImages()}>
                  选图片 / zip
                </Button>
                <Button variant="outline" size="sm" icon="layers" onClick={() => void pickDirectory()}>
                  选文件夹
                </Button>
              </div>
              <div className="modes-page__path-row">
                <input
                  type="text"
                  value={manualPath}
                  onChange={(event) => setManualPath(event.target.value)}
                  placeholder="或直接粘贴路径：/path/to/image.png、/path/to/folder 或 .zip"
                />
                <Button size="sm" variant="ghost" onClick={() => void useManualPath()}>
                  使用此路径
                </Button>
              </div>
              {source && <p className="hint">已选：{source.label}</p>}
            </div>
          </div>

          <div className="modes-page__step">
            <span className="modes-page__step-no">2</span>
            <div>
              <h4>选修图预设（后台可改）</h4>
              <div className="modes-page__presets">
                {presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`preset-chip ${preset.id === presetId ? 'preset-chip--active' : ''}`.trim()}
                    onClick={() => setPresetId(preset.id)}
                  >
                    <strong>{preset.name}</strong>
                    <span>
                      {preset.width}×{preset.height} · {preset.format.toUpperCase()} · 留白 {preset.paddingPercent}%
                    </span>
                  </button>
                ))}
                <Button
                  size="sm"
                  variant="ghost"
                  icon="plus"
                  onClick={() => {
                    setEditingPreset(null)
                    setPresetModalOpen(true)
                  }}
                >
                  新增预设
                </Button>
              </div>
              {presetId && (
                <div className="row-actions">
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="edit"
                    onClick={() => {
                      const preset = presets.find((item) => item.id === presetId) ?? null
                      setEditingPreset(preset)
                      setPresetModalOpen(true)
                    }}
                  >
                    编辑当前预设
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="trash"
                    onClick={() => {
                      const preset = presets.find((item) => item.id === presetId)
                      if (preset) void removePreset(preset)
                    }}
                  >
                    删除当前预设
                  </Button>
                </div>
              )}
            </div>
          </div>

          <div className="modes-page__step">
            <span className="modes-page__step-no">3</span>
            <div>
              <h4>开始</h4>
              <div className="row-actions">
                <Button icon="wand" loading={running} onClick={() => void run()}>
                  开始修图
                </Button>
                <span className="hint">
                  本地离线处理：边缘泛洪去背 → 白底 → 裁切 → 缩放。复杂背景建议后续接云端抠图（阿里云）。
                </span>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {lastResult && <WhiteBgResultPanel result={lastResult} />}

      <PresetModal
        open={presetModalOpen}
        initial={editingPreset}
        onClose={() => setPresetModalOpen(false)}
        onSaved={() => void load()}
      />
    </div>
  )
}
