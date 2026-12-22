import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAI, normalize } from '../deepseek.mjs'
import { makeServer } from '../server.mjs'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
const input = { question: '信任？', nodes: [{}], sentences: [{}] }
const item = { sentence: 1, end: 1, node: 1, reason: '主动核实' }
test('Reject unknown IDs, overlapping sentences and incomplete frames', () => {
  for (const items of [
    [item, item],
    [{ ...item, node: 2 }],
    [{ ...item, sentence: 0 }],
    [{ ...item, reason: '' }],
  ])
    assert.throws(() => normalize('code', { items }, input))
  assert.throws(() => normalize('trees', { frames: [] }, input))
})
test('No calls on replay, invalid refresh keeps previous result', async () => {
  let calls = 0
  const run = createAI(
    async () => ({ items: ++calls === 1 ? [item] : [{}] }),
    new URL('../test-output/' + randomUUID() + '/', import.meta.url),
  )
  await assert.rejects(run('code', { input, mode: 'only' }), /缓存/)
  assert.equal((await run('code', { input, mode: 'auto' })).cached, false)
  assert.equal((await run('code', { input, mode: 'auto' })).cached, true)
  await assert.rejects(run('code', { input, mode: 'refresh' }))
  assert.deepEqual((await run('code', { input, mode: 'only' })).items, [item])
  await assert.rejects(run('code', { input: { ...input, question: '其他' }, mode: 'only' }))
  assert.equal(calls, 2)
})
test('Local API does not serve configuration, cache or accept other origins', async () => {
  const app = makeServer(() => {
    throw Error('private')
  })
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  const base = 'http://127.0.0.1:' + app.address().port
  try {
    for (const route of ['/.env.local', '/.cache/deepseek/key.json', '/server.mjs'])
      assert.equal((await fetch(base + route)).status, 404)
    const post = (origin) =>
      fetch(base + '/api/trees', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: '{}',
      })
    assert.equal((await post('https://example.org')).status, 403)
    assert.doesNotMatch(await (await post(base)).text(), /private/)
  } finally {
    app.close()
  }
})

test('Keep quoted questions intact and anchor consecutive evidence to one answer', async () => {
  const { answers, evidence } = await import('../src/evidence.ts')
  const doc = { id: 'p', text: '问：然后呢？\r\n答：我问“确定吗？开着同步。”它改口了。\r\n  我取消了。\n问：之后呢？\n答：试过。' }
  const lines = answers(doc)
  assert.equal(lines.length, 3)
  assert.equal(evidence(doc, lines, 1, 2).quote, '我问“确定吗？开着同步。”它改口了。\r\n  我取消了。')
  const check = (...items) => normalize('code', { items }, { ...input, sentences: lines })
  assert.equal(check({ ...item, end: 2 }).items.length, 1)
  assert.deepEqual(check().items, [])
  assert.throws(() => check({ ...item, end: 2 }, { ...item, sentence: 2, end: 2 }))
  for (const end of [0, 3, 4]) assert.throws(() => check({ ...item, end }))
  assert.throws(() => evidence(doc, lines, 1, 3))
})

test('Retry by whole answer preserves offsets and drops explicit counterexamples', async () => {
  const sentences = [{ turn: 1, text: '我认得。' }, { turn: 1, text: '我没点进去。' }, { turn: 3, text: '我查看了原版。' }]
  const nodes = [{ path: ['查看原文'] }]
  const run = createAI(async (body) => {
    assert.equal(JSON.parse(JSON.parse(body).messages[1].content).answers.length, 2)
    return { items: [{ answer: 1, node: 1, reason: '未实际查看原文' }, { answer: 2, node: 1, reason: '实际阅读了原版' }] }
  }, new URL('../test-output/' + randomUUID() + '/', import.meta.url))
  const data = { input: { ...input, nodes, sentences }, mode: 'auto', wholeAnswers: true }
  const result = await run('code', data)
  assert.deepEqual(result.items, [{ sentence: 3, end: 3, node: 1, reason: '实际阅读了原版' }])
  assert.deepEqual((await run('code', { ...data, wholeAnswers: false, mode: 'only' })).items, result.items)
})
