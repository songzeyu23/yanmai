export const uid = () => crypto.randomUUID()
export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x))
export type Doc = { id: string; name: string; text: string }
export type Profile = { name: string; field: string; question: string; background: string }
export type Branch = { id: string; name: string; tags: string[]; children: Branch[] }
export const branch = (name: string, children: Branch[] = [], tags: string[] = []): Branch => ({
  id: uid(),
  name,
  children,
  tags,
})
export type Frame = { name: string; summary: string[]; roots: Branch[]; edited?: boolean }
export const dimensions = ['核心视角', '重点关注', '可能弱化']
export const levels = ['粗略', '适中', '精细']
export const views = ['常规', '探索']
export type Options = { docs: string[]; level: number; view: number }
export type Mode = "auto" | "refresh" | "only"
export type Round = Options &
  Profile & {
    mode?:Mode
    cached?:boolean
    alternate?: boolean
    id: string
    date: string
    files: { id: string; name: string }[]
    sourceLevel?: number
    source?: Frame
    prompt: string
  }
export type Verdict = '待复核' | '接受' | '拒绝' | '推迟'
export type Finding = {
  id: string
  task: string
  doc: string
  start: number
  end: number
  quote: string
  node: string
  reason: string
  status: Verdict
}
export type Task = {
  id: string
  question: string
  docs: string[]
  materials: Doc[]
  state: '编码中' | '编码失败' | '完成'
  items: Finding[]
  doc: string
  active?: string
  history?: string[]
  forward?: string[]
  error?: string
  mode?:Mode
  cachedCount?:number
  processed?:number
  attempt: number
}
export type Tree = {
  id: string
  frame: Frame
  initial: Frame
  saved?: Frame
  round: Round
  task?: Task
  copyOf?: string
  snapshotOf?: string
  candidateName?: string
  snapshotNumber?: number
}
export type Project = Profile & {
  id: string
  locked: boolean
  docs: Doc[]
  trees: Record<string, Tree>
  cards: string[]
  selected: string
  compare: string[]
  review: boolean
  closed: boolean
  last?: Round
  pending?: Round
  failure?: string
  demo?: boolean
}
export type DB = { projects: Project[]; current: string }
export const createProject = (profile: Profile): Project => ({
  ...profile,
  id: uid(),
  locked: false,
  docs: [],
  trees: {},
  cards: [],
  selected: '',
  compare: [],
  review: false,
  closed: false,
})
export const dirty = (t: Tree) => JSON.stringify(t.frame) !== JSON.stringify(t.saved ?? t.initial)
const nameKey = (name: string) => name.trim().normalize('NFKC').toLowerCase()
export function savedNameTaken(p: Project, name: string, except?: string) {
  const key = nameKey(name)
  return Object.values(p.trees).some(
    (t) =>
      t.id !== except && t.saved && (nameKey(t.saved.name) === key || nameKey(t.frame.name) === key),
  )
}
export function unusedName(p: Project, name: string) {
  const base = name.trim()
  let candidate = base
  for (let n = 2; savedNameTaken(p, candidate); n++) candidate = base + '（' + n + '）'
  return candidate
}
// A candidate always restores to its generated frame. Only saved trees own tasks.
export function matchingSnapshot(p: Project, t: Tree) {
  if (t.saved) return undefined
  // The name chosen in the save dialog belongs to the saved tree only.
  const content = (f: Frame) => JSON.stringify([f.summary, f.roots])
  const frame = content(t.frame)
  const matches = Object.values(p.trees).filter(
    (s) =>
      s.snapshotOf === t.id &&
      s.saved &&
      (s.candidateName ?? s.initial.name) === t.frame.name &&
      content(s.saved) === frame,
  )
  return matches.find((s) => !s.task && !dirty(s)) ?? matches.at(-1)
}
export function save(
  p: Project,
  t: Tree,
  options: { id?: string; name?: string; fresh?: boolean } = {},
) {
  if (t.saved) {
    if (!t.task) t.saved = clone(t.frame)
    return t.id
  }
  const previous = matchingSnapshot(p, t)
  if (!options.fresh && previous) return previous.id
  const id = options.id ?? uid()
  const name = (options.name ?? t.frame.name).trim()
  if (!name || savedNameTaken(p, name)) throw Error('请使用未被占用的编码树名称')
  const frame = { ...clone(t.frame), name }
  const n = Object.values(p.trees).reduce(
    (max, s) => (s.snapshotOf === t.id ? Math.max(max, s.snapshotNumber ?? 0) : max),
    0,
  )
  p.trees[id] = {
    id,
    frame,
    saved: clone(frame),
    initial: clone(frame),
    round: clone(t.round),
    snapshotOf: t.id,
    candidateName: t.frame.name,
    snapshotNumber: n + 1,
  }
  return id
}
// Older projects shared a tree ID between a card and a saved row. Keep the
// original ID and review state on the saved row and split off a new candidate.
export function migrateProject(p: Project) {
  p.locked ||= Object.values(p.trees).some((t) => !!t.task)
  for (const tree of Object.values(p.trees)) {
    const q = tree.task
    if (q && !q.materials) q.materials = clone(p.docs.filter((d) => q.docs.includes(d.id)))
    if (q && !q.history) {
      // Older tasks have no navigation history. Use reviewed items in document order.
      const end = q.active ? q.items.findIndex((f) => f.id === q.active) : q.items.length
      q.history = q.items
        .slice(0, end)
        .filter((f) => f.status !== '待复核')
        .map((f) => f.id)
    }
  }
  p.cards = p.cards.map((id) => {
    const t = p.trees[id]
    if (!t?.saved) return id
    const candidate = uid()
    p.trees[candidate] = {
      id: candidate,
      frame: clone(t.frame),
      initial: clone(t.initial),
      round: clone(t.round),
    }
    t.snapshotOf = candidate
    t.candidateName = t.saved.name
    t.snapshotNumber = 1
    if (!t.task && dirty(t)) {
      if (p.selected === id) p.selected = candidate
      p.compare = p.compare.map((x) => (x === id ? candidate : x))
      t.frame = clone(t.saved)
    }
    return candidate
  })
}
export function publish(p: Project, round: Round, frames: Frame[]) {
  if (frames.length !== 3) throw Error('未生成完整的三棵树')
  for (const id of p.cards) delete p.trees[id]
  p.cards = frames.map((frame) => {
    const id = uid()
    p.trees[id] = { id, frame, initial: clone(frame), round }
    return id
  })
  p.last = round
  p.selected = p.cards[0]
  p.compare = []
  p.review = false
  delete p.pending
  delete p.failure
}
export function copyTree(p: Project, t: Tree) {
  const id = uid()
  const frame = clone(t.frame)
  frame.name = unusedName(p, frame.name + ' · 副本')
  p.trees[id] = {
    id,
    frame,
    saved: clone(frame),
    initial: clone(frame),
    round: clone(t.round),
    copyOf: t.frame.name,
  }
  if (!p.review && !p.compare.length) p.selected = id
}
export function renameTree(p: Project, tree: Tree, value: string) {
  const name = value.trim()
  if (!tree.saved || !name || savedNameTaken(p, name, tree.id)) return
  tree.frame.name = name
  tree.saved.name = name
}
export function removeTree(p: Project, id: string) {
  if (!p.trees[id] || p.trees[id].task?.state === '编码中') return
  delete p.trees[id]
  p.cards = p.cards.map((k) => (k === id ? '' : k))
  p.compare = p.compare.filter((k) => k !== id)
  if (p.selected === id) {
    p.review = false
    p.selected = p.compare[0] ?? p.cards.find(Boolean) ?? Object.keys(p.trees)[0] ?? ''
  }
}
export type Row = { node: Branch; path: Branch[]; siblings: Branch[]; i: number }
export function flatten(roots: Branch[], path: Branch[] = []): Row[] {
  return roots.flatMap((node, i) => {
    const next = [...path, node]
    return [{ node, path: next, siblings: roots, i }, ...flatten(node.children, next)]
  })
}
export const depth = (rows: Row[]) => rows.reduce((n, r) => Math.max(n, r.path.length), 0)
export function validate(f: Frame) {
  if (!f.name.trim()) return '请输入树名'
  if (!f.roots.length) return '编码树至少需要一个节点'
  for (const { node, siblings } of flatten(f.roots)) {
    if (!node.name.trim()) return '节点名称不能为空'
    if (siblings.some((b) => b !== node && b.name.trim() === node.name.trim()))
      return '同级节点名称重复，请修改「' + node.name + '」'
  }
}
export function move(roots: Branch[], id: string, parent: string) {
  const rows = flatten(roots),
    r = rows.find((x) => x.node.id === id),
    dest = rows.find((x) => x.node.id === parent)
  if (!r || (parent && !dest) || dest?.path.includes(r.node)) return false
  r.siblings.splice(r.i, 1)
  ;(dest?.node.children ?? roots).push(r.node)
  return true
}
export function stats(items: Finding[]) {
  const count = (s: Verdict) => items.filter((f) => f.status === s).length
  const yes = count('接受'),
    no = count('拒绝'),
    done = yes + no,
    total = items.length,
    later = count('推迟'),
    todo = total - done - later
  return {
    yes,
    no,
    done,
    total,
    later,
    todo,
    percent: total === 0 ? 0 : done === total ? 100 : Math.min(99, Math.round((100 * done) / total)),
  }
}
export function state(t: Tree) {
  if (!t.task) return t.saved ? '待编码' : '候选'
  if (t.task.state !== '完成') return t.task.state
  const s = stats(t.task.items)
  return !s.total
    ? '无编码建议'
    : s.done === s.total
      ? '复核完成'
      : !s.done && !s.later
        ? '待复核'
        : '复核中'
}
export function action(t: Tree) {
  return {
    待复核: '开始复核',
    复核中: '继续复核',
    复核完成: '查看结果',
    无编码建议: '查看结果',
    编码失败: '重试编码',
    编码中: '编码中',
    待编码: '编码',
    候选: '保存并开始编码',
  }[state(t)]
}
export function visit(task: Task, next?: Finding, doc = task.doc) {
  if (task.active !== next?.id) {
    if (next && task.forward?.at(-1) === next.id) task.forward.pop()
    else delete task.forward
  }
  if (task.active && task.active !== next?.id) {
    const history = (task.history ??= [])
    if (history.at(-1) !== task.active) history.push(task.active)
  }
  task.active = next?.id
  task.doc = next?.doc ?? doc
  if (task.active && task.history?.at(-1) === task.active) task.history.pop()
}
export function previous(task: Task) {
  while (task.history?.length) {
    const id = task.history.pop()
    const item = task.items.find((f) => f.id === id)
    if (!item || item.id === task.active) continue
    if (task.active) (task.forward ??= []).push(task.active)
    task.active = item.id
    task.doc = item.doc
    return
  }
}
export function nextFinding(task: Task) {
  if (!task.active) return
  const forward = task.forward?.at(-1)
  if (forward) return task.items.find((f) => f.id === forward)
  const index = task.items.findIndex((f) => f.id === task.active)
  return index >= 0 ? task.items[index + 1] : undefined
}
export function decide(task: Task, status: Verdict) {
  const i = task.items.findIndex((f) => f.id === task.active)
  if (i < 0) return
  delete task.forward
  task.items[i].status = status
  const pending = (f: Finding) => f.status === '待复核'
  const next = task.items.slice(i + 1).find(pending) ?? task.items.find(pending)
  visit(task, next)
}
export function openDoc(task: Task, id: string) {
  visit(
    task,
    task.items.find((f) => f.doc === id && f.status === '待复核'),
    id,
  )
}
export function readFiles(previous: Doc[], files: { name: string; text?: string; error?: string }[]) {
  const names = new Set(previous.map((d) => d.name.toLowerCase()))
  const docs: Doc[] = [],
    errors: string[] = []
  for (const { name, text, error } of files) {
    const key = name.slice(0, -4).trim()
    const reason =
      !/\.txt$/i.test(name) || !key
        ? '请选择有受访者编号的 TXT 文件'
        : error ||
          (!text?.trim() ? '内容为空' : names.has(key.toLowerCase()) ? '编号重复，请更名后重新导入' : '')
    if (reason) errors.push(name + ' · ' + reason)
    else {
      docs.push({ id: uid(), name: key, text: text! })
      names.add(key.toLowerCase())
    }
  }
  return { docs, errors }
}
