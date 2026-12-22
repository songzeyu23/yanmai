import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { makeServer } from '../server.mjs'
import { createAI } from '../deepseek.mjs'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'

const dir = new URL('../test-output/' + randomUUID() + '/', import.meta.url)
await mkdir(dir, { recursive: true })
const requests = []
const app = makeServer(
  createAI(async (body) => {
    const input = JSON.parse(JSON.parse(body).messages[1].content)
    requests.push(input)
    if (input.nodes)
      return {
        items: [
          { sentence: 2, node: 1, reason: '该原句展示了用户的具体情境。' },
          { sentence: 4, node: 2, reason: '该回答描述了后续行动。' },
        ],
      }
    if (!input.source && input.level === '适中')
      return {
        frames: ['信任线索', '核实行为', '产品机会'].map((name) => ({
          name,
          summary: ['用户如何决定？', '信息来源', '情境影响'],
          root: name,
          groups: [
            { name: '来源', codes: ['查阅引用', '自行尝试', '标记不确定信息'] },
            { name: '情境', codes: ['时间压力', '使用经验', '损失风险'] },
            { name: '决策', codes: ['核对条件', '部分采纳', '直接放弃'] },
          ],
        })),
      }
    const names = input.source
      ? ['查阅原文', '追问细节', '试验验证']
      : ['信任线索', '核实行为', '产品机会']
    return {
      frames: names.map((name) => ({
        name,
        summary: ['用户如何决定？', '信息来源', '情境影响'],
        roots: [
          {
            name,
            children: [{ name: '来源', children: [{ name: '查阅引用' }, { name: '自行尝试' }] }],
          },
        ],
      })),
    }
  }, dir),
)
app.listen(0, '127.0.0.1')
await once(app, 'listening')
const url = 'http://127.0.0.1:' + app.address().port
const browser = await chromium.launch({ channel: 'msedge' })
try {
  for (const mode of ['auto', 'only']) {
    const p = await browser.newPage({ viewport: { width: 1447, height: 781 } })
    p.setDefaultTimeout(5500)
    const issues = []
    p.on('pageerror', (err) => issues.push(err.message))
    const click = (name) => p.getByRole('button', { name, exact: true }).last().click()
    const pick = () => p.getByLabel('调用方式').selectOption(mode)
    const shot = (name) =>
      p.screenshot({ path: 'test-output/' + name + '.png', animations: 'disabled' })
    try {
      await p.goto(url)
      await click('打开示例项目')
      await p.locator('main.empty button').click()
      await pick()
      const views = p.getByRole('group', { name: '分析视角' })
      const selected = views.getByRole('button', { pressed: true })
      assert.equal(await selected.innerText(), '常规')
      for (const name of ['探索', '常规']) {
        await views.getByRole('button', { name, exact: true }).click()
        assert.equal(await selected.innerText(), name)
        assert.equal(await selected.locator('svg').count(), 1)
        const colors = await views.getByRole('button').evaluateAll((buttons) =>
          buttons.map((b) => getComputedStyle(b).backgroundColor),
        )
        assert.notEqual(colors[0], colors[1])
      }
      await shot('generate')
      await click('生成 3 棵编码树')
      await p.locator('.single h1').waitFor()
      assert.equal(await p.locator('.single .node').count(), 13)
      assert.equal(await p.locator('.single h1').innerText(), '信任线索')
      await click('基于此树生成')
      await click('填入示例要求')
      assert.equal(await p.getByLabel('调用方式').inputValue(), mode)
      await click('生成 3 棵编码树')
      await click('继续生成')
      await p.locator('.single h1').filter({ hasText: '查阅原文' }).waitFor()
      await click('保存并开始编码')
      await click('保存并继续')
      assert.equal(await p.getByLabel('调用方式').inputValue(), mode)
      await click('确认并开始编码')
      await p.locator('.review .card').waitFor()
      assert.equal(
        await p.locator('.citation p').innerText(),
        await p.locator('mark.current').innerText(),
      )
      await click('查看解释')
      assert.match(await p.locator('.reason').innerText(), /具体情境/)
      await shot('proof-' + mode)
      await click('接受')
      await click('推迟')
      await click('拒绝')
      await click('导出 Excel')
      const download = p.waitForEvent('download')
      await click('导出当前结果')
      assert.match((await download).suggestedFilename(), /xlsx$/)
      assert.deepEqual(issues, [])
      assert.equal(requests.length, 5)
      assert.equal(requests[0].documents.length, 3)
      assert.equal(requests[1].source.name, '信任线索')
      assert.equal(requests[1].prompt.length > 0, true)
      console.log(mode, 'OK, provider calls so far:', requests.length)
    } catch (error) {
      await shot('demo-error')
      console.error(issues)
      throw error
    } finally {
      await p.close()
    }
  }
} finally {
  await browser.close()
  app.close()
}
