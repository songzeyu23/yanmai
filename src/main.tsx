import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { get, set } from 'idb-keyval'
import { produce } from 'immer'
import {
  Network,
  Folder,
  FolderOpen,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Check,
  FileText,
  Trash2,
  Upload,
  Sparkles,
  SquarePen,
  LockKeyhole,
  GitFork,
  Columns2,
  Info,
  Undo2,
  Copy,
  ArrowRight,
  LogOut,
  FolderPlus,
  CheckCircle2,
  CloudOff,
  Bookmark,
} from 'lucide-react'
import {
  action,
  clone,
  copyTree,
  renameTree,
  removeTree,
  depth,
  dimensions,
  dirty,
  flatten,
  matchingSnapshot,
  migrateProject,
  publish,
  save,
  state,
  stats,
  uid,
  views,
  type DB,
  type Project,
  type Tree,
  type Doc,
  type Round,
} from './model'
import { generate, code } from './ai'
import { demoProject } from './demo'
import type { Mode } from './model'
import { ProjectDialog, ImportDialog, Preview } from './ProjectDialogs'
import { Conditions, Generation, Edit, Coding, SaveTreeDialog } from './TreeDialogs'
import { Review } from './Review'
import { SavedMenu } from './SavedMenu'
import { Canvas } from './Canvas'
import { Confirm, Loading, Dialog } from './ui'
import { Divider } from './Divider'
import { QuoteMark, Phrase } from './PrintMarks'
import { Seal } from './Engravings'
import './style.css'
import './workbench.css'
import './manuscript.css'
import './map.css'
import './edition.css'
import './review.css'

type Change = (f: (db: DB) => void) => void
type Panel =
  | 'save'
  | 'rename'
  | 'saveAndCode'
  | 'import'
  | 'edit'
  | 'generate'
  | 'derive'
  | 'conditions'
  | 'code'
  | 'reset'
  | 'delete'
  | 'remove'
  | 'preview'
const key = 'interviews-deepseek-v1'
function needsReview(tree: Tree) {
  return ['待复核', '复核中'].includes(state(tree))
}
let lastWrite = Promise.resolve()
function App({ initial }: { initial: DB }) {
  const [db, setDB] = useState(initial)
  const [dialog, show] = useState<'new' | 'profile' | ''>(!db.projects.length ? 'new' : '')
  const [failed, error] = useState(false)
  const change: Change = (fn) => setDB((prev) => produce(prev, fn))
  function persist() {
    lastWrite = lastWrite
      .then(() => set(key, db))
      .then(
        () => error(false),
        () => error(true),
      )
  }
  useEffect(persist, [db])
  const p = db.projects.find((x) => x.id === db.current)
  function submit(project: Project) {
    change((d) => {
      const i = d.projects.findIndex((x) => x.id === project.id)
      if (i < 0) {
        if (project.demo && d.projects.some((x) => x.name === project.name)) {
          const suffix = 1 + d.projects.filter((x) => x.demo).length
          project = { ...project, name: project.name + ' · 示例 ' + suffix }
        }
        d.projects.unshift(project)
      } else
        Object.assign(d.projects[i], {
          name: project.name,
          field: project.field,
          question: project.question,
          background: project.background,
        })
      d.current = project.id
    })
    show('')
  }
  return (
    <>
      {p ? (
        <Workspace key={p.id} p={p} db={db} change={change} project={show} />
      ) : (
        <div className="intro">
          <div className="brand">
            <Seal />
            言脉 YANMAI
          </div>
          <small>本地工作空间</small>
        </div>
      )}
      {(dialog || !p) && (
        <ProjectDialog
          key={dialog + '-' + p?.id}
          remove={() => {
            if (!p) return
            change((d) => {
              d.projects = d.projects.filter((x) => x.id !== p.id)
              d.current = d.projects[0]?.id ?? ''
            })
            show('')
          }}
          first={!p}
          close={() => show('')}
          project={dialog === 'profile' ? p : undefined}
          submit={submit}
          openDemo={() => submit(demoProject())}
        />
      )}
      {failed && (
        <div className="toast">
          <CloudOff />
          本地保存失败，当前内容仍在内存中。<button onClick={persist}>重试保存</button>
        </div>
      )}
    </>
  )
}

