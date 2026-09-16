/**
 * 国际象棋规则引擎
 *
 * 棋盘用长度 64 的一维数组表示，索引 0 = a1，索引 63 = h8
 *   索引 i -> file = i % 8 (a..h)，rank = (i / 8) | 0 (0..7 对应 1..8 线)
 * 棋子用字符表示：大写为白方，小写为黑方
 *   P/p 兵  N/n 马  B/b 象  R/r 车  Q/q 后  K/k 王
 */

export const START_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const FILES = 'abcdefgh';

/* ------------------------------ 基础工具 ------------------------------ */

export function fileOf(i) {
  return i & 7;
}

export function rankOf(i) {
  return i >> 3;
}

export function sq(f, r) {
  return r * 8 + f;
}

export function onBoard(f, r) {
  return f >= 0 && f < 8 && r >= 0 && r < 8;
}

export function colorOf(p) {
  return p === p.toUpperCase() ? 'w' : 'b';
}

export function typeOf(p) {
  return p.toLowerCase();
}

export function squareName(i) {
  return FILES[fileOf(i)] + (rankOf(i) + 1);
}

export function squareIndex(name) {
  return sq(FILES.indexOf(name[0]), Number(name[1]) - 1);
}

export function opposite(color) {
  return color === 'w' ? 'b' : 'w';
}

/* ------------------------------ 局面构造 ------------------------------ */

export function createState(fen) {
  const parts = String(fen || START_FEN).trim().split(/\s+/);
  const board = new Array(64).fill('');
  const rows = (parts[0] || '').split('/');
  for (let r = 0; r < 8; r++) {
    const row = rows[r] || '';
    const rank = 7 - r; // FEN 从 8 线开始写
    let f = 0;
    for (let k = 0; k < row.length; k++) {
      const ch = row[k];
      if (ch >= '1' && ch <= '8') {
        f += Number(ch);
      } else {
        board[sq(f, rank)] = ch;
        f += 1;
      }
    }
  }
  const castling = { K: false, Q: false, k: false, q: false };
  const cs = parts[2] || '';
  for (let k = 0; k < cs.length; k++) {
    if (cs[k] in castling) castling[cs[k]] = true;
  }
  return {
    board,
    turn: parts[1] === 'b' ? 'b' : 'w',
    castling,
    ep: parts[3] && parts[3] !== '-' ? squareIndex(parts[3]) : -1,
    half: Number(parts[4] || 0),
    full: Number(parts[5] || 1),
  };
}

export function cloneState(s) {
  return {
    board: s.board.slice(),
    turn: s.turn,
    castling: { K: s.castling.K, Q: s.castling.Q, k: s.castling.k, q: s.castling.q },
    ep: s.ep,
    half: s.half,
    full: s.full,
  };
}

export function stateToFen(s) {
  let out = '';
  for (let r = 7; r >= 0; r--) {
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = s.board[sq(f, r)];
      if (!p) {
        empty += 1;
      } else {
        if (empty) {
          out += empty;
          empty = 0;
        }
        out += p;
      }
    }
    if (empty) out += empty;
    if (r > 0) out += '/';
  }
  let cs = '';
  ['K', 'Q', 'k', 'q'].forEach((k) => {
    if (s.castling[k]) cs += k;
  });
  return `${out} ${s.turn} ${cs || '-'} ${s.ep >= 0 ? squareName(s.ep) : '-'} ${s.half} ${s.full}`;
}

export function positionKey(s) {
  let cs = '';
  ['K', 'Q', 'k', 'q'].forEach((k) => {
    if (s.castling[k]) cs += k;
  });
  return `${s.board.join('')}${s.turn}${cs}${s.ep}`;
}

/* ------------------------------ 攻击判定 ------------------------------ */

const KNIGHT_DELTAS = [
  [1, 2], [2, 1], [2, -1], [1, -2],
  [-1, -2], [-2, -1], [-2, 1], [-1, 2],
];
const BISHOP_DELTAS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ROOK_DELTAS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const KING_DELTAS = BISHOP_DELTAS.concat(ROOK_DELTAS);

