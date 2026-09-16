/**
 * 国际象棋 AI：negamax + alpha-beta 剪枝 + 静态搜索
 * 评估 = 子力价值 + 位置价值表(PST) + 象对加成
 */
import {
  applyMove,
  undoMove,
  generateLegalMoves,
  isInCheck,
  kingSquare,
  typeOf,
  colorOf,
} from './engine';

const MATE = 100000;
const INF = 1000000;

const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

/* 位置价值表：以下按「第8线 -> 第1线」书写，加载时转换为索引 0 = a1 */
function flipRows(arr) {
  const out = new Array(64);
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      out[(7 - r) * 8 + f] = arr[r * 8 + f];
    }
  }
  return out;
}

const PST_RAW = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
    5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0,
    5, -5, -10, 0, 0, -10, -5, 5,
    5, 10, 10, -20, -20, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  r: [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 0, 5, 5, 0, 0, 0,
  ],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  k: [
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20,
    20, 30, 10, 0, 0, 10, 30, 20,
  ],
};

const PST = {};
Object.keys(PST_RAW).forEach((k) => {
  PST[k] = flipRows(PST_RAW[k]);
});

const mirror = (i) => (7 - (i >> 3)) * 8 + (i & 7);

/** 静态评估：返回「当前走子方」视角的分数 */
export function evaluate(state) {
  let score = 0;
  let bishops = { w: 0, b: 0 };
  const board = state.board;
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p) continue;
    const t = typeOf(p);
    if (t === 'b') bishops[colorOf(p)] += 1;
    const white = colorOf(p) === 'w';
    const v = VALUE[t] + PST[t][white ? i : mirror(i)];
    score += white ? v : -v;
  }
  if (bishops.w >= 2) score += 30;
  if (bishops.b >= 2) score -= 30;
  return state.turn === 'w' ? score : -score;
}

function orderMoves(moves, best) {
  const scored = moves.map((m) => {
    let s = 0;
    if (m.captured) {
      s += 10 * VALUE[typeOf(m.captured)] - VALUE[typeOf(m.piece)];
    }
    if (m.promotion) s += 800 + VALUE[typeOf(m.promotion)];
    if (best && sameMove(m, best)) {
      s += 100000;
    }
    return { m, s };
  });
  scored.sort((a, b) => b.s - a.s);
  return scored.map((x) => x.m);
}

function quiesce(state, alpha, beta, ctx) {
  if ((ctx.nodes & 1023) === 0 && Date.now() > ctx.deadline) ctx.timeout = true;
  if (ctx.timeout) return evaluate(state);

  ctx.nodes += 1;
  let stand = evaluate(state);
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;

  const moves = generateLegalMoves(state).filter((m) => m.captured || m.promotion);
  if (!moves.length) return alpha;
  const ordered = orderMoves(moves, null);

  for (let k = 0; k < ordered.length; k++) {
    const m = ordered[k];
    const undo = applyMove(state, m);
    const score = -quiesce(state, -beta, -alpha, ctx);
    undoMove(state, m, undo);
    if (ctx.timeout) return alpha;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(state, depth, alpha, beta, ctx) {
  if ((ctx.nodes & 1023) === 0 && Date.now() > ctx.deadline) ctx.timeout = true;
  if (ctx.timeout) return evaluate(state);
  ctx.nodes += 1;

  const moves = generateLegalMoves(state);
  if (!moves.length) {
    if (isInCheck(state, state.turn)) return -MATE + ctx.ply;
    return 0;
  }
  if (isInCheck(state, state.turn)) depth += 1; // 被将军时延伸
  if (depth <= 0) return quiesce(state, alpha, beta, ctx);

  const ordered = orderMoves(moves, ctx.pv);
  let best = -INF;
  let bestMove = null;
  const alpha0 = alpha;

  for (let k = 0; k < ordered.length; k++) {
    const m = ordered[k];
    ctx.ply += 1;
    const undo = applyMove(state, m);
    const score = -negamax(state, depth - 1, -beta, -alpha, ctx);
    undoMove(state, m, undo);
    ctx.ply -= 1;
    if (ctx.timeout) return bestMove ? best : alpha;
    if (score > best) {
      best = score;
      bestMove = m;
      if (score > alpha) {
        alpha = score;
        if (alpha >= beta) break;
      }
    }
  }
  if (bestMove && best > alpha0) ctx.pv = bestMove;
  return best;
}

export const LEVELS = [
  { key: 1, name: '入门', depth: 1, budget: 200, randomness: 90 },
  { key: 2, name: '初级', depth: 2, budget: 500, randomness: 35 },
  { key: 3, name: '中级', depth: 4, budget: 1200, randomness: 8 },
  { key: 4, name: '高级', depth: 5, budget: 2200, randomness: 0 },
];

export function sameMove(a, b) {
  return (
    !!a &&
    !!b &&
    a.from === b.from &&
    a.to === b.to &&
    (a.promotion || '') === (b.promotion || '')
  );
}

export function getLevel(key) {
  return LEVELS.filter((l) => l.key === Number(key))[0] || LEVELS[1];
}

/**
 * 搜索某一深度的最佳着法
 * @returns {{move: object|null, score: number, nodes: number, done: boolean}}
 */
export function searchDepth(state, depth, timeBudget, prefer) {
  const ctx = {
    nodes: 0,
    ply: 0,
    deadline: Date.now() + timeBudget,
    timeout: false,
    pv: prefer || null,
  };
  const moves = generateLegalMoves(state);
  if (!moves.length) return { move: null, score: 0, nodes: 0, done: true };

  const ordered = orderMoves(moves, ctx.pv);
  let best = null;
  let bestScore = -INF;
  let alpha = -INF;

  for (let k = 0; k < ordered.length; k++) {
    const m = ordered[k];
    ctx.ply = 1;
    const undo = applyMove(state, m);
    const score = -negamax(state, depth - 1, -INF, -alpha, ctx);
    undoMove(state, m, undo);
    if (ctx.timeout) {
      return {
        move: best || m,
        score: bestScore === -INF ? score : bestScore,
        nodes: ctx.nodes,
        done: false,
      };
    }
    if (score > bestScore) {
      bestScore = score;
      best = m;
      if (score > alpha) alpha = score;
    }
  }
  ctx.pv = best;
  return { move: best, score: bestScore, nodes: ctx.nodes, done: true };
}

/**
 * 按难度挑出着法（带随机扰动，越低难度越"手抖"）
 * @param {object} state 当前局面（函数内部会复制，不会改动原局面）
 */
export function chooseMove(state, levelKey) {
  const level = getLevel(levelKey);
  const moves = generateLegalMoves(state);
  if (!moves.length) return null;
  if (moves.length === 1) return moves[0];

  const deadline = Date.now() + level.budget;
  let best = moves[0];
  let bestScore = -INF;
  let scored = [];

  for (let d = 1; d <= level.depth; d++) {
    const res = searchDepth(state, d, Math.max(60, deadline - Date.now()), best);
    if (res.move) {
      best = res.move;
      bestScore = res.score;
    }
    if (!res.done || Date.now() > deadline) break;
  }

  // 低难度：在最佳着法附近加入随机扰动
  if (level.randomness > 0) {
    scored = moves.map((m) => ({
      m,
      s:
        (sameMove(m, best) ? bestScore : bestScore - 60) +
        Math.random() * level.randomness,
    }));
  } else {
    scored = moves.map((m) => ({ m, s: sameMove(m, best) ? bestScore : -INF }));
  }
  scored.sort((a, b) => b.s - a.s);
  return scored[0].m;
}
