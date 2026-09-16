import { THEMES } from '../../utils/chess/draw';
import { LEVELS } from '../../utils/chess/ai';
import * as store from '../../utils/chess/store';

function levelNameOf(level) {
  return (LEVELS.filter((l) => l.key === level)[0] || LEVELS[1]).name;
}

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
  },

  // 首次进入与每次回到本页都走这里。
  // 逐字段比对，只提交真正变化的字段，避免无意义的重渲染。
  onShow() {
    const s = store.getSettings();
    const saved = store.loadCurrent();
    const next = {
      mode: s.mode,
      level: s.level,
      levelName: levelNameOf(s.level),
      side: s.side,
      theme: s.theme,
      coords: s.coords,
      hints: s.hints,
      anim: s.anim,
      hasSaved: !!saved && (saved.moves || []).length > 0,
      historyCount: store.getHistory().length,
    };

    const patch = {};
    Object.keys(next).forEach((k) => {
      if (this.data[k] !== next[k]) patch[k] = next[k];
    });
    if (Object.keys(patch).length) this.setData(patch);
  },

  // 选中项辅助：值未变化时直接返回，不做无意义的 setData 与写存储
  applyPick(patch, persist) {
    const changed = Object.keys(patch).some((k) => this.data[k] !== patch[k]);
    if (!changed) return;
    this.setData(patch);
    if (persist) store.saveSettings(persist);
  },

  onSelectMode(e) {
    const mode = e.currentTarget.dataset.mode;
    this.applyPick({ mode }, { mode });
  },

  onSelectLevel(e) {
    const level = Number(e.currentTarget.dataset.level);
    const key = (LEVELS.filter((l) => l.key === level)[0] || LEVELS[1]).key;
    this.applyPick({ level: key, levelName: levelNameOf(key) }, { level: key });
  },

  onSelectSide(e) {
    const side = e.currentTarget.dataset.side;
    this.applyPick({ side }, { side });
  },

  onSelectTheme(e) {
    const theme = Number(e.currentTarget.dataset.index);
    this.applyPick({ theme }, { theme });
  },

  onToggle(e) {
    const key = e.currentTarget.dataset.key;
    const value = e.detail.value;
    if (this.data[key] === value) return;
    const patch = {};
    patch[key] = value;
    this.setData(patch);
    store.saveSettings(patch);
  },

  // 跳转不加遮罩、不做入参拦截：
  // 一旦 navigateTo 不回任何回调，遮罩会永久挡住整页，风险高于收益。
  // 只保留失败回调，避免跳转失败时静默无反馈。
  navTo(url) {
    wx.navigateTo({
      url,
      fail: (err) => {
        wx.showToast({
          title: (err && err.errMsg) || '页面跳转失败',
          icon: 'none',
          duration: 3000,
        });
      },
    });
  },

  onStart() {
    const { mode, level, side } = this.data;
    this.navTo(`/pages/game/game?mode=${mode}&level=${level}&side=${side}`);
  },

  onContinue() {
    this.navTo('/pages/game/game?resume=1');
  },

  onGoHistory() {
    this.navTo('/pages/history/history');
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
