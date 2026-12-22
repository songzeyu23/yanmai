import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2, Sparkles, FileText, Check } from 'lucide-react'
import {
  branch,
  clone,
  dimensions,
  levels,
  flatten,
  move,
  validate,
  matchingSnapshot,
  savedNameTaken,
  unusedName,
  views,
  type Frame,
  type Tree,
  type Project,
  type Round,
} from './model'
import { roundOf, answers, promptExample } from './demo'
import type { Mode } from './model'
import { ModePicker } from './ModePicker'
import { Dialog, Confirm, type Close } from './ui'

export function SaveTreeDialog({
  p,
  tree,
  startCoding,
  submit,
  close,
}: {
  p: Project
  tree: Tree
  startCoding: boolean
  submit: (name: string) => void
} & Close) {
  const [value, setValue] = useState(tree.frame.name)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    input.current?.select()
  }, [])
  const name = value.trim()
  const rename = !!tree.saved
  const duplicate = !!name && savedNameTaken(p, name, tree.id)
  const error = !name ? '请输入编码树名称' : duplicate ? '本项目已有同名编码树，请换一个名称。' : ''
  const suggestion = duplicate ? unusedName(p, name) : ''
  return (
    <Dialog
      title={rename ? '重命名编码树' : '保存编码树'}
      sub={
        rename
          ? '仅修改这棵已保存树的名称，候选树和复核进度不受影响。'
          : '此名称仅用于已保存的编码树，候选树名称保持不变。'
      }
      close={close}
      foot={
        <>
          <button onClick={close}>取消</button>
          <button className="primary" type="submit" form="save-candidate" disabled={!!error}>
            <Check />
            {rename ? '确认重命名' : startCoding ? '保存并继续' : '确认保存'}
          </button>
        </>
      }
    >
      <form
        id="save-candidate"
        onSubmit={(e) => {
          e.preventDefault()
          if (!error) submit(name)
        }}
      >
        <label>
          编码树名称
          <input
            ref={input}
            autoFocus
            autoComplete="off"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-invalid={!!error}
            aria-describedby={error ? 'save-name-error' : undefined}
          />
        </label>
        {error && (
          <div id="save-name-error" className="error" role="alert">
            {error}
          </div>
        )}
        {duplicate && (
          <button
            type="button"
            className="text"
            onClick={() => {
              setValue(suggestion)
              input.current?.focus()
            }}
          >
            使用「{suggestion}」
          </button>
        )}
      </form>
    </Dialog>
  )
}

