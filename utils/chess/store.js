/** 本地存储：设置 / 未完成的对局 / 历史棋谱 */

const K_SETTINGS = 'chess_settings';
const K_CURRENT = 'chess_current';
const K_HISTORY = 'chess_history';

const DEFAULT_SETTINGS = {
  mode: 'pve', // pve 人机 | pvp 双人
  level: 2,
  side: 'w', // 人机模式下玩家执子：w / b / r 随机
  theme: 0,
  coords: true,
  hints: true,
  anim: true,
  flip: false,
};

function read(key, fallback) {
  try {
    const v = wx.getStorageSync(key);
    if (v === '' || v === null || v === undefined) return fallback;
    return v;
  } catch (e) {
    return fallback;
  }
}

function write(key, value) {
  try {
    wx.setStorageSync(key, value);
  } catch (e) {
    // 忽略存储异常
  }
}

export function getSettings() {
  const s = read(K_SETTINGS, {}) || {};
  return Object.assign({}, DEFAULT_SETTINGS, s);
}

export function saveSettings(patch) {
  const next = Object.assign(getSettings(), patch || {});
  write(K_SETTINGS, next);
  return next;
}

export function saveCurrent(game) {
  write(K_CURRENT, game);
}

export function loadCurrent() {
  const g = read(K_CURRENT, null);
  if (!g || !g.startFen) return null;
  return g;
}

export function clearCurrent() {
  try {
    wx.removeStorageSync(K_CURRENT);
  } catch (e) {
    write(K_CURRENT, null);
  }
}

export function getHistory() {
  const list = read(K_HISTORY, []);
  return Array.isArray(list) ? list : [];
}

export function addHistory(record) {
  const list = getHistory();
  list.unshift(record);
  write(K_HISTORY, list.slice(0, 50));
}

export function clearHistory() {
  write(K_HISTORY, []);
}

export function setHistory(list) {
  write(K_HISTORY, list);
}

export function makeId() {
  return `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}
