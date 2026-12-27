/**
 * 运维页（占位）：P3 上线。
 */
import { PlaceholderPage } from '../../components/placeholder-page/PlaceholderPage'

export function OpsPage() {
  return (
    <PlaceholderPage
      icon="shield"
      phase="P3"
      title="运维"
      description="多站巡检、批量更新、安全更新、备份和快照，专业模式的主场。"
      points={[
        '站点表多选：批量更新、清缓存、改设置',
        '安全更新：更新前快照 → 更新后比对 → 失败自动回滚',
        '漏洞扫描、SSL 到期、备份检查',
        '审计日志：人和 AI 的改动都能查'
      ]}
    />
  )
}
