/**
 * IPC 通用包装：统一 Result 结构 + 自动 try/catch。
 * 业务错误（Error.message）直接给用户看，必须是中文可读文案。
 */
import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { Result } from '@shared/types'

/** 成功返回 */
export function ok<T>(data: T): Result<T> {
  return { ok: true, data }
}

/** 失败返回 */
export function fail(error: unknown): Result<never> {
  return { ok: false, error: error instanceof Error ? error.message : String(error) }
}

/** 统一注册一个 handle：自动 try/catch + 包装 Result */
export function handle<T>(
  channel: string,
  fn: (payload: any, event: IpcMainInvokeEvent) => T | Promise<T>
): void {
  ipcMain.handle(channel, async (event, payload) => {
    try {
      return ok(await fn(payload ?? {}, event))
    } catch (error) {
      return fail(error)
    }
  })
}
