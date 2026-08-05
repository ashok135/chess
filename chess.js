/* ============================================================
   Chess Master – Full Chess Engine & UI
   ============================================================ */

'use strict';

// ─── PIECE DEFINITIONS ───────────────────────────────────────
const PIECES = {
  // white
  wK: { sym: '♔', color: 'w', type: 'K' },
  wQ: { sym: '♕', color: 'w', type: 'Q' },
  wR: { sym: '♖', color: 'w', type: 'R' },
  wB: { sym: '♗', color: 'w', type: 'B' },
  wN: { sym: '♘', color: 'w', type: 'N' },
  wP: { sym: '♙', color: 'w', type: 'P' },
  // black
  bK: { sym: '♚', color: 'b', type: 'K' },
  bQ: { sym: '♛', color: 'b', type: 'Q' },
  bR: { sym: '♜', color: 'b', type: 'R' },
  bB: { sym: '♝', color: 'b', type: 'B' },
  bN: { sym: '♞', color: 'b', type: 'N' },
  bP: { sym: '♟', color: 'b', type: 'P' },
};

const INITIAL_BOARD = [
  ['bR','bN','bB','bQ','bK','bB','bN','bR'],
  ['bP','bP','bP','bP','bP','bP','bP','bP'],
  [null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null],
  ['wP','wP','wP','wP','wP','wP','wP','wP'],
  ['wR','wN','wB','wQ','wK','wB','wN','wR'],
];

// ─── STATE ───────────────────────────────────────────────────
let board = [];
let currentTurn = 'w';
let selected = null;            // {row, col}
let validMoves = [];            // [{row, col, special}]
let lastMove = null;            // {from, to}
let flipped = false;
let moveHistory = [];
let capturedByWhite = [];
let capturedByBlack = [];
let castlingRights = { wK: true, wQ: true, bK: true, bQ: true };
let enPassantTarget = null;     // {row, col}
let promotionPending = null;    // {row, col, color}
let gameOver = false;
let scores = { w: 0, b: 0 };
let timers = { w: 600, b: 600 };
let timerInterval = null;
let checkSquare = null;

// ─── INIT ─────────────────────────────────────────────────────
function init() {
  board = INITIAL_BOARD.map(r => [...r]);
  currentTurn = 'w';
  selected = null;
  validMoves = [];
  lastMove = null;
  moveHistory = [];
  capturedByWhite = [];
  capturedByBlack = [];
  castlingRights = { wK: true, wQ: true, bK: true, bQ: true };
  enPassantTarget = null;
  promotionPending = null;
  gameOver = false;
  checkSquare = null;
  timers = { w: 600, b: 600 };
  stopTimer();
  startTimer();
  buildCoords();
  renderBoard();
  updateStatus('White\'s turn to move', '');
  updatePlayerCards();
  document.getElementById('move-history').innerHTML = '';
  document.getElementById('captured-by-white').innerHTML = '';
  document.getElementById('captured-by-black').innerHTML = '';
}

// ─── TIMER ────────────────────────────────────────────────────
function startTimer() {
  timerInterval = setInterval(() => {
    if (gameOver) return;
    timers[currentTurn]--;
    updateTimers();
    if (timers[currentTurn] <= 0) {
      stopTimer();
      const winner = currentTurn === 'w' ? 'Black' : 'White';
      endGame(`${winner} wins on time!`, currentTurn === 'w' ? 'b' : 'w');
    }
  }, 1000);
}
function stopTimer() { if (timerInterval) { clearInterval(timerInterval); timerInterval = null; } }
function updateTimers() {
  ['w','b'].forEach(c => {
    const secs = Math.max(0, timers[c]);
    const m = String(Math.floor(secs / 60)).padStart(2,'0');
    const s = String(secs % 60).padStart(2,'0');
    const el = document.getElementById(c === 'w' ? 'timer-white' : 'timer-black');
    el.textContent = `${m}:${s}`;
    el.classList.toggle('urgent', secs <= 30);
  });
}

