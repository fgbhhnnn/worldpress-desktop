/**
 * 公共图标组件：内联 SVG，不引第三方图标库（省包体、可离线）。
 * 颜色跟随 currentColor，尺寸默认 18。
 */
import type { ReactNode } from 'react'

export type IconName =
  | 'home'
  | 'globe'
  | 'layers'
  | 'spark'
  | 'shield'
  | 'list'
  | 'user'
  | 'sliders'
  | 'check'
  | 'x'
  | 'plus'
  | 'play'
  | 'trash'
  | 'edit'
  | 'alert'
  | 'chevron-down'
  | 'chevron-right'
  | 'moon'
  | 'rocket'
  | 'image'
  | 'wand'
  | 'clock'

/** 每个图标的路径定义（24×24，描边风格） */
const ICON_PATHS: Record<IconName, ReactNode> = {
  home: (
    <>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5.5 9.5V20h13V9.5" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3c2.8 3.2 2.8 14.8 0 18" />
      <path d="M12 3c-2.8 3.2-2.8 14.8 0 18" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3 13 9 5 9-5" />
    </>
  ),
  spark: <path d="m12 3 1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4L12 3Z" />,
  shield: <path d="M12 3 5 6v6c0 4.5 3 8 7 9 4-1 7-4.5 7-9V6l-7-3Z" />,
  list: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <path d="M4 6h.01M4 12h.01M4 18h.01" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
  check: <path d="m5 12 4.5 4.5L19 7" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  play: <path d="m8 5 11 7-11 7V5Z" />,
  trash: (
    <>
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="m6 7 1 13h10l1-13" />
    </>
  ),
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4Z" />,
  alert: (
    <>
      <path d="M12 4 2.5 20h19L12 4Z" />
      <path d="M12 10v4" />
      <path d="M12 17h.01" />
    </>
  ),
  'chevron-down': <path d="m6 9 6 6 6-6" />,
  'chevron-right': <path d="m9 6 6 6-6 6" />,
  moon: <path d="M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10Z" />,
  rocket: (
    <>
      <path d="M5 15c-1 2-1 4-1 4s2 0 4-1" />
      <path d="M14 4c3 1 5 4 5 8-2 4-6 7-9 8l-3-3c1-3 4-7 7-13Z" />
      <circle cx="15" cy="9" r="1.4" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="2" />
      <path d="m4 18 5-4 4 3 3-2 4 3" />
    </>
  ),
  wand: (
    <>
      <path d="m5 19 9-9" />
      <path d="m14 5 1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2Z" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  )
}

export interface IconProps {
  name: IconName
  size?: number
  className?: string
}

/** 渲染一个描边图标 */
export function Icon({ name, size = 18, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name]}
    </svg>
  )
}
