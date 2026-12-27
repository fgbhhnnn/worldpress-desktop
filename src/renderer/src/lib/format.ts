/**
 * 渲染层通用小工具（纯函数，无副作用）。
 */

/** 条件拼接 className：过滤 falsy，去重空格 */
export function classNames(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/**
 * ISO 时间 → 可读时间。
 * 今天只显示 HH:mm:ss；其他日期显示 MM-DD HH:mm。
 */
export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  if (sameDay) {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  }
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 把出错信息转成一句话（Error / 字符串 / 其他） */
export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  return '操作失败，请重试'
}