// ─── COORDINATES ──────────────────────────────────────────────
const FILES = ['a','b','c','d','e','f','g','h'];
const RANKS = ['8','7','6','5','4','3','2','1'];

function buildCoords() {
  const fileOrder = flipped ? [...FILES].reverse() : FILES;
  const rankOrder = flipped ? [...RANKS].reverse() : RANKS;

  ['files-top','files-bottom'].forEach(id => {
    const el = document.getElementById(id);
    el.innerHTML = '';
    fileOrder.forEach(f => {
      const d = document.createElement('div');
      d.className = 'coord-cell'; d.textContent = f; el.appendChild(d);
    });
  });
  ['ranks-left','ranks-right'].forEach(id => {
    const el = document.getElementById(id);
    el.innerHTML = '';
    rankOrder.forEach(r => {
      const d = document.createElement('div');
      d.className = 'coord-cell'; d.textContent = r; el.appendChild(d);
    });
  });
}

// ─── RENDER BOARD ─────────────────────────────────────────────
function renderBoard() {
  const boardEl = document.getElementById('chess-board');
  boardEl.innerHTML = '';

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const vr = flipped ? 7 - r : r;
      const vc = flipped ? 7 - c : c;

      const sq = document.createElement('div');
      const isLight = (vr + vc) % 2 === 0;
      sq.className = `square ${isLight ? 'light' : 'dark'}`;
      sq.dataset.row = vr;
      sq.dataset.col = vc;
      sq.id = `sq-${vr}-${vc}`;

      // Last move highlight
      if (lastMove) {
        if ((lastMove.from.row===vr && lastMove.from.col===vc) ||
            (lastMove.to.row===vr && lastMove.to.col===vc)) {
          sq.classList.add('last-move');
        }
      }

      // Selected
      if (selected && selected.row === vr && selected.col === vc) {
        sq.classList.add('selected');
      }

      // Check highlight
      if (checkSquare && checkSquare.row===vr && checkSquare.col===vc) {
        sq.classList.add('check-highlight');
      }

      // Valid moves
      const move = validMoves.find(m => m.row === vr && m.col === vc);
      if (move) {
        const piece = board[vr][vc];
        if (piece && getPieceColor(piece) !== currentTurn) {
          const ring = document.createElement('div');
          ring.className = 'capture-ring';
          sq.appendChild(ring);
        } else {
          const dot = document.createElement('div');
          dot.className = 'move-dot';
          sq.appendChild(dot);
        }
      }

      // Piece
      const pieceKey = board[vr][vc];
      if (pieceKey) {
        const pieceEl = document.createElement('span');
        pieceEl.className = `piece ${getPieceColor(pieceKey) === 'w' ? 'white-piece' : 'black-piece'}`;
        pieceEl.textContent = PIECES[pieceKey].sym;
        sq.appendChild(pieceEl);
      }

      sq.addEventListener('click', () => onSquareClick(vr, vc));
      boardEl.appendChild(sq);
    }
  }
}

// ─── SQUARE CLICK ─────────────────────────────────────────────
function onSquareClick(row, col) {
  if (gameOver || promotionPending) return;

  const clickedPiece = board[row][col];

  // If already selected, try to move
  if (selected) {
    const move = validMoves.find(m => m.row === row && m.col === col);
    if (move) {
      executeMove(selected.row, selected.col, row, col, move.special);
      return;
    }
    // Reselect own piece
    if (clickedPiece && getPieceColor(clickedPiece) === currentTurn) {
      selected = { row, col };
      validMoves = getLegalMoves(row, col);
      renderBoard();
      return;
    }
    // Deselect
    selected = null;
    validMoves = [];
    renderBoard();
    return;
  }

  // Select own piece
  if (clickedPiece && getPieceColor(clickedPiece) === currentTurn) {
    selected = { row, col };
    validMoves = getLegalMoves(row, col);
    renderBoard();
  }
}

