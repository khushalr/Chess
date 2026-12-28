// Tempo • GPL-3.0-only
import { Chess } from './chess.js'
import {
  analyze,
  assess,
  moveFrom,
  notation,
  replay,
  uci,
  sign,
  label,
  val,
  material,
} from './engine.js'
import { piece } from './pieces.js'
import { icons } from './icons.js'
import { mathView, walkthrough } from './lessons.js'
const $ = (s) => document.querySelector(s),
  panel = $('#panel'),
  board = $('#board'),
  popup = $('#popup')
const icon = (n) =>
  `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icons[n]}</svg>`
document
  .querySelectorAll('[data-icon]')
  .forEach((el) => (el.outerHTML = icon(el.dataset.icon)))
const btn = (action, html, css = '', title = '', disabled = false) =>
  `<button data-action="${action}" class="${css}" ${title ? `title="${title}" aria-label="${title}"` : ''} ${disabled ? 'disabled' : ''}>${html}</button>`
const ib = (a, n, t, d = false) => btn(a, icon(n), 'squarebtn', t, d)
const close = ib('close', 'X', 'Close')
const sideName = (c) => (c === 'w' ? 'White' : 'Black'),
  op = (c) => (c === 'w' ? 'b' : 'w')
const names = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
}
const colors = {
  Best: '#62d5b0',
  Excellent: '#9fdf88',
  Good: '#88c5fa',
  Inaccuracy: '#f7cb68',
  Mistake: '#ff9d60',
  Blunder: '#ff7977',
}
const symbols = {
  Best: '★',
  Excellent: '!',
  Good: '✓',
  Inaccuracy: '?!',
  Mistake: '?',
  Blunder: '??',
}
const levels = ['Beginner', 'Casual', 'Intermediate', 'Advanced', 'Expert']
const switches = {
  feedback: ['MessageSquareText', 'Move feedback'],
  meter: ['ChartNoAxesColumn', 'Evaluation bar'],
  arrow: ['MoveUpRight', 'Best move arrow'],
  lines: ['ListTree', 'Engine lines'],
  legal: ['CircleCheck', 'Legal moves'],
  both: ['Swords', 'Rate both players'],
  voice: ['AudioLines', 'Read feedback aloud'],
  sound: ['Volume2', 'Move sounds'],
}
function get(k, d) {
  try {
    return JSON.parse(localStorage.getItem('tempo.' + k)) ?? d
  } catch {
    return d
  }
}
function put(k, v) {
  try {
    localStorage.setItem('tempo.' + k, JSON.stringify(v))
  } catch {
    toast(
      'Browser storage is full or unavailable. Export your game to keep it.',
    )
  }
}
const prefs = {
  feedback: true,
  meter: true,
  arrow: false,
  lines: false,
  legal: true,
  both: false,
  voice: false,
  sound: true,
  ...get('prefs', {}),
}
const fresh = (side = 'w', level = 2) => ({
  id: Date.now(),
  side,
  level,
  moves: [],
  data: [],
  result: '*',
  reason: '',
})
let games = get('games', []),
  g = get('active', fresh()),
  pos,
  history,
  cursor,
  flip,
  selected = '',
  hint = 0,
  drag = null,
  reviewLine = false,
  shownLine = 0
let view = 'play',
  puzzle = null,
  bank,
  solved = get('solved', []),
  mode = get('mode', 1),
  noticeTimer,
  ac,
  lastSpoken = '',
  pending = new Set(),
  replyTimer,
  liveGame = g.reason ? null : g
const end = () => g.moves.length,
  review = () => !!g.reason,
  at = () => (puzzle ? puzzle.pos : pos)
const human = () => (puzzle ? puzzle.side : g.side),
  live = () => !review() && cursor === end()
const movable = () =>
  puzzle
    ? !puzzle.done && puzzle.pos.turn() === puzzle.side
    : live() && pos.turn() === g.side
