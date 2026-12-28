import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Chess } from '../dist/chess.js'
import {
  replay,
  assess,
  analyze,
  notation,
  material,
  moveFrom,
  uci,
} from '../dist/engine.js'
const data = (score, move) => ({ lines: [{ score, pv: [move] }] })
const testMove = (color = 'w') => ({ color, from: 'a2', to: 'a3' })
test('legal moves and material', () => {
  const p = replay(['e2e4', 'd7d5', 'e4d5'])
  assert.equal(material(p), 100)
  assert.equal(p.turn(), 'b')
  assert.throws(() => replay(['e2e5']))
})
test('same 120 cp mistake from opposite sides', () => {
  assert.equal(assess(data(80), data(-40), testMove()).grade, 'Mistake')
  assert.equal(assess(data(-80), data(40), testMove('b')).loss, 120)
  assert.equal(assess(data(80), data(-40), testMove('b')).loss, 0)
})
test('boundary grades and search noise on best move', () => {
  const grades = [20, 21, 50, 51, 99, 100, 199, 200].map(
    (n) => assess(data(n), data(0), testMove()).grade,
  )
  assert.deepEqual(grades, [
    'Excellent',
    'Good',
    'Good',
    'Inaccuracy',
    'Inaccuracy',
    'Mistake',
    'Mistake',
    'Blunder',
  ])
  assert.equal(assess(data(150, 'a2a3'), data(-75), testMove()).loss, 0)
})
test('PGN, mate and terminal score', async () => {
  const p = new Chess()
  p.loadPgn('1. f3 e5 2. g4 Qh4# 0-1')
  const list = p.history({ verbose: true }).map(uci)
  assert.equal(replay(list).isCheckmate(), true)
  assert.equal((await analyze(list, p)).lines[0].score, -100000)
  assert.deepEqual(notation(new Chess().fen(), list), [
    'f3',
    'e5',
    'g4',
    'Qh4#',
  ])
})
test('repetition is preserved when replaying a game', async () => {
  const list = Array(2).fill(['g1f3', 'g8f6', 'f3g1', 'f6g8']).flat()
  const p = replay(list)
  assert.ok(p.isThreefoldRepetition())
  assert.equal((await analyze(list, p)).lines[0].score, 0)
})
test('promotion, castling and en passant', () => {
  const p = new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1')
  assert.equal(p.move(moveFrom('a7a8n')).promotion, 'n')
  assert.equal(
    replay(['e2e4', 'a7a6', 'e4e5', 'd7d5', 'e5d6']).get('d5'),
    undefined,
  )
  assert.equal(
    replay(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'e1g1']).get('f1')
      .type,
    'r',
  )
})
test('10,000 unique tactics with legal continuations', () => {
  const rows = JSON.parse(readFileSync('dist/puzzles.json'))
  assert.equal(new Set(rows.map((r) => r[0])).size, 10000)
  for (const [, fen, line] of rows) {
    const p = new Chess(fen),
      moves = line.split(' ')
    assert.equal(moves.length % 2, 0)
    for (const u of moves) p.move(moveFrom(u))
  }
})
test('the bundled engine is a valid WebAssembly module', () => {
  assert.ok(
    WebAssembly.validate(
      readFileSync('dist/stockfish-17.1-lite-single-03e3232.wasm'),
    ),
  )
})