// ─── EXECUTE MOVE ────────────────────────────────────────────
function executeMove(fromRow, fromCol, toRow, toCol, special) {
  const piece = board[fromRow][fromCol];
  const captured = board[toRow][toCol];
  const prevBoard = board.map(r => [...r]);
  const prevCastling = { ...castlingRights };
  const prevEP = enPassantTarget;

  // Record for undo
  moveHistory.push({
    piece, fromRow, fromCol, toRow, toCol, special,
    captured, prevBoard, prevCastling, prevEP,
    prevCheck: checkSquare,
    capturedByWhite: [...capturedByWhite],
    capturedByBlack: [...capturedByBlack],
  });

  // Perform move
  board[toRow][toCol] = piece;
  board[fromRow][fromCol] = null;

  // Handle specials
  enPassantTarget = null;

  if (special === 'enpassant') {
    const epRow = fromRow; // same row as pawn
    board[epRow][toCol] = null;
    const epCap = currentTurn === 'w' ? 'bP' : 'wP';
    registerCapture(epCap);
  }

  if (special === 'castle-k') {
    board[fromRow][5] = board[fromRow][7];
    board[fromRow][7] = null;
  }
  if (special === 'castle-q') {
    board[fromRow][3] = board[fromRow][0];
    board[fromRow][0] = null;
  }

  // En passant target
  if (PIECES[piece].type === 'P' && Math.abs(toRow - fromRow) === 2) {
    enPassantTarget = { row: (fromRow + toRow) / 2, col: fromCol };
  }

  // Castling rights
  if (PIECES[piece].type === 'K') {
    if (currentTurn === 'w') { castlingRights.wK = false; castlingRights.wQ = false; }
    else { castlingRights.bK = false; castlingRights.bQ = false; }
  }
  if (PIECES[piece].type === 'R') {
    if (fromRow === 7 && fromCol === 0) castlingRights.wQ = false;
    if (fromRow === 7 && fromCol === 7) castlingRights.wK = false;
    if (fromRow === 0 && fromCol === 0) castlingRights.bQ = false;
    if (fromRow === 0 && fromCol === 7) castlingRights.bK = false;
  }

  // Capture
  if (captured) registerCapture(captured);

  // Promotion
  if (PIECES[piece].type === 'P' && (toRow === 0 || toRow === 7)) {
    promotionPending = { row: toRow, col: toCol, color: currentTurn };
    lastMove = { from: {row:fromRow,col:fromCol}, to: {row:toRow,col:toCol} };
    selected = null; validMoves = [];
    renderBoard();
    showPromotionModal();
    return;
  }

  finishTurn(fromRow, fromCol, toRow, toCol);
}

function finishTurn(fromRow, fromCol, toRow, toCol) {
  lastMove = { from: {row:fromRow,col:fromCol}, to: {row:toRow,col:toCol} };
  selected = null; validMoves = [];
  currentTurn = currentTurn === 'w' ? 'b' : 'w';

  // Check detection
  checkSquare = null;
  const kPos = findKing(currentTurn);
  if (kPos && isSquareAttacked(kPos.row, kPos.col, currentTurn === 'w' ? 'b' : 'w')) {
    checkSquare = kPos;
  }

  updateMoveHistoryUI();
  updateCapturedUI();
  updatePlayerCards();

  // Check for checkmate / stalemate
  if (!hasLegalMoves(currentTurn)) {
    if (checkSquare) {
      const winner = currentTurn === 'w' ? 'Black' : 'White';
      endGame(`Checkmate! ${winner} wins!`, currentTurn === 'w' ? 'b' : 'w');
    } else {
      endGame("Stalemate! It's a draw.", null);
    }
    return;
  }

  const turnName = currentTurn === 'w' ? 'White' : 'Black';
  const statusClass = checkSquare ? 'check' : '';
  updateStatus(
    checkSquare ? `${turnName} is in Check!` : `${turnName}'s turn`,
    statusClass
  );
  renderBoard();
}

// ─── CAPTURES ────────────────────────────────────────────────
function registerCapture(pieceKey) {
  if (currentTurn === 'w') capturedByWhite.push(pieceKey);
  else capturedByBlack.push(pieceKey);
}