function toast(t) {
  clearTimeout(noticeTimer)
  $('#toast').textContent = t
  $('#toast').style.display = 'block'
  noticeTimer = setTimeout(() => ($('#toast').style.display = 'none'), 3300)
}
function modal(title, html, wide = false) {
  popup.className = wide ? 'wide' : ''
  popup.innerHTML = `<div class="row"><h2>${title}</h2>${close}</div>${html}`
  popup.showModal()
}
function save() {
  if (!review()) {
    liveGame = g
    put('active', g)
    return
  }
  const i = games.findIndex((x) => x.id === g.id)
  if (i < 0) games.unshift(g)
  else games[i] = g
  games = games.slice(0, 24)
  put('games', games)
  if (liveGame?.id === g.id) {
    liveGame = null
    put('active', g)
  }
}
function resetTransient() {
  selected = ''
  hint = 0
  reviewLine = false
  shownLine = 0
  drag = null
  $('#ghost')?.remove()
}
function load(game) {
  clearTimeout(replyTimer)
  g = game
  view = 'play'
  puzzle = null
  flip = (g.study || g.side) === 'b'
  pos = replay(g.moves)
  history = pos.history({ verbose: true })
  cursor = end()
  resetTransient()
  if (!review()) liveGame = g
  panel.scrollTop = 0
  save()
  render()
  pump()
  if (panel.querySelector('.scroll'))
    panel.querySelector('.scroll').scrollTop = 0
}
function jump(i) {
  if (puzzle) return
  cursor = Math.min(end(), Math.max(0, i))
  pos = new Chess(cursor ? history[cursor - 1].after : undefined)
  if (cursor === end() && !review()) pos = replay(g.moves)
  resetTransient()
  render()
}
function explainMove(i) {
  const m = history[i - 1],
    a = assessment(i)
  if (!a) return
  const before = g.data[i - 1],
    after = g.data[i]
  const alt = notation(m.before, before.lines[0].pv, 6).join(' ')
  const actual = [m.san, ...notation(m.after, after.lines[0].pv, 5)].join(' ')
  const lost =
    Math.max(Math.abs(a.actual), Math.abs(a.expected)) > 90000
      ? 'Mate scores take priority over material.'
      : a.match
        ? 'This was the top choice at the time of the search.'
        : a.loss +
          ' centipawns lost from ' +
          sideName(m.color) +
          '’s perspective.'
  modal(
    m.san + ' · ' + a.grade,
    `<p class="popupcopy">${insight(m, a, i)}</p><div class="box"><div class="row"><b>Top line</b><span class="accent">${label(a.expected)}</span></div><p>${alt}</p><div class="row"><b>Played line</b><span>${label(a.actual)}</span></div><p>${actual}</p></div><p class="small">${lost} All scores use White’s perspective. The continuation after your move assumes the engine’s best reply.</p>${btn('showwhy:' + i, 'Show top move on board', 'primary')}`,
  )
}
function toggle(k) {
  return `<button class="setting" role="switch" aria-checked="${!!prefs[k]}" data-action="toggle:${k}">${icon(switches[k][0])}${switches[k][1]}<span class="switch"></span></button>`
}
function sound(m) {
  if (!prefs.sound || !ac) return
  try {
    const osc = ac.createOscillator(),
      vol = ac.createGain(),
      now = ac.currentTime
    osc.frequency.value = m.captured ? 450 : 660
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.08)
    vol.gain.setValueAtTime(0.12, now)
    vol.gain.exponentialRampToValueAtTime(0.0001, now + 0.105)
    osc.connect(vol).connect(ac.destination)
    osc.start(now)
    osc.stop(now + 0.11)
  } catch {}
}
function wake() {
  try {
    if (prefs.sound) {
      ac ??= new AudioContext()
      if (ac.state === 'suspended') ac.resume()
    }
  } catch {}
}
function resultOf(chess) {
  if (chess.isCheckmate())
    return [chess.turn() === 'w' ? '0-1' : '1-0', 'Checkmate']
  if (chess.isStalemate()) return ['1/2-1/2', 'Stalemate']
  if (chess.isThreefoldRepetition()) return ['1/2-1/2', 'Threefold repetition']
  if (chess.isInsufficientMaterial())
    return ['1/2-1/2', 'Insufficient material']
  if (chess.isDrawByFiftyMoves()) return ['1/2-1/2', 'Fifty-move rule']
  return ['*', '']
}
function play(u) {
  const m = pos.move(moveFrom(u))
  sound(m)
  history.push(m)
  g.moves.push(u)
  cursor = end()
  ;[g.result, g.reason] = resultOf(pos)
  resetTransient()
  save()
  render()
  pump()
}
function chooseReply() {
  const pool = pos.moves({ verbose: true }),
    lines = g.data[end()].lines,
    lv = g.level,
    r = Math.random()
  if (lv === 4 || lines.length === 1 || r < [0.09, 0.23, 0.43, 0.76, 1][lv])
    return lines[0].pv[0]
  if (Math.random() < [0.72, 0.45, 0.2, 0.04, 0][lv]) {
    const tactical = pool.filter(
      (m) => m.captured || m.san.includes('+') || m.san.endsWith('#'),
    )
    const choices = tactical.length && Math.random() < 0.55 ? tactical : pool
    return uci(choices[Math.floor(Math.random() * choices.length)])
  }
  return lines[1 + Math.floor(Math.random() * (lines.length - 1))].pv[0]
}
// Analyze each position once. An older game or undone move cannot write into a new line.
async function pump() {
  if (puzzle) return
  let i = 0
  while (i <= end() && g.data[i]) i++
  if (i <= end()) {
    const game = g,
      key = g.id + '|' + g.moves.slice(0, i).join(' ')
    if (pending.has(key)) return
    pending.add(key)
    const list = g.moves.slice(0, i),
      p = replay(list)
    const data = await analyze(list, p)
    pending.delete(key)
    if (
      game !== g ||
      i > end() ||
      key !== g.id + '|' + g.moves.slice(0, i).join(' ')
    ) {
      pump()
      return
    }
    g.data[i] = data
    if (!review() || i % 8 === 0 || i === end()) save()
    if (!puzzle) {
      if (!selected && !drag) drawBoard()
      if (!review() || i % 4 === 0 || i === end() || i === cursor)
        drawPanel(true)
      pump()
    }
    return
  }
  if (!review() && history.length % 2 === (g.side === 'w' ? 1 : 0)) {
    clearTimeout(replyTimer)
    replyTimer = setTimeout(() => {
      if (puzzle || review()) return
      if (cursor !== end()) {
        const saveAt = cursor
        pos = replay(g.moves)
        play(chooseReply())
        jump(saveAt)
      } else if (pos.turn() !== g.side) play(chooseReply())
    }, 520)
  }
}
function assessment(i) {
  return assess(g.data[i - 1], g.data[i], history[i - 1])
}
function grade(a, full = true) {
  return a
    ? `<b class="grade" style="--grade:${colors[a.grade]}" title="${a.grade}">${full ? a.grade : symbols[a.grade]}</b>`
    : ''
}
function coords(s) {
  let x = s.charCodeAt(0) - 97,
    y = 8 - Number(s[1])
  return flip ? [7 - x, 7 - y] : [x, y]
}
function overlay(u) {
  if (!u) return ''
  const [x, y] = coords(u.slice(0, 2)),
    [a, b] = coords(u.slice(2, 4))
  const angle = (Math.atan2(b - y, a - x) * 180) / Math.PI,
    d = Math.hypot(a - x, b - y) * 100
  return `<svg class="arrow" viewBox="0 0 800 800"><path transform="translate(${x * 100 + 50} ${y * 100 + 50}) rotate(${angle})" d="M0 -10H${d - 35}V-27L${d} 0L${d - 35} 27V10H0Z" fill="#ffb324" opacity=".87" stroke="#70460f" stroke-width="1.4"/></svg>`
}
function drawBoard() {
  const p = at(),
    check = p.isCheck(),
    data = g.data[cursor],
    last = puzzle ? puzzle.last : history[cursor - 1]
  let a =
    !puzzle &&
    last &&
    (review() || (prefs.feedback && (prefs.both || last.color === g.side)))
      ? assessment(cursor)
      : null
  const legal =
    selected && prefs.legal
      ? p.moves({ square: selected, verbose: true }).map((m) => m.to)
      : []
  let html = ''
  for (let i = 0; i < 64; i++) {
    const j = flip ? 63 - i : i,
      x = j % 8,
      y = Math.floor(j / 8),
      s = 'abcdefgh'[x] + (8 - y),
      q = p.get(s)
    let cls =
      'cell' +
      ((x + y) % 2 ? ' dark' : '') +
      (selected === s
        ? ' selected'
        : last && (last.to === s || last.from === s)
          ? ' last'
          : '')
    if (q && q.color === p.turn() && movable()) cls += ' pick'
    if (q && q.type === 'k' && q.color === p.turn() && check) cls += ' check'
    html += `<div tabindex="0" role="button" aria-label="${s}${q ? ' ' + sideName(q.color) + ' ' + names[q.type] : ''}" class="${cls}" data-sq="${s}" ${i % 8 === 0 ? 'data-rank="' + s[1] + '"' : ''} ${i >= 56 ? 'data-file="' + s[0] + '"' : ''}>${q ? piece(q.color, q.type) : ''}${legal.includes(s) ? `<i class="${q ? 'ring' : ''}"></i>` : ''}${a && s === last.to ? `<b class="mark" style="--grade:${colors[a.grade]};background:${a.grade === 'Inaccuracy' ? '#bc831b' : a.grade === 'Blunder' ? '#d94c4a' : a.grade === 'Mistake' ? '#e9782f' : '#268668'}">${symbols[a.grade]}</b>` : ''}</div>`
  }
  let arrow = puzzle
    ? puzzle.hint && !puzzle.done
      ? puzzle.moves[puzzle.step]
      : null
    : prefs.arrow ||
        hint === 2 ||
        (view === 'math' && shownLine > 0) ||
        reviewLine
      ? data?.lines[shownLine]?.pv[0]
      : null
  board.innerHTML = html + overlay(arrow)
  const meter = $('#meter'),
    score = data?.lines[0]?.score ?? 0
  meter.style.visibility =
    !puzzle && (prefs.meter || view === 'math') ? 'visible' : 'hidden'
  meter.className = (flip ? 'flip ' : '') + (score < 0 ? 'neg' : '')
  meter.firstElementChild.style.height = 50 + 50 * Math.tanh(score / 500) + '%'
  meter.lastElementChild.textContent = !data
    ? '…'
    : Math.abs(score) > 90000
      ? 'M' + (100000 - Math.abs(score))
      : (Math.abs(score) / 100).toFixed(1)
  meter.title = data ? 'White evaluation ' + label(score) : 'Evaluating…'
}
function player(c, isTop) {
  const me = c === human(),
    active = at().turn() === c && (puzzle ? !puzzle.done : live())
  const taken = puzzle
    ? []
    : history
        .slice(0, cursor)
        .filter((m) => m.captured && m.color === c)
        .map((m) => m.captured)
        .sort((a, b) => val[a] - val[b])
  const diff = (sign(c) * material(at())) / 100
  return `<div class="avatar ${me ? 'me' : ''}">${me ? icon('UserRound') : '<img src="mark.svg" alt="">'}</div><span class="name">${puzzle || (g.imported && !puzzle) ? sideName(c) : me ? 'You' : 'Coach David'}</span>${me || puzzle || g.imported ? '' : btn('level', levels[g.level] + icon('ChevronDown'), 'level', 'Opponent strength', review())}
 <div class="captures">${taken.map((p) => piece(op(c), p)).join('')}${diff > 0 && !puzzle ? '<b>+' + +diff.toFixed(1) + '</b>' : ''}</div>
 <div class="spacer"></div>${active ? `<span class="turn">${me ? (at().isCheck() ? 'In check' : 'Your turn') : 'Thinking…'}</span>` : ''}
 ${isTop ? ib('flip', 'Repeat2', 'Flip board') + ib('focus', document.body.classList.contains('focus') ? 'Minimize' : 'Maximize', 'Toggle focus mode') : !puzzle && !review() ? ib('resign', 'Flag', 'Resign') : ''}`
}
function render() {
  $('#play').classList.toggle('active', view === 'play')
  $('#math').classList.toggle('active', view === 'math')
  $('#puzzles').classList.toggle('active', !!puzzle)
  $('#sound').innerHTML = icon(prefs.sound ? 'Volume2' : 'VolumeX')
  $('#sound').title = prefs.sound ? 'Mute sounds' : 'Enable sounds'
  $('#top').innerHTML = player(flip ? 'w' : 'b', true)
  $('#bottom').innerHTML = player(flip ? 'b' : 'w', false)
  drawBoard()
  drawPanel()
}
function attempt(from, to, prom) {
  if (!movable()) return
  const options = at()
    .moves({ square: from, verbose: true })
    .filter((m) => m.to === to)
  if (!options.length) {
    selected = ''
    drawBoard()
    return
  }
  if (options.length > 1 && !prom) {
    modal(
      'Promote pawn',
      `<div class="choices">${options.map((m) => btn('promote:' + uci(m), piece(m.color, m.promotion), '', names[m.promotion])).join('')}</div>`,
    )
    return
  }
  const u = from + to + (prom || '')
  if (puzzle) solve(u)
  else play(u)
}
function pick(s) {
  if (!movable() || !s) return
  const q = at().get(s)
  if (selected && q?.color !== human()) {
    attempt(selected, s)
    return
  }
  selected = q?.color === human() && s !== selected ? s : ''
  drawBoard()
}
const squareAt = (e) =>
  document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-sq]')?.dataset
    .sq
