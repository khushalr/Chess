# Tempo

[Play in your browser](https://tempo-chess-david-71k.knowinghull8.chatgpt.site) · [Follow the build tutorial](BUILDING.md) · [License](LICENSE)

Tempo is a free chess training app. Play Coach David, ask for feedback when you want it, and analyze a game without an account. The coach is an independent, rule-based implementation. This project has no affiliation with Chess.com.

## Try it

- Choose White, Black or a random side and one of five bot strengths. The weaker levels mix engine candidates with other legal moves. They have no calibrated Elo.
- Switch move feedback, evaluation, best-move arrows and engine lines independently. Open Settings for legal destinations, ratings for both sides and optional voice. Ask for a hint before revealing the move.
- Review a finished game or open **My Games → Import PGN**. Select a point on the graph to compare the played move with the engine's line. Retry a mistake from the position before it. Export a game as PGN.
- Train with 10,000 tactics in four difficulty bands. Puzzles follow their supplied solution line and accept alternative immediate checkmates.
- Open **Engine Math** for candidate lines, material, centipawn loss, minimax, pruning and a small neural network exercise.

## Run locally

Use Node.js 20 or newer and npm. A clean setup downloads the full Stockfish npm distribution. Only the single-threaded Lite build ships to visitors.

```sh
git clone https://github.com/khushalr/Chess.git
cd Chess
npm ci
npm run build
npm test
npm start
```

Visit [localhost:8080](http://localhost:8080). Edit `web/`, rebuild, and refresh. The development server serves the flat `dist/` directory on loopback. To deploy, serve `dist/` over HTTPS, allow same-origin workers and WebAssembly, and use the MIME type `application/wasm`. No server-side chess service or API key is required.

## Read the code

| File | Responsibility |
| --- | --- |
| [web/app.js](web/app.js) | Board input, turns, bot strength, position queue, feedback, review, history and puzzles |
| [web/engine.js](web/engine.js) | UCI worker, score conversion, candidate lines, grades and two-ply fallback |
| [web/lessons.js](web/lessons.js) | Interactive math examples and the in-app walkthrough |
| [web/pieces.js](web/pieces.js) | Original SVG chess set |
| [build.js](build.js) | Copy source and licensed dependencies, decompress puzzle data |
| [test/engine.test.js](test/engine.test.js) | Rules, grade boundaries, engine packaging and every puzzle line |

## Limits and privacy

Stockfish 17.1 Lite searches to depth 11 with up to three candidates. Scores can change with depth. Grades use Tempo's own thresholds. If the worker fails, a labeled two-ply material and center evaluator takes over. There is no online matchmaking or cloud sync.

The current game, settings, solved puzzle IDs and last 24 archived games live in browser storage. Clearing site data removes them. Export games you care about. The PGN reader analyzes one standard starting-position main line of at most 500 half-moves. Browser speech, if turned on, may use a service supplied by the device. Use analysis for practice or completed games.

## Attribution

Tempo's original source and art are licensed under [GPL-3.0-only](LICENSE). Third-party components retain their respective terms.

- [Stockfish.js 17.1.0 corresponding source and build scripts](https://github.com/nmrugg/stockfish.js/tree/602fd7e1a571a2be71f242942db90483731f2a1f) by Nathan Rugg and contributors, based on [Stockfish](https://github.com/official-stockfish/Stockfish), GPLv3. The build copies the unmodified Lite single-thread JS and WASM plus license and author notices. The upstream README describes the Emscripten build and neural networks.
- [chess.js 1.4.0](https://github.com/jhlywa/chess.js) for rules and notation, BSD-2-Clause. [DM Sans](https://github.com/googlefonts/dm-fonts) under the SIL Open Font License. [Lucide](https://lucide.dev) icons with [notices](web/icons-LICENSE.txt).
- [Lichess puzzle database](https://database.lichess.org/#puzzles), CC0. The compressed subset stores ID, starting FEN, UCI moves, rating and themes. It comprises the first 10,000 valid lines in the sampled database with popularity at least 80 and at least 50 plays, sorted by rating. The first move sets up the position. The rest form the solution.