function updateCapturedUI() {
  const wEl = document.getElementById('captured-by-white');
  const bEl = document.getElementById('captured-by-black');
  wEl.innerHTML = capturedByWhite.map(p => `<span title="${p}">${PIECES[p].sym}</span>`).join('');
  bEl.innerHTML = capturedByBlack.map(p => `<span title="${p}">${PIECES[p].sym}</span>`).join('');
}

// ─── MOVE HISTORY UI ─────────────────────────────────────────
function updateMoveHistoryUI() {
  const el = document.getElementById('move-history');
  el.innerHTML = '';
  const entries = [];
  for (let i = 0; i < moveHistory.length; i += 2) {
    const wMove = moveHistory[i];
    const bMove = moveHistory[i + 1];
    const div = document.createElement('div');
    div.className = `move-entry${(i === moveHistory.length - 2 || i === moveHistory.length - 1) ? ' latest' : ''}`;
    const num = Math.floor(i / 2) + 1;
    div.innerHTML = `<span class="move-num">${num}.</span>
      <span class="move-white">${formatMove(wMove)}</span>
      <span class="move-black">${bMove ? formatMove(bMove) : ''}</span>`;
    el.appendChild(div);
  }
  el.scrollTop = el.scrollHeight;
}

function formatMove(h) {
  if (!h) return '';
  const files = 'abcdefgh';
  const ranks = '87654321';
  const pType = PIECES[h.piece].type;
  const prefix = pType === 'P' ? '' : pType;
  const from = files[h.fromCol] + ranks[h.fromRow];
  const to = files[h.toCol] + ranks[h.toRow];
  const cap = h.captured ? 'x' : '';
  return `${prefix}${from}${cap}${to}`;
}

// ─── PLAYER CARD HIGHLIGHT ────────────────────────────────────
function updatePlayerCards() {
  document.getElementById('player-white').classList.toggle('active', currentTurn === 'w');
  document.getElementById('player-black').classList.toggle('active', currentTurn === 'b');
}

// ─── LEGAL MOVES ─────────────────────────────────────────────
function getLegalMoves(row, col) {
  const piece = board[row][col];
  if (!piece) return [];
  const raw = getRawMoves(row, col, board, castlingRights, enPassantTarget);
  // Filter moves that leave own king in check
  return raw.filter(m => {
    const testBoard = board.map(r => [...r]);
    applyMoveToBoard(testBoard, row, col, m.row, m.col, m.special);
    const kPos = findKingOnBoard(testBoard, getPieceColor(piece));
    if (!kPos) return false;
    return !isSquareAttackedOnBoard(testBoard, kPos.row, kPos.col, getPieceColor(piece) === 'w' ? 'b' : 'w');
  });
}

function hasLegalMoves(color) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] && getPieceColor(board[r][c]) === color) {
        if (getLegalMoves(r, c).length > 0) return true;
      }
    }
  }
  return false;
}

function applyMoveToBoard(b, fr, fc, tr, tc, special) {
  const piece = b[fr][fc];
  b[tr][tc] = piece;
  b[fr][fc] = null;
  if (special === 'enpassant') { b[fr][tc] = null; }
  if (special === 'castle-k') { b[fr][5] = b[fr][7]; b[fr][7] = null; }
  if (special === 'castle-q') { b[fr][3] = b[fr][0]; b[fr][0] = null; }
}

