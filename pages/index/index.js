import { THEMES, drawPiece } from '../../utils/chess/draw';
import { LEVELS } from '../../utils/chess/ai';
import * as store from '../../utils/chess/store';

Page({
  data: {
    mode: 'pve',
    level: 2,
    side: 'w',
    theme: 0,
    coords: true,
    hints: true,
    anim: true,
    levels: LEVELS,
    levelName: '初级',
    themes: THEMES.map((t) => t.name),
    sides: [
      { key: 'w', name: '执白' },
      { key: 'b', name: '执黑' },
      { key: 'r', name: '随机' },
    ],
    hasSaved: false,
    historyCount: 0,
    decoSize: 120,
  },

  onLoad() {
    this.applySettings();
  },

  onShow() {
    const s = store.getSettings();
    const saved = store.loadCurrent();
    this.setData({
      hasSaved: !!saved && (saved.moves || []).length > 0,
      historyCount: store.getHistory().length,
      level: s.level,
      levelName: (LEVELS.filter((l) => l.key === s.level)[0] || LEVELS[1]).name,
      mode: s.mode,
      side: s.side,
      theme: s.theme,
    });
  },

  onReady() {
    const size = this.data.decoSize;
    wx.createSelectorQuery()
      .in(this)
      .select('#deco')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0] || !res[0].node) return;
        const canvas = res[0].node;
        const dpr = (wx.getSystemInfoSync().pixelRatio || 2);
        canvas.width = size * dpr;
        canvas.height = size * dpr;
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        drawPiece(ctx, 'K', size / 2, size / 2, size * 0.92);
      });
  },

  applySettings() {
    const s = store.getSettings();
    this.setData({
      mode: s.mode,
      level: s.level,
      side: s.side,
      theme: s.theme,
      coords: s.coords,
      hints: s.hints,
      anim: s.anim,
      levelName: (LEVELS.filter((l) => l.key === s.level)[0] || LEVELS[1]).name,
    });
  },

  onSelectMode(e) {
    const mode = e.currentTarget.dataset.mode;
    this.setData({ mode });
    store.saveSettings({ mode });
  },

  onSelectLevel(e) {
    const level = Number(e.currentTarget.dataset.level);
    const item = LEVELS.filter((l) => l.key === level)[0] || LEVELS[1];
    this.setData({ level: item.key, levelName: item.name });
    store.saveSettings({ level: item.key });
  },

  onSelectSide(e) {
    const side = e.currentTarget.dataset.side;
    this.setData({ side });
    store.saveSettings({ side });
  },

  onSelectTheme(e) {
    const theme = Number(e.currentTarget.dataset.index);
    this.setData({ theme });
    store.saveSettings({ theme });
  },

  onToggle(e) {
    const key = e.currentTarget.dataset.key;
    const patch = {};
    patch[key] = e.detail.value;
    this.setData(patch);
    store.saveSettings(patch);
  },

  // 跳转防抖：页面跳转尚未完成前，忽略后续重复点击，避免慢响应时连点造成多次/乱序跳转
  nav(url) {
    if (this._navLock) return;
    this._navLock = true;
    wx.navigateTo({
      url,
      complete: () => {
        this._navLock = false;
      },
    });
  },

  onStart() {
    const { mode, level, side } = this.data;
    this.nav(`/pages/game/game?mode=${mode}&level=${level}&side=${side}`);
  },

  onContinue() {
    this.nav('/pages/game/game?resume=1');
  },

  onGoHistory() {
    this.nav('/pages/history/history');
  },

  onRules() {
    wx.showModal({
      title: '规则速览',
      content:
        '王：任意方向走一格，可王车易位。\n后：横竖斜任意距离。\n车：横竖任意距离。\n象：斜线任意距离。\n马：走“日”字，可越子。\n兵：向前一格，首步可两格，斜吃，可吃过路兵，走到底线升变。\n将杀对方王即获胜；无子可动为逼和。',
      showCancel: false,
      confirmText: '知道了',
    });
  },
});
