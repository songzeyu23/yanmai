import { createAI, ClientError } from './deepseek.mjs'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
}
export function makeServer(run = createAI()) {
  return createServer(async (req, res) => {
    const pathname = req.url?.split('?')[0]
    const host = '127.0.0.1:' + req.socket.localPort
    if (req.headers.host !== host) {
      res.writeHead(403)
      res.end()
      return
    }
    if (pathname === '/api/trees' || pathname === '/api/code') {
      const send = (status, value) => {
        res.writeHead(status, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        })
        res.end(JSON.stringify(value))
      }
      if (
        req.method !== 'POST' ||
        req.headers.origin !== 'http://' + host ||
        req.headers['content-type'] !== 'application/json'
      )
        return send(403, { error: '仅允许本地应用调用。' })
      try {
        const chunks = []
        let size = 0
        for await (const chunk of req) {
          if ((size += chunk.length) > 450000) return send(413, { error: '材料过长，请缩小范围。' })
          chunks.push(chunk)
        }
        const payload = JSON.parse(Buffer.concat(chunks).toString())
        return send(200, await run(pathname.slice(5), payload))
      } catch (e) {
        return send(400, {
          error: e instanceof ClientError ? e.message : '请求未完成，请检查输入和本地缓存目录。',
        })
      }
    }
    const path = pathname === '/' ? 'index.html' : pathname?.slice(1)
    if (path !== 'index.html' && !/^assets\/[\w.-]+\.(js|css)$/.test(path)) {
      res.writeHead(404)
      res.end()
      return
    }
    try {
      const data = await readFile(new URL('./dist/' + path, import.meta.url))
      res.writeHead(200, {
        'Content-Type': types[path.split('.').pop()],
        'Cache-Control': 'no-store',
      })
      res.end(data)
    } catch {
      res.writeHead(404)
      res.end('Missing build')
    }
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = 5198
  const app = makeServer()
  app.on('error', (err) => {
    console.error(
      err.code === 'EADDRINUSE' ? 'Port 5198 is in use. Check http://127.0.0.1:5198/' : err.message,
    )
    process.exitCode = 1
  })
  app.listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:5198/   Ctrl+C to stop'))
}
