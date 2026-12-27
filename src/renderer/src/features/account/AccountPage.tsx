/**
 * 账号页（占位）：P5 上线。
 */
import { PlaceholderPage } from '../../components/placeholder-page/PlaceholderPage'

export function AccountPage() {
  return (
    <PlaceholderPage
      icon="user"
      phase="P5"
      title="账号与套餐"
      description="授权、订阅、AI 额度都在这里看。"
      points={[
        '收费：按月订阅 + 按站点 + AI 用量 + 云服务订阅',
        'AI 额度仪表盘：剩余多少，按站点 / 任务 / 模型看明细',
        '设备管理与离线宽限期',
        '云备份、云同步开关'
      ]}
    />
  )
}
