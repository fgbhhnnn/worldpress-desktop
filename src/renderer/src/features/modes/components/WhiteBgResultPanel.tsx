/**
 * 修图结果面板：统计 + 前后对比缩略图 + 打开输出目录。
 */
import type { WhiteBgResult } from '@shared/types'
import { Button } from '../../../components/button/Button'
import { Card } from '../../../components/card/Card'

export interface WhiteBgResultPanelProps {
  result: WhiteBgResult
}

export function WhiteBgResultPanel({ result }: WhiteBgResultPanelProps) {
  return (
    <Card
      title="最近一次修图结果"
      subtitle={`成功 ${result.ok} · 跳过 ${result.skipped} · 失败 ${result.failed} · 共 ${result.total}`}
      actions={
        <div className="row-actions">
          <Button size="sm" variant="outline" onClick={() => void window.worldpress.app.openPath(result.outputDir)}>
            打开输出目录
          </Button>
          {result.zipPath && (
            <Button size="sm" variant="ghost" onClick={() => void window.worldpress.app.openPath(result.zipPath as string)}>
              打开 zip
            </Button>
          )}
        </div>
      }
    >
      <div className="wb-result">
        <p className="hint">输出目录：{result.outputDir}</p>
        {result.previews.length > 0 && (
          <div className="wb-result__previews">
            {result.previews.map((pair) => (
              <div key={pair.name} className="wb-result__pair">
                <img className="wb-result__img" src={pair.before} alt="处理前" />
                <img className="wb-result__img" src={pair.after} alt="处理后" />
                <span className="wb-result__name">{pair.name}（左：原图，右：白底图）</span>
              </div>
            ))}
          </div>
        )}
        {result.errors.length > 0 && (
          <div className="warn-box">
            <strong>被跳过 / 失败：</strong>
            <ul>
              {result.errors.slice(0, 8).map((message, index) => (
                <li key={index}>{message}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  )
}
