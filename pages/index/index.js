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
  // 注意：setData 即使值没变也会触发整页重渲染，而重渲染会吞掉紧随其后的点击，
  // 所以这里逐字段比对，只提交真正变化的字段；无变化时完全不 setData。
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

  // 选中项辅助：值未变化时直接返回，避免无意义的重渲染吞掉下一次点击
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

  // 跳转期间给即时反馈，并拦截导航进行中的重复点击。
  // 本环境下首次 navigateTo 需要新建页面帧并编译目标页，可能耗时数秒；
  // 期间若不给任何反馈，用户会误以为没点上而反复点击。
  // 注意：只在跳转进行中拦截，success/fail 一定解锁，不会像之前的 _navLock 那样吞掉后续点击。
  navTo(url, tip) {
    if (this._navigating) return;
    this._navigating = true;
    wx.showLoading({ title: tip, mask: true });
    const finish = () => {
      this._navigating = false;
      wx.hideLoading();
    };
    wx.navigateTo({
      url,
      success: finish,
      fail: (err) => {
        finish();
        // 不静默吞掉跳转失败：把真实原因显示出来，便于定位是路由未就绪还是别的问题
        wx.showToast({
          title: (err && err.errMsg) || '跳转失败',
          icon: 'none',
          duration: 3000,
        });
      },
    });
  },

  onStart() {
    const { mode, level, side } = this.data;
    this.navTo(`/pages/game/game?mode=${mode}&level=${level}&side=${side}`, '正在进入…');
  },

  onContinue() {
    this.navTo('/pages/game/game?resume=1', '正在恢复…');
  },

  onGoHistory() {
    this.navTo('/pages/history/history', '正在打开…');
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
