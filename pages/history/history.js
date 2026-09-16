import * as store from '../../utils/chess/store';
import { LEVELS } from '../../utils/chess/ai';

const REASON = {
  checkmate: '将杀',
  stalemate: '逼和',
  fifty: '50 回合规则',
  material: '子力不足',
  repetition: '三次重复局面',
  resign: '认输',
};

function pad(n) {
  return n < 10 ? `0${n}` : String(n);
}

function formatTime(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

Page({
  data: {
    list: [],
    empty: false,
  },

  onShow() {
    this.load();
  },

  load() {
    const raw = store.getHistory();
    const list = raw.map((r) => {
      const level = LEVELS.filter((l) => l.key === r.level)[0];
      let result = '和棋';
      if (r.winner === 'w') result = '白方胜';
      if (r.winner === 'b') result = '黑方胜';
      if (r.mode === 'pve' && r.winner) {
        result = r.winner === r.humanColor ? '你获胜' : '电脑获胜';
      }
      return {
        id: r.id,
        time: formatTime(r.time),
        result,
        tone: r.winner === 'w' ? 'w' : r.winner === 'b' ? 'b' : 'd',
        mode: r.mode === 'pve' ? `人机 · ${level ? level.name : ''}` : '双人',
        ply: (r.moves || []).length,
        reason: REASON[r.reason] || '',
      };
    });
    this.setData({ list, empty: list.length === 0 });
  },

  onOpen(e) {
    if (this._navLock) return;
    const id = e.currentTarget.dataset.id;
    const record = store.getHistory().filter((r) => r.id === id)[0];
    if (!record) return;
    const app = getApp();
    if (app) app.__review = record;
    this._navLock = true;
    const unlock = () => {
      this._navLock = false;
    };
    wx.navigateTo({ url: '/pages/game/game?review=1', complete: unlock, fail: unlock });
    if (this._unlockTimer) clearTimeout(this._unlockTimer);
    this._unlockTimer = setTimeout(unlock, 1200);
  },

  onDelete(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除这盘棋谱？',
      content: '删除后无法恢复',
      success: (res) => {
        if (!res.confirm) return;
        store.setHistory(store.getHistory().filter((r) => r.id !== id));
        this.load();
      },
    });
  },

  onClear() {
    wx.showModal({
      title: '清空历史',
      content: '所有棋谱记录将被删除',
      success: (res) => {
        if (!res.confirm) return;
        store.clearHistory();
        this.load();
      },
    });
  },
});