// ─── RAW MOVE GENERATION ─────────────────────────────────────
function getRawMoves(row, col, b, cr, ep) {
  const piece = b[row][col];
  if (!piece) return [];
  const { color, type } = PIECES[piece];
  const moves = [];

  const add = (r, c, special) => {
    if (r < 0 || r > 7 || c < 0 || c > 7) return false;
    const target = b[r][c];
    if (target && getPieceColor(target) === color) return false;
    moves.push({ row: r, col: c, special: special || null });
    return !target; // can continue sliding if empty
  };

  const slide = (dirs) => {
    dirs.forEach(([dr, dc]) => {
      let r = row + dr, c = col + dc;
      while (r >= 0 && r < 8 && c >= 0 && c < 8) {
        if (!add(r, c)) break;
        r += dr; c += dc;
      }
    });
  };

  switch (type) {
    case 'P': {
      const dir = color === 'w' ? -1 : 1;
      const startRow = color === 'w' ? 6 : 1;
      // Forward
      if (!b[row + dir]?.[col]) {
        moves.push({ row: row + dir, col, special: null });
        if (row === startRow && !b[row + 2 * dir]?.[col]) {
          moves.push({ row: row + 2 * dir, col, special: 'double-push' });
        }
      }
      // Captures
      [-1, 1].forEach(dc => {
        const nr = row + dir, nc = col + dc;
        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          if (b[nr][nc] && getPieceColor(b[nr][nc]) !== color) {
            moves.push({ row: nr, col: nc, special: null });
          }
          // En passant
          if (ep && ep.row === nr && ep.col === nc) {
            moves.push({ row: nr, col: nc, special: 'enpassant' });
          }
        }
      });
      break;
    }
    case 'N':
      [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]].forEach(([dr,dc]) => add(row+dr, col+dc));
      break;
    case 'B': slide([[-1,-1],[-1,1],[1,-1],[1,1]]); break;
    case 'R': slide([[-1,0],[1,0],[0,-1],[0,1]]); break;
    case 'Q': slide([[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]]); break;
    case 'K': {
      [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]].forEach(([dr,dc]) => add(row+dr, col+dc));
      // Castling
      if (color === 'w' && row === 7 && col === 4) {
        if (cr.wK && !b[7][5] && !b[7][6] && b[7][7] === 'wR') {
          if (!isSquareAttackedOnBoard(b,7,4,'b') && !isSquareAttackedOnBoard(b,7,5,'b') && !isSquareAttackedOnBoard(b,7,6,'b'))
            moves.push({ row:7, col:6, special:'castle-k' });
        }
        if (cr.wQ && !b[7][3] && !b[7][2] && !b[7][1] && b[7][0] === 'wR') {
          if (!isSquareAttackedOnBoard(b,7,4,'b') && !isSquareAttackedOnBoard(b,7,3,'b') && !isSquareAttackedOnBoard(b,7,2,'b'))
            moves.push({ row:7, col:2, special:'castle-q' });
        }
      }
      if (color === 'b' && row === 0 && col === 4) {
        if (cr.bK && !b[0][5] && !b[0][6] && b[0][7] === 'bR') {
          if (!isSquareAttackedOnBoard(b,0,4,'w') && !isSquareAttackedOnBoard(b,0,5,'w') && !isSquareAttackedOnBoard(b,0,6,'w'))
            moves.push({ row:0, col:6, special:'castle-k' });
        }
        if (cr.bQ && !b[0][3] && !b[0][2] && !b[0][1] && b[0][0] === 'bR') {
          if (!isSquareAttackedOnBoard(b,0,4,'w') && !isSquareAttackedOnBoard(b,0,3,'w') && !isSquareAttackedOnBoard(b,0,2,'w'))
            moves.push({ row:0, col:2, special:'castle-q' });
        }
      }
      break;
    }
  }
  return moves;
}

// ─── ATTACK DETECTION ─────────────────────────────────────────
function isSquareAttacked(row, col, byColor) {
  return isSquareAttackedOnBoard(board, row, col, byColor);
}

function isSquareAttackedOnBoard(b, row, col, byColor) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p || getPieceColor(p) !== byColor) continue;
      const raw = getRawMoves(r, c, b, { wK:false,wQ:false,bK:false,bQ:false }, null);
      if (raw.some(m => m.row === row && m.col === col)) return true;
    }
  }
  return false;
}

function findKing(color) { return findKingOnBoard(board, color); }
function findKingOnBoard(b, color) {
  const key = color + 'K';
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (b[r][c] === key) return { row:r, col:c };
  return null;
}

function getPieceColor(key) { return key ? key[0] : null; }

