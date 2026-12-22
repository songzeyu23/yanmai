import { useState, useRef } from 'react'
import { ArrowRight, FileText, Upload, Check, ChevronRight, FolderOpen, Trash2 } from 'lucide-react'
import { Dialog, Confirm, Loading, type Close } from './ui'
import { createProject, readFiles, type Project, type Doc, type Profile } from './model'
import { example, samples, demoProject, answers } from './demo'

export function ProjectDialog({
  project,
  first,
  close,
  submit,
  openDemo,
  remove,
}: {
  project?: Project
  first: boolean
  submit: (p: Project) => void
  openDemo: () => void
  remove: () => void
} & Close) {
  const [deleting, setDeleting] = useState(false)
  const fields = ['人机交互', '教育', '心理学', '人因与交互', '社会学']
  const [data, set] = useState<Profile>(
    project ?? { name: '', field: '', question: '', background: '' },
  )
  const [other, setOther] = useState(!!project && !fields.includes(project.field))
  const [error, setError] = useState('')
  const [bg, show] = useState(!!project?.background)
  function save() {
    for (const [key, msg] of [
      ['name', '请输入项目名称'],
      ['field', '请选择或填写研究领域'],
      ['question', '请输入研究问题'],
    ] as const) {
      if (!data[key].trim()) {
        setError(msg)
        document.querySelector<HTMLElement>('#' + key)?.focus()
        return
      }
    }
    const profile = {
      name: data.name.trim(),
      field: data.field.trim(),
      question: data.question.trim(),
      background: data.background.trim(),
    }
    submit(project ? { ...project, ...profile } : createProject(profile))
  }
  return (
    <Dialog
      title={project ? '编辑项目信息' : '新建项目'}
      sub={
        project
          ? '修改不会影响已有编码树的生成条件和复核进度。'
          : '填写研究信息，创建独立的访谈编码工作空间。'
      }
      wide={first ? 'welcome' : ''}
      first={first}
      close={first ? undefined : close}
      foot={
        <>
          {project && (
            <button className="plain destructive push" onClick={() => setDeleting(true)}>
              <Trash2 />
              删除此项目
            </button>
          )}
          {!first && <button onClick={close}>取消</button>}
          <button className="primary" onClick={save}>
            {project ? '保存修改' : '创建项目'}
            <ArrowRight />
          </button>
        </>
      }
    >
      <div className="form">
        {deleting && project && (
          <Confirm
            title="删除此项目？"
            danger
            ok="确认删除项目"
            no={() => setDeleting(false)}
            yes={remove}
            body={
              <>
                将永久删除「{project.name}」中的 {project.docs.length} 份项目材料、
                {Object.values(project.trees).filter((t) => t.saved).length}{' '}
                棵已保存编码树，以及所有候选树和复核记录。
                <p>此操作无法撤销，电脑上的原始文件不受影响。</p>
              </>
            }
          />
        )}
        {error && (
          <b role="alert" className="error">
            {error}
          </b>
        )}
        <label>
          项目名称
          <input
            autoFocus
            id="name"
            placeholder="输入项目名称"
            value={data.name}
            onChange={(e) => set({ ...data, name: e.target.value })}
          />
        </label>
        <label>
          研究领域
          <select
            id={other ? '' : 'field'}
            value={other ? '其他' : data.field}
            onChange={(e) => {
              setOther(e.target.value === '其他')
              set({ ...data, field: e.target.value === '其他' ? '' : e.target.value })
            }}
          >
            <option value="">请选择研究领域</option>
            {[...fields, '其他'].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        {other && (
          <input
            id="field"
            placeholder="填写其他研究领域"
            value={data.field}
            onChange={(e) => set({ ...data, field: e.target.value })}
          />
        )}
        <label>
          研究问题
          <textarea
            id="question"
            rows={4}
            placeholder="你希望通过这些访谈回答什么问题？"
            value={data.question}
            onChange={(e) => set({ ...data, question: e.target.value })}
          />
        </label>
        <button className="plain disclosure" onClick={() => show(!bg)}>
          <ChevronRight className={bg ? 'down' : ''} />
          补充背景 <small>选填</small>
        </button>
        {bg && (
          <textarea
            placeholder="研究背景、对象或其他补充信息"
            value={data.background}
            onChange={(e) => set({ ...data, background: e.target.value })}
          />
        )}
        {!project && !first && (
          <button className="text" onClick={openDemo}>
            <FolderOpen />
            打开独立示例项目
          </button>
        )}
      </div>
      {first && (
        <aside className="example">
          <span className="tag">
            <FolderOpen />
            示例项目
          </span>
          <div className="diagram" aria-hidden="true">
            <svg viewBox="0 0 280 176">
              <path
                d="M60 88H77Q89 88 89 76V46Q89 34 101 34H146 M77 88Q89 88 89 100V130Q89 142 101 142H146 M157 34H178Q190 34 190 22Q190 10 202 10H239 M178 34Q190 34 190 46Q190 58 202 58H239 M157 142H178Q190 142 190 130Q190 118 202 118H239 M178 142Q190 142 190 154Q190 166 202 166H239"
                fill="none"
                stroke="#9caabd"
                strokeWidth="1.6"
              />
              {[
                [0, 88],
                [110, 34],
                [110, 142],
                [220, 10],
                [220, 58],
                [220, 118],
                [220, 166],
              ].map(([x, y], i) => (
                <rect
                  key={x + '-' + y}
                  x={x}
                  y={y - 10}
                  width="60"
                  height="20"
                  rx="10"
                  fill={[0, 1, 4].includes(i) ? '#c0daff' : '#e0e5eb'}
                  stroke={[0, 1, 4].includes(i) ? '#75abef' : '#c4ccd7'}
                />
              ))}
            </svg>
          </div>
          <h3>{example.name}</h3>
          <p>3 份虚构访谈稿 · 待生成编码树</p>
          <button onClick={() => submit(demoProject())}>
            打开示例项目
            <ArrowRight />
          </button>
          <button
            className="text"
            onClick={() => {
              set(example)
              setOther(false)
              setError('')
            }}
          >
            仅填入示例研究信息
          </button>
        </aside>
      )}
    </Dialog>
  )
}

export function ImportDialog({
  p,
  close,
  add,
}: { p: Project; add: (docs: Doc[]) => void } & Close) {
  const [busy, setBusy] = useState(false),
    [errors, setErrors] = useState<string[]>([]),
    [count, setCount] = useState(0)
  const file = useRef<HTMLInputElement>(null)
  const [demo, show] = useState(false)
  const [selected, choose] = useState(samples)
  async function load(files: File[]) {
    if (!files.length || busy) return
    setBusy(true)
    const data = await Promise.all(
      files.map(async (f) => {
        try {
          return {
            name: f.name,
            text: new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer()),
          }
        } catch {
          return { name: f.name, error: '无法读取，请检查 UTF-8 编码' }
        }
      }),
    )
    const result = readFiles(p.docs, data)
    if (result.docs.length) add(result.docs)
    setErrors(result.errors)
    setCount(result.docs.length)
    setBusy(false)
  }
  return (
    <Dialog
      title="导入材料"
      sub="每份文稿对应一位受访者，文件名将作为受访者编号。"
      close={busy ? undefined : close}
      foot={
        <>
          <button onClick={close} disabled={busy}>
            {count ? '完成' : '取消'}
          </button>
          {demo && (
            <button
              className="primary"
              disabled={!selected.length}
              onClick={() => {
                add(selected)
                close()
              }}
            >
              载入 {selected.length} 份示例材料
            </button>
          )}
        </>
      }
    >
      <div className="form">
        <input
          hidden
          ref={file}
          type="file"
          multiple
          accept=".txt"
          onChange={(e) => {
            load(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        <button
          className="drop"
          disabled={busy}
          onClick={() => file.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            load([...e.dataTransfer.files])
          }}
        >
          {busy ? <Loading /> : <Upload />}点击选择或拖入文稿
          <small>UTF-8 编码的 TXT 文件，支持批量导入</small>
        </button>
        <small>建议保留“访谈员：”与“受访者：”标识。无法识别的文稿仍可预览。</small>
        {count > 0 && (
          <strong>
            <Check /> 已导入 {count} 份材料
          </strong>
        )}
        {errors.map((e, i) => (
          <div className="error" key={i}>
            {e}
          </div>
        ))}
        {!p.docs.length && !busy && (
          <>
            <button className="plain" onClick={() => show(!demo)}>
              <FileText />
              载入示例材料
              <ChevronRight className={demo ? 'down' : ''} />
            </button>
            {demo && (
              <>
                <small>将虚构访谈载入当前空项目。可勾选其中一部分。</small>
                {samples().map((d) => (
                  <label className="choice" key={d.name}>
                    <input
                      type="checkbox"
                      checked={selected.some((s) => d.name === s.name)}
                      onChange={(e) =>
                        choose(
                          e.target.checked
                            ? [...selected, d].sort((a, b) => a.name.localeCompare(b.name))
                            : selected.filter((s) => s.name !== d.name),
                        )
                      }
                    />
                    {d.name}.txt　{d.text.split('：')[1].split('\n')[0]}
                  </label>
                ))}
              </>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}
export function Preview({
  doc,
  close,
  remove,
  busy,
  locked,
}: { doc: Doc; remove: () => void; busy: boolean; locked: boolean } & Close) {
  return (
    <Dialog
      title={doc.name + '.txt'}
      close={close}
      foot={
        <>
          <button className="plain destructive push" disabled={busy || locked} onClick={remove}>
            <Trash2 />
            删除材料
          </button>
          {locked && <small>项目已开始编码，材料已锁定</small>}
          <button onClick={close}>完成</button>
        </>
      }
      wide="big"
      sub={
        '只读预览 · ' +
        doc.text.length +
        ' 字符' +
        (!answers(doc).length ? ' · 未识别受访者标识' : '')
      }
    >
      <article>{doc.text}</article>
    </Dialog>
  )
}
