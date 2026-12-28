/**
 * 主进程入口：
 * 1) 初始化数据库 + 默认数据
 * 2) 注册任务处理器与 IPC
 * 3) 把任务事件转发给所有窗口
 * 4) 创建窗口、管理生命周期
 */
import { app, BrowserWindow } from 'electron'
import { initDatabase } from './services/db/database'
import { seedDefaults } from './services/db/seed'
import { registerIpcHandlers } from './ipc/register'
import { resumeInstalledPreviews, stopAllPreviews } from './services/preview/runtime'
import { stopCodexBridge } from './services/ai/codex.service'
import { registerTaskHandlers } from './services/tasks/handlers'
import { taskQueue } from './services/tasks/task-queue'
import { createMainWindow } from './window'
import { IPC } from '@shared/ipc'

// 主进程兜底日志：任何没接住的异常都打出来，不静默退出
process.on('uncaughtException', (error) => {
  console.error('[主进程] 未捕获异常：', error)
})
process.on('unhandledRejection', (reason) => {
  console.error('[主进程] 未处理的 Promise 拒绝：', reason)
})

/** 启动装配（只跑一次） */
function bootstrap(): void {
  initDatabase()
  seedDefaults()
  registerTaskHandlers()
  registerIpcHandlers()

  // 任务队列事件 → 广播给所有渲染窗口
  taskQueue.subscribe((event) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send(IPC.tasksEvent, event)
      }
    }
  })

  // 上次异常退出留下的 running 任务标成失败，排队的继续跑
  taskQueue.resume()

  createMainWindow()

  // 已经装好的本地预览站点，开机就拉起来（端口固定，重启后地址不变）
  void resumeInstalledPreviews()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
  })
}

app.whenReady().then(bootstrap)

app.on('before-quit', () => {
  stopAllPreviews()
  stopCodexBridge()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
