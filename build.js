// Recreate the static site from the checked-in source and pinned npm packages.
import { cpSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
cpSync('web', 'dist', { recursive: true })
const stockfish = 'stockfish/src/stockfish-17.1-lite-single-03e3232'
for (const [src, name] of [
  ['chess.js/dist/esm/chess.js', 'chess.js'],
  ['chess.js/LICENSE', 'chess-LICENSE.txt'],
  [
    '@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
    'dm.woff2',
  ],
  ['@fontsource-variable/dm-sans/LICENSE', 'font-LICENSE.txt'],
  [stockfish + '.js', stockfish.split('/').pop() + '.js'],
  [stockfish + '.wasm', stockfish.split('/').pop() + '.wasm'],
  ['stockfish/Copying.txt', 'stockfish-LICENSE.txt'],
  ['stockfish/AUTHORS', 'stockfish-authors.txt'],
])
  copyFileSync('node_modules/' + src, 'dist/' + name)
writeFileSync('dist/puzzles.json', gunzipSync(readFileSync('puzzles.json.gz')))
console.log('Tempo is ready in dist/')
