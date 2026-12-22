import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  X,
  Clock3,
  ChevronDown,
  ChevronRight,
  Download,
  Network,
  Lightbulb,
  CheckCircle2,
  Undo2,
  FileText,
  Circle,
  CircleHelp,
} from 'lucide-react'
import { Seal } from './Engravings'
import { Phrase, QuoteMark } from './PrintMarks'
import {
  decide,
  flatten,
  openDoc,
  nextFinding,
  previous,
  visit,
  stats,
  type Finding,
  type Project,
  type Task,
  type Tree,
  type Verdict,
} from './model'
import { Canvas } from './Canvas'
import { Divider } from './Divider'
import { Dialog, Loading } from './ui'
import { download } from './book'
import { sourceLabel } from './ai'

function ExportDialog({ p, t, close }: { p: Project; t: Tree; close: () => void }) {
  const s = stats(t.task!.items)
  const [busy, set] = useState(false),
    [error, fail] = useState(false)
  const more = s.total - s.done
  async function save() {
    set(true)
    try {
      await download(p.name, t)
      close()
    } catch {
      fail(true)
      set(false)
    }
  }
  return (
    <Dialog
      title="导出 Excel 层级编码本"
      sub={t.frame.name + ' · ' + t.task!.materials.length + ' 份文稿'}
      close={busy ? undefined : close}
      foot={
        <>
          <button disabled={busy} onClick={close}>
            {more ? '继续复核' : '取消'}
          </button>
          <button disabled={busy} className="primary" onClick={save}>
            {busy ? <Loading /> : <Download />}
            {more ? '导出当前结果' : '导出 Excel'}
          </button>
        </>
      }
    >
      <div className="counts">
        {['接受', '拒绝', '待复核', '推迟'].map((l, i) => (
          <div key={l}>
            {l}
            <h2>{[s.yes, s.no, s.todo, s.later][i]}</h2>
          </div>
        ))}
      </div>
      <div className="notice">
        {more
          ? '本次仅统计已接受记录，还有 ' + more + ' 条未完成。'
          : '仅统计已接受记录，未命中的节点将保留并显示为 0。'}
      </div>
      {error && <p className="error">生成工作簿失败，请重试。</p>}
    </Dialog>
  )
}
// Only style speaker labels in unmarked text. Do not change the source offsets.
function TranscriptText({ text, first }: { text: string; first: boolean }) {
  return text.split(/(^[\p{Script=Han}]{1,4}[：:])/gmu).map((part, i, parts) =>
    i % 2 && (first || i > 1 || parts[0].length > 0) ? (
      <span className="speaker" key={i}>
        {part}
      </span>
    ) : (
      part
    ),
  )
}
function Explanation({ item }: { item: Finding }) {
  const [show, toggle] = useState(false)
  const reason = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (show) reason.current?.scrollIntoView({ block: 'nearest' })
  }, [show])
  return (
    <>
      <button className="explain-toggle" aria-expanded={show} onClick={() => toggle(!show)}>
        <Lightbulb />
        {show ? '收起解释' : '查看解释'}
        <ChevronDown aria-hidden="true" />
      </button>
      {show && (
        <div className="reason" ref={reason}>
          {item.reason}
        </div>
      )}
    </>
  )
}
export function Review({
  p,
  t,
  update,
  back,
  info,
}: {
  p: Project
  t: Tree
  update: (edit: (q: Task) => void) => void
  back: () => void
  info: () => void
}) {
  const task = t.task!,
    { items, active } = task
  const s = stats(items)
  const [docs, expand] = useState(true),
    [tree, showTree] = useState(true),
    [later, showLater] = useState(!active && !s.todo && s.later > 0),
    [exporting, showExport] = useState(false)
  const current = items.find((f) => f.id === active)
  const following = nextFinding(task)
  const doc = task.materials.find((d) => d.id === task.doc) ?? task.materials[0]
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = list.current
    const row = el?.querySelector<HTMLElement>('.active')
    if (el && row) {
      const delta = row.getBoundingClientRect().top - el.getBoundingClientRect().top
      if (delta < 0) el.scrollTop += delta
      else if (delta + row.offsetHeight > el.clientHeight)
        el.scrollTop += delta + row.offsetHeight - el.clientHeight
    }
  }, [doc.id, docs])
  const number = String(current ? items.indexOf(current) + 1 : 0).padStart(2, '0')
  const local = items.filter((f) => f.doc === doc.id),
    ds = stats(local)
  const path = flatten(t.frame.roots).find((r) => r.node.id === current?.node)?.path ?? []
  const body = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = body.current!
    const mark = el.querySelector<HTMLElement>('.current')
    el.scrollTop = mark
      ? mark.getBoundingClientRect().top -
        el.getBoundingClientRect().top +
        el.scrollTop -
        el.clientHeight * 0.38
      : 0
  }, [active, doc.id, tree])
  function pick(f: Finding) {
    update((q) => visit(q, f))
  }
  function judge(v: Verdict) {
    if (s.todo === (current?.status === '待复核' ? 1 : 0) && (s.later || v === '推迟'))
      showLater(true)
    update((q) => decide(q, v))
  }
  const next = items.find((f) => f.status === '待复核') ?? items.find((f) => f.status === '推迟')
  return (
    <main className="review">
      <section className="reading">
        <header>
          <button className="plain" onClick={back}>
            <ArrowLeft />
            返回编码树
          </button>
          <i />
          <h2 className="ellipsis" title={doc.name + '.txt'}>
            <FileText aria-hidden="true" />
            <span className="marker-line">{doc.name}.txt</span>
          </h2>
          <button className="plain ellipsis" title="生成条件" onClick={info}>
            <Network />
            <span className="ellipsis">{t.frame.name}</span>
            <CircleHelp aria-hidden="true" />
          </button>
        </header>
        <article ref={body}>
          <div className="transcript">
            {local.map((f, i) => (
              <span key={f.id}>
                <TranscriptText
                  first={i === 0}
                  text={doc.text.slice(local[i - 1]?.end ?? 0, f.start)}
                />
                <mark
                  title={f.status}
                  tabIndex={0}
                  role="button"
                  aria-current={active === f.id ? 'true' : undefined}
                  aria-label={f.quote + '，' + f.status}
                  className={active === f.id ? 'current' : ''}
                  onClick={() => pick(f)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      pick(f)
                    }
                  }}
                >
                  {active === f.id && (
                    <span aria-hidden="true" className="folio" data-number={number} />
                  )}
                  {f.quote}
                  {f.status !== '待复核' && (
                    <sup aria-hidden="true">
                      {f.status === '接受' ? <Check /> : f.status === '拒绝' ? <X /> : <Clock3 />}
                    </sup>
                  )}
                </mark>
              </span>
            ))}
            <TranscriptText first={!local.length} text={doc.text.slice(local.at(-1)?.end ?? 0)} />
          </div>
        </article>
        <div className={'locator' + (tree ? ' expanded' : '')}>
          <button className="plain" aria-expanded={tree} onClick={() => showTree(!tree)}>
            <ChevronRight className={tree ? 'down' : ''} />
            <Network />
            编码树定位
          </button>
          {tree && <Canvas locate roots={t.frame.roots} target={current?.node} />}
        </div>
      </section>
      <Divider side="right" />
      <aside className="queue">
        <div className="progress">
          <div className="between">
            <strong>复核进度</strong>
            {s.total > 0 && (
              <small>
                {s.done} / {s.total} 条
              </small>
            )}
            <b>{s.total ? s.percent + '%' : '无编码建议'}</b>
          </div>
          <div className="track" role="progressbar" aria-label="复核进度" aria-valuenow={s.percent}>
            <div style={{ width: s.percent + '%' }} />
          </div>
        </div>
        <div className="drawer">
          <button className="bar" aria-expanded={docs} onClick={() => expand(!docs)}>
            <ChevronRight className={docs ? 'down' : ''} />
            材料进度
            {!docs && (
              <>
                <span className="ellipsis">{doc.name}.txt</span>
                <small>{ds.total ? ds.done + ' / ' + ds.total : '无编码建议'}</small>
              </>
            )}
          </button>
          {docs && (
            <div className="drawerlist materials" ref={list}>
              {task.materials.map((d) => {
                const a = stats(items.filter((f) => f.doc === d.id))
                const removed = !p.docs.some((x) => x.id === d.id)
                return (
                  <button
                    key={d.id}
                    title={d.name + '.txt' + (removed ? ' · 已从项目移除，保留本次编码原文' : '')}
                    className={d.id === doc.id ? 'active' : ''}
                    aria-current={d.id === doc.id ? 'true' : undefined}
                    onClick={() => {
                      update((q) => openDoc(q, d.id))
                    }}
                  >
                    <FileText />
                    <span className="ellipsis">{d.name}.txt</span>
                    {removed && <small>已移除</small>}
                    <small className="material-count">
                      {a.total ? (
                        <>
                          {a.done} / {a.total}
                          <span>{a.percent}%</span>
                        </>
                      ) : (
                        '无编码建议'
                      )}
                    </small>
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <div className="stage">
          {current ? (
            <div className={'card' + (s.todo > 1 ? ' stacked' : '')}>
              <div className="cardcopy" key={current.id}>
                <div className="suggestion-head">
                  <small className="suggestion-id">
                    <Seal />
                    编码建议 <em>{number}</em> <span>/ {s.total}</span>
                  </small>
                  <span className="leader" aria-hidden="true" />
                  <span className="tag">
                    {current.status === '接受' ? (
                      <Check />
                    ) : current.status === '拒绝' ? (
                      <X />
                    ) : current.status === '推迟' ? (
                      <Clock3 />
                    ) : (
                      <Circle />
                    )}
                    {current.status === '接受' || current.status === '拒绝' ? '已' : ''}
                    {current.status}
                  </span>
                </div>
                <div className="suggestion-body">
                  <h3 aria-live="polite" aria-atomic="true">
                    {path.length > 1 && (
                      <span className="ancestry">
                        <Network aria-hidden="true" />
                        <span>
                          {path.slice(0, -1).map((n, i) => (
                            <span className="path-part" key={n.id}>
                              {i > 0 && <ChevronRight aria-hidden="true" />}
                              {n.name}
                            </span>
                          ))}
                        </span>
                      </span>
                    )}
                    <span className="review-code">
                      {path.length > 1 ? (
                        <svg
                          className="path-end"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path d="M8 0v9a6 6 0 0 0 6 6h5" stroke="currentColor" />
                          <circle cx="19" cy="15" r="2.25" fill="currentColor" />
                        </svg>
                      ) : (
                        <Network aria-hidden="true" />
                      )}
                      <span>
                        <span className="marker-line">
                          <Phrase text={path.at(-1)?.name ?? ''} />
                        </span>
                      </span>
                    </span>
                  </h3>
                  <blockquote className="citation">
                    <QuoteMark />
                    <p>{current.quote}</p>
                  </blockquote>
                  <Explanation item={current} />
                </div>
              </div>
              <div className="verdict" role="group" aria-label="判断当前建议">
                <button
                  className="accept"
                  aria-pressed={current.status === '接受'}
                  onClick={() => judge('接受')}
                >
                  <Check />
                  接受
                </button>
                <button
                  className="decline"
                  aria-pressed={current.status === '拒绝'}
                  onClick={() => judge('拒绝')}
                >
                  <X />
                  拒绝
                </button>
                <button
                  className="defer"
                  aria-pressed={current.status === '推迟'}
                  onClick={() => judge('推迟')}
                >
                  <Clock3 />
                  推迟
                </button>
              </div>
            </div>
          ) : (
            <div className="empty">
              {!ds.total && (
                <>
                  <FileText />
                  <h3>无编码建议</h3>
                  <p>这份文稿未找到匹配片段，仍可查看全文。</p>
                </>
              )}
              {next ? (
                <>
                  <h3>
                    {s.todo
                      ? ds.total
                        ? '本份文稿暂无待复核建议'
                        : '还有 ' + s.todo + ' 条待复核'
                      : '还有 ' + s.later + ' 条推迟记录'}
                  </h3>
                  <button onClick={() => pick(next)}>
                    <Undo2 />
                    继续处理
                  </button>
                </>
              ) : (
                s.total > 0 && (
                  <>
                    <CheckCircle2 />
                    <h3>复核完成</h3>
                    <p>
                      已接受 {s.yes} 条，已拒绝 {s.no} 条
                    </p>
                    <button className="primary" onClick={() => showExport(true)}>
                      导出结果
                    </button>
                  </>
                )
              )}
            </div>
          )}
          {s.total > 0 && (
            <div className="review-nav" role="group" aria-label="浏览编码建议">
              <button
                disabled={!task.history?.length}
                onClick={() => update(previous)}
                title="返回上一条建议，保留原复核判断"
              >
                <ArrowLeft />
                上一条
              </button>
              <button
                disabled={!following}
                onClick={() => following && pick(following)}
                title="查看下一条建议，保留原复核判断"
              >
                下一条
                <ArrowRight />
              </button>
            </div>
          )}
        </div>
        <div className="drawer">
          <button className="bar" aria-expanded={later} onClick={() => showLater(!later)}>
            <ChevronRight className={later ? 'down' : ''} />
            推迟（{s.later}）
          </button>
          {later && (
            <div className="drawerlist">
              {!s.later && <small>暂无推迟记录</small>}
              {items
                .filter((f) => f.status === '推迟')
                .map((f) => (
                  <button
                    key={f.id}
                    className={active === f.id ? 'active' : ''}
                    onClick={() => pick(f)}
                  >
                    <b>{task.materials.find((d) => d.id === f.doc)?.name}</b>
                    <span className="ellipsis">{f.quote}</span>
                  </button>
                ))}
            </div>
          )}
        </div>
        <footer>
          <small className="push">
            <span className="dot" />
            {sourceLabel(task)}
          </small>
          <button onClick={() => showExport(true)}>
            <Download />
            导出 Excel
          </button>
        </footer>
      </aside>
      {exporting && <ExportDialog p={p} t={t} close={() => showExport(false)} />}
    </main>
  )
}
