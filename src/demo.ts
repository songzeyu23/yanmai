import { createProject, uid, clone, type Doc, type Round } from './model'
import p1 from './demo/P01.txt?raw'
import p2 from './demo/P02.txt?raw'
import p3 from './demo/P03.txt?raw'
export const example = {
  name: 'AI 搜索用户信任研究',
  field: '人机交互',
  question:
    '用户在什么情况下会直接采纳 AI 搜索的回答，什么时候会进一步核实？核实后，他们如何决定哪些内容可以用？',
  background:
    '我们正在改进一款 AI 搜索产品的回答页。用户可以直接阅读整理好的答案，也可以点开引用、查看原文或继续追问。只看点击记录，很难判断用户没点引用是因为相信答案、赶时间，还是已经换了别的渠道查证。\n\n本次访谈请用户回忆最近一次具体的搜索经历，从当时要解决的问题聊起，了解他们看到了什么、在哪一步产生疑问，以及最后实际采用了哪些信息。研究结果将用于判断回答页应优先展示哪些线索，帮助用户决定是否需要进一步核实。',
}
export const samples = () =>
  [p1, p2, p3].map((text, i) => ({
    name: 'P0' + (i + 1),
    text: text.replace(/\r\n/g, '\n').trim(),
    id: uid(),
  }))
export function demoProject() {
  const p = createProject(example)
  p.demo = true
  p.docs = samples()
  return p
}
export const promptExample =
  '保留原有主干，细分用户核实答案的具体做法，区分追问、查原始出处和亲自试验。'
export { answers } from './evidence'
export function roundOf(
  p: ReturnType<typeof createProject>,
  opts: { level: number; view: number; docs: string[] },
  t?: import('./model.ts').Tree,
  prompt = '',
): Round {
  return {
    ...opts,

    id: uid(),
    date: new Date().toLocaleString('zh-CN', { hour12: false }),
    files: p.docs.filter((d) => opts.docs.includes(d.id)).map(({ id, name }) => ({ id, name })),
    name: p.name,
    field: p.field,
    question: p.question,
    background: p.background,
    source: t ? clone(t.frame) : undefined,
    sourceLevel: t?.round.level,
    prompt,
  }
}