export function kingSquare(board, color) {
  const target = color === 'w' ? 'K' : 'k';
  for (let i = 0; i < 64; i++) {
    if (board[i] === target) return i;
  }
  return -1;
}

/** 判断 sq 是否被 byColor 方攻击 */
export function isAttacked(board, index, byColor) {
  const f = fileOf(index);
  const r = rankOf(index);
  const upper = byColor === 'w';

  // 兵：白兵从下方斜攻，黑兵从上方斜攻
  const pawnRank = upper ? r - 1 : r + 1;
  if (pawnRank >= 0 && pawnRank < 8) {
    const pawn = upper ? 'P' : 'p';
    if (f > 0 && board[sq(f - 1, pawnRank)] === pawn) return true;
    if (f < 7 && board[sq(f + 1, pawnRank)] === pawn) return true;
  }

  // 马
  const knight = upper ? 'N' : 'n';
  for (let k = 0; k < 8; k++) {
    const nf = f + KNIGHT_DELTAS[k][0];
    const nr = r + KNIGHT_DELTAS[k][1];
    if (onBoard(nf, nr) && board[sq(nf, nr)] === knight) return true;
  }

  // 王
  const king = upper ? 'K' : 'k';
  for (let k = 0; k < 8; k++) {
    const nf = f + KING_DELTAS[k][0];
    const nr = r + KING_DELTAS[k][1];
    if (onBoard(nf, nr) && board[sq(nf, nr)] === king) return true;
  }

  // 车 / 后（直线）
  const straight = upper ? 'RQ' : 'rq';
  for (let k = 0; k < 4; k++) {
    const df = ROOK_DELTAS[k][0];
    const dr = ROOK_DELTAS[k][1];
    let nf = f + df;
    let nr = r + dr;
    while (onBoard(nf, nr)) {
      const p = board[sq(nf, nr)];
      if (p) {
        if (straight.indexOf(p) >= 0) return true;
        break;
      }
      nf += df;
      nr += dr;
    }
  }

  // 象 / 后（斜线）
  const diag = upper ? 'BQ' : 'bq';
  for (let k = 0; k < 4; k++) {
    const df = BISHOP_DELTAS[k][0];
    const dr = BISHOP_DELTAS[k][1];
    let nf = f + df;
    let nr = r + dr;
    while (onBoard(nf, nr)) {
      const p = board[sq(nf, nr)];
      if (p) {
        if (diag.indexOf(p) >= 0) return true;
        break;
      }
      nf += df;
      nr += dr;
    }
  }

  return false;
}

export function isInCheck(state, color) {
  const k = kingSquare(state.board, color);
  if (k < 0) return false;
  return isAttacked(state.board, k, opposite(color));
}

/* ------------------------------ 走子生成 ------------------------------ */

function makeMove(from, to, piece, captured, extra) {
  const m = {
    from,
    to,
    piece,
    captured: captured || '',
    capturedSq: -1,
    promotion: '',
    castle: '',
    doublePush: false,
  };
  if (extra) Object.assign(m, extra);
  return m;
}

