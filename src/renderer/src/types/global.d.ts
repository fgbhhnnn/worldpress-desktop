/**
 * 渲染层的全局类型声明：window.worldpress 由 preload 注入。
 */
import type { WorldpressBridge } from '@shared/bridge'

declare global {
  interface Window {
    worldpress: WorldpressBridge
  }
}

export {}
