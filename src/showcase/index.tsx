import { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { produce } from 'immer'
import { ArrowRight, Columns2, Network, FileText, RotateCcw, Check } from 'lucide-react'
import { demoProject, roundOf } from '../demo'
import { answers, evidence } from '../evidence'
import { identify } from '../ai'
import { dimensions, flatten, publish, uid, stats, type Task } from '../model'
import { Canvas } from '../Canvas'
import { Review } from '../Review'
import { Seal } from '../Engravings'
import { Phrase, QuoteMark } from '../PrintMarks'
import { Dialog, Confirm } from '../ui'
import data from './results.json'
import '../style.css'
import '../workbench.css'
import '../manuscript.css'
import '../map.css'
import '../edition.css'
import '../review.css'
import './showcase.css'

// Material and result order are fixed. Check every reference against the bundled transcript.
function prepare() {
  const project = demoProject()
  const docs = project.docs.map((d) => d.id)
  const round = roundOf(project, { docs, level: 1, view: 0 })
  publish(
    project,
    { ...round, cached: true },
    data.frames.map((f) => ({ ...f, roots: identify(f.roots) })),
  )
  const trees = project.cards.map((id) => project.trees[id])
  const leaves = flatten(trees[1].frame.roots).filter((r) => !r.node.children.length)
  const id = uid()
  const items = project.docs.flatMap((doc, i) => {
    const lines = answers(doc)
    return data.items[i].map((row) => ({
      ...evidence(doc, lines, row.sentence, row.end),
      id: uid(),
      task: id,
      node: leaves[row.node - 1].node.id,
      reason: row.reason,
      status: '待复核' as const,
    }))
  })
  const task: Task = {
    id,
    docs,
    materials: project.docs,
    question: project.question,
    state: '完成',
    items,
    doc: items[0].doc,
    active: items[0].id,
    history: [],
    attempt: 1,
    mode: 'only',
    processed: docs.length,
    cachedCount: docs.length,
  }
  trees[1].task = task
  return { project, trees }
}
function Showcase() {
  const [session, set] = useState(prepare)
  const { project: p, trees } = session
  const [index, choose] = useState(1)
  const [page, view] = useState<'tree' | 'compare' | 'review'>('tree')
  const [popup, show] = useState<number | 'info' | 'reset' | null>(null)
  const [toolbar, tools] = useState<HTMLDivElement | null>(null)
  const t = trees[index],
    task = trees[1].task!,
    progress = stats(task.items)
  const close = () => show(null)
  function review() {
    choose(1)
    view('review')
  }
  const label =
    progress.done === progress.total
      ? '查看复核结果'
      : progress.done || progress.later
        ? '继续复核'
        : '开始复核'
  useEffect(() => {
    if (window.innerWidth < 1000) window.scrollTo(0, 0)
  }, [page])
  const action = (
    <button className="primary next-action" onClick={review}>
      {index === 1 || page === 'compare' ? label : '用第 2 棵树复核'} <ArrowRight />
    </button>
  )
  return (
    <div className="showcase">
      <div className="mast">
        <div className="wordmark">
          <Seal />
          言脉 <span>YANMAI</span>
        </div>
        <span className="push">在线演示 · 模拟访谈与预生成结果</span>
        <button className="plain" onClick={() => show('reset')}>
          <RotateCcw />
          重新体验
        </button>
      </div>
      <div className="app">
        {page === 'review' ? (
          <Review
            p={p}
            t={trees[1]}
            update={(fn) => set((s) => produce(s, (d) => fn(d.trees[1].task!)))}
            back={() => view('tree')}
            info={() => show('info')}
          />
        ) : page === 'compare' ? (
          <main className="compare">
            <header className="row">
              <h1 className="push">编码树对比</h1>
              <button onClick={() => view('tree')}>退出对比</button>
              {action}
            </header>
            <div className="columns">
              {trees.map((tr, i) => (
                <section key={tr.id}>
                  <div className="row">
                    <button
                      className="plain"
                      onClick={() => {
                        choose(i)
                        view('tree')
                      }}
                    >
                      <h3>{tr.frame.name}</h3>
                      <ArrowRight />
                    </button>
                  </div>
                  <small>
                    候选 0{i + 1}　·　{flatten(tr.frame.roots).length} 个节点
                  </small>
                  <Canvas compact roots={tr.frame.roots} />
                </section>
              ))}
            </div>
            <div className="matrix">
              {dimensions.map((s, i) => (
                <div key={s}>
                  {trees.map((tr, j) => (
                    <div key={tr.id}>
                      {!j && <b>{s}</b>}
                      <span>{tr.frame.summary[i]}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </main>
        ) : (
          <>
            <aside className="demo-sidebar">
              <h2>{p.name}</h2>
              <h4>研究问题</h4>
              <p>{p.question}</p>
              <h4>候选编码树</h4>
              {trees.map((tr, i) => (
                <button key={tr.id} aria-pressed={i === index} onClick={() => choose(i)}>
                  <em>0{i + 1}</em>
                  <span className="push">{tr.frame.name}</span>
                  {i === index && <Check />}
                </button>
              ))}
              <h4>项目材料</h4>
              {p.docs.map((doc, i) => (
                <button key={doc.id} onClick={() => show(i)}>
                  <FileText />
                  {doc.name}.txt
                </button>
              ))}
              <div className="footnote">
                第 2 棵树提供 {progress.total} 条复核建议。
                <br />
                判断仅在本次页面内保留，刷新后重置。
              </div>
            </aside>
            <main className="single">
              <header>
                <div className="row tree-heading">
                  <div className="heading-copy push">
                    <div className="row">
                      <Network className="tree-symbol" />
                      <h1>
                        <span className="marker-line">{t.frame.name}</span>
                      </h1>
                    </div>
                    <div className="meta">
                      <span className="tag">候选 0{index + 1}</span>
                      <i />3 级<i />
                      {flatten(t.frame.roots).length} 个节点
                      <i />
                      常规视角
                    </div>
                  </div>
                  <button onClick={() => view('compare')}>
                    <Columns2 />
                    对比三棵树
                  </button>
                </div>
                <dl className="summary">
                  {dimensions.map((name, i) => (
                    <div key={name}>
                      {!i && <QuoteMark />}
                      <dt>{name}</dt>
                      <dd>
                        <Phrase text={t.frame.summary[i]} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </header>
              <Canvas key={t.id} roots={t.frame.roots} toolbar={toolbar} />
              <footer>
                <div className="canvas-tools" ref={tools} />
                <span className="push" />
                <small>
                  {progress.done} / {progress.total} 条已复核
                </small>
                {action}
              </footer>
            </main>
          </>
        )}
      </div>
      {typeof popup === 'number' && (
        <Dialog
          wide="big"
          title={p.docs[popup].name + '.txt'}
          sub="模拟访谈 · 只读预览"
          close={close}
        >
          <article>{p.docs[popup].text}</article>
        </Dialog>
      )}
      {popup === 'info' && (
        <Dialog
          title={trees[1].frame.name}
          sub="DeepSeek 预生成 · 常规视角 · 适中粒度"
          close={close}
        >
          <p>{p.question}</p>
          <p>{p.background}</p>
        </Dialog>
      )}
      {popup === 'reset' && (
        <Confirm
          title="重新体验？"
          body="清除本次演示的复核判断，回到第二棵候选树。"
          no={close}
          ok="重新体验"
          yes={() => {
            set(prepare())
            choose(1)
            view('tree')
            close()
          }}
        />
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<Showcase />)
