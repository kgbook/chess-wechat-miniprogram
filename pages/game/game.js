import {
  START_FEN,
  createState,
  cloneState,
  applyMove,
  generateLegalMoves,
  getStatus,
  isInCheck,
  kingSquare,
  moveToSan,
  moveToUci,
  positionKey,
  replay,
  colorOf,
  typeOf,
  opposite,
} from '../../utils/chess/engine';
import { chooseMove, LEVELS } from '../../utils/chess/ai';
import { drawBoard, drawCaptured, viewToIndex } from '../../utils/chess/draw';
import * as store from '../../utils/chess/store';

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const REASON_TEXT = {
  checkmate: '将杀',
  stalemate: '逼和（无子可动）',
  fifty: '50 回合无进展',
  material: '子力不足，无法将杀',
  repetition: '三次重复局面',
  resign: '认输',
};

Page({
  data: {
    boardSize: 320,
    capHeight: 26,
    mode: 'pve',
    level: 2,
    levelName: '初级',
    humanColor: 'w',
    flipped: false,
    theme: 0,
    coords: true,
    hints: true,
    anim: true,

    turn: 'w',
    topLabel: '黑方',
    bottomLabel: '白方',
    statusText: '白方走棋',
    statusTone: 'normal',

    moveRows: [],
    scrollInto: '',
    selected: -1,
    targets: [],
    hint: null,
    thinking: false,
    promo: null,
    result: null,
    canUndo: false,
    topDiff: 0,
    bottomDiff: 0,

    review: false,
    reviewIndex: 0,
    reviewTotal: 0,
    reviewSan: '',
    reviewPlaying: false,
  },

  /* ------------------------------ 生命周期 ------------------------------ */

  onLoad(options) {
    const settings = store.getSettings();
    const sys = wx.getSystemInfoSync();
    const size = Math.max(
      200,
      Math.floor(Math.min(sys.windowWidth - 24, sys.windowHeight - 250, 420)),
    );

    this.dpr = sys.pixelRatio || 2;
    this.state = createState(START_FEN);
    this.history = [];
    this.keys = {};
    this.captured = { w: [], b: [] };
    this.lastMove = null;
    this.checkSq = -1;
    this.anim = null;
    this.animTimer = null;
    this.aiTimer = null;
    this.legalMoves = [];
    this.startFen = START_FEN;

    const level = Number(options.level || settings.level || 2);
    const levelItem = LEVELS.filter((l) => l.key === level)[0] || LEVELS[1];

    this.setData({
      boardSize: size,
      theme: Number(settings.theme || 0),
      coords: settings.coords !== false,
      hints: settings.hints !== false,
      anim: settings.anim !== false,
      mode: options.mode || settings.mode || 'pve',
      level: levelItem.key,
      levelName: levelItem.name,
    });

    if (options.review === '1') {
      this.initReview();
    } else if (options.resume === '1') {
      this.resumeGame();
    } else {
      let humanColor = options.side || settings.side || 'w';
      if (humanColor === 'r') humanColor = Math.random() > 0.5 ? 'w' : 'b';
      this.setData({
        mode: options.mode || settings.mode || 'pve',
        humanColor,
        flipped: humanColor === 'b',
      });
      this.startGame();
    }

    wx.setNavigationBarTitle({
      title: this.data.review ? '棋谱复盘' : this.data.mode === 'pve' ? '人机对战' : '双人对战',
    });
  },

  onReady() {
    this.initCanvases();
  },

  onUnload() {
    if (this.animTimer) clearTimeout(this.animTimer);
    if (this.aiTimer) clearTimeout(this.aiTimer);
    if (this.reviewTimer) clearInterval(this.reviewTimer);
    if (!this.data.review && this.history.length) this.persist();
  },

  /* ------------------------------ 初始化 ------------------------------ */

  initCanvases() {
    const { boardSize, capHeight } = this.data;
    const setup = (selector, w, h) => {
      wx.createSelectorQuery()
        .in(this)
        .select(selector)
        .fields({ node: true, size: true })
        .exec((res) => {
          if (!res || !res[0] || !res[0].node) return;
          const canvas = res[0].node;
          canvas.width = Math.round(w * this.dpr);
          canvas.height = Math.round(h * this.dpr);
          const ctx = canvas.getContext('2d');
          ctx.scale(this.dpr, this.dpr);
          this[selector.replace('#', '') + 'Ctx'] = ctx;
        if (selector === '#board') {
          // 同步获取画布在视口中的位置，避免首拍时 boardRect 尚未就绪
          // （部分机型触摸点只带 clientX/clientY，需要减去该偏移）
          try {
            this.boardRect = canvas.getBoundingClientRect();
          } catch (err) {
            this.measureRect();
          }
          this.paint();
          this.measureRect();
        } else {
          this.paintCaptured();
        }
        });
    };
    setup('#board', boardSize, boardSize);
    setup('#capTop', boardSize, capHeight);
    setup('#capBottom', boardSize, capHeight);
  },

  measureRect() {
    wx.createSelectorQuery()
      .in(this)
      .select('#board')
      .boundingClientRect()
      .exec((res) => {
        if (res && res[0]) this.boardRect = res[0];
      });
  },

  startGame() {
    this.state = createState(this.startFen);
    this.history = [];
    this.captured = { w: [], b: [] };
    this.lastMove = null;
    this.keys = {};
    this.keys[positionKey(this.state)] = 1;
    this.syncView();
    this.maybeAiMove();
  },

  resumeGame() {
    const g = store.loadCurrent();
    if (!g) {
      this.startGame();
      return;
    }
    this.setData({
      mode: g.mode || 'pve',
      level: g.level || this.data.level,
      humanColor: g.humanColor || 'w',
      flipped: !!g.flip,
      theme: Number(g.theme || this.data.theme),
    });
    this.startFen = g.startFen || START_FEN;
    const res = replay(this.startFen, g.moves || []);
    this.state = res.state;
    this.keys = res.keys;
    this.history = [];
    // 重建历史（用于悔棋）
    const s = createState(this.startFen);
    (g.moves || []).forEach((uci) => {
      const legal = generateLegalMoves(s);
      const m = legal.filter((x) => moveToUci(x) === uci)[0];
      if (!m) return;
      const san = res.sans[this.history.length] || '';
      const before = cloneState(s);
      applyMove(s, m);
      const key = positionKey(s);
      this.history.push({ move: m, san, before, key });
      if (m.captured) this.captured[colorOf(m.piece)].push(m.captured);
    });
    const last = this.history[this.history.length - 1];
    this.lastMove = last ? { from: last.move.from, to: last.move.to } : null;
    this.syncView();
    this.maybeAiMove();
  },

  initReview() {
    const app = getApp();
    const record = app && app.__review;
    if (!record) {
      wx.showToast({ title: '棋谱不存在', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 800);
      return;
    }
    const states = [cloneState(createState(record.startFen || START_FEN))];
    const sans = [];
    const moves = [];
    const s = createState(record.startFen || START_FEN);
    (record.moves || []).forEach((uci) => {
      const legal = generateLegalMoves(s);
      const m = legal.filter((x) => moveToUci(x) === uci)[0];
      if (!m) return;
      sans.push(moveToSan(s, m, legal));
      moves.push({ from: m.from, to: m.to });
      applyMove(s, m);
      states.push(cloneState(s));
    });
    this.reviewStates = states;
    this.reviewMoves = moves;
    this.reviewSans = sans;
    this.reviewRecord = record;
    this.state = cloneState(states[0]);
    this.lastMove = null;
    this.setData({ review: true, reviewIndex: 0, reviewTotal: states.length - 1 });
    this.syncView();
    this.startReview();
  },

  /* ------------------------------ 视图同步 ------------------------------ */

  syncView() {
    const flipped = this.data.flipped;
    const bottomColor = flipped ? 'b' : 'w';
    const topColor = opposite(bottomColor);
    const isPve = this.data.mode === 'pve';

    const nameOf = (color) => {
      if (!isPve) return color === 'w' ? '白方' : '黑方';
      return color === this.data.humanColor
        ? `你（${color === 'w' ? '白' : '黑'}）`
        : `电脑（${color === 'w' ? '白' : '黑'}）`;
    };

    const sans = this.data.review
      ? this.reviewSans || []
      : this.history.map((h) => h.san);
    const rows = [];
    for (let i = 0; i < sans.length; i += 2) {
      rows.push({ n: i / 2 + 1, w: sans[i], b: sans[i + 1] || '' });
    }
    let scrollInto = rows.length ? `mv-${rows.length - 1}` : '';
    if (this.data.review) {
      const cur = this.data.reviewIndex - 1;
      rows.forEach((r, k) => {
        r.wActive = cur === k * 2;
        r.bActive = cur === k * 2 + 1;
      });
      scrollInto = cur >= 0 ? `mv-${Math.floor(cur / 2)}` : '';
    }

    const status = getStatus(this.state, this.keys[positionKey(this.state)] || 1);
    this.checkSq = status.inCheck ? kingSquare(this.state.board, this.state.turn) : -1;

    let statusText = '';
    let statusTone = 'normal';
    if (this.data.review) {
      statusText = this.data.reviewIndex
        ? `第 ${this.data.reviewIndex} 步：${this.reviewSans[this.data.reviewIndex - 1] || ''}`
        : '初始局面';
    } else if (status.over) {
      statusText = '对局结束';
      statusTone = 'over';
    } else if (this.data.thinking) {
      statusText = '电脑思考中…';
      statusTone = 'think';
    } else if (status.inCheck) {
      statusText = `${nameOf(this.state.turn)}被将军！`;
      statusTone = 'check';
    } else {
      statusText = `${nameOf(this.state.turn)}走棋`;
    }

    const topDiff = this.materialDiff(topColor);
    const bottomDiff = this.materialDiff(bottomColor);

    this.setData({
      turn: this.state.turn,
      topLabel: nameOf(topColor),
      bottomLabel: nameOf(bottomColor),
      statusText,
      statusTone,
      moveRows: rows,
      scrollInto,
      canUndo: !this.data.review && this.history.length > 0,
      topDiff: topDiff > 0 ? `+${topDiff}` : '',
      bottomDiff: bottomDiff > 0 ? `+${bottomDiff}` : '',
    });

    this.paint();
    this.paintCaptured();

    if (!this.data.review && status.over && !this.data.result) {
      this.finishGame(status);
    }
  },

  materialDiff(color) {
    const mine = this.captured[color] || [];
    const theirs = this.captured[opposite(color)] || [];
    const sum = (list) => list.reduce((a, p) => a + (VALUE[typeOf(p)] || 0), 0);
    return sum(mine) - sum(theirs);
  },

  paint() {
    const ctx = this.boardCtx;
    if (!ctx) return;
    drawBoard(ctx, {
      size: this.data.boardSize,
      theme: this.data.theme,
      flipped: this.data.flipped,
      board: this.state.board,
      selected: this.data.selected,
      targets: this.data.targets || [],
      lastMove: this.lastMove,
      checkSq: this.checkSq,
      coords: this.data.coords,
      anim: this.anim,
      hint: this.data.hint,
    });
  },

  paintCaptured() {
    if (this.data.review) return;
    const flipped = this.data.flipped;
    const bottomColor = flipped ? 'b' : 'w';
    const topColor = opposite(bottomColor);
    const order = { q: 0, r: 1, b: 2, n: 3, p: 4 };
    const sortList = (l) =>
      l.slice().sort((a, b) => (order[typeOf(a)] || 9) - (order[typeOf(b)] || 9));
    const topList = sortList(this.captured[bottomColor] || []);
    const bottomList = sortList(this.captured[topColor] || []);
    if (this.capTopCtx) {
      drawCaptured(this.capTopCtx, topList, this.data.boardSize, this.data.capHeight);
    }
    if (this.capBottomCtx) {
      drawCaptured(this.capBottomCtx, bottomList, this.data.boardSize, this.data.capHeight);
    }
  },

  /* ------------------------------ 交互 ------------------------------ */

  onBoardTap(e) {
    if (this.data.review) return;
    if (this.data.thinking || this.data.result) return;

    // 解析「相对棋盘画布」的坐标（画布本地坐标，单位 CSS px）：
    //  - canvas 触摸事件里 touches/changedTouches 的 x/y 即相对画布左上角，直接使用；
    //  - 个别环境下触摸点只带 clientX/clientY（视口坐标），则减去画布在视口中的偏移；
    //  - bindtap 的 detail.x/y 为页面坐标，同样减去画布视口偏移 rect.left/top。
    const rect = this.boardRect;
    const touch =
      (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || null;
    let x = null;
    let y = null;
    if (touch && touch.x != null) {
      x = touch.x;
      y = touch.y;
    } else if (touch && touch.clientX != null) {
      x = touch.clientX - (rect ? rect.left : 0);
      y = touch.clientY - (rect ? rect.top : 0);
    } else if (e.detail && e.detail.x != null) {
      x = e.detail.x - (rect ? rect.left : 0);
      y = e.detail.y - (rect ? rect.top : 0);
    }
    if (x == null || y == null) return;
    if (!(x >= 0) || !(y >= 0)) return;

    const cell = this.data.boardSize / 8;
    const col = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    if (col < 0 || col > 7 || row < 0 || row > 7) return;
    const index = viewToIndex(row, col, this.data.flipped);
    this.tapSquare(index);
  },

  tapSquare(index) {
    const turn = this.state.turn;
    if (this.data.mode === 'pve' && turn !== this.data.humanColor) return;

    const selected = this.data.selected;
    if (selected >= 0) {
      const cands = (this.legalMoves || []).filter((m) => m.to === index);
      if (cands.length) {
        const promos = cands.filter((m) => m.promotion);
        if (promos.length > 1) {
          this.setData({ promo: { from: selected, to: index } });
          return;
        }
        this.setData({ selected: -1, targets: [], hint: null });
        this.commitMove(cands[0]);
        return;
      }
    }

    const piece = this.state.board[index];
    if (piece && colorOf(piece) === turn) {
      const moves = generateLegalMoves(this.state, index);
      this.legalMoves = moves;
      this.setData({
        selected: index,
        targets: this.data.hints
          ? moves.map((m) => ({ to: m.to, capture: !!m.captured }))
          : [],
        hint: null,
      });
      this.paint();
    } else {
      if (selected >= 0) {
        this.setData({ selected: -1, targets: [], hint: null });
        this.paint();
      }
    }
  },

  noop() {},

  onCancelPromo() {
    this.setData({ promo: null, selected: -1, targets: [] });
    this.paint();
  },

  onPickPromo(e) {
    const p = e.currentTarget.dataset.p;
    const promo = this.data.promo;
    if (!promo) return;
    const moves = generateLegalMoves(this.state, promo.from);
    const m = moves.filter(
      (x) => x.to === promo.to && x.promotion === p,
    )[0];
    this.setData({ promo: null, selected: -1, targets: [] });
    if (m) this.commitMove(m);
  },

  commitMove(move) {
    const legal = generateLegalMoves(this.state);
    const san = moveToSan(this.state, move, legal);
    const before = cloneState(this.state);
    applyMove(this.state, move);
    const key = positionKey(this.state);
    this.keys[key] = (this.keys[key] || 0) + 1;
    this.history.push({ move, san, before, key });
    if (move.captured) this.captured[colorOf(move.piece)].push(move.captured);
    this.lastMove = { from: move.from, to: move.to };

    const runAfter = () => {
      this.syncView();
      this.persist();
      this.maybeAiMove();
    };

    if (this.data.anim && !move.castle) {
      this.animateMove(move, runAfter);
    } else {
      runAfter();
    }
  },

  animateMove(move, done) {
    const piece = this.state.board[move.to] || move.piece;
    this.anim = { piece, from: move.from, to: move.to, t: 0 };
    const start = Date.now();
    const dur = 220;
    const step = () => {
      const p = Math.min(1, (Date.now() - start) / dur);
      this.anim.t = p;
      this.paint();
      if (p < 1) {
        this.animTimer = setTimeout(step, 16);
      } else {
        this.anim = null;
        this.paint();
        if (done) done();
      }
    };
    step();
  },

  maybeAiMove() {
    if (this.data.review) return;
    const status = getStatus(this.state, this.keys[positionKey(this.state)] || 1);
    if (status.over) return;
    if (this.data.mode !== 'pve') return;
    if (this.state.turn === this.data.humanColor) return;
    this.setData({ thinking: true, statusText: '电脑思考中…', statusTone: 'think' });
    if (this.aiTimer) clearTimeout(this.aiTimer);
    this.aiTimer = setTimeout(() => {
      const move = chooseMove(this.state, this.data.level);
      this.setData({ thinking: false });
      if (move) {
        this.commitMove(move);
      } else {
        this.syncView();
      }
    }, 260);
  },

  onUndo() {
    if (this.data.review || this.data.thinking || !this.history.length) return;
    if (this.animTimer) {
      clearTimeout(this.animTimer);
      this.anim = null;
    }
    this.popMove();
    if (
      this.data.mode === 'pve' &&
      this.history.length &&
      this.state.turn !== this.data.humanColor
    ) {
      this.popMove();
    }
    this.setData({ selected: -1, targets: [], hint: null });
    this.syncView();
    this.persist();
  },

  popMove() {
    const last = this.history.pop();
    if (!last) return;
    this.keys[last.key] = (this.keys[last.key] || 1) - 1;
    if (this.keys[last.key] <= 0) delete this.keys[last.key];
    this.state = cloneState(last.before);
    if (last.move.captured) {
      const list = this.captured[colorOf(last.move.piece)];
      const i = list.lastIndexOf(last.move.captured);
      if (i >= 0) list.splice(i, 1);
    }
    const prev = this.history[this.history.length - 1];
    this.lastMove = prev ? { from: prev.move.from, to: prev.move.to } : null;
  },

  onHint() {
    if (this.data.review || this.data.thinking || this.data.result) return;
    if (this.data.mode === 'pve' && this.state.turn !== this.data.humanColor) return;
    wx.showLoading({ title: '计算中', mask: true });
    setTimeout(() => {
      const move = chooseMove(this.state, 3);
      wx.hideLoading();
      if (!move) return;
      this.setData({ hint: { from: move.from, to: move.to } });
      this.paint();
      setTimeout(() => {
        this.setData({ hint: null });
        this.paint();
      }, 2600);
    }, 30);
  },

  onFlip() {
    this.setData({ flipped: !this.data.flipped }, () => {
      this.paint();
      this.paintCaptured();
      this.syncView();
    });
  },

  onRestart() {
    const doIt = () => {
      this.setData({ result: null, selected: -1, targets: [], hint: null, promo: null });
      store.clearCurrent();
      this.startGame();
    };
    if (this.data.review || !this.history.length) {
      doIt();
      return;
    }
    wx.showModal({
      title: '重新开局',
      content: '当前对局进度将丢失，确定重开？',
      success: (res) => {
        if (res.confirm) doIt();
      },
    });
  },

  onResign() {
    if (this.data.review || this.data.result) return;
    wx.showModal({
      title: '认输',
      content: '确定要认输吗？',
      success: (res) => {
        if (!res.confirm) return;
        const loser =
          this.data.mode === 'pve' ? this.data.humanColor : this.state.turn;
        this.finishGame({
          over: true,
          winner: opposite(loser),
          reason: 'resign',
          inCheck: false,
        });
      },
    });
  },

  onGoHome() {
    wx.navigateBack({
      fail: () => wx.redirectTo({ url: '/pages/index/index' }),
    });
  },

  finishGame(status) {
    const winner = status.winner;
    let title = '和棋';
    if (winner === 'w') title = '白方胜';
    if (winner === 'b') title = '黑方胜';
    if (this.data.mode === 'pve' && winner) {
      title = winner === this.data.humanColor ? '你赢了！' : '电脑获胜';
    }
    const desc = REASON_TEXT[status.reason] || '';
    this.setData({ result: { title, desc }, statusText: `对局结束 · ${title}`, statusTone: 'over' });

    const record = {
      id: store.makeId(),
      time: Date.now(),
      mode: this.data.mode,
      level: this.data.level,
      humanColor: this.data.humanColor,
      winner,
      reason: status.reason,
      startFen: this.startFen,
      moves: this.history.map((h) => moveToUci(h.move)),
      sans: this.history.map((h) => h.san),
    };
    store.addHistory(record);
    store.clearCurrent();
  },

  onResultAction(e) {
    const act = e.currentTarget.dataset.act;
    if (act === 'again') {
      this.setData({ result: null, selected: -1, targets: [], hint: null });
      this.startGame();
    } else if (act === 'review') {
      if (this._navLock) return;
      const app = getApp();
      if (app) app.__review = store.getHistory()[0];
      this._navLock = true;
      const unlock = () => {
        this._navLock = false;
      };
      wx.navigateTo({ url: '/pages/game/game?review=1', complete: unlock, fail: unlock });
      if (this._unlockTimer) clearTimeout(this._unlockTimer);
      this._unlockTimer = setTimeout(unlock, 1200);
    } else {
      this.setData({ result: null });
      wx.navigateBack({
        fail: () => wx.redirectTo({ url: '/pages/index/index' }),
      });
    }
  },

  /* ------------------------------ 复盘 ------------------------------ */

  onReviewNav(e) {
    this.stopReview();
    const act = e.currentTarget.dataset.act;
    let idx = this.data.reviewIndex;
    if (act === 'first') idx = 0;
    else if (act === 'prev') idx = Math.max(0, idx - 1);
    else if (act === 'next') idx = Math.min(this.data.reviewTotal, idx + 1);
    else if (act === 'last') idx = this.data.reviewTotal;
    this.gotoReview(idx);
  },

  gotoReview(idx) {
    this.state = cloneState(this.reviewStates[idx]);
    const mv = idx > 0 ? this.reviewMoves[idx - 1] : null;
    this.lastMove = mv
      ? { from: Number(mv.from), to: Number(mv.to) }
      : null;
    this.setData({ reviewIndex: idx });
    this.syncView();
  },

  onReviewPlay() {
    if (!this.data.review) return;
    if (this.data.reviewPlaying) this.stopReview();
    else this.startReview();
  },

  startReview() {
    // 无棋谱可播
    if (this.data.reviewTotal <= 0) {
      this.stopReview();
      return;
    }
    // 已在末尾则从头开始播放
    if (this.data.reviewIndex >= this.data.reviewTotal) this.gotoReview(0);
    this.setData({ reviewPlaying: true });
    if (this.reviewTimer) clearInterval(this.reviewTimer);
    this.reviewTimer = setInterval(() => {
      if (this.data.reviewIndex >= this.data.reviewTotal) {
        this.stopReview();
        return;
      }
      this.gotoReview(this.data.reviewIndex + 1);
    }, 700);
  },

  stopReview() {
    this.setData({ reviewPlaying: false });
    if (this.reviewTimer) {
      clearInterval(this.reviewTimer);
      this.reviewTimer = null;
    }
  },

  /* ------------------------------ 存储 ------------------------------ */

  persist() {
    if (this.data.review) return;
    store.saveCurrent({
      mode: this.data.mode,
      level: this.data.level,
      humanColor: this.data.humanColor,
      theme: this.data.theme,
      flip: this.data.flipped,
      startFen: this.startFen,
      moves: this.history.map((h) => moveToUci(h.move)),
      updatedAt: Date.now(),
    });
  },
});
