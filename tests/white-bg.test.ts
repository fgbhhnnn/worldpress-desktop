/**
 * 白底图处理测试：用 sharp 现场生成图片，跑完之后校验像素。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { processWhiteBg } from '../src/main/services/images/white-bg'
import type { WhiteBgOptions } from '../src/main/services/images/white-bg'

let workDir = ''

const OPTIONS: WhiteBgOptions = {
  width: 800,
  height: 800,
  paddingPercent: 6,
  background: '#FFFFFF',
  format: 'jpeg',
  quality: 90
}

/** 生成一张浅灰底 + 中间橙色圆形的商品图 */
async function makeSubjectImage(file: string): Promise<void> {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400">' +
    '<rect width="600" height="400" fill="#cfd3d8"/>' +
    '<circle cx="300" cy="200" r="120" fill="#e0742a"/></svg>'
  await sharp(Buffer.from(svg)).png().toFile(file)
}

/** 读图片某个像素的 RGB */
async function pixelAt(file: string, x: number, y: number): Promise<[number, number, number]> {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true })
  const idx = (y * info.width + x) * info.channels
  return [data[idx], data[idx + 1], data[idx + 2]]
}

beforeAll(() => {
  workDir = mkdtempSync(join(tmpdir(), 'wp-whitebg-test-'))
})

afterAll(() => {
  rmSync(workDir, { recursive: true, force: true })
})

describe('processWhiteBg', () => {
  it('把浅灰背景换成纯白，保留主体，输出目标尺寸', async () => {
    const input = join(workDir, 'subject.png')
    const output = join(workDir, 'subject_white.jpg')
    await makeSubjectImage(input)

    const outcome = await processWhiteBg(input, output, OPTIONS)
    expect(outcome.skipped).toBe(false)

    const meta = await sharp(output).metadata()
    expect(meta.width).toBe(800)
    expect(meta.height).toBe(800)

    // 四角应该是白色（jpeg 有压缩误差，给一点容差）
    for (const [x, y] of [
      [4, 4],
      [795, 4],
      [4, 795],
      [795, 795]
    ]) {
      const [r, g, b] = await pixelAt(output, x, y)
      expect(Math.min(r, g, b)).toBeGreaterThan(245)
    }

    // 正中间应该是主体颜色（橙色：红高、蓝低）
    const [r, , b] = await pixelAt(output, 400, 400)
    expect(r).toBeGreaterThan(150)
    expect(b).toBeLessThan(120)
  }, 20_000)

  it('太小或纯色的图会被跳过并说明原因', async () => {
    const tiny = join(workDir, 'tiny.png')
    await sharp({ create: { width: 40, height: 40, channels: 3, background: '#cccccc' } }).png().toFile(tiny)
    const skipTiny = await processWhiteBg(tiny, join(workDir, 'tiny_white.jpg'), OPTIONS)
    expect(skipTiny.skipped).toBe(true)

    const plain = join(workDir, 'plain.png')
    await sharp({ create: { width: 400, height: 400, channels: 3, background: '#cccccc' } }).png().toFile(plain)
    const skipPlain = await processWhiteBg(plain, join(workDir, 'plain_white.jpg'), OPTIONS)
    expect(skipPlain.skipped).toBe(true)
    expect(skipPlain.reason ?? '').toContain('主体')
  }, 20_000)

  it('PNG 透明底预设：四角 alpha 为 0', async () => {
    const input = join(workDir, 'subject2.png')
    const output = join(workDir, 'subject2_white.png')
    await makeSubjectImage(input)
    const outcome = await processWhiteBg(input, output, { ...OPTIONS, format: 'png', quality: 100 })
    expect(outcome.skipped).toBe(false)

    const { data, info } = await sharp(output).raw().toBuffer({ resolveWithObject: true })
    expect(info.channels).toBe(4)
    expect(data[3]).toBe(0)
  }, 20_000)
})
