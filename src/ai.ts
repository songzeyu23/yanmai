import {
  uid,
  flatten,
  levels,
  views,
  type Round,
  type Task,
  type Frame,
  type Branch,
  type Finding,
  type Doc,
  type Mode,
} from './model'
import { answers, evidence } from './evidence'
type Suggestion = { sentence: number; end: number; node: number; reason: string }
async function request<T>(
  kind: string,
  input: unknown,
  mode: Mode = 'auto',
  wholeAnswers = false,
): Promise<T & { cached: boolean }> {
  let response
  try {
    response = await fetch('/api/' + kind, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input, mode, wholeAnswers }),
    })
  } catch {
    throw Error('请确认本地服务正在运行。')
  }
  if (!response.headers.get('content-type')?.includes('application/json'))
    throw Error('请通过正式版启动脚本打开工作台。')
  const result = await response.json()
  if (!response.ok) throw Error(result.error)
  return result
}
function clean(nodes: Branch[]): unknown[] {
  return nodes.map((n) => ({ name: n.name, children: clean(n.children) }))
}
type InputNode = { name: string; children: InputNode[] }
export function identify(nodes: InputNode[]): Branch[] {
  return nodes.map((n) => ({ name: n.name, id: uid(), tags: [], children: identify(n.children) }))
}
export async function generate(r: Round, docs: Doc[]) {
  const input = {
    question: r.question,
    field: r.field,
    background: r.background,
    level: levels[r.level],
    view: views[r.view],
    source: r.source && {
      name: r.source.name,
      roots: clean(r.source.roots),
      summary: r.source.summary,
    },
    prompt: r.prompt,
    documents: docs
      .filter((d) => r.docs.includes(d.id))
      .map((d) => d.text.replace(/\r\n/g, '\n').trim()),
  }
  const { frames, cached } = await request<{ frames: Frame[] }>('trees', input, r.mode)
  return { frames: frames.map((f) => ({ ...f, roots: identify(f.roots) })), cached }
}
export async function code(frame: Frame, task: Task, progress: (done: number) => void) {
  const leaves = flatten(frame.roots).filter((row) => !row.node.children.length)
  const nodes = leaves.map((row, i) => ({ id: i + 1, path: row.path.map((n) => n.name) }))
  const findings: Finding[] = []
  let cachedCount = 0,
    processed = 0
  for (const doc of task.materials) {
    const lines = answers(doc)
    if (!lines.length) continue
    const { items, cached } = await request<{ items: Suggestion[] }>(
      'code',
      {
        question: task.question,
        perspective: frame.summary,
        nodes,
        transcript: doc.text.replace(/\r\n/g, '\n').trim(),
        sentences: lines.map((l, i) => ({ id: i + 1, turn: l.turn, text: l.quote })),
      },
      task.mode,
      task.attempt > 1,
    )
    if (cached) cachedCount++
    for (const item of items) {
      const line = evidence(doc, lines, item.sentence, item.end)
      findings.push({
        ...line,
        id: uid(),
        task: task.id,
        node: leaves[item.node - 1].node.id,
        reason: item.reason,
        status: '待复核',
      })
    }
    progress(++processed)
  }
  return { items: findings, cachedCount, processed }
}
export function sourceLabel(task: Task) {
  if (!task.processed) return '无可编码原句'
  if (task.cachedCount === task.processed) return 'DeepSeek · 预生成回放'
  return task.cachedCount ? 'DeepSeek · 部分缓存' : 'DeepSeek · 实时生成'
}
