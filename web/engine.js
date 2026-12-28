import { Chess } from './chess.js'
export const val = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
export const sign = (c) => (c === 'w' ? 1 : -1)
export const label = (n) =>
  Math.abs(n) === 100000
    ? n > 0
      ? '1–0'
      : '0–1'
    : Math.abs(n) > 90000
      ? (n > 0 ? '+' : '−') + 'M' + (100000 - Math.abs(n))
      : (n > 0 ? '+' : '') + (n / 100).toFixed(2)
export function material(pos, space = false) {
  let e = 0
  for (const q of pos.board().flat())
    if (q) {
      const x = q.square.charCodeAt(0) - 97,
        y = +q.square[1] - 1
      const center = 7 - Math.abs(3.5 - x) - Math.abs(3.5 - y)
      e +=
        sign(q.color) *
        (val[q.type] +
          (space
            ? center * { n: 7, b: 4, p: 3, r: 0, q: 1, k: -3 }[q.type]
            : 0))
    }
  return e
}
export function moveFrom(u) {
  return { from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }
}
export const uci = (m) => m.from + m.to + (m.promotion || '')
export function replay(list) {
  const pos = new Chess()
  for (const u of list) pos.move(moveFrom(u))
  return pos
}
export function notation(fen, pv, n = 5) {
  let out = [],
    p = new Chess(fen)
  for (const u of pv.slice(0, n))
    try {
      out.push(p.move(moveFrom(u)).san)
    } catch {
      break
    }
  return out
}
function backup(fen) {
  const p = new Chess(fen),
    s = sign(p.turn()),
    moves = p.moves({ verbose: true })
  let nodes = 0
  const lines = moves
    .map((m) => {
      let best = -Infinity,
        resp = '',
        q = new Chess(m.after)
      let replies = q.moves({ verbose: true })
      if (!replies.length) best = q.isCheck() ? -99999 : 0
      for (const r of replies) {
        const end = new Chess(r.after)
        nodes++
        let v = end.isCheckmate()
          ? 99999
          : end.isDraw()
            ? 0
            : -s * material(end, true)
        if (v > best) {
          resp = uci(r)
          best = v
        }
      }
      return { pv: [uci(m), resp].filter(Boolean), score: -s * best }
    })
    .sort((a, b) => s * (b.score - a.score))
  return { lines: lines.slice(0, 3), depth: 2, nodes, local: true }
}
let worker,
  ready = false,
  failed = false,
  timer,
  job,
  queue = []
const send = (s) => worker.postMessage(s)
function fail() {
  if (failed) return
  clearTimeout(timer)
  failed = true
  worker?.terminate()
  if (job) {
    queue.unshift(job)
    job = null
  }
  next()
}
function next() {
  if (job || !queue.length || (!ready && !failed)) return
  job = queue.shift()
  if (failed) {
    setTimeout(() => finish(backup(job.fen)), 20)
    return
  }
  timer = setTimeout(fail, 15000)
  send(
    'position startpos' +
      (job.list.length ? ' moves ' + job.list.join(' ') : ''),
  )
  send('go depth 11')
}
function finish(data) {
  clearTimeout(timer)
  const done = job.done
  job = null
  done(data)
  next()
}
function onmessage(e) {
  let str = String(e.data)
  if (str === 'uciok') {
    send('setoption name MultiPV value 3')
    send('isready')
  }
  if (str === 'readyok') {
    clearTimeout(timer)
    ready = true
    next()
  }
  if (!job) return
  const m = str.match(
    /^info depth (\d+).*?multipv (\d+) score (cp|mate) (-?\d+).*?nodes (\d+).*? pv (.+)/,
  )
  if (m) {
    const [, d, i, unit, raw, n, pv] = m
    const score =
      (unit === 'cp' ? +raw : Math.sign(+raw) * (100000 - Math.abs(+raw))) *
      job.s
    job.lines[i - 1] = { score, pv: pv.trim().split(' ').slice(0, 9) }
    job.depth = +d
    job.nodes = +n
  }
  if (str.startsWith('bestmove')) {
    if (!job.lines[0]) {
      fail()
      return
    }
    const { lines, depth, nodes } = job
    finish({ lines, depth, nodes })
  }
}
export function analyze(list, pos) {
  if (pos.isGameOver())
    return Promise.resolve({
      lines: [
        { pv: [], score: pos.isCheckmate() ? -sign(pos.turn()) * 100000 : 0 },
      ],
      depth: 0,
      nodes: 0,
    })
  return new Promise((done) => {
    queue.push({
      list: [...list],
      fen: pos.fen(),
      s: sign(pos.turn()),
      lines: [],
      done,
    })
    if (!worker && !failed)
      try {
        worker = new Worker('stockfish-17.1-lite-single-03e3232.js')
        timer = setTimeout(fail, 24000)
        worker.onerror = fail
        worker.onmessage = onmessage
        send('uci')
      } catch {
        fail()
      }
    next()
  })
}
export function assess(before, after, m) {
  if (!before || !after || !m) return null
  const best = before.lines[0],
    actual = after.lines[0],
    match = best.pv[0] === uci(m),
    s = sign(m.color)
  let loss = Math.max(0, (best.score - actual.score) * s)
  if (match) loss = 0
  const grade = match
    ? 'Best'
    : loss <= 20
      ? 'Excellent'
      : loss <= 50
        ? 'Good'
        : loss < 100
          ? 'Inaccuracy'
          : loss < 200
            ? 'Mistake'
            : 'Blunder'
  return {
    loss,
    grade,
    best: best.pv[0],
    expected: best.score,
    actual: actual.score,
    match,
  }
}
