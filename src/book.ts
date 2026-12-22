import { flatten, depth, stats, type Tree } from './model.ts'

export function table(tree: Tree) {
  const rows = flatten(tree.frame.roots)
  const max = depth(rows)
  const totals = new Map(rows.map(({ node }) => [node.id, { count: 0, people: new Set<string>() }]))
  const paths = new Map(rows.map((r) => [r.node.id, r.path]))
  for (const f of tree.task!.items)
    if (f.status === '接受') {
      for (const node of paths.get(f.node) ?? []) {
        const a = totals.get(node.id)!
        a.count++
        a.people.add(f.doc)
      }
    }
  const headers = Array.from({ length: max }, (_, i) => ('一二三四五六七八九十'[i] ?? i + 1) + '级编码')
  return [
    [...headers, '编码频次', '涉及人数'],
    ...rows.map(({ path, node }) => {
      const a = totals.get(node.id)!
      return [...headers.map((_, i) => path[i]?.name ?? ''), a.count, a.people.size]
    }),
  ]
}
export async function workbook(tree: Tree) {
  const Excel = (await import('exceljs')).default
  const book = new Excel.Workbook()
  const sheet = book.addWorksheet('层级编码本', { views: [{ state: 'frozen', ySplit: 1 }] })
  const data = table(tree)
  sheet.addRows(data)
  sheet.columns.forEach((col, i) => {
    col.width = i >= data[0].length - 2 ? 16 : 30
  })
  sheet.eachRow((row, i) => {
    row.height = 24
    row.eachCell((cell) => {
      cell.alignment = { vertical: 'middle', shrinkToFit: true }
      cell.font = {
        name: 'Microsoft YaHei',
        size: 11,
        bold: i === 1,
        color: { argb: i === 1 ? 'FFFFFFFF' : 'FF212935' },
      }
      if (i === 1 || i % 2 === 0)
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: i === 1 ? 'FF334762' : 'FFF1F5FA' },
        }
    })
  })
  return book.xlsx.writeBuffer()
}
export async function download(project: string, t: Tree) {
  const s = stats(t.task!.items)
  const url = URL.createObjectURL(
    new Blob([await workbook(t)], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download =
    [project, t.frame.name, '层级编码本', ...(s.done < s.total ? ['未完成'] : [])]
      .join('_')
      .replace(/[\\/:*?"<>|]/g, '_') + '.xlsx'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
