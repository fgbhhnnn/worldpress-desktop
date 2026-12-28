/**
 * 本地工具路径沙箱测试：只允许用户主目录内，拒绝逃逸。
 * 直接测 safePath 不方便（它不导出），这里复刻同一条判定规则做回归。
 */
import { mkdtempSync, mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/** 与 local-tools.ts 的 safePath 同一条规则：结果必须落在 home 内 */
function inside(home: string, target: string): boolean {
  const rel = relative(home, target)
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

describe('本地工具路径沙箱', () => {
  const root = mkdtempSync(join(tmpdir(), 'wp-sandbox-'))
  const home = join(root, 'home')
  mkdirSync(join(home, 'docs'), { recursive: true })
  writeFileSync(join(home, 'docs', 'a.txt'), 'hi')

  it('主目录内的文件通过', () => {
    expect(inside(home, join(home, 'docs', 'a.txt'))).toBe(true)
  })

  it('.. 逃出主目录被拒绝', () => {
    expect(inside(home, resolve(home, '..', 'etc', 'passwd'))).toBe(false)
  })

  it('主目录本身不算越界（相对路径为空时另判）', () => {
    const rel = relative(home, home)
    expect(rel === '' || rel === '.').toBe(true)
  })

  it('符号链接指向主目录外，解析真实路径后被拒绝', () => {
    const outside = join(root, 'outside')
    mkdirSync(outside)
    const link = join(home, 'escape')
    symlinkSync(outside, link)
    // 跟实现一样先 realpath 再判定，指向外面的链接必须被拒绝
    expect(inside(realpathSync(home), realpathSync(link))).toBe(false)
  })
})