export function Edit({
  p,
  tree,
  apply,
  close,
}: { p: Project; tree: Tree; apply: (frame: Frame) => void } & Close) {
  const [frame, set] = useState(() => clone(tree.frame))
  const [id, select] = useState(frame.roots[0].id)
  const [exit, leave] = useState(false),
    [del, remove] = useState(false)
  const rows = flatten(frame.roots),
    r = rows.find((r) => r.node.id === id)
  const refresh = () => set({ ...frame })
  function add(child = false) {
    const b = branch('')
    if (child && r) r.node.children.push(b)
    else if (r) r.siblings.splice(r.i + 1, 0, b)
    else frame.roots.push(b)
    select(b.id)
    refresh()
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('#branchLabel')?.focus())
  }
  function sort(d: number) {
    if (!r) return
    r.siblings.splice(r.i, 1)
    r.siblings.splice(r.i + d, 0, r.node)
    refresh()
  }
  const error =
    validate(frame) ||
    (tree.saved && frame.name.trim() !== tree.frame.name && savedNameTaken(p, frame.name, tree.id)
      ? '本项目已有同名编码树，请换一个名称。'
      : '')
  function commit() {
    if (error) return
    rows.forEach((r) => (r.node.name = r.node.name.trim()))
    apply({ ...frame, name: frame.name.trim(), edited: true })
  }
  function cancel() {
    if (JSON.stringify(tree.frame) !== JSON.stringify(frame)) leave(true)
    else close()
  }
  return (
    <Dialog
      title="编辑编码树"
      wide="big"
      close={cancel}
      foot={
        <>
          <span className="error push">{error}</span>
          <button onClick={cancel}>取消</button>
          <button className="primary" disabled={!!error} onClick={commit}>
            <Check />
            应用修改
          </button>
        </>
      }
    >
      <div className="form">
        {['编码树名', ...dimensions].map((s, i) => (
          <label key={s} className="inline">
            {s}
            <input
              value={i ? frame.summary[i - 1] : frame.name}
              onChange={(e) => {
                if (i) frame.summary[i - 1] = e.target.value
                else frame.name = e.target.value
                refresh()
              }}
            />
          </label>
        ))}
        <div className="editor">
          <div className="outline">
            {rows.map(({ node, path }) => (
              <button
                key={node.id}
                className={id === node.id ? 'active' : ''}
                style={{ paddingLeft: 12 + (path.length - 1) * 18 }}
                onClick={() => select(node.id)}
              >
                <span className="ellipsis">
                  {path.length > 1 ? '└　' : ''}
                  {node.name || '新节点'}
                </span>
              </button>
            ))}
          </div>
          <div className="form">
            {r && (
              <>
                <label>
                  节点名称
                  <input
                    id="branchLabel"
                    value={r.node.name}
                    onChange={(e) => {
                      r.node.name = e.target.value
                      refresh()
                    }}
                  />
                </label>
                <label>
                  父级节点
                  <select
                    value={r.path.at(-2)?.id ?? ''}
                    onChange={(e) => {
                      move(frame.roots, id, e.target.value)
                      refresh()
                    }}
                  >
                    <option value="">无 · 一级编码</option>
                    {rows
                      .filter((x) => !x.path.includes(r.node))
                      .map((x) => (
                        <option key={x.node.id} value={x.node.id}>
                          {x.path.map((n) => n.name).join(' / ')}
                        </option>
                      ))}
                  </select>
                </label>
                <div className="row">
                  <button disabled={!r.i} onClick={() => sort(-1)}>
                    <ArrowUp />
                    上移
                  </button>
                  <button disabled={r.i === r.siblings.length - 1} onClick={() => sort(1)}>
                    <ArrowDown />
                    下移
                  </button>
                  <button title="删除分支" onClick={() => remove(true)}>
                    <Trash2 />
                  </button>
                </div>
              </>
            )}
            <div className="row">
              <button onClick={() => add()}>
                <Plus />
                {r ? '增加同级' : '添加一级编码'}
              </button>
              {r && (
                <button onClick={() => add(true)}>
                  <Plus />
                  增加子级
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      {del && r && (
        <Confirm
          danger
          title="删除分支？"
          body={
            '「' +
            r.node.name +
            '」及下级共 ' +
            flatten([r.node]).length +
            ' 个节点将从草稿中删除。'
          }
          ok="删除分支"
          no={() => remove(false)}
          yes={() => {
            r.siblings.splice(r.i, 1)
            select(frame.roots[0]?.id)
            refresh()
            remove(false)
          }}
        />
      )}
      {exit && (
        <Dialog
          title="草稿尚未应用"
          close={() => leave(false)}
          foot={
            <>
              <button onClick={close}>放弃修改</button>
              <button onClick={() => leave(false)}>继续编辑</button>
              <button disabled={!!error} className="primary" onClick={commit}>
                应用修改
              </button>
            </>
          }
        >
          离开前是否应用这次编辑？
        </Dialog>
      )}
    </Dialog>
  )
}

export function Conditions({ tree, p, close }: { tree: Tree; p: Project } & Close) {
  const r = tree.round
  return (
    <Dialog
      title="生成条件"
      sub={tree.frame.name + (tree.frame.edited ? ' · 已编辑' : '')}
      close={close}
    >
      <dl>
        {[
          ['生成时间', r.date],
          ['生成方式', r.cached ? 'DeepSeek · 缓存回放' : 'DeepSeek · 实时生成'],
          ['研究领域', r.field],
          ['研究问题', r.question],
          ['研究背景', r.background || '未填写'],
          ['编码粒度', levels[r.level]],
          ['分析视角', views[r.view]],
          ['复制来源', tree.copyOf],
          ['来源树', r.source?.name],
          ['生成要求', r.prompt],
          ['编码时问题', tree.task?.question],
        ].map(
          ([k, v]) =>
            v && (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ),
        )}
      </dl>
      <details>
        <summary>生成材料 · {r.files.length} 份</summary>
        {r.files.map((d) => (
          <p key={d.id}>
            {d.name}.txt {p.docs.some((x) => x.id === d.id) ? '' : '（已移除）'}
          </p>
        ))}
      </details>
      {r.source && (
        <details>
          <summary>生成时的来源树结构</summary>
          {flatten(r.source.roots).map(({ node, path }) => (
            <p key={node.id} style={{ paddingLeft: (path.length - 1) * 18 }}>
              {node.name}
            </p>
          ))}
        </details>
      )}
    </Dialog>
  )
}
export function Generation({
  p,
  source,
  close,
  run,
}: { p: Project; source?: Tree; run: (r: Round) => void } & Close) {
  const failed = p.failure ? p.pending : undefined
  const base = failed ?? source?.round ?? p.last
  const [level, setLevel] = useState(base?.level ?? 1),
    [view, setView] = useState(base?.view ?? 0)
  const all = p.docs.map((d) => d.id)
  const valid = all.filter((id) => base?.docs.includes(id))
  const [docs, setDocs] = useState(valid.length ? valid : all)
  const [prompt, setPrompt] = useState(failed?.prompt ?? '')
  const [warn, confirm] = useState(false),
    [mode, setMode] = useState<Mode>(failed?.mode ?? (base?.mode === 'only' ? 'only' : 'auto'))
  const origin = failed?.source ?? source?.frame
  const count = p.cards.filter((id) => id && !matchingSnapshot(p, p.trees[id])).length
  function submit() {
    const r = roundOf(p, { docs, level, view }, source, prompt.trim())
    if (failed?.source) {
      r.source = failed.source
      r.sourceLevel = failed.sourceLevel
    }
    run({ ...r, mode })
  }
  return (
    <Dialog
      title={origin ? '基于此树生成' : '生成编码树'}
      close={close}
      wide="settings"
      foot={
        <>
          <button onClick={close}>取消</button>
          <button
            className="primary"
            disabled={!docs.length || (!!origin && !prompt.trim())}
            onClick={() => (count ? confirm(true) : submit())}
          >
            <Sparkles />
            生成 3 棵编码树
          </button>
        </>
      }
    >
      <div className="form">
        {failed && <div className="error">{p.failure}</div>}
        {origin && (
          <>
            <div className="notice">
              <strong>{origin.name}</strong> · {flatten(origin.roots).length} 个节点
              <p>
                {origin.roots
                  .map((b) => b.name + ' → ' + b.children.map((n) => n.name).join('、'))
                  .join(' / ')}
              </p>
              <small>
                沿用{views[view]}视角、{levels[level]}粒度和
                {valid.length ? '原范围中仍在项目内的' : '当前全部'} {docs.length} 份材料。
              </small>
            </div>
            <label>
              生成要求
              <textarea
                rows={4}
                autoFocus
                placeholder={promptExample}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
              />
            </label>
            <button className="text" onClick={() => setPrompt(promptExample)}>
              填入示例要求
            </button>
          </>
        )}
        {!origin && (
          <>
            <div>
              <div className="row">
                <strong className="push">
                  材料范围　
                  <small>
                    已选 {docs.length} / {all.length}
                  </small>
                </strong>
                <label className="choice">
                  <input
                    type="checkbox"
                    checked={all.length === docs.length}
                    onChange={(e) => setDocs(e.target.checked ? all : [])}
                  />
                  全选
                </label>
              </div>
              <div className="files">
                {p.docs.map((d) => (
                  <label key={d.id} className="choice">
                    <input
                      type="checkbox"
                      checked={docs.includes(d.id)}
                      onChange={(e) =>
                        setDocs(e.target.checked ? [...docs, d.id] : docs.filter((x) => x !== d.id))
                      }
                    />
                    <FileText />
                    {d.name}.txt
                  </label>
                ))}
              </div>
              <small>仅影响生成编码树，正式编码将使用项目全部材料。</small>
            </div>
            <div>
              <strong>编码粒度</strong>
              <input
                aria-label="编码粒度"
                type="range"
                min="0"
                max="2"
                value={level}
                onChange={(e) => setLevel(+e.target.value)}
              />
              <div className="between">
                {levels.map((l, i) => (
                  <button
                    key={l}
                    className={level === i ? 'text' : 'plain'}
                    onClick={() => setLevel(i)}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <small>
                {
                  [
                    '聚焦核心主题，快速了解材料全貌 · 约 2 级',
                    '兼顾主题概括和具体信息 · 约 3 级',
                    '细分相近概念，保留更多差异 · 约 3–4 级',
                  ][level]
                }
              </small>
            </div>
            <div>
              <strong>分析视角</strong>
              <div className="seg" role="group" aria-label="分析视角">
                {views.map((v, i) => (
                  <button type="button" aria-pressed={view === i} key={v} onClick={() => setView(i)}>
                    {v}
                    {view === i && <Check aria-hidden="true" />}
                  </button>
                ))}
              </div>
              <small>
                {view
                  ? '探索态度反转、例外情境或需求之间的冲突。'
                  : '从影响因素、实际行为、设计机会三个角度组织材料。'}
              </small>
            </div>
          </>
        )}
        <ModePicker mode={mode} setMode={setMode} />
      </div>
      {warn && (
        <Confirm
          title="替换本轮候选？"
          body={
            '本轮还有 ' +
            count +
            ' 棵候选树的当前版本未保存。生成成功后将替换当前候选，已保存的树会保留。'
          }
          ok="继续生成"
          cancel="返回保存"
          yes={submit}
          no={close}
        />
      )}
    </Dialog>
  )
}
export function Coding({
  p,
  t,
  close,
  run,
}: { p: Project; t: Tree; run: (mode: Mode) => void } & Close) {
  const unknown = p.docs.filter((d) => !answers(d).length)
  const [mode, setMode] = useState<Mode>(
    (t.task?.mode ?? t.round.mode) === 'only' ? 'only' : 'auto',
  )
  return (
    <Dialog
      title="开始全文编码"
      sub={t.frame.name}
      close={close}
      foot={
        <>
          <button onClick={close}>取消</button>
          <button
            disabled={!p.docs.length || unknown.length === p.docs.length}
            className="primary"
            onClick={() => run(mode)}
          >
            确认并开始编码
          </button>
        </>
      }
    >
      <div className="form">
        <div>
          <strong>当前研究问题</strong>
          <p>{t.task?.question ?? p.question}</p>
        </div>
        {p.question !== t.round.question && (
          <details>
            <summary>研究问题已更新 · 查看旧问题</summary>
            {t.round.question}
          </details>
        )}
        <div className="notice">
          这棵树由 <b>{t.round.files.length}</b> 份材料生成。本次将编码全部 <b>{p.docs.length}</b>{' '}
          份材料。
          <p>
            确认后将锁定这棵树的结构和整个项目的材料。材料仍可预览和生成新树，不能再增删或替换。
          </p>
        </div>
        {unknown.length > 0 && (
          <div className="error">
            未识别受访者标识，请检查 {unknown.map((d) => d.name).join('、')}
            。继续将保留全文，不生成对应建议。
          </div>
        )}
        <ModePicker mode={mode} setMode={setMode} coding />
      </div>
    </Dialog>
  )
}
