# Build your first chess coach

Follow a single game through the app. Keep the board and your editor open together. Each step ends with an experiment.

## 1. Represent a game as moves

Open **My Games → Import PGN**, choose the White perspective after pasting this game, then jump to the third half-move.

```pgn
1. f3 e5 2. g4 Qh4# 0-1
```

PGN stores a game in readable notation. Tempo stores the main line as coordinate moves. These are the same four half-moves in UCI notation.

```js
['f2f3', 'e7e5', 'g2g4', 'd8h4']
```

A **ply** is one player's move. Index 0 is the starting position. At index 3 White has played g4, and Black is about to move. A FEN string describes one position, including whose turn it is, castling rights and en passant information. For repetition, we also need earlier positions. That’s why `replay` in [web/engine.js](web/engine.js) replays the entire prefix.

After building, try this in a terminal inside the project.

```sh
node --input-type=module <<'JS'
import { replay, material } from './dist/engine.js'
const p = replay(['f2f3','e7e5','g2g4'])
console.log(p.fen(), p.turn(), material(p))
console.log(p.moves().filter(m => m.endsWith('#')))
JS
```

Predict the material score before running it. Both players still have every piece. The score is zero, yet the move list contains a mate in one. What changed when the f-pawn moved? Trace the diagonal from h4 through g3 and f2 to e1.

## 2. Keep rules separate from graphics

In [web/app.js](web/app.js), `drawBoard` maps square names to grid cells. When you turn the board around, it reverses the display order. The chess position is unchanged.

`attempt` filters chess.js legal moves by origin and destination. More than one legal move with the same endpoints usually means promotion, so we ask which piece to use. `play` applies the chosen move. `resultOf` checks for mate or a draw.

**Experiment** — Start a new game, select e2 and try e5. Trace why no worker message is needed for an illegal move. Next, flip the board and play e4. The first coordinate move should still be `e2e4`.

## 3. Understand the search before reading engine output

A material model adds up the pieces. In our example White has the same total as Black.

```text
M = 100 ΔP + 320 ΔN + 330 ΔB + 500 ΔR + 900 ΔQ
```

Here Δ means White’s count minus Black’s. A simple engine can search replies and evaluate only the leaves. Use +∞ for a White win, −∞ for a Black win, and 0 for a draw. A finite implementation can use very large values so quicker mates win tie-breaks.

At a White node take the **maximum** child value. At a Black node take the **minimum**. The recursion stops at a terminal position or depth limit. This is minimax. Stockfish uses a much more sophisticated selective search and a learned evaluation. The small fallback in `backup` gives you a two-ply example with material and center bonuses.

**Experiment** — Open **Engine Math → Minimax and alpha-beta pruning**. A has leaves 60 and 20. If the first reply to B scores 10, Black can force at most 10 there. White already has 20. You can ignore B’s other reply. Slide the value to 30. Now you need to inspect the second reply. Explain what happens at exactly 20 if you care about finding all tied moves.

## 4. Connect the search to the interface

The app loads Stockfish.js Lite as a Web Worker. WebAssembly runs compiled engine code in the worker while the main thread handles interaction. The two exchange Universal Chess Interface (UCI) strings. The sequence for the example is equivalent to the following.

```text
uci
setoption name MultiPV value 3
isready
position startpos moves f2f3 e7e5 g2g4
go depth 11
```

Wait for `uciok` and `readyok` at the corresponding stages. Each `info` message can contain a depth, candidate rank, score, visited node count and principal variation (PV). A PV is the line predicted after choosing that candidate. `bestmove` finishes the request. See `onmessage` in [web/engine.js](web/engine.js).

Scores from the worker are relative to the player to move. After g4, a mate for Black is negative on the White scale. A stored mate sentinel must never be interpreted as a literal centipawn count.

**Experiment** — Change `go depth 11` to `go depth 8`, rebuild, then import the example again. Compare the node counts in Engine Math. Scores can change with search depth and cached results. Time and node counts need not scale uniformly.

## 5. Convert engine scores into feedback

Read `assess`. Let B be the best score before a move and A the score after it, both from White's perspective. Let s = +1 for a White move and −1 for a Black move.

```text
loss = max(0, s × (B − A))
```

A White move from +80 to −40 costs 120 cp. A Black move from −80 to +40 costs the same. The other direction would be an improvement, so the result clamps to zero. We also assign zero loss to a move matching the first candidate because another search can revise the score.

Tempo uses its own cutoffs. A score drop of 120 cp is a mistake. In the example game, g4 permits forced mate, so the drop crosses the blunder threshold. `insight` reads the candidate reply and sees the checkmate marker. The feedback follows the actual line. It can still miss strategic ideas.

**Experiment** — Add a boundary case to [test/engine.test.js](test/engine.test.js) for exactly 100 cp from Black's point of view. Predict its grade before running `npm test`. Then change one threshold and see which tests catch it.

## 6. Build a review without losing the original game

`pump` queues each missing position. It compares the game and move prefix before attaching an asynchronous result. Otherwise a late reply could land on a different position after a takeback.

`chart` converts each White score x to a vertical coordinate with `50 − 48 tanh(x / 450)`. The middle is 50. Huge winning scores approach the top and huge losing scores approach the bottom. This curve is for display only. It is not a win probability.

`reviewView` shows the selected ply. **Retry move** creates a practice game with the prefix immediately before the chosen move. The reviewed original remains in My Games.

**Experiment** — Retry g4. Play e3 instead. Can Black still play Qh4 with check? Which pawn could now block the check? Check the actual legal moves before trusting your prediction.

## 7. Where to go next

Implement a three-ply version of the fallback. First count all visited nodes. Add alpha-beta pruning and compare the score and node count on a fixed list of positions. Both versions should agree on the minimax score at equal depth when they use identical rules and leaf evaluation. Tied best moves can differ.

Read [Stockfish's search and evaluation notes](https://official-stockfish.github.io/docs/stockfish-wiki/Advanced-topics.html) and [the explanation of its score scale](https://official-stockfish.github.io/docs/stockfish-wiki/Stockfish-FAQ.html) when you're ready to go beyond the teaching model.

