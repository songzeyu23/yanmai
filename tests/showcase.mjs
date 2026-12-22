import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import Excel from 'exceljs'

const server = createServer(async (req, res) => {
  const path = req.url.slice('/yanmai/'.length) || 'index.html'
  if (!req.url.startsWith('/yanmai/') || !/^(index\.html|assets\/[\w.-]+\.(js|css))$/.test(path)) {
    res.writeHead(404).end()
    return
  }
  try {
    const bytes = await readFile(new URL('../docs/' + path, import.meta.url))
    res.setHeader(
      'Content-Type',
      path.endsWith('js') ? 'text/javascript' : path.endsWith('css') ? 'text/css' : 'text/html',
    )
    res.end(bytes)
  } catch {
    res.writeHead(404).end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port + '/yanmai/'
const b = await chromium.launch({ channel: 'msedge' })
const p = await b.newPage({ viewport: { width: 1440, height: 840 } })
p.setDefaultTimeout(5000)
const issues = []
p.on('pageerror', (e) => issues.push(e.message))
await p.route('**/*', (r) => {
  const url = r.request().url()
  if (!url.startsWith(base) || url.includes('/api/') || r.request().method() !== 'GET') {
    issues.push(url)
    return r.abort()
  }
  return r.continue()
})
const click = (name) => p.getByRole('button', { name, exact: true }).last().click()
const shot = async (name) => {
  await p.mouse.move(0, 0)
  await p.waitForTimeout(300)
  await p.screenshot({ path: 'test-output/' + name + '.png', animations: 'disabled' })
}
try {
  await p.goto(base)
  await p.locator('.single h1').waitFor()
  assert.equal(await p.locator('.node').count(), 13)
  await shot('tree')
  await click('P01.txt')
  await click('关闭')
  await click('对比三棵树')
  await shot('compare')
  assert.equal(await p.locator('.node').count(), 39)
  await click('退出对比')
  await click('开始复核')
  assert.match(await p.locator('.suggestion-id').innerText(), /10/)
  await click('推迟')
  await click('拒绝')
  await p.locator('.materials button').nth(2).click()
  for (let i = 0; i < 3; i++) await click('下一条')
  await p.locator('.drawer .bar').first().click()
  await click('查看解释')
  await shot('proof')
  assert.equal(
    await p.locator('.citation p').innerText(),
    await p.locator('mark.current').innerText(),
  )
  await click('接受')
  await click('导出 Excel')
  const download = p.waitForEvent('download')
  await click('导出当前结果')
  const book = new Excel.Workbook()
  await book.xlsx.readFile(await (await download).path())
  assert.equal(book.worksheets[0].getCell('D2').value, 1)
  await click('重新体验')
  await p.getByRole('dialog').getByText('重新体验', { exact: true }).click()
  await click('开始复核')
  for (let i = 0; i < 10; i++) await click('接受')
  await p.getByText('复核完成', { exact: true }).waitFor()
  assert.deepEqual(issues, [])
  console.log(
    'OK: static replay, 39 nodes, 10 quotes, verdicts, Excel, reset, no external requests.',
  )
} catch (e) {
  console.error(issues)
  await shot('error')
  throw e
} finally {
  await b.close()
  server.close()
}
