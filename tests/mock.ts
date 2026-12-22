import {
  branch,
  clone,
  flatten,
  uid,
  type Doc,
  type Frame,
  type Round,
  type Finding,
  type Task,
} from '../src/model.ts'
import { samples, example } from './samples.ts'
import { createProject, publish, save } from '../src/model.ts'

export const promptExample = '保留一级分类，把视觉干扰细分为遮挡视线和注意分散'
export const pause = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const concepts = [
  ['遮挡视线', '提示与外部景物重叠', /挡住|遮挡|遮住|遮蔽|覆盖了/],
  ['注意分散', '符号抢占注意力', /分心|注意力|过载|分散|干扰|眼花/],
  ['减少低头', '减少内外视线切换', /低头|抬头|视线切换|航向|高度|速度/],
  ['显示时机', '按情境收起提示', /关闭|关掉|消失|收起|精简|提醒|亮度/],
  ['佩戴体验', '身体负担与适配', /鼻梁|佩戴|重量|太阳穴|脖子|耳机|头晕|眼镜/],
  ['学习成本', '训练与操作适应', /练熟|训练|学习|培训|菜单|适应/],
  ['信息信任', '延迟与交叉核对', /核对|信任|延迟|慢了|怀疑|可靠/],
  ['机组协作', '共享信息与沟通', /沟通|机组|搭档|协作/],
  ['采纳意愿', '持续使用意愿', /愿意|接受|想用|不想用|抵触/],
] as const
const speaker = /^[ \t]*(飞行员|受访者|访谈员|采访者|访谈者|问|答|Q|A|P\d+)[ \t]*[：:][ \t]*/gim
export function answers(doc: Doc) {
  const hits = [...doc.text.matchAll(speaker)]
  return hits.flatMap((m, i) => {
    if (/^(访谈员|采访者|访谈者|问|Q)$/i.test(m[1])) return []
    const raw = doc.text.slice(m.index + m[0].length, hits[i + 1]?.index ?? doc.text.length)
    return [...raw.matchAll(/[^。！？!?\r\n]+[。！？!?]*/g)].flatMap((part) => {
      const quote = part[0].trim()
      if (!quote) return []
      const start = m.index + m[0].length + part.index + part[0].indexOf(quote)
      return [{ quote, start, end: start + quote.length, doc: doc.id }]
    })
  })
}
// Each lens groups the same interview evidence along different dimensions.
type Lens = [string, string, string, string, string, string[]]
const lenses: Lens[][] = [
  [
    [
      '飞行任务与信息需求',
      '飞行任务',
      '飞行员在执行任务时需要哪些信息？',
      '外部观察、提示时机、机组协作',
      '个人对技术的接受程度',
      ['信息获取:237', '外部观察:01', '使用条件:4568'],
    ],
    [
      '技术接受与使用意愿',
      '使用意愿',
      '哪些因素影响飞行员持续使用设备的意愿？',
      '实际收益、使用成本、信任',
      '具体飞行阶段的差异',
      ['使用收益:278', '使用成本:145', '采纳条件:036'],
    ],
    [
      '头戴显示设计需求',
      '设备需求',
      '哪些设计细节最值得优先改进？',
      '界面可读性、人体工学、操作方式',
      '态度随情境的变化',
      ['显示设计:012', '交互控制:356', '人员适配:478'],
    ],
  ],
  [
    [
      '辅助与干扰的边界',
      '信息显示',
      '辅助信息在什么条件下会变成干扰？',
      '视觉干扰、注意分配、提示时机',
      '普遍性功能需求与设备偏好',
      ['视觉干扰:01', '辅助价值:278', '边界条件:3456'],
    ],
    [
      '从期待到保留',
      '态度变化',
      '哪些体验让最初的期待变成保留？',
      '初次获益、体验落差、接受前提',
      '显示细节的具体设计',
      ['积极体验:28', '体验落差:146', '有条件使用:0357'],
    ],
    [
      '人机控制权的取舍',
      '控制权',
      '何时希望设备主动帮助，何时希望自己掌控？',
      '主动辅助、自主判断、适应代价',
      '各飞行阶段的任务频率',
      ['交给设备:238', '保留判断:0167', '适应代价:45'],
    ],
  ],
]
// Alternate lenses for repeating a round without changing the settings.
const alternatives: Lens[][] = [
  [
    [
      '使用前后的适应过程',
      '设备适应',
      '从戴上设备到形成习惯需要跨过哪些门槛？',
      '初次适配、使用磨合、持续意愿',
      '具体的信息呈现形式',
      ['初次适配:45', '使用磨合:0123', '长期采纳:678'],
    ],
    [
      '视野内外的信息流',
      '信息流动',
      '飞行员在显示器、外部环境和同伴之间如何获取信息？',
      '目视观察、信息检索、信息核实',
      '装备适配和长期意愿',
      ['目视观察:01', '信息检索:235', '信息核实:67'],
    ],
    [
      '飞行员的使用评价',
      '体验评价',
      '飞行员如何权衡设备的收益和成本？',
      '直接收益、额外负担、改进期待',
      '不同任务间的信息差异',
      ['直接收益:28', '额外负担:014', '改进期待:3567'],
    ],
  ],
  [
    [
      '辅助与干扰的边界',
      '辅助边界',
      '同一提示何时有用，何时让人想关掉？',
      '观察受阻、情境转换、保留理由',
      '持续训练中的变化',
      ['视觉干扰:01', '情境转换:237', '保留理由:4568'],
    ],
    [
      '看得见与看不见',
      '注意分配',
      '显示更醒目时，哪些线索反而被忽略？',
      '信息显著性、外界线索、机组对话',
      '佩戴舒适度与学习成本',
      ['信息显著性:23', '外界线索:016', '机组对话:7'],
    ],
    [
      '试用意愿的附加条件',
      '有条件采纳',
      '飞行员愿意继续使用的前提是什么？',
      '信任校准、个体适配、主动取舍',
      '显示位置的具体要求',
      ['信任校准:267', '个体适配:45', '主动取舍:0138'],
    ],
  ],
]
const tagsFor = (quote: string) => concepts.flatMap(([, , re], i) => (re.test(quote) ? [String(i)] : []))
export function generate(round: Round, docs: Doc[]): Frame[] {
  const tags = new Set(
    docs
      .filter((d) => round.docs.includes(d.id))
      .flatMap(answers)
      .flatMap((a) => tagsFor(a.quote)),
  )
  const source = round.source
  const presets = (round.alternate ? alternatives : lenses)[round.view]
  return presets.map(([name, root, core, focus, weak, groups], index) => {
    const level = round.level
    const roots = [
      branch(
        root,
        groups.flatMap((g) => {
          const [category, keys] = g.split(':')
          const included = [...keys].filter((k) => !tags.size || tags.has(k))
          if (!included.length) return []
          if (category === '视觉干扰' && level === 1) return [branch(category, [], included)]
          return [
            branch(
              category,
              level === 0
                ? []
                : included.map((k) => {
                    const [label, detail] = concepts[Number(k)]
                    return level === 1
                      ? branch(label, [], [k])
                      : branch(label, [branch(detail, [], [k])])
                  }),
              level === 0 ? included : [],
            ),
          ]
        }),
      ),
    ]
    if (!roots[0].children.length) roots[0].children.push(branch('其他相关体验', [], [...tags]))
    const frame: Frame = { name, roots, summary: [core, focus, weak] }
    if (!source) return frame
    const match = round.prompt
      .replace(/[“”「」‘’"']/g, '')
      .match(/(?:把|将)?([^，。、\s]+?)\s*细分为\s*([^，。和、与]+)[和、与]\s*([^，。\s]+)/)
    const target = match?.[1].replace(/^(把|将)/, '') ?? '视觉干扰'
    const parts =
      match && match[2].trim() && match[3].trim() && match[2].trim() !== match[3].trim()
        ? [match[2].trim(), match[3].trim()]
        : ['遮挡视线', '注意分散']
    if (index === 0) {
      const revised = clone(source)
      delete revised.edited
      revised.name = source.name + ' · 细化'
      const rows = flatten(revised.roots)
      const main = rows.find((r) => r.node.name === target)?.node ?? revised.roots[0]
      const children = parts.map((label, i) =>
        branch(
          label,
          [],
          tagsFor(label).length ? tagsFor(label) : main.tags.filter((_, n) => n % 2 === i),
        ),
      )
      if (main.name === target) {
        main.children = children
        main.tags = []
      } else if (!main.children.some((c) => c.name === target))
        main.children.push(branch(target, children))
      if (level !== round.sourceLevel) {
        for (const node of revised.roots) {
          if (level === 1 && round.sourceLevel === 2)
            for (const sub of node.children)
              for (const leaf of sub.children) {
                leaf.tags = flatten([leaf]).flatMap((r) => r.node.tags)
                leaf.children = []
              }
          if (level === 0)
            for (const sub of node.children) {
              sub.tags = flatten([sub]).flatMap((r) => r.node.tags)
              sub.children = []
            }
          if (level === 2)
            for (const { node: n } of flatten(node.children))
              if (!n.children.length && n.tags.length) {
                n.children = [branch(concepts[+n.tags[0]][1], [], n.tags)]
                n.tags = []
              }
        }
      }
      revised.summary[1] = [target, ...parts].join('、')
      return revised
    }
    const base = source.roots[0]
    frame.name = name + ' · ' + (index === 1 ? '重组' : '延伸')
    frame.roots[0].name = base.name
    frame.roots.push(...clone(source.roots.slice(1)))
    const relatedTags = new Set(parts.flatMap(tagsFor))
    const related = frame.roots[0].children.find((n) =>
      flatten([n]).some((r) => r.node.tags.some((k) => relatedTags.has(k))),
    )
    if (related && level > 0) {
      for (const group of frame.roots[0].children) {
        group.children = group.children.filter(
          (c) =>
            c.name !== target && !flatten([c]).some((r) => r.node.tags.some((k) => relatedTags.has(k))),
        )
      }
      related.children.push(
        branch(
          target,
          parts.map((s) => branch(s, [], tagsFor(s))),
        ),
      )
      frame.roots[0].children = frame.roots[0].children.filter((n) => n.tags.length || n.children.length)
    }
    return frame
  })
}
export function code(frame: Frame, task: Task, docs: Doc[]): Finding[] {
  const rows = flatten(frame.roots).sort((a, b) => b.path.length - a.path.length)
  return docs
    .filter((d) => task.docs.includes(d.id))
    .flatMap((doc) => {
      let last = 0
      return answers(doc).flatMap((a) => {
        const tags = tagsFor(a.quote)
        const match =
          tags.map((k) => rows.find((r) => r.node.tags.includes(k))).find(Boolean) ??
          rows.find((r) => r.node.name.length >= 2 && a.quote.includes(r.node.name))
        if (!match) return []
        if (a.start < last || doc.text.slice(a.start, a.end) !== a.quote) throw Error('原文定位校验失败')
        last = a.end
        const key = tags.find((k) => match.node.tags.includes(k))
        const word = key ? a.quote.match(concepts[+key][2])?.[0] : match.node.name
        const reason =
          '受访者提到「' +
          word +
          '」' +
          (key ? '，反映了' + concepts[+key][1] : '') +
          '，因此归入「' +
          match.node.name +
          '」。'
        return [
          { ...a, id: uid(), task: task.id, node: match.node.id, reason, status: '待复核' as const },
        ]
      })
    })
}
export function roundOf(
  p: ReturnType<typeof createProject>,
  opts: { level: number; view: number; docs: string[] },
  t?: import('../src/model.ts').Tree,
  prompt = '',
): Round {
  const last = p.last
  const alternate =
    !!last &&
    !last.alternate &&
    !last.source &&
    !t &&
    opts.level === last.level &&
    opts.view === last.view &&
    opts.docs.length === last.docs.length &&
    opts.docs.every((id) => last.docs.includes(id))
  return {
    ...opts,
    alternate,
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
export function demoProject() {
  const p = createProject(example)
  p.demo = true
  p.docs = samples()
  const round = roundOf(p, { level: 1, view: 0, docs: p.docs.map((d) => d.id) })
  publish(p, round, generate(round, p.docs))
  return p
}

// Optional, isolated preview. Produce actual review entries from the bundled
// interviews and keep the same locked-material rule as a completed coding task.
export function reviewExample(openReview = false) {
  const p = demoProject()
  const tree = p.trees[save(p,p.trees[p.cards[openReview ? 0 : 1]])]
  const task:Task = {
    id:uid(), docs:p.docs.map(d=>d.id), materials:clone(p.docs),question:p.question,
    state:'完成',doc:p.docs[0].id,history:[],items:[],attempt:1,
  }
  task.items=code(tree.frame,task,task.materials)
  task.active=task.items[0]?.id
  task.doc=task.items[0]?.doc??task.doc
  tree.task=task
  if (openReview) {
    p.selected = tree.id
    p.review = true
  }
  p.locked=true
  return p
}
