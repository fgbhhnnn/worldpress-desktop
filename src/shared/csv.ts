/**
 * 极简 CSV 解析（主进程与渲染层共用）。
 * 支持：逗号分隔、双引号包裹、"" 转义、\r\n 与 \n 换行。
 * 不支持多行单元格（批量导入用不到）。
 */

/** 解析 CSV 文本为二维数组（第一行通常是表头） */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  const pushCell = (): void => {
    row.push(cell)
    cell = ''
  }
  const pushRow = (): void => {
    pushCell()
    // 忽略完全空白的行
    if (row.some((value) => value.trim() !== '')) rows.push(row)
    row = []
  }

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        cell += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      pushCell()
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1
      pushRow()
    } else {
      cell += ch
    }
  }
  // 最后一行没有换行符时补上
  if (cell !== '' || row.length > 0) pushRow()
  return rows
}

/** 把 CSV 行转成对象数组（key 取表头，自动去空格） */
export function csvToObjects(text: string): Array<Record<string, string>> {
  const rows = parseCsv(text)
  if (rows.length === 0) return []
  const headers = rows[0].map((h) => h.trim().toLowerCase())
  return rows.slice(1).map((cells) => {
    const item: Record<string, string> = {}
    headers.forEach((header, index) => {
      item[header] = (cells[index] ?? '').trim()
    })
    return item
  })
}
