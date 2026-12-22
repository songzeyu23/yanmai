import type { Mode } from './model'
export function ModePicker({
  mode,
  setMode,
  coding = false,
}: {
  mode: Mode
  setMode: (v: Mode) => void
  coding?: boolean
}) {
  return (
    <div>
      <label>
        DeepSeek
        <select
          aria-label="调用方式"
          value={mode}
          onChange={(e) => setMode(e.target.value as Mode)}
        >
          <option value="auto">自动 · 优先使用缓存</option>
          <option value="refresh">实时生成 · 更新缓存</option>
          <option value="only">本地回放 · 仅用缓存</option>
        </select>
      </label>
      <small>
        {mode === 'only'
          ? '只读本机已生成的结果，不向模型发送材料。'
          : (mode === 'auto' ? '缓存未命中时，' : '') +
            (coding
              ? '每份可识别文稿将与研究问题、编码路径一并发给 DeepSeek。'
              : '研究信息、所选全文和生成要求将发给 DeepSeek。') +
            '调用会产生费用，结果缓存在本机。'}
      </small>
    </div>
  )
}
