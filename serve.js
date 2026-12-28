// Local development only. Serve the flat static output on loopback.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css',
  js: 'text/javascript',
  wasm: 'application/wasm',
  json: 'application/json',
  txt: 'text/plain',
  woff2: 'font/woff2',
  svg: 'image/svg+xml',
}
createServer(async (req, res) => {
  const name = req.url.split('?')[0].slice(1) || 'index.html'
  try {
    if (!/^[a-zA-Z0-9._-]+$/.test(name) || name.startsWith('.')) throw Error()
    const data = await readFile('dist/' + name)
    res.writeHead(200, {
      'Content-Type':
        types[name.split('.').pop()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end('Not found')
  }
}).listen(8080, '127.0.0.1', () => console.log('Open http://localhost:8080'))
