/**
 * CSV 解析测试：引号、转义、CRLF、空行、表头对象。
 */
import { describe, expect, it } from 'vitest'
import { csvToObjects, parseCsv } from '../src/shared/csv'

describe('parseCsv', () => {
  it('解析普通多行 CSV', () => {
    const rows = parseCsv('name,price\n狗绳,39\n项圈,29\n')
    expect(rows).toEqual([
      ['name', 'price'],
      ['狗绳', '39'],
      ['项圈', '29']
    ])
  })

  it('支持引号包裹和引号转义', () => {
    const rows = parseCsv('name,desc\n"狗绳, 加厚","带 ""反光"" 条纹"\n')
    expect(rows[1]).toEqual(['狗绳, 加厚', '带 "反光" 条纹'])
  })

  it('支持 CRLF 换行并忽略空行', () => {
    const rows = parseCsv('a,b\r\n1,2\r\n\r\n3,4')
    expect(rows).toEqual([
      ['a', 'b'],
      ['1', '2'],
      ['3', '4']
    ])
  })

  it('最后一行没有换行也能解析', () => {
    expect(parseCsv('a,b\n1,2')).toHaveLength(2)
  })
})

describe('csvToObjects', () => {
  it('用表头做 key，值去掉首尾空格', () => {
    const items = csvToObjects('Name, SKU ,price\n 狗绳 , L-01 , 39.00 ')
    expect(items).toEqual([{ name: '狗绳', sku: 'L-01', price: '39.00' }])
  })

  it('空输入返回空数组', () => {
    expect(csvToObjects('')).toEqual([])
  })

  it('缺列时补空字符串', () => {
    const items = csvToObjects('name,price\n只有名字')
    expect(items).toEqual([{ name: '只有名字', price: '' }])
  })
})
