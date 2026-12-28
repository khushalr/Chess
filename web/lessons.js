import { label, material, sign } from './engine.js'
export function mathView(p, data, variations, nav, a) {
  const side = p.turn() === 'w' ? 'White' : 'Black',
    max = p.turn() === 'w',
    m = material(p)
  return `<div class="scroll"><div class="row"><h2>${side} to move</h2>${nav}</div>
 <div class="box"><div class="row"><span class="small">${data?.local ? 'Basic engine' : data?.depth === 0 ? 'Game over' : 'Stockfish 17.1 Lite'}</span><b class="accent">${data ? label(data.lines[0].score) : '…'}</b></div>
 ${variations}
 <div class="small">${data ? 'Depth ' + data.depth + ' · ' + data.nodes.toLocaleString() + ' nodes searched' : 'Evaluating position…'}</div></div>
 <p>Positive favors White. Negative favors Black. ${data?.depth ? side + ' wants the ' + (max ? 'highest' : 'lowest') + ' score. Tap a line to see its first move.' : 'A mate score outranks any material gain.'}</p>
 ${
   a
     ? `<div class="box"><h3>Last move · ${a.grade}</h3><p>${Math.max(Math.abs(a.expected), Math.abs(a.actual)) > 90000 ? 'M indicates a forced mate. The number is the moves to mate in the engine’s line.' : a.match ? 'The move matched the first choice, so we assign zero loss. The next search can revise the score.' : 'Subtract in the mover’s favor and clamp at zero. For ' + (max ? 'Black' : 'White') + ', that gives'}</p>
 ${Math.max(Math.abs(a.expected), Math.abs(a.actual)) < 90000 && !a.match ? `<div class="formula">max(0, ${max ? a.actual : a.expected} − (${max ? a.expected : a.actual})) = ${a.loss} cp</div>` : ''}</div>`
     : ''
 }
 <details open><summary>1. What does +0.50 mean?</summary>
 <p>Here’s a simple model. Count each side’s pawns at 100, knights at 320, bishops at 330, rooks at 500 and queens at 900. Subtract Black’s total from White’s.</p>
 <div class="formula">M = Σ vᵢ (wᵢ − bᵢ) = ${m} cp</div>
 <p>Here wᵢ and bᵢ count pieces of type i. The traditional scale has 100 centipawns (cp) per pawn. A +0.50 score is +50 cp. Stockfish uses a normalized advantage scale that also reflects position. Equal material can hide a forced mate.</p></details>
 <details><summary>2. Minimax and alpha-beta pruning</summary>
 <p>Try this small teaching tree. White chooses A or B. Black gets two replies to each. The leaves show scores for White in cp. Which branch would you choose against the best defense?</p>
 <div class="tree"><div><b id="branchA">A · +20</b><span>+60</span><span>+20</span></div><div><b id="branchB">B · −10</b><span id="leaf">−10</span><span id="prune" class="pruned">+80</span></div></div>
 <label for="reply">First reply to B</label><input type="range" min="-60" max="120" value="-10" step="5" id="reply">
 <div id="answer" class="formula">max(min(60, 20), min(−10, 80)) = 20</div>
 <p id="explain">A guarantees 20. Black can hold B to −10 or less, so White can skip the second reply to B. This is an alpha-beta cutoff.</p>
 <p>At a White node, α is a lower bound White can already secure. At a Black node, β is an upper bound Black can enforce. Once β ≤ α, further search there cannot improve the choice. Move the slider above 20 and see why the second reply matters again.</p>
 </details>
 <details><summary>3. Why search only a few moves?</summary><p>One ply is one side’s move. The current board has ${p.moves().length} legal moves. If every position had 30 choices, a full tree at depth 6 would contain 30⁶ = 729,000,000 leaves.</p><p>Engines search increasingly deep, try promising moves first and store results for repeated positions in a transposition table. Their reported depth can include longer tactical lines and shorter quiet lines. Node counts include revisits.</p></details>
 <details><summary>4. How a neural network evaluates</summary><p>Imagine one neuron. Let x₁ be a knight on an outpost and x₂ a pinned knight. Each feature is 0 or 1. Try changing the features.</p>
 <div class="inline"><label><input type="checkbox" id="outpost" checked> Outpost</label><label><input type="checkbox" id="pinned"> Pinned</label></div>
 <div class="formula" id="neuron">max(0, 5 × 1 − 4 × 0 − 1) = 4</div>
 <p>The weights 5 and −4 and bias −1 are made up for this example. The maximum with zero is a ReLU activation. Stockfish uses a trained efficiently updatable neural network (NNUE). It can update sums for pieces that changed squares, then combine many features to evaluate a leaf. Search compares those evaluations.</p></details>
 <p><a href="https://official-stockfish.github.io/docs/stockfish-wiki/Advanced-topics.html" target="_blank" rel="noopener">Read the Stockfish engine notes</a></p>
 <button class="textbutton" data-action="learn">How Tempo was built</button></div>`
}
document.addEventListener('input', (e) => {
  const $ = (id) => document.getElementById(id)
  if (e.target.id === 'reply') {
    const x = +e.target.value,
      y = Math.min(x, 80)
    $('branchB').textContent = 'B · ' + y
    $('leaf').textContent = x
    $('prune').classList.toggle('pruned', x <= 20)
    $('answer').textContent =
      `max(min(60, 20), min(${x}, 80)) = ${Math.max(20, y)}`
    $('explain').textContent =
      x <= 20
        ? `A guarantees 20. Black can hold B to ${x} or less. Prune the second reply without changing the root value.`
        : `B might beat A, so check the second reply. Black chooses the smaller score, ${y}. White chooses B.`
  }
  if (['outpost', 'pinned'].includes(e.target.id)) {
    const x = +$('outpost').checked,
      y = +$('pinned').checked
    $('neuron').textContent =
      `max(0, 5 × ${x} − 4 × ${y} − 1) = ${Math.max(0, 5 * x - 4 * y - 1)}`
  }
})
export const walkthrough = `<p>Follow one move through the code. Start a game, play e4, then open Engine Math to compare the replies.</p>
 <details open><summary>1. Turn a gesture into a move</summary>
 <p>Look in <code>app.js</code> for <code>attempt</code>. Each square carries a name like e2. A tap or drag supplies a start and destination. We ask chess.js for legal moves from e2, then keep the ones that end on e4.</p>
 <pre>const board = new Chess()
const move = board.move({ from: 'e2', to: 'e4' })
console.log(move.san)  // e4
console.log(board.turn())  // b</pre>
 <p>Try e2 to e5. The rules reject it before the engine runs. The game saves e2e4 in a list so we can reconstruct positions and undo moves.</p></details>
 <details><summary>2. Ask the engine for candidates</summary>
 <p>In <code>engine.js</code>, a Web Worker runs Stockfish in WebAssembly while the page stays interactive. It uses the Universal Chess Interface, a text protocol. After initialization we request three lines and send the position.</p>
 <pre>setoption name MultiPV value 3
position startpos moves e2e4
go depth 11</pre>
 <p>Look at <code>onmessage</code>. Stockfish reports scores for the side to move. After e4 that’s Black, so multiply by −1 to show every score from White’s viewpoint. A principal variation is one predicted sequence of moves.</p></details>
 <details><summary>3. Turn scores into coaching</summary>
 <p>Open <code>assess</code> in engine.js. If White had +80 cp and now has −40 cp, the loss is 120 cp. For Black the subtraction reverses. The function grades that loss, and <code>insight</code> in app.js checks actual replies for captures, threats and checks.</p>
 <p>Try changing the 100 cp threshold to 130. What happens to that example? Run the tests and update only the expectations that your new rule changes.</p></details>
 <details><summary>4. Rebuild an entire game</summary><p><code>pump</code> evaluates missing positions in order. Each result is tied to its game and move prefix. Splitting a line at move 12 discards scores that belong to later positions. <code>reviewView</code> uses the saved scores to grade moves and chart the game.</p><p>Plotting 50 − 48 tanh(score / 450) limits huge swings to the chart height. Replace 450 with 200 to magnify small changes.</p></details>
 <details><summary>5. Run it yourself</summary><pre>git clone https://github.com/khushalr/Chess.git
cd Chess
npm ci
npm run build
npm test
npm start</pre><p>Visit <code>http://localhost:8080</code>. For a first change, edit the board colors in style.css and reload. Next, add your own grading test.</p></details>
 <p><a href="https://github.com/khushalr/Chess" target="_blank" rel="noopener">Open the source and build guide</a></p>`