/** 生成伪合法走子（不检查是否自将） */
function generatePseudoMoves(state, onlyFrom) {
  const moves = [];
  const board = state.board;
  const turn = state.turn;
  const upper = turn === 'w';

  for (let i = 0; i < 64; i++) {
    const piece = board[i];
    if (!piece || colorOf(piece) !== turn) continue;
    if (onlyFrom !== undefined && onlyFrom >= 0 && i !== onlyFrom) continue;

    const f = fileOf(i);
    const r = rankOf(i);
    const type = typeOf(piece);

    if (type === 'p') {
      const dir = upper ? 1 : -1;
      const startRank = upper ? 1 : 6;
      const lastRank = upper ? 7 : 0;
      const oneR = r + dir;

      if (onBoard(f, oneR) && !board[sq(f, oneR)]) {
        if (oneR === lastRank) {
          ['q', 'r', 'b', 'n'].forEach((pr) => {
            moves.push(makeMove(i, sq(f, oneR), piece, '', { promotion: pr }));
          });
        } else {
          moves.push(makeMove(i, sq(f, oneR), piece, ''));
          if (r === startRank) {
            const twoR = r + dir * 2;
            if (!board[sq(f, twoR)]) {
              moves.push(
                makeMove(i, sq(f, twoR), piece, '', { doublePush: true }),
              );
            }
          }
        }
      }
      for (let d = -1; d <= 1; d += 2) {
        const nf = f + d;
        if (!onBoard(nf, oneR)) continue;
        const t = sq(nf, oneR);
        const target = board[t];
        if (target && colorOf(target) !== turn) {
          if (oneR === lastRank) {
            ['q', 'r', 'b', 'n'].forEach((pr) => {
              moves.push(makeMove(i, t, piece, target, { promotion: pr }));
            });
          } else {
            moves.push(makeMove(i, t, piece, target));
          }
        } else if (!target && t === state.ep) {
          moves.push(
            makeMove(i, t, piece, upper ? 'p' : 'P', {
              capturedSq: sq(nf, r),
            }),
          );
        }
      }
      continue;
    }

    if (type === 'n' || type === 'k') {
      const deltas = type === 'n' ? KNIGHT_DELTAS : KING_DELTAS;
      for (let k = 0; k < deltas.length; k++) {
        const nf = f + deltas[k][0];
        const nr = r + deltas[k][1];
        if (!onBoard(nf, nr)) continue;
        const t = sq(nf, nr);
        const target = board[t];
        if (target && colorOf(target) === turn) continue;
        moves.push(makeMove(i, t, piece, target));
      }
      continue;
    }

    const deltas =
      type === 'b' ? BISHOP_DELTAS : type === 'r' ? ROOK_DELTAS : KING_DELTAS;
    for (let k = 0; k < deltas.length; k++) {
      const df = deltas[k][0];
      const dr = deltas[k][1];
      let nf = f + df;
      let nr = r + dr;
      while (onBoard(nf, nr)) {
        const t = sq(nf, nr);
        const target = board[t];
        if (target) {
          if (colorOf(target) !== turn) moves.push(makeMove(i, t, piece, target));
          break;
        }
        moves.push(makeMove(i, t, piece, ''));
        nf += df;
        nr += dr;
      }
    }
  }

  // 王车易位
  const c = state.castling;
  const kingHome = upper ? 4 : 60;
  if (onlyFrom !== undefined && onlyFrom >= 0 && onlyFrom !== kingHome) {
    return moves;
  }
  if (turn === 'w') {
    if (c.K && board[4] === 'K' && board[7] === 'R' && !board[5] && !board[6]) {
      if (
        !isAttacked(board, 4, 'b') &&
        !isAttacked(board, 5, 'b') &&
        !isAttacked(board, 6, 'b')
      ) {
        moves.push(makeMove(4, 6, 'K', '', { castle: 'K' }));
      }
    }
    if (c.Q && board[4] === 'K' && board[0] === 'R' && !board[1] && !board[2] && !board[3]) {
      if (
        !isAttacked(board, 4, 'b') &&
        !isAttacked(board, 3, 'b') &&
        !isAttacked(board, 2, 'b')
      ) {
        moves.push(makeMove(4, 2, 'K', '', { castle: 'Q' }));
      }
    }
  } else {
    if (c.k && board[60] === 'k' && board[63] === 'r' && !board[61] && !board[62]) {
      if (
        !isAttacked(board, 60, 'w') &&
        !isAttacked(board, 61, 'w') &&
        !isAttacked(board, 62, 'w')
      ) {
        moves.push(makeMove(60, 62, 'k', '', { castle: 'K' }));
      }
    }
    if (
      c.q &&
      board[60] === 'k' &&
      board[56] === 'r' &&
      !board[57] &&
      !board[58] &&
      !board[59]
    ) {
      if (
        !isAttacked(board, 60, 'w') &&
        !isAttacked(board, 59, 'w') &&
        !isAttacked(board, 58, 'w')
      ) {
        moves.push(makeMove(60, 58, 'k', '', { castle: 'Q' }));
      }
    }
  }

  return moves;
}