board.onpointerdown = (e) => {
  if (e.button !== 0 || !movable()) return
  wake()
  const s = squareAt(e)
  if (!s) return
  const can = at().get(s)?.color === human()
  drag = { s, x: e.clientX, y: e.clientY, old: selected, can }
  board.setPointerCapture(e.pointerId)
  if (can) {
    selected = s
    drawBoard()
  }
}
board.onpointermove = (e) => {
  if (!drag?.can) return
  let el = $('#ghost')
  if (!el && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return
  if (!el) {
    el = document.createElement('div')
    el.id = 'ghost'
    const node = $('[data-sq="' + drag.s + '"] .piece')
    if (!node) return
    el.append(node)
    document.body.append(el)
  }
  el.style.left = e.clientX + 'px'
  el.style.top = e.clientY + 'px'
}
board.onpointerup = (e) => {
  if (!drag) return
  const { can, s, old } = drag,
    t = squareAt(e)
  drag = null
  $('#ghost')?.remove()
  if (can && t !== s) {
    attempt(s, t)
    return
  }
  selected = old
  pick(t)
  if (!t) drawBoard()
}
board.onpointercancel = () => {
  resetTransient()
  drawBoard()
}
board.onkeydown = (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    const s = e.target.dataset.sq
    pick(s)
    $('[data-sq="' + s + '"]')?.focus()
  }
}

