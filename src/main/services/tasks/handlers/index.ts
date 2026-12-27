/**
 * 任务处理器注册入口。
 * 新加任务类型：在 handlers/ 下加一个文件导出一个 register 函数，在这里调用。
 */
import { registerSystemCheckHandler } from './system-check'

/** 主进程启动时调用一次 */
export function registerTaskHandlers(): void {
  registerSystemCheckHandler()
}
