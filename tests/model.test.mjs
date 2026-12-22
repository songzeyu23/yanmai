import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  branch,
  createProject,
  move,
  flatten,
  publish,
  stats,
  depth,
  save,
  migrateProject,
  matchingSnapshot,
  savedNameTaken,
  unusedName,
  copyTree,
  renameTree,
  removeTree,
  decide,
  visit,
  previous,
  nextFinding,
  validate,
  readFiles,
} from '../src/model.ts'
import { example, samples } from './samples.ts'
import { roundOf, generate, code } from './mock.ts'
import { table, workbook } from '../src/book.ts'
import Excel from 'exceljs'
import { mkdir, writeFile } from 'node:fs/promises'
test('A14 第 8 节示例，写出并重新打开 Excel 工作簿', async () => {
  const a = branch('遮挡视线'),
    b = branch('注意分散'),
    c = branch('其他干扰')
  const roots = [branch('信息显示', [branch('视觉干扰', [a, b, c])])]
  const items = [a, a, b, b, a].map(({ id }, i) => ({
    doc: i === 3 ? 'P02' : 'P01',
    node: id,
    status: i === 4 ? '拒绝' : '接受',
  }))
  const t = { frame: { roots }, task: { items } }
  const expected = [
    ['一级编码', '二级编码', '三级编码', '编码频次', '涉及人数'],
    ['信息显示', '', '', 4, 2],
    ['信息显示', '视觉干扰', '', 4, 2],
    ['信息显示', '视觉干扰', '遮挡视线', 2, 1],
    ['信息显示', '视觉干扰', '注意分散', 2, 2],
    ['信息显示', '视觉干扰', '其他干扰', 0, 0],
  ]
  assert.deepEqual(table(t), expected)
  const wb = new Excel.Workbook()
  const buffer = await workbook(t)
  await mkdir('test-output', { recursive: true })
  await writeFile('test-output/A14.xlsx', buffer)
  await wb.xlsx.load(buffer)
  const sheet = wb.getWorksheet('层级编码本')
  assert.deepEqual(
    sheet
      .getSheetValues()
      .slice(1)
      .map((r) => r.slice(1)),
    expected,
  )
})
test('A04 两种视角、三档粒度与原文锚点', () => {
  const p = createProject(example)
  p.docs = samples()
  for (const view of [0, 1])
    for (const level of [0, 1, 2]) {
      const round = roundOf(p, { docs: [p.docs[0].id], level, view })
      const frames = generate(round, p.docs)
      assert.equal(new Set(frames.map((f) => f.summary[0])).size, 3)
      for (const f of frames) {
        const rows = flatten(f.roots)
        assert.equal(depth(rows), level + 2)
        assert.equal(validate(f), undefined)
        const findings = code(f, { id: 'task', docs: p.docs.map((x) => x.id) }, p.docs)
        for (const doc of p.docs) {
          let last = 0
          for (const item of findings.filter((x) => x.doc === doc.id)) {
            assert(item.start >= last)
            assert.equal(item.quote, doc.text.slice(item.start, item.end))
            assert(rows.some((r) => r.node.id === item.node))
            last = item.end
          }
          assert(last > 0)
        }
      }
    }
})
test('A05 A07 版本隔离与非法移动', () => {
  const p = createProject(example)
  p.docs = samples()
  const round = roundOf(p, { docs: [p.docs[0].id], level: 1, view: 1 })
  publish(p, round, generate(round, p.docs))
  const t = p.trees[p.selected]
  const saved = save(p, t)
  assert.notEqual(saved, t.id)
  assert.equal(save(p, t), saved)
  const name = t.frame.name
  t.frame.name = '未保存'
  publish(p, round, generate(round, p.docs))
  assert.equal(p.trees[saved].frame.name, name)
  assert.equal(p.trees[t.id], undefined)
  assert.equal(Object.keys(p.trees).length, 4)
  const rows = flatten(t.frame.roots)
  assert(!move(t.frame.roots, rows[0].node.id, rows[1].node.id))
})
test('保存时单独命名，重名仅在同一项目检查，复制不会生成重名树', () => {
  const p = createProject(example)
  p.docs = samples()
  const round = roundOf(p, { docs: p.docs.map((d) => d.id), level: 1, view: 0 })
  publish(p, round, generate(round, p.docs))
  const t = p.trees[p.selected],
    original = t.frame.name
  const id = save(p, t, { name: '  HMD 需求  ' })
  assert.equal(t.frame.name, original)
  assert.equal(p.trees[id].frame.name, 'HMD 需求')
  assert.equal(matchingSnapshot(p, t).id, id)
  assert.equal(savedNameTaken(createProject(example), 'HMD 需求'), false)
  assert.equal(savedNameTaken(p, ' hmd 需求 '), true)
  t.frame.roots[0].name = '修改节点'
  assert.equal(matchingSnapshot(p, t), undefined)
  assert.throws(() => save(p, t, { name: 'HMD 需求' }))
  assert.throws(() => save(p, t, { name: ' ' }))
  const name = unusedName(p, 'HMD 需求')
  assert.equal(name, 'HMD 需求（2）')
  const second = save(p, t, { name })
  assert.equal(matchingSnapshot(p, t).id, second)
  assert.notEqual(p.trees[id].frame.roots[0].name, t.frame.roots[0].name)
  copyTree(p, p.trees[id])
  const firstCopy = p.trees[p.selected].frame.name
  copyTree(p, p.trees[id])
  assert.notEqual(p.trees[p.selected].frame.name, firstCopy)
})
test('旧项目拆分保留复核记录，重复载入不再拆分', () => {
  const p = createProject(example)
  p.docs = samples()
  const round = roundOf(p, { docs: [p.docs[0].id], level: 1, view: 0 })
  publish(p, round, generate(round, p.docs))
  const saved = p.trees[p.selected]
  saved.frame.name = '旧版保存'
  saved.saved = structuredClone(saved.frame)
  saved.task = { docs: p.docs.map((d) => d.id), active: '位置', items: [{ status: '接受' }] }
  delete p.locked
  migrateProject(p)
  migrateProject(p)
  const card = p.trees[p.cards[0]]
  assert.equal(Object.keys(p.trees).length, 4)
  assert.equal(matchingSnapshot(p, card), saved)
  assert.equal(saved.task.active, '位置')
  assert.equal(saved.task.items[0].status, '接受')
  assert(!card.task && !card.saved && p.locked)
  assert.notEqual(card.initial.name, card.frame.name)
  p.docs.splice(0)
  assert.equal(saved.task.materials.length, 3)
  card.frame.name = '改名后'
  const id = save(p, card)
  assert.equal(p.trees[id].snapshotNumber, 2)
  assert.equal(saved.frame.name, '旧版保存')
  delete p.trees[card.id]
  assert.equal(p.trees[id].frame.name, '改名后')
})
test('前后浏览保留判断，跨文稿跳转后可循原路前进', () => {
  const items = ['a', 'a', 'b', 'b'].map((doc, i) => ({
    id: String(i),
    doc,
    status: i === 1 ? '拒绝' : '待复核',
  }))
  const q = { items, doc: 'a', active: '0' }
  const before = stats(items)
  visit(q, nextFinding(q))
  assert.equal(q.active, '1')
  visit(q, items[3])
  assert.equal(nextFinding(q), undefined)
  previous(q)
  previous(q)
  assert.equal(q.active, '0')
  visit(q, nextFinding(q))
  assert.equal(nextFinding(q).id, '3')
  visit(q, nextFinding(q))
  assert.equal(q.doc, 'b')
  assert.deepEqual(stats(items), before)
  previous(q)
  decide(q, '接受')
  assert.equal(q.active, '2')
  assert.equal(nextFinding(q).id, '3')
})
test('复核跨文稿返回、改判、手动跳转和完成后回看', () => {
  const items = ['a', 'b', 'b'].map((doc, i) => ({ id: String(i), doc, status: '待复核' }))
  const q = { items, doc: 'a', active: '0' }
  decide(q, '拒绝')
  assert.equal(q.doc, 'b')
  previous(q)
  assert.equal(q.doc, 'a')
  assert.equal(items[0].status, '拒绝')
  decide(q, '接受')
  assert.equal(stats(items).done, 1)
  visit(q, items[2])
  previous(q)
  assert.equal(q.active, '1')
  decide(q, '推迟')
  decide(q, '接受')
  previous(q)
  assert.equal(q.active, '2')
  previous(q)
  assert.equal(q.active, '1')
  decide(q, '接受')
  assert.equal(stats(items).percent, 100)
  previous(q)
  assert.equal(q.active, '1')
  assert.equal(stats(items).percent, 100)
})
test('树菜单不改变原候选，副本无任务，删除清理对比选择且不解锁材料', () => {
  const p = createProject(example)
  p.docs = samples()
  const r = roundOf(p, { docs: [p.docs[0].id], level: 2, view: 0 })
  publish(p, r, generate(r, p.docs))
  const t = p.trees[p.selected]
  const saved = p.trees[save(p, t)]
  p.locked = true
  saved.task = { state: '完成', items: [] }
  renameTree(p, saved, '新名称')
  assert.equal(matchingSnapshot(p, t), saved)
  assert.notEqual(t.frame.name, saved.frame.name)
  copyTree(p, saved)
  const copy = p.trees[p.selected]
  assert(!copy.task)
  renameTree(p, copy, '新名称')
  assert.notEqual(copy.frame.name, saved.frame.name)
  p.compare = [copy.id, saved.id, t.id]
  removeTree(p, saved.id)
  assert.deepEqual(p.compare, [copy.id, t.id])
  assert.equal(p.selected, copy.id)
  migrateProject(p)
  assert(p.locked)
})
test('A13 未知发言、无匹配、重复编号、99% 上限', async () => {
  const docs = readFiles(
    [],
    [
      { name: 'x.txt', text: '访谈员：注意力如何？\n受访者：今年三月。' },
      { name: 'x.txt', text: 'abc' },
    ],
  )
  assert.equal(docs.errors.length, 1)
  const frame = { roots: [branch('注意分散', [], ['1'])] }
  const task = { docs: [docs.docs[0].id], items: code(frame, { docs: [docs.docs[0].id] }, docs.docs) }
  assert.equal(task.items.length, 0)
  assert.deepEqual(table({ frame, task })[1], ['注意分散', 0, 0])
  assert.equal(stats([...Array(500).fill({ status: '拒绝' }), { status: '推迟' }]).percent, 99)
})
