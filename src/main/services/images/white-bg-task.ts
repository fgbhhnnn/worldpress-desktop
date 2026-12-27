/**
 * 修图模式（白底图）任务处理器：mode.white-bg。
 * 输入可以是若干文件 / 一个目录 / 一个 zip；输出到本地目录，并自动打一个 zip 方便下载。
 */
import { app } from 'electron'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, extname, join } from 'node:path'
import AdmZip from 'adm-zip'
import { getImagePreset } from '../db/repositories/image-presets.repo'
import { extensionFor, makePreviewDataUrl, processWhiteBg } from './white-bg'
import type { TaskContext } from '../tasks/task-queue'
import type { WhiteBgResult, WhiteBgSource } from '@shared/types'

/** 支持的图片扩展名 */
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tif', '.tiff'])
/** 一次最多处理多少张 */
const MAX_FILES = 500

/** 判断是否是图片文件 */
function isImage(name: string): boolean {
  return IMAGE_EXTS.has(extname(name).toLowerCase())
}

/** 递归收集目录里的图片（最多 limit 张） */
function collectImages(dir: string, out: string[], limit: number): void {
  for (const entry of readdirSync(dir)) {
    if (out.length >= limit) return
    if (entry.startsWith('.')) continue
    const full = join(dir, entry)
    const stat = statSync(full)
    if (stat.isDirectory()) collectImages(full, out, limit)
    else if (isImage(entry)) out.push(full)
  }
}

/** 解压 zip 到临时目录并收集图片；入口做路径穿越检查 */
function extractZip(zipPath: string): { workDir: string; files: string[] } {
  const workDir = mkdtempSync(join(tmpdir(), 'wp-whitebg-'))
  const zip = new AdmZip(zipPath)
  for (const entry of zip.getEntries()) {
    const name = entry.entryName
    if (name.includes('..') || name.startsWith('/') || /^[a-zA-Z]:/.test(name)) {
      throw new Error(`zip 里有可疑路径：${name}`)
    }
    zip.extractEntryTo(entry, workDir, true, true)
  }
  const files: string[] = []
  collectImages(workDir, files, MAX_FILES + 1)
  return { workDir, files }
}

/** 时间戳，用来命名输出目录 */
function stamp(): string {
  const d = new Date()
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

/** 任务入口：mode.white-bg */
export async function whiteBgTask(ctx: TaskContext, payload: Record<string, unknown>): Promise<WhiteBgResult> {
  const presetId = String(payload.presetId ?? '')
  const preset = getImagePreset(presetId)
  if (!preset) throw new Error('修图预设不存在，请到「模式中心」重新选择')

  const source = payload.source as WhiteBgSource | undefined
  if (!source) throw new Error('缺少输入来源')

  ctx.log('info', `使用预设：${preset.name}（${preset.width}×${preset.height} · ${preset.format}）`)
  ctx.progress(3, '收集图片')

  let workDir: string | null = null
  let files: string[] = []
  try {
    if (source.kind === 'files') {
      files = source.files.filter((file) => existsSync(file) && isImage(file))
    } else if (source.kind === 'dir') {
      if (!existsSync(source.dir)) throw new Error('目录不存在')
      collectImages(source.dir, files, MAX_FILES + 1)
    } else if (source.kind === 'zip') {
      const extracted = extractZip(source.zipPath)
      workDir = extracted.workDir
      files = extracted.files
    } else {
      throw new Error('不支持的输入来源')
    }

    if (files.length === 0) throw new Error('没有找到可处理的图片（支持 jpg / png / webp / bmp / tif）')
    if (files.length > MAX_FILES) files = files.slice(0, MAX_FILES)
    ctx.log('info', `共 ${files.length} 张图片`)

    const outputDir = typeof payload.outputDir === 'string' && payload.outputDir
      ? payload.outputDir
      : join(app.getPath('documents'), 'WorldPress输出', `白底图-${stamp()}`)
    mkdirSync(outputDir, { recursive: true })

    const result: WhiteBgResult = {
      total: files.length,
      ok: 0,
      failed: 0,
      skipped: 0,
      outputDir,
      zipPath: null,
      previews: [],
      errors: []
    }
    const ext = extensionFor(preset.format)

    for (let index = 0; index < files.length; index += 1) {
      if (ctx.isCanceled()) throw new Error('已取消')
      const file = files[index]
      const base = basename(file, extname(file))
      const outPath = join(outputDir, `${base}_white.${ext}`)
      try {
        const outcome = await processWhiteBg(file, outPath, {
          width: preset.width,
          height: preset.height,
          paddingPercent: preset.paddingPercent,
          background: preset.background,
          format: preset.format,
          quality: preset.quality
        })
        if (outcome.skipped) {
          result.skipped += 1
          result.errors.push(`${basename(file)}：${outcome.reason ?? '已跳过'}`)
        } else {
          result.ok += 1
          if (result.previews.length < 6) {
            result.previews.push({
              name: basename(file),
              before: await makePreviewDataUrl(file),
              after: await makePreviewDataUrl(outPath)
            })
          }
        }
      } catch (error) {
        result.failed += 1
        result.errors.push(`${basename(file)}：${error instanceof Error ? error.message : String(error)}`)
      }
      ctx.progress(Math.round(((index + 1) / files.length) * 92) + 5, `处理中 ${index + 1}/${files.length}`)
    }

    // 打一个 zip，方便一次性下载
    if (result.ok > 0) {
      ctx.log('info', '正在打包输出 zip')
      const zipPath = `${outputDir}.zip`
      const zip = new AdmZip()
      zip.addLocalFolder(outputDir)
      zip.writeZip(zipPath)
      result.zipPath = zipPath
    }

    ctx.log('info', `完成：成功 ${result.ok}，跳过 ${result.skipped}，失败 ${result.failed}`)
    ctx.log('info', `输出目录：${outputDir}`)
    ctx.progress(100, '已完成')
    return result
  } finally {
    // 清理 zip 解压的临时目录
    if (workDir) {
      try {
        rmSync(workDir, { recursive: true, force: true })
      } catch {
        // 清理失败不影响结果
      }
    }
  }
}
