/**
 * Canvas 绘制：棋盘、棋子（矢量绘制，不依赖字体）、高亮、动画
 */
import { fileOf, rankOf, colorOf, typeOf } from './engine';

export const THEMES = [
  { name: '经典', light: '#f0d9b5', dark: '#b58863', frame: '#8b6a4b' },
  { name: '森林', light: '#eeeed2', dark: '#769656', frame: '#4f6b39' },
  { name: '海洋', light: '#e9f1f6', dark: '#5b8fa8', frame: '#3d6b81' },
  { name: '石墨', light: '#eceff1', dark: '#90a4ae', frame: '#647a86' },
];

const FILES = 'abcdefgh';

function deg(d) {
  return (d * Math.PI) / 180;
}

function ellipsePath(ctx, x, y, rx, ry) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx / ry, 1);
  ctx.arc(0, 0, ry, 0, Math.PI * 2);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*                              棋子轮廓                                */
/* ------------------------------------------------------------------ */

function shapePawn(ctx, cx, cy, s) {
  const p = (dx, dy) => [cx + dx * s, cy + dy * s];
  ctx.moveTo(...p(-0.19, 0.36));
  ctx.lineTo(...p(-0.19, 0.29));
  ctx.quadraticCurveTo(...p(-0.21, 0.24), ...p(-0.14, 0.21));
  ctx.quadraticCurveTo(...p(-0.1, 0.13), ...p(-0.085, 0.02));
  ctx.arc(cx, cy - 0.09 * s, 0.125 * s, deg(140), deg(400));
  ctx.quadraticCurveTo(...p(0.1, 0.13), ...p(0.14, 0.21));
  ctx.quadraticCurveTo(...p(0.21, 0.24), ...p(0.19, 0.29));
  ctx.lineTo(...p(0.19, 0.36));
}

function shapeRook(ctx, cx, cy, s) {
  const p = (dx, dy) => [cx + dx * s, cy + dy * s];
  const t = -0.34;
  ctx.moveTo(...p(-0.21, 0.36));
  ctx.lineTo(...p(-0.21, 0.29));
  ctx.quadraticCurveTo(...p(-0.22, 0.25), ...p(-0.16, 0.22));
  ctx.lineTo(...p(-0.13, t + 0.17));
  ctx.lineTo(...p(-0.19, t + 0.1));
  ctx.lineTo(...p(-0.19, t));
  ctx.lineTo(...p(-0.1, t));
  ctx.lineTo(...p(-0.1, t + 0.09));
  ctx.lineTo(...p(-0.045, t + 0.09));
  ctx.lineTo(...p(-0.045, t));
  ctx.lineTo(...p(0.045, t));
  ctx.lineTo(...p(0.045, t + 0.09));
  ctx.lineTo(...p(0.1, t + 0.09));
  ctx.lineTo(...p(0.1, t));
  ctx.lineTo(...p(0.19, t));
  ctx.lineTo(...p(0.19, t + 0.1));
  ctx.lineTo(...p(0.13, t + 0.17));
  ctx.lineTo(...p(0.16, 0.22));
  ctx.quadraticCurveTo(...p(0.22, 0.25), ...p(0.21, 0.29));
  ctx.lineTo(...p(0.21, 0.36));
}

function shapeKnight(ctx, cx, cy, s) {
  const p = (dx, dy) => [cx + dx * s, cy + dy * s];
  ctx.moveTo(...p(-0.2, 0.36));
  ctx.lineTo(...p(-0.2, 0.28));
  ctx.quadraticCurveTo(...p(-0.21, 0.24), ...p(-0.15, 0.21));
  ctx.quadraticCurveTo(...p(-0.1, 0.1), ...p(-0.12, 0.0));
  ctx.quadraticCurveTo(...p(-0.17, -0.06), ...p(-0.23, -0.09));
  ctx.lineTo(...p(-0.2, -0.16));
  ctx.quadraticCurveTo(...p(-0.13, -0.18), ...p(-0.08, -0.22));
  ctx.quadraticCurveTo(...p(-0.02, -0.28), ...p(-0.05, -0.33));
  ctx.lineTo(...p(-0.075, -0.42));
  ctx.lineTo(...p(-0.01, -0.35));
  ctx.lineTo(...p(0.05, -0.43));
  ctx.lineTo(...p(0.095, -0.32));
  ctx.quadraticCurveTo(...p(0.15, -0.26), ...p(0.16, -0.13));
  ctx.quadraticCurveTo(...p(0.17, -0.01), ...p(0.15, 0.11));
  ctx.quadraticCurveTo(...p(0.14, 0.19), ...p(0.18, 0.25));
  ctx.quadraticCurveTo(...p(0.21, 0.27), ...p(0.2, 0.36));
}

