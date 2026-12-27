/**
 * 修图模式的默认预设（与后台可改的图片配置对应的初始值）。
 * 预设存 DB（image_presets 表），这里只在首次启动时用来播种。
 */
import type { ImagePreset } from './domain'

/** 首次启动写入的修图预设（不含 id/createdAt，由仓库生成） */
export const DEFAULT_IMAGE_PRESETS: Array<Omit<ImagePreset, 'id' | 'createdAt'>> = [
  {
    name: '独立站主图 1000×1000 白底',
    width: 1000,
    height: 1000,
    paddingPercent: 6,
    background: '#FFFFFF',
    format: 'jpeg',
    quality: 85
  },
  {
    name: '淘宝主图 800×800 白底',
    width: 800,
    height: 800,
    paddingPercent: 4,
    background: '#FFFFFF',
    format: 'jpeg',
    quality: 85
  },
  {
    name: '亚马逊 2000 长边白底',
    width: 2000,
    height: 2000,
    paddingPercent: 8,
    background: '#FFFFFF',
    format: 'jpeg',
    quality: 90
  },
  {
    name: '透明底 PNG 1000×1000',
    width: 1000,
    height: 1000,
    paddingPercent: 6,
    background: '#FFFFFF',
    format: 'png',
    quality: 100
  }
]
