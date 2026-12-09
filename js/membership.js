// 멤버십 (12/8): 결제는 iPad 앱의 App Store 결제(StoreKit 2)로만. 웹·Safari에서는 안내만 보여요.
// 서버 기록 없이 기기에서만 판단해요. 앱이 window.lumenibStore({ products, status, event })로 알려 줘요.
import { MEMBERSHIP } from './config.js';

const KEY = 'lumenib.membership';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };

const state = {
  status: read() || { active: false, plan: '', id: '', expires: 0, willRenew: false },
  products: {}, // { [id]: { price, perMonth, period, name } }
  store: null, // { country: 'KOR', currency: 'KRW' } 앱이 알려 준 App Store 나라 (122~)
  loaded: false,
  loadFailed: false,
};
const listeners = new Set();
const waiters = [];

const handler = () => window.webkit?.messageHandlers?.lumenibStore;
export const canBuy = () => !!handler(); // 결제 통로가 있는 앱(121~)
export const status = () => state.status;
export const isMember = () => !!state.status.active && (!state.status.expires || state.status.expires > Date.now());
export const product = (plan) => state.products[MEMBERSHIP[plan]?.id] || null;
export const productsLoaded = () => state.loaded;
export const productsFailed = () => state.loadFailed;
export const storeInfo = () => state.store;
export function onChange(f) { listeners.add(f); return () => listeners.delete(f); }

function post(action, extra = {}) {
  const h = handler();
  if (!h) return false;
  h.postMessage({ action, ...extra });
  return true;
}
// 앱에 물어보고 답(event)이 올 때까지 기다려요
function ask(action, extra, events) {
  return new Promise((res) => {
    if (!post(action, extra)) { res('unavailable'); return; }
    waiters.push({ events, res });
  });
}

export const load = () => { state.loadFailed = false; post('load'); };
export const buy = (plan) => ask('buy', { id: MEMBERSHIP[plan].id }, ['purchased', 'cancelled', 'pending', 'failed']);
export const restore = () => ask('restore', {}, ['restored', 'restoreFailed']);
export const manage = () => post('manage');

// 만료 시각이 지나면 앱에 다시 물어봐요 (12/8: 기간이 끝나도 화면이 한참 그대로이던 것 · 샌드박스는 한 달 = 5분)
let expiryTimer = 0;
function watchExpiry() {
  clearTimeout(expiryTimer);
  const ms = state.status.active && state.status.expires ? state.status.expires - Date.now() : 0;
  if (ms > 0 && ms < 864e5 * 20) expiryTimer = setTimeout(() => { if (!post('status')) listeners.forEach((f) => { try { f({ status: state.status }); } catch {} }); }, ms + 1500);
}
window.lumenibStore = (m) => {
  if (!m) return;
  if (m.products && Object.keys(m.products).length) { state.products = m.products; state.loaded = true; }
  if (m.event === 'loadFailed') state.loadFailed = true;
  if (m.store) state.store = m.store;
  if (m.status) {
    state.status = m.status;
    try { localStorage.setItem(KEY, JSON.stringify(m.status)); } catch {}
    watchExpiry();
  }
  if (m.event) {
    const i = waiters.findIndex((w) => w.events.includes(m.event));
    if (i >= 0) waiters.splice(i, 1)[0].res(m.event);
  }
  listeners.forEach((f) => { try { f(m); } catch (e) { console.warn(e); } });
};

// 앱이면 켤 때 상품·상태를 받아 둬요 (다른 기기에서 산 것 · 해지 · 만료도 여기서 맞춰져요)
if (handler()) load();
// 앱으로 돌아올 때마다 상태를 다시 받아요 (121 앱은 앱 쪽에서 안 알려 줘서 · 12/8)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') post('status'); });
watchExpiry();