function shapeBishop(ctx, cx, cy, s) {
  const p = (dx, dy) => [cx + dx * s, cy + dy * s];
  ctx.moveTo(...p(-0.2, 0.36));
  ctx.lineTo(...p(-0.2, 0.29));
  ctx.quadraticCurveTo(...p(-0.21, 0.25), ...p(-0.15, 0.22));
  ctx.quadraticCurveTo(...p(-0.21, 0.13), ...p(-0.15, 0.02));
  ctx.quadraticCurveTo(...p(-0.13, -0.1), ...p(-0.085, -0.2));
  ctx.quadraticCurveTo(...p(-0.06, -0.33), ...p(0, -0.4));
  ctx.quadraticCurveTo(...p(0.06, -0.33), ...p(0.085, -0.2));
  ctx.quadraticCurveTo(...p(0.13, -0.1), ...p(0.15, 0.02));
  ctx.quadraticCurveTo(...p(0.21, 0.13), ...p(0.15, 0.22));
  ctx.quadraticCurveTo(...p(0.21, 0.25), ...p(0.2, 0.29));
  ctx.lineTo(...p(0.2, 0.36));
}

function shapeQueen(ctx, cx, cy, s) {
  const p = (dx, dy) => [cx + dx * s, cy + dy * s];
  ctx.moveTo(...p(-0.22, 0.36));
  ctx.lineTo(...p(-0.22, 0.29));
  ctx.quadraticCurveTo(...p(-0.23, 0.25), ...p(-0.17, 0.22));
  ctx.quadraticCurveTo(...p(-0.12, 0.1), ...p(-0.13, 0.0));
  ctx.quadraticCurveTo(...p(-0.14, -0.1), ...p(-0.19, -0.18));
  ctx.lineTo(...p(-0.24, -0.25));
  ctx.lineTo(...p(-0.2, -0.4));
  ctx.lineTo(...p(-0.13, -0.28));
  ctx.lineTo(...p(-0.065, -0.42));
  ctx.lineTo(...p(0.0, -0.28));
  ctx.lineTo(...p(0.065, -0.42));
  ctx.lineTo(...p(0.13, -0.28));
  ctx.lineTo(...p(0.2, -0.4));
  ctx.lineTo(...p(0.24, -0.25));
  ctx.quadraticCurveTo(...p(0.19, -0.18), ...p(0.135, 0.0));
  ctx.quadraticCurveTo(...p(0.14, 0.1), ...p(0.17, 0.22));
  ctx.quadraticCurveTo(...p(0.23, 0.25), ...p(0.22, 0.29));
  ctx.lineTo(...p(0.22, 0.36));
}

function shapeKing(ctx, cx, cy, s) {
  const p = (dx, dy) => [cx + dx * s, cy + dy * s];
  ctx.moveTo(...p(-0.22, 0.36));
  ctx.lineTo(...p(-0.22, 0.29));
  ctx.quadraticCurveTo(...p(-0.23, 0.25), ...p(-0.17, 0.22));
  ctx.quadraticCurveTo(...p(-0.12, 0.1), ...p(-0.13, 0.0));
  ctx.quadraticCurveTo(...p(-0.15, -0.1), ...p(-0.2, -0.16));
  ctx.quadraticCurveTo(...p(-0.17, -0.26), ...p(-0.075, -0.29));
  ctx.lineTo(...p(-0.075, -0.44));
  ctx.lineTo(...p(-0.17, -0.44));
  ctx.lineTo(...p(-0.17, -0.56));
  ctx.lineTo(...p(-0.075, -0.56));
  ctx.lineTo(...p(-0.075, -0.7));
  ctx.lineTo(...p(0.075, -0.7));
  ctx.lineTo(...p(0.075, -0.56));
  ctx.lineTo(...p(0.17, -0.56));
  ctx.lineTo(...p(0.17, -0.44));
  ctx.lineTo(...p(0.075, -0.44));
  ctx.lineTo(...p(0.075, -0.29));
  ctx.quadraticCurveTo(...p(0.17, -0.26), ...p(0.2, -0.16));
  ctx.quadraticCurveTo(...p(0.15, -0.1), ...p(0.13, 0.0));
  ctx.quadraticCurveTo(...p(0.12, 0.1), ...p(0.17, 0.22));
  ctx.quadraticCurveTo(...p(0.23, 0.25), ...p(0.22, 0.29));
  ctx.lineTo(...p(0.22, 0.36));
}

