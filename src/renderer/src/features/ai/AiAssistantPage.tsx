/**
 * AI 助手页（占位）：P4 上线。
 */
import { PlaceholderPage } from '../../components/placeholder-page/PlaceholderPage'

export function AiAssistantPage() {
  return (
    <PlaceholderPage
      icon="spark"
      phase="P4"
      title="AI 助手"
      description="用聊天管站：改内容、改页面、改代码、生成整站模板。默认走平台额度。"
      points={[
        '约 60 个受控工具，按站点装了什么插件动态出现',
        '口述改代码：只给人话摘要 + 预览图 + 撤销按钮',
        '口述生成整站模板：方案卡 → 确认 → 自动搭出来',
        '默认走平台额度，按任务选模型'
      ]}
    />
  )
}