/** 生成全部合法走子 */
export function generateLegalMoves(state, onlyFrom) {
  const pseudo = generatePseudoMoves(state, onlyFrom);
  const legal = [];
  const board = state.board;
  for (let k = 0; k < pseudo.length; k++) {
    const m = pseudo[k];
    const undo = applyMove(state, m);
    const mover = colorOf(m.piece);
    if (!isAttacked(board, kingSquare(board, mover), opposite(mover))) {
      legal.push(m);
    }
    undoMove(state, m, undo);
  }
  return legal;
}

export function movesFrom(state, from) {
  return generateLegalMoves(state, from).filter((m) => m.from === from);
}

/* ------------------------------ 走子执行 ------------------------------ */

export function applyMove(state, m) {
  const board = state.board;
  const undo = {
    castling: {
      K: state.castling.K, Q: state.castling.Q,
      k: state.castling.k, q: state.castling.q,
    },
    ep: state.ep,
    half: state.half,
    full: state.full,
    turn: state.turn,
    rook: null,
  };

  if (m.capturedSq >= 0) board[m.capturedSq] = '';
  board[m.from] = '';
  let placed = m.piece;
  if (m.promotion) {
    placed = colorOf(m.piece) === 'w' ? m.promotion.toUpperCase() : m.promotion;
  }
  board[m.to] = placed;

  if (m.castle) {
    if (m.castle === 'K') {
      const rookFrom = colorOf(m.piece) === 'w' ? 7 : 63;
      const rookTo = m.to - 1;
      undo.rook = { from: rookFrom, to: rookTo };
      board[rookTo] = board[rookFrom];
      board[rookFrom] = '';
    } else {
      const rookFrom = colorOf(m.piece) === 'w' ? 0 : 56;
      const rookTo = m.to + 1;
      undo.rook = { from: rookFrom, to: rookTo };
      board[rookTo] = board[rookFrom];
      board[rookFrom] = '';
    }
  }

  const c = state.castling;
  if (typeOf(m.piece) === 'k') {
    if (colorOf(m.piece) === 'w') {
      c.K = false;
      c.Q = false;
    } else {
      c.k = false;
      c.q = false;
    }
  }
  if (m.from === 7 || m.to === 7) c.K = false;
  if (m.from === 0 || m.to === 0) c.Q = false;
  if (m.from === 63 || m.to === 63) c.k = false;
  if (m.from === 56 || m.to === 56) c.q = false;

  state.ep = m.doublePush ? (m.from + m.to) / 2 : -1;
  state.half = typeOf(m.piece) === 'p' || m.captured ? 0 : state.half + 1;
  if (state.turn === 'b') state.full += 1;
  state.turn = state.turn === 'w' ? 'b' : 'w';
  return undo;
}

export function undoMove(state, m, undo) {
  const board = state.board;
  board[m.from] = m.piece;
  board[m.to] = m.capturedSq >= 0 ? '' : m.captured;
  if (m.capturedSq >= 0) board[m.capturedSq] = m.captured;
  if (undo.rook) {
    board[undo.rook.from] = board[undo.rook.to];
    board[undo.rook.to] = '';
  }
  state.castling = undo.castling;
  state.ep = undo.ep;
  state.half = undo.half;
  state.full = undo.full;
  state.turn = undo.turn;
}

export function applyMoveCopy(state, m) {
  const next = cloneState(state);
  applyMove(next, m);
  return next;
}