const SHAPES = {
  p: shapePawn,
  r: shapeRook,
  n: shapeKnight,
  b: shapeBishop,
  q: shapeQueen,
  k: shapeKing,
};

/** 绘制一枚棋子，cx/cy 为格子中心，s 为格子边长 */
export function drawPiece(ctx, code, cx, cy, s) {
  if (!code) return;
  const white = colorOf(code) === 'w';
  const shape = SHAPES[typeOf(code)];
  if (!shape) return;

  // 落影
  ctx.save();
  ctx.beginPath();
  ellipsePath(ctx, cx, cy + 0.38 * s, 0.27 * s, 0.07 * s);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  shape(ctx, cx, cy - 0.02 * s, s);
  ctx.closePath();

  const g = ctx.createLinearGradient(
    cx - 0.28 * s, cy - 0.42 * s, cx + 0.3 * s, cy + 0.42 * s,
  );
  if (white) {
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.55, '#f6f1e7');
    g.addColorStop(1, '#d8cfc0');
  } else {
    g.addColorStop(0, '#6b6f7b');
    g.addColorStop(0.55, '#3a3d47');
    g.addColorStop(1, '#1e2027');
  }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, 0.035 * s);
  ctx.strokeStyle = white ? '#6d5b46' : '#101116';
  ctx.stroke();

  // 高光
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ellipsePath(ctx, cx - 0.12 * s, cy - 0.16 * s, 0.11 * s, 0.2 * s);
  ctx.fillStyle = white ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.restore();

  // 细节
  const t = typeOf(code);
  ctx.lineWidth = Math.max(1, 0.03 * s);
  ctx.strokeStyle = white ? 'rgba(109,91,70,0.75)' : 'rgba(255,255,255,0.35)';
  if (t === 'b') {
    ctx.beginPath();
    ctx.moveTo(cx + 0.02 * s, cy - 0.29 * s);
    ctx.lineTo(cx + 0.085 * s, cy - 0.21 * s);
    ctx.stroke();
  } else if (t === 'n') {
    ctx.beginPath();
    ctx.arc(cx - 0.05 * s, cy - 0.2 * s, Math.max(1, 0.028 * s), 0, Math.PI * 2);
    ctx.fillStyle = white ? '#6d5b46' : '#c9ccd4';
    ctx.fill();
  } else if (t === 'r') {
    ctx.beginPath();
    ctx.moveTo(cx - 0.15 * s, cy - 0.13 * s);
    ctx.lineTo(cx + 0.15 * s, cy - 0.13 * s);
    ctx.stroke();
  } else if (t === 'q' || t === 'k') {
    ctx.beginPath();
    ctx.moveTo(cx - 0.14 * s, cy - 0.02 * s);
    ctx.lineTo(cx + 0.14 * s, cy - 0.02 * s);
    ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*                              棋盘绘制                                */
/* ------------------------------------------------------------------ */

/** 显示坐标(行、列) -> 棋盘索引 */
export function viewToIndex(row, col, flipped) {
  return flipped ? row * 8 + (7 - col) : (7 - row) * 8 + col;
}

/** 棋盘索引 -> 显示坐标 */
export function indexToView(i, flipped) {
  const f = fileOf(i);
  const r = rankOf(i);
  return flipped ? { row: r, col: 7 - f } : { row: 7 - r, col: f };
}

export function drawBoard(ctx, cfg) {
  const { size, theme, flipped, board } = cfg;
  const cell = size / 8;
  const th = THEMES[theme] || THEMES[0];

  ctx.clearRect(0, 0, size, size);

  // 外框
  ctx.fillStyle = th.frame;
  ctx.fillRect(0, 0, size, size);

  // 格子
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const dark = (row + col) % 2 === 1;
      ctx.fillStyle = dark ? th.dark : th.light;
      ctx.fillRect(col * cell, row * cell, cell, cell);
    }
  }

  // 上一步
  if (cfg.lastMove) {
    [cfg.lastMove.from, cfg.lastMove.to].forEach((i) => {
      if (i === undefined || i < 0) return;
      const v = indexToView(i, flipped);
      ctx.fillStyle = 'rgba(255, 214, 92, 0.55)';
      ctx.fillRect(v.col * cell, v.row * cell, cell, cell);
    });
  }

  // 选中
  if (cfg.selected >= 0) {
    const v = indexToView(cfg.selected, flipped);
    ctx.fillStyle = 'rgba(255, 196, 60, 0.62)';
    ctx.fillRect(v.col * cell, v.row * cell, cell, cell);
  }

  // 提示着法
  if (cfg.hint) {
    [cfg.hint.from, cfg.hint.to].forEach((i) => {
      const v = indexToView(i, flipped);
      ctx.save();
      ctx.strokeStyle = 'rgba(56,132,255,0.9)';
      ctx.lineWidth = Math.max(2, cell * 0.055);
      ctx.strokeRect(
        v.col * cell + ctx.lineWidth / 2,
        v.row * cell + ctx.lineWidth / 2,
        cell - ctx.lineWidth,
        cell - ctx.lineWidth,
      );
      ctx.restore();
    });
  }

  // 被将军的王
  if (cfg.checkSq >= 0) {
    const v = indexToView(cfg.checkSq, flipped);
    const g = ctx.createRadialGradient(
      (v.col + 0.5) * cell, (v.row + 0.5) * cell, cell * 0.1,
      (v.col + 0.5) * cell, (v.row + 0.5) * cell, cell * 0.6,
    );
    g.addColorStop(0, 'rgba(255,60,60,0.85)');
    g.addColorStop(1, 'rgba(255,60,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(v.col * cell, v.row * cell, cell, cell);
  }

  // 可落点
  const targets = cfg.targets || [];
  targets.forEach((t) => {
    const v = indexToView(t.to, flipped);
    const cx = (v.col + 0.5) * cell;
    const cy = (v.row + 0.5) * cell;
    if (t.capture) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.44, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(20,20,20,0.28)';
      ctx.lineWidth = cell * 0.09;
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(20,20,20,0.22)';
      ctx.fill();
    }
  });

  // 坐标
  if (cfg.coords) {
    ctx.save();
    ctx.font = `${Math.round(cell * 0.24)}px -apple-system, "PingFang SC", sans-serif`;
    ctx.textBaseline = 'alphabetic';
    // 底部横线字母
    for (let col = 0; col < 8; col++) {
      const dark = (7 + col) % 2 === 1;
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.42)';
      ctx.textAlign = 'right';
      ctx.fillText(
        FILES[flipped ? 7 - col : col],
        (col + 1) * cell - cell * 0.08,
        8 * cell - cell * 0.07,
      );
    }
    // 左侧竖线数字
    for (let row = 0; row < 8; row++) {
      const dark = (row + 0) % 2 === 1;
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.42)';
      ctx.textAlign = 'left';
      ctx.fillText(
        String(flipped ? 8 - row : row + 1),
        cell * 0.08,
        row * cell + cell * 0.26,
      );
    }
    ctx.restore();
  }

  // 棋子
  const anim = cfg.anim;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const i = viewToIndex(row, col, flipped);
      const code = board[i];
      if (!code) continue;
      if (anim && i === anim.to) continue;
      drawPiece(ctx, code, (col + 0.5) * cell, (row + 0.5) * cell, cell);
    }
  }

  // 动画中的棋子
  if (anim) {
    const a = indexToView(anim.from, flipped);
    const b = indexToView(anim.to, flipped);
    const t = anim.t;
    const cx = (a.col + (b.col - a.col) * t + 0.5) * cell;
    const cy = (a.row + (b.row - a.row) * t + 0.5) * cell;
    drawPiece(ctx, anim.piece, cx, cy, cell);
  }
}

/** 绘制被吃的棋子（横向排布） */
export function drawCaptured(ctx, list, width, height) {
  ctx.clearRect(0, 0, width, height);
  const s = height;
  list.forEach((code, k) => {
    drawPiece(ctx, code, k * s * 0.62 + s * 0.4, height / 2, s * 0.92);
  });
}
