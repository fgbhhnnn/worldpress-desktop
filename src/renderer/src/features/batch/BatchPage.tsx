/**
 * 批量与模式页（占位）：P3 上线。
 */
import { PlaceholderPage } from '../../components/placeholder-page/PlaceholderPage'

export function BatchPage() {
  return (
    <PlaceholderPage
      icon="layers"
      phase="P3"
      title="批量与模式中心"
      description="批量改内容、批量传商品、修图模式（白底图）都会放在这里。"
      points={[
        '批量导入商品：CSV / Excel → 自动列映射 → 查重 → 建草稿',
        '批量改内容：筛选 + 批量改状态、分类、价格',
        '修图模式：拖 zip / 选文件夹 / 选服务器目录，一键白底图',
        '所有任务进队列，可暂停、可重试、可撤销'
      ]}
    />
  )
}