function Workspace({
  p,
  db,
  change,
  project,
}: {
  p: Project
  db: DB
  change: Change
  project: (s: 'new' | 'profile') => void
}) {
  const [modal, show] = useState<Panel>()
  const [target, point] = useState('')
  const [material, preview] = useState<Doc>()
  const [expanded, expand] = useState(false),
    [files, toggle] = useState(true)
  const [msg, tell] = useState('')
  const [minimized, hide] = useState(false)
  const [collapsed, fold] = useState(false)
  const [generation, dialog] = useState(false)
  const [comparison, setComparison] = useState<{ depth?: number; revision: number }>({
    revision: 0,
  })
  const t = p.trees[p.selected],
    other = p.trees[target] ?? t
  const review = p.review && t?.task?.state === '完成'
  const closed = review ? !expanded : p.closed
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)
  const candidateIndex = p.cards.indexOf(p.selected)
  const saved = Object.values(p.trees).filter((x) => x.saved)
  const comparing = !!p.compare.length
  const maxDepth = Math.max(0, ...p.compare.map((id) => depth(flatten(p.trees[id].frame.roots))))
  const generating = !!p.pending && !p.failure
  const snapshot = t && matchingSnapshot(p, t)
  const readySnapshot = snapshot && !snapshot.task && !dirty(snapshot) ? snapshot : undefined
  const update = (fn: (x: Project) => void) =>
    change((d) => {
      const current = d.projects.find((x) => x.id === p.id)
      if (current) fn(current)
    })
  useEffect(() => {
    if (msg) {
      const timer = setTimeout(() => tell(''), 2600)
      return () => clearTimeout(timer)
    }
  }, [msg])
  function open(m: Panel, tree = t) {
    if (m === 'import' && p.locked) {
      tell('项目材料已锁定，当前没有可用文稿。请新建项目导入材料。')
      return
    }
    point(tree?.id ?? '')
    show(m)
  }
  function close() {
    show(undefined)
    if (p.failure && (modal === 'generate' || modal === 'derive'))
      update((x) => {
        delete x.failure
        delete x.pending
      })
  }
  function select(id: string, read = false) {
    expand(false)
    update((x) => {
      x.review = read
      x.selected = id
      x.compare = []
    })
  }
  function toggleTree(id: string) {
    if (!comparing) {
      select(id)
      return
    }
    if (p.compare.length === 3 && !p.compare.includes(id)) {
      tell('最多对比 3 棵树，请先取消一项')
      return
    }
    update((x) => {
      x.compare = x.compare.includes(id) ? x.compare.filter((k) => k !== id) : [...x.compare, id]
    })
  }
  function saveTree(tree: Tree) {
    if (!tree.saved) {
      open('save', tree)
      return
    }
    update((x) => {
      save(x, x.trees[tree.id])
    })
    tell('已保存「' + tree.frame.name + '」')
  }
  function duplicate(tree: Tree) {
    update((x) => {
      copyTree(x, x.trees[tree.id])
    })
    tell('已创建独立副本，未复制编码和复核记录')
  }
  function saveCandidate(name: string) {
    const id = uid()
    const coding = modal === 'saveAndCode'
    update((x) => {
      save(x, x.trees[other.id], { id, name, fresh: coding })
    })
    if (coding) {
      point(id)
      show('code')
    } else {
      close()
      tell('已保存「' + name + '」')
    }
  }
  function start(tree: Tree) {
    if (tree.task?.state === '完成') {
      select(tree.id, true)
      return
    }
    if (tree.task?.state === '编码失败') {
      open('code', tree)
      return
    }
    if (tree.task || generating) return
    if (!p.docs.length) {
      open('import')
      return
    }
    if (!tree.saved) {
      if (readySnapshot) open('code', readySnapshot)
      else open('saveAndCode', tree)
      return
    }
    if (dirty(tree)) saveTree(tree)
    open('code', tree)
  }
  async function runCode(tree: Tree, mode: Mode) {
    close()
    expand(false)
    const task: import('./model').Task = tree.task
      ? { ...tree.task, state: '编码中' as const, attempt: tree.task.attempt + 1, error: '' }
      : {
          id: uid(),
          docs: p.docs.map((d) => d.id),
          materials: clone(p.docs),
          question: p.question,
          state: '编码中' as const,
          doc: p.docs[0].id,
          history: [],
          items: [],
          attempt: 1,
        }
    update((x) => {
      x.locked = true
      x.trees[tree.id].task = { ...task, mode, processed: 0 }
      x.selected = tree.id
      x.review = false
      x.compare = []
    })
    try {
      const { items, cachedCount, processed } = await code(tree.frame, { ...task, mode }, (done) =>
        update((x) => {
          const q = x.trees[tree.id]?.task
          if (q && q.id === task.id && q.attempt === task.attempt) q.processed = done
        }),
      )
      update((x) => {
        const q = x.trees[tree.id]?.task
        if (!q) return
        if (q.id !== task.id || q.attempt !== task.attempt) return
        q.cachedCount = cachedCount
        q.processed = processed
        q.items = items
        q.active = items[0]?.id
        q.doc = items[0]?.doc ?? q.doc
        q.state = '完成'
        if (x.selected === tree.id && !x.compare.length) x.review = true
      })
    } catch (err) {
      update((x) => {
        const q = x.trees[tree.id]?.task
        if (!q || q.id !== task.id || q.attempt !== task.attempt) return
        q.state = '编码失败'
        q.error = (err instanceof Error ? err.message : '编码失败。') + ' 未保存本轮建议，可重试。'
      })
    }
  }
  function generateDialog(source?: Tree) {
    if (!p.docs.length) {
      open('import')
      return
    }
    if (generating) {
      hide(false)
      dialog(true)
      return
    }
    if (source && p.failure)
      update((x) => {
        delete x.failure
        delete x.pending
      })
    open(source ? 'derive' : 'generate', source)
  }
  async function runGenerate(r: Round) {
    close()
    hide(false)
    dialog(true)
    update((x) => {
      x.pending = r
      delete x.failure
    })
    try {
      const { frames, cached } = await generate(r, p.docs)
      update((x) => publish(x, { ...r, cached }, frames))
      dialog(false)
      expand(false)
    } catch (err) {
      update((x) => {
        x.failure = (err instanceof Error ? err.message : '生成失败。') + ' 原候选已保留。'
      })
      dialog(false)
      show('generate')
    }
  }
  const title = (tree: Tree) => (
    <button className="icon" title="生成条件" onClick={() => open('conditions', tree)}>
      <Info />
    </button>
  )
  const derive = (tree: Tree) => (
    <button disabled={generating} onClick={() => generateDialog(tree)}>
      <GitFork />
      基于此树生成
    </button>
  )
  const saveBtn = (tree: Tree) => {
    const stored = tree.saved ? !dirty(tree) : !!matchingSnapshot(p, tree)
    return (
      <button
        title={stored ? '已保存' : tree.saved ? '保存当前修改' : '保存当前编码树'}
        disabled={stored || generating}
        onClick={() => saveTree(tree)}
      >
        <CheckCircle2 />
        {stored ? '已保存' : '保存'}
      </button>
    )
  }
  const rows = t ? flatten(t.frame.roots) : []
  const hideSide = () =>
    review
      ? expand(!expanded)
      : update((x) => {
          x.closed = !x.closed
        })
  return (
    <div className="app">
      {closed ? (
        <aside key="collapsed-rail" className="rail">
          <button className="icon" title="展开侧栏" onClick={hideSide}>
            <PanelLeftOpen />
          </button>
        </aside>
      ) : (
        <aside key="resizable-projects" className="side">
          <header>
            <div className="row project-heading">
              <Seal />
              <h2 className="ellipsis push" title={p.name}>
                {p.name}
              </h2>
              <button className="icon" title="编辑项目信息" onClick={() => project('profile')}>
                <SquarePen />
              </button>
              <button className="icon" title="收起侧栏" onClick={hideSide}>
                <PanelLeftClose />
              </button>
            </div>
            <div className="field discipline">
              研究领域{' '}
              <button title={p.field} className="badge ellipsis" onClick={() => project('profile')}>
                {p.field}
                <ChevronDown />
              </button>
            </div>
            <div className="field research">
              <span>研究问题</span>
              <button className="question" onClick={() => project('profile')} title={p.question}>
                <Phrase text={p.question} />
              </button>
            </div>
          </header>
          <nav
            onScroll={(e) =>
              e.currentTarget.querySelector<HTMLElement>('.saved-menu:popover-open')?.hidePopover()
            }
          >
            {[p, ...db.projects.filter((x) => x.id !== p.id)].map((x) =>
              x.id !== p.id ? (
                <button
                  key={x.id}
                  title={x.name}
                  className="project"
                  onClick={() =>
                    change((d) => {
                      d.current = x.id
                    })
                  }
                >
                  <ChevronRight />
                  <Folder />
                  <span className="ellipsis">{x.name}</span>
                </button>
              ) : (
                <div key={x.id}>
                  <button
                    className="project active"
                    aria-expanded={!collapsed}
                    title={p.name}
                    onClick={() => fold(!collapsed)}
                  >
                    <FolderOpen />
                    <span className="ellipsis">{p.name}</span>
                    {collapsed ? <ChevronRight /> : <ChevronDown />}
                  </button>
                  {!collapsed && (
                    <div className="sections">
                      <div className="between">
                        <h4>本轮候选</h4>
                        <small>{p.cards.filter(Boolean).length} / 3</small>
                      </div>
                      <div className="candidates">
                        {[0, 1, 2].map((i) => {
                          const tree = p.trees[p.cards[i]]
                          if (!tree)
                            return (
                              <div key={i} className="placeholder">
                                {'0' + (i + 1)}
                              </div>
                            )
                          const checked = p.compare.includes(tree.id)
                          return (
                            <button
                              key={tree.id}
                              className={
                                (tree === t ? 'selected ' : '') + (checked ? 'chosen' : '')
                              }
                              aria-current={tree === t || undefined}
                              aria-pressed={comparing ? checked : undefined}
                              title={tree.frame.name}
                              onClick={() => toggleTree(tree.id)}
                            >
                              <span className="between">
                                <small>0{i + 1}</small>
                                {comparing ? (
                                  <span className={'tick' + (checked ? ' on' : '')}>
                                    {checked && <Check />}
                                  </span>
                                ) : (
                                  matchingSnapshot(p, tree) && <small>已保存</small>
                                )}
                              </span>
                              <b>{tree.frame.name}</b>
                              <span className="leader" aria-hidden="true" />
                              <small>
                                {views[tree.round.view]}
                                {dirty(tree) ? ' · 已改' : ''}
                              </small>
                            </button>
                          )
                        })}
                      </div>
                      <button
                        className="generate"
                        aria-busy={generating}
                        onClick={() => generateDialog()}
                      >
                        <span aria-hidden="true" className="flow-border" />
                        {generating ? <Loading /> : <Sparkles />}
                        {generating ? '生成中…' : p.failure ? '重试生成' : '生成编码树'}
                      </button>
                      <h4 className="saved-title">
                        <Bookmark /> 已保存编码树 <small>{saved.length}</small>
                      </h4>
                      {!saved.length && <small className="no-saved">暂无已保存的编码树</small>}
                      {saved.map((tree) => {
                        const checked = p.compare.includes(tree.id)
                        const pending = needsReview(tree)
                        const progress = pending && tree.task ? stats(tree.task.items) : null
                        return (
                          <div
                            key={tree.id}
                            className={
                              'saved' +
                              (tree === t ? ' active' : '') +
                              (pending && !comparing ? ' pending' : '')
                            }
                          >
                            <button
                              className="plain"
                              title={tree.frame.name}
                              aria-current={tree === t || undefined}
                              aria-pressed={comparing ? checked : undefined}
                              onClick={() => toggleTree(tree.id)}
                            >
                              {comparing ? (
                                <span className={'tick' + (checked ? ' on' : '')}>
                                  {checked && <Check />}
                                </span>
                              ) : (
                                <Network />
                              )}
                              <span className="ellipsis">{tree.frame.name}</span>
                              {dirty(tree) && '*'}
                            </button>
                            <small>
                              {state(tree)}
                              {progress &&
                                (state(tree) === '复核中'
                                  ? ' ' + progress.percent + '%'
                                  : ' · ' + progress.total + ' 条建议')}
                              {progress && progress.done > 0 && (
                                <span aria-hidden="true" className="progress-line">
                                  <span style={{ width: progress.percent + '%' }} />
                                </span>
                              )}
                            </small>
                            {!comparing && (
                              <button
                                disabled={
                                  tree.task?.state === '编码中' || (generating && !tree.task)
                                }
                                className="mini"
                                onClick={() => start(tree)}
                              >
                                {action(tree)}
                              </button>
                            )}
                            <SavedMenu
                              tree={tree}
                              rename={() => open('rename', tree)}
                              copy={() => duplicate(tree)}
                              remove={() => open('delete', tree)}
                            />
                          </div>
                        )
                      })}
                      <button className="plain material" onClick={() => toggle(!files)}>
                        <ChevronRight className={files ? 'down' : ''} />
                        项目材料 <small>{p.docs.length}</small>
                        {p.locked && (
                          <small>
                            <LockKeyhole /> 已锁定
                          </small>
                        )}
                      </button>
                      {files && (
                        <>
                          {p.docs.map((d) => (
                            <div className="doc" key={d.id}>
                              <button
                                className="plain"
                                title={d.name + '.txt'}
                                onClick={() => {
                                  preview(d)
                                  open('preview')
                                }}
                              >
                                <FileText />
                                <span className="ellipsis">{d.name}.txt</span>
                              </button>
                            </div>
                          ))}
                          <button
                            className="plain import"
                            disabled={generating || p.locked}
                            onClick={() => open('import')}
                          >
                            <Upload />
                            导入材料
                          </button>
                          {p.locked && (
                            <small className="lock-note">项目已开始编码，材料仅可预览。</small>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              ),
            )}
          </nav>
          <footer>
            <button onClick={() => project('new')}>
              <FolderPlus />
              新建项目
            </button>
            <small>
              <span className="dot" />
              本地自动保存　·　{t?.round.cached ? 'DeepSeek 缓存回放' : 'DeepSeek'}
            </small>
          </footer>
        </aside>
      )}
      {!closed && <Divider side="left" />}
      {review ? (
        <Review
          key={t.id}
          p={p}
          t={t}
          back={() => select(t.id)}
          info={() => open('conditions', t)}
          update={(fn) => update((x) => fn(x.trees[t.id].task!))}
        />
      ) : !t && p.locked && !p.docs.length ? (
        <main className="empty">
          <div className="symbol">
            <LockKeyhole />
          </div>
          <h2>项目材料已锁定</h2>
          <p>当前项目没有可用文稿。请新建项目导入材料。</p>
          <button className="primary" onClick={() => project('new')}>
            <FolderPlus />
            新建项目
          </button>
        </main>
      ) : !t ? (
        <main className="empty">
          <div className="symbol">{p.docs.length ? <Network /> : <FileText />}</div>
          <h2>{p.docs.length ? '已导入 ' + p.docs.length + ' 份访谈稿' : '导入第一份访谈稿'}</h2>
          <p>
            {p.docs.length
              ? '选择材料、粒度和视角，生成三棵候选编码树。'
              : '支持批量导入 UTF-8 TXT 文稿，也可以载入虚构示例。'}
          </p>
          <button className="primary" onClick={() => generateDialog()}>
            {p.docs.length ? (
              <>
                <Sparkles />
                生成编码树
              </>
            ) : (
              <>
                <Upload />
                导入材料
              </>
            )}
          </button>
        </main>
      ) : comparing ? (
        <main className="compare">
          <header className="row">
            <h1>编码树对比</h1>
            <small className="push">已选 {p.compare.length} / 3 棵</small>
            {p.compare.length > 1 && maxDepth > 1 && (
              <select
                className="depth-picker"
                aria-label="统一展开至"
                value=""
                onChange={(e) =>
                  setComparison({
                    depth: Number(e.target.value),
                    revision: comparison.revision + 1,
                  })
                }
              >
                <option value="" disabled>
                  统一展开至…
                </option>
                {Array.from({ length: maxDepth }, (_, i) => (
                  <option key={i} value={i + 1}>
                    第 {i + 1} 级
                  </option>
                ))}
                <option value="Infinity">全部展开</option>
              </select>
            )}
            <button
              onClick={() =>
                update((x) => {
                  x.compare = []
                })
              }
            >
              <LogOut />
              退出对比
            </button>
          </header>
          {p.compare.length < 2 ? (
            <div className="empty">
              <Columns2 />
              <h3>在左栏再选择 1–2 棵编码树</h3>
              <p>可以同时选择本轮候选和已保存编码树。</p>
            </div>
          ) : (
            <>
              <div className="columns">
                {p.compare.map((id) => {
                  const tr = p.trees[id]
                  return (
                    <section key={id}>
                      <div className="row">
                        <button className="plain" title={tr.frame.name} onClick={() => select(id)}>
                          <h3 className="ellipsis">{tr.frame.name}</h3>
                        </button>
                        {title(tr)}
                      </div>
                      <small>
                        {tr.saved ? '已保存' : '候选'} · {views[tr.round.view]}　·　
                        {flatten(tr.frame.roots).length} 个节点
                      </small>
                      <Canvas
                        key={comparison.revision}
                        initialDepth={comparison.depth}
                        compact
                        roots={tr.frame.roots}
                      />
                      <div className="row actions">
                        {saveBtn(tr)}
                        {derive(tr)}
                      </div>
                    </section>
                  )
                })}
              </div>
              <div className="matrix">
                {dimensions.map((s, i) => (
                  <div key={i}>
                    {p.compare.map((id, j) => (
                      <div key={id}>
                        {j === 0 && <b>{s}</b>}
                        <span>{p.trees[id].frame.summary[i]}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </>
          )}
        </main>
      ) : (
        <main className="single">
          <header>
            <div className="row tree-heading">
              <div className="heading-copy push">
                <div className="row">
                  <Network className="tree-symbol" aria-hidden="true" />
                  <h1
                    className="ellipsis"
                    data-length={t.frame.name.length > 17 ? 'long' : undefined}
                    title={t.frame.name}
                  >
                    <span className="marker-line">
                      <Phrase text={t.frame.name} />
                    </span>
                  </h1>
                  {title(t)}
                </div>
                <div className="meta">
                  <span className="tag">
                    {state(t)}
                    {candidateIndex >= 0 && !t.saved && <em>0{candidateIndex + 1}</em>}
                  </span>
                  <i />
                  {depth(rows)} 级<i />
                  {rows.length} 个节点
                  <i />
                  {views[t.round.view]}视角 {t.frame.edited && <small>· 已编辑</small>}
                  {snapshot ? <small>· 已保存</small> : dirty(t) && <small>· 尚未保存</small>}
                </div>
              </div>
              <button
                disabled={generating}
                onClick={() => {
                  fold(false)
                  setComparison({ revision: 0 })
                  update((x) => {
                    x.compare = [t.id]
                    x.closed = false
                  })
                }}
              >
                <Columns2 />
                对比
              </button>
              {derive(t)}
            </div>
            <dl className="summary" key={t.id}>
              {dimensions.map((dim, i) => (
                <div key={dim}>
                  {i === 0 && <QuoteMark />}
                  <dt>{dim}</dt>
                  <dd>
                    <Phrase text={t.frame.summary[i]} />
                  </dd>
                </div>
              ))}
            </dl>
          </header>
          {t.task?.state === '编码失败' && <div className="error">{t.task.error}</div>}
          <Canvas
            roots={t.frame.roots}
            toolbar={toolbar}
            key={t.id + JSON.stringify(t.frame.roots.map((n) => n.id)) + rows.length}
          />
          <footer>
            <div className="canvas-tools" ref={setToolbar} />
            {t.task ? (
              <span className="row push">
                <LockKeyhole />
                结构已锁定
              </span>
            ) : (
              <button
                className="icon push"
                title="删除编码树"
                disabled={generating}
                onClick={() => open('delete')}
              >
                <Trash2 />
              </button>
            )}
            {t.saved && (
              <button onClick={() => duplicate(t)}>
                <Copy />
                复制为新树
              </button>
            )}
            {!t.task && (
              <>
                <button disabled={generating || !dirty(t)} onClick={() => open('reset')}>
                  <Undo2 />
                  复原
                </button>
                <button disabled={generating} onClick={() => open('edit')}>
                  <SquarePen />
                  编辑
                </button>
                {saveBtn(t)}
              </>
            )}
            <button
              className="primary next-action"
              disabled={t.task?.state === '编码中' || generating}
              onClick={() => start(t)}
            >
              {t.task?.state === '编码中' && (
                <>
                  <Loading />
                  {t.task.processed ?? 0}/{t.task.materials.length}{' '}
                </>
              )}
              {t.task
                ? action(t)
                : (t.saved && !dirty(t)) || readySnapshot
                  ? '开始编码'
                  : '保存并开始编码'}
              <ArrowRight />
            </button>
          </footer>
        </main>
      )}
      {modal === 'import' && !p.locked && (
        <ImportDialog
          p={p}
          close={close}
          add={(docs) =>
            update((x) => {
              if (!x.locked) x.docs.push(...docs)
            })
          }
        />
      )}
      {modal === 'preview' && material && (
        <Preview
          doc={material}
          close={close}
          remove={() => show('remove')}
          busy={generating}
          locked={p.locked}
        />
      )}
      {modal === 'remove' && !p.locked && material && (
        <Confirm
          title="移除材料？"
          body={
            '将从项目中移除 ' +
            material.name +
            '.txt。已生成的编码树会保留材料名称。不会删除电脑上的文件。'
          }
          danger
          ok="确认移除"
          no={() => show('preview')}
          yes={() => {
            update((x) => {
              if (!x.locked) x.docs = x.docs.filter((d) => d.id !== material.id)
            })
            close()
          }}
        />
      )}
      {modal === 'conditions' && other && <Conditions tree={other} p={p} close={close} />}
      {(modal === 'save' || modal === 'saveAndCode' || modal === 'rename') && other && (
        <SaveTreeDialog
          p={p}
          tree={other}
          startCoding={modal === 'saveAndCode'}
          close={close}
          submit={
            modal === 'rename'
              ? (name) => {
                  update((x) => renameTree(x, x.trees[other.id], name))
                  close()
                  tell('已重命名为「' + name + '」')
                }
              : saveCandidate
          }
        />
      )}
      {modal === 'edit' && other && (
        <Edit
          p={p}
          tree={other}
          close={close}
          apply={(f) => {
            update((x) => {
              x.trees[other.id].frame = f
            })
            close()
            tell('修改已应用，请保存当前版本')
          }}
        />
      )}
      {modal === 'delete' && other && (
        <Confirm
          title={other.task ? '删除编码树和复核记录？' : '删除编码树？'}
          danger
          ok="确认删除"
          no={close}
          body={
            other.task
              ? '将永久删除「' +
                other.frame.name +
                '」及其编码任务、' +
                other.task.items.length +
                ' 条编码建议和全部复核记录。此操作无法撤销，项目材料仍将锁定。'
              : other.saved
                ? '将删除已保存的「' + other.frame.name + '」。候选树和其他已保存的编码树不受影响。'
                : '将移除当前候选卡，已保存的编码树会保留。'
          }
          yes={() => {
            update((x) => removeTree(x, other.id))
            tell('已删除「' + other.frame.name + '」')
            close()
          }}
        />
      )}
      {modal === 'reset' && (
        <Confirm
          title="复原编码树？"
          ok="确认复原"
          no={close}
          body={t.saved ? '将恢复至最近一次保存的版本。' : '将恢复至本轮最初生成的版本。'}
          yes={() => {
            update((x) => {
              x.trees[t.id].frame = clone(t.saved ?? t.initial)
            })
            close()
          }}
        />
      )}
      {(modal === 'generate' || modal === 'derive') && (
        <Generation
          p={p}
          source={modal === 'derive' ? other : undefined}
          close={close}
          run={runGenerate}
        />
      )}
      {modal === 'code' && (
        <Coding p={p} t={other} close={close} run={(mode) => runCode(other, mode)} />
      )}
      {generation && generating && !minimized && (
        <Dialog
          title="正在生成 3 棵编码树"
          foot={<button onClick={() => hide(true)}>后台生成</button>}
        >
          <div className="notice">
            <Loading />
            　正在整理 {p.pending?.files.length} 份材料的分类思路…
          </div>
        </Dialog>
      )}
      {msg && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
    </div>
  )
}
const root = createRoot(document.querySelector('#root')!)
get<DB>(key)
  .then((data) => {
    const initial = data ?? { current: '', projects: [] }
    if (!data && new URLSearchParams(location.search).has('demo')) {
      const demo = demoProject()
      initial.projects.push(demo)
      initial.current = demo.id
    }
    for (const p of initial.projects) {
      migrateProject(p)
      if (p.pending) p.failure = '上次生成被中断，可重试。'
      for (const t of Object.values(p.trees))
        if (t.task?.state === '编码中') {
          t.task.state = '编码失败'
          t.task.error = '上次编码被中断，请重试。'
        }
    }
    root.render(<App initial={initial} />)
  })
  .catch(() =>
    root.render(
      <div className="empty">
        无法读取本地项目，请允许浏览器使用本地存储。
        <button onClick={() => location.reload()}>重试</button>
      </div>,
    ),
  )
