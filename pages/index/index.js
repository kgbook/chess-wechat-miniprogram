import { THEMES } from '../../utils/chess/draw';
import { LEVELS } from '../../utils/chess/ai';
import * as store from '../../utils/chess/store';

function levelNameOf(level) {
  return (LEVELS.filter((l) => l.key === level)[0] || LEVELS[1]).name;
}

function stamp() {
  const d = new Date();
  const p = (n) => (n < 10 ? `0${n}` : String(n));
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${String(
    d.getMilliseconds(),
  ).padStart(3, '0')}`;
}

// 诊断日志落盘：写到 wx.env.USER_DATA_PATH/diag.log，
// 这样模拟器日志里看不到的事件链路也能从磁盘读出来。
// （临时诊断代码，定位完成后随 mark()/trace 面板一并删除）
const DIAG_NAME = 'diag.log';
function diagFile() {
  try {
    return `${wx.env.USER_DATA_PATH}/${DIAG_NAME}`;
  } catch (e) {
    return '';
  }
}
function diagWrite(line) {
  const f = diagFile();
  if (!f) return;
  try {
    wx.getFileSystemManager().appendFileSync(f, `${line}\n`, 'utf8');
  } catch (e) {
    // 落盘失败不影响页面逻辑，跳过
  }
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
    trace: '', // 临时诊断用，定位完成后删除
  },

  // ===== 临时诊断：把事件时序同时写盘 + 显示在页面上（定位完成后一并删除） =====
  // traceFile 只落盘不 setData，用于高频事件（触摸），避免诊断本身触发重渲染干扰观察。
  traceFile(msg) {
    const line = `${stamp()}  ${msg}`;
    console.log('[chess-diag]', line);
    diagWrite(line);
  },

  mark(msg) {
    const line = `${stamp()}  ${msg}`;
    console.log('[chess-diag]', line);
    diagWrite(line);
    const merged = (this.data.trace ? `${this.data.trace}\n` : '') + line;
    this.setData({ trace: merged.split('\n').slice(-8).join('\n') });
  },

  onLoad() {
    // 每次启动清空诊断文件，保证读到的是本次运行
    try {
      wx.getFileSystemManager().writeFileSync(diagFile(), '', 'utf8');
    } catch (e) {
      /* ignore */
    }
    this.traceFile('=== index onLoad：诊断开始 ===');
    // 记录整个小程序的真实路由变化，判断 navigateTo 到底有没有真的跳过去
    if (typeof wx.onAppRoute === 'function') {
      wx.onAppRoute((res) => this.traceFile(`路由变化 → ${res.path}`));
    }
  },

  // 记录触摸全序列是否被投递到逻辑层（只落盘，不 setData）
  onAnyTouch(e) {
    const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || {};
    this.traceFile(`touchstart 落点=(${Math.round(t.clientX || 0)},${Math.round(t.clientY || 0)})`);
  },

  onAnyTouchEnd(e) {
    const t = (e.changedTouches && e.changedTouches[0]) || {};
    this.traceFile(`touchend 落点=(${Math.round(t.clientX || 0)},${Math.round(t.clientY || 0)})`);
  },

  onAnyTouchCancel(e) {
    const t = (e.changedTouches && e.changedTouches[0]) || {};
    this.traceFile(`touchcancel 落点=(${Math.round(t.clientX || 0)},${Math.round(t.clientY || 0)})`);
  },

  // 根节点挂 bindtap：任何冒泡上来的 tap 都会被记录。
  // 若某次点击有 touchstart 却没有这里，说明 tap 根本没被生成。
  onAnyTap(e) {
    const d = e.detail || {};
    this.traceFile(`tap 冒泡到根节点 落点=(${Math.round(d.x || 0)},${Math.round(d.y || 0)})`);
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
    this.mark('onShow 已执行');
  },

  // 选中项辅助：值未变化时直接返回，避免无意义的重渲染吞掉下一次点击
  applyPick(patch, persist) {
    const changed = Object.keys(patch).some((k) => this.data[k] !== patch[k]);
    this.mark(`点击设置项 ${JSON.stringify(patch)}（变化=${changed}）`);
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
    this.mark(`点击开关 ${key}=${value}`);
    if (this.data[key] === value) return;
    const patch = {};
    patch[key] = value;
    this.setData(patch);
    store.saveSettings(patch);
  },

  // 跳转不做任何输入拦截、也不加遮罩：
  // 若 navigateTo 连回调都不给，遮罩会永久卡住并挡住整页，风险高于收益。
  // 这里只把调用与结果如实记录下来。
  navTo(url, label) {
    // 调用前只落盘、不 setData：避免刚提交渲染就发起跳转，干扰观察
    this.traceFile(`调用 navigateTo（${label}） url=${url}`);
    wx.navigateTo({
      url,
      success: () => this.mark('navigateTo 回调成功'),
      fail: (err) => {
        const msg = (err && err.errMsg) || '未知错误';
        this.mark(`navigateTo 回调失败：${msg}`);
        wx.showToast({ title: msg, icon: 'none', duration: 4000 });
      },
    });
  },

  onStart() {
    this.traceFile('onStart 进入');
    const { mode, level, side } = this.data;
    this.navTo(`/pages/game/game?mode=${mode}&level=${level}&side=${side}`, '开始对局');
  },

  onContinue() {
    this.navTo('/pages/game/game?resume=1', '继续对局');
  },

  onGoHistory() {
    this.navTo('/pages/history/history', '历史棋谱');
  },

  onRules() {
    this.mark('点击 规则速览');
    wx.showModal({
      title: '规则速览',
      content:
        '王：任意方向走一格，可王车易位。\n后：横竖斜任意距离。\n车：横竖任意距离。\n象：斜线任意距离。\n马：走“日”字，可越子。\n兵：向前一格，首步可两格，斜吃，可吃过路兵，走到底线升变。\n将杀对方王即获胜；无子可动为逼和。',
      showCancel: false,
      confirmText: '知道了',
    });
  },
});
