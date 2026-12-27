/**
 * 白底图核心算法（本地、离线、不依赖外部服务）。
 * 思路：读像素 → 从四边向内做泛洪（和边缘平均颜色接近的像素判为背景）→ 裁到主体
 * → 居中等比缩放 → 合成到纯色/透明画布 → 按预设导出。
 * 适合纯色背景的商品图；复杂背景建议在后台切云端抠图（阿里云智能抠图）。
 */
import sharp from 'sharp'

/** 修图参数（来自预设） */
export interface WhiteBgOptions {
  width: number
  height: number
  paddingPercent: number
  background: string
  format: 'jpeg' | 'webp' | 'png'
  quality: number
}

/** 单张处理结果 */
export interface WhiteBgOutcome {
  skipped: boolean
  reason?: string
}

/** #RRGGBB → rgb 分量 */
function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '')
  const value = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const num = parseInt(value, 16)
  if (Number.isNaN(num)) return { r: 255, g: 255, b: 255 }
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 }
}

/** 处理一张图片：原图 → 白底图 */
export async function processWhiteBg(
  inputPath: string,
  outputPath: string,
  options: WhiteBgOptions
): Promise<WhiteBgOutcome> {
  const meta = await sharp(inputPath, { failOn: 'none' }).metadata()
  if (!meta.width || !meta.height) return { skipped: true, reason: '读不到图片尺寸' }
  if (Math.min(meta.width, meta.height) < 80) return { skipped: true, reason: '图片宽度或高度小于 80 像素' }

  // 超大图先缩到 3000 长边，免得内存炸
  const maxSide = 3000
  let pipeline = sharp(inputPath, { failOn: 'none' }).rotate().ensureAlpha()
  if (Math.max(meta.width, meta.height) > maxSide) {
    pipeline = pipeline.resize({ width: 3000, height: 3000, fit: 'inside' })
  }
  const { data, info } = await pipeline.raw().toBuffer({ resolveWithObject: true })
  const width = info.width
  const height = info.height
  const total = width * height

  // 1) 取四条边上的像素平均色作为「背景色」
  let sumR = 0
  let sumG = 0
  let sumB = 0
  let samples = 0
  const sample = (x: number, y: number): void => {
    const idx = (y * width + x) * 4
    sumR += data[idx]
    sumG += data[idx + 1]
    sumB += data[idx + 2]
    samples += 1
  }
  for (let x = 0; x < width; x += Math.max(1, Math.floor(width / 120))) {
    sample(x, 0)
    sample(x, height - 1)
  }
  for (let y = 0; y < height; y += Math.max(1, Math.floor(height / 120))) {
    sample(0, y)
    sample(width - 1, y)
  }
  const bgR = sumR / samples
  const bgG = sumG / samples
  const bgB = sumB / samples

  // 2) 泛洪：从四边开始，颜色接近背景的平均色的像素算背景
  const tolerance = 32
  const bgLike = (p: number): boolean => {
    const idx = p * 4
    const dr = data[idx] - bgR
    const dg = data[idx + 1] - bgG
    const db = data[idx + 2] - bgB
    return dr * dr + dg * dg + db * db <= tolerance * tolerance
  }
  const visited = new Uint8Array(total)
  const stack = new Int32Array(total)
  let top = 0
  const pushIf = (p: number): void => {
    if (!visited[p] && bgLike(p)) {
      visited[p] = 1
      stack[top] = p
      top += 1
    }
  }
  for (let x = 0; x < width; x += 1) {
    pushIf(x)
    pushIf((height - 1) * width + x)
  }
  for (let y = 0; y < height; y += 1) {
    pushIf(y * width)
    pushIf(y * width + width - 1)
  }
  while (top > 0) {
    top -= 1
    const p = stack[top]
    const x = p % width
    const y = (p - x) / width
    if (x > 0) pushIf(p - 1)
    if (x < width - 1) pushIf(p + 1)
    if (y > 0) pushIf(p - width)
    if (y < height - 1) pushIf(p + width)
  }

  // 3) 前景的外接框
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  let fgCount = 0
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (visited[y * width + x]) continue
      fgCount += 1
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  if (maxX < 0 || fgCount < total * 0.005) {
    return { skipped: true, reason: '没有识别到主体（可能整张图都是同色）' }
  }

  // 4) 裁出主体并去掉背景像素（alpha 置 0）
  const boxW = maxX - minX + 1
  const boxH = maxY - minY + 1
  const cropped = Buffer.alloc(boxW * boxH * 4)
  for (let y = 0; y < boxH; y += 1) {
    for (let x = 0; x < boxW; x += 1) {
      const srcIdx = ((y + minY) * width + (x + minX)) * 4
      const dstIdx = (y * boxW + x) * 4
      cropped[dstIdx] = data[srcIdx]
      cropped[dstIdx + 1] = data[srcIdx + 1]
      cropped[dstIdx + 2] = data[srcIdx + 2]
      cropped[dstIdx + 3] = visited[(y + minY) * width + (x + minX)] ? 0 : 255
    }
  }

  // 5) 塞进目标画布：留白边、居中
  const pad = Math.round((Math.min(options.width, options.height) * options.paddingPercent) / 100)
  const innerW = Math.max(1, options.width - pad * 2)
  const innerH = Math.max(1, options.height - pad * 2)
  const resized = await sharp(cropped, { raw: { width: boxW, height: boxH, channels: 4 } })
    .resize(innerW, innerH, { fit: 'inside' })
    .png()
    .toBuffer()

  const rgb = hexToRgb(options.background)
  const transparent = options.format === 'png'
  const canvas = sharp({
    create: {
      width: options.width,
      height: options.height,
      channels: 4,
      background: { ...rgb, alpha: transparent ? 0 : 1 }
    }
  }).composite([{ input: resized, gravity: 'centre' }])

  if (options.format === 'jpeg') await canvas.jpeg({ quality: options.quality, mozjpeg: true }).toFile(outputPath)
  else if (options.format === 'webp') await canvas.webp({ quality: options.quality }).toFile(outputPath)
  else await canvas.png().toFile(outputPath)

  return { skipped: false }
}

/** 生成 180px 的缩略图 data URL（界面里做前后对比） */
export async function makePreviewDataUrl(filePath: string, size = 180): Promise<string> {
  const buffer = await sharp(filePath, { failOn: 'none' }).rotate().resize(size, size, { fit: 'inside' }).jpeg({ quality: 72 }).toBuffer()
  return `data:image/jpeg;base64,${buffer.toString('base64')}`
}

/** 按格式给出输出扩展名 */
export function extensionFor(format: WhiteBgOptions['format']): string {
  return format === 'jpeg' ? 'jpg' : format
}