// ─── PROMOTION ────────────────────────────────────────────────
function showPromotionModal() {
  const overlay = document.getElementById('promo-overlay');
  const choices = document.getElementById('promo-choices');
  choices.innerHTML = '';
  const color = promotionPending.color;
  const pieces = color === 'w'
    ? [['wQ','♕'],['wR','♖'],['wB','♗'],['wN','♘']]
    : [['bQ','♛'],['bR','♜'],['bB','♝'],['bN','♞']];
  pieces.forEach(([key, sym]) => {
    const btn = document.createElement('button');
    btn.className = `promo-btn ${color === 'b' ? 'black-promo' : ''}`;
    btn.textContent = sym;
    btn.title = key;
    btn.addEventListener('click', () => {
      board[promotionPending.row][promotionPending.col] = key;
      overlay.classList.add('hidden');
      const h = moveHistory[moveHistory.length - 1];
      finishTurn(h.fromRow, h.fromCol, promotionPending.row, promotionPending.col);
      promotionPending = null;
    });
    choices.appendChild(btn);
  });
  overlay.classList.remove('hidden');
}

// ─── UNDO ─────────────────────────────────────────────────────
function undoMove() {
  if (moveHistory.length === 0 || gameOver) return;
  const h = moveHistory.pop();
  board = h.prevBoard.map(r => [...r]);
  castlingRights = { ...h.prevCastling };
  enPassantTarget = h.prevEP;
  checkSquare = h.prevCheck;
  capturedByWhite = [...h.capturedByWhite];
  capturedByBlack = [...h.capturedByBlack];
  currentTurn = getPieceColor(h.piece);
  lastMove = moveHistory.length > 0
    ? { from: {row:moveHistory[moveHistory.length-1].fromRow, col:moveHistory[moveHistory.length-1].fromCol},
        to:   {row:moveHistory[moveHistory.length-1].toRow,   col:moveHistory[moveHistory.length-1].toCol} }
    : null;
  selected = null; validMoves = [];
  updatePlayerCards();
  updateMoveHistoryUI();
  updateCapturedUI();
  updateStatus(`${currentTurn === 'w' ? 'White' : 'Black'}'s turn`, '');
  renderBoard();
}

// ─── STATUS BAR ───────────────────────────────────────────────
function updateStatus(text, cls) {
  const bar = document.getElementById('status-bar');
  const txt = document.getElementById('status-text');
  bar.className = `status-bar ${cls}`;
  txt.textContent = text;
}

// ─── GAME OVER ────────────────────────────────────────────────
function endGame(message, winnerColor) {
  gameOver = true;
  stopTimer();
  if (winnerColor) scores[winnerColor]++;
  document.getElementById('score-white').textContent = scores.w;
  document.getElementById('score-black').textContent = scores.b;

  const icons = { w: '♔', b: '♚', null: '½' };
  document.getElementById('modal-icon').textContent = icons[winnerColor] || '½';
  document.getElementById('modal-title').textContent =
    winnerColor ? (winnerColor === 'w' ? 'White Wins!' : 'Black Wins!') : 'Draw!';
  document.getElementById('modal-message').textContent = message;
  document.getElementById('modal-overlay').classList.remove('hidden');
  updateStatus(message, 'checkmate');
}

// ─── BUTTONS ─────────────────────────────────────────────────
function bindButtons() {
  ['btn-new','btn-new2'].forEach(id => document.getElementById(id)?.addEventListener('click', () => {
    document.getElementById('modal-overlay').classList.add('hidden');
    init();
  }));
  ['btn-undo','btn-undo2'].forEach(id => document.getElementById(id)?.addEventListener('click', undoMove));
  ['btn-flip','btn-flip2'].forEach(id => document.getElementById(id)?.addEventListener('click', () => {
    flipped = !flipped; buildCoords(); renderBoard();
  }));
  document.getElementById('modal-new-game')?.addEventListener('click', () => {
    document.getElementById('modal-overlay').classList.add('hidden');
    init();
  });
  document.getElementById('modal-close')?.addEventListener('click', () => {
    document.getElementById('modal-overlay').classList.add('hidden');
  });
}

// ─── BOOT ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  bindButtons();
  init();
});
