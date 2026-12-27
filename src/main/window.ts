/**
 * 主窗口创建。
 * 安全约定：contextIsolation 开、nodeIntegration 关、只通过 preload 暴露的桥通信。
 */
import { BrowserWindow, shell } from 'electron'
import { join } from 'node:path'

/** 创建主窗口并加载渲染层（开发走 vite dev server，生产走打包文件） */
export function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 1060,
    minHeight: 680,
    show: false,
    title: 'WorldPress',
    backgroundColor: '#11141b',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  // 等页面准备好再显示，避免白屏闪一下
  window.on('ready-to-show', () => window.show())

  // 页面加载失败 / 渲染进程崩了，打日志方便排查
  window.webContents.on('did-fail-load', (_event, code, description) => {
    console.error(`[窗口] 页面加载失败：${code} ${description}`)
  })
  window.webContents.on('render-process-gone', (_event, details) => {
    console.error(`[窗口] 渲染进程退出：${details.reason}`)
  })

  // 外链一律用系统浏览器打开，不在应用内弹新窗口
  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    void window.loadURL(devUrl)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return window
}