/* ------------------------------ 局面判定 ------------------------------ */

function isInsufficientMaterial(state) {
  const minors = [];
  let others = 0;
  for (let i = 0; i < 64; i++) {
    const p = state.board[i];
    if (!p) continue;
    const t = typeOf(p);
    if (t === 'k') continue;
    if (t === 'n' || t === 'b') minors.push(t);
    else others += 1;
  }
  if (others > 0) return false;
  return minors.length <= 1;
}

/**
 * 局面状态
 * @param {object} state
 * @param {number} repeatCount 当前局面出现的次数（含本次）
 */
export function getStatus(state, repeatCount) {
  const moves = generateLegalMoves(state);
  const checked = isInCheck(state, state.turn);
  if (!moves.length) {
    return {
      over: true,
      winner: checked ? opposite(state.turn) : null,
      reason: checked ? 'checkmate' : 'stalemate',
      inCheck: checked,
    };
  }
  if (state.half >= 100) {
    return { over: true, winner: null, reason: 'fifty', inCheck: checked };
  }
  if (isInsufficientMaterial(state)) {
    return { over: true, winner: null, reason: 'material', inCheck: checked };
  }
  if (repeatCount >= 3) {
    return { over: true, winner: null, reason: 'repetition', inCheck: checked };
  }
  return { over: false, winner: null, reason: '', inCheck: checked };
}

/* ------------------------------ 记谱 ------------------------------ */

export function moveToUci(m) {
  return squareName(m.from) + squareName(m.to) + (m.promotion || '');
}

export function findMoveByUci(state, uci) {
  const list = generateLegalMoves(state);
  for (let k = 0; k < list.length; k++) {
    if (moveToUci(list[k]) === uci) return list[k];
  }
  return null;
}

/** 生成标准代数记谱（需在走子之前调用，legalMoves 为该局面的合法着法） */
export function moveToSan(state, move, legalMoves) {
  let text = '';
  if (move.castle === 'K') {
    text = 'O-O';
  } else if (move.castle === 'Q') {
    text = 'O-O-O';
  } else {
    const type = typeOf(move.piece);
    if (type === 'p') {
      if (move.captured) {
        text = `${FILES[fileOf(move.from)]}x${squareName(move.to)}`;
      } else {
        text = squareName(move.to);
      }
      if (move.promotion) text += `=${move.promotion.toUpperCase()}`;
    } else {
      let dis = '';
      const others = legalMoves.filter(
        (m) =>
          m !== move &&
          m.to === move.to &&
          m.piece === move.piece &&
          m.from !== move.from,
      );
      if (others.length) {
        const sameFile = others.some((m) => fileOf(m.from) === fileOf(move.from));
        const sameRank = others.some((m) => rankOf(m.from) === rankOf(move.from));
        if (!sameFile) dis = FILES[fileOf(move.from)];
        else if (!sameRank) dis = String(rankOf(move.from) + 1);
        else dis = squareName(move.from);
      }
      text = `${type.toUpperCase()}${dis}${move.captured ? 'x' : ''}${squareName(move.to)}`;
    }
  }

  const undo = applyMove(state, move);
  const nextMoves = generateLegalMoves(state);
  if (isInCheck(state, state.turn)) {
    text += nextMoves.length ? '+' : '#';
  }
  undoMove(state, move, undo);
  return text;
}

/** 从初始局面重放 UCI 着法序列 */
export function replay(startFen, uciList) {
  const state = createState(startFen);
  const sans = [];
  const keys = {};
  keys[positionKey(state)] = 1;
  for (let k = 0; k < uciList.length; k++) {
    const legal = generateLegalMoves(state);
    const m = legal.filter((x) => moveToUci(x) === uciList[k])[0];
    if (!m) break;
    sans.push(moveToSan(state, m, legal));
    applyMove(state, m);
    const key = positionKey(state);
    keys[key] = (keys[key] || 0) + 1;
  }
  return { state, sans, keys };
}
