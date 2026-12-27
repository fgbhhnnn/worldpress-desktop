/**
 * 渲染层入口：挂载 React，加载全局样式（主题 token + 基础样式）。
 */
import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles/global.scss'

const container = document.getElementById('root')
if (!container) {
  throw new Error('找不到 #root 挂载点')
}

createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