function insight(m, a, i) {
  const reply = g.data[i]?.lines[0].pv[0]
  const r = reply ? new Chess(m.after).move(moveFrom(reply)) : null
  const alt = a.best ? new Chess(m.before).move(moveFrom(a.best)) : null
  if (m.san.endsWith('#'))
    return 'Checkmate. The king has no safe square, capture or block.'
  if (a.loss > 50) {
    if (r?.san.endsWith('#'))
      return `This allows ${r.san}, ending the game. Try ${alt.san} instead.`
    if (
      r?.captured &&
      r.to === m.to &&
      !new Chess(m.after).isAttacked(m.to, m.color)
    )
      return `${r.san} takes the undefended ${names[m.piece]} on ${m.to}. Try ${alt.san} instead.`
    if (a.expected * sign(m.color) > 90000 && a.actual * sign(m.color) < 90000)
      return `${alt.san} led to forced mate. Look for checks before committing.`
    if (r?.captured)
      return `${r.san} takes the ${names[r.captured]} on ${r.to}. Compare that with ${alt.san}.`
    if (alt?.captured)
      return `Consider ${alt.san} to take the ${names[alt.captured]}. Compare the replies.`
    return `Try ${alt.san} instead. ${r ? 'The strongest reply to ' + m.san + ' looks like ' + r.san + '.' : 'That preserves more of the evaluation.'}`
  }
  const after = new Chess(m.after)
  if (m.piece === 'n' || m.piece === 'b' || m.piece === 'p') {
    const targets = after
      .board()
      .flat()
      .filter(
        (q) =>
          q &&
          q.color !== m.color &&
          (val[q.type] >= val[m.piece] || q.type === 'k') &&
          after.attackers(q.square, m.color).includes(m.to),
      )
    if (targets.length >= 2)
      return (
        'A fork! The ' +
        names[m.piece] +
        ' attacks both ' +
        targets
          .slice(0, 2)
          .map((q) => 'the ' + names[q.type] + ' on ' + q.square)
          .join(' and ') +
        '.'
      )
  }
  if (m.san.startsWith('O-'))
    return 'Castling moves your king to safety and brings the rook closer to the center.'
  if (m.san.includes('+'))
    return 'Check forces a reply. What will your opponent do to get out of check?'
  if (m.captured)
    return `${sideName(m.color)} takes the ${names[m.captured]} on ${m.to}. ${r?.to === m.to ? 'Watch for the recapture with ' + r.san + '.' : 'Check the new lines this opens.'}`
  if (['e4', 'd4', 'e5', 'd5'].includes(m.to) && m.piece === 'p')
    return 'That pawn occupies the center and controls two squares beyond it.'
  if (['b', 'n'].includes(m.piece) && '18'.includes(m.from[1]) && i < 20)
    return `Your ${names[m.piece]} is in play. Look for a way to develop your remaining pieces.`
  return r
    ? `The engine expects ${r.san}. What would that change for your ${names[m.piece]} on ${m.to}?`
    : 'That completes the game.'
}
function coaching() {
  let i = cursor
  if (live() && !prefs.both && history[i - 1]?.color !== g.side) i--
  let heading = 'Coach David',
    text = 'Let’s play! Make your first move and I’ll guide you along the way.',
    extra = ''
  const data = g.data[cursor],
    m = history[i - 1],
    a = assessment(i)
  if (hint && data) {
    const best = new Chess(pos.fen()).move(moveFrom(data.lines[0].pv[0]))
    heading = hint === 1 ? 'A little hint' : 'Try ' + best.san
    text =
      hint === 1
        ? `Look at the ${names[best.piece]} on ${best.from}. ${best.san.includes('#') ? 'Can you find checkmate?' : best.captured ? 'Is there a useful capture?' : 'Where could it go?'}`
        : `Move the ${names[best.piece]} from ${best.from} to ${best.to}. ${notation(pos.fen(), data.lines[0].pv, 2)[1] ? 'Expect ' + notation(pos.fen(), data.lines[0].pv, 2)[1] + '.' : ''}`
    extra = btn(
      hint === 1 ? 'hint' : 'unhint',
      hint === 1 ? 'Show move' : 'Hide hint',
      'textbutton',
    )
  } else if (hint) {
    text = 'I’m calculating a hint for this position…'
  } else if (prefs.feedback && m && a) {
    heading = m.san + ' · ' + a.grade
    text = insight(m, a, i)
    if (live()) extra = btn('why:' + i, 'Why this grade?', 'textbutton')
    if (
      prefs.voice &&
      live() &&
      lastSpoken !== g.id + '-' + i &&
      window.speechSynthesis
    ) {
      lastSpoken = g.id + '-' + i
      speechSynthesis.cancel()
      speechSynthesis.speak(new SpeechSynthesisUtterance(a.grade + '. ' + text))
    }
  } else if (prefs.feedback && m) {
    text = 'Let me check that move against the alternatives…'
  } else if (!prefs.feedback)
    text =
      'Move feedback is off. Play at your own pace and ask for a hint whenever you like.'
  else if (g.side === 'b')
    text = cursor
      ? 'You’re playing Black. How can you challenge White’s control of the center?'
      : 'I’ll open with White. See how much space you can claim in the center.'
  if (!live()) {
    extra = btn('last', 'Return to game', 'textbutton')
    if (!m) text = 'You’re looking at an earlier position.'
    if (reviewLine && data) {
      heading = 'Top move'
      text = notation(pos.fen(), data.lines[shownLine].pv, 5).join('  ·  ')
    }
  }
  return `<div class="hero ${extra || text.length > 85 ? 'detailed' : ''}"><h1>${heading}</h1><p aria-live="polite">${text}</p>${extra ? '<div class="inline">' + extra + '</div>' : ''}</div>`
}
function nav() {
  return `<div class="historynav">${ib('first', 'ChevronsLeft', 'Start of game', !cursor)}${ib('prev', 'ChevronLeft', 'Previous move', !cursor)}${ib('next', 'ChevronRight', 'Next move', cursor === end())}${ib('last', 'ChevronsRight', 'Latest move', cursor === end())}</div>`
}
function moveRows() {
  let html = ''
  history.forEach((m, j) => {
    if (j % 2 === 0) html += `<div class="pair"><span>${j / 2 + 1}.</span>`
    const show =
      review() || (prefs.feedback && (prefs.both || g.side === m.color))
    html += btn(
      'jump:' + (j + 1),
      m.san + (show ? grade(assessment(j + 1), false) : ''),
      cursor === j + 1 ? 'current' : '',
    )
    if (j % 2 || j === history.length - 1) html += '</div>'
  })
  return `<div class="moves">${html || '<div class="empty">Your moves will appear here</div>'}</div>`
}
function variations() {
  const data = g.data[cursor]
  if (!data) return '<p class="small">Evaluating position…</p>'
  return data.lines
    .filter((l) => l.pv.length)
    .map((l, i) =>
      btn(
        'line:' + i,
        `<b class="${l.score < 0 ? 'neg' : ''}">${label(l.score)}</b> ${notation(pos.fen(), l.pv, 4).join(' ')}`,
        'variation ' + (reviewLine && i === shownLine ? 'selectedline' : ''),
        'Show candidate ' + (i + 1) + ' on board',
      ),
    )
    .join('')
}
function playView() {
  return (
    coaching() +
    `<div class="settings"><div class="row"><h2>Coaching tools</h2>${btn('settings', icon('SlidersHorizontal'), 'small', 'Coaching settings')}</div>${['feedback', 'meter', 'arrow', 'lines'].map(toggle).join('')}</div>
 ${prefs.lines ? '<div class="guide">' + variations() + '</div>' : ''}
 <div class="movelist"><div class="row"><h2>Moves</h2>${nav()}</div>${moveRows()}</div>
 <div class="actionbar">${btn('hint', icon('Lightbulb') + (hint === 1 ? 'Show move' : 'Hint'), 'secondary hint', '', !movable())}${btn('undo', icon('Undo2') + 'Take back', 'secondary', '', !history.some((m) => m.color === g.side))}</div>`
  )
}
function title(n, t, tools = '') {
  return `<div class="row titlebar"><div class="inline">${icon(n)}<h1>${t}</h1></div>${tools}</div>`
}
function chart() {
  const points = g.data.map((d, i) => [
    (i / Math.max(1, end())) * 360,
    50 - 48 * Math.tanh(d.lines[0].score / 450),
  ])
  if (!points.length) return ''
  return `<svg id="chart" class="chart" viewBox="0 0 360 100" preserveAspectRatio="none" aria-label="Evaluation chart. Select a position."><path fill="#e1e7e7" d="M0 100 L${points.join(' L')} V100Z"/><path stroke="#84909e" stroke-dasharray="4 4" d="M0 50H360"/><path fill="none" stroke="#45bb97" stroke-width="2.8" d="M${points.join(' L')}"/><path stroke="#ffac45" stroke-width="3" d="M${Math.min(358, Math.max(2, (360 * cursor) / Math.max(end(), 1)))} 0v100"/></svg>`
}
function reviewView() {
  const studying = g.study || g.side
  let list = history
    .map((m, j) => ({ ...assessment(j + 1), i: j + 1, m }))
    .filter((a) => a.m.color === studying && a.grade)
  const count = (n, m) => list.filter((a) => a.loss >= n && a.loss < m).length
  const worst = [...list].sort((a, b) => b.loss - a.loss)[0]
  const m = history[cursor - 1],
    a = assessment(cursor),
    data = g.data[cursor],
    finished = g.data[end()]
  const ordinary = list.filter(
    (a) => Math.max(Math.abs(a.expected), Math.abs(a.actual)) < 90000,
  )
  const acpl = ordinary.length
    ? Math.round(ordinary.reduce((sum, a) => sum + a.loss, 0) / ordinary.length)
    : null
  const coach = a
    ? `<div class="row"><h2>${Math.ceil(cursor / 2)}${cursor % 2 ? '. ' : '... '}${m.san} · ${grade(a)}</h2><b>${label(a.expected)} → ${label(a.actual)}</b></div><p>${insight(m, a, cursor)}</p>
 <div class="small">Best line · ${notation(m.before, g.data[cursor - 1].lines[0].pv, 5).join(' ')}</div><div class="inline">${btn('retry:' + cursor, icon('RotateCcw') + 'Retry move', 'textbutton')}${btn('demo:' + cursor, 'Show best move', 'textbutton')}</div>`
    : cursor
      ? 'Analyzing this move…'
      : 'Starting position. Select any move below to see its evaluation.'
  return (
    title(
      'ChartSpline',
      'Game review',
      ib('export', 'Download', 'Download PGN'),
    ) +
    `<div class="scroll">
 <div class="row"><h2>${g.result === '*' ? 'Game analysis' : g.result === '1/2-1/2' ? 'Draw' : g.result === '1-0' ? 'White wins' : 'Black wins'}</h2><span class="small">${g.reason} · ${g.result}</span></div>
 ${finished ? '' : '<p class="small">Analyzing ' + Math.max(0, g.data.length - 1) + ' of ' + end() + ' moves…</p>'}
 ${chart()}<div class="row"><span class="small">White’s evaluation · ${data ? label(data.lines[0].score) : '…'}</span>${nav()}</div>
 <div class="box">${coach}${reviewLine ? variations() : ''}</div>
 <div class="row"><h3>${sideName(studying)}’s moves</h3>${btn('perspective', 'Switch sides', 'textbutton')}</div>
 <div class="stats"><div><b class="accent">${count(0, 51)}</b><small>Good or better</small></div><div><b style="color:#ffd47c">${count(51, 100)}</b><small>Inaccuracies</small></div><div><b style="color:#ff9691">${count(100, Infinity)}</b><small>Mistakes + blunders</small></div></div>
 ${worst?.loss > 50 ? btn('jump:' + worst.i, 'Biggest miss · ' + Math.ceil(worst.i / 2) + (studying === 'w' ? '. ' : '... ') + worst.m.san, 'textbutton') : ''}
 <details><summary>Performance breakdown</summary><p class="small">${acpl === null ? 'No non-mate moves yet.' : 'Average loss · ' + acpl + ' cp per move, excluding mate scores.'}</p>${Object.keys(
   colors,
 )
   .map(
     (name) =>
       `<div class="row"><b style="color:${colors[name]}">${name}</b><span>${list.filter((a) => a.grade === name).length}</span></div>`,
   )
   .join('')}</details>
 <div class="reviewmoves"><h3>Move by move</h3>${moveRows()}</div>
 <details><summary>How are moves graded?</summary><p>Scores are shown from White’s side. We compare the best score before the move with the score after it, from the mover’s side. Best means the top engine move. Otherwise, a loss of up to 20 centipawns is excellent, up to 50 good, 51–99 an inaccuracy, 100–199 a mistake and 200 or more a blunder. Mate scores outrank all normal scores. These are Tempo’s estimates at limited depth.</p></details>
 </div><div class="actionbar">${btn('history', 'My Games', 'secondary')}${btn('new', icon('Plus') + 'New Game', 'primary')}</div>`
  )
}
function drawPanel(soft = false) {
  const scroll = panel.querySelector('.scroll')?.scrollTop || 0,
    top = panel.scrollTop
  const open = [...panel.querySelectorAll('details')].map((d) => d.open)
  const data = g.data[cursor]
  panel.className = puzzle || review() || view === 'math' ? 'other' : 'coaching'
  panel.innerHTML = puzzle
    ? puzzleView()
    : view === 'math'
      ? title(
          'Sigma',
          'Engine Math',
          btn('play', review() ? 'Review' : 'Play', 'textbutton'),
        ) + mathView(pos, data, variations(), nav(), assessment(cursor))
      : review()
        ? reviewView()
        : playView()
  if (panel.querySelector('.scroll'))
    panel.querySelector('.scroll').scrollTop = scroll
  if (soft)
    panel.querySelectorAll('details').forEach((d, i) => {
      if (i < open.length) d.open = open[i]
    })
  panel.scrollTop = top
  const active = panel.querySelector('.moves .current'),
    list = panel.querySelector('.moves')
  if (active && !review())
    list.scrollTop = active.offsetTop - list.offsetTop - list.clientHeight / 2
  const chartEl = $('#chart')
  if (chartEl)
    chartEl.onclick = (e) =>
      jump(Math.round((end() * e.offsetX) / chartEl.clientWidth))
  if (data?.local && !puzzle)
    panel.insertAdjacentHTML(
      'afterbegin',
      '<div class="small" style="padding:9px">Stockfish unavailable · basic two-ply analysis</div>',
    )
}

const bands = ['Easy', 'Medium', 'Hard', 'Expert']
async function startPuzzle(index) {
  if (!bank) {
    toast('Loading puzzles…')
    try {
      bank = await (await fetch('puzzles.json')).json()
    } catch {
      toast('Puzzles couldn’t load. Please try again.')
      return
    }
    clearTimeout(noticeTimer)
    $('#toast').style.display = 'none'
  }
  const pool = bank.filter(
    (a) =>
      a[3] >= [0, 1100, 1600, 2000][mode] &&
      a[3] < [1100, 1600, 2000, Infinity][mode],
  )
  const done = new Set(solved),
    unseen = pool.filter((a) => !done.has(a[0])),
    options = unseen.length ? unseen : pool
  const [id, fen, line, rating, themes] =
    index || options[Math.floor(Math.random() * options.length)]
  const p = new Chess(fen),
    moves = line.split(' '),
    last = p.move(moveFrom(moves[0]))
  puzzle = {
    id,
    pos: p,
    moves,
    step: 1,
    last,
    rating,
    themes,
    side: p.turn(),
    entry: [id, fen, line, rating, themes],
    msg: 'Find the strongest continuation.',
    done: false,
    hint: false,
  }
  clearTimeout(replyTimer)
  view = 'puzzles'
  flip = p.turn() === 'b'
  resetTransient()
  render()
}
function solve(u) {
  const q = puzzle,
    p = q.pos,
    m = p.move(moveFrom(u))
  if (u !== q.moves[q.step] && !p.isCheckmate()) {
    p.undo()
    q.msg = 'That’s not the puzzle line. Try another move or reveal a hint.'
    selected = ''
    render()
    return
  }
  q.hint = false
  q.last = m
  q.step++
  sound(m)
  selected = ''
  if (q.step >= q.moves.length || p.isCheckmate()) {
    q.done = true
    q.msg =
      'Solved! ' +
      q.themes
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .toLowerCase()
        .split(' ')
        .filter((s) => !['short', 'long', 'very', 'one', 'move'].includes(s))
        .join(' · ')
    if (!solved.includes(q.id)) {
      solved.push(q.id)
      put('solved', solved)
    }
  } else {
    q.msg = 'Correct. Watch the reply.'
    setTimeout(() => {
      if (q !== puzzle) return
      q.last = p.move(moveFrom(q.moves[q.step++]))
      sound(q.last)
      q.msg = 'Keep going. Find the next move.'
      render()
    }, 470)
  }
  render()
}
function puzzleView() {
  const q = puzzle
  return (
    title('Target', 'Tactics', btn('play', 'Back to game', 'textbutton')) +
    `<div class="scroll">
 <div class="choices">${bands.map((b, i) => btn('band:' + i, b, mode === i ? 'active' : '')).join('')}</div>
 <div class="row"><h2>${q.done ? 'Puzzle solved' : sideName(q.pos.turn()) + ' to move'}</h2><span class="small">Rating ${q.rating}</span></div>
 <div class="box"><p aria-live="polite">${q.msg}</p><b class="accent">${q.pos.history().join(' ')}</b></div>
 ${q.done ? '' : btn('puzhint', icon('Lightbulb') + 'Show next move', 'secondary hint', '', !movable())}
 <p class="small">${solved.length.toLocaleString()} of ${bank.length.toLocaleString()} puzzles solved on this device</p>
 <p class="small">From the <a href="https://lichess.org/training/${q.id}" target="_blank" rel="noopener">Lichess open puzzle collection</a>. Follow the puzzle line or deliver checkmate.</p></div>
 <div class="actionbar">${btn('again', 'Restart', 'secondary')}${btn('puzzles', 'Next puzzle', 'primary')}</div>`
  )
}
function settings() {
  modal(
    'Settings',
    Object.keys(switches).map(toggle).join('') +
      `<p class="small">Live feedback rates your moves. End-of-game analysis stays available with feedback turned off. Voice uses your browser’s speech service.</p><div class="inline">${btn('learn', 'How it works', 'textbutton')}${btn('source', 'Source & licenses', 'textbutton')}</div>`,
  )
}
let sideChoice, levelChoice
function newGame(change = false) {
  sideChoice = g.side
  levelChoice = g.level
  modal(
    change ? 'Opponent strength' : 'New game',
    `${change ? '' : `<h3>Play as</h3><div class="choices" id="sides">${['White', 'Random', 'Black'].map((s, i) => btn('side:' + ['w', 'r', 'b'][i], s, sideChoice === ['w', 'r', 'b'][i] ? 'active' : '')).join('')}</div>`}
 <h3>Coach David</h3><div class="choices" id="levels" style="flex-wrap:wrap">${levels.map((l, i) => btn('levelset:' + i, l, i === g.level ? 'active' : '')).join('')}</div>
 <p class="small">Higher levels choose stronger engine moves more often. Your move grades always use the full analysis.</p>
 ${!change && liveGame?.moves.length ? '<p class="small">Your current game will be saved in My Games.</p>' : ''}
 ${btn(change ? 'apply' : 'start', change ? 'Apply' : 'Start game', 'primary')}`,
  )
}
function archive() {
  if (liveGame && !liveGame.reason && liveGame.moves.length) {
    const old = liveGame
    old.reason = 'Unfinished'
    games.unshift(old)
    games = games.slice(0, 24)
    put('games', games)
  }
  liveGame = null
}
function myGames() {
  const list = games.filter((x) => x.moves.length || x.result !== '*')
  modal(
    'My Games',
    `<p class="small">Your last 24 saved games are stored in this browser. Import a PGN to review a game from another platform.</p>
 ${liveGame ? btn('resume', 'Resume game · ' + liveGame.moves.length + ' half-moves', 'secondary') : ''}
 ${btn('import', 'Import PGN', 'primary')}
 ${g.moves.length ? '<p>' + btn('export', icon('Download') + 'Export current PGN', 'textbutton') + '</p>' : ''}
 ${list.map((x) => btn('open:' + x.id, `<div>${x.imported ? 'Imported game' : 'vs. Coach David'} · ${x.result}<small>${new Date(x.id).toLocaleDateString()} · ${x.reason} · ${Math.ceil(x.moves.length / 2)} moves</small></div>${icon('ChevronRight')}`, 'gameitem')).join('') || '<p class="small">No completed games yet.</p>'}`,
  )
}
function importGame() {
  modal(
    'Analyze a game',
    `<p class="small">Paste one standard starting-position game in PGN, up to 500 half-moves. Only the main line is analyzed.</p><textarea id="pgn" placeholder="1. e4 e5 2. Nf3 Nc6 …" rows="6" maxlength="150000"></textarea><h3>Study as</h3><div class="choices">${btn('parse:w', 'White') + btn('parse:b', 'Black')}</div><p class="small" role="alert" id="error"></p>`,
  )
}
function parsePGN(c) {
  try {
    const p = new Chess(),
      raw = $('#pgn').value.trim()
    p.loadPgn(raw)
    const h = p.history({ verbose: true })
    if (!h.length || h.length > 500 || h[0].before !== new Chess().fen())
      throw Error()
    const game = fresh(c)
    game.imported = true
    game.moves = h.map(uci)
    const [result, reason] = resultOf(p),
      v = p.getHeaders().Result
    game.result =
      result !== '*' ? result : ['0-1', '1-0', '1/2-1/2'].includes(v) ? v : '*'
    game.reason = reason || 'Imported'
    popup.close()
    load(game)
  } catch {
    $('#error').textContent =
      'Could not read this PGN. Check the move list and standard starting position.'
  }
}
function exportPGN() {
  const p = replay(g.moves)
  p.setHeader('Result', g.result)
  p.setHeader('Event', g.imported ? 'Imported game' : 'Tempo practice')
  if (!g.imported) {
    p.setHeader(sideName(g.side), 'You')
    p.setHeader(sideName(op(g.side)), 'Coach David')
  }
  const url = URL.createObjectURL(
      new Blob([p.pgn()], { type: 'application/x-chess-pgn' }),
    ),
    a = document.createElement('a')
  a.href = url
  a.download = 'tempo-' + g.id + '.pgn'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
function source() {
  modal(
    'Open source',
    `<p>Tempo is free to use and modify under the <a href="stockfish-LICENSE.txt" target="_blank">GNU GPL v3</a>.</p><a class="primary linkbutton" href="https://github.com/khushalr/Chess" target="_blank" rel="noopener">Source on GitHub</a><h3>Engine and data</h3>
 <p class="small">Stockfish.js 17.1 Lite single-threaded · <a href="https://github.com/nmrugg/stockfish.js/tree/602fd7e1a571a2be71f242942db90483731f2a1f" target="_blank">Corresponding source & build scripts</a> · <a href="stockfish-authors.txt">Authors</a> · <a href="stockfish-LICENSE.txt">GPLv3</a></p>
 <p class="small">Tactics from <a href="https://database.lichess.org/#puzzles" target="_blank">Lichess</a> (CC0). <a href="chess-LICENSE.txt">chess.js</a> · <a href="font-LICENSE.txt">DM Sans</a> · <a href="icons-LICENSE.txt">Lucide</a></p>
 <p class="small">Tempo is an independent project. The coach uses position-based rules. No account or subscription required.</p>`,
  )
}
function stopPuzzle() {
  if (puzzle) {
    puzzle = null
    view = 'play'
    flip = g.side === 'b'
    resetTransient()
    pump()
  }
}
function action(key) {
  const [a, v] = key.split(':')
  switch (a) {
    case 'play':
      stopPuzzle()
      view = 'play'
      reviewLine = false
      shownLine = 0
      break
    case 'math':
      stopPuzzle()
      view = 'math'
      hint = 0
      break
    case 'puzzles':
      return startPuzzle()
    case 'band':
      mode = +v
      put('mode', mode)
      return startPuzzle()
    case 'puzhint':
      puzzle.hint = true
      puzzle.msg =
        'Try ' +
        notation(puzzle.pos.fen(), [puzzle.moves[puzzle.step]])[0] +
        '.'
      break
    case 'again':
      return startPuzzle(puzzle.entry)
    case 'history':
      return myGames()
    case 'resume':
      popup.close()
      return load(liveGame)
    case 'open':
      popup.close()
      return load(games.find((x) => x.id === +v))
    case 'export':
      return exportPGN()
    case 'import':
      return importGame()
    case 'parse':
      return parsePGN(v)
    case 'learn':
      return modal('How Tempo works', walkthrough, true)
    case 'source':
      return source()
    case 'close':
      return popup.close()
    case 'settings':
      return settings()
    case 'sound':
    case 'toggle': {
      const key = v || 'sound'
      prefs[key] = !prefs[key]
      put('prefs', prefs)
      if (!prefs.voice || !prefs.feedback) window.speechSynthesis?.cancel()
      if (popup.open) {
        settings()
        popup.querySelector('[data-action="toggle:' + key + '"]')?.focus()
      }
      if (key === 'arrow' || key === 'lines') {
        reviewLine = false
        shownLine = 0
      }
      if (key === 'feedback') {
        hint = 0
      }
      break
    }
    case 'flip':
      flip = !flip
      break
    case 'focus':
      document.body.classList.toggle('focus')
      break
    case 'promote':
      popup.close()
      return attempt(v.slice(0, 2), v.slice(2, 4), v[4])
    case 'new':
      return newGame()
    case 'level':
      return newGame(true)
    case 'side':
      sideChoice = v
      popup
        .querySelectorAll('#sides button')
        .forEach((b) => b.classList.toggle('active', b.dataset.action === key))
      return
    case 'levelset':
      levelChoice = +v
      popup
        .querySelectorAll('#levels button')
        .forEach((b) => b.classList.toggle('active', b.dataset.action === key))
      return
    case 'apply':
      popup.close()
      g.level = levelChoice
      save()
      break
    case 'start':
      popup.close()
      archive()
      return load(
        fresh(
          sideChoice === 'r' ? (Math.random() < 0.5 ? 'b' : 'w') : sideChoice,
          levelChoice,
        ),
      )
    case 'first':
      return jump(0)
    case 'last':
      return jump(end())
    case 'prev':
      return jump(cursor - 1)
    case 'next':
      return jump(cursor + 1)
    case 'jump':
      jump(+v)
      if (review()) {
        panel.querySelector('.scroll').scrollTop = 0
        if (matchMedia('(max-width:900px)').matches)
          $('#arena').scrollIntoView({ block: 'start' })
      }
      return
    case 'hint':
      hint = Math.min(2, hint + 1)
      shownLine = 0
      break
    case 'unhint':
      hint = 0
      break
    case 'line':
      reviewLine = shownLine !== +v || !reviewLine
      shownLine = reviewLine ? +v : 0
      break
    case 'why':
      return explainMove(+v)
    case 'showwhy':
      popup.close()
      jump(+v - 1)
      reviewLine = true
      break
    case 'perspective':
      g.study = g.study === op(g.side) ? g.side : op(g.side)
      flip = g.study === 'b'
      save()
      break
    case 'demo':
      jump(+v - 1)
      reviewLine = true
      break
    case 'retry': {
      let trial = fresh(history[+v - 1].color, g.level)
      trial.moves = g.moves.slice(0, +v - 1)
      trial.data = g.data.slice(0, +v)
      archive()
      load(trial)
      toast('Try a different move. The original is in My Games.')
      return
    }
    case 'undo': {
      clearTimeout(replyTimer)
      const n = history.findLastIndex((m) => m.color === g.side)
      if (n < 0) return
      g.moves.length = n
      g.data = g.data.slice(0, n + 1)
      return load(g)
    }
    case 'resign':
      return modal(
        'Resign game?',
        `<p class="popupcopy">Coach David wins. You can review the moves and try again from any position.</p>${btn('confirm', 'Resign and review', 'danger')}`,
      )
    case 'confirm':
      popup.close()
      clearTimeout(replyTimer)
      g.reason = 'Resignation'
      g.result = g.side === 'w' ? '0-1' : '1-0'
      return load(g)
    default:
      return
  }
  render()
}
document.addEventListener('click', (e) => {
  const button = e.target.closest('button[data-action]')
  if (button) {
    wake()
    action(button.dataset.action)
  }
})
document.addEventListener('keydown', (e) => {
  if (popup.open || e.target.matches('input,textarea,select')) return
  if (e.key === 'ArrowLeft') jump(cursor - 1)
  if (e.key === 'ArrowRight') jump(cursor + 1)
  if (e.key === 'Escape') {
    document.body.classList.remove('focus')
    resetTransient()
    render()
  }
})
popup.addEventListener('click', (e) => {
  if (e.target === popup && e.clientX < popup.getBoundingClientRect().left)
    popup.close()
})
load(g)
