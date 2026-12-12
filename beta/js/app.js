// lumenib 1차 테스트 앱: 화면 흐름
// T1 홈 → T2·T3 본문 고르기 → T4 노트 쓰기 (T5 인용 · T6 이 장 노트 · T7 예전 노트 탭) → 완료 → 홈
import { icon, esc, toast, toastAction, copyText, firstCho, todayISO, fmtFull, fmtShort, fmtMD, fmtHomeTitle } from './util.js';
import * as B from './bible.js';
import * as S from './store.js';
import { Paper, tool, snapForNative, SIZE_RANGE, SIZE_DEFAULT, PEN_STYLES, PEN_OPT_DEFAULT, PEN_OPT_FOR, penSamplePath, PEN_COLORS, HL_COLORS, PEN_SIZES, HL_SIZES, ERASER_SIZES, PEN_PALETTE, HL_PALETTE, MODERN_WEBKIT, PEN_TRIM, penTrim, STAB_MODES, stabMode } from './ink.js';
import { BiblePanel, trBase, trCmp, trChipHTML, trMenuItems, pickTr, verseBodyHTML, nextVerseSel, absV, relV } from './biblepanel.js';
// 역본 메뉴 (12/8): 웹 메뉴로 띄워요 (기본 역본 · 대조 역본 머리글과 부제가 있어서). 고르면 onDone()
function openTrMenu(anchor, onDone) { openMenu(anchor, trMenuItems(), (id) => { if (pickTr(id)) { track('tr_' + id.replace(':', '_')); onDone(); } }); }
import { screen as trackScreen, track, tag, isTracking, trackingPref, setTrackingPref } from './analytics.js';
import * as L from './legal.js';
import * as C from './cloud.js';
import { MIN_APP_BUILD, FEATURE_MIN_BUILD, LATEST_APP_BUILD, MEMBERSHIP, FREE_LIMIT_ENABLED, FREE_NOTES, WEB_BLOCK_ENABLED, APP_STORE_URL, LAUNCH_DATE, TESTER_FREE_UNTIL, TESTER_MIN_NOTES } from './config.js';
import * as M from './membership.js';

const app = document.getElementById('app');
const overlay = document.getElementById('overlay-root');
// 세그먼트 고른 칸 · 토글 손잡이가 옮겨가는 게 보이게 (11/28 민정님)
// 누르면 화면을 통째로 다시 그려서 그냥 두면 새 자리에 바로 나타나요. 그래서 지난 자리를 기억해 두고 거기서 새 자리로 미끄러지게 해요
const motionMem = new Map();
function animateControls() {
  // 화면에서 사라진 세그먼트는 지난 자리를 잊어요: 다른 탭에 갔다 오면 미끄러지지 않고 고른 칸에 바로 (12/5)
  const segsNow = new Set([...document.querySelectorAll('.nl-seg[data-seg]')].map((x) => x.dataset.seg));
  for (const k of motionMem.keys()) if (!k.startsWith('tg:') && !segsNow.has(k)) motionMem.delete(k);
  document.querySelectorAll('.nl-seg[data-seg]').forEach((seg) => {
    const btns = [...seg.querySelectorAll(':scope > button')], idx = btns.findIndex((b) => b.classList.contains('on'));
    if (idx < 0) return;
    let ind = seg.querySelector(':scope > .seg-ind');
    if (!ind) { ind = document.createElement('i'); ind.className = 'seg-ind'; ind.setAttribute('aria-hidden', 'true'); seg.prepend(ind); }
    const place = (b) => { ind.style.width = b.offsetWidth + 'px'; ind.style.transform = `translateX(${b.offsetLeft}px)`; };
    const key = seg.dataset.seg, prev = motionMem.get(key);
    motionMem.set(key, idx);
    if (ind.dataset.at === String(idx)) return;
    const slideFrom = prev != null && prev !== idx && btns[prev] && !ind.dataset.at ? btns[prev] : null;
    // 처음 그릴 때(다른 탭에서 돌아올 때 포함)는 고른 칸에 바로 놓아요. 크기를 재는 순간 0 자리에서 미끄러지는 게 보였어요 (12/5)
    const fresh = !ind.dataset.at && !slideFrom;
    ind.style.transition = 'none';
    place(slideFrom || btns[idx]); void ind.offsetWidth;
    ind.dataset.at = String(idx);
    if (!fresh) { ind.style.transition = ''; place(btns[idx]); }
    else requestAnimationFrame(() => { ind.style.transition = ''; });
  });
  document.querySelectorAll('.st-toggle[data-tg]').forEach((t) => {
    if (t.dataset.done) return;
    t.dataset.done = '1';
    const key = 'tg:' + t.dataset.tg, now = t.classList.contains('on'), prev = motionMem.get(key);
    motionMem.set(key, now);
    if (prev == null || prev === now) return;
    t.classList.toggle('on', prev); void t.offsetWidth; t.classList.toggle('on', now);
  });
}
new MutationObserver(animateControls).observe(document.body, { childList: true, subtree: true });
let cleanup = () => {};
let lastLocation = null; // 본문 고르기에서 마지막으로 본 곳
let curScreen = null;

const PAPERS = [['lined', '줄 종이'], ['blank', '빈 종이'], ['grid', '모눈 종이'], ['dot', '점 종이']];
const OUT_OF_SCOPE = '1차 테스트에서는 아직 열 수 없어요';

// ---------- 공통 ----------
// 화면 모드: 'system'(기본, iPad 설정을 따라요) · 'light' · 'dark' (11/26 민정님)
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
const themeNow = () => (S.settings.theme === 'system' ? (darkMQ.matches ? 'dark' : 'light') : S.settings.theme);
function applyTheme() {
  const t = themeNow();
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]').content = t === 'dark' ? '#000000' : '#f7f7f7';
  // iPad 앱이면 앱 바탕색도 같이 (다음에 켤 때 처음 보이는 색)
  // value = 지금 보이는 모드(예전 빌드용), mode = 고른 설정(system이면 앱이 iPad 설정을 따르게, 44~)
  window.webkit?.messageHandlers?.lumenibNative?.postMessage({ action: 'theme', value: t, mode: S.settings.theme });
  try { syncTopBar(); } catch {} // 첫 화면 전에 불리면 아직 준비 전이에요
}
darkMQ.addEventListener?.('change', () => { if (S.settings.theme === 'system') applyTheme(); });
const otherNotesFor = (passages, exceptId) =>
  S.allNotes().filter((n) => n.id !== exceptId && n.passages.some((p) => passages.some((q) => B.overlaps(p, q))));
const refList = (n, short = true) => (n.passages.length ? B.refsText(n.passages, short) : '본문 없음'); // 장을 넘는 본문은 '말 2:10-3:1'로 묶어요 (12/9)

async function withText(p) {
  if (p.text) return p;
  return { ...p, text: await B.getRange(p, B.trOf(p)) }; // 장을 넘는 인용(toCh)이면 여러 장 (12/9)
}
async function fillTexts(note) {
  note.passages = await Promise.all(note.passages.map(withText));
  note.citations = await Promise.all(note.citations.map(async (c) => ({ ...c, ...(await withText(c)) })));
}

function modal(html, bind) {
  const d = document.createElement('div');
  d.className = 'dim';
  d.innerHTML = html;
  overlay.appendChild(d);
  // 닫을 때 0.15초 흐려지며 사라져요: 앱이 덮는 헤더 줄 막도 같은 시간에 같이 흐려져서 경계가 안 보이게 (66~)
  const close = () => {
    if (d.classList.contains('out')) return;
    d.classList.add('out');
    if (window.__lumenibDim) { try { sendTopBar(); } catch {} }
    setTimeout(() => d.remove(), 150);
  };
  d.addEventListener('click', (e) => { if (e.target === d) close(); });
  bind(d, close);
  return close;
}

// 위 탭 바·설정 버튼은 앱이 그려요 (iPad 기본 유리 모양, 11/26). 웹 탭 바는 자리만 지키고 안 보여요.
// 자리·글자·색을 앱에 보내고, 앱에서 누르면 같은 웹 버튼을 대신 눌러요 (화면마다 하던 일 그대로).
const nativeTop = !!window.webkit?.messageHandlers?.lumenibTopBar;
document.documentElement.classList.toggle('native-top', nativeTop);
document.documentElement.classList.toggle('native-icons', !!window.webkit?.messageHandlers?.lumenibTopIcons); // 노트 쓰기 · 검색까지 앱이 그리는 빌드 (47~)
const nativeGlass = !!window.webkit?.messageHandlers?.lumenibGlass; // 노트 쓰기 · 본문 고르기 위 버튼도 앱 유리 버튼 (48~)
document.documentElement.classList.toggle('native-glass', nativeGlass);
// 68~: 토글·세그먼트 컨트롤도 앱이 iPad 기본 컨트롤로 그려요 (웹 것은 자리만 지키고 숨김, 11/28 민정님)
const nativeCtl = nativeGlass && !!window.__lumenibCtl;
document.documentElement.classList.toggle('native-ctl', nativeCtl);
if (nativeCtl) document.addEventListener('scroll', () => syncTopBar(), true); // 설정 목록이 스크롤되면 자리 다시 보내요
let topRaf = 0, topLast = '';
// 헤더 막(앱)과 콘텐츠 막(웹)을 같은 순간에 (12/8 민정님: 시트·모달 열고 닫을 때 헤더가 먼저 어두워지고 경계가 보였어요).
// 웹은 창을 그리느라 막이 한참(약 0.1초) 늦게 화면에 나와요. 막이 바뀌면 웹이 그 화면을 실제로 내보낸 다음 프레임에 앱에 알리고,
// 웹 막도 그때 흐려지기 시작해요 (둘 다 0.15초 같은 곡선)
let topDimKey = '', topPending = null;
function postTop(m) { window.webkit.messageHandlers.lumenibNative.postMessage({ action: 'topBar', ...m }); }
function syncTopBar() { if (!nativeTop || topRaf) return; topRaf = setTimeout(() => { topRaf = 0; sendTopBar(); }, 16); } // 여러 번 불려도 한 번만
// 앱이 그릴 토글·세그먼트: 자리 + 상태 + 색. 스크롤 칸 밖으로 나간 부분은 앱도 잘라요(clip)
function nativeCtlList(R) {
  if (!nativeCtl) return [];
  const cs = getComputedStyle(document.documentElement), v = (k) => cs.getPropertyValue(k).trim();
  return [...app.querySelectorAll('[data-ctl]')].filter((el) => el.getClientRects().length).map((el) => {
    const sc = el.closest('.st-scroll');
    const clip = sc ? R(sc) : null;
    const base = { act: 'ctl:' + el.dataset.ctl, rect: R(el), clip };
    if (el.classList.contains('st-toggle')) {
      return { ...base, kind: 'switch', on: el.classList.contains('on'), onColor: v('--action-primary'), offColor: v('--border-default'), thumb: document.documentElement.dataset.theme === 'dark' ? v('--bg-panel') : '#ffffff' };
    }
    const btns = [...el.querySelectorAll('button')];
    const on = btns.find((b) => b.classList.contains('on')), c = on ? getComputedStyle(on) : null, c2 = btns[0] ? getComputedStyle(btns.find((b) => b !== on) || btns[0]) : null;
    return { ...base, kind: 'segment', items: btns.map((b) => b.textContent.trim()), sel: btns.indexOf(on), enabled: !el.classList.contains('off'),
      bg: getComputedStyle(el).backgroundColor, selBg: c?.backgroundColor || '', selBorder: c?.borderTopColor || '', fg: c2?.color || '', selFg: c?.color || '', fs: parseFloat(c?.fontSize || 15) };
  });
}
window.lumenibCtl = (act, val) => { // 앱 컨트롤을 바꾸면 같은 웹 단추를 눌러요
  const el = app.querySelector(`[data-ctl="${act}"]`);
  if (!el) return;
  if (el.classList.contains('st-toggle')) { if (el.classList.contains('on') !== !!val) el.closest('.st-row')?.click(); return; }
  el.querySelectorAll('button')[val]?.click();
};
// 막이 겹치면(설정 시트 위 가입 안내 등) 웹은 막 두 장이 겹쳐 더 어두운데, 헤더 줄은 앱 막 한 장이라 밝게 떠 보였어요 (12/8 민정님).
// 앱 막 진하기를 겹친 장 수만큼: 1 − (1 − a)^n
function stackDim(css, n) {
  const m = /rgba?\(([^)]+)\)/.exec(css || ''); if (!m || n < 2) return css;
  const [r, g, b, a = 1] = m[1].split(',').map((x) => parseFloat(x));
  return `rgba(${r}, ${g}, ${b}, ${+(1 - Math.pow(1 - a, n)).toFixed(3)})`;
}
// 헤더 사진 방식 (12/11 시제품, 앱이 __lumenibBarSnap을 줄 때만): 창이 뜨면 앱이 헤더 줄을 사진으로 찍어 주고, 웹이 그 사진을 깔면 앱 헤더를 숨겨요.
// 그러면 어두운 막이 웹 한 장뿐이라 헤더와 내용 사이 경계·시간 차가 생길 수 없어요. 창이 다 닫히면 앱 헤더를 다시 보이고 사진을 치워요.
// 바꿔치기는 막이 없을 때(밝을 때) 일어나는데, 사진이 화면 그대로라 티가 안 나요
const barSnap = { state: 'off', img: null };
const barSnapOn = () => !!window.__lumenibBarSnap && nativeTop && barSnap.state !== 'fail' && localStorage.getItem('lumenib.barSnapOff') !== '1'; // fail: 사진이 안 오면 이번 창은 예전 방식
function postBarSnap(mode, h) { window.webkit.messageHandlers.lumenibNative.postMessage({ action: 'barSnap', mode, h }); }
const unpre = () => overlay.querySelectorAll('.dim.pre').forEach((d) => d.classList.remove('pre'));
window.lumenibBarSnap = (url, h) => {
  if (barSnap.state !== 'taking') return;
  const img = barSnap.img || document.createElement('img');
  img.className = 'bar-snap'; img.alt = ''; img.style.height = h + 'px';
  img.onload = () => requestAnimationFrame(() => requestAnimationFrame(() => { // 사진이 화면에 나온 뒤에 앱 헤더를 숨기고 막을 흐리기 시작
    if (barSnap.state !== 'taking') return;
    barSnap.state = 'on'; postBarSnap('hide');
    requestAnimationFrame(unpre);
  }));
  img.src = url;
  if (!img.parentNode) document.body.appendChild(img);
  barSnap.img = img;
};
function barSnapRestore() {
  if (barSnap.state === 'off') return;
  if (barSnap.state === 'fail') { barSnap.state = 'off'; return; }
  barSnap.state = 'off';
  postBarSnap('show');
  const img = barSnap.img; barSnap.img = null;
  if (img) setTimeout(() => { if (barSnap.state === 'off') img.remove(); else barSnap.img = img; }, 120); // 앱 헤더가 다시 그려진 뒤에 치워요
}
if (window.__lumenibBarSnap && nativeTop) postBarSnap('show'); // 페이지를 새로 불러왔을 때 앱 헤더가 숨겨진 채 남지 않게
if (typeof MutationObserver !== 'undefined') new MutationObserver(() => { if (barSnap.state !== 'off' && !overlay.querySelector('.dim:not(.clear)')) barSnapRestore(); }).observe(overlay, { childList: true });
function sendTopBar() {
  const nav = app.querySelector('.home-nav'), tabs = nav?.querySelector('.home-tabs');
  const gear = nav?.querySelector('[data-act="settings"]');
  const R = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((x) => Math.round(x * 2) / 2); };
  let m = { show: false };
  // 바텀시트·확인 창이 떠 있으면: 66~ 앱은 헤더를 그대로 두고 같은 어두운 막을 위에 덮어요 (11/27 민정님). 그 전 앱은 예전처럼 숨겨요
  const dimEl = [...overlay.querySelectorAll('.dim:not(.out):not(.clear)')].pop(); // .clear: 막 없는 작은 메뉴(종이 종류)는 헤더를 안 어둡게 (12/4)
  const dimOut = !!overlay.querySelector('.dim.out.ndim');
  const dimOn = !!dimEl && !!window.__lumenibDim;
  const splash = document.getElementById('splash');
  const splashOn = splash && !splash.classList.contains('hide');
  let glass = nativeGlass ? [...app.querySelectorAll('[data-glass], [data-native-menu]')].filter((b) => b.getClientRects().length) : [];
  // 헤더 줄(위 버튼들 아래 12까지)은 앱이 어둡게 하고, 웹 막은 그 아래만 (두 번 겹쳐 더 어두워지지 않게)
  // 12/8: 앱 막은 웹 위에 그려져서, 창(설정 시트 등) 윗부분까지 내려오면 창이 회색으로 덮였어요 (북마크 탭 ⋯ · 선택 단추).
  // 앱 막은 창 위쪽 끝까지만, 그 아래 단추는 앱이 그리지 않고 웹 단추를 보여 웹 막이 같이 덮어요
  let dimH = 0;
  app.querySelectorAll('.under-dim').forEach((b) => b.classList.remove('under-dim'));
  if (dimOn) {
    const tb = nav?.querySelector('.home-tabs');
    const els = [...(tb ? [tb] : []), ...glass];
    if (els.length && !splashOn) {
      dimH = Math.ceil(Math.max(...els.map((e) => e.getBoundingClientRect().bottom)) + 12);
      if (barSnapOn()) { // 헤더 사진 방식: 막은 웹이 화면 전체에 (앱 막 없음)
        if (barSnap.state === 'off') {
          barSnap.state = 'taking'; postBarSnap('take', dimH);
          setTimeout(() => { if (barSnap.state === 'taking') { barSnap.state = 'fail'; postBarSnap('show'); topLast = ''; sendTopBar(); unpre(); } }, 400); // 사진이 안 오면 막이 안 보인 채 멈추지 않게
        }
        const snapH = dimH; dimH = 0;
        glass.forEach((b) => { if (b.getBoundingClientRect().bottom > snapH) b.classList.add('under-dim'); }); // 사진 아래로 내려온 단추는 웹 단추로
        if (!dimEl.classList.contains('ndim')) dimEl.classList.add('ndim', 'pre');
        if (barSnap.state === 'on') unpre();
        dimEl.style.setProperty('--ndim-h', '0px');
      } else {
      const panel = dimEl.firstElementChild?.getBoundingClientRect();
      if (panel && panel.height && panel.top < dimH) {
        dimH = Math.max(0, Math.floor(panel.top));
        glass = glass.filter((b) => { const low = b.getBoundingClientRect().bottom > dimH; if (low) b.classList.add('under-dim'); return !low; });
        if (tb && tb.getBoundingClientRect().bottom > dimH) dimH = Math.ceil(tb.getBoundingClientRect().bottom + 12); // 탭 줄보다 위로 올라온 창은 없지만 혹시
      }
      if (!dimEl.classList.contains('ndim')) dimEl.classList.add('ndim', 'pre'); // pre: 앱에 알릴 때까지 안 보이게 (같이 흐려지려고)
      dimEl.style.setProperty('--ndim-h', dimH + 'px');
      }
    }
  }
  if (!splashOn && (dimOn || !overlay.querySelector(':scope > :not(.out):not(.clear)')) && ((nav && tabs && R(tabs)[2] > 0) || glass.length)) {
    const cs = getComputedStyle(document.documentElement), v = (k) => cs.getPropertyValue(k).trim();
    m = {
      winLeft: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--win-left')) || 0,
      dim: (dimH || (dimOn && barSnapOn())) ? stackDim(v('--bg-dim'), overlay.querySelectorAll('.dim.ndim:not(.out):not(.clear)').length) : '', dimH, dimFade: dimOut,
      show: true, box: tabs ? R(tabs) : null, gear: gear ? R(gear) : null, dark: document.documentElement.dataset.theme === 'dark',
      // 오른쪽 아이콘 버튼 전부 (노트 쓰기 · 검색 · 설정): 앱이 같은 유리 버튼으로 그려요 (11/26)
      icons: nativeGlass ? glass.map((b) => {
        const text = b.dataset.glassText ?? (b.querySelector('.nav-ico, svg') && !b.dataset.glassIcon?.startsWith('cl') ? '' : b.textContent.trim());
        if (b.dataset.nativeMenu) { // 웹 단추 위 iPad 기본 메뉴 (50~)
          let items = []; try { items = JSON.parse(b.dataset.nativeMenu); } catch {}
          const m = { act: b.dataset.menuId || 'menu', kind: 'menu', label: b.textContent.trim(), items, rect: R(b), ...(b.dataset.glassGroup ? { group: b.dataset.glassGroup } : {}), ...(b.disabled ? { disabled: true } : {}) };
          if (b.dataset.menuIcon && !window.__lumenibSheet) return m; // 아이콘 단추(⋯)는 72~ 앱만 앱이 그려요
          if (nativeMenuButton) { // 55~: 단추 자체를 앱이 같은 모양으로 그려요 (웹 단추는 숨김)
            const c = getComputedStyle(b);
            m.style = { text: b.textContent.trim(), fg: c.color, bg: c.backgroundColor, fs: parseFloat(c.fontSize), fw: parseFloat(c.fontWeight) || 400, radius: parseFloat(c.borderTopLeftRadius) || 0, pl: parseFloat(c.paddingLeft) || 0, pr: parseFloat(c.paddingRight) || 0, chevron: !!b.querySelector('.nl-ico'),
              ...(b.dataset.menuIcon ? { text: '', chevron: false, icon: b.dataset.menuIcon, glass: !!b.dataset.menuGlass, border: c.borderTopWidth !== '0px' ? c.borderTopColor : '', iconColor: c.color } : {}) };
          }
          return m;
        }
        if (b.dataset.glassKind === 'field') { // 검색 줄 글자 칸: 앱이 유리 캡슐 + 기본 글자 칸으로 (49~)
          const inp = b.querySelector('input'), cs2 = getComputedStyle(document.documentElement);
          return { act: b.dataset.glass, kind: 'field', placeholder: inp.placeholder, value: inp.value, focus: !inp.value, phColor: cs2.getPropertyValue('--text-tertiary').trim(), iconColor: cs2.getPropertyValue('--icon-secondary').trim(), rect: R(b) };
        }
        return { ...(b.dataset.glassGroup ? { group: b.dataset.glassGroup } : {}), act: b.dataset.glass, label: b.getAttribute('aria-label') || text, icon: b.dataset.glassIcon || (b.querySelector('.nav-ico')?.className.match(/ni-([a-z]+)/) || [])[1] || '', text, iw: +b.dataset.glassIw || undefined, ih: +b.dataset.glassIh || undefined, rect: R(b) };
      }).concat(nativeCtlList(R)) : [...(nav?.querySelectorAll('.gear[data-act]') || [])].map((b) => ({ act: b.dataset.act, label: b.getAttribute('aria-label') || '', icon: (b.querySelector('.nav-ico')?.className.match(/ni-([a-z]+)/) || [])[1] || '', rect: R(b) })),
      colors: { primary: v('--text-primary'), secondary: v('--text-secondary'), icon: v('--icon-primary'), pill: v('--bg-tab-active') },
      tabs: [...(tabs?.querySelectorAll('.home-tab') || [])].map((b) => ({ act: b.dataset.act, label: b.textContent.trim(), icon: (b.querySelector('.nav-ico')?.className.match(/ni-([a-z]+)/) || [])[1] || '', on: b.classList.contains('on'), rect: R(b) })),
    };
  }
  const k = JSON.stringify(m);
  if (k === topLast) return;
  topLast = k;
  const dk = (m.dim || '') + '|' + (m.dimFade ? 1 : 0);
  if (topPending || dk !== topDimKey) {
    topDimKey = dk;
    const first = !topPending;
    topPending = m;
    // 열 때는 창을 그리는 무거운 프레임 다음(rAF 두 번), 닫힐 때는 가벼워서 한 번 (시뮬레이터 녹화로 맞춘 값, 12/8)
    const go = () => {
      const p = topPending; topPending = null;
      if (!barSnapOn() || barSnap.state === 'on') unpre(); // 헤더 사진 방식이면 사진이 깔린 뒤에 (lumenibBarSnap)
      if (p) postTop(p);
    };
    if (first) requestAnimationFrame(m.dimFade ? go : () => requestAnimationFrame(go));
    return;
  }
  postTop(m);
}
// iPad 기본 메뉴(50~)에서 고른 항목: 'sort:new'처럼 앞 이름으로 화면이 등록한 처리로 보내요
const menuPick = {};
window.lumenibMenuPick = (id) => { const f = menuPick[id] || menuPick[id.split(':')[0]]; f?.(id); };
// 메뉴가 열려 있는 동안엔 웹 단추를 숨겨요: 앱이 단추 모습을 찍어 메뉴로 펼치고, 닫으면 다시 그 자리로 접어 넣어요 (52~)
window.lumenibMenuShown = (id, open) => { const b = app.querySelector(`[data-menu-id="${id}"]`); if (b) b.style.visibility = open ? 'hidden' : ''; };
const nativeMenuOn = () => nativeGlass && !!window.webkit?.messageHandlers?.lumenibMenu;
const nativeMenuButton = !!window.webkit?.messageHandlers?.lumenibMenuButton; // 메뉴 단추를 앱이 그리는 빌드 (55~)
document.documentElement.classList.toggle('native-menubtn', nativeMenuButton);
// ---------- 메뉴 · 액션시트 (12/1 피그마 Menu · 그룹 / Action Sheet) ----------
// 72~: 메뉴 묶음(구분선)·위험 항목(빨강)·액션시트를 앱이 iPad 기본 모양으로 그려요. 그 전 앱은 구분선 없이 한 줄로
const nativeSheet = () => nativeMenuOn() && !!window.__lumenibSheet;
document.documentElement.classList.toggle('native-sheet', !!window.__lumenibSheet && nativeGlass);
// 피그마 아이콘 (더보기 ⋯ · 휴지통 · 복구 ↵ · 닫기 ×)
const SVG = {
  more: '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z"/></svg>',
  trash: '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M11.747 2.9c.786 0 1.456.571 1.58 1.347l.185 1.153H16.5a.6.6 0 0 1 0 1.2h-.9v8.734a2.267 2.267 0 0 1-2.267 2.266H6.667A2.267 2.267 0 0 1 4.4 15.334V6.6h-.9a.6.6 0 0 1 0-1.2h2.988l.185-1.153A1.6 1.6 0 0 1 8.253 2.9h3.494ZM5.6 6.6v8.734c0 .589.478 1.066 1.067 1.066h6.666c.59 0 1.067-.477 1.067-1.066V6.6H5.6Zm2.9 1.8a.6.6 0 0 1 .6.6v5a.6.6 0 0 1-1.2 0V9a.6.6 0 0 1 .6-.6Zm3 0a.6.6 0 0 1 .6.6v5a.6.6 0 0 1-1.2 0V9a.6.6 0 0 1 .6-.6ZM8.253 4.1a.4.4 0 0 0-.395.337L7.704 5.4h4.592l-.154-.963a.4.4 0 0 0-.395-.337H8.253Z"/></svg>',
  restore: '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M16.25 4.098a.75.75 0 0 1 .75.75v4.167a4.083 4.083 0 0 1-4.083 4.083H5.562l2.052 2.053a.75.75 0 0 1-1.061 1.06l-3.333-3.333a.75.75 0 0 1 0-1.06l3.333-3.334a.75.75 0 0 1 1.061 1.061L5.562 11.598h7.355a2.583 2.583 0 0 0 2.583-2.583V4.848a.75.75 0 0 1 .75-.75Z"/></svg>',
  close: '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  pencil: '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M12.6 4.4l3 3M4 16l.7-3.3 9-9a1.6 1.6 0 0 1 2.3 0l.3.3a1.6 1.6 0 0 1 0 2.3l-9 9L4 16Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  plus: '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  back: '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
// 메뉴 항목: { id, title, on(체크), icon(웹 아이콘 이름), sf(iPad 기호), danger(빨강) } 또는 { divider: true }
const menuItemsHTML = (items) => items.map((m) => m.divider ? '<i class="nl-mdiv" aria-hidden="true"></i>' : m.header ? `<div class="nl-mh">${esc(m.header)}</div>`
  : `<button class="nl-mi${m.on ? ' on' : ''}${m.danger ? ' danger' : ''}${m.sub ? ' has-sub' : ''}" data-mi="${esc(m.id)}">${m.sub ? `<span class="nl-mtx"><span>${esc(m.title)}</span><small>${esc(m.sub)}</small></span>` : `<span>${esc(m.title)}</span>`}${m.on ? NOTE_ICON('tick') : m.icon ? `<span class="nl-mic">${SVG[m.icon] || ''}</span>` : ''}</button>`).join('');
// 앱이면 같은 항목을 iPad 기본 메뉴로 (data-native-menu)
function menuAttr(menuId, items, opt = {}) {
  if (!nativeMenuOn()) return '';
  const full = nativeSheet();
  const list = items.filter((m) => full || !m.divider).map((m) => m.divider ? { divider: true } : { id: m.id, title: m.title, on: !!m.on, ...(m.sf ? { sf: m.sf } : {}), ...(full && m.danger ? { danger: true } : {}), ...(full && m.sheet ? { sheet: m.sheet } : {}) });
  return ` data-menu-id="${menuId}" data-native-menu="${esc(JSON.stringify(list))}"${opt.icon ? ` data-menu-icon="${opt.icon}"` : ''}${opt.glass ? ' data-menu-glass="1"' : ''}`;
}
// 웹 메뉴·액션시트: 누른 단추 바로 아래, 오른쪽 끝을 맞춰 떠요. 바깥을 누르면 닫혀요
let popEl = null, popOff = null;
function closePop() {
  popEl?.remove(); popEl = null;
  if (popOff) { document.removeEventListener('pointerdown', popOff, true); popOff = null; }
  document.querySelectorAll('[data-pop-open]').forEach((b) => b.removeAttribute('data-pop-open'));
}
window.addEventListener('resize', () => closePop());
function openPop(anchor, cls, html, bind, opt = {}) {
  closePop();
  const r = anchor.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'pop ' + cls + (opt.left ? ' pop-left' : '');
  el.innerHTML = html;
  el.style.top = Math.round(r.bottom + 6) + 'px';
  if (opt.left) el.style.left = Math.round(Math.max(12, r.left)) + 'px'; // 단추 왼쪽 끝에 맞춰요 (종이 왼쪽 단추)
  else el.style.right = Math.round(Math.max(12, innerWidth - r.right)) + 'px';
  document.body.appendChild(el);
  anchor.setAttribute('data-pop-open', '');
  popEl = el;
  bind?.(el);
  popOff = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target)) { e.stopPropagation(); e.preventDefault(); closePop(); } };
  document.addEventListener('pointerdown', popOff, true);
}
function openMenu(anchor, items, onPick, opt) {
  if (anchor.hasAttribute('data-pop-open')) { closePop(); return; } // 한 번 더 누르면 닫혀요
  openPop(anchor, 'nl-menu', menuItemsHTML(items), (el) => el.querySelectorAll('[data-mi]').forEach((b) => b.addEventListener('click', () => { closePop(); onPick(b.dataset.mi); })), opt);
}
// 액션시트 (피그마 Action Sheet): 안내 문장 + 큰 단추. 앱(72~)은 iPad 기본 액션시트(단추에서 뜨는 창)
let sheetPick = null;
// 앱이 잰 시간 (예: 확인 창이 뜨는 데 걸린 ms): Clarity 태그 + 시험용 표시를 켠 기기에서는 화면 아래에 바로 보여요
const debugOn = () => { try { return localStorage.getItem('lumenib.debug') === '1'; } catch { return false; } };
const VARIANT_NAME = { morph: '기본', custom: '앱이 그린 창', bare: '웹 없는 기본 화면', snap: '뒤 화면 정지 그림', rect: '일반 창', instant: '움직임 없이' };
window.lumenibPerf = (k, ms, v, wait, anim) => { tag('perf_' + k, Math.round(ms)); track('perf_' + k); if (debugOn()) toast(`[시험${v ? ' · ' + (VARIANT_NAME[v] || v) : ''}] ${k === 'sheet' ? '바깥 터치가 되기까지' : k} ${Math.round(ms)}ms${wait != null ? ` (기다림 ${wait} · 움직임 ${anim})` : ''}`); };
// 시험용 표시 켜고 끄기: 설정 맨 아래 버전 글자를 다섯 번 연달아 누르기 (12/3)
{ let n = 0, t = 0;
  document.addEventListener('click', (e) => {
    if (!e.target.closest?.('.st-ver')) return;
    const now = Date.now(); n = now - t < 600 ? n + 1 : 1; t = now;
    if (n < 5) return;
    n = 0;
    const on = !debugOn();
    try { if (on) localStorage.setItem('lumenib.debug', '1'); else localStorage.removeItem('lumenib.debug'); } catch {}
    toast(on ? '시험용 표시를 켰어요' : '시험용 표시를 껐어요');
  });
}
// 베타 모드 켜고 끄기: 설정 버전 글자를 1.5초 꾹 누르기 (12/4). 켠 기기만 테스트 주소(…/beta/)로 열려요 (index.html 맨 위에서 넘겨요)
{ let lp = 0;
  const cancel = () => clearTimeout(lp);
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest?.('.st-ver')) return;
    cancel();
    lp = setTimeout(() => {
      let on = false;
      try { on = localStorage.getItem('lumenib.beta') !== '1'; if (on) localStorage.setItem('lumenib.beta', '1'); else localStorage.removeItem('lumenib.beta'); } catch {}
      toast(on ? '베타 모드를 켰어요. 베타 화면으로 다시 열어요' : '베타 모드를 껐어요. 실제 화면으로 다시 열어요');
      // 넘어가기 전에 기다리던 저장(기기 · 서버)을 끝내요. 바로 넘어가면 방금 쓴 손글씨가 저장 전이었어요 (12/6 민정님)
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      Promise.all([wait(1200), Promise.race([Promise.all([S.flushNotes?.(), C.pushNow?.()]), wait(5000)]).catch(() => {})]).finally(() => location.reload());
    }, 1500);
  }, { capture: true, passive: true });
  ['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, cancel, { capture: true, passive: true }));
}
window.lumenibSheetPick = (id) => { const f = sheetPick; sheetPick = null; if (id) f?.(id); };
function actionSheet(anchor, { message = '', buttons }, onPick) {
  if (nativeSheet()) {
    const r = anchor.getBoundingClientRect();
    sheetPick = onPick;
    window.webkit.messageHandlers.lumenibNative.postMessage({ action: 'actionSheet', message, buttons, rect: [r.left, r.top, r.width, r.height], anchor: anchor.dataset.menuId || '' });
    return;
  }
  openPop(anchor, 'act-sheet', `${message ? `<p class="as-msg">${esc(message)}</p>` : ''}${buttons.map((b) => `<button class="as-btn${b.danger ? ' danger' : ''}" data-ab="${esc(b.id)}">${esc(b.title)}</button>`).join('')}`,
    (el) => el.querySelectorAll('[data-ab]').forEach((b) => b.addEventListener('click', () => { closePop(); onPick(b.dataset.ab); })));
}
// 정렬 버튼: 앱이면 같은 항목을 iPad 기본 메뉴로 (지금 고른 것엔 체크, 51~)
function sortMenuAttr(sorts, curKey) {
  if (!nativeMenuOn()) return '';
  return ` data-menu-id="sort" data-native-menu="${esc(JSON.stringify(sorts.map(([k, l]) => ({ id: 'sort:' + k, title: l, on: k === curKey }))))}"`;
}
// 창 모드 단추 자리가 바뀌면 앱 유리 단추 자리도 다시 보내요
window.lumenibWinInset = () => {
  // 전체 화면에서도 iPad가 모서리 둥근 자리만큼 작은 값(몇 px)을 줄 때가 있어요. 그건 창 단추가 아니라서 무시해요 (59 피드백: 전체 화면인데 툴바가 줄었음)
  const de = document.documentElement, v = parseFloat(getComputedStyle(de).getPropertyValue('--win-left')) || 0;
  if (v > 0 && v < 30) de.style.removeProperty('--win-left');
  de.classList.toggle('win-mode', v >= 30); try { syncTopBar(); } catch {} requestAnimationFrame(() => window.__fitToolbar?.()); setTimeout(() => window.__fitToolbar?.(), 50); };
window.lumenibDimTap = () => [...overlay.querySelectorAll('.dim:not(.out)')].pop()?.click(); // 앱 헤더 위 어두운 막을 누르면 웹 막을 누른 것처럼 (66~)
window.lumenibTopBar = (act) => { (app.querySelector(`[data-glass="${act}"]`) || app.querySelector(`.home-nav [data-act="${act}"]`))?.click(); };
if (nativeTop) {
  new MutationObserver(syncTopBar).observe(app, { childList: true, subtree: true });
  new MutationObserver(() => { try { sendTopBar(); } catch {} }).observe(overlay, { childList: true }); // 막은 바로 보내요 (웹 막과 앱 막이 같은 순간에 시작하게)
  // 스플래시가 사라질 때(흐려지는 0.35초 동안 같이) 앱 탭 바를 보여요 (46 피드백: 스플래시 위에 탭 바가 떠 있었음)
  const sp = document.getElementById('splash');
  if (sp) new MutationObserver(() => setTimeout(syncTopBar, 120)).observe(sp, { attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', syncTopBar);
  document.addEventListener('scroll', syncTopBar, { capture: true, passive: true });
}

// iPad 앱 표시 (앱에서만 필요한 화면 조정용)
document.documentElement.classList.toggle('ios-app', !!window.webkit?.messageHandlers?.lumenibNative);

// 슬라이더 채워진 부분 표시 (CSS --p)
const fillRange = (r) => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min || 1)) * 100 + '%');
document.addEventListener('input', (e) => { if (e.target.matches?.('input[type=range]')) fillRange(e.target); });
new MutationObserver(() => document.querySelectorAll('input[type=range]').forEach(fillRange)).observe(document.body, { childList: true, subtree: true });

// 필요할 때만 외부 도구를 불러와요 (PDF 만들기)
const _scripts = {};
function loadScript(src) {
  return (_scripts[src] ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => { delete _scripts[src]; fail(new Error('load ' + src)); };
    document.head.appendChild(s);
  }));
}

function go(screen, arg) {
  closePop();
  if (webBlocked()) { closeSettingsSheet(); WebBlockScreen(); window.__lumenibGo = go; return; } // 앱 밖 웹 막기 (12/11)
  // 설정은 화면이 아니라 지금 화면 위에 뜨는 시트예요 (12/8 설정 v6)
  if (screen === 'settings') { if (!curScreen || curScreen === 'onboarding') go('home'); SettingsScreen(arg || {}); window.__lumenibGo = go; return; }
  if (screen === 'pick' && blockNewNote(() => go(screen, arg))) { window.__lumenibGo = go; return; } // 무료 노트 다 씀 → 가입 안내 (12/8)
  closeSettingsSheet();
  // 떠 있던 토스트(예: "노트가 저장됐어요")는 다른 화면으로 가면 그 자리에서 사라져요
  const t = document.getElementById('toast');
  if (t) t.style.left = ''; // 성경 탭은 토스트를 읽기 칸 가운데에 띄워요. 다른 화면에선 원래대로
  if (t?.classList.contains('show')) {
    t.classList.add('leave'); t.classList.remove('show');
    setTimeout(() => t.classList.remove('leave'), 200);
  }
  const leftNote = curScreen === 'note' && screen !== 'note';
  cleanup();
  cleanup = () => {};
  nhClear(); // 새 홈 카드 미리보기 종이 정리
  overlay.innerHTML = '';
  document.body.classList.toggle('noting', screen === 'note');
  curScreen = screen;
  if (leftNote) localNotesNudge(); // 노트 화면에서 나온 직후에만 로그인 안내 (쓰는 중엔 방해돼서, 12/7 민정님)
  if (screen === 'home' && C.currentUser() && Date.now() - C.syncStatus().lastSync > 30000) C.sync();
  if (screen === 'home') setTimeout(testerEndingNotice, 600); // 테스터 무료가 한 달 안에 끝나면 한 번 안내 (12/9)
  trackScreen(screen === 'note' && arg?.noteId ? 'note_view' : screen);
  ({ home: Home, pick: Pick, note: NoteScreen, notes: NotesScreen, bible: BibleScreen, bookmarks: BookmarksScreen, settings: SettingsScreen, onboarding: OnboardingScreen })[screen](arg);
  window.__lumenibGo = go; // 회귀 점검(tools/regression.js)에서 화면을 바로 옮길 때 씀
}

// =========================================================
// T1 홈
// =========================================================
// 새 홈 카드 아래 줄: 짧은 본문 이름 (예: 롬 8:35-37). 본문이 여럿이면 '외 N'
function shortRefs(n) {
  const ps = n.passages || [];
  if (!ps.length) return '';
  return B.refText(ps[0], true) + (ps.length > 1 ? ` 외 ${ps.length - 1}` : '');
}
// 새 홈 카드 미리보기: 노트 화면과 같은 종이(읽기 전용)를 작게 줄여 첫 부분만 보여요.
// 웹이 직접 그려요(앱 글씨 판을 쓰지 않아요). 화면에 붙은 뒤 하나씩 천천히 그려서 홈 여는 속도엔 영향이 없게
let nhPapers = [];
function nhClear() { for (const p of nhPapers) { try { p.destroy(); } catch {} } nhPapers = []; }
function nhThumbs() {
  nhClear();
  const cards = [...app.querySelectorAll('.nh-card')];
  let k = 0;
  const next = async () => {
    const card = cards[k++];
    if (!card || !card.isConnected) return;
    const n0 = S.getNote(card.dataset.note), el = card.querySelector('.nh-ps');
    if (n0 && el) try {
      const n = JSON.parse(JSON.stringify(n0)); // 종이가 노트를 고쳐 쓰지 않게 사본으로
      try { await fillTexts(n); } catch {}
      if (!card.isConnected) return;
      const pv = card.querySelector('.nh-pv'), W = 360, k2 = pv.clientWidth / (W - 40);
      el.style.width = W + 'px'; el.style.height = Math.ceil(pv.clientHeight / k2) + 'px';
      el.style.transform = `translateX(${-20 * k2}px) scale(${k2})`;
      const p = new Paper(el, n, { readonly: true, onChange: () => {}, onHistory: () => {} });
      nhPapers.push(p);
      await p.render();
      // 시안처럼: 본문은 제목 + 앞 두 줄만 보이고, 그 아래는 글씨가 시작하는 곳부터 (12/12)
      // 본문이 길면 실제 종이 그대로는 본문이 미리보기를 다 덮어 글씨가 안 보였어요
      const pg = p.pages?.[0], ps = n.passages || [];
      const strokes = n.pages?.[0]?.strokes || [];
      let firstY = Infinity;
      for (const q of strokes) for (let i = 1; i < q.pts.length; i += 3) if (q.pts[i] < firstY) firstY = q.pts[i];
      for (const c of n.citations || []) if (c.y < firstY) firstY = c.y;
      const HEAD = 50 / k2; // 시안 머리 높이 50 (카드 크기 기준)
      // 종이 칸 안 좌표(줄이기 전 px)로 재요: 본문 칸 아래 끝, 첫 글씨·인용
      const er = el.getBoundingClientRect(), pageEl = el.querySelector('.page'), pr = pageEl?.getBoundingClientRect();
      const toEl = (yScreen) => (yScreen - er.top) / k2;
      const pb = el.querySelector('.passage-block');
      const sc = p.scale || 1, pageTop = pr ? toEl(pr.top) : 20;
      let off = 0;
      if (ps.length && pb) off = toEl(pb.getBoundingClientRect().bottom) + 6 - HEAD;
      if (Number.isFinite(firstY)) { const fy = pageTop + firstY * sc - 12; if (fy > Math.max(off, 0) + pv.clientHeight / k2 * 0.6) off = fy - (ps.length ? HEAD : 0); } // 글씨가 한참 아래에서 시작하면 거기부터
      off = Math.max(0, Math.round(off));
      if (off > 0) {
        el.style.height = Math.ceil(pv.clientHeight / k2 + off) + 'px';
        el.style.transform = `translate(${-20 * k2}px, ${-off * k2}px) scale(${k2})`;
        if (ps.length) {
          const v = (ps[0].text || []).map((x) => x.t).join(' ');
          const head = document.createElement('span');
          head.className = 'nh-head';
          head.innerHTML = `<b>${esc(B.refText(ps[0]) + (ps.length > 1 ? ` 외 ${ps.length - 1}` : ''))}</b><span>${esc(v)}</span>`;
          pv.appendChild(head);
        }
      }
      p.flushPages?.(); p.bgWinCheck?.();
    } catch (e) { console.warn('새 홈 미리보기', e); window.__nhErr = String(e?.stack || e); }
    setTimeout(next, 30);
  };
  setTimeout(next, 60);
}
function Home({ highlight } = {}) {
  const notes = S.allNotes();
  const reading = S.readingArray(B.books());
  const loc = S.settings.bibleLoc; // 이어서 읽기 = 마지막으로 읽던 곳 (없으면 "성경 읽기 · 창세기 1장부터", 11/26 정책 7)
  const recentBm = S.bookmarks().slice().sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, 3); // 최근 북마크 3개
  // 최근 노트: 내가 쓴 노트를 마지막으로 고친 순서대로 먼저, 남는 칸만 예시 노트로 (11/25)
  // 설교 날짜순으로만 고르면 날짜가 최근인 예시 노트에 밀려 방금 쓴 노트가 안 보였어요
  const mine = notes.filter((n) => !n.seed).sort((a, b) => (Number(b.updatedAt) || b.createdAt || 0) - (Number(a.updatedAt) || a.createdAt || 0));
  const loadingMine = pulling() && !mine.length; // 계정 노트를 받는 중: 예시 노트 대신 '불러오고 있어요' (12/11)
  const nh = newHomeTest();
  const recent = loadingMine ? [] : [...mine, ...notes.filter((n) => n.seed)].slice(0, nh ? 5 : 4);
  B.prefetchBooks([...mine.slice(0, 6).flatMap((n) => n.passages.map((p) => p.book)), loc?.book].filter(Boolean)); // 곧 열 노트의 왼쪽 성경을 미리 (12/8 3차)
  const thisYear = String(new Date().getFullYear());
  const mixedYears = recent.some((n) => !n.date.startsWith(thisYear));
  const total = reading.length, read = reading.reduce((a, b) => a + b, 0);
  const pct = Math.round((read / total) * 100);
  const fullBooks = (() => {
    let i = 0, count = 0;
    for (const b of B.books()) { const n = b.verses.length; if (reading.slice(i, i + n).every(Boolean)) count++; i += n; }
    return count;
  })();
  const oldN = B.books().filter((b) => b.testament === 'old').reduce((a, b) => a + b.verses.length, 0);
  const dots = (arr) => arr.map((r) => `<i class="${r ? 'r' : ''}"></i>`).join('');
  const R = 57.6, C = 2 * Math.PI * R;
  const chev = (n) => icon.chevRight.replace('width="24" height="24"', `width="${n}" height="${n}"`);

  // 내비게이션은 줄이는 칸(home-inner) 밖에 둬요: 창이 작아 홈을 줄여도 성경·노트 화면과 같은 높이 (11/25 민정님)
  app.innerHTML = `<div class="home">${tabBar('home')}<div class="home-inner">
    <h1>${fmtHomeTitle()}</h1>
    <div class="home-row1">
      <div class="rc-wrap"><button class="record-card" data-act="record">
        <span class="rc-lines" aria-hidden="true"><i style="top:97px"></i><i style="top:128px"></i><i style="top:159px;left:117px"></i><i style="top:190px"></i><b></b></span>
        <span class="rc-flap" aria-hidden="true"></span>
        <h2>오늘 설교 기록하기</h2>
        <p>말씀 본문을 고르고 바로 필기를 시작해요</p>
        <span class="rc-btn">본문 고르기 →</span>
      </button></div>
      <button class="continue-card" data-act="bible">
        ${loc ? `<h2>이어서 읽기 <small>${esc(B.book(loc.book).name)} ${loc.ch}${unitOf(loc.book)} ${loc.v || 1}절<i class="dot3"></i>${agoText(loc.t)}</small></h2>`
    : '<h2>성경 읽기 <small>창세기 1장부터</small></h2>'}${icon.chevRight}
        <p class="gen81">…</p>
        <div class="bm-row"><b>북마크</b>${recentBm.length ? recentBm.map((b) => `<span class="chip" data-bm="${b.book}|${b.ch}|${b.from}|${b.to}">${esc(B.refText(b, true))}</span>`).join('') : '<span class="bm-empty">성경에서 구절을 골라 북마크하면 여기에 모여요</span>'}</div>
      </button>
    </div>
    <section class="home-sec read-sec">
      <div class="sec-head"><h3>성경 읽기 현황</h3><div class="legend"><span><i style="background:var(--accent-mid)"></i>읽은 장</span><span><i style="background:var(--chart-dot-empty)"></i>안 읽은 장</span></div></div>
      <div class="reading">
        <div class="hero">
          <div class="donut"><svg width="128" height="128" viewBox="0 0 128 128"><circle cx="64" cy="64" r="${R}" fill="none" stroke="var(--chart-track)" stroke-width="12.8"/>${read ? `<circle cx="64" cy="64" r="${R}" fill="none" stroke="var(--accent-mid)" stroke-width="12.8" stroke-dasharray="${(C * read) / total} ${C}" transform="rotate(-90 64 64)" stroke-linecap="round"/>` : ''}</svg><b>${pct}%</b></div>
          <div class="read-num"><small>읽은 장</small><div class="big">${read}<span>/${total.toLocaleString()}</span></div><a data-act="bible-books">66권 중 ${fullBooks}권 다 읽음 ${chev(12)}</a></div>
        </div>
        <div class="matrix">
          <div class="matrix-row"><span>구약</span><div class="dots">${dots(reading.slice(0, oldN))}</div></div>
          <div class="matrix-row"><span>신약</span><div class="dots">${dots(reading.slice(oldN))}</div></div>
        </div>
      </div>
    </section>
    <section class="home-sec recent-sec">
      <div class="sec-head tall"><h3>최근 노트</h3><button class="more-link" data-act="notes">전체보기 ${chev(12)}</button></div>
      ${loadingMine ? pullLine('recent-empty') : recent.length ? '' : '<div class="recent-empty">설교를 기록하면 여기에 최근 노트가 보여요</div>'}
      ${nh ? `<div class="recent-grid nh">${recent.map((n) => `<button class="nh-card ${n.id === highlight ? 'new' : ''}" data-note="${n.id}">
          <span class="nh-pv force-light"><span class="paper-scroll nh-ps"></span></span>
          <span class="nh-meta"><span class="nh-ttl">${esc(n.title || '제목 없음')}</span><span class="nh-sub">${esc(shortRefs(n))}${shortRefs(n) ? '<i></i>' : ''}${mixedYears ? fmtShort(n.date) : fmtMD(n.date)}</span></span></button>`).join('')}</div>` : ''}
      <div class="recent-grid"${nh ? ' hidden' : ''}>${recent.map((n) => {
        // 피그마 Note Card (12/5): 아래 줄 = [분류 배지] 날짜 · 설교자. '같은 본문 N'은 뺐어요
        return `<button class="recent-card ${n.id === highlight ? 'new' : ''}" data-note="${n.id}">
          <span class="ref">${esc(refList(n))}</span>
          <span class="ttl">${esc(n.title || '제목 없음')}</span>
          <span class="meta">${catBadge(S.categoryOf(n))}<span>${mixedYears ? fmtShort(n.date) : fmtMD(n.date)}</span>${n.preacher ? `<i></i><span>${esc(n.preacher)}</span>` : ''}</span></button>`;
      }).join('')}</div>
    </section>
  </div></div>`;
  fitHome();
  if (nh) nhThumbs();
  slideTabPill();
  setTimeout(fitHome, 300); // 앱에서는 상태 표시줄 높이(safe-area)가 조금 늦게 잡혀서 한 번 더
  window.addEventListener('resize', fitHome);
  // 앱을 처음 열 때 상태 표시줄 높이·글꼴·위 탭 바가 300ms보다 늦게 잡히면 간격이 너무 넓게 계산돼 아래 카드가 잘렸어요 (12/4 민정님).
  // 홈·내용 칸 크기가 바뀔 때마다, 글꼴이 다 불러와졌을 때 다시 맞춰요 (간격은 margin이라 다시 재도 크기가 안 바뀌어서 되풀이 안 돼요)
  let fitQ = 0;
  const fitSoon = () => { if (!fitQ) fitQ = setTimeout(() => { fitQ = 0; fitHome(); }, 0); };
  const homeRO = new ResizeObserver(fitSoon);
  { const h = app.querySelector('.home'); if (h) { homeRO.observe(h); h.querySelectorAll(':scope > .home-nav, .home-inner > *').forEach((el) => homeRO.observe(el)); } }
  document.fonts?.ready.then(fitSoon);
  const offResize = () => { window.removeEventListener('resize', fitHome); homeRO.disconnect(); clearTimeout(fitQ); };

  B.getVerses(loc?.book || 1, loc?.ch || 1, loc?.v || 1, loc?.v || 1).then(([v]) => { const el = app.querySelector('.gen81'); if (el && v) el.textContent = v.t; });
  app.querySelectorAll('[data-act="bible"]').forEach((b) => b.addEventListener('click', (e) => {
    // 북마크 칩을 누르면 그 구절로 (잠깐 표시), 카드 나머지는 읽던 곳(없으면 창세기 1장)
    const chip = e.target.closest?.('[data-bm]');
    if (chip) { const [book, ch, from, to] = chip.dataset.bm.split('|').map(Number); track('home_bm_chip'); go('bible', { book, ch, verse: from, flash: { from, to } }); return; }
    go('bible');
  }));
  app.querySelector('[data-act="bible-books"]')?.addEventListener('click', () => go('bible', { books: true }));
  app.querySelectorAll('[data-oos]').forEach((b) => b.addEventListener('click', () => { track('out_of_scope'); toast(OUT_OF_SCOPE); }));
  app.querySelector('[data-act="record"]').addEventListener('click', () => go('pick'));
  app.querySelectorAll('[data-act="notes"]').forEach((b) => b.addEventListener('click', () => go('notes')));
  app.querySelector('.home-nav [data-act="home"]')?.addEventListener('click', () => {});
  app.querySelector('[data-act="settings"]').addEventListener('click', openSettings);
  app.querySelectorAll('[data-note]').forEach((b) => b.addEventListener('click', () => go('note', { noteId: b.dataset.note, from: 'home' })));
  if (highlight) {
    toast('노트가 저장됐어요');
    const t = setTimeout(() => app.querySelector('.recent-card.new')?.classList.remove('new'), 4000);
    cleanup = () => { clearTimeout(t); offResize(); };
  } else cleanup = offResize;
}


// =========================================================
// T8 노트 목록 (11/25) · 피그마 "노트 목록 (11-25, Claude)" 라이트 시안 · 정책 13
// 홈 "최근 노트 · 전체보기"와 위 탭 "노트"가 같은 화면이에요
// =========================================================
// 목록 검색 화면 (노트 · 북마크 공통, 피그마 T8.노트 검색 / T10.북마크 검색, 11/26)
// 위 줄 = 검색창 + 취소. 비어 있으면 최근 검색(모두 지우기), 입력하면 결과. 최근 검색은 이 기기에 10개까지
// =========================================================
function listSearch({ recentKey, placeholder, q, setQ, results, bindResults, onCancel }) {
  const nativeField = !!window.webkit?.messageHandlers?.lumenibSearchField; // 앱이 검색 글자 칸을 그리는 빌드 (49~)
  const recent = () => { try { return JSON.parse(localStorage.getItem(recentKey) || '[]'); } catch { return []; } };
  const saveRecent = (list) => { try { localStorage.setItem(recentKey, JSON.stringify(list.slice(0, 10))); } catch {} };
  let cur = q || '';
  const keep = () => { const t = cur.trim(); if (t) saveRecent([t, ...recent().filter((x) => x !== t)]); };
  app.innerHTML = `<div class="home notes searching"><div class="nl-wrap">
    <div class="ns-bar">
      <label class="nl-search"${nativeField ? ' data-glass="search-field" data-glass-kind="field"' : ''}>${NOTE_ICON('search')}<input type="search" placeholder="${esc(placeholder)}" value="${esc(cur)}" autocomplete="off" enterkeyhint="search"><button type="button" class="bp-search-clear" aria-label="검색어 지우기" ${cur ? '' : 'hidden'}>${icon.x}</button></label>
      <button class="ns-cancel" data-act="search-cancel" aria-label="닫기"${nativeField ? ' data-glass="search-cancel" data-glass-icon="close" data-glass-text=""' : ''}>${SVG.close}</button>
    </div>
    <div class="nl-list ns-list"></div>
  </div></div>`;
  const input = app.querySelector('.ns-bar input'), clear = app.querySelector('.ns-bar .bp-search-clear'), box = app.querySelector('.ns-list');
  const fill = () => {
    const t = cur.trim();
    if (!t) {
      const r = recent();
      box.innerHTML = r.length ? `<section class="ns-recent"><div class="ns-rhead"><h3>최근 검색</h3><button class="ns-clearall" data-act="recent-clear">모두 지우기</button></div>
        ${r.map((x) => `<button class="ns-ritem" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</section>` : '';
      box.querySelector('[data-act="recent-clear"]')?.addEventListener('click', () => { saveRecent([]); fill(); });
      box.querySelectorAll('.ns-ritem').forEach((b) => b.addEventListener('click', () => { set(b.dataset.q); keep(); }));
      return;
    }
    box.innerHTML = results(t);
    bindResults(box, keep);
  };
  const set = (v) => { cur = v; setQ(v); input.value = v; clear.hidden = !v; fill(); };
  input.addEventListener('input', () => set(input.value));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { keep(); input.blur(); } });
  clear.addEventListener('pointerdown', (e) => e.preventDefault());
  clear.addEventListener('click', () => { set(''); input.focus(); });
  app.querySelector('[data-act="search-cancel"]').addEventListener('click', onCancel);
  // 앱 글자 칸에서 친 글자 (입력 중 · 검색 누름)
  window.lumenibSearchInput = (v, submit) => { if (!document.body.contains(input)) return; set(v); if (submit) keep(); };
  fill();
  if (!cur && !nativeField) input.focus();
  return fill; // 결과를 다시 그릴 때 (예: 북마크 본문을 다 불러왔을 때)
}

// =========================================================
// 위 탭 바 (홈·노트 화면 공통). 고른 탭 뒤의 알약은 하나만 있고, 탭을 옮기면 유리알처럼 미끄러져 가요 (11/25)
function tabBar(active, { write = false, search = false } = {}) {
  // 아이콘은 피그마 Icon 페이지의 outline(fill=false) / fill(fill=true) 세트 그대로. 고른 탭만 fill (11/25)
  const ico = (name, on) => `<i class="nav-ico ni-${name}${on ? '-fill' : ''}" aria-hidden="true"></i>`;
  const t = (key, name, label, attrs) => `<button class="home-tab${active === key ? ' on' : ''}" ${attrs}>${ico(name, active === key)}${label}</button>`;
  return `<nav class="home-nav">
    <div class="home-tabs"><span class="tab-pill" aria-hidden="true"></span>
      ${t('home', 'home', '홈', 'data-act="home"')}
      ${t('bible', 'book', '성경', 'data-act="bible"')}
      ${t('notes', 'note', '노트', 'data-act="notes"')}
      ${t('bookmark', 'bookmark', '북마크', 'data-act="bookmarks"')}
    </div>
    ${write ? `<button class="icon-btn gear nav-write${search ? ' with-search' : ''}" data-act="write-note" data-glass="write-note" aria-label="노트 쓰기"><i class="nav-ico gear-ico ni-pen" aria-hidden="true"></i><span class="nav-tip" role="tooltip">노트 쓰기</span></button>` : ''}
    ${search ? '<button class="icon-btn gear nav-search" data-act="search" data-glass="search" aria-label="검색"><i class="nav-ico gear-ico ni-search" aria-hidden="true"></i></button>' : ''}
    <button class="icon-btn gear" data-act="settings" data-glass="settings" aria-label="설정"><i class="nav-ico gear-ico ni-settings" aria-hidden="true"></i></button>
  </nav>`;
}
function bindWriteBtn(btn, onTap) {
  if (!btn) return;
  let t = 0, held = false;
  const hide = () => { clearTimeout(t); btn.classList.remove('tip'); };
  btn.addEventListener('pointerdown', () => { held = false; clearTimeout(t); t = setTimeout(() => { held = true; btn.classList.add('tip'); }, 450); });
  btn.addEventListener('pointerup', () => { clearTimeout(t); if (held) setTimeout(hide, 900); });
  btn.addEventListener('pointercancel', hide);
  btn.addEventListener('pointerleave', () => { if (!held) clearTimeout(t); });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('click', () => { if (held) { held = false; return; } onTap(); });
}
// 바텀시트를 아래로 밀면 닫혀요 (11/26 민정님). 버튼·스테퍼를 누를 땐 그대로 눌리고, 아래로 충분히(또는 빠르게) 밀면 내려가며 닫혀요
function sheetDragClose(sheet, close) {
  if (!sheet) return;
  let y0 = 0, t0 = 0, dy = 0, id = null, moved = false;
  sheet.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    id = e.pointerId; y0 = e.clientY; t0 = performance.now(); dy = 0; moved = false;
  });
  sheet.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    dy = Math.max(0, e.clientY - y0);
    if (!moved && dy > 8) { moved = true; sheet.classList.add('dragging'); try { sheet.setPointerCapture(id); } catch {} }
    if (moved) sheet.style.transform = `translateY(${dy}px)`;
  });
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    if (!moved) return;
    sheet.classList.remove('dragging');
    const v = dy / Math.max(1, performance.now() - t0); // px/ms
    sheet.classList.add('settle');
    if (dy > Math.min(120, sheet.offsetHeight * 0.3) || v > 0.6) {
      sheet.style.transform = `translateY(${sheet.offsetHeight + 40}px)`;
      setTimeout(close, 200);
    } else {
      sheet.style.transform = '';
      setTimeout(() => sheet.classList.remove('settle'), 240);
    }
  };
  sheet.addEventListener('pointerup', end);
  sheet.addEventListener('pointercancel', end);
  // 밀고 난 뒤에 손을 뗀 자리의 버튼이 눌리지 않게
  sheet.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
}
function slideTabPill() {
  // 유리알 미끄러짐 애니메이션은 뺐어요 (11/25 민정님: 노트 화면 버튼을 누를 때마다 알약이 움직였음 · 나중에 네이티브 진짜 유리알로)
  const bar = app.querySelector('.home-tabs'), pill = bar?.querySelector('.tab-pill'), on = bar?.querySelector('.home-tab.on');
  if (!pill || !on) return;
  pill.style.transform = `translateX(${on.offsetLeft}px)`;
  pill.style.width = on.offsetWidth + 'px';
}
const NOTE_ICON = (name) => `<i class="nl-ico nl-${name}" aria-hidden="true"></i>`;
const SORTS = {
  date: [['new', '최신순'], ['old', '오래된순']],
  passage: [['bible', '성경 순서'], ['abc', '가나다순'], ['many', '노트 많은 순']],
};
function NotesScreen() {
  const st = {
    view: S.settings.notesView === 'passage' ? 'passage' : 'date',
    sort: { date: 'new', passage: 'bible', ...(S.settings.notesSort || {}) },
    q: '', selecting: false, sel: new Set(), menu: false, searching: false,
    trash: false, tsel: null, // 휴지통 (12/1): tsel = 고르는 중이면 Set
    cat: S.settings.notesCat || 'all', // 분류 거르기 (12/5): 'all' · 'none' · 분류 id
  };
  // 분류 거르기: 지운 분류를 고르고 있었으면 전체로
  const catSel = () => { if (st.cat !== 'all' && st.cat !== 'none' && !S.findCategory(st.cat)) st.cat = 'all'; return st.cat; };
  const inCat = (n) => { const c = catSel(); if (c === 'all') return true; const k = S.categoryOf(n); return c === 'none' ? !k : k?.id === c; };
  const catLabel = () => { const c = catSel(); return c === 'all' ? '전체' : c === 'none' ? '분류 없음' : S.findCategory(c).name; };
  const catItems = () => { const c = catSel(); return [{ id: 'catf:all', title: '전체', on: c === 'all' }, { divider: true }, ...S.categories().map((k) => ({ id: 'catf:' + k.id, title: k.name, on: c === k.id })), { divider: true }, { id: 'catf:none', title: '분류 없음', on: c === 'none' }, { divider: true }, { id: 'catf:manage', title: '분류 편집', icon: 'pencil', sf: 'pencil' }]; };
  const pickCat = (id) => { if (curScreen !== 'notes') return; if (id === 'catf:manage') return openCatManage(() => { if (st.cat !== 'all' && st.cat !== 'none' && !S.findCategory(st.cat)) { st.cat = 'all'; S.settings.notesCat = 'all'; S.saveSettings(); } render(); }); st.cat = id.slice(5); S.settings.notesCat = st.cat; S.saveSettings(); track('notes_category_filter'); render(); };
  const remember = () => { S.settings.notesView = st.view; S.settings.notesSort = st.sort; S.saveSettings(); };
  const chapName = (p) => `${B.book(p.book).name} ${p.ch}${p.book === 19 ? '편' : '장'}`;
  const matches = (n) => {
    const q = st.q.trim().toLowerCase();
    if (!q) return true;
    const hay = [n.title, n.preacher, refList(n, true), refList(n, false)].join(' ').toLowerCase();
    return q.split(/\s+/).every((w) => hay.includes(w));
  };
  const byDate = (a, b) => (a.date + (a.updatedAt || '')).localeCompare(b.date + (b.updatedAt || ''));

  function groups(notes) {
    if (st.view === 'date') {
      const list = notes.slice().sort(byDate);
      if (st.sort.date === 'new') list.reverse();
      const out = [];
      for (const n of list) {
        const [y, m] = n.date.split('-');
        const key = `${y}-${m}`;
        let g = out.at(-1);
        if (!g || g.key !== key) out.push(g = { key, label: `${y}년 ${Number(m)}월`, notes: [] });
        g.notes.push(n);
      }
      return out;
    }
    // 본문별: 첫 본문의 장으로 묶어요. 본문 없는 노트는 맨 아래 "본문 없음"
    const map = new Map(), none = [];
    for (const n of notes) {
      const p = n.passages[0];
      if (!p) { none.push(n); continue; }
      const key = p.book * 1000 + p.ch;
      if (!map.has(key)) map.set(key, { key, book: p.book, ch: p.ch, label: chapName(p), notes: [] });
      map.get(key).notes.push(n);
    }
    const out = [...map.values()];
    for (const g of out) g.notes.sort((a, b) => (a.passages[0].from || 0) - (b.passages[0].from || 0) || byDate(b, a));
    const bible = (a, b) => a.key - b.key;
    if (st.sort.passage === 'abc') out.sort((a, b) => a.label.localeCompare(b.label, 'ko') || bible(a, b));
    else if (st.sort.passage === 'many') out.sort((a, b) => b.notes.length - a.notes.length || bible(a, b));
    else out.sort(bible);
    if (none.length) out.push({ key: 'none', label: '본문 없음', notes: none.sort(byDate).reverse() });
    return out;
  }

  function card(n) {
    // '같은 본문 N'은 뺐어요 (12/5 정책 13). 아래 줄 맨 앞에 분류 배지 (없으면 안 보임)
    const inTrash = st.trash;
    const on = inTrash ? !!st.tsel?.has(n.id) : st.sel.has(n.id);
    const picking = inTrash ? !!st.tsel : st.selecting;
    const ref = n.passages.length ? esc(refList(n)) : '본문 없음';
    return `<button class="nl-card${on ? ' on' : ''}" data-id="${n.id}">
      <span class="nl-top"><span class="nl-ref">${ref}</span><span class="nl-ttl">${esc(n.title || '제목 없음')}</span></span>
      <span class="nl-meta"><span class="nl-dp">${catBadge(S.categoryOf(n), ' nl-cat')}<span>${inTrash || st.view === 'date' ? fmtMD(n.date) : fmtShort(n.date)}</span>${n.preacher ? `<i class="nl-dot"></i><span>${esc(n.preacher)}</span>` : ''}</span>${inTrash ? `<span class="nl-same">${S.trashLeftDays(n)}일 뒤 삭제</span>` : ''}</span>
      ${picking ? `<span class="nl-check">${NOTE_ICON(on ? 'cb-on' : 'cb-off')}</span>` : ''}
    </button>`;
  }

  let curAll = [];
  // 지금 보이는(검색으로 걸러진) 노트를 다 골랐는지 — 다 골랐으면 버튼이 "선택 해제"
  const allPicked = () => { const ids = S.allNotes().filter(inCat).filter(matches).map((x) => x.id); return ids.length > 0 && ids.every((id) => st.sel.has(id)); };
  function listHTML() {
    const all = curAll = S.allNotes();
    const gs = groups(all.filter(inCat).filter(matches));
    if (!gs.length && all.length && catSel() !== 'all') { // 이 분류로 묶인 노트가 없을 때 (12/5)
      const c = catSel(), nm = c === 'none' ? '' : S.findCategory(c).name;
      return `<div class="nl-empty cat-empty"><p>${c === 'none' ? '분류 없는 노트가 없어요' : `${esc(nm)}${josaRo(nm)} 묶인 노트가 없어요`}</p><button class="nl-btn text" data-act="cat-all">전체 보기</button></div>`;
    }
    const emptyMsg = all.length ? `'${esc(st.q.trim())}'에 맞는 노트가 없어요` : '설교를 기록하면 여기에 최근 노트가 보여요';
    return gs.length ? gs.map((g) => `<section class="nl-group">
        <h3 class="nl-gh">${esc(g.label)}<span>${g.notes.length}</span></h3>
        <div class="nl-grid">${g.notes.map(card).join('')}</div></section>`).join('') : pulling() && !st.q.trim() ? pullLine('nl-empty') : `<p class="nl-empty">${emptyMsg}</p>`;
  }
  // ---------- 검색 (피그마 T8.노트 검색 · 처음 / 결과, 11/26): 공통 listSearch ----------
  function renderSearch() {
    st.refreshSearch = listSearch({
      recentKey: 'lumenib.recentSearch.notes', placeholder: '제목, 설교자, 본문으로 찾기', q: st.q,
      setQ: (q) => { st.q = q; },
      results: (q) => {
        curAll = S.allNotes();
        const hits = curAll.filter(matches).sort(byDate).reverse();
        return hits.length ? `<section class="nl-group"><h3 class="nl-gh">노트<span>${hits.length}</span></h3><div class="nl-grid">${hits.map(card).join('')}</div></section>`
          : `<p class="nl-empty">'${esc(q)}'에 맞는 노트가 없어요</p>`;
      },
      bindResults: (box, keep) => box.querySelectorAll('.nl-card').forEach((c) => c.addEventListener('click', () => { keep(); track('notes_search_open'); go('note', { noteId: c.dataset.id, from: 'notes' }); })),
      onCancel: () => { st.searching = false; st.q = ''; render(); },
    });
  }

  // 더보기(⋯) 메뉴 (피그마 Menu · 그룹): 정렬 + 구분선 + 휴지통
  const moreItems = () => {
    const sorts = SORTS[st.view], cur = sorts.find((x) => x[0] === st.sort[st.view]) || sorts[0];
    return [...sorts.map(([k, l]) => ({ id: 'sort:' + k, title: l, on: k === cur[0] })), { divider: true }, { id: 'trash', title: '휴지통', icon: 'trash', sf: 'trash' }];
  };
  const pickMore = (id) => {
    if (curScreen !== 'notes') return;
    if (id === 'trash') { track('notes_trash_open'); st.trash = true; st.tsel = null; render(); return; }
    if (id.startsWith('sort:')) { st.sort[st.view] = id.slice(5); remember(); track('notes_sort_' + id.slice(5)); render(); }
  };

  // ---------- 휴지통 (12/1 피그마 T8.노트 목록 · 휴지통) ----------
  function renderTrash() {
    const list = S.trashedNotes();
    if (st.tsel) for (const id of [...st.tsel]) if (!list.some((n) => n.id === id)) st.tsel.delete(id);
    const n = st.tsel?.size || 0;
    // 확인 창(액션시트) 내용: 앱(75~)은 메뉴와 함께 받아 두었다가 고르는 즉시 띄워요 (웹을 한 번 거치면 늦게 떴어요, 12/1)
    // 아무것도 안 골랐으면 사진 앱처럼 '모두 복구 / 모두 삭제' (휴지통 전체)
    const all = !n, k0 = n || list.length;
    const sheets = {
      'tr:delete': (k) => ({ message: `${all ? '휴지통의' : '선택한'} 노트 ${k}개가 완전히 삭제돼요. 삭제한 노트는 다시 복구할 수 없어요.`, buttons: [{ id: 'yes', title: `노트 ${k}개 삭제`, danger: true }] }),
      'tr:restore': (k) => ({ buttons: [{ id: 'yes', title: `노트 ${k}개 복구` }] }),
    };
    const sheetOf = (id) => (k0 ? { ...sheets[id](k0), ...(debugOn() ? { debug: true } : {}) } : undefined); // 시험용 표시를 켜면 앱이 띄우는 방식을 번갈아 써요 (79~)
    const delTitle = all ? '모두 삭제' : '삭제', resTitle = all ? '모두 복구' : '복구';
    const trItems = [
      ...(nativeSheet() ? [] : [{ id: 'tr:delete', title: delTitle, icon: 'trash', danger: true, sf: 'trash' }]),
      { id: 'tr:restore', title: resTitle, icon: 'restore', sf: 'arrow.up.bin', sheet: sheetOf('tr:restore') }, // iPad 기호 = 사진 앱 '복구'와 같은 것 (상자에서 위 화살표)
      ...(nativeSheet() ? [{ id: 'tr:delete', title: delTitle, danger: true, sf: 'trash', sheet: sheetOf('tr:delete') }] : []), // iPad는 위험 항목을 맨 아래에 (피그마 iPad 시안)
    ];
    curAll = list;
    app.innerHTML = `<div class="home notes trash"><div class="nl-wrap">
      <header class="tr-head">
        <button class="tr-ib" data-act="tr-back" aria-label="뒤로" data-glass="tr-back" data-glass-icon="back" data-glass-text="">${icon.back}</button>
        <h1 class="tr-title">${st.tsel ? `${n}개 선택됨` : '휴지통'}</h1>
        <div class="tr-right">${st.tsel
          ? `<button class="tr-ib" data-act="tr-more" aria-label="더보기" data-glass-group="tr-right" ${list.length ? '' : 'disabled'}${menuAttr('trmore', trItems, { icon: 'ellipsis', glass: true })}>${SVG.more}</button>
             <button class="tr-ib" data-act="tr-cancel" aria-label="선택 끝내기" data-glass="tr-cancel" data-glass-icon="close" data-glass-text="" data-glass-group="tr-right">${SVG.close}</button>`
          : `<button class="nl-btn outline" data-act="tr-select" ${list.length ? '' : 'disabled'}${list.length ? ' data-glass="tr-select"' : ''}>선택</button>`}</div>
      </header>
      <div class="nl-list tr-list">${list.length ? `<div class="nl-grid">${list.map(card).join('')}</div>` : `<p class="nl-empty">휴지통이 비어 있어요<br><small>지운 노트는 ${S.TRASH_DAYS}일 동안 여기에 있다가 완전히 삭제돼요</small></p>`}</div>
    </div></div>`;
    const $ = (q) => app.querySelector(q);
    $('[data-act="tr-back"]').addEventListener('click', () => { st.trash = false; st.tsel = null; render(); });
    $('[data-act="tr-select"]')?.addEventListener('click', () => { st.tsel = new Set(); render(); });
    $('[data-act="tr-cancel"]')?.addEventListener('click', () => { st.tsel = null; render(); });
    const more = $('[data-act="tr-more"]');
    const pickTr = (id) => {
      if (curScreen !== 'notes' || !st.trash || !st.tsel) return;
      const ids = st.tsel.size ? [...st.tsel] : S.trashedNotes().map((x) => x.id), k = ids.length, anchor = $('[data-act="tr-more"]');
      if (!k) return;
      const confirmed = id.endsWith('!'); // 앱이 확인 창을 직접 띄우고 '삭제'를 누른 뒤 알려 준 것 (75~)
      id = id.replace(/!$/, '');
      const run = {
        'tr:delete': () => { S.eraseNotes(ids); track('notes_trash_erase'); st.tsel = null; render(); toast(`노트 ${k}개를 완전히 삭제했어요`); },
        'tr:restore': () => { if (blockRestore(ids.length)) return; S.untrashNotes(ids); track('notes_trash_restore'); st.tsel = null; render(); toast(`노트 ${k}개를 복구했어요`); },
      }[id];
      if (!run) return;
      if (confirmed) { run(); return; }
      if (anchor) actionSheet(anchor, sheets[id](k), run);
    };
    menuPick.tr = (id) => pickTr(id); // iPad는 메뉴가 단추로 다 접힌 뒤에 알려 줘요 (앱이 기다려요)
    more?.addEventListener('click', () => { if (!more.hasAttribute('data-native-menu') && list.length) openMenu(more, trItems, pickTr); });
    app.querySelectorAll('.nl-card').forEach((c) => c.addEventListener('click', () => {
      const id = c.dataset.id;
      if (!st.tsel) st.tsel = new Set(); // 고르는 중이 아니어도 누르면 그 노트를 골라요
      if (st.tsel.has(id)) st.tsel.delete(id); else st.tsel.add(id);
      render();
    }));
  }

  function render() {
    closePop();
    if (st.trash) { renderTrash(); return; }
    if (st.searching) { renderSearch(); return; }
    const all = S.allNotes();
    const sorts = SORTS[st.view], cur = sorts.find((x) => x[0] === st.sort[st.view]) || sorts[0];
    const n = st.sel.size;
    app.innerHTML = `<div class="home notes"><div class="nl-wrap">
      ${tabBar('notes', { write: !st.selecting, search: !st.selecting })}
      <div class="nl-head">
        ${st.selecting ? `<h1 class="nl-title">${n}개 선택됨</h1>` : `<h1 class="nl-title">노트<span class="nl-count">${all.filter(inCat).length}</span></h1>`}
      </div>
      <div class="nl-controls">
        <div class="nl-left">
        <div class="nl-seg${st.selecting ? ' off' : ''}" role="tablist" data-seg="notes">
          <button class="${st.view === 'date' ? 'on' : ''}" data-view="date">날짜별</button>
          <button class="${st.view === 'passage' ? 'on' : ''}" data-view="passage">본문별</button>
        </div>
        ${st.selecting ? '' : `<button class="nl-dd nl-catdd" data-act="catf"${menuAttr('catf', catItems())}>분류: ${esc(catLabel())}${NOTE_ICON('down')}</button>`}
        </div>
        ${st.selecting ? `<div class="nl-right sel">
          <button class="nl-btn text" data-act="all">${allPicked() ? '선택 해제' : '전체 선택'}</button>
          <button class="nl-btn outline" data-act="cancel">취소</button>
          <button class="nl-btn primary" data-act="del" ${n ? '' : 'disabled'}>삭제</button>
        </div>` : `<div class="nl-right">
          <button class="nl-btn outline nl-more" data-act="more" aria-label="더보기"${menuAttr('more', moreItems(), { icon: 'ellipsis' })}>${SVG.more}</button>
          <button class="nl-btn outline" data-act="select" ${all.length ? '' : 'disabled'}>선택</button>
        </div>`}
      </div>
      <div class="nl-list">${listHTML()}</div>
    </div></div>`;
    bind();
    slideTabPill();
  }

  function bind() {
    app.querySelector('[data-act="home"]').addEventListener('click', () => go('home'));
    app.querySelector('.home-nav [data-act="bible"]')?.addEventListener('click', () => go('bible'));
    app.querySelector('[data-act="settings"]').addEventListener('click', openSettings);
    bindWriteBtn(app.querySelector('[data-act="write-note"]'), () => { track('notes_write_note'); go('pick', { back: 'notes' }); });
    app.querySelector('.home-nav [data-act="search"]')?.addEventListener('click', () => { track('notes_search'); st.searching = true; st.q = ''; st.menu = false; render(); });
    app.querySelectorAll('[data-oos]').forEach((b) => b.addEventListener('click', () => { track('out_of_scope'); toast(OUT_OF_SCOPE); }));
    // 검색바: 본문 고르기 화면(성경 패널) 검색바와 같은 상태 — 포커스(테두리 진하게) · 입력 중(값 + 지우기 ×) · 입력 완료
    // 입력할 때는 목록만 다시 그려서 키보드·커서가 그대로예요
    const input = app.querySelector('.nl-search input');
    if (input) {
      const clear = app.querySelector('.nl-search .bp-search-clear');
      input.addEventListener('input', () => {
        st.q = input.value; clear.hidden = !input.value;
        app.querySelector('.nl-list').innerHTML = listHTML(); bindCards();
      });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); }); // 입력 완료: 키보드 닫힘
      clear.addEventListener('pointerdown', (e) => e.preventDefault()); // 키보드 포커스 유지
      clear.addEventListener('click', () => { input.value = ''; input.dispatchEvent(new Event('input')); input.focus(); });
    }
    app.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
      if (st.selecting || st.view === b.dataset.view) return;
      st.view = b.dataset.view; st.menu = false; remember(); track('notes_view_' + st.view); render();
    }));
    const moreBtn = app.querySelector('[data-act="more"]');
    moreBtn?.addEventListener('click', () => { if (!moreBtn.hasAttribute('data-native-menu')) openMenu(moreBtn, moreItems(), pickMore); });
    menuPick.sort = (id) => pickMore(id);
    menuPick.trash = (id) => pickMore(id);
    const catBtn = app.querySelector('[data-act="catf"]');
    catBtn?.addEventListener('click', () => { if (!catBtn.hasAttribute('data-native-menu')) openMenu(catBtn, catItems(), pickCat); });
    menuPick.catf = (id) => setTimeout(() => pickCat(id), 250); // 앱 메뉴가 단추로 접히는 동안 글자(폭)가 바뀌면 단추가 잘려 보여요 (101, 정렬과 같이)
    app.querySelector('[data-act="select"]')?.addEventListener('click', () => { st.selecting = true; st.menu = false; st.sel.clear(); render(); });
    app.querySelector('[data-act="cancel"]')?.addEventListener('click', () => { st.selecting = false; st.sel.clear(); render(); });
    app.querySelector('[data-act="all"]')?.addEventListener('click', () => {
      const ids = S.allNotes().filter(inCat).filter(matches).map((x) => x.id);
      const allOn = ids.every((id) => st.sel.has(id));
      st.sel = new Set(allOn ? [] : ids); render();
    });
    app.querySelector('[data-act="del"]')?.addEventListener('click', () => {
      const ids = [...st.sel];
      if (!ids.length) return;
      const snap = S.trashNotes(ids);
      track('notes_delete');
      st.selecting = false; st.sel.clear(); render();
      toastAction(`노트 ${ids.length}개를 삭제했어요`, '되돌리기', () => { if (blockRestore(ids.length)) return; S.restoreNotes(snap); track('notes_delete_undo'); if (curScreen === 'notes') render(); }); // 휴지통으로 가요 (30일 뒤 완전히 삭제)
    });
    bindCards();
  }
  function bindCards() {
    app.querySelector('[data-act="cat-all"]')?.addEventListener('click', () => pickCat('catf:all'));
    app.querySelectorAll('.nl-card').forEach((c) => c.addEventListener('click', () => {
      const id = c.dataset.id;
      if (st.selecting) { if (st.sel.has(id)) st.sel.delete(id); else st.sel.add(id); render(); return; }
      go('note', { noteId: id, from: 'notes' });
    }));
  }

  // 메뉴 밖을 누르면 정렬 메뉴를 닫아요
  const off = C.on((w) => { if ((w === 'notes' || w === 'user' || (w === 'pull' && !updatePullLine())) && curScreen === 'notes' && !st.selecting && !st.searching && !st.tsel) render(); });
  cleanup = () => { off?.(); };
  render();
}



// =========================================================
// T10 북마크 탭 (11/26) · 피그마 "북마크 탭 (11-26, Claude)" · 정책 15
// 구성은 노트 목록(T8)과 같아요: 제목 · 검색 · [날짜별 | 본문별] · 정렬 · 선택. 카드 두 열
// =========================================================
const TR_NAME = { krv: '개역한글', nkrv: '개역개정', snb: '표준새번역' }; // 역본 이름 (지금은 개역한글만)
const BM_SORTS = {
  date: [['new', '최신순'], ['old', '오래된순']],
  passage: [['bible', '성경 순서'], ['abc', '가나다순']],
};
const bmText = new Map(); // 카드 본문 (역본·구절별로 한 번만 불러요)
const bmTextKey = (b) => `${b.tr || 'krv'}:${b.book}:${b.ch}:${b.from}-${b.to}`;
function BookmarksScreen() {
  const st = {
    view: S.settings.bmView === 'passage' ? 'passage' : 'date',
    sort: { date: 'new', passage: 'bible', ...(S.settings.bmSort || {}) },
    q: '', selecting: false, sel: new Set(), menu: false, searching: false,
    trash: false, tsel: null, // 휴지통 (12/1): tsel = 고르는 중이면 Set
  };
  const remember = () => { S.settings.bmView = st.view; S.settings.bmSort = st.sort; S.saveSettings(); };
  const keyOf = (b) => bmTextKey(b) + ':' + (b.t || 0);
  const all = () => S.bookmarks();
  // 검색: 구절(짧은·긴 이름)과 본문. 역본과 상관없이 구절 기준
  const matches = (b) => {
    const q = st.q.trim().toLowerCase();
    if (!q) return true;
    const hay = [B.refText(b, true), B.refText(b), bmText.get(bmTextKey(b)) || ''].join(' ').toLowerCase();
    return q.split(/\s+/).every((w) => hay.includes(w));
  };
  const bibleOrder = (a, b) => a.book - b.book || a.ch - b.ch || a.from - b.from || a.to - b.to || (b.t || 0) - (a.t || 0);
  const ymd = (t) => { const d = new Date(t || 0); return [d.getFullYear(), d.getMonth() + 1, d.getDate()]; };
  const pad = (n) => String(n).padStart(2, '0');

  function groups(list) {
    if (st.view === 'date') {
      const l = list.slice().sort((a, b) => (b.t || 0) - (a.t || 0));
      if (st.sort.date === 'old') l.reverse();
      const out = [];
      for (const b of l) {
        const [y, m] = ymd(b.t), key = `${y}-${m}`;
        let g = out.at(-1);
        if (!g || g.key !== key) out.push(g = { key, label: `${y}년 ${m}월`, items: [] });
        g.items.push(b);
      }
      return out;
    }
    // 본문별: 권으로 묶고, 같은 권 안에서는 장·절 순서
    const map = new Map();
    for (const b of list) {
      if (!map.has(b.book)) map.set(b.book, { key: b.book, label: B.book(b.book).name, items: [] });
      map.get(b.book).items.push(b);
    }
    const out = [...map.values()];
    out.forEach((g) => g.items.sort(bibleOrder));
    if (st.sort.passage === 'abc') out.sort((a, b) => a.label.localeCompare(b.label, 'ko') || a.key - b.key);
    else out.sort((a, b) => a.key - b.key);
    return out;
  }

  function card(b) {
    const k = keyOf(b), on = st.sel.has(k);
    const [y, m, d] = ymd(b.t);
    const date = st.view === 'date' ? `${pad(m)}.${pad(d)}` : `${String(y).slice(2)}.${pad(m)}.${pad(d)}`;
    return `<button class="bm-card${on ? ' on' : ''}" data-k="${esc(k)}">
      <span class="bm-top"><span class="bm-rt"><b>${esc(B.refText(b, true))}</b><span class="bm-tr">${esc(TR_NAME[b.tr || 'krv'] || b.tr)}</span></span>${st.selecting ? `<span class="nl-check">${NOTE_ICON(on ? 'cb-on' : 'cb-off')}</span>` : `<span class="bm-date">${date}</span>`}</span>
      <span class="bm-text">${esc(bmText.get(bmTextKey(b)) || '')}</span>
    </button>`;
  }
  const visible = () => all().filter(matches);
  const allPicked = () => { const ks = visible().map(keyOf); return ks.length > 0 && ks.every((k) => st.sel.has(k)); };
  function listHTML() {
    const list = all();
    const gs = groups(list.filter(matches));
    const emptyMsg = list.length ? `'${esc(st.q.trim())}'에 맞는 북마크가 없어요` : '성경을 읽다가 구절을 골라 북마크하면 여기에 모여요';
    return gs.length ? gs.map((g) => `<section class="nl-group">
        <h3 class="nl-gh">${esc(g.label)}<span>${g.items.length}</span></h3>
        <div class="bm-grid">${g.items.map(card).join('')}</div></section>`).join('') : `<p class="nl-empty">${emptyMsg}</p>`;
  }
  // 검색 (피그마 T10.북마크 검색 · 결과, 11/26): 노트와 같은 화면
  function renderSearch() {
    st.refreshSearch = listSearch({
      recentKey: 'lumenib.recentSearch.bookmarks', placeholder: '구절, 본문으로 찾기', q: st.q,
      setQ: (q) => { st.q = q; },
      results: (q) => {
        const hits = all().filter(matches).sort((a, b) => (b.t || 0) - (a.t || 0));
        return hits.length ? `<section class="nl-group"><h3 class="nl-gh">북마크<span>${hits.length}</span></h3><div class="bm-grid">${hits.map(card).join('')}</div></section>`
          : `<p class="nl-empty">'${esc(q)}'에 맞는 북마크가 없어요</p>`;
      },
      bindResults: (box, keep) => box.querySelectorAll('.bm-card').forEach((c) => c.addEventListener('click', () => {
        const b = all().find((x) => keyOf(x) === c.dataset.k);
        if (b) { keep(); track('bm_search_open'); go('bible', { book: b.book, ch: b.ch, verse: b.from, flash: { from: b.from, to: b.to }, from: 'bookmarks' }); }
      })),
      onCancel: () => { st.searching = false; st.q = ''; render(); },
    });
  }
  const bmMore = () => { const sorts = BM_SORTS[st.view], cur = sorts.find((x) => x[0] === st.sort[st.view]) || sorts[0]; return sorts.map(([k, l]) => ({ id: 'sort:' + k, title: l, on: k === cur[0] })); };
  function render() {
    closePop();
    if (st.searching) { renderSearch(); return; }
    const list = all();
    const sorts = BM_SORTS[st.view], cur = sorts.find((x) => x[0] === st.sort[st.view]) || sorts[0];
    const n = st.sel.size;
    app.innerHTML = `<div class="home notes bookmarks"><div class="nl-wrap">
      ${tabBar('bookmark', { search: !st.selecting })}
      <div class="nl-head">
        ${st.selecting ? `<h1 class="nl-title">${n}개 선택됨</h1>` : `<h1 class="nl-title">북마크<span class="nl-count">${list.length}</span></h1>`}
      </div>
      <div class="nl-controls">
        <div class="nl-seg${st.selecting ? ' off' : ''}" role="tablist" data-seg="bm">
          <button class="${st.view === 'date' ? 'on' : ''}" data-view="date">날짜별</button>
          <button class="${st.view === 'passage' ? 'on' : ''}" data-view="passage">본문별</button>
        </div>
        ${st.selecting ? `<div class="nl-right sel">
          <button class="nl-btn text" data-act="all">${allPicked() ? '선택 해제' : '전체 선택'}</button>
          <button class="nl-btn outline" data-act="cancel">취소</button>
          <button class="nl-btn primary" data-act="del" ${n ? '' : 'disabled'}>삭제</button>
        </div>` : `<div class="nl-right">
          <button class="nl-btn outline nl-more" data-act="more" aria-label="더보기"${menuAttr('more', bmMore(), { icon: 'ellipsis' })}>${SVG.more}</button>
          <button class="nl-btn outline" data-act="select" ${list.length ? '' : 'disabled'}>선택</button>
        </div>`}
      </div>
      <div class="nl-list">${listHTML()}</div>
    </div></div>`;
    bind();
    slideTabPill();
  }
  // 카드 본문 불러오기: 처음 한 번 (책 파일은 한 번 받으면 다시 안 받아요)
  async function loadTexts() {
    const need = all().filter((b) => !bmText.has(bmTextKey(b)));
    if (!need.length) return;
    await Promise.all(need.map(async (b) => {
      const vs = await B.getVerses(b.book, b.ch, b.from, b.to, B.trOf(b)).catch(() => []);
      bmText.set(bmTextKey(b), vs.map((v) => v.t).join(' '));
    }));
    if (curScreen === 'bookmarks') {
      if (st.searching) { st.refreshSearch?.(); return; }
      const l = app.querySelector('.nl-list'); if (l) { l.innerHTML = listHTML(); bindCards(); }
    }
  }

  function bind() {
    app.querySelector('.home-nav [data-act="home"]').addEventListener('click', () => go('home'));
    app.querySelector('.home-nav [data-act="bible"]').addEventListener('click', () => go('bible'));
    app.querySelector('.home-nav [data-act="notes"]').addEventListener('click', () => go('notes'));
    app.querySelector('[data-act="settings"]').addEventListener('click', openSettings);
    app.querySelector('.home-nav [data-act="search"]')?.addEventListener('click', () => { track('bm_search'); st.searching = true; st.q = ''; st.menu = false; render(); });
    app.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
      if (st.selecting || st.view === b.dataset.view) return;
      st.view = b.dataset.view; st.menu = false; remember(); track('bm_view_' + st.view); render();
    }));
    const moreBtn = app.querySelector('[data-act="more"]');
    moreBtn?.addEventListener('click', () => { if (!moreBtn.hasAttribute('data-native-menu')) openMenu(moreBtn, bmMore(), (id) => menuPick.sort(id)); });
    menuPick.sort = (id) => { if (curScreen !== 'bookmarks') return; st.sort[st.view] = id.slice(5); st.menu = false; remember(); render(); };
    app.querySelector('[data-act="select"]')?.addEventListener('click', () => { st.selecting = true; st.menu = false; st.sel.clear(); render(); });
    app.querySelector('[data-act="cancel"]')?.addEventListener('click', () => { st.selecting = false; st.sel.clear(); render(); });
    app.querySelector('[data-act="all"]')?.addEventListener('click', () => {
      const ks = visible().map(keyOf), allOn = ks.every((k) => st.sel.has(k));
      st.sel = new Set(allOn ? [] : ks); render();
    });
    app.querySelector('[data-act="del"]')?.addEventListener('click', () => {
      const pick = all().filter((b) => st.sel.has(keyOf(b)));
      if (!pick.length) return;
      const snap = S.removeBookmarks(pick);
      track('bm_delete');
      st.selecting = false; st.sel.clear(); render();
      toastAction(`북마크 ${pick.length}개를 삭제했어요`, '되돌리기', () => { S.restoreBookmarks(snap); track('bm_delete_undo'); if (curScreen === 'bookmarks') render(); });
    });
    bindCards();
  }
  function bindCards() {
    app.querySelectorAll('.bm-card').forEach((c) => c.addEventListener('click', () => {
      const k = c.dataset.k;
      if (st.selecting) { if (st.sel.has(k)) st.sel.delete(k); else st.sel.add(k); render(); return; }
      const b = all().find((x) => keyOf(x) === k);
      if (b) { track('bm_open'); go('bible', { book: b.book, ch: b.ch, verse: b.from, flash: { from: b.from, to: b.to }, from: 'bookmarks' }); } // 그 장을 열고 북마크한 절까지 (선택은 안 해요), 잠깐 표시
    }));
  }

  const outside = (e) => { if (st.menu && !e.target.closest('.nl-sort')) { st.menu = false; render(); } };
  document.addEventListener('pointerdown', outside, true);
  const off = C.on((w) => { if ((w === 'bible' || w === 'user') && curScreen === 'bookmarks' && !st.selecting && !st.searching) { render(); loadTexts(); } });
  cleanup = () => { document.removeEventListener('pointerdown', outside, true); off?.(); };
  render();
  loadTexts();
}

// 상단 바 "북마크" 탭: 어느 화면에서 눌러도 북마크 탭으로 (11/26)
document.addEventListener('click', (e) => { if (e.target.closest?.('.home-nav [data-act="bookmarks"]') && curScreen !== 'bookmarks') go('bookmarks'); });


// =========================================================
// 설정 (11/26) · 피그마 "설정 v3 · 컴포넌트 (11-26, Claude)"
// 왼쪽 = 계정 카드 + 메뉴(읽기 기록 · 화면과 입력 · 도움말 · 앱 정보), 오른쪽 = 고른 페이지(가운데 560)
// 2차로 미룬 것: 문의하기, 사진·이름 바꾸기, 사용한 용량, 모든 노트 PDF, (앱) 화면 켜 두기 네이티브
// =========================================================
const IS_BETA = /\/beta\/[^/]*$/.test(location.pathname); // 베타 주소에서 열렸는지 (12/4)
const APP_VERSION = (window.__lumenibVersion || (C.isNativeApp() ? '1.0' : '1.0 (웹)')) + (IS_BETA ? ' · 베타' : ''); // 앱이 실제 버전·빌드를 알려줘요 (56~). 예전엔 1.0 (40)으로 고정돼 있었어요
const PENCIL_TAP = [
  ['system', 'iPad 설정 따르기'],
  ['undo', '실행 취소'],
  ['switchEraser', '지우개로 바꾸기'],
  ['switchPrevious', '바로 전 도구로 바꾸기'],
  ['none', '아무것도 하지 않기'],
];
const ST_CHEV = '<i class="st-chev" aria-hidden="true"></i>';
const AVATAR_EMPTY = '<svg viewBox="0 0 44 44" aria-hidden="true"><circle class="av-bg" cx="22" cy="22" r="22"/><circle class="av-fg" cx="22" cy="16.72" r="7.92"/><ellipse class="av-fg" cx="22" cy="40.48" rx="15.4" ry="13.2"/></svg>';
window.AVATAR_EMPTY_HTML = AVATAR_EMPTY; // 사진을 못 불러올 때 onerror에서 써요
function avatarHTML(cls = '') {
  const u = C.currentUser();
  // 로그인 전 · 사진이 없을 때(Apple 등) · 사진을 못 불러올 때 = 기본 아바타 (피그마 Avatar type=empty, 11/26 민정님)
  const empty = `<span class="st-avatar empty ${cls}" aria-hidden="true">${AVATAR_EMPTY}</span>`;
  if (!u) return empty;
  const url = C.avatarUrl();
  return url ? `<span class="st-avatar photo ${cls}" aria-hidden="true"><img src="${esc(url)}" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.className='st-avatar empty ${cls}';this.parentNode.innerHTML=AVATAR_EMPTY_HTML"></span>` : empty;
}
function syncLine() {
  const s = C.syncStatus();
  return {
    syncing: '보관하는 중…',
    ok: s.pending ? `보관할 노트 ${s.pending}개 대기 중` : `모두 보관했어요${s.lastSync ? ' · ' + relTime(s.lastSync) : ''}`,
    offline: '인터넷 연결이 없어요. 연결되면 보관해요',
    error: '보관하지 못했어요. 이 기기에는 저장돼 있어요',
    quota: '보관 용량이 다 찼어요',
    off: '',
  }[s.status] || '';
}
// 설정 행 하나: 제목 + 설명 + 오른쪽(값 ›, 토글, 버튼)
const betaGroup = (rows) => (rows.length ? stGroup('베타 점검', rows) : '');
const stRow = ({ act = '', title, sub = '', value = '', chev = false, toggle = null, btn = '', btnAct = '', primary = false, cls = '' }) => `
  <${act || toggle !== null ? 'button' : 'div'} class="st-row ${cls}"${act ? ` data-act="${act}"` : ''}${toggle !== null ? ` role="switch" aria-checked="${toggle}"` : ''}>
    <span class="st-rt"><span class="st-rtt">${title}</span>${sub ? `<span class="st-rts">${sub}</span>` : ''}</span>
    <span class="st-tr">${btn ? `<span class="st-btn${primary ? ' primary' : ''}" data-act="${btnAct}">${btn}</span>` : ''}${value ? `<span class="st-val">${value}</span>` : ''}${chev ? ST_CHEV : ''}${toggle !== null ? `<span class="st-toggle${toggle ? ' on' : ''}"${act ? ` data-tg="${act}"` : ''}><i></i></span>` : ''}</span>
  </${act || toggle !== null ? 'button' : 'div'}>`;
const stGroup = (title, rows) => `<section class="st-group">${title ? `<h4>${title}</h4>` : ''}<div class="st-card">${rows.join('<i class="st-div"></i>')}</div></section>`;
// 확인 창 (피그마 확인 창: 제목 · 설명 · [취소][빨간 아닌 검정 버튼])
function stConfirm(title, desc, yes, onYes) {
  modal(`<div class="modal st-confirm" role="alertdialog"><h3>${title}</h3><p class="desc">${desc}</p>
    <div class="modal-actions"><button class="btn btn-secondary" data-a="no">취소</button><button class="btn btn-primary" data-a="yes">${yes}</button></div></div>`, (d, close) => {
    d.querySelector('[data-a="no"]').addEventListener('click', close);
    d.querySelector('[data-a="yes"]').addEventListener('click', () => { close(); onYes(); });
  });
}

// 고른 사진을 가운데 정사각형으로 잘라 512px JPEG로 (용량 작게)
async function squareJpeg(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const s = Math.min(img.naturalWidth, img.naturalHeight), n = Math.min(512, s);
    const c = document.createElement('canvas'); c.width = c.height = n;
    c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, n, n);
    return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
  } finally { URL.revokeObjectURL(url); }
}

function openSettings(page) { go('settings', { page: typeof page === 'string' ? page : undefined }); }

// 설정 v6 (12/8 피그마 1090:39266): 화면 위에 뜨는 한 칸 시트 (600 · r38 · bg/content). 첫 화면 ✓ = 닫기, 안쪽 화면은 〈 뒤로
// 첫 화면 순서: 계정 카드 · 입력 · 화면 모드 · 예배 중 · 도움말(문의하기 = 메일) · 기록 지우기 · 개인정보 · 약관 · 정보 · 앱 정보
// 아직 없는 것(시안에는 있음): 모든 노트 PDF로 내보내기 · 사용한 용량 · 무료 노트 3개 제한(멤버십은 12/8~)
const ST_TITLE = {
  root: '설정', account: '계정', name: '이름', pencil: 'Apple Pencil', pentrim: '펜 끝 처리', 'reading-books': '권별로 지우기',
  terms: '이용약관', privacy: '개인정보 처리방침', bible: '성경 본문 저작권', licenses: '오픈소스 라이선스', membership: '멤버십',
};
const ST_PARENT = { membership: 'root', account: 'root', name: 'account', pencil: 'root', pentrim: 'root', 'reading-books': 'root', terms: 'root', privacy: 'root', bible: 'root', licenses: 'root' };
const ST_OLD = { 'account-info': 'account', reading: 'root', display: 'root', help: 'root' }; // 예전 페이지 이름 (점검 · 처음 안내 다시 보기)
const ST_ICON_CHECK = '<svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11.5 9.2 15.5 17 7"/></svg>';
// 약관 · 개인정보 처리방침을 다른 창 위에서 열 때 (12/8 민정님: 닫기가 맨 아래에만 있어 당황스러움)
// 설정 하위 화면과 같은 시트: 위 왼쪽 〈 로 닫아요 (아래 확인 단추 없음)
function openLegalSheet(title, html) {
  modal(`<div class="st-sheet st-legal-sheet" role="dialog" aria-label="${esc(title)}"><header class="st-head"><button class="st-hbtn st-back" data-back aria-label="닫기">${ST_ICON_BACK}</button><h2>${esc(title)}</h2><span class="st-hsp"></span></header><div class="st-scroll"><article class="st-legal">${html}</article></div></div>`,
    (d, close) => d.querySelector('[data-back]').addEventListener('click', close));
}
const ST_ICON_BACK = '<svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 4.5 7 11l6.5 6.5"/></svg>';
const INQUIRY_EMAIL = 'lumenib.info@gmail.com';
// 문의하기 (12/8): 메일 쓰기 창에 앱 버전 · 기기 · iPadOS 버전을 미리 넣어요. 메일 앱이 안 열리면 주소를 복사해요
function deviceLine() {
  if (window.__lumenibDevice) return window.__lumenibDevice; // 앱(117~)이 알려 줘요: 'iPad13,1 · iPadOS 18.6'
  const ua = navigator.userAgent, m = /OS (\d+)_(\d+)(?:_(\d+))? like Mac OS X/.exec(ua);
  if (m) return `${/iPad/.test(ua) ? 'iPad' : 'iPhone'} · iPadOS ${m[1]}.${m[2]}${m[3] ? '.' + m[3] : ''}`;
  const v = /Version\/(\d+(?:\.\d+)*)/.exec(ua);
  return (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua) ? 'iPad' : (navigator.platform || '기기')) + (v ? ` · OS ${v[1]}` : '');
}
function openInquiryMail() {
  track('inquiry_mail');
  const body = `\n\n\n---\n앱 버전: ${APP_VERSION}\n기기: ${deviceLine()}\n`;
  const url = `mailto:${INQUIRY_EMAIL}?subject=${encodeURIComponent('[루메닙 문의] ')}&body=${encodeURIComponent(body)}`;
  let left = false;
  const away = () => { left = true; };
  document.addEventListener('visibilitychange', away, { once: true });
  window.addEventListener('blur', away, { once: true });
  const fallback = async () => {
    document.removeEventListener('visibilitychange', away); window.removeEventListener('blur', away);
    if (left || window.__lumenibMailOpened) return;
    const ok = await copyText(INQUIRY_EMAIL);
    toast(ok ? `메일 앱이 없어서 주소를 복사했어요 · ${INQUIRY_EMAIL}` : `메일 주소: ${INQUIRY_EMAIL}`, 3200);
  };
  if (window.webkit?.messageHandlers?.lumenibMail) { window.webkit.messageHandlers.lumenibMail.postMessage({ action: 'mail', url }); return; } // 앱(117~): 메일 앱이 없으면 앱이 window.lumenibMailFailed()를 불러요
  const a = document.createElement('a'); a.href = url; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(fallback, 1200);
}
window.lumenibMailFailed = async () => { const ok = await copyText(INQUIRY_EMAIL); toast(ok ? `메일 앱이 없어서 주소를 복사했어요 · ${INQUIRY_EMAIL}` : `메일 주소: ${INQUIRY_EMAIL}`, 3200); };
// 최신 버전 안내: 앱 빌드가 config LATEST_APP_BUILD 이상이면 '최신 버전이에요'
const versionLine = () => {
  const b = appBuild();
  if (b === Infinity) return `버전 ${APP_VERSION}`;
  return `버전 ${APP_VERSION} · ${b >= LATEST_APP_BUILD ? '최신 버전이에요' : '새 버전이 있어요'}`;
};

// 멤버십 (12/8 피그마 1093:41141 · 1090:43863 · 가입 안내 1093:44957). 결제는 앱(121~)의 App Store 결제로만.
// 웹·Safari·예전 앱은 가입 단추 없이 안내만 (한국 스토어는 바깥 결제 링크 안 돼요)
// 무료 노트 제한 (11/26 정책 · 12/9 바뀜): 멤버십이 아니면 지우지 않은 노트 3개까지(휴지통은 안 세요) · 지우기는 돼요. 이미 있는 노트는 그대로 보고 고쳐요(새로 만들기만 막아요).
// config FREE_LIMIT_ENABLED가 꺼져 있으면 아무도 안 막아요. 베타 주소에서는 이 기기만 켜 볼 수 있어요 (설정 → 베타 점검)
const FREE_KEY = 'lumenib.freeLimitTest';
const freeLimitTest = () => (IS_BETA || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) && localStorage.getItem(FREE_KEY) === '1';
const freeLimitOn = () => FREE_LIMIT_ENABLED || freeLimitTest();
// 앱 밖 웹 막기 (12/11, 기준은 js/config.js WEB_BLOCK_ENABLED). 앱 안 · 내 컴퓨터 점검 환경은 늘 열려요
// 새 홈 미리보기 (12/12 민정님): 최근 노트 카드에 실제 노트 첫 부분을 작게 보여 주는 새 홈 시안을, 실제 노트로 시험해요. 베타·이 기기에서만
const NEWHOME_KEY = 'lumenib.newHomeTest';
const newHomeTest = () => (IS_BETA || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) && localStorage.getItem(NEWHOME_KEY) === '1';
const WEB_BLOCK_KEY = 'lumenib.webBlockTest';
const devHost = () => /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const webBlockTest = () => IS_BETA && localStorage.getItem(WEB_BLOCK_KEY) === '1';
const webBlocked = () => !C.isNativeApp() && !devHost() && (WEB_BLOCK_ENABLED || webBlockTest());
function WebBlockScreen() {
  curScreen = 'webblock';
  const user = C.currentUser(), n = S.userNoteCount();
  const keep = !user && n > 0
    ? `<p class="wb-note">이 브라우저에 노트 ${n}편이 있어요. 로그인해서 보관하면 iPad 앱에서 같은 계정으로 로그인했을 때 그대로 보여요.</p><button class="btn btn-l btn-primary" data-a="login">로그인해서 보관하기</button>`
    : user ? `<p class="wb-note">이 계정의 노트는 iPad 앱에서 같은 계정으로 로그인하면 그대로 볼 수 있어요.</p>` : '';
  app.innerHTML = `<div class="ob ob-webblock"><div class="ob-mid">
    <h1>루메닙은 iPad 앱에서 쓸 수 있어요</h1>
    <p>Apple Pencil로 성경 본문 위에 설교 노트를 쓰는 iPad 앱이에요.</p>
    ${APP_STORE_URL ? `<a class="btn btn-l ${keep ? '' : 'btn-primary'}" href="${APP_STORE_URL}" target="_blank" rel="noopener">App Store에서 받기</a>` : '<p class="wb-note">App Store 출시를 준비하고 있어요.</p>'}
    ${keep}
    ${webBlockTest() ? '<button class="btn btn-l" data-a="test-off">막기 시험 끄기 (베타)</button>' : ''}
  </div><nav class="wb-links"><a href="terms.html">이용약관</a><a href="privacy.html">개인정보 처리방침</a><a href="support.html">문의</a></nav></div>`;
  app.querySelector('[data-a="login"]')?.addEventListener('click', () => openLogin());
  app.querySelector('[data-a="test-off"]')?.addEventListener('click', () => { localStorage.removeItem(WEB_BLOCK_KEY); location.reload(); });
}
window.__lumenibWebBlock = { blocked: () => webBlocked(), screen: () => WebBlockScreen() }; // 회귀 점검용
// 테스터 무료 (12/9 민정님): 출시 기준일 전에 쓴, 지우지 않은 노트가 TESTER_MIN_NOTES(4)개 이상인 사람은 무료 기간(출시 + 1년)이 끝날 때까지 제한 없이 써요.
// 로그인한 사람: 서버가 판단해서 testers 표에 적어요(계정도 출시 전에 만든 것 · 노트 시각도 서버 기록). 앱은 읽기만 해서 스스로 바꿀 수 없어요.
// 로그인 안 한 사람: 이 기기에서 출시 뒤 처음 볼 때 한 번 판단해서 기기에 기억해요(나중에 노트를 지워도 그대로).
// 베타 주소에서는 설정 → 베타 점검 → '테스터 상태 시험'으로 이 기기만 테스터 · 곧 끝남 · 끝남을 골라 볼 수 있어요
const TESTER_KEY = 'lumenib.testerTest';
const TESTER_TEST = [['', '자동(실제 기준)'], ['tester', '테스터'], ['soon', '테스터 · 곧 끝남'], ['expired', '테스터 기간 끝남']];
const kstDay = (ymd) => (ymd ? Date.parse(ymd + 'T00:00:00+09:00') || 0 : 0);
const testerDates = () => (testerTest() === 'dates' ? (localStorage.getItem('lumenib.testerDates') || '').split(',').map(Number) : []); // 점검용 [출시, 끝]
const launchMs = () => testerDates()[0] || kstDay(LAUNCH_DATE);
function testerUntilMs() {
  if (testerDates()[1]) return testerDates()[1];
  if (TESTER_FREE_UNTIL) return kstDay(TESTER_FREE_UNTIL);
  const l = launchMs(); if (!l) return 0;
  const d = new Date(l); d.setFullYear(d.getFullYear() + 1); return d.getTime();
}
const testerTest = () => ((IS_BETA || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) && localStorage.getItem(TESTER_KEY)) || '';
// 테스터면 { until: 끝나는 시각(이 시각 0시에 끝나요), soon: 한 달 안에 끝남 }, 아니면 null
function testerInfo() {
  const m = testerTest();
  let until = 0;
  if (m === 'tester') until = Date.now() + 200 * DAY;
  else if (m === 'soon') until = Date.now() + 20 * DAY;
  else if (m === 'expired') return null;
  else if (C.currentUser()) { until = C.testerUntil(); if (!until || Date.now() >= until) return null; } // 서버 testers 표 기준
  else {
    const l = launchMs(); until = testerUntilMs();
    if (!l || !until || Date.now() >= until) return null;
    {
      const seen = 'lumenib.testerSeen.' + l;
      if (!localStorage.getItem(seen)) {
        if (Date.now() < l || S.notesBefore(l) < TESTER_MIN_NOTES) return null; // 판단은 출시 뒤 처음 볼 때 한 번
        localStorage.setItem(seen, '1');
      }
    }
  }
  return { until, soon: until - Date.now() < 30 * DAY };
}
// 베타 '무료 노트 3개 제한 시험'(12/11 민정님): 켜면 이 기기를 그냥 무료 사용자로 봐요. 멤버십(구매 시험)·서버 테스터 기록은 무시.
// '테스터 상태 시험'을 고르면 그 상태를 따라요
const freeLimited = () => freeLimitOn() && (freeLimitTest() && !testerTest() && localStorage.getItem('lumenib.freeLimitReal') !== '1' ? true : !M.isMember() && !testerInfo()); // freeLimitReal: 회귀 점검이 실제 규칙(멤버십·테스터)을 볼 때
// 무료 기간이 한 달 안에 끝나면 한 번 알려 드려요 (기기마다 한 번)
function testerEndingNotice() {
  if (!freeLimitOn() || M.isMember()) return;
  const t = testerInfo(); if (!t?.soon) return;
  const key = 'lumenib.testerNotice.' + ymd(t.until);
  if (localStorage.getItem(key)) return;
  localStorage.setItem(key, '1');
  track('tester_ending_notice');
  modal(`<div class="modal ms-limit" role="alertdialog"><h3>테스터 무료 기간이 곧 끝나요</h3><p class="desc">${ymd(t.until - DAY)}까지 노트를 제한 없이 쓸 수 있어요. 그 뒤에는 무료로 노트 ${FREE_NOTES}개까지 쓸 수 있고, 멤버십에 가입하면 계속 제한 없이 써요. 지금 있는 노트는 그대로 보고 고칠 수 있어요.</p>
    <div class="modal-actions">${M.canBuy() ? '<button class="btn" data-a="ok">확인</button><button class="btn btn-primary" data-a="join">멤버십 보기</button>' : '<button class="btn btn-primary" data-a="ok">확인</button>'}</div></div>`, (d, close) => {
    d.querySelector('[data-a="ok"]').addEventListener('click', close);
    d.querySelector('[data-a="join"]')?.addEventListener('click', () => { close(); openMembershipJoin(); });
  });
}
function blockNewNote(then) {
  if (!freeLimited() || S.userNoteCount() < FREE_NOTES) return false;
  openFreeLimit('new', then); return true;
}
// 무료도 노트를 지울 수 있어요 (12/9 민정님). 대신 휴지통에서 꺼내 3개를 넘게 되면 꺼내기 전에 멤버십 안내
function blockRestore(k) { if (!freeLimited() || S.userNoteCount() + k <= FREE_NOTES) return false; openFreeLimit('restore'); return true; }
const FREE_COPY = {
  new: { title: `무료 노트 ${FREE_NOTES}개를 다 썼어요`, sub: '멤버십에 가입하면 노트를 개수 제한 없이 쓸 수 있어요.' },
  restore: { title: `무료로는 노트 ${FREE_NOTES}개까지 둘 수 있어요`, sub: `꺼내면 노트가 ${FREE_NOTES}개를 넘어요. 다른 노트를 지우거나, 멤버십에 가입하면 개수 제한 없이 쓸 수 있어요.` },
};
function openFreeLimit(kind, then) {
  track('free_limit_' + kind);
  if (M.canBuy()) { openMembershipJoin(() => { if (M.isMember()) then?.(); }, FREE_COPY[kind]); return; }
  // 결제할 수 없는 곳(웹 · Safari · 예전 앱): 안내만. 지금 노트는 그대로 보고 고칠 수 있어요
  const how = C.isNativeApp() ? '앱을 최신 버전으로 업데이트하면 멤버십에 가입할 수 있어요.' : '멤버십은 iPad 앱에서 App Store로 가입할 수 있어요.';
  modal(`<div class="modal ms-limit" role="alertdialog"><h3>${FREE_COPY[kind].title}</h3><p class="desc">${FREE_COPY[kind].sub} ${how} 지금 있는 노트는 그대로 보고 고칠 수 있어요.</p>
    <div class="modal-actions"><button class="btn btn-primary" data-a="ok">확인</button></div></div>`, (d, close) => d.querySelector('[data-a="ok"]').addEventListener('click', close));
}
const ymd = (ms) => { const d = new Date(ms); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
const APPLE_EULA = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
// 바깥 주소 열기: 앱(117~)은 Safari로, 웹은 새 창으로
function openExternal(url) {
  const h = window.webkit?.messageHandlers?.lumenibMail;
  if (h) { h.postMessage({ action: 'mail', url }); return; }
  window.open(url, '_blank', 'noopener');
}
const planWord = (plan) => (plan === 'monthly' ? '한 달' : '1년');
function membershipGroup() {
  const ms = M.status();
  if (M.isMember()) {
    const sub = ms.willRenew ? `${ymd(ms.expires)}까지 · ${planWord(ms.plan)}마다 자동으로 갱신돼요` : `${ymd(ms.expires)}까지 쓸 수 있어요 · 자동 갱신을 해지했어요`;
    return stGroup('멤버십', [stRow({ act: 'go-membership', title: '멤버십 이용 중', sub, chev: true })]);
  }
  const tester = freeLimitOn() && testerInfo();
  if (tester) {
    const end = ymd(tester.until - DAY);
    const tsub = tester.soon ? `${end}에 무료 기간이 끝나요 · 그 뒤에는 노트 ${FREE_NOTES}개까지 무료예요` : `${end}까지 노트를 제한 없이 쓸 수 있어요`;
    return stGroup('멤버십', [stRow({ title: '테스터 무료로 쓰는 중', sub: tsub, ...(M.canBuy() ? { btn: '멤버십 가입', btnAct: 'join', primary: tester.soon } : {}) })]);
  }
  const freeSub = freeLimitOn() ? `노트 ${FREE_NOTES}개 중 ${Math.min(S.userNoteCount(), FREE_NOTES)}개를 썼어요` : '멤버십에 가입하면 노트를 개수 제한 없이 쓸 수 있어요';
  if (M.canBuy()) return stGroup('멤버십', [stRow({ title: '무료로 쓰는 중', sub: freeSub, btn: '멤버십 가입', btnAct: 'join', primary: true })]);
  const sub = C.isNativeApp() ? '앱을 최신 버전으로 업데이트하면 멤버십에 가입할 수 있어요' : '멤버십은 iPad 앱에서 App Store로 가입할 수 있어요';
  return stGroup('멤버십', [stRow({ title: '무료로 쓰는 중', sub: freeLimitOn() ? `${freeSub} · ${sub}` : sub })]);
}
const priceOf = (plan) => M.product(plan)?.price || '';
function membershipPage() {
  const ms = M.status();
  if (!M.isMember()) return `<section class="st-group">${stGroup('멤버십', [stRow({ title: '이용 상태', value: '이용 안 함' })]).replace(/^<section class="st-group">|<\/section>$/g, '')}</section>`;
  const price = priceOf(ms.plan);
  return stGroup('멤버십', [
    stRow({ act: 'ms-manage', title: '이용 상태', value: ms.willRenew ? '이용 중' : '해지 예정', chev: true }),
    stRow({ title: ms.willRenew ? '다음 결제일' : '이용 종료일', value: ymd(ms.expires) }),
    ...(price ? [stRow({ title: '결제 금액', value: `${ms.plan === 'monthly' ? '월' : '연'} ${esc(price)}` })] : []),
  ]) + stGroup('', [stRow({ act: 'ms-manage', title: '구독 관리', sub: '해지하거나 결제 수단을 바꾸려면 App Store로 이동해요', chev: true })]);
}
// 가입 안내 (모달): 연간 · 월간 고르기, 가격은 App Store가 알려 준 그대로(displayPrice)
function openMembershipJoin(onDone, head) {
  if (!M.canBuy()) return;
  track('membership_join_open');
  let plan = 'yearly', busy = false;
  if (!M.productsLoaded()) M.load();
  modal(`<div class="modal content ms-join" role="dialog" aria-label="루메닙 멤버십"></div>`, (d, close) => {
    const m = d.querySelector('.ms-join');
    const draw = () => {
      const ok = M.productsLoaded();
      const card = (k) => {
        const p = M.product(k), y = k === 'yearly';
        const price = p ? `${y ? '연' : '월'} ${esc(p.price)}` : '…';
        const sub = y ? (MEMBERSHIP.yearly.sub || '') + (p?.perMonth ? `<br>한 달에 ${esc(p.perMonth)}꼴` : '') : '매달 결제';
        return `<button class="ms-plan${plan === k ? ' on' : ''}" data-plan="${k}" role="radio" aria-checked="${plan === k}"><span class="ms-pl"><b>${y ? '1년 멤버십' : '1개월 멤버십'}</b><small>${sub}</small></span><span class="ms-pr">${price}</span></button>`;
      };
      m.innerHTML = `<h3>${head ? esc(head.title) : '루메닙 멤버십'}</h3><p class="sub">${head ? esc(head.sub) : '노트를 개수 제한 없이 쓰세요.'}</p>
        <div class="ms-perks"><div><i>✓</i><span><b>노트를 개수 제한 없이 써요</b><small>무료로는 노트 3개까지 쓸 수 있어요</small></span></div></div>
        <div class="ms-plans" role="radiogroup">${card('yearly')}${card('monthly')}</div>
        ${M.productsFailed() && !ok ? '<p class="ms-err">가격을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.</p>' : ''}
        <p class="ms-fine">결제하면 ${planWord(plan)}마다 자동으로 갱신돼요. 갱신 24시간 전까지 App Store에서 해지할 수 있어요. 결제는 Apple 계정으로 청구돼요.</p>
        <div class="ms-links"><button class="btn btn-s btn-text" data-ms="restore">구매 복원</button><button class="btn btn-s btn-text" data-ms="terms">이용약관(EULA)</button><button class="btn btn-s btn-text" data-ms="privacy">개인정보 처리방침</button></div>
        <div class="modal-col"><button class="btn btn-l btn-primary${busy ? ' busy' : ''}" data-ms="buy"${ok && !busy ? '' : ' disabled'}>${planWord(plan)} 멤버십 시작하기</button><button class="btn btn-l btn-text" data-ms="later">다음에 할게요</button></div>`;
      m.querySelectorAll('[data-plan]').forEach((b) => b.addEventListener('click', () => { plan = b.dataset.plan; draw(); }));
      const legal = openLegalSheet;
      // 자동 갱신 구독 이용약관 = Apple 표준 EULA (가이드라인 3.1.2). 앱에서는 Safari로 열어요
      m.querySelector('[data-ms="terms"]').addEventListener('click', () => openExternal(APPLE_EULA));
      m.querySelector('[data-ms="privacy"]').addEventListener('click', () => legal('개인정보 처리방침', L.PRIVACY()));
      m.querySelector('[data-ms="later"]').addEventListener('click', () => { track('membership_join_later'); close(); });
      m.querySelector('[data-ms="restore"]').addEventListener('click', async () => {
        if (busy) return; busy = true; draw();
        const r = await M.restore(); busy = false;
        if (!d.isConnected) return;
        if (r === 'restored' && M.isMember()) { track('membership_restored'); close(); toast('멤버십을 복원했어요'); onDone?.(); return; }
        draw(); toast(r === 'restored' ? '복원할 멤버십이 없어요' : '복원하지 못했어요. 잠시 뒤 다시 해 주세요', 2600);
      });
      m.querySelector('[data-ms="buy"]').addEventListener('click', async () => {
        if (busy || !M.productsLoaded()) return; busy = true; draw(); track('membership_buy_' + plan);
        const r = await M.buy(plan); busy = false;
        if (r === 'purchased') { track('membership_purchased_' + plan); close(); toast('멤버십에 가입했어요. 고마워요'); onDone?.(); return; }
        if (!d.isConnected) return;
        draw();
        if (r === 'pending') toast('결제 승인을 기다리고 있어요. 승인되면 바로 쓸 수 있어요', 3000);
        else if (r === 'failed') toast('결제하지 못했어요. 잠시 뒤 다시 해 주세요', 2600);
      });
    };
    const offM = M.onChange(() => { if (d.isConnected && !busy) draw(); else if (!d.isConnected) offM(); });
    draw();
  });
}

let stSheetClose = null;
function closeSettingsSheet() { const c = stSheetClose; stSheetClose = null; c?.(); }
// 펜 입력 기록 (12/9 베타 점검): 앱이 모은 획 수를 알려 줘요
let penLogN = 0, penLogRender = null;
const penLogAsk = (op) => window.webkit?.messageHandlers?.lumenibNative?.postMessage({ action: 'penLog', op });
window.lumenibPenLog = (n) => { if (n !== penLogN) { penLogN = n; penLogRender?.(); } };
function SettingsScreen(arg = {}) {
  closeSettingsSheet();
  const p0 = ST_OLD[arg.page] || arg.page;
  const st = { page: ST_TITLE[p0] ? p0 : 'root', pick: new Set(), name: '', scrollOf: {} };
  let sh = null, closeFn = null, off = null;

  const nameRow = () => {
    const u = C.currentUser();
    return u ? `<button class="st-acct" data-go="account">${avatarHTML()}<span class="st-acct-t"><b>${esc(C.displayName())}</b><span>${esc(syncLine())}</span></span>${ST_CHEV}</button>` : '';
  };
  const pages = {
    root() {
      const u = C.currentUser();
      const login = C.enabled && Object.values(C.loginOptions).some(Boolean);
      const th = S.settings.theme;
      const card = (k, l) => `<button class="st-theme${th === k ? ' on' : ''}" data-theme="${k}"><span class="st-thumb t-${k}" aria-hidden="true"><i></i><i></i></span><span class="st-radio-l"><i class="st-radio${th === k ? ' on' : ''}"></i>${l}</span></button>`;
      const tap = PENCIL_TAP.find((x) => x[0] === (S.settings.pencilTap || 'system')) || PENCIL_TAP[0];
      const acct = u ? `<section class="st-group"><div class="st-card st-acct-card">${nameRow()}</div></section>`
        : login ? stGroup('계정', [stRow({ title: '로그인하고 노트 보관하기', sub: localNotesSub(), btn: '로그인', btnAct: 'login', primary: true })]) : '';
      return acct
        + membershipGroup()
        + stGroup('입력', [
          stRow({ act: 'finger', title: '손가락으로 쓰기', sub: '한 손가락으로 쓰고, 두 손가락으로 화면을 움직여요.', toggle: !!S.settings.fingerDraw }),
          stRow({ act: 'go-pencil', title: 'Apple Pencil', value: `두 번 탭 · ${tap[1]}`, chev: true }),
          stRow({ act: 'shape', title: '그리고 멈추면 도형으로', sub: '선을 그린 뒤 펜을 잠깐 멈추면 반듯한 도형이 돼요.', toggle: S.settings.autoShape !== false }),
        ])
        + `<section class="st-group"><h4>화면 모드</h4><div class="st-card st-themes">${card('system', '시스템 설정')}${card('light', '라이트')}${card('dark', '다크')}</div><p class="st-note">시스템을 고르면 iPad 설정에 맞춰 바뀌어요.</p></section>`
        + stGroup('예배 중', [stRow({ act: 'awake', title: '노트 쓰는 동안 화면 켜 두기', sub: '설교를 듣는 동안 화면이 꺼지지 않아요.', toggle: S.settings.keepAwake !== false })])
        + stGroup('도움말', [
          stRow({ act: 'onboarding', title: '처음 안내 다시 보기', chev: true }),
          stRow({ act: 'inquiry', title: '문의하기', sub: '불편한 점이나 바라는 기능을 메일로 보내 주세요.', chev: true }),
        ])
        + stGroup('기록 지우기', [
          stRow({ act: 'go-books', title: '권별로 지우기', sub: '권을 골라 그 권의 읽은 표시만 지울 수 있어요.', chev: true }),
          stRow({ act: 'reset-all', title: '전체 읽기 기록 지우기', sub: '노트와 북마크는 지워지지 않아요.', value: '<span class="st-val-p">지우기</span>', chev: true }),
        ])
        + stGroup('개인정보', [stRow({ act: 'track', title: '앱 사용 기록 보내기', sub: '앱을 더 편하게 고치는 데 써요. 손글씨와 노트 내용은 보내지 않아요.', toggle: trackingPref() })])
        + stGroup('약관 · 정보', [
          stRow({ act: 'go-terms', title: '이용약관', chev: true }),
          stRow({ act: 'go-privacy', title: '개인정보 처리방침', chev: true }),
          stRow({ act: 'go-bible', title: '성경 본문 저작권', value: '개역한글', chev: true }),
          stRow({ act: 'go-licenses', title: '오픈소스 라이선스', chev: true }),
        ])
        + (IS_BETA ? betaGroup([
          stRow({ act: 'stab-mode', title: '손떨림 보정 방식', sub: stabMode() === 'rope' ? '끈 당기기: 지나간 글씨는 안 움직이고, 세게 하면 선 끝이 펜을 살짝 늦게 따라와요. 눌러서 바꿔요.' : '예전 보정: 128 이전처럼 앞뒤 점을 섞어 다듬어요. 펜 끝 가까운 곳은 쓰는 동안 조금 움직여요. 눌러서 바꿔요.', value: STAB_MODES.find((x) => x[0] === stabMode())[1] }),
          stRow({ act: 'go-pentrim', title: '펜 끝 처리', value: PEN_TRIM.find((x) => x[0] === penTrim())[1], chev: true }),
          // 펜 입력 기록 (12/9): 실제 펜슬 점을 모아 파일로 보내면, 시뮬레이터에서 똑같이 다시 그려 원인을 재요 (앱 129~)
          ...(C.isNativeApp() && appBuild() >= 129 ? [
            stRow({ act: 'pen-log', title: '펜 입력 기록', sub: '켜 둔 동안 쓴 획의 펜슬 점(자리 · 힘 · 시간)을 최근 60획까지 이 기기에만 모아요.', toggle: !!S.settings.penLog }),
            ...(S.settings.penLog || penLogN ? [
              stRow({ title: '모인 기록', sub: penLogN ? `${penLogN}획 모였어요. 아래에서 파일로 보내 주세요.` : '아직 모인 획이 없어요. 노트에 써 보세요.', btn: '지우기', btnAct: 'pen-log-clear' }),
              stRow({ act: 'pen-log-share', title: '파일로 보내기', chev: true })] : []),
          ] : []),
          ...(!WEB_BLOCK_ENABLED && !C.isNativeApp() ? [stRow({ act: 'web-block-test', title: '앱 밖 웹 막기 시험', sub: '이 브라우저에서만 켜져요. 켜면 바로 막는 화면이 떠요(거기서 끌 수 있어요).', toggle: webBlockTest() })] : []),
          stRow({ act: 'newhome-test', title: '새 홈 미리보기 (최근 노트 카드)', sub: '이 기기에서만 켜져요. 홈 최근 노트를 노트 첫 부분이 보이는 카드 5개로 바꿔요 (피그마 12/12 시안).', toggle: newHomeTest() }),
          ...(!FREE_LIMIT_ENABLED ? [stRow({ act: 'free-test', title: `무료 노트 ${FREE_NOTES}개 제한 시험`, sub: '이 기기에서만 켜져요. 켜면 멤버십·테스터 기록과 상관없이 무료 사용자로 봐요.' + (M.isMember() || C.testerUntil() > Date.now() ? ` (지금 이 계정: ${[M.isMember() ? '멤버십 가입 상태' : '', C.testerUntil() > Date.now() ? '서버 테스터' : ''].filter(Boolean).join(' · ')})` : ''), toggle: freeLimitTest() })] : []),
          ...(!FREE_LIMIT_ENABLED || testerTest() ? [stRow({ act: 'tester-test', title: '테스터 상태 시험', sub: '제한 시험을 켠 채로 골라 보세요. 누를 때마다 바뀌어요.', value: TESTER_TEST.find((x) => x[0] === testerTest())?.[1] || '자동' })] : []),
          ...(M.canBuy() ? [stRow({ title: 'App Store 나라', sub: '결제 가격은 이 나라 스토어 기준으로 Apple이 정해요.', value: M.storeInfo() ? `${M.storeInfo().country || '?'} · ${M.storeInfo().currency || '?'}` : (M.productsLoaded() ? '앱 업데이트 필요' : '불러오는 중') })] : []),
        ]) : '')
        + `<section class="st-group"><div class="st-card st-app"><i class="st-logo" aria-hidden="true"></i><span class="st-rt"><span class="st-pname">lumenib 루메닙</span><span class="st-rts">말씀의 빛을 필기로 남기다</span><span class="st-ver">${esc(versionLine())}</span>${IS_BETA && S.storeInfo ? `<span class="st-ver st-diag">${esc(S.storeInfo())}${C.currentUser() && C.downloadInfo ? ' · ' + esc(C.downloadInfo()) : ''}</span>` : ''}</span></div></section>`;
    },
    account() {
      const u = C.currentUser();
      if (!u) { st.page = 'root'; return pages.root(); }
      const cam = C.isNativeApp() ? !!window.webkit?.messageHandlers?.lumenibCamera : matchMedia('(pointer: coarse)').matches;
      const items = [{ id: 'photo-lib', title: '사진 보관함에서 고르기', sf: 'photo.on.rectangle' }, ...(cam ? [{ id: 'photo-cam', title: '사진 찍기', sf: 'camera' }] : []), ...(C.hasCustomAvatar() ? [{ id: 'photo-reset', title: '기본 이미지로 되돌리기', sf: 'arrow.uturn.backward' }] : [])];
      const keepSub = C.syncStatus().lastSync ? `마지막 보관 · ${relTime(C.syncStatus().lastSync)}` : '';
      return `<section class="st-group"><div class="st-card st-profile">${avatarHTML('lg')}<span class="st-rt"><span class="st-pname">${esc(C.displayName())}</span><span class="st-rts">${esc(C.providerName() || '')} 계정으로 로그인했어요</span></span>
          <div class="st-photo"><button class="btn btn-s btn-primary st-photo-btn" data-act="photo">사진 바꾸기</button>
          ${st.photoMenu ? `<div class="nl-menu st-photo-menu">${items.map((it) => `<button class="nl-mi" data-act="${it.id}">${it.title}</button>`).join('')}</div>` : ''}</div></div>
          <p class="st-note">사진을 바꾸지 않으면 로그인한 계정의 사진이 보여요.</p>
        <input type="file" accept="image/*" data-f="lib" hidden><input type="file" accept="image/*" capture="user" data-f="cam" hidden></section>
        ${stGroup('계정', [stRow({ act: 'go-name', title: '이름', value: esc(C.displayName()), chev: true }), stRow({ title: '로그인 방법', value: esc(C.providerName() || '') }), stRow({ title: '이메일', value: esc(u.email || '') })])}
        ${stGroup('노트 보관', [stRow({ title: esc(syncLine().split(' · ')[0] || '모두 보관했어요'), sub: keepSub, btn: '지금 보관하기', btnAct: 'sync' })])}
        <section class="st-group">${stGroup('', [stRow({ act: 'logout', title: '로그아웃', chev: true })]).replace(/^<section class="st-group">|<\/section>$/g, '')}<button class="st-textbtn" data-act="delacct">탈퇴하기</button></section>`;
    },
    name() {
      if (!C.currentUser()) { st.page = 'root'; return pages.root(); }
      return `<section class="st-group"><label class="st-field"><span>이름</span><input class="st-input" maxlength="20" value="${esc(st.name)}" autocomplete="off"></label><p class="st-note">20자까지 쓸 수 있어요.</p></section>`;
    },
    'reading-books'() {
      const rows = B.books().map((b) => ({ b, n: b.verses.length, r: S.readCount(b.id, b.verses.length) })).filter((x) => x.r > 0);
      if (!rows.length) return '<p class="st-empty">아직 읽은 장이 없어요</p>';
      const n = [...st.pick].filter((id) => rows.some((x) => x.b.id === id)).length;
      return `<section class="st-group"><div class="st-card">${rows.map(({ b, n: all, r }) => `<button class="st-row st-book" data-book="${b.id}"><span class="st-rtt">${esc(b.name)}</span>
          <span class="st-tr"><i class="st-bar sm"><i style="width:${(r / all) * 100}%"></i></i><span class="st-cnt">${r} / ${all}${unitOf(b.id)}</span>${NOTE_ICON(st.pick.has(b.id) ? 'cb-on' : 'cb-off')}</span></button>`).join('<i class="st-div"></i>')}</div></section>
        <button class="btn btn-l btn-secondary st-wide" data-act="reset-books" ${n ? '' : 'disabled'}>${n ? `${n}권 읽기 기록 지우기` : '지울 권을 골라 주세요'}</button>`;
    },
    // 펜 끝 처리 (12/8 베타 점검): 삐침 정리를 단계별로 비교해요. 새로 쓰는 획부터 바뀌고, 이미 저장한 글씨는 그대로예요
    pentrim() {
      const cur = penTrim(), sub = { off: '삐침 수정 전과 같아요. 쓴 그대로 남겨요.', weak: '아주 짧게 크게 꺾인 끝만 빼요. 시작점으로 돌아오는 획(원)은 그대로예요.', tail: '힘이 빠지며 30° 넘게 비껴간 끝을 빼요.', both: '끝과 함께 닿으며 미끄러진 시작도 빼요.' };
      return `<section class="st-group"><div class="st-card">${PEN_TRIM.map(([k, l]) => `<button class="st-row" data-trim="${k}"><span class="st-rt"><span class="st-rtt">${l}</span><span class="st-rts">${sub[k]}</span></span><span class="st-tr"><i class="st-radio${cur === k ? ' on' : ''}"></i></span></button>`).join('<i class="st-div"></i>')}</div>
        <p class="st-note">베타 점검용이에요. 새로 쓰는 획부터 바뀌고, 이미 쓴 글씨는 그대로예요.</p></section>`;
    },
    pencil() {
      const cur = S.settings.pencilTap || 'system';
      return `<section class="st-group"><h4>두 번 탭</h4><div class="st-card">${PENCIL_TAP.map(([k, l]) => `<button class="st-row" data-tap="${k}"><span class="st-rtt">${l}</span><span class="st-tr"><i class="st-radio${cur === k ? ' on' : ''}"></i></span></button>`).join('<i class="st-div"></i>')}</div>
        <p class="st-note">Apple Pencil 2세대와 Apple Pencil Pro에서 쓸 수 있어요. "iPad 설정 따르기"는 iPad 설정 → Apple Pencil에서 고른 동작을 따라요.</p></section>`;
    },
    membership: () => membershipPage(),
    terms: () => `<article class="st-legal">${L.TERMS()}</article>`,
    privacy: () => `<article class="st-legal">${L.PRIVACY()}</article>`,
    bible: () => `<div class="st-legal st-bible">${L.BIBLE()}</div>`,
    licenses: () => `<article class="st-legal">${L.LICENSES()}</article>`,
  };

  penLogRender = () => { if (sh?.isConnected) render(); };
  if (IS_BETA && C.isNativeApp()) penLogAsk('count');
  function render() {
    if (!sh) return;
    const back = ST_PARENT[st.page];
    const isName = st.page === 'name';
    // 하위 메뉴에서 돌아오면 그 페이지에서 보던 자리로 (12/8 민정님). 같은 페이지 다시 그리기도 그대로
    const prev = sh.dataset.page, prevTop = sh.querySelector('.st-scroll')?.scrollTop || 0;
    if (prev) st.scrollOf[prev] = prevTop;
    const keepScroll = prev === st.page ? prevTop : (ST_PARENT[prev] === st.page ? st.scrollOf[st.page] || 0 : 0);
    const body = pages[st.page]();
    sh.dataset.page = st.page;
    sh.innerHTML = `<header class="st-head">${back ? `<button class="st-hbtn st-back" data-back aria-label="뒤로">${ST_ICON_BACK}</button>` : '<span class="st-hsp"></span>'}<h2>${ST_TITLE[st.page]}</h2>
        <button class="st-hbtn st-ok" data-ok aria-label="${isName ? '저장' : '닫기'}"${isName ? ' disabled' : ''}>${ST_ICON_CHECK}</button></header>
      <div class="st-scroll"><div class="st-body">${body}</div></div>`;
    sh.querySelector('.st-scroll').scrollTop = keepScroll;
    bind();
  }
  const goPage = (p) => { if (p === 'name') st.name = C.displayName(); st.photoMenu = false; st.page = p; track('settings_' + p); render(); if (p === 'name') { const i = sh.querySelector('.st-input'); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); } };

  function bind() {
    const q = (s) => sh.querySelectorAll(s);
    const on = (act, f) => q(`[data-act="${act}"]`).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); f(e); }));
    sh.querySelector('[data-back]')?.addEventListener('click', () => goPage(ST_PARENT[st.page]));
    sh.querySelector('[data-ok]').addEventListener('click', async () => {
      if (st.page !== 'name') { closeFn(); return; }
      const v = sh.querySelector('.st-input').value.trim();
      try { await C.setDisplayName(v); toast('이름을 바꿨어요'); goPage('account'); }
      catch (e) { console.warn(e); toast('이름을 바꾸지 못했어요. 인터넷 연결을 확인해 주세요', 3000); }
    });
    const inp = sh.querySelector('.st-input');
    if (inp) inp.addEventListener('input', () => { const v = inp.value.trim(); sh.querySelector('[data-ok]').disabled = !v || v === C.displayName(); });
    q('[data-go]').forEach((b) => b.addEventListener('click', () => goPage(b.dataset.go)));
    on('go-name', () => goPage('name'));
    on('go-books', () => { st.pick.clear(); goPage('reading-books'); });
    on('go-pencil', () => goPage('pencil'));
    on('go-pentrim', () => goPage('pentrim'));
    on('stab-mode', () => { S.settings.stabMode = stabMode() === 'rope' ? 'old' : 'rope'; S.saveSettings(); window.__lumenibInkCfg?.(); track('beta_stab_mode_' + S.settings.stabMode); render(); });
    ['terms', 'privacy', 'bible', 'licenses'].forEach((k) => on('go-' + k, () => goPage(k)));
    on('login', () => { closeFn(); openLogin(); });
    on('inquiry', () => openInquiryMail());
    on('join', () => openMembershipJoin(() => { if (sh?.isConnected) render(); }));
    on('pen-log', () => { S.settings.penLog = !S.settings.penLog; S.saveSettings(); window.__lumenibInkCfg?.(); penLogAsk('count'); render(); });
    on('pen-log-share', () => penLogAsk('share'));
    on('pen-log-clear', () => penLogAsk('clear'));
    on('tester-test', () => { const i = TESTER_TEST.findIndex((x) => x[0] === testerTest()); const next = TESTER_TEST[(i + 1) % TESTER_TEST.length][0]; if (next) localStorage.setItem(TESTER_KEY, next); else localStorage.removeItem(TESTER_KEY); render(); });
    on('web-block-test', () => { localStorage.setItem(WEB_BLOCK_KEY, '1'); track('web_block_test_on'); go('home'); });
    on('newhome-test', () => { if (newHomeTest()) localStorage.removeItem(NEWHOME_KEY); else localStorage.setItem(NEWHOME_KEY, '1'); track('newhome_test_' + (newHomeTest() ? 'on' : 'off')); render(); });
    on('free-test', () => { if (freeLimitTest()) localStorage.removeItem(FREE_KEY); else localStorage.setItem(FREE_KEY, '1'); track('free_limit_test_' + (freeLimitTest() ? 'on' : 'off')); render(); });
    on('go-membership', () => goPage('membership'));
    on('ms-manage', () => { track('membership_manage'); M.manage(); });
    on('sync', async (e) => { const b = e.currentTarget; b.classList.add('busy'); await C.sync({ force: true }); render(); });
    on('track', () => { setTrackingPref(!trackingPref()); render(); });
    on('logout', () => stConfirm('로그아웃할까요?', '이 기기에서만 노트가 빠지고, 보관한 노트는 그대로 남아요. 다시 로그인하면 돌아와요.', '로그아웃', async () => {
      if (await C.signOut()) { closeFn(); go('home'); toast('로그아웃했어요'); return; }
      stConfirm('아직 보관하지 못한 노트가 있어요', '지금 로그아웃하면 그 노트의 마지막 내용이 사라질 수 있어요. 인터넷 연결을 확인하고 다시 해 주세요.', '그래도 로그아웃', async () => { await C.signOut({ force: true }); closeFn(); go('home'); toast('로그아웃했어요'); });
    }));
    on('delacct', () => {
      const n = C.currentUser() ? S.ownedBy(C.currentUser().id).length : 0;
      stConfirm('탈퇴할까요?', `보관한 노트 ${n}개와 읽기 기록, 북마크가 모두 지워지고 되돌릴 수 없어요. 필요한 노트는 먼저 PDF로 내보내 주세요.`, '탈퇴하기', async () => {
        try { await C.deleteAccount(); closeFn(); go('home'); toast('탈퇴했어요. 그동안 고마웠어요'); }
        catch (err) { console.warn(err); toast('지우지 못했어요. 인터넷 연결을 확인해 주세요', 3000); }
      });
    });
    on('reset-all', () => {
      const n = S.readingArray(B.books()).reduce((a, r) => a + r, 0);
      if (!n) { toast('지울 읽기 기록이 없어요'); return; }
      stConfirm('전체 읽기 기록을 지울까요?', `읽은 장 ${n.toLocaleString()}개의 표시가 모두 지워져요. 노트와 북마크는 그대로 남아요.`, '지우기', () => {
        B.books().forEach((b) => S.resetBookReading(b.id)); track('bible_reset_all'); render(); refreshBehind(); toast('읽기 기록을 지웠어요');
      });
    });
    q('[data-book]').forEach((b) => b.addEventListener('click', () => {
      const id = +b.dataset.book; if (st.pick.has(id)) st.pick.delete(id); else st.pick.add(id); render();
    }));
    on('reset-books', () => {
      const ids = [...st.pick]; if (!ids.length) return;
      const names = ids.map((id) => B.book(id).name);
      const r = ids.reduce((a, id) => a + S.readCount(id, B.book(id).verses.length), 0);
      stConfirm(ids.length === 1 ? `${names[0]} 읽기 기록을 지울까요?` : `${ids.length}권 읽기 기록을 지울까요?`, `읽은 장 ${r}개의 표시가 지워져요. 노트와 북마크는 그대로 남아요.`, '지우기', () => {
        ids.forEach((id) => S.resetBookReading(id)); track('bible_reset_book'); st.pick.clear(); render(); refreshBehind(); toast('읽기 기록을 지웠어요');
      });
    });
    q('[data-theme]').forEach((b) => b.addEventListener('click', () => { S.settings.theme = b.dataset.theme; S.saveSettings(); applyTheme(); track('theme_' + b.dataset.theme); render(); }));
    on('awake', () => { S.settings.keepAwake = S.settings.keepAwake === false; S.saveSettings(); render(); });
    on('finger', () => { S.settings.fingerDraw = !S.settings.fingerDraw; S.saveSettings(); render(); });
    on('shape', () => { S.settings.autoShape = S.settings.autoShape === false; S.saveSettings(); render(); });
    q('[data-trim]').forEach((b) => b.addEventListener('click', () => { S.settings.penTrim = b.dataset.trim; S.saveSettings(); window.__lumenibInkCfg?.(); render(); }));
    q('[data-tap]').forEach((b) => b.addEventListener('click', () => { S.settings.pencilTap = b.dataset.tap; S.saveSettings(); track('pencil_tap_' + b.dataset.tap); render(); }));
    on('onboarding', () => { closeFn(); go('onboarding', { again: true }); });
    // 사진 바꾸기 (피그마 계정 · 사진 바꾸기)
    // 설정은 웹 시트라 앱이 위에 그리는 메뉴 단추(data-native-menu)가 안 그려져 단추가 안 보였어요 (12/8 3차 민정님).
    // 웹 단추를 그대로 보이고, 120~ 앱은 누르면 그 자리에 iPad 기본 메뉴(고르면 앱의 사진 창), 그 전 앱·웹은 웹 메뉴 + 사진 고르기 창
    on('photo', () => {
      const b = sh.querySelector('[data-act="photo"]'), h = window.webkit?.messageHandlers?.lumenibNative;
      if (h && C.isNativeApp() && appBuild() >= 120 && !st.photoMenu) {
        const r = b.getBoundingClientRect(), cam = !!window.webkit?.messageHandlers?.lumenibCamera;
        const items = [{ id: 'photo-lib', title: '사진 보관함에서 고르기', sf: 'photo.on.rectangle' }, ...(cam ? [{ id: 'photo-cam', title: '사진 찍기', sf: 'camera' }] : []), ...(C.hasCustomAvatar() ? [{ id: 'photo-reset', title: '기본 이미지로 되돌리기', sf: 'arrow.uturn.backward' }] : [])];
        window.lumenibCtxMenuDone = (ok) => { window.lumenibCtxMenuDone = null; if (!ok && sh?.isConnected) { st.photoMenu = true; render(); } }; // 메뉴가 안 떴으면 웹 메뉴로
        h.postMessage({ action: 'ctxMenu', rect: [r.left, r.top, r.width, r.height], items });
        return;
      }
      st.photoMenu = !st.photoMenu; render();
    });
    const pick = async (inp2) => {
      const f = inp2.files?.[0]; inp2.value = ''; st.photoMenu = false;
      if (!f) { render(); return; }
      try { toast('사진을 올리는 중이에요'); await C.setAvatar(await squareJpeg(f)); track('avatar_set'); toast('사진을 바꿨어요'); }
      catch (e) { console.warn(e); toast('사진을 바꾸지 못했어요. 인터넷 연결을 확인해 주세요', 3000); }
      render();
    };
    q('input[data-f]').forEach((i2) => i2.addEventListener('change', () => pick(i2)));
    on('photo-lib', () => sh.querySelector('input[data-f="lib"]').click());
    on('photo-cam', () => sh.querySelector('input[data-f="cam"]').click());
    on('photo-reset', () => resetPhoto());
    if (st.page === 'root') ['ob2', 'ob3', 'ob4'].forEach(loadObArt); // 처음 안내 다시 보기 전에 미리
  }
  const resetPhoto = async () => { st.photoMenu = false; try { await C.clearAvatar(); toast('기본 이미지로 되돌렸어요'); } catch (e) { console.warn(e); toast('되돌리지 못했어요', 2600); } render(); };
  // 뒤 화면(홈 · 성경 탭)의 읽기 표시를 바로 맞춰요
  const refreshBehind = () => { if (curScreen === 'home' || curScreen === 'bible') { const s = curScreen; setTimeout(() => { if (curScreen === s && !stSheetClose) go(s); }, 0); } };
  const outside = (e) => { if (st.photoMenu && !e.target.closest('.st-photo')) { st.photoMenu = false; render(); } };

  modal(`<div class="st-sheet" role="dialog" aria-modal="true" aria-label="설정"></div>`, (d, close) => {
    d.classList.add('st-dim');
    sh = d.querySelector('.st-sheet');
    // 앱(50~): iPad 기본 메뉴에서 고른 항목 · 기본 사진 창에서 고른 사진
    menuPick['photo-reset'] = () => { if (sh?.querySelector('[data-act="photo"]')) resetPhoto(); };
    window.lumenibPhotoBusy = () => toast('사진을 올리는 중이에요');
    window.lumenibPhoto = async (dataUrl) => {
      try { const blob = await (await fetch(dataUrl)).blob(); await C.setAvatar(blob); track('avatar_set'); toast('사진을 바꿨어요'); }
      catch (e) { console.warn(e); toast('사진을 바꾸지 못했어요. 인터넷 연결을 확인해 주세요', 3000); }
      render();
    };
    const offC = C.on((w) => { if ((w === 'user' || w === 'status' || w === 'bible' || w === 'tester') && sh?.isConnected) render(); });
    const offM = M.onChange((m) => { if (sh?.isConnected && m.status) render(); }); // 구독 상태가 바뀌면 (구매 · 해지 · 만료)
    off = () => { offC(); offM(); };
    document.addEventListener('pointerdown', outside, true);
    const realClose = close;
    closeFn = () => { if (stSheetClose) { const c = stSheetClose; stSheetClose = null; c(); } };
    stSheetClose = () => { off?.(); document.removeEventListener('pointerdown', outside, true); sh = null; realClose(); };
    d.addEventListener('click', (e) => { if (e.target === d) { off?.(); document.removeEventListener('pointerdown', outside, true); stSheetClose = null; } });
  });
  track('settings_' + st.page);
  render();
  if (st.page === 'name') goPage('name');
}

// =========================================================
// 온보딩 (11/26) · 피그마 "온보딩 (11-26, Claude)" 5장
// 1 환영 → 2 본문 옆에서 필기 → 3 인용 구절 끌어오기 → 4 같은 본문 예전 노트 → 5 노트 보관(로그인)
// =========================================================
const OB_PAGES = [
  null,
  { art: 'ob2', t: '본문을 보면서 바로 필기해요', d: '오늘 본문을 고르면 노트 맨 위에 들어가요.<br>그 위에 밑줄을 긋고, 설교를 들으며 메모하세요.' },
  { art: 'ob3', t: '설교에 나온 다른 구절도 끌어와요', d: '왼쪽 성경에서 구절을 찾아 범위를 고르고,<br>노트로 끌어 놓으면 인용으로 들어가요.' },
  { art: 'ob4', t: '같은 본문의 지난 설교도 꺼내 봐요', d: '같은 본문으로 쓴 예전 노트가 있으면 알려 드려요.<br>예배가 끝난 뒤 탭으로 열어, 다른 설교에서는 어떤 내용이었는지 보세요.' },
];
const obArt = {};
async function loadObArt(name) {
  if (!obArt[name]) obArt[name] = fetch(`icons/onboarding/${name}.svg`).then((r) => r.text()).catch(() => '');
  return obArt[name];
}
function OnboardingScreen(arg = {}) {
  ['ob2', 'ob3', 'ob4'].forEach(loadObArt); // 그림 셋을 처음에 한꺼번에 받아 둬요 (넘길 때 늦게 뜨지 않게, 11/26)
  const loginOk = C.enabled && Object.values(C.loginOptions).some(Boolean) && !C.currentUser();
  const last = loginOk ? 4 : 3; // 로그인했거나 로그인을 못 쓰면 4장까지
  let i = 0;
  const finish = () => { S.settings.onboarded = true; S.saveSettings(); track('onboarding_done_' + i); go(arg.again ? 'settings' : 'home', arg.again ? { page: 'help' } : undefined); };
  function render() {
    const dots = `<div class="ob-dots">${[0, 1, 2, 3, 4].slice(0, last + 1).map((k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>`;
    if (i === 0) {
      app.innerHTML = `<div class="ob ob-welcome"><div class="ob-mid"><i class="ob-logo" aria-hidden="true"></i><h1>말씀의 빛을 필기로 남기다</h1><p>예배 중에 성경 본문을 보면서, 바로 손글씨로 설교 노트를 써요.</p></div>
        <div class="ob-foot"><button class="btn btn-l btn-primary ob-next" data-a="next">시작하기</button></div></div>`;
    } else if (i <= 3) {
      const p = OB_PAGES[i];
      app.innerHTML = `<div class="ob"><button class="ob-skip" data-a="skip">건너뛰기</button>
        <div class="ob-mid"><div class="ob-art" data-art="${p.art}"></div><h1>${p.t}</h1><p>${p.d}</p></div>
        <div class="ob-foot">${dots}<button class="btn btn-l btn-primary ob-next" data-a="next">${i === last ? '시작하기' : '다음'}</button></div></div>`;
      loadObArt(p.art).then((svg) => { const el = app.querySelector(`.ob-art[data-art="${p.art}"]`); if (el) el.innerHTML = svg; });
    } else {
      // 5 노트 보관: 기존 로그인 창과 같은 규칙 (앱 안에선 구글 로그인이 막혀요)
      const L = C.loginOptions, native = C.isNativeApp();
      const google = L.google && (!native || C.hasNativeOAuth());
      app.innerHTML = `<div class="ob ob-login"><div class="ob-mid">
        <h1>내 노트를 안전하게 보관할까요?</h1><p>로그인하면 노트를 계정에 보관해서, ${HERE_SWAP()} 그대로 남아요.<br>지금 안 해도 나중에 설정에서 할 수 있어요.</p>
        <ul class="ob-points"><li>손글씨, 제목, 설교자, 본문, 날짜를 보관해요.</li><li>나만 열 수 있어요. 운영자는 노트 수와 용량만 봐요.</li><li>로그인 전에 이 기기에서 쓴 노트도 함께 옮겨요.</li></ul>
        <label class="agree"><input type="checkbox" class="cbx" data-a="agree"><span>만 14세 이상이며, 위 내용을 확인했고 <a data-a="privacy">개인정보 처리방침</a>에 동의해요</span></label>
        <div class="ob-logins">
          ${google ? '<button class="btn btn-l ob-lg google" data-p="google" disabled><span class="lg lg-google" aria-hidden="true"></span>구글로 계속하기</button>' : ''}
          ${L.kakao ? '<button class="btn btn-l ob-lg kakao" data-p="kakao" disabled><span class="lg lg-kakao" aria-hidden="true"></span>카카오로 계속하기</button>' : ''}
          ${L.apple && C.hasNativeApple() ? '<button class="btn btn-l ob-lg apple" data-p="apple" disabled><span class="lg lg-apple" aria-hidden="true"></span>Apple로 계속하기</button>' : ''}
        </div>
        <button class="ob-later" data-a="later">나중에 할게요</button></div></div>`;
    }
    bind();
  }
  function bind() {
    app.querySelector('[data-a="next"]')?.addEventListener('click', () => { if (i >= last) finish(); else { i++; render(); } });
    app.querySelector('[data-a="skip"]')?.addEventListener('click', finish);
    app.querySelector('[data-a="later"]')?.addEventListener('click', finish);
    app.querySelector('[data-a="privacy"]')?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openLegalSheet('개인정보 처리방침', L.PRIVACY()); });
    const agree = app.querySelector('[data-a="agree"]');
    agree?.addEventListener('change', () => app.querySelectorAll('[data-p]').forEach((b) => { b.disabled = !agree.checked; }));
    app.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', async () => {
      track('login_' + b.dataset.p + '_onboarding');
      S.settings.onboarded = true; S.saveSettings();
      b.disabled = true;
      try {
        const ok = await C.signInWith(b.dataset.p);
        if (ok === false) b.disabled = false;
        else if (ok === true) finish(); // 앱 안 로그인(구글 시스템 창·Apple)은 화면이 그대로라, 끝나면 바로 넘어가요 (11/26)
      } catch (e) { console.warn(e); b.disabled = false; toast(`로그인하지 못했어요 (${e?.message || e})`, 4000); }
    }));
  }
  // 옆으로 밀어서 넘기기
  let x0 = null;
  const down = (e) => { x0 = e.clientX; };
  const up = (e) => { if (x0 == null || i === 0 || i > 3) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) < 60) return; if (dx < 0 && i < last) { i++; render(); } else if (dx > 0 && i > 1) { i--; render(); } };
  app.addEventListener('pointerdown', down); app.addEventListener('pointerup', up);
  const offUser = C.on((w) => { if (w === 'user' && C.currentUser() && curScreen === 'onboarding') finish(); });
  cleanup = () => { app.removeEventListener('pointerdown', down); app.removeEventListener('pointerup', up); offUser?.(); };
  render();
}

// =========================================================
// T9 성경 탭 (11/25) · 피그마 "성경 탭 (11-25, Claude)" 라이트 시안 · 정책 14
// 왼쪽 376 = 장 고르기 / 권 고르기, 오른쪽 = 장 읽기(가운데 640)
// =========================================================
const unitOf = (book) => (book === 19 ? '편' : '장');
const chLabel = (book, ch) => `${ch}${unitOf(book)}`;
function agoText(t) {
  if (!t) return '';
  const d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const days = Math.round((d0 - new Date(new Date(t).setHours(0, 0, 0, 0))) / 86400000);
  return days <= 0 ? '오늘' : days === 1 ? '어제' : `${days}일 전`;
}
// 받침 있으면 "을", 없으면 "를" (숫자는 읽는 소리로)
function objJosa(text) {
  const ch = text.trim().slice(-1);
  if (/\d/.test(ch)) return '013678'.includes(ch) ? '을' : '를';
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return '를';
  return code % 28 ? '을' : '를';
}
const BV_SIZE = [80, 90, 100, 110, 120, 130, 140, 150, 160];
const BV_LH = [1.45, 1.55, 1.7, 1.85, 2.0];
const bibleView = () => ({ font: 'serif', size: 100, ls: 0, lh: 0, ...(S.settings.bibleView || {}) });
const bIco = (name, extra = '') => `<i class="bt-ico bt-${name}" aria-hidden="true"${extra}></i>`;
const bibleViewStyle = () => {
  const v = bibleView(), size = 16 * v.size / 100;
  return `--bv-size:${size}px;--bv-lh:${BV_LH[v.lh + 2]};--bv-ls:${(-2 + v.ls) / 100}em;--bv-font:${v.font === 'sans' ? 'var(--font-ui)' : 'var(--font-serif)'}`;
};
// 성경 보기 설정 바텀시트: 성경 탭 · 노트 쓰기 · 본문 고르기 패널이 같이 써요 (바꾸면 바로 적용, 바깥·핸들로 닫기)
function openViewSheet(onSave) {
  const close = modal(`<div class="bsheet" role="dialog" aria-label="보기 설정"><button class="bs-handle" data-a="close" aria-label="닫기"><i></i></button><div class="bs-body"></div></div>`, (d, cl) => {
    d.classList.add('bs-dim');
    const body = d.querySelector('.bs-body');
    const draw = () => {
      const v = bibleView();
      const stepper = (key, label, val, atMin, atMax) => `<div class="bs-row"><span>${label}</span><div class="stepper"><button data-k="${key}" data-d="-1" ${atMin ? 'disabled' : ''} aria-label="${label} 줄이기"><i class="minus"></i></button><b>${val}</b><button data-k="${key}" data-d="1" ${atMax ? 'disabled' : ''} aria-label="${label} 키우기">${bIco('plus')}</button></div></div>`;
      const lvl = (x) => (x === 0 ? '기본' : (x > 0 ? '+' : '') + x);
      body.innerHTML = `<div class="bs-row"><span>글꼴</span><div class="nl-seg bs-seg" data-seg="font"><button class="${v.font === 'serif' ? 'on' : ''} serif" data-font="serif">명조체</button><button class="${v.font === 'sans' ? 'on' : ''}" data-font="sans">고딕체</button></div></div>
        <div class="bs-div"></div>
        ${stepper('size', '글자 크기', v.size + '%', v.size <= BV_SIZE[0], v.size >= BV_SIZE.at(-1))}
        ${stepper('ls', '글자 간격', lvl(v.ls), v.ls <= -2, v.ls >= 2)}
        ${stepper('lh', '줄 간격', lvl(v.lh), v.lh <= -2, v.lh >= 2)}`;
      body.querySelectorAll('[data-font]').forEach((x) => x.addEventListener('click', () => save({ font: x.dataset.font })));
      body.querySelectorAll('[data-k]').forEach((x) => x.addEventListener('click', () => {
        const k = x.dataset.k, dlt = +x.dataset.d, cur = bibleView();
        if (k === 'size') save({ size: Math.min(160, Math.max(80, cur.size + dlt * 10)) });
        else save({ [k]: Math.min(2, Math.max(-2, cur[k] + dlt)) });
      }));
    };
    const save = (patch) => { S.settings.bibleView = { ...bibleView(), ...patch }; S.saveSettings(); track('bible_view'); onSave?.(); draw(); };
    d.querySelector('[data-a="close"]').addEventListener('click', cl);
    sheetDragClose(d.querySelector('.bsheet'), cl);
    draw();
  });
  return close;
}


function BibleScreen(arg = {}) {
  const books = B.books();
  const loc0 = S.settings.bibleLoc || { book: 1, ch: 1, v: 1 }; // 처음엔 창세기 1장, 그 뒤로는 마지막 읽던 곳
  const st = {
    book: loc0.book, ch: loc0.ch, scrollTo: arg.verse || loc0.v || 1,
    left: arg.books || !S.settings.bibleLoc ? 'books' : 'chapters', sort: 'toc', query: '', // 처음 들어오면 왼쪽은 권 목록 (11/26 민정님)
    // 처음 들어왔을 땐 권 목록에 표시(테두리)를 안 해요. 권에 들어갔다 나오면 그 권에 표시 (11/26 민정님)
    bookMarked: !!S.settings.bibleLoc,
    sel: null, notesOpen: false,
    justRead: null, // 이 장에 머무는 동안 "방금 읽음" 상태(②)를 유지해요 { key, bookDone }
  };
  if (arg.book) { st.book = arg.book; st.ch = arg.ch || 1; st.scrollTo = arg.verse || 1; st.left = 'chapters'; st.bookMarked = true; } // 북마크 카드 등에서 바로 그 장으로
  st.flash = arg.flash || null; // 북마크로 왔으면 그 구절을 잠깐 표시했다 사라지게 {from, to}
  let verses = [];

  app.innerHTML = `<div class="home bible-tab">${tabBar('bible')}
    <div class="bt-wrap">
      <section class="bt-left"></section>
      <section class="bt-read"><div class="bt-head"></div><div class="bt-scroll"><div class="bt-col"></div></div></section>
    </div></div>`;
  slideTabPill();
  // 북마크에서 구절을 눌러 왔으면 위 왼쪽에 '‹ 북마크' (노트 쓰기 화면의 '‹ 성경'처럼, 12/8 3차 민정님)
  if (arg.from === 'bookmarks') {
    app.querySelector('.home-nav').insertAdjacentHTML('afterbegin', `<button class="pill-back nav-back" data-act="back-bm" data-glass="bible-back" data-glass-icon="cl" data-glass-iw="9" data-glass-ih="18">${bIco('cl')}북마크</button>`);
    app.querySelector('[data-act="back-bm"]').addEventListener('click', () => go('bookmarks'));
  }
  const leftEl = app.querySelector('.bt-left'), headEl = app.querySelector('.bt-head');
  const scrollEl = app.querySelector('.bt-scroll'), colEl = app.querySelector('.bt-col');
  app.querySelector('.home-nav [data-act="home"]').addEventListener('click', () => go('home'));
  app.querySelector('.home-nav [data-act="notes"]').addEventListener('click', () => go('notes'));
  app.querySelector('[data-act="settings"]').addEventListener('click', openSettings);
  app.querySelectorAll('.home-nav [data-oos]').forEach((b) => b.addEventListener('click', () => { track('out_of_scope'); toast(OUT_OF_SCOPE); }));

  const bookOf = (id) => B.book(id);
  const chCount = (id) => bookOf(id).verses.length;
  const ref = (p, short = false) => B.refText(p, short);
  const fullBooks = () => books.filter((b) => S.readCount(b.id, b.verses.length) === b.verses.length).length;
  // 읽기 칸 가운데 아래 토스트
  const placeToast = () => { const r = app.querySelector('.bt-read').getBoundingClientRect(); document.getElementById('toast').style.left = `${r.left + r.width / 2}px`; };
  const rtoast = (msg) => { placeToast(); toast(msg); };
  const rtoastAct = (msg, label, fn) => { placeToast(); toastAction(msg, label, fn); };
  const saveLoc = (v) => { S.settings.bibleLoc = { book: st.book, ch: st.ch, v: v || 1, t: Date.now() }; S.saveSettings(); };

  // ---------- 왼쪽: 장 고르기 ----------
  function renderChapters() {
    const b = bookOf(st.book), n = b.verses.length, read = S.readCount(st.book, n);
    leftEl.innerHTML = `<div class="bt-lhead"><button class="nl-dd bt-dd" data-act="books">${esc(b.name)}${NOTE_ICON('down')}</button></div>
      <div class="bt-sum"><span>${read === n ? '다 읽은 권이에요' : `${n}${unitOf(st.book)} 중 ${read}${unitOf(st.book)} 읽음`}</span><span class="bt-legend"><i class="sw"></i>읽음</span></div>
      <div class="bt-lscroll"><div class="bt-chips">${b.verses.map((_, i) => {
        const c = i + 1, on = S.isRead(st.book, c);
        return `<button class="bt-chip${on ? ' read' : ''}${c === st.ch ? ' cur' : ''}" data-ch="${c}">${chLabel(st.book, c)}</button>`;
      }).join('')}</div></div>`; // 읽기 기록 지우기는 설정에서만 (11/26)
    leftEl.querySelector('[data-act="books"]').addEventListener('click', () => { st.left = 'books'; st.query = ''; renderLeft(); });
    leftEl.querySelectorAll('[data-ch]').forEach((x) => x.addEventListener('click', () => openChapter(st.book, +x.dataset.ch)));
    // 장 목록은 스크롤해서 맞추지 않아요 (한 화면에서 장을 고르는 곳이라, 11/27)
  }

  // ---------- 왼쪽: 권 고르기 (검색 · 최근 · 목차순/가나다순 · 읽은 장 비율) ----------
  function renderBooks() {
    const recent = S.recentBooks().map((id) => `<button class="bt-rchip" data-book="${id}">${esc(bookOf(id).name)}</button>`).join('');
    leftEl.innerHTML = `<div class="bt-bhead">
        <label class="nl-search bt-search">${NOTE_ICON('search')}<input type="search" enterkeyhint="search" placeholder="창세기111, ㄱㄹ413" value="${esc(st.query)}" autocomplete="off"><button type="button" class="bp-search-clear" aria-label="검색어 지우기" ${st.query ? '' : 'hidden'}>${icon.x}</button></label>
        <div class="bt-recent"><span>최근</span>${recent}</div>
      </div><div class="bt-bbody"></div>`;
    const body = leftEl.querySelector('.bt-bbody');
    const fill = () => {
      const q = st.query.trim();
      if (q) { body.innerHTML = `<div class="bt-lscroll">${BiblePanel.prototype.searchHTML.call(null, q)}</div>`; bindBooks(); return; }
      const grid = (list) => `<div class="bt-bgrid">${list.map((b) => {
        const n = b.verses.length, r = S.readCount(b.id, n);
        return `<button class="bt-book${st.bookMarked && b.id === st.book ? ' cur' : ''}" data-book="${b.id}"><span>${esc(b.name)}</span><i class="gt"><i style="width:${(r / n) * 100}%"></i></i></button>`;
      }).join('')}</div>`;
      let groups;
      if (st.sort === 'toc') groups = [['구약', books.filter((b) => b.testament === 'old')], ['신약', books.filter((b) => b.testament === 'new')]];
      else {
        const m = {};
        [...books].sort((a, b) => a.name.localeCompare(b.name, 'ko')).forEach((b) => (m[firstCho(b.name)] ||= []).push(b));
        groups = Object.entries(m);
      }
      body.innerHTML = `<div class="bt-tabs"><button class="${st.sort === 'toc' ? 'on' : ''}" data-sort="toc">목차순</button><button class="${st.sort === 'abc' ? 'on' : ''}" data-sort="abc">가나다순</button></div>
        <div class="bt-sum b"><span>66권 중 ${fullBooks()}권 다 읽음</span><span class="bt-legend"><i class="bar"></i>읽은 장 비율</span></div>
        <div class="bt-lscroll">${groups.map(([label, list]) => `<div class="bt-glabel">${esc(label)}</div>${grid(list)}`).join('')}<div style="height:16px"></div></div>`;
      bindBooks();
      const cur = body.querySelector('.bt-book.cur'), sc = body.querySelector('.bt-lscroll');
      if (cur && sc) sc.scrollTop = Math.max(0, cur.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - (sc.clientHeight - cur.offsetHeight) / 2); // 목록 칸 기준으로 가운데 (offsetTop은 위 '다 읽음' 줄 높이까지 더해져 너무 내려갔어요, 11/26)
    };
    const bindBooks = () => {
      leftEl.querySelectorAll('[data-book]').forEach((x) => x.addEventListener('click', () => { S.pushRecentBook(+x.dataset.book); st.left = 'chapters'; openChapter(+x.dataset.book, 1); }));
      body.querySelectorAll('[data-sort]').forEach((x) => x.addEventListener('click', () => { st.sort = x.dataset.sort; fill(); }));
      body.querySelectorAll('[data-jump]').forEach((x) => x.addEventListener('click', () => {
        const [bk, c, v] = x.dataset.jump.split('|').map((y) => +y || 0);
        S.pushRecentBook(bk); st.left = 'chapters'; st.query = '';
        openChapter(bk, c || 1, v || 1);
      }));
    };
    const input = leftEl.querySelector('input'), clear = leftEl.querySelector('.bp-search-clear');
    input.addEventListener('input', () => { st.query = input.value; clear.hidden = !input.value; fill(); });
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const first = body.querySelector('[data-jump]'); // "고후 4:17" 입력 후 검색 = 그 구절로 바로
      if (first) first.click(); else input.blur();
    });
    clear.addEventListener('pointerdown', (e) => e.preventDefault());
    clear.addEventListener('click', () => { input.value = ''; input.dispatchEvent(new Event('input')); input.focus(); });
    fill();
  }
  const renderLeft = () => (st.left === 'books' ? renderBooks() : renderChapters());

  // 이 장에서 북마크된 절 번호 모두 (범위 북마크는 그 안의 절 전부)
  function bmVerses() {
    const set = new Set();
    S.bookmarks().forEach((x) => { if (x.book === st.book && x.ch === st.ch) for (let v = x.from; v <= x.to; v++) set.add(v); });
    return set;
  }
  // ---------- 오른쪽 머리줄 ----------
  // 장을 넘는 선택 (12/9 민정님): 권 안 절 차례 번호로 범위(st.span)를 두고, 지금 장에 보이는 부분이 st.sel
  function spanParts() {
    const s = st.span; if (!s) return [];
    const a = relV(st.book, s.from), z = relV(st.book, s.to), out = [];
    for (let c = a.ch; c <= z.ch; c++) out.push({ book: st.book, ch: c, from: c === a.ch ? a.v : 1, to: c === z.ch ? z.v : B.verseCount(st.book, c), tr: s.tr, ...(c > a.ch ? { join: true } : {}) });
    return out;
  }
  function renderHead() {
    const b = bookOf(st.book);
    const parts = spanParts();
    if (parts.length) {
      const multi = parts.length > 1, a0 = parts[0], z0 = parts[parts.length - 1];
      const p = multi ? { book: st.book, ch: a0.ch, from: a0.from, toCh: z0.ch, to: z0.to, tr: a0.tr } : { book: st.book, ch: a0.ch, from: a0.from, to: a0.to, tr: a0.tr };
      // 북마크는 고른 범위 그대로 묶어서 저장 (11/26 민정님 결정). 성경 탭은 추가만, 지우기는 북마크 탭에서.
      // 겹치는 범위(1-3절이 있는데 1절만)는 따로 또 저장돼요. 똑같은 범위만 이미 저장됨으로 막아요
      const saved = parts.every((q) => !!S.findBookmark({ ...q, join: undefined })); // 장을 넘으면 장마다 북마크
      headEl.innerHTML = `<div class="bt-htitle"><b>${esc(ref(p))}</b><span>선택</span></div>
        <div class="bt-hacts"><button data-a="bm"${saved ? ' disabled aria-disabled="true" title="이미 북마크했어요"' : ''}>북마크</button><button data-a="copy">복사</button><button data-a="write">노트 쓰기</button><button class="x" data-a="x" aria-label="선택 취소">${bIco('close')}</button></div>`;
      headEl.querySelector('[data-a="x"]').addEventListener('click', () => setSpan(null));
      headEl.querySelector('[data-a="copy"]').addEventListener('click', async () => {
        // 출처 먼저, 한 줄 띄우고 절마다 "1. 말씀" (11/26 민정님)
        const src = multi ? await B.getRange(p, p.tr).catch(() => []) : p.tr === trBase() ? verses : await B.getVerses(p.book, p.ch, 1, undefined, p.tr).catch(() => verses);
        const lines = (multi ? src : src.filter((v) => v.n >= p.from && v.n <= p.to)).map((v) => `${v.n}. ${v.t}`).join('\n');
        const ok = await copyText(`${ref(p)}${p.tr !== B.TRANSLATION ? ' ' + B.trName(p.tr) : ''}\n\n${lines}`); // 역본은 개역한글이 아닐 때만 (필요할 때 표기)
        track(ok ? 'bible_copy' : 'bible_copy_fail'); setSpan(null);
        const r = ref(p, true); rtoast(ok ? `${r}${objJosa(r)} 복사했어요` : '복사하지 못했어요. 다시 눌러 주세요');
      });
      headEl.querySelector('[data-a="bm"]').addEventListener('click', () => {
        if (saved) return;
        const bms = parts.map(({ join, ...q }) => q).filter((q) => !S.findBookmark(q));
        bms.forEach((q) => S.addBookmark(q)); track('bible_bookmark'); setSpan(null);
        rtoastAct('북마크에 저장했어요', '되돌리기', () => { bms.forEach((q) => S.removeBookmark(q)); track('bible_bookmark_undo'); const sc = scrollEl.scrollTop; renderText().then(() => { scrollEl.scrollTop = sc; }); }); // 지우기는 북마크 탭에서 (탭은 아직)
      });
      headEl.querySelector('[data-a="write"]').addEventListener('click', () => { track('bible_write_note'); go('pick', multi ? { passages: parts } : { passage: p }); });
      return;
    }
    headEl.innerHTML = `<div class="bt-htitle"><b>${esc(b.name)} ${chLabel(st.book, st.ch)}</b></div><div class="bt-hacts">${trChipHTML('data-a="tr"')}<button class="aa" data-a="aa">Aa</button></div>`;
    headEl.querySelector('[data-a="aa"]').addEventListener('click', openAa);
    headEl.querySelector('[data-a="tr"]').addEventListener('click', (e) => openTrMenu(e.currentTarget, () => { const sc = scrollEl.scrollTop; renderHead(); renderText().then(() => { scrollEl.scrollTop = sc; }); }));
  }

  // ---------- 본문 ----------
  const viewStyle = bibleViewStyle;
  function chapterNotes() { return S.allNotes().filter((n) => n.passages.some((p) => p.book === st.book && p.ch === st.ch)); }
  async function renderText() {
    const tok = (renderText.t = (renderText.t || 0) + 1);
    const base = trBase(), cmp = trCmp();
    const [vs, cv] = await Promise.all([B.getVerses(st.book, st.ch, 1, undefined, base).catch(() => B.getVerses(st.book, st.ch)), cmp ? B.getVerses(st.book, st.ch, 1, undefined, cmp).catch(() => []) : []]);
    if (tok !== renderText.t) return;
    verses = vs;
    const cmpOf = new Map(cv.map((v) => [v.n, v.t]));
    if (st.sel && st.sel.tr !== base) st.sel.tr = base; // 고르는 건 늘 기본 역본 (12/8)
    const notes = chapterNotes();
    const noteV = new Set();
    notes.forEach((n) => n.passages.forEach((p) => { if (p.book === st.book && p.ch === st.ch) for (let v = p.from; v <= p.to; v++) noteV.add(v); }));
    const bmV = bmVerses();
    const s = st.sel;
    colEl.setAttribute('style', viewStyle());
    colEl.innerHTML = `${notes.length ? `<div class="bt-notes${st.notesOpen ? ' open' : ''}">
        <button class="bt-nbar" data-act="notes"><span>이 장에 쓴 노트 <i class="bt-badge">${notes.length}</i></span>${bIco(st.notesOpen ? 'up16' : 'down16')}</button>
        ${st.notesOpen ? `<div class="bt-nlist">${notes.map((n) => `<button class="bt-nrow" data-note="${n.id}"><span class="t"><span class="l1"><b>${esc(n.passages.map((p) => ref(p, true)).join(', '))}</b><i>·</i><em>${fmtShort(n.date)}</em></span><span class="l2"><span>${esc(n.title || '제목 없음')}</span>${n.preacher ? `<i>·</i><em>${esc(n.preacher)}</em>` : ''}</span></span>${bIco('rowchev')}</button>`).join('')}</div>` : ''}
      </div>` : ''}
      <div class="bt-verses">${verses.map((v) => {
        const inSel = s && v.n >= s.from && v.n <= s.to;
        return `<div class="verse bt-v${inSel ? ' sel' : ''}${inSel && v.n === s.from ? ' first' : ''}${inSel && v.n === s.to ? ' last' : ''}" data-n="${v.n}">${bmV.has(v.n) ? bIco('bm', ' title="북마크"') : ''}${noteV.has(v.n) ? '<i class="has-note"></i>' : ''}<span class="vn">${v.n}</span>${verseBodyHTML(v.t, cmpOf.get(v.n))}</div>`;
      }).join('')}</div>
      <div class="bt-end"></div>`;
    colEl.querySelector('[data-act="notes"]')?.addEventListener('click', () => { st.notesOpen = !st.notesOpen; renderText(); });
    colEl.querySelectorAll('[data-note]').forEach((x) => x.addEventListener('click', () => { saveLoc(firstVisible()); go('note', { noteId: x.dataset.note, from: 'bible' }); }));
    colEl.querySelectorAll('.bt-v').forEach((x) => x.addEventListener('click', (e) => tapVerse(+x.dataset.n)));
    renderEnd();
    if (st.scrollTo) {
      // 스크롤 칸 기준 위치로 재요 (offsetTop은 머리줄 높이까지 더해져 구절이 위로 가려졌어요, 11/26)
      const t = colEl.querySelector(`.bt-v[data-n="${st.scrollTo}"]`);
      scrollEl.scrollTop = t && st.scrollTo > 1 ? Math.max(0, scrollEl.scrollTop + t.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top - 24) : 0;
      st.scrollTo = null;
    }
    if (st.flash) {
      const f = st.flash; st.flash = null;
      colEl.querySelectorAll('.bt-v').forEach((x) => { const n = +x.dataset.n; if (n >= f.from && n <= f.to) { x.classList.add('flash'); x.classList.toggle('first', n === f.from); x.classList.toggle('last', n === f.to); } });
      setTimeout(() => colEl.querySelectorAll('.bt-v.flash').forEach((x) => x.classList.remove('flash', 'first', 'last')), 1800);
    }
  }
  function tapVerse(n, tr = trBase()) {
    const next = nextVerseSel(st.span, absV(st.book, st.ch, n)); // 노트 왼쪽 성경과 같은 규칙 (12/8) · 장을 넘어 이어 고르기 (12/9)
    setSpan(next && { ...next, tr: st.span?.tr || tr });
  }
  function setSpan(span) {
    st.span = span;
    const part = spanParts().find((q) => q.ch === st.ch);
    setSel(part ? { from: part.from, to: part.to, tr: part.tr } : null, !!span);
  }
  // 다른 장으로 갈 때: 고른 범위가 그 장 마지막 절까지 닿아 있으면 다음 장에서 이어 고를 수 있게 둬요
  function keepSpan(book, ch) {
    const s = st.span; if (!s || book !== st.book) return false;
    const a = relV(book, s.from), z = relV(book, s.to);
    return (ch >= a.ch && ch <= z.ch) || (ch === z.ch + 1 && z.v === B.verseCount(book, z.ch));
  }
  function setSel(sel, keep = false) {
    st.sel = sel;
    if (!sel && !keep) st.span = null;
    // 고른 표시만 바꿔요 (목록을 다시 만들지 않아 스크롤이 그대로)
    colEl.querySelectorAll('.bt-v').forEach((v) => {
      const n = +v.dataset.n, inS = !!sel && n >= sel.from && n <= sel.to;
      v.classList.toggle('sel', inS); v.classList.toggle('first', inS && n === sel.from); v.classList.toggle('last', inS && n === sel.to);
    });
    renderHead();
    if (!sel && !keep) { const sc = scrollEl.scrollTop; renderText().then(() => { scrollEl.scrollTop = sc; }); } // 북마크 표시 반영
  }

  // ---------- 장 끝 (읽기 전 · 방금 읽음 · 이미 읽은 장 · 권을 다 읽음) ----------
  const prevOf = () => (st.ch > 1 ? { book: st.book, ch: st.ch - 1 } : st.book > 1 ? { book: st.book - 1, ch: chCount(st.book - 1) } : null);
  const nextOf = () => (st.ch < chCount(st.book) ? { book: st.book, ch: st.ch + 1 } : st.book < books.length ? { book: st.book + 1, ch: 1 } : null);
  const navLabel = (t) => (t.book === st.book ? chLabel(t.book, t.ch) : `${bookOf(t.book).name} ${chLabel(t.book, t.ch)}`);
  function renderEnd() {
    const el = colEl.querySelector('.bt-end');
    if (!el) return;
    const key = `${st.book}:${st.ch}`, read = S.isRead(st.book, st.ch);
    const jr = st.justRead?.key === key && read ? st.justRead : null;
    const prev = prevOf(), next = nextOf();
    const nextCls = 'text'; // 읽은 뒤에도 다음 버튼은 그대로 (11/26 민정님 시안 수정)
    let mid;
    if (!read) mid = '<button class="bt-btn primary" data-a="read">다 읽었어요</button>';
    else if (jr?.bookDone) mid = `<div class="bt-done">${bIco('checks')}${esc(bookOf(st.book).name)}${objJosa(bookOf(st.book).name)} 다 읽었어요</div><button class="bt-booklink" data-a="tobooks">66권 중 ${fullBooks()}권 다 읽음 ${bIco('rowchev')}</button>`;
    else if (jr) mid = `<div class="bt-done">${bIco('checks')}다 읽은 장이에요</div>`;
    else mid = `<div class="bt-done">${bIco('checks')}다 읽은 장이에요</div><button class="bt-btn outline-s" data-a="unread">읽음 취소</button>`;
    el.innerHTML = `<div class="bt-div"></div><div class="bt-nav">
      ${prev ? `<button class="bt-btn text" data-go="${prev.book}|${prev.ch}">${bIco('cl')}${esc(navLabel(prev))}</button>` : '<span></span>'}
      <div class="bt-mid">${mid}</div>
      ${next ? `<button class="bt-btn ${nextCls}" data-go="${next.book}|${next.ch}">${esc(navLabel(next))}${bIco('cr')}</button>` : '<span></span>'}
    </div>`;
    el.querySelectorAll('[data-go]').forEach((x) => x.addEventListener('click', () => { const [bk, c] = x.dataset.go.split('|').map(Number); openChapter(bk, c); }));
    el.querySelector('[data-a="read"]')?.addEventListener('click', markRead);
    el.querySelector('[data-a="unread"]')?.addEventListener('click', () => { S.setRead(st.book, st.ch, false); track('bible_unread'); st.justRead = null; renderLeft(); renderEnd(); });
    el.querySelector('[data-a="tobooks"]')?.addEventListener('click', () => { st.left = 'books'; renderLeft(); });
  }
  function markRead() {
    const b = bookOf(st.book), n = b.verses.length;
    const wasLast = S.readCount(st.book, n) === n - 1; // 권의 마지막 안 읽은 장
    S.setRead(st.book, st.ch, true);
    track('bible_read');
    st.justRead = { key: `${st.book}:${st.ch}`, bookDone: wasLast };
    renderLeft(); renderEnd();
    const undo = () => { S.setRead(st.book, st.ch, false); st.justRead = null; renderLeft(); renderEnd(); track('bible_read_undo'); };
    if (wasLast) rtoastAct(`${b.name}${objJosa(b.name)} 다 읽었어요`, '되돌리기', undo);
    else rtoastAct(`${b.name} ${chLabel(st.book, st.ch)}${objJosa(chLabel(st.book, st.ch))} 다 읽었어요`, '되돌리기', undo);
  }

  // ---------- Aa 보기 설정: 공통 바텀시트(openViewSheet) ----------
  function openAa() { return openViewSheet(() => colEl.setAttribute('style', viewStyle())); }

  // ---------- 장 열기 · 읽던 곳 기억 ----------
  function firstVisible() {
    const top = scrollEl.getBoundingClientRect().top;
    const v = [...colEl.querySelectorAll('.bt-v')].find((x) => x.getBoundingClientRect().bottom > top + 8);
    return v ? +v.dataset.n : 1;
  }
  function openChapter(book, ch, verse = 1) {
    if (book !== st.book || ch !== st.ch) { st.justRead = null; st.notesOpen = false; }
    if (!keepSpan(book, ch)) st.span = null;
    st.book = book; st.ch = ch; st.scrollTo = verse; st.bookMarked = true;
    { const part = spanParts().find((q) => q.ch === ch); st.sel = part ? { from: part.from, to: part.to, tr: part.tr } : null; }
    saveLoc(verse);
    renderLeft(); renderHead(); renderText();
  }
  let saveT = 0;
  scrollEl.addEventListener('scroll', () => { clearTimeout(saveT); saveT = setTimeout(() => saveLoc(firstVisible()), 400); }, { passive: true });
  cleanup = () => { clearTimeout(saveT); };

  saveLoc(st.scrollTo);
  renderLeft(); renderHead(); renderText();
}

// 홈은 스크롤 없이 한 화면에 맞춰요.
// 요소 크기는 시안(1194×834) 그대로 두고, 화면이 더 길면 간격을 넓히고, 짧으면 간격부터 줄인 뒤 그래도 모자라면 전체를 살짝 줄여요.
const HOME_MIN_W = 1122; // 왼쪽 숫자 320 + 간격 24 + 점 지도 730 + 좌우 여백 48
// S = 맨 위 여백. 시안의 32는 아이패드 상태바라서 그대로 두지 않고, 상태바가 없으면 16, 있으면 상태바 높이만큼 비워요.
const GAP_NAT = { S: 16, B: 4, C: 24, D: 36, E: 36, F: 24 };
const GAP_MIN = { S: 8, B: 0, C: 16, D: 24, E: 24, F: 16 };
const GAP_GROW = { S: 0, B: 0, C: 1, D: 1.5, E: 1.5, F: 1 };
function fitHome() {
  const home = app.querySelector('.home'), inner = home?.querySelector('.home-inner');
  if (!inner) return;
  // 13인치(가로 1300 이상)는 큰 화면 시안(1376×1032)으로: 카드 · 점 지도가 더 커요
  home.classList.toggle('lg', home.clientWidth >= 1300);
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;width:env(safe-area-inset-bottom,0px)';
  document.body.appendChild(probe);
  const sb = probe.offsetWidth;
  probe.remove();
  // 위쪽 상태 표시줄 자리는 CSS(.home padding-top = safe-area)가 잡아요. iPad 앱에서 32로 피그마 상태 표시줄(32)과 같아서
  // 내비게이션을 바로 그 아래에 붙여요 (iPad 화면을 찍어서 피그마 위치와 맞춤, 11/21). 상태 표시줄이 없으면(사파리) 16.
  const pt = parseFloat(getComputedStyle(home).paddingTop) || 0;
  // 맨 위 여백(S)은 이제 내비게이션이 가져가요 (줄이지 않는 칸)
  const nat = { ...GAP_NAT, S: 0, F: Math.max(GAP_NAT.F, sb + 12) };
  const min = { ...GAP_MIN, S: 0, F: Math.max(GAP_MIN.F, sb + 8) };
  const nav = home.querySelector(':scope > .home-nav');
  const navH = nav ? nav.offsetHeight + (parseFloat(getComputedStyle(nav).marginTop) || 0) : 0;
  const fixed = [...inner.children].reduce((a, el) => a + el.offsetHeight, 0);
  const W = home.clientWidth;
  // 너비가 시안보다 좁으면(아이패드 미니 등) 먼저 전체를 그 폭에 맞게 줄여요
  const portrait = matchMedia('(orientation: portrait)').matches;
  const zW = portrait ? 1 : Math.min(1, W / HOME_MIN_W);
  const H = (home.clientHeight - pt - navH) / zW;
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  let g = {}, z = 1;
  if (H >= fixed + sum(nat)) {
    const extra = H - fixed - sum(nat), w = sum(GAP_GROW);
    for (const k in nat) g[k] = nat[k] + (extra * GAP_GROW[k]) / w;
  } else if (H >= fixed + sum(min)) {
    const t = (H - fixed - sum(min)) / (sum(nat) - sum(min));
    for (const k in nat) g[k] = min[k] + t * (nat[k] - min[k]);
  } else {
    g = min;
    z = Math.max(0.6, H / (fixed + sum(min)));
  }
  z *= zW;
  for (const k in g) inner.style.setProperty('--g' + k, g[k].toFixed(2) + 'px');
  inner.style.width = z === 1 ? '' : W / z + 'px';
  inner.style.transform = z === 1 ? '' : `scale(${z})`;
}

function accountHTML() {
  if (!C.enabled || !Object.values(C.loginOptions).some(Boolean)) return '';
  const u = C.currentUser();
  if (!u) {
    return `<button class="toggle-row" data-act="login"><span>로그인하고 노트 보관하기<small class="toggle-sub">${localNotesSub()}</small></span>${icon.chevRight}</button>`;
  }
  const st = C.syncStatus();
  const ago = st.lastSync ? relTime(st.lastSync) : '';
  const line = {
    syncing: '서버에 올리는 중…',
    ok: st.pending ? `올릴 노트 ${st.pending}편 대기 중` : `서버에 보관됨${ago ? ' · ' + ago : ''}`,
    offline: '인터넷 연결이 없어요. 이 기기에 저장해 두고 연결되면 올려요',
    error: '서버에 올리지 못했어요. 이 기기에는 저장돼 있어요',
    quota: '보관 용량(500MB)이 다 찼어요. 이 기기에만 저장돼요',
    off: '',
  }[st.status];
  return `<div class="toggle-row acct"><span>${esc(C.displayName())}<small class="toggle-sub">${C.providerName() ? C.providerName() + ' 로그인 · ' : ''}<span data-sync>${line}</span></small></span>
      <button class="btn btn-outline" data-act="sync">지금 맞추기</button></div>
    <button class="toggle-row" data-act="logout">로그아웃<small class="toggle-sub">이 기기에서만 노트가 빠지고, 서버에는 그대로 남아요</small></button>
    <button class="toggle-row" data-act="delacct" style="color:var(--accent-mid)">계정과 보관한 노트 모두 지우기</button>`;
}
function relTime(ms) {
  const m = Math.floor((Date.now() - ms) / 60000);
  if (m < 1) return '방금'; if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60); return h < 24 ? `${h}시간 전` : `${Math.floor(h / 24)}일 전`;
}


// ---------- 로그인 · 보관 안내 ----------
// 보관 안내 문구 (로그인 전 창과 로그인 뒤 확인 창이 같이 써요)
function consentHTML(localCount) {
  return `<ul class="consent">
    <li>이 앱에서 쓴 노트(손글씨, 제목, 설교자, 본문, 날짜)와 읽기 기록, 북마크를 서버에 보관해요.</li>
    <li>보관 기간은 ${esc(C.consentInfo.KEEP_UNTIL)}</li>
    <li>노트는 내 계정으로만 열려요. 운영자는 노트 수와 용량만 확인해요.</li>
    <li>설정에서 언제든 모두 지울 수 있어요.</li>
    <li>로그인에는 이메일, 이름, 프로필 사진만 써요.</li>
    <li>로그인은 만 14세 이상만 할 수 있어요. 만 14세 미만은 로그인 없이 쓸 수 있어요.</li>
    ${localCount ? `<li>이 기기에서 이미 쓴 노트 ${localCount}편도 함께 보관돼요.</li>` : ''}
  </ul>`;
}

function askConsentAfterLogin({ localCount }) {
  return new Promise((resolve) => {
    modal(`<div class="modal content"><h3>노트 보관 안내</h3><p class="sub">계속 쓰려면 아래 내용에 동의해 주세요</p>${consentHTML(localCount)}
      <div class="modal-col"><button class="btn btn-l btn-primary" data-a="yes">만 14세 이상이에요 · 동의하고 보관</button><button class="btn btn-l btn-text" data-a="no">동의 안 함</button></div></div>`, (d, close) => {
      // 바깥을 눌러도 로그아웃되지 않게 (12/11: 동의 버전이 바뀌어 다시 묻는 경우가 있어요). 버튼으로만 정해요
      d.addEventListener('click', (e) => { if (e.target === d) e.stopImmediatePropagation(); }, true);
      d.querySelector('[data-a="no"]').addEventListener('click', () => { close(); resolve(false); });
      d.querySelector('[data-a="yes"]').addEventListener('click', () => { close(); resolve(true); });
    });
  });
}

function openLogin() {
  const L = C.loginOptions;
  const native = C.isNativeApp();
  const google = L.google && (!native || C.hasNativeOAuth()); // 앱 안 웹화면 로그인은 구글이 막아서, 시스템 로그인 창이 있는 빌드(42~)에서만
  const linkMode = C.emailMode !== 'code';
  // 링크 방식은 메일 링크가 Safari로 열려서, 아이패드 앱·홈 화면 앱 안에서는 로그인이 이어지지 않아요
  const email = L.email && !(linkMode && (native || C.isStandalone()));
  modal(`<div class="modal content login">
    <h3>내 노트를 보관할까요?</h3>
    <p class="sub">로그인하면 ${HERE_GONE()} 노트가 남아요</p>
    ${consentHTML(S.unownedCount())}
    <label class="agree"><input type="checkbox" class="cbx" data-a="agree"><span>만 14세 이상이며, 위 내용을 확인했고 동의해요</span></label>
    <div class="login-btns">
      ${google ? `<button class="btn btn-l btn-outline" data-p="google" disabled><span class="lg lg-google" aria-hidden="true"></span>구글로 계속하기</button>` : ''}
      ${L.kakao ? `<button class="btn btn-l btn-outline" data-p="kakao" disabled><span class="lg lg-kakao" aria-hidden="true"></span>카카오로 계속하기</button>` : ''}
      ${L.apple && C.hasNativeApple() ? `<button class="btn btn-l ob-lg apple" data-p="apple" disabled><span class="lg lg-apple" aria-hidden="true"></span>Apple로 계속하기</button>` : ''}
      ${email ? `<button class="btn btn-l btn-outline" data-a="email" disabled>${linkMode ? '이메일로 로그인 링크 받기' : '이메일로 코드 받기'}</button>
      <div class="email-box" hidden>
        <div class="field"><label>이메일</label><input type="email" inputmode="email" autocomplete="email" placeholder="name@example.com" data-f="email"></div>
        <div class="field" hidden><label>메일로 받은 숫자</label><input inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="6자리 숫자" data-f="code"></div>
        <p class="login-note" data-f="sent" hidden></p>
        <button class="btn btn-l btn-primary" data-a="send">${linkMode ? '링크 보내기' : '코드 보내기'}</button>
      </div>` : ''}
      <button class="btn btn-l btn-text" data-a="close">나중에</button>
    </div>
    ${L.google && !google ? '<p class="login-note">구글 로그인은 Safari에서 주소를 열었을 때만 돼요.</p>' : ''}
  </div>`, (d, close) => {
    const off = C.on((w) => { if (w === 'user' && C.currentUser()) { off(); close(); go('home'); } });
    const agree = d.querySelector('[data-a="agree"]');
    agree.addEventListener('change', () => d.querySelectorAll('[data-p], [data-a="email"]').forEach((b) => { b.disabled = !agree.checked; }));
    d.querySelector('[data-a="close"]').addEventListener('click', close);
    d.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', async () => {
      track('login_' + b.dataset.p);
      b.disabled = true;
      try { if ((await C.signInWith(b.dataset.p)) === false) b.disabled = false; } // 로그인 화면으로 넘어가요 (Apple 창을 닫으면 false)
      catch (e) { console.warn(e); b.disabled = false; toast(`로그인하지 못했어요 (${e?.message || e})`, 4000); }
    }));
    const box = d.querySelector('.email-box');
    d.querySelector('[data-a="email"]')?.addEventListener('click', (e) => { e.currentTarget.hidden = true; box.hidden = false; box.querySelector('[data-f="email"]').focus(); });
    let sentTo = null;
    d.querySelector('[data-a="send"]')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const email = box.querySelector('[data-f="email"]').value.trim();
      const codeF = box.querySelector('[data-f="code"]');
      btn.disabled = true;
      try {
        if (!sentTo) {
          if (!/^\S+@\S+\.\S+$/.test(email)) { toast('이메일 주소를 확인해 주세요'); return; }
          await C.sendEmailCode(email);
          sentTo = email;
          if (linkMode) {
            const note = box.querySelector('[data-f="sent"]');
            note.hidden = false;
            note.textContent = `${email}로 메일을 보냈어요. 이 기기의 메일 앱에서 "Sign in" 링크를 누르면 로그인돼요. 메일이 안 보이면 스팸함도 확인해 주세요.`;
            btn.hidden = true;
            return;
          }
          codeF.parentElement.hidden = false; codeF.focus();
          btn.textContent = '로그인';
          toast('메일로 숫자를 보냈어요. 메일함을 확인해 주세요', 3000);
        } else {
          const code = codeF.value.replace(/\D/g, '');
          if (code.length < 6) { toast('메일로 받은 숫자를 넣어 주세요'); return; }
          await C.verifyEmailCode(sentTo, code);
          close();
        }
      } catch (err) {
        console.warn(err);
        const m = String(err?.message || '');
        toast(/rate|limit|seconds/i.test(m) ? '잠시 뒤에 다시 보내 주세요' : sentTo ? '숫자가 맞지 않거나 시간이 지났어요' : '메일을 보내지 못했어요', 3000);
      } finally { btn.disabled = false; }
    });
  });
}

// =========================================================
// T2 · T3 본문 고르기
// =========================================================
function Pick(arg = {}) {
  if (arg.passages?.length && !arg.passage) arg = { ...arg, passage: arg.passages[0] }; // 성경 탭에서 장을 넘겨 고른 본문 (12/9)
  // 성경 탭 "노트 쓰기": 고른 구절을 본문으로 정해서 열어요 (정책 14)
  // 돌아갈 곳: 성경 탭 "노트 쓰기"면 성경, 노트 탭 펜 버튼이면 노트 목록, 그 밖엔 홈 (11/26)
  const backTo = arg.back || (arg.passage ? 'bible' : 'home');
  const st = { info: { date: todayISO(), title: '', preacher: '' }, infoOpen: true, passages: arg.passages?.length ? arg.passages.map((p) => ({ ...p })) : arg.passage ? [arg.passage] : [], paper: PAPERS.some((p) => p[0] === S.settings.lastPaper) ? S.settings.lastPaper : 'lined' }; // 마지막에 고른 종이로 시작
  app.innerHTML = `<div class="screen">
    <header class="topbar"><div class="left"><button class="pill-back" data-act="home" data-glass="pick-back" data-glass-icon="cl" data-glass-iw="9" data-glass-ih="18">${bIco('cl')}${({ home: '홈', bible: '성경', notes: '노트' })[backTo]}</button></div>
      <div class="title">오늘 설교 기록하기</div><div class="right"></div></header>
    <div class="workspace">
      <section class="panel bible-panel"></section>
      <section class="panel right-panel dashed"></section>
    </div></div>`;
  const right = app.querySelector('.right-panel');
  const bp = new BiblePanel(app.querySelector('.bible-panel'), {
    mode: 'pick',
    crossChapter: true, // 장을 넘는 본문 (12/9 민정님: 말라기 2:10~3:1)
    viewStyle: bibleViewStyle,
    onAa: () => openViewSheet(() => bp.applyView()),
    start: arg.passage ? { book: arg.passage.book, ch: arg.passage.ch, verse: arg.passage.from } : null,
    marks: () => ({
      today: [...st.passages],
      noteVerses: (() => {
        const set = new Set();
        S.allNotes().forEach((n) => n.passages.forEach((p) => { if (p.book === bp.book && p.ch === bp.ch) for (let v = p.from; v <= p.to; v++) set.add(v); }));
        return set;
      })(),
      chapterHasNotes: (b, c) => S.allNotes().some((n) => n.passages.some((p) => p.book === b && p.ch === c)),
    }),
    onChange: () => { lastLocation = { book: bp.book, ch: bp.ch }; renderRight(); },
  });
  app.querySelector('[data-act="home"]').addEventListener('click', () => go(backTo)); // 온 곳으로 (성경 탭이면 읽던 성경)

  const current = () => [...st.passages, ...bp.selections];

  // 예전 노트 탭 (T7): 첫 탭은 고르던 화면 그대로, 노트는 '노트 쓰기'를 눌러야 만들어져요
  const pt = { tabs: [], active: null, paper: null, infoOpen: false };
  function tabsHTML() {
    if (!pt.tabs.length) return '';
    const ps = current();
    const mine = `${fmtShort(st.info.date)}  ${ps.length ? B.refsText(ps, true) : '새 노트'}`;
    return `<div class="tabs"><button class="tab ${pt.active ? '' : 'on'}" data-tab=""><span class="tl">${esc(mine)}</span></button>${pt.tabs.map((id) => {
      const n = S.getNote(id);
      return `<button class="tab ${id === pt.active ? 'on' : ''}" data-tab="${id}"><span class="tl">${esc(`${fmtShort(n.date)}  ${refList(n)}`)}</span><span class="tx" data-close="${id}" aria-label="탭 닫기">×</span></button>`;
    }).join('')}</div>`;
  }
  function bindTabs() {
    right.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', (e) => {
      const c = e.target.closest('[data-close]');
      if (c) { pt.tabs = pt.tabs.filter((t) => t !== c.dataset.close); if (pt.active === c.dataset.close) pt.active = null; renderRight(); return; }
      pt.active = b.dataset.tab || null; pt.infoOpen = false; renderRight();
    }));
  }
  function openOldTab(id) {
    if (!pt.tabs.includes(id)) pt.tabs.push(id);
    track('task4_open_old_note_tab');
    pt.active = id; pt.infoOpen = false; renderRight();
  }
  async function renderOld() {
    const n = S.getNote(pt.active);
    await fillTexts(n);
    if (pt.paper) { pt.paper.destroy(); pt.paper = null; }
    right.className = 'panel right-panel note';
    right.innerHTML = `${tabsHTML()}<div class="info-slot">${infoHTML(n, pt.infoOpen, true)}<div class="ro-summary">🔒 읽기 모드 · 수정은 노트 목록에서 가능해요</div></div><div class="paper-scroll"></div>`;
    bindTabs();
    bindInfo(right.querySelector('.info-slot'), n, () => {}, (open) => { pt.infoOpen = open; renderOld(); });
    pt.paper = new Paper(right.querySelector('.paper-scroll'), n, { readonly: true, fingerDraw: S.settings.fingerDraw, onChange: () => {}, onHistory: () => {} });
    await pt.paper.render();
  }

  async function renderRight() {
    if (pt.active) return renderOld();
    if (pt.paper) { pt.paper.destroy(); pt.paper = null; }
    right.className = 'panel right-panel dashed';
    const ps = current();
    const others = ps.length ? otherNotesFor(ps) : [];
    const texts = await Promise.all(ps.map(withText));
    right.innerHTML = `${tabsHTML()}${infoHTML(st.info, st.infoOpen)}
      ${!ps.length ? `<div class="pick-empty">← 왼쪽에서 오늘 본문을 골라주세요</div>
        <button class="link-more" data-act="nopassage">본문 없이 먼저 쓰기 ${icon.arrowRight.replace('width="24" height="24"', 'width="18" height="18"')}</button>` : `
      <div class="pick-body">
        ${B.groupRefs(texts).map((g) => { const i0 = texts.indexOf(g[0]); return `<div class="pick-ref">${esc(B.groupText(g))} <button class="x-btn" data-rm="${i0}" data-rmn="${g.length}" aria-label="빼기">${icon.x.replace('width="24" height="24"', 'width="14" height="14"')}</button></div>
          <div class="pick-verses">${g.map((p, k) => p.text.map((v, j) => `<div><span class="vn">${v.n}</span><span class="vt">${esc(v.t)}</span></div>`).join('')).join('')}</div>`; }).join('<div style="height:16px"></div>')}
        ${bp.selections.length ? `<div><button class="pick-addmore" data-act="addmore">${icon.plus.replace('width="24" height="24"', 'width="16" height="16"')}본문 추가</button></div>` : ''}
        ${others.length ? `<div class="pick-sub">이 본문이 포함된 노트 ${others.length}개</div>
          <div class="note-cards">${others.map((n) => `<button class="note-card" data-old="${n.id}"><div class="meta">${fmtShort(n.date)} · ${esc(refList(n))} · ${esc(n.preacher || '')}</div><div class="ttl">${esc(n.title || '제목 없음')} →</div></button>`).join('')}</div>` : ''}
      </div>
      <div class="pick-foot">
        <button class="paper-select" data-act="paper"><span class="paper-thumb ${st.paper}"></span>${PAPERS.find((p) => p[0] === st.paper)[1]} <svg width="12" height="16" viewBox="0 0 12 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m3 6 3-3 3 3M3 10l3 3 3-3"/></svg></button>
        <button class="btn btn-primary btn-l" data-act="start">이 본문으로 노트 쓰기</button>
      </div>`}`;
    bindTabs();
    bindInfo(right, st.info, () => { if (pt.tabs.length) { const t = right.querySelector('.tab.on .tl'); if (t) t.textContent = `${fmtShort(st.info.date)}  ${ps.length ? B.refsText(ps, true) : '새 노트'}`; } }, (open) => { st.infoOpen = open; renderRight(); });
    right.querySelector('[data-act="nopassage"]')?.addEventListener('click', () => start([]));
    right.querySelector('[data-act="addmore"]')?.addEventListener('click', () => { st.passages.push(...bp.selections); bp.clearSel(); toast('왼쪽에서 다음 본문을 골라주세요'); });
    right.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => {
      const i = +b.dataset.rm, k = +b.dataset.rmn || 1;
      if (i < st.passages.length) { st.passages.splice(i, k); renderRight(); bp.render({ keepScroll: true }); } else bp.clearSel();
    }));
    right.querySelector('[data-act="start"]')?.addEventListener('click', () => start(current()));
    right.querySelectorAll('[data-old]').forEach((b) => b.addEventListener('click', () => openOldTab(b.dataset.old)));
    right.querySelector('[data-act="paper"]')?.addEventListener('click', (e) => paperMenu(e.currentTarget, st.paper, (v) => { st.paper = v; S.settings.lastPaper = v; S.saveSettings(); renderRight(); }));
  }

  async function start(passages) {
    track(passages.length ? 'task1_start_with_passage' : 'task5_start_without_passage');
    if (blockNewNote(() => start(passages))) return;
    const withTexts = await Promise.all(passages.map(withText));
    const note = S.newNote({ ...st.info, passages: withTexts, paper: st.paper });
    const loc = passages[0] ? { book: passages[0].book, ch: passages[0].ch, verse: passages[0].from } : lastLocation || { book: bp.book, ch: bp.ch };
    go('note', { noteId: note.id, start: loc, from: 'pick', back: backTo === 'home' ? undefined : backTo });
  }
  renderRight();
}

function paperMenu(anchor, cur, onPick) {
  const r = anchor.getBoundingClientRect();
  modal(`<div class="tb-menu" style="position:fixed;left:${r.left}px;bottom:${innerHeight - r.top + 8}px;right:auto">
    <h6>종이 종류</h6><div class="row">${PAPERS.map(([k, l]) => `<button class="paper-opt ${k === cur ? 'on' : ''}" data-p="${k}"><span class="paper-thumb ${k}"></span>${l.replace(' 종이', '')}</button>`).join('')}</div></div>`,
  (d, close) => { d.style.background = 'transparent'; d.classList.add('clear'); d.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { close(); onPick(b.dataset.p); })); });
}

// 로그인 안 한 사람: 노트가 이 iPad에만 있다는 안내 (12/7 민정님)
const localNoteCount = () => S.allNotes().filter((n) => !n.seed).length;
// 계정 노트를 받아 오는 중 (12/11 민정님: 로그인 뒤 노트가 하나씩 생겨 일부가 사라진 것 같았어요). 다 받으면 한꺼번에 보여요
function pullLine(cls = '') {
  const p = C.currentUser() && C.pullState();
  return p ? `<div class="pull-line ${cls}" role="status"><span class="pull-spin" aria-hidden="true"></span><span class="pull-txt">${pullText(p)}</span></div>` : '';
}
const pulling = () => !!(C.currentUser() && C.pullState()); // 홈은 안에 C(원 둘레)라는 이름이 따로 있어서 이걸 써요
const pullText = (p) => `노트를 불러오고 있어요${p.total ? ` · ${p.done}/${p.total}` : '…'}`;
// 줄이 이미 있으면 글자만 바꿔요 (true). 줄이 생기거나 없어져야 하면 false → 화면을 다시 그려요
function updatePullLine() {
  const el = app.querySelector('.pull-line .pull-txt'), p = C.currentUser() && C.pullState();
  if (!el || !p) return false;
  el.textContent = pullText(p); return true;
}
// 노트가 있는 곳 (12/11 민정님): 앱은 'iPad', 웹은 '브라우저'
const HERE = () => (C.isNativeApp() ? '이 iPad' : '이 브라우저');
const HERE_GONE = () => (C.isNativeApp() ? 'iPad를 바꾸거나 앱을 지워도' : '기기를 바꾸거나 브라우저 기록을 지워도');
const HERE_SWAP = () => (C.isNativeApp() ? 'iPad를 바꿔도' : '기기를 바꿔도');
const localNotesSub = () => { const n = localNoteCount(); return (n ? `지금 노트 ${n}편이 ${HERE()}에만 있어요.` : `노트는 ${HERE()}에만 저장돼요.`) + ` 로그인하면 ${HERE_GONE()} 남아요.`; };
function localNotesLine() {
  const n = localNoteCount();
  return n ? `노트 ${n}편 · ${HERE()}에만 있어요` : `노트는 ${HERE()}에만 저장돼요`;
}
// 로그인 안 했으면 노트 화면에서 나온 직후에만 띄워요 (쓰는 중엔 방해돼서, 12/7 민정님)
// 노트가 처음 3편 · 10편 · 30편이 됐을 때 한 번씩, 그 밖에는 마지막 안내에서 14일 지나면 한 번. 하루 두 번은 안 띄워요
const NUDGE_KEY = 'lumenib.localNudge', NUDGE_STEPS = [3, 10, 30], DAY = 864e5;
window.__lumenibLocalNudge = () => localNotesNudge(); // 회귀 점검용
function localNotesNudge(now = Date.now()) {
  try {
    const n = localNoteCount();
    if (C.currentUser() || n < 3) return;
    const raw = localStorage.getItem(NUDGE_KEY);
    let st = { at: 0, step: 0 };
    if (raw === '1') st = { at: 0, step: 3 }; // 예전 기록(한 번만 띄우던 때)
    else if (raw) try { st = { ...st, ...JSON.parse(raw) }; } catch {}
    if (now - st.at < DAY) return;
    const step = Math.max(...NUDGE_STEPS.filter((k) => n >= k));
    if (!(step > st.step || now - st.at >= 14 * DAY)) return;
    localStorage.setItem(NUDGE_KEY, JSON.stringify({ at: now, step: Math.max(step, st.step) }));
  } catch { return; }
  track('local_notes_nudge');
  setTimeout(() => toastAction(`노트가 ${HERE()}에만 있어요. 로그인하면 안전하게 보관돼요`, '로그인', () => openLogin(), 6000), 500); // 다음 화면이 그려진 뒤에
}

// 설교 정보 (날짜 · 제목 · 설교자 · 분류)
// 분류(12/5 정책 13): 접으면 제목 앞에 분류 배지(없으면 안 보임), 펴면 '분류' 줄에 칩 + '+ 추가'
// '주일예배로' · '새벽기도회로' · '청년부으로'(받침, ㄹ 빼고)
const josaRo = (w) => { const c = (w || '').charCodeAt(w.length - 1) - 0xac00; if (c < 0 || c > 11171) return '로'; const j = c % 28; return j && j !== 8 ? '으로' : '로'; };
const catBadge = (c, cls = '') => (c ? `<span class="cat-badge${cls}">${esc(c.name)}</span>` : '');
function infoHTML(info, open, readonly = false) {
  const cat = S.findCategory(info.category);
  const summary = info.title || info.preacher || cat
    ? `${catBadge(cat)}<span class="ttl">${esc(info.title || '제목 없음')}</span>${info.preacher ? `<span class="sub">${esc(info.preacher)}</span>` : ''}`
    : '<span class="muted">설교 정보 (선택)</span>';
  return `<div class="info">
    <button class="info-head" data-act="info">${open ? '설교 정보' : summary}${open ? icon.chevUp : icon.chevDown}</button>
    ${open ? `<div class="info-fields">
      <div class="field"><label>날짜</label><div class="date-show"><span>${fmtFull(info.date)}</span>${icon.calendar.replace('width="24" height="24"', 'width="20" height="20"')}${readonly ? '' : `<input type="date" value="${info.date}" data-f="date">`}</div></div>
      <div class="field"><label>설교 제목</label><input data-f="title" placeholder="입력(선택)" value="${esc(info.title)}" ${readonly ? 'readonly' : ''}></div>
      <div class="field"><label>설교자</label><input data-f="preacher" placeholder="입력(선택)" value="${esc(info.preacher)}" ${readonly ? 'readonly' : ''}></div>
      <div class="field cat-field"><label>분류</label><div class="cat-row${readonly ? ' ro' : ''}">${catRowHTML(info, readonly)}</div></div>
    </div>` : ''}</div>`;
}
function catRowHTML(info, readonly) {
  if (readonly) { const c = S.findCategory(info.category); return c ? `<span class="cat-chip on ro">${esc(c.name)}</span>` : '<span class="cat-none">분류 없음</span>'; }
  return `${S.categories().map((c) => `<button class="cat-chip${c.id === info.category ? ' on' : ''}" data-cat="${esc(c.id)}" aria-pressed="${c.id === info.category}">${esc(c.name)}</button>`).join('')}<button class="cat-chip more" data-cat-more hidden>더보기${NOTE_ICON('down')}</button><button class="cat-chip add" data-cat-add><i class="nl-ico cat-plus" aria-hidden="true"></i>추가</button>`;
}
// 한 줄에 들어가는 칩만 보이고 나머지는 '더보기' 메뉴로. 고른 분류가 더보기 안이면 더보기 바로 앞에 보여요
function fitCatRow(row, selId) {
  const chips = [...row.querySelectorAll('[data-cat]')], more = row.querySelector('[data-cat-more]'), add = row.querySelector('[data-cat-add]');
  if (!add) return [];
  chips.forEach((c) => { c.hidden = false; c.style.order = ''; });
  more.hidden = true; more.style.order = 999; add.style.order = 1000;
  const W = row.clientWidth;
  if (!W) return [];
  const gap = parseFloat(getComputedStyle(row).columnGap) || 8;
  const w = (el) => el.getBoundingClientRect().width;
  const ws = chips.map(w), addW = w(add);
  const total = ws.reduce((a, b) => a + b + gap, 0) + addW;
  if (total <= W + 0.5) return [];
  more.hidden = false;
  const room = W - addW - w(more) - gap * 2;
  const selI = chips.findIndex((c) => c.dataset.cat === selId);
  let used = 0, k = 0;
  while (k < chips.length && used + ws[k] + (k ? gap : 0) <= room) { used += ws[k] + (k ? gap : 0); k++; }
  if (selI >= k) { // 고른 분류를 더보기 앞에 넣을 자리를 만들어요
    while (k > 0 && used + gap + ws[selI] > room) { k--; used -= ws[k] + (k ? gap : 0); }
  }
  const hidden = [];
  chips.forEach((c, i) => {
    if (i < k) return;
    if (i === selI) { c.style.order = 998; return; }
    c.hidden = true; hidden.push(c.dataset.cat);
  });
  return hidden;
}
function bindInfo(root, info, onEdit, onToggle) {
  root.querySelector('[data-act="info"]').addEventListener('click', () => onToggle(!root.querySelector('.info-fields')));
  root.querySelectorAll('[data-f]').forEach((inp) => inp.addEventListener(inp.type === 'date' ? 'change' : 'input', () => {
    if (inp.type === 'date' && !inp.value) return;
    info[inp.dataset.f] = inp.value;
    if (inp.type === 'date') inp.parentElement.querySelector('.num').textContent = fmtFull(inp.value);
    onEdit();
  }));
  const row = root.querySelector('.cat-row:not(.ro)');
  if (row) bindCatRow(row, info, onEdit);
}
function bindCatRow(row, info, onEdit) {
  let hidden = [];
  const redraw = () => { row.innerHTML = catRowHTML(info, false); wire(); };
  const pick = (id) => {
    info.category = info.category === id ? null : id; // 한 번 더 누르면 풀려요
    track(info.category ? 'category_pick' : 'category_unpick');
    onEdit(); redraw();
  };
  const wire = () => {
    hidden = fitCatRow(row, info.category);
    row.querySelectorAll('[data-cat]').forEach((b) => {
      let lp = 0, longed = false;
      const cancel = () => clearTimeout(lp);
      b.addEventListener('pointerdown', () => { longed = false; cancel(); lp = setTimeout(() => { longed = true; catItemMenu(b, b.dataset.cat); }, 500); }, { passive: true });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => b.addEventListener(t, cancel, { passive: true }));
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      b.addEventListener('click', (e) => { if (longed) { e.preventDefault(); longed = false; return; } pick(b.dataset.cat); });
    });
    const more = row.querySelector('[data-cat-more]');
    more?.addEventListener('click', () => openMenu(more, [...hidden.map((id) => ({ id, title: S.findCategory(id)?.name || '' })), { divider: true }, { id: '__manage', title: '분류 편집', icon: 'pencil' }], (id) => {
      if (id !== '__manage') return pick(id);
      openCatManage(() => { if (info.category && !S.findCategory(info.category)) { info.category = null; onEdit(); } if (row.isConnected) redraw(); });
    }));
    row.querySelector('[data-cat-add]')?.addEventListener('click', (e) => catPopover(e.currentTarget, row, null, (c) => {
      info.category = c.id; track('category_add'); onEdit(); redraw();
    }));
  };
  // 길게 누르면 편집 / 삭제 (피그마 Menu, 삭제는 빨강)
  function catItemMenu(chip, id) {
    const c = S.findCategory(id);
    if (!c) return;
    navigator.vibrate?.(10);
    const renamed = () => { track('category_rename'); onEdit(); redraw(); };
    const delSheet = { message: `'${c.name}' 분류를 지울까요? 이 분류로 묶인 노트 ${S.categoryCount(id)}개는 '분류 없음'이 돼요.`, buttons: [{ id: 'yes', title: '분류 삭제', danger: true }] };
    const doDelete = () => {
      if (!S.findCategory(id)) return;
      S.deleteCategory(id);
      if (info.category === id) info.category = null;
      track('category_delete'); toast(`'${c.name}' 분류를 지웠어요`); if (row.isConnected) redraw();
    };
    const onAct = (act) => {
      if (act === 'edit') catPopover(chip, row, c, renamed);
      else actionSheet(chip, delSheet, doDelete);
    };
    const web = () => openMenu(chip, [{ id: 'edit', title: '편집', icon: 'pencil' }, { id: 'del', title: '삭제', icon: 'trash', danger: true }], onAct);
    // 앱(새 빌드)이면 iPad 기본 메뉴(UIMenu)로 띄워요 (편집 연필 · 삭제 빨강 휴지통). 옛 빌드·웹은 아래 웹 메뉴
    if (window.__lumenibCtxMenu && window.webkit?.messageHandlers?.lumenibNative) {
      closePop();
      const r = chip.getBoundingClientRect();
      chip.setAttribute('data-pop-open', '');
      let act = null;
      // 98~ 앱: 메뉴에서 고르는 즉시 앱이 다음 창을 직접 띄워요 (편집 = 기본 팝오버 → lumenibCatPop, 삭제 = 기본 액션시트 → 'catm:del!')
      // 97 앱: 메뉴가 닫힌 뒤 'catm:edit' / 'catm:del'을 알려 주면 웹이 띄워요 (act)
      menuPick.catm = (pid) => { if (pid === 'catm:del!') doDelete(); else act = pid.split(':')[1]; };
      window.lumenibCatPop = (v) => { window.lumenibCatPop = null; if (v != null) catSubmit(c, v, renamed); };
      window.lumenibCtxMenuDone = (ok) => { // 메뉴가 다 닫힌 뒤에 와요
        window.lumenibCtxMenuDone = null; chip.removeAttribute('data-pop-open');
        if (!ok) { web(); placeMenu(); return; } // 메뉴가 안 떴으면 웹 메뉴로
        if (act && row.isConnected) onAct(act);
      };
      window.webkit.messageHandlers.lumenibNative.postMessage({ action: 'ctxMenu', rect: [r.left, r.top, r.width, r.height], items: [
        { id: 'catm:edit', title: '편집', sf: 'pencil', pop: { title: '분류 편집', value: c.name, placeholder: '예: 새벽기도회', style: 'popover' } },
        // 101~ 앱은 가운데 iPad 기본 알림(alert), 98~100 앱은 칩 액션시트(sheet)
        { id: 'catm:del', title: '삭제', sf: 'trash', danger: true, sheet: delSheet, alert: { title: `'${c.name}' 분류를 지울까요?`, message: `이 분류로 묶인 노트 ${S.categoryCount(id)}개는 '분류 없음'이 돼요.`, cancel: '취소', ok: '삭제' } },
      ] });
      return;
    }
    web(); placeMenu();
  }
  function placeMenu() {
    if (!popEl) return; // 피그마: 칩 줄 바로 아래, 오른쪽 끝을 분류 줄 끝(+ 추가)에 맞춰요
    popEl.style.top = Math.round(row.getBoundingClientRect().bottom + 12) + 'px';
    popEl.style.right = Math.round(Math.max(12, innerWidth - row.getBoundingClientRect().right)) + 'px';
  }
  wire();
  // 처음 열 때 폭이 아직 0이면(그리기 전) 다음 프레임에 다시 맞춰요
  if (!row.clientWidth) requestAnimationFrame(() => { if (row.isConnected) hidden = fitCatRow(row, info.category); });
}
// '+ 추가' · '편집' 팝오버 (DS Popover · 헤더): 왼쪽 닫기 × · 가운데 제목 · 오른쪽 확인 ✓(비어 있으면 흐림) · 아래 글자 칸
// 앱(새 빌드)이면 iPad 기본 팝오버로 띄우고, 고른 이름만 받아요 (window.__lumenibCatPop). 옛 빌드·웹은 아래 웹 팝오버
function catSubmit(cat, v, done) {
  v = String(v || '').trim();
  if (!v) return false;
  if (cat) {
    if (v !== cat.name && !S.renameCategory(cat.id, v)) { toast('같은 이름의 분류가 있어요'); return false; }
    done(cat); return true;
  }
  const exists = S.categories().some((c) => c.name.trim().toLowerCase() === v.toLowerCase());
  const c = S.addCategory(v);
  if (exists) toast(`'${c.name}' 분류가 이미 있어서 골랐어요`);
  done(c); return true;
}
// 분류 편집 시트 (12/5 피그마 '분류 · 남은 화면' ④ · DS Sheet · 헤더): 가운데 580, 뒤는 bg/dim
// 목록: 분류마다 [이름 | 노트 N | >], 따로 [+ 새 분류], 안내 글. 줄을 누르면 시트 안에서 '분류 이름' 화면으로 넘어가요
// (이름 고치기 · 분류 삭제). 바꾼 것은 목록의 ✓를 눌러야 저장, ×는 버려요. 앱(105~)은 iPad 기본 폼 시트 + 화면 넘김으로 같은 일을 해요
const CAT_HELP = '줄을 누르면 이름을 바꾸거나 지울 수 있어요. 순서는 만든 순서예요.';
const catUsedHelp = (n) => `노트 ${n}개에 쓰인 분류예요. 이름을 바꾸면 그 노트에도 바로 반영돼요.`;
const catDelMsg = (name, n) => `'${name}' 분류를 지울까요? 이 분류로 묶인 노트 ${n}개는 '분류 없음'이 돼요.`;
function applyCatManage(list) {
  const before = S.categories(), keep = new Set(list.filter((x) => x.id).map((x) => x.id));
  let skipped = 0, changed = 0;
  before.filter((c) => !keep.has(c.id)).forEach((c) => { S.deleteCategory(c.id); changed++; });
  list.filter((x) => x.id).forEach((x) => {
    const c = S.findCategory(x.id), v = String(x.name || '').trim();
    if (!c || v === c.name) return;
    if (!v || !S.renameCategory(c.id, v)) skipped++; else changed++;
  });
  list.filter((x) => !x.id).forEach((x) => {
    const v = String(x.name || '').trim();
    if (!v) return;
    if (S.categories().some((c) => c.name.trim().toLowerCase() === v.toLowerCase())) { skipped++; return; }
    S.addCategory(v); changed++;
  });
  if (changed) track('category_manage');
  if (skipped) toast('비어 있거나 같은 이름인 분류는 저장하지 않았어요');
}
function openCatManage(done) {
  closePop();
  const items = S.categories().map((c) => ({ id: c.id, name: c.name, count: S.categoryCount(c.id) }));
  if (window.__lumenibCatManage && window.webkit?.messageHandlers?.lumenibNative) {
    window.lumenibCatManage = (res) => { window.lumenibCatManage = null; if (res) { applyCatManage(res); done?.(); } };
    window.webkit.messageHandlers.lumenibNative.postMessage({ action: 'catManage', items, help: CAT_HELP, placeholder: '예: 새벽기도회' });
    return;
  }
  const draft = items.map((x) => ({ ...x }));
  const CHEV = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.5 13 10l-5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  modal('<div class="cm-sheet" role="dialog" aria-label="분류 편집"></div>', (d, close) => {
    const sh = d.querySelector('.cm-sheet');
    const head = (left, title, okOn) => `<div class="cm-head">${left}<h6>${esc(title)}</h6><button class="cm-ib ok" data-cm="ok" aria-label="저장"${okOn ? '' : ' disabled'}>${NOTE_ICON('tick')}</button></div>`;
    const showList = () => {
      sh.innerHTML = `${head(`<button class="cm-ib" data-cm="close" aria-label="닫기">${SVG.close}</button>`, '분류 편집', true)}
        <div class="cm-body">${draft.length ? `<div class="cm-group">${draft.map((x, i) => `<button class="cm-row" data-i="${i}"><span class="cm-name">${esc(x.name)}</span><span class="cm-count">노트 ${x.count}</span><span class="cm-chev">${CHEV}</span></button>`).join('')}</div>` : ''}
        <div class="cm-group"><button class="cm-row cm-add" data-cm="add"><i class="nl-ico cat-plus" aria-hidden="true"></i>새 분류</button></div>
        <p class="cm-help">${esc(CAT_HELP)}</p></div>`;
      sh.querySelector('[data-cm="close"]').onclick = () => close();
      sh.querySelector('[data-cm="ok"]').onclick = () => { close(); applyCatManage(draft); done?.(); };
      sh.querySelector('[data-cm="add"]').onclick = () => showName(null);
      sh.querySelectorAll('.cm-row[data-i]').forEach((b) => { b.onclick = () => showName(draft[+b.dataset.i]); });
    };
    // '분류 이름' / '새 분류' 화면: [이름 | 글자 칸], 고칠 때는 안내 글 + '분류 삭제'(빨강)
    const showName = (x) => {
      const isNew = !x;
      sh.innerHTML = `${head(`<button class="cm-ib" data-cm="back" aria-label="뒤로">${SVG.back}</button>`, isNew ? '새 분류' : '분류 이름', false)}
        <div class="cm-body"><div class="cm-group"><label class="cm-row cm-field"><span>이름</span><input class="cm-input" type="text" maxlength="20" placeholder="예: 새벽기도회" value="${esc(x?.name || '')}" enterkeyhint="done"></label></div>
        ${isNew ? '' : `<p class="cm-help">${esc(catUsedHelp(x.count))}</p><div class="cm-group"><button class="cm-row cm-del" data-cm="del">분류 삭제</button></div>`}</div>`;
      const inp = sh.querySelector('.cm-input'), ok = sh.querySelector('[data-cm="ok"]');
      const val = () => inp.value.trim();
      const upd = () => { ok.disabled = !val() || (!isNew && val() === x.name); };
      const save = () => {
        if (ok.disabled) return;
        if (draft.some((y) => y !== x && y.name.trim().toLowerCase() === val().toLowerCase())) { toast('같은 이름의 분류가 있어요'); return; }
        if (isNew) draft.push({ id: '', name: val(), count: 0 }); else x.name = val();
        showList();
      };
      inp.addEventListener('input', upd);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
      ok.onclick = save;
      sh.querySelector('[data-cm="back"]').onclick = () => showList();
      const del = sh.querySelector('[data-cm="del"]');
      if (del) del.onclick = () => actionSheet(del, { message: catDelMsg(x.name, x.count), buttons: [{ id: 'yes', title: '삭제', danger: true }] }, () => { draft.splice(draft.indexOf(x), 1); showList(); });
      upd();
      setTimeout(() => { inp.focus(); const n = inp.value.length; inp.setSelectionRange(n, n); }, 30);
    };
    showList();
  });
}
function catPopover(anchor, row, cat, done) {
  const editing = !!cat;
  if (window.__lumenibCatPop && window.webkit?.messageHandlers?.lumenibNative) {
    closePop();
    const r = anchor.getBoundingClientRect();
    anchor.setAttribute('data-pop-open', '');
    window.lumenibCatPop = (v) => { window.lumenibCatPop = null; anchor.removeAttribute('data-pop-open'); if (v != null) catSubmit(cat, v, done); };
    window.webkit.messageHandlers.lumenibNative.postMessage({ action: 'catPopover', title: editing ? '분류 편집' : '새 분류', value: cat?.name || '', placeholder: '예: 새벽기도회', style: 'popover', rect: [r.left, r.top, r.width, r.height] }); // 새 분류 · 칩 편집은 어느 화면이든 칩 아래 팝오버 (민정님 '편집만 우선', 104)
    return;
  }
  openPop(anchor, 'cat-pop', `<div class="pp-head"><button class="pp-ib" data-pp="close" aria-label="닫기">${SVG.close}</button><h6>${editing ? '분류 편집' : '새 분류'}</h6><button class="pp-ib" data-pp="ok" aria-label="${editing ? '저장' : '추가'}" disabled>${NOTE_ICON('tick')}</button></div>
    <input class="pp-input" type="text" maxlength="20" placeholder="예: 새벽기도회" value="${esc(cat?.name || '')}" enterkeyhint="done">`, (el) => {
    const inp = el.querySelector('input'), ok = el.querySelector('[data-pp="ok"]');
    const upd = () => { ok.disabled = !inp.value.trim() || (editing && inp.value.trim() === cat.name); };
    const submit = () => { const v = inp.value; if (!v.trim()) return; if (editing && v.trim() !== cat.name && S.categories().some((c) => c.id !== cat.id && c.name.trim().toLowerCase() === v.trim().toLowerCase())) { toast('같은 이름의 분류가 있어요'); return; } closePop(); catSubmit(cat, v, done); };
    inp.addEventListener('input', upd);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } if (e.key === 'Escape') closePop(); });
    ok.addEventListener('click', submit);
    el.querySelector('[data-pp="close"]').addEventListener('click', () => closePop());
    upd();
    // 자리: 칩 줄 바로 아래, 누른 단추 왼쪽 끝에 맞춰요 (화면 밖으로 안 나가게)
    const rr = row.getBoundingClientRect();
    el.style.top = Math.round(rr.bottom + 8) + 'px';
    el.style.right = Math.round(Math.max(12, innerWidth - rr.right)) + 'px'; // 칩이 오른쪽 정렬이라 오른쪽 끝에 맞춰요
    setTimeout(() => { inp.focus(); if (editing) inp.select(); }, 30);
  });
}

// =========================================================
// T4 노트 쓰기 (+ T5 인용 · T6 이 장 노트 · T7 예전 노트 탭)
// =========================================================
async function NoteScreen({ noteId, start, openOld, from, back }) {
  // 예배 중 화면이 꺼지지 않게 (설정 > 화면과 입력, 11/26)
  let wake = null;
  const keepAwake = async () => { if (S.settings.keepAwake === false || document.visibilityState !== 'visible') return; try { wake = await navigator.wakeLock?.request('screen'); } catch {} };
  keepAwake();
  window.webkit?.messageHandlers?.lumenibNative?.postMessage({ action: 'keepAwake', value: S.settings.keepAwake !== false });
  const onVis = () => { if (document.visibilityState === 'visible' && !wake) keepAwake(); };
  document.addEventListener('visibilitychange', onVis);
  const releaseWake = () => { document.removeEventListener('visibilitychange', onVis); wake?.release?.().catch(() => {}); wake = null; window.webkit?.messageHandlers?.lumenibNative?.postMessage({ action: 'keepAwake', value: false }); };
  // 나갈 곳: 노트 목록·성경 탭에서 열었거나, 성경 탭 "노트 쓰기"로 새로 썼으면 그 화면으로 (11/26 민정님)
  const exitTo = back || (from === 'notes' || from === 'bible' ? from : null);
  const main = S.getNote(noteId);
  const mainReadonly = !!main.seed;
  const ns = {
    tabs: [main.id], active: main.id, leftOpen: true, infoOpen: false,
    paper: null, viewLog: {}, lastSel: {}, undo: {},
  };
  C.ui.openNoteIds = () => (curScreen === 'note' ? ns.tabs.slice() : []); // 쓰는 중인 노트는 동기화가 바꾸지 않게 (12/6)
  let pe = null; // 본문 바꾸는 중 (12/3)
  await fillTexts(main);
  const startLoc = start || (main.passages[0] ? { book: main.passages[0].book, ch: main.passages[0].ch, verse: main.passages[0].from } : lastLocation || { book: 1, ch: 1 });

  app.innerHTML = `<div class="screen">
    <header class="topbar">
      <div class="left"><button class="icon-btn" data-act="back" data-glass="back" data-glass-icon="back" aria-label="뒤로">${icon.back}</button><button class="icon-btn" data-act="side" data-glass="side" data-glass-icon="sidebar" aria-label="성경 패널 접기">${icon.sidebar}</button></div>
      <div class="mid"><div class="tb-slot"></div><div class="title">${mainReadonly ? esc(main.title) : from === 'home' || from === 'notes' || from === 'bible' ? '노트' : '오늘 설교 기록하기'}</div></div>
      <div class="right">${mainReadonly ? '' : '<span class="saved-label">자동 저장됨</span>'}<button class="btn btn-primary btn-pill btn-s" data-act="done" data-glass="done" data-glass-text="${mainReadonly ? '닫기' : '완료'}">${mainReadonly ? '닫기' : '완료'}</button></div>
    </header>
    <div class="workspace">
      <section class="panel bible-panel"></section>
      <section class="panel right-panel note"><div class="tabs-slot"></div><div class="info-slot"></div><div class="paper-scroll"></div></section>
    </div></div>`;
  const right = app.querySelector('.right-panel');
  const scrollEl = right.querySelector('.paper-scroll');
  const leftEl = app.querySelector('.bible-panel');

  const activeNote = () => S.getNote(ns.active);
  const isReadonly = () => ns.active !== main.id || mainReadonly;

  // ----- 왼쪽 성경 -----
  const bp = new BiblePanel(leftEl, {
    mode: 'note',
    crossChapter: true, // 장을 넘는 선택 (12/9 민정님): 본문 넣기 · 본문 편집 · 인용 넣기 · 끌기
    viewStyle: bibleViewStyle,
    onAa: () => openViewSheet(() => bp.applyView()),
    // 노트 왼쪽에도 역본 칩 (피그마 1040:45783 T4 · 12/8 민정님: 2차 수정 때 잘못 빼서 다시 넣음). 넣은 블록 역본은 블록 제목 옆에서 따로 바꿔요
    onTrChip: (btn) => openTrMenu(btn, () => bp.render({ keepScroll: true })),
    start: startLoc,
    marks: () => {
      const chNotes = S.allNotes().filter((n) => n.id !== main.id && n.passages.some((p) => p.book === bp.book && p.ch === bp.ch));
      const noteVerses = new Set();
      chNotes.forEach((n) => n.passages.forEach((p) => { if (p.book === bp.book && p.ch === bp.ch) for (let v = p.from; v <= p.to; v++) noteVerses.add(v); }));
      return {
        today: main.passages, chNotes, noteVerses, fmt: fmtShort,
        chapterHasNotes: (b, c) => S.allNotes().some((n) => n.passages.some((p) => p.book === b && p.ch === c)),
      };
    },
    onChange: () => { lastLocation = { book: bp.book, ch: bp.ch }; if (bp.sel) ns.lastSel[`${bp.book}:${bp.ch}`] = { ...bp.sel }; if (pe) drawPE(); },
    onOpenNote: (id) => openTab(id),
    bar: (sel) => peBar(sel),
    actions: (sel) => {
      if (mainReadonly || pe) return []; // 본문 바꾸는 중엔 고른 뒤 '본문 추가'를 눌러요
      const ref = B.refText(sel, true);
      if (!main.passages.length) return [
        { label: '인용으로 넣기', kind: 'outline', onClick: (s) => insertCite(s) },
        { label: `${ref} 본문으로 넣기`, short: '본문으로 넣기', onClick: (s) => setPassage(s) },
      ];
      return [{ label: `${ref} 노트에 넣기`, short: '노트에 넣기', onClick: (s) => insertCite(s) }];
    },
    backPill: (b, c) => {
      const p = main.passages[0];
      if (!p || (p.book === b && p.ch === c)) return null;
      return { label: `오늘 본문 ${B.refText(p, true)}`, onClick: () => bp.setLocation(p.book, p.ch, null, p.from) };
    },
    onDrag: mainReadonly ? null : dragHandlers(),
  });

  // 오래 본 곳 기록 (완료할 때 본문 후보로 써요)
  const timer = setInterval(() => {
    if (bp.view === 'verses' && ns.leftOpen && !document.hidden) {
      const k = `${bp.book}:${bp.ch}`;
      ns.viewLog[k] = (ns.viewLog[k] || 0) + 2;
    }
  }, 2000);

  // ----- 오른쪽 -----
  function renderTabs() {
    const slot = right.querySelector('.tabs-slot');
    if (ns.tabs.length < 2) { slot.innerHTML = ''; return; }
    slot.innerHTML = `<div class="tabs">${ns.tabs.map((id) => {
      const n = S.getNote(id);
      const label = `${fmtShort(n.date)}  ${refList(n)}`;
      return `<button class="tab ${id === ns.active ? 'on' : ''}" data-tab="${id}"><span class="tl">${esc(label)}</span>${id !== main.id ? `<span class="tx" data-close="${id}" aria-label="탭 닫기">×</span>` : ''}</button>`;
    }).join('')}</div>`;
    slot.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', (e) => {
      const c = e.target.closest('[data-close]');
      if (c) { closeTab(c.dataset.close); return; }
      switchTab(b.dataset.tab);
    }));
  }

  function renderInfo() {
    const slot = right.querySelector('.info-slot');
    const n = activeNote();
    slot.innerHTML = infoHTML(n, ns.infoOpen, isReadonly()) + (isReadonly() ? '<div class="ro-summary">🔒 읽기 모드 · 수정은 노트 목록에서 가능해요</div>' : '');
    bindInfo(slot, n, () => { S.touch(n); flashSaved(); }, (open) => { ns.infoOpen = open; renderInfo(); });
  }

  let toolbarEl = null;
  // 노트 영역이 툴바보다 좁으면(아이패드 미니 등) 툴바를 그 폭에 맞게 살짝 줄여요
  // 툴바는 맨 위 제목줄 가운데 (굿노트처럼). 양옆 버튼과 겹치지 않게 넓이가 모자라면 살짝 줄여요
  function fitToolbar() {
    if (!toolbarEl) return;
    const bar = app.querySelector('.topbar');
    const cs = getComputedStyle(bar);
    const side = Math.max(bar.querySelector('.left').offsetWidth, bar.querySelector('.right').offsetWidth);
    // 창 모드면 왼쪽 창 단추 자리(padding-left)만큼 가운데 칸이 좁아져요. 양쪽 여백을 실제 값으로 빼요 (11/27)
    const room = bar.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) - side * 2 - 24;
    // 창 모드에선 툴바를 모양 그대로 높이 44가 되게 줄여요 (버튼 간격을 좁히면 어색했어요, 11/27). 그래도 모자라면 더 줄여요
    const winMax = document.documentElement.classList.contains('win-mode') ? 44 / 48 : 1;
    const z = Math.min(winMax, room / toolbarEl.offsetWidth);
    app.querySelector('.screen').style.setProperty('--tb-z', z.toFixed(3));
  }
  window.__fitToolbar = fitToolbar; // 창 모드가 바뀌면 바로 다시 맞춰요 (lumenibWinInset)
  const tbRO = new ResizeObserver(() => fitToolbar());
  tbRO.observe(right);
  tbRO.observe(app.querySelector('.topbar'));
  function renderToolbar() {
    // 툴바를 누르고 있는 동안에는 툴바를 다시 만들지 않고, 손을 뗀 뒤에 만들어요.
    // 누른 버튼이 손가락·펜 아래에서 사라지면 iPad가 다음 펜슬 획을 스크롤로 착각했어요.
    if (tbPressing) { tbPending = true; sendInkConfig(); return; }
    const slot = app.querySelector('.topbar .tb-slot');
    if (isReadonly()) { slot.innerHTML = ''; return; }
    const t = tool.type;
    // 한 번 더 누르면 설정 창이 열리는 도구는, 골랐을 때 아래에 작은 화살표가 스르륵 나타나요 (굿노트처럼, 11/23)
    // 굿노트처럼: 고른 도구 칸이 옆으로 넓어지며 아이콘 오른쪽에 화살표가 붙어요 (펜·형광펜)
    const HAS_PANEL = { pen: true, hl: true };
    const tb = (k, ic, label) => `<button class="tb-btn ${HAS_PANEL[k] ? 'has-panel' : ''} ${t === k ? 'on' : ''}" data-tool="${k}" aria-label="${label}">${ic}${HAS_PANEL[k] ? '<svg class="tb-more-ind" width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ''}</button>`;
    let opts = '';
    if (t === 'pen' || t === 'hl') {
      const colors = t === 'pen' ? PEN_COLORS : HL_COLORS, sizes = t === 'pen' ? PEN_SIZES : HL_SIZES;
      const ci = t === 'pen' ? tool.penColor : tool.hlColor, si = t === 'pen' ? tool.penSize : tool.hlSize;
      opts = colors.map((c, i) => `<button class="swatch ${i === ci ? 'on' : ''}" data-color="${i}"><i style="background:${c}"></i></button>`).join('')
        + '<span class="tb-sep"></span>'
        + sizes.map((w, i) => { const [lo, hi] = SIZE_RANGE[t], d = Math.round(3 + ((w - lo) / (hi - lo)) * 11); return `<button class="size-dot ${i === si ? 'on' : ''}" data-size="${i}"><i style="width:${d}px;height:${d}px"></i></button>`; }).join('');
    } else if (t === 'eraser') {
      opts = `<div class="mode2"><button data-em="stroke" class="${tool.eraserMode === 'stroke' ? 'on' : ''}">획 전체</button><button data-em="partial" class="${tool.eraserMode === 'partial' ? 'on' : ''}">부분</button></div><span class="tb-sep"></span>` + ERASER_SIZES.map((w, i) => { const [lo, hi] = SIZE_RANGE.eraser, d = Math.round(5 + ((w - lo) / (hi - lo)) * 11); return `<button class="size-dot ${i === tool.eraserSize ? 'on' : ''}" data-size="${i}"><i style="width:${d}px;height:${d}px;background:none;border:1.5px solid #111"></i></button>`; }).join('');
    } else opts = '<span class="tb-hint">옮기거나 지울 글씨를 둘러 그려요</span>';
    const p = ns.paper;
    slot.innerHTML = `<div class="toolbar">
      ${tb('pen', icon.pen, '펜')}${tb('hl', icon.highlighter, '형광펜')}${tb('eraser', icon.eraser, '지우개')}${tb('lasso', icon.lasso, '올가미')}
      <span class="tb-sep"></span><div class="tb-opts">${opts}</div><span class="tb-sep"></span>
      <button class="tb-btn" data-act="undo" ${p?.undoStack.length ? '' : 'disabled'} aria-label="되돌리기">${icon.undo}</button>
      <button class="tb-btn" data-act="redo" ${p?.redoStack.length ? '' : 'disabled'} aria-label="다시 하기">${icon.redo}</button>
      <span class="tb-sep"></span><button class="tb-btn" data-act="more" aria-label="더 보기">${icon.more}</button></div>`;
    toolbarEl = slot.firstElementChild;
    fitToolbar();
    slot.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('pointerdown', () => { if (b.dataset.tool === 'pen' && tool.type === 'pen') return openPenStyles(); if (b.dataset.tool === 'hl' && tool.type === 'hl') return openHlSettings(); slot.querySelectorAll('[data-tool]').forEach((x) => x.classList.toggle('on', x === b)); /* 누르는 순간 표시부터 바꿔요 (툴바 전체는 손을 뗀 뒤 다시 그려요) */ setTool(b.dataset.tool); track('task2_tool_' + b.dataset.tool); }));
    slot.querySelectorAll('[data-color]').forEach((b) => b.addEventListener('pointerdown', () => {
      const key = t === 'pen' ? 'penColor' : 'hlColor';
      const i = +b.dataset.color;
      if (tool[key] === i) return openPalette(i); // 고른 색을 한 번 더 누르면 색 바꾸기
      tool[key] = i; renderToolbar();
    }));
    slot.querySelectorAll('[data-em]').forEach((b) => b.addEventListener('pointerdown', () => { tool.eraserMode = b.dataset.em; renderToolbar(); }));
    slot.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('pointerdown', () => {
      const key = t === 'pen' ? 'penSize' : t === 'hl' ? 'hlSize' : 'eraserSize';
      if (tool[key] === +b.dataset.size) return openSizeSlider(t, +b.dataset.size); // 고른 굵기를 한 번 더 누르면 세밀하게 (펜 · 형광펜 · 지우개)
      tool[key] = +b.dataset.size; renderToolbar(); showSizePreview(t);
    }));
    slot.querySelector('[data-act="undo"]').addEventListener('click', () => ns.paper.undo());
    slot.querySelector('[data-act="redo"]').addEventListener('click', () => ns.paper.redo());
    slot.querySelector('[data-act="more"]').addEventListener('click', toggleMore);
  }

  // 굵기를 고르면 종이 위 실제 크기를 잠깐 보여 줘요
  let prevT;
  const sizeArr = (t) => (t === 'pen' ? PEN_SIZES : t === 'hl' ? HL_SIZES : ERASER_SIZES);

  let tbPressing = false, tbPending = false;
  const tbSlot = app.querySelector('.topbar .tb-slot');
  tbSlot.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.tb-menu')) return; // 펼친 창 안(슬라이더 등)은 그대로
    tbPressing = true;
    // 손을 뗀 신호가 가끔 안 와서(누른 버튼이 다시 그려져 사라진 경우 등) 툴바가 계속 '누르는 중'으로 멈춰
    // 다시 그려지지 않았어요(선택이 안 되는 것처럼 보임). 잠시 뒤엔 무조건 풀어요
    clearTimeout(tbTimer); tbTimer = setTimeout(tbRelease, 700);
    if (e.target.closest('[data-tool], [data-color], [data-size], [data-em]')) e.preventDefault();
  }, true);
  let tbTimer = 0;
  const tbRelease = () => {
    clearTimeout(tbTimer);
    if (!tbPressing) return;
    tbPressing = false;
    if (tbPending) { tbPending = false; requestAnimationFrame(renderToolbar); }
  };
  // 툴바 밖을 새로 누르면 툴바 누름은 끝난 거예요
  const tbOutside = (e) => { if (tbPressing && !tbSlot.contains(e.target)) tbRelease(); };
  const PC = { capture: true, passive: true }; // 화면 전체 감시는 수동으로 (스크롤이 JS를 기다리지 않게)
  document.addEventListener('pointerdown', tbOutside, PC);
  window.addEventListener('pointerup', tbRelease, PC);
  window.addEventListener('pointercancel', tbRelease, PC);

  // 툴바에서 연 창(펜 설정 · 색 · 굵기 · 더 보기)은 바깥을 누르면 닫혀요
  const closeMenusOutside = (e) => {
    const m = toolbarEl?.querySelector('.tb-menu');
    if (!m || m.contains(e.target)) return;
    // 같은 창을 여닫는 툴바 버튼은 그 버튼이 알아서 처리해요
    if (toolbarEl.contains(e.target) && e.target.closest('[data-tool], [data-color], [data-size], [data-act="more"]')) return;
    m.remove();
  };
  document.addEventListener('pointerdown', closeMenusOutside, { capture: true, passive: true });

  // 굵기 슬라이더 (굿노트처럼): 고른 칸의 굵기를 바꾸고, 종이 위에 실제 크기를 보여 줘요
  // 형광펜 설정 (형광펜을 한 번 더 누르면): 투명도 · 손떨림 보정 (11/23)
  function openHlSettings() {
    const ex = toolbarEl.querySelector('.tb-menu');
    if (ex) { const same = ex.classList.contains('hl-settings'); ex.remove(); if (same) return; }
    const m = document.createElement('div');
    m.className = 'tb-menu palette hl-settings';
    // 투명도는 색을 고를 때(색 창), 여기는 손떨림 보정만 (11/23 민정님)
    m.innerHTML = `<div class="pal-head"><b>형광펜 설정</b><button class="pal-x" data-act="close" aria-label="닫기">${icon.x}</button></div>
      <h6>손떨림 보정 <span class="pa-val" data-v="stab">${S.settings.hlStab}%</span></h6><div class="pal-alpha pal-stab">
      <input type="range" min="0" max="100" step="5" value="${S.settings.hlStab}" aria-label="형광펜 손떨림 보정" data-k="stab"></div>`; // 양끝 글자는 빼요 (11/23 민정님)
    toolbarEl.appendChild(m);
    // 형광펜 도구 바로 아래에 (펜 설정처럼 도구에 붙어서)
    const hb = toolbarEl.querySelector('[data-tool="hl"]');
    if (hb) { m.style.left = Math.max(8, hb.offsetLeft - 8) + 'px'; m.style.transform = 'none'; m.style.width = '260px'; }
    const sr = m.querySelector('[data-k="stab"]');
    sr.addEventListener('input', () => { S.settings.hlStab = +sr.value; m.querySelector('[data-v="stab"]').textContent = sr.value + '%'; });
    sr.addEventListener('change', () => { S.saveSettings(); track('hl_stab_changed'); sendInkConfig(); });
    m.querySelector('[data-act="close"]').addEventListener('click', () => m.remove());
    nativeRange(sr);
  }

  function openSizeSlider(t, idx) {
    if (nativeInk) {
      const b = toolbarEl.querySelector(`[data-size="${idx}"]`).getBoundingClientRect();
      const [lo, hi] = SIZE_RANGE[t];
      nativeInk.postMessage({ action: 'sizeSlider', tool: t, idx, value: sizeArr(t)[idx], min: lo, max: hi,
        def: SIZE_DEFAULT[t][idx], anchor: [b.left, b.top, b.width, b.height] });
      return;
    }
    const ex = toolbarEl.querySelector('.tb-menu');
    if (ex) { const same = ex.classList.contains('size-menu'); ex.remove(); if (same) return; }
    const arr = sizeArr(t), [lo, hi] = SIZE_RANGE[t];
    const def = SIZE_DEFAULT[t][idx];
    const step = t === 'pen' ? 0.1 : 1;
    const m = document.createElement('div');
    m.className = 'tb-menu size-menu';
    const fmt = (v) => (t === 'pen' ? v.toFixed(1) : String(Math.round(v)));
    m.innerHTML = `<div class="pal-head"><b>${t === 'pen' ? '펜 굵기' : t === 'hl' ? '형광펜 굵기' : '지우개 크기'}</b><button class="pal-x" data-act="close" aria-label="닫기">${icon.x}</button></div>
      <div class="sz-row"><input type="range" min="${lo}" max="${hi}" step="${step}" value="${arr[idx]}" aria-label="굵기"><span class="sz-v">${fmt(arr[idx])}</span></div>
      <button class="ps-reset" data-act="reset">기본값으로</button>`;
    toolbarEl.appendChild(m);
    const r = m.querySelector('input'), v = m.querySelector('.sz-v');
    const set = (val) => { arr[idx] = Math.round(val / step) * step; v.textContent = fmt(arr[idx]); showSizePreview(t); };
    r.addEventListener('input', () => set(+r.value));
    r.addEventListener('change', () => { S.saveSettings(); track('size_custom_' + t); renderToolbarKeepMenu(); });
    m.querySelector('[data-act="reset"]').addEventListener('click', () => { r.value = def; set(def); S.saveSettings(); renderToolbarKeepMenu(); });
    m.querySelector('[data-act="close"]').addEventListener('click', () => m.remove());
    // 툴바 점 크기만 다시 (메뉴는 그대로 둬요)
    function renderToolbarKeepMenu() {
      const dot = toolbarEl.querySelector(`[data-size="${idx}"] i`);
      const d = Math.round((t === 'eraser' ? 5 : 3) + ((arr[idx] - lo) / (hi - lo)) * 11);
      if (dot) { dot.style.width = d + 'px'; dot.style.height = d + 'px'; }
      sendInkConfig();
    }
  }

  function showSizePreview(t) {
    const host = ns.paper?.scrollEl?.parentElement;
    if (!host) return;
    let el = host.querySelector('.size-preview');
    if (!el) { el = document.createElement('div'); el.className = 'size-preview'; el.innerHTML = '<i></i><span></span>'; host.appendChild(el); }
    const k = ns.paper.scale || 1;
    const d = t === 'eraser' ? ERASER_SIZES[tool.eraserSize] * 2 * k : t === 'hl' ? HL_SIZES[tool.hlSize] * k : PEN_SIZES[tool.penSize] * 2.2 * k;
    const i = el.querySelector('i');
    i.className = t;
    i.style.width = t === 'hl' ? '72px' : Math.max(3, d) + 'px';
    i.style.height = Math.max(3, d) + 'px';
    i.style.background = t === 'eraser' ? '' : t === 'hl' ? HL_COLORS[tool.hlColor] : PEN_COLORS[tool.penColor];
    i.style.opacity = t === 'hl' ? S.settings.hlAlpha : '';
    el.querySelector('span').textContent = t === 'eraser' ? '지우개 크기' : t === 'hl' ? '형광펜 굵기' : '펜 굵기';
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(prevT);
    prevT = setTimeout(() => el.classList.remove('show'), 1100);
  }

  // 펜 색 팔레트: 기본 색(피그마 pen 12색) + 내 색(직접 만든 색, 최대 6개). 고른 색이 툴바의 그 칸에 들어가요.
  function openPalette(slotIdx) {
    toolbarEl.querySelector('.tb-menu')?.remove();
    ns.paper?.scrollEl?.parentElement?.querySelector('.size-preview')?.classList.remove('show');
    const isPen = tool.type === 'pen';
    const arr = isPen ? PEN_COLORS : HL_COLORS;
    const base = isPen ? PEN_PALETTE : HL_PALETTE;
    const myKey = isPen ? 'myPen' : 'myHl';
    if (!S.settings[myKey]) S.settings[myKey] = [];
    const mine = S.settings[myKey];
    const m = document.createElement('div');
    m.className = 'tb-menu palette';
    toolbarEl.appendChild(m);
    const cur = () => arr[slotIdx].toLowerCase();
    const sw = (c, extra = '') => `<button class="pal ${c.toLowerCase() === cur() ? 'on' : ''}" data-c="${c}" aria-label="${c}" ${extra}><i style="background:${c}"></i></button>`;
    const set = (c) => { arr[slotIdx] = c; S.saveSettings(); m.remove(); renderToolbar(); };

    const showList = () => {
      m.innerHTML = `<div class="pal-head"><b>${isPen ? '펜' : '형광펜'} 색</b><button class="pal-x" data-act="close" aria-label="닫기">${icon.x}</button></div>
        <h6>기본 색</h6><div class="pal-grid">${base.map((c) => sw(c)).join('')}</div>
        <h6>내 색</h6><div class="pal-grid">${mine.map((c) => sw(c, 'data-mine')).join('')}${mine.length < 6 ? `<button class="pal pal-add" data-act="add" aria-label="색 만들기"><i>${icon.plus}</i></button>` : ''}</div>
        ${mine.length ? '<p class="pal-tip">내 색을 길게 누르면 지울 수 있어요</p>' : ''}
        ${isPen ? '' : `<h6>투명도</h6><div class="pal-alpha"><span class="pa-sample"><span>형광펜</span><i></i></span>
          <input type="range" min="20" max="80" step="5" value="${Math.round(S.settings.hlAlpha * 100)}" aria-label="형광펜 투명도"></div>
          <div class="pa-ends"><span>투명하게</span><span>진하게</span></div>`}`;
      const ar = m.querySelector('.pal-alpha input');
      if (ar) {
        const paint = () => { const i = m.querySelector('.pa-sample i'); i.style.background = cur(); i.style.opacity = ar.value / 100; };
        ar.addEventListener('input', () => { S.settings.hlAlpha = ar.value / 100; paint(); });
        ar.addEventListener('change', () => { S.saveSettings(); track('hl_alpha_changed'); sendInkConfig(); });
        paint();
        nativeRange(ar);
      }
      m.querySelector('[data-act="close"]').addEventListener('click', () => m.remove());
      m.querySelectorAll('[data-c]').forEach((b) => {
        let lp;
        b.addEventListener('click', () => { if (b.dataset.lp) return; set(b.dataset.c); });
        if (b.hasAttribute('data-mine')) {
          b.addEventListener('pointerdown', () => { lp = setTimeout(() => { b.dataset.lp = 1; mine.splice(mine.indexOf(b.dataset.c), 1); S.saveSettings(); showList(); }, 550); });
          ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, () => clearTimeout(lp)));
        }
      });
      m.querySelector('[data-act="add"]')?.addEventListener('click', showPicker);
    };

    // 직접 만들기: 채도·밝기 판 + 색상 막대
    const showPicker = () => {
      let [h, sat, val] = hexToHsv(arr[slotIdx]);
      m.innerHTML = `<div class="pal-head"><button class="pal-x" data-act="back" aria-label="뒤로">${icon.arrowLeft}</button><b>색 만들기</b><span style="width:32px"></span></div>
        <div class="pk-sv"><div class="pk-knob"></div></div>
        <div class="pk-hue"><div class="pk-knob"></div></div>
        <div class="pk-foot"><span class="pk-prev"></span><span class="pk-hex"></span><button class="btn btn-primary pk-ok" data-act="ok">추가하고 쓰기</button></div>`;
      const svEl = m.querySelector('.pk-sv'), hueEl = m.querySelector('.pk-hue');
      const upd = () => {
        const hex = hsvToHex(h, sat, val);
        svEl.style.background = `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${h} 100% 50%))`;
        svEl.firstChild.style.cssText = `left:${sat * 100}%;top:${(1 - val) * 100}%;background:${hex}`;
        hueEl.firstChild.style.cssText = `left:${h / 360 * 100}%;background:hsl(${h} 100% 50%)`;
        m.querySelector('.pk-prev').style.background = hex;
        m.querySelector('.pk-hex').textContent = hex.toUpperCase();
      };
      const drag = (el, fn) => el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        const mv = (ev) => { const r = el.getBoundingClientRect(); fn(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height))); upd(); };
        mv(e);
        el.onpointermove = mv;
        el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; };
      });
      drag(svEl, (x, y) => { sat = x; val = 1 - y; });
      drag(hueEl, (x) => { h = Math.round(x * 360); });
      m.querySelector('[data-act="back"]').addEventListener('click', showList);
      m.querySelector('[data-act="ok"]').addEventListener('click', () => {
        const hex = hsvToHex(h, sat, val);
        if (!mine.includes(hex)) { mine.push(hex); if (mine.length > 6) mine.shift(); }
        set(hex);
      });
      upd();
    };
    showList();
  }

  // 펜 설정 (굿노트처럼 고른 펜을 한 번 더 누르면 열려요): 펜 종류 + 팁 선명도 · 필압 민감도 · 평평함 · 손떨림 보정
  const OPT_LABEL = {
    sharp: ['팁 선명도', '획의 시작과 끝이 둥글게 ↔ 뾰족하게'],
    flat: ['평평함', '펜촉이 둥글게 ↔ 납작하게 (긋는 방향에 따라 굵기가 달라져요)'],
    pressure: ['필압 민감도', '누르는 힘에 따라 굵기가 덜 ↔ 많이 바뀜'],
    stab: ['손떨림 보정', '손 떨림을 덜 ↔ 많이 다듬어 줌'],
  };
  function openPenStyles() {
    // iPad 앱에서는 진짜 iPad 창(네이티브 슬라이더)으로 열어요
    if (nativeInk) {
      const b = toolbarEl.querySelector('[data-tool="pen"]').getBoundingClientRect();
      nativeInk.postMessage({ action: 'penSettings', style: S.settings.penStyle, opts: S.settings.penOpts, color: PEN_COLORS[tool.penColor], anchor: [b.left, b.top, b.width, b.height] });
      return;
    }
    const ex = toolbarEl.querySelector('.tb-menu');
    if (ex) { const same = ex.classList.contains('pen-styles'); ex.remove(); if (same) return; }
    const m = document.createElement('div');
    m.className = 'tb-menu pen-styles';
    const color = () => PEN_COLORS[tool.penColor];
    const preview = () => {
      const st = S.settings.penStyle;
      m.querySelector('.ps-preview path').setAttribute('d', penSamplePath(st, 240, 44, S.settings.penOpts[st]));
    };
    const draw = () => {
      const st = S.settings.penStyle, po = S.settings.penOpts[st];
      const info = PEN_STYLES.find((p) => p.id === st);
      m.innerHTML = `<div class="pal-head"><b>펜 설정</b><button class="pal-x" data-act="close" aria-label="닫기">${icon.x}</button></div>
        <div class="ps-preview" style="color:${color()}"><svg width="240" height="44" viewBox="0 0 240 44" aria-hidden="true"><path fill="currentColor"/></svg></div>
        <div class="ps-types">${PEN_STYLES.map((p) => `<button class="ps-type ${st === p.id ? 'on' : ''}" data-ps="${p.id}">
            <svg width="64" height="20" viewBox="0 0 64 20" aria-hidden="true"><path d="${penSamplePath(p.id, 64, 20, S.settings.penOpts[p.id])}" fill="currentColor"/></svg><span>${p.name}</span></button>`).join('')}</div>
        <p class="ps-desc">${info.desc}</p>
        ${PEN_OPT_FOR[st].map((k) => `<div class="ps-opt"><div class="ps-opt-head"><b>${OPT_LABEL[k][0]}</b><span data-v="${k}">${po[k]}%</span></div>
          <input type="range" min="0" max="100" step="5" value="${po[k]}" data-opt="${k}" aria-label="${OPT_LABEL[k][0]}">
          <small>${OPT_LABEL[k][1]}</small></div>`).join('')}
        <button class="ps-reset" data-act="reset">기본값으로</button>`;
      preview();
      m.querySelector('[data-act="close"]').addEventListener('click', () => m.remove());
      m.querySelectorAll('[data-ps]').forEach((b) => b.addEventListener('click', () => {
        S.settings.penStyle = b.dataset.ps; S.saveSettings(); track('pen_style_' + b.dataset.ps); draw();
      }));
      m.querySelectorAll('[data-opt]').forEach((r) => {
        r.addEventListener('input', () => { po[r.dataset.opt] = +r.value; m.querySelector(`[data-v="${r.dataset.opt}"]`).textContent = r.value + '%'; preview(); });
        r.addEventListener('change', () => { S.saveSettings(); track('pen_opt_' + r.dataset.opt); draw(); });
      });
      m.querySelector('[data-act="reset"]').addEventListener('click', () => { Object.assign(po, PEN_OPT_DEFAULT); S.saveSettings(); draw(); });
    };
    draw();
    toolbarEl.appendChild(m);
  }

  function toggleMore() {
    const ex = toolbarEl.querySelector('.tb-menu');
    if (ex) { ex.remove(); return; }
    const m = document.createElement('div');
    m.className = 'tb-menu';
    m.innerHTML = `<h6>종이 종류</h6><div class="row">${PAPERS.map(([k, l]) => `<button class="paper-opt ${k === main.paper ? 'on' : ''}" data-p="${k}"><span class="paper-thumb ${k}"></span>${l.replace(' 종이', '')}</button>`).join('')}</div>
      <button class="menu-item" data-act="pdf">${icon.download || ''}<span>PDF로 내보내기</span></button>
      ${window.webkit?.messageHandlers?.lumenibNative ? `<p class="menu-diag">글씨: ${ns.paper?.nativeCanvas ? '앱이 그림' : '웹이 그림'}${window.__lumenibBuild ? ' · 앱 ' + window.__lumenibBuild : ''}</p>` : ''}
`;
    toolbarEl.appendChild(m);
    m.querySelector('[data-act="pdf"]').addEventListener('click', () => { m.remove(); exportPdf(); });
    m.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { main.paper = b.dataset.p; S.settings.lastPaper = main.paper; S.saveSettings(); if (ns.paper.note === main) ns.paper.setPaper(main.paper); else ns.paper.render(); S.touch(main); m.remove(); }));
  }

  // ---------- iPad 앱: 필기만 네이티브 엔진으로 ----------
  // 펜·형광펜을 고르면 애플펜슬 획은 네이티브(ios/App/App/LumenInk.swift)가 바로 그리고, 펜을 떼면 점들을 넘겨줘요(addExternalStroke).
  // 툴바·메뉴·지우개·올가미·스크롤은 모두 지금 웹 그대로. 네이티브가 알아야 할 것(도구·색·굵기·펜 설정·배율·종이 영역)을 보내요.
  const nativeInk = window.webkit?.messageHandlers?.lumenibNative;
  window.__nativeInk = !!nativeInk;
  let uiScrolling = false, uiScrollT = 0; // 스크롤 중 (아래 scroll 듣기)
  // 아이콘 모양 + 흰 테두리(HALO pt)를 겹치지 않는 가로 띠(0.5pt 높이)들로 나눠요. 앱의 구멍은 겹치면 다시 메워져서(evenodd) 띠로 보내요
  // 모양은 아이콘 크기별로 한 번만 만들어 두고 자리만 옮겨요
  const HALO = 2.5, haloCache = new Map();
  const ICON = {
    grip: { vb: 24, draw: (g, w) => { for (const [x, y] of [[9, 6], [15, 6], [9, 12], [15, 12], [9, 18], [15, 18]]) { g.beginPath(); g.arc(x, y, 1.6 + w, 0, 7); g.fill(); } } },
    x: { vb: 24, draw: (g, w) => { g.lineWidth = 2 + 2 * w; g.lineCap = 'round'; g.stroke(new Path2D('M6 6l12 12M18 6 6 18')); } },
    rs: { vb: 16, draw: (g, w) => { g.lineWidth = 2.6 + 2 * w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(new Path2D('M14 3 V5 A9 9 0 0 1 5 14 H3')); } },
  };
  function iconHalo(type, left, top, size) {
    const key = type + ':' + size.toFixed(1);
    let runs = haloCache.get(key);
    if (!runs) {
      const R = 2, pad = Math.ceil(HALO + 2), n = Math.ceil((size + pad * 2) * R);
      const c = document.createElement('canvas'); c.width = c.height = n;
      const g = c.getContext('2d', { willReadFrequently: true }), k = size / ICON[type].vb;
      g.setTransform(R * k, 0, 0, R * k, pad * R, pad * R);
      g.fillStyle = g.strokeStyle = '#000';
      ICON[type].draw(g, HALO / k);
      const d = g.getImageData(0, 0, n, n).data;
      runs = [];
      for (let y = 0; y < n; y++) {
        let x0 = -1;
        for (let x = 0; x <= n; x++) {
          const on = x < n && d[(y * n + x) * 4 + 3] > 100;
          if (on && x0 < 0) x0 = x;
          else if (!on && x0 >= 0) { runs.push([x0 / R - pad, y / R - pad, (x - x0) / R, 1 / R]); x0 = -1; }
        }
      }
      haloCache.set(key, runs);
    }
    return runs.map(([x, y, w, h]) => [left + x, top + y, w, h, 0]);
  }
  window.__iconHalo = iconHalo; // 점검용
  // 새 앱(__lumenibUI2): 구멍을 모양(둥근 상자 r · 동그라미 c · 둥근 끝 선 l)으로, 종이 스크롤 안쪽 좌표로 보내요.
  // 앱이 매끄러운 테두리로 비우고(확대해도 안 깨져요), 구멍이 글씨 판과 같이 스크롤돼서 스크롤 중에 끄지 않아도 돼요 (12/4 민정님)
  const RS_PTS = (() => { const a = [14, 3, 14, 5]; for (let i = 1; i <= 8; i++) { const t = (Math.PI / 2) * i / 8; a.push(5 + 9 * Math.cos(t), 5 + 9 * Math.sin(t)); } a.push(3, 14); return a; })();
  function iconShapes(type, left, top, size, cx, cy) {
    const k = size / (type === 'rs' ? 16 : 24), P = (x, y) => [cx(left + x * k), cy(top + y * k)];
    if (type === 'grip') return [[9, 6], [15, 6], [9, 12], [15, 12], [9, 18], [15, 18]].map(([x, y]) => ['c', ...P(x, y), 1.6 * k + HALO]);
    if (type === 'x') return [['l', 2 * k + 2 * HALO, ...P(6, 6), ...P(18, 18)], ['l', 2 * k + 2 * HALO, ...P(18, 6), ...P(6, 18)]];
    const pts = []; for (let i = 0; i < RS_PTS.length; i += 2) pts.push(...P(RS_PTS[i], RS_PTS[i + 1]));
    return [['l', 2.6 * k + 2 * HALO, ...pts]];
  }
  function uiShapes(p, els) {
    const se = p.scrollEl, sr = se.getBoundingClientRect();
    const cx = (x) => +(x - sr.left + se.scrollLeft - se.clientLeft).toFixed(2), cy = (y) => +(y - sr.top + se.scrollTop - se.clientTop).toFixed(2);
    return els.flatMap((el) => {
      if (el.matches('.cite-ui button')) { const g = el.querySelector('svg')?.getBoundingClientRect(); return g && g.width ? iconShapes(el.matches('.cite-grip') ? 'grip' : 'x', g.left, g.top, g.width, cx, cy) : []; }
      const r = el.getBoundingClientRect();
      if (el.matches('.cite-rs')) { const k = r.width / 28; return r.width ? iconShapes('rs', r.right - 19 * k, r.bottom - 19 * k, 16 * k, cx, cy) : []; }
      return r.width && r.height ? [['r', cx(r.left), cy(r.top), +r.width.toFixed(2), +r.height.toFixed(2), Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, r.width / 2, r.height / 2)]] : [];
    });
  }
  window.__uiShapes = () => { const p = ns.paper; return p ? uiShapes(p, [...p.scrollEl.querySelectorAll('.cite-ui button:not(.cite-ref):not(.cite-tr), .cite-rs, .lasso-menu, .passage-block button, .pb-edit')]) : []; }; // 점검용
  function sendInkConfig() {
    if (!nativeInk) return;
    const p = ns.paper;
    const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; };
    const blocked = !!document.querySelector('#overlay-root .dim'); // 툴바 창이 열려 있어도 종이에 바로 쓸 수 있어요 (창 영역만 빼고, 쓰기 시작하면 창은 닫혀요)
    const on = !!p && !p.readonly && p.scrollEl?.isConnected && !blocked && !p.passageEditing; // 본문 바꾸는 중엔 쓰지 않아요
    const pen = tool.type === 'pen';
    // 펜·형광펜은 네이티브가 그리고, 지우개·올가미는 네이티브가 펜슬을 받아 웹에 그대로 넘겨요(lumenibPointer)
    // 펜슬로 눌러도 단추로 먹게 필기를 빼는 자리. 인용·본문 제목(›)도 넣어요: 펜슬로 누르면 점이 찍히고 이동이 안 되던 것 (12/4 민정님). 구멍(ui)은 그대로 안 뚫어요
    const btns = [...(p?.scrollEl?.querySelectorAll('.cite-ui button, .cite-rs, .lasso-menu, .passage-block button, .pb-edit, .pb-ref, .pb-trb') || [])].map(rect);
    const pop = document.querySelector('body > .pop'); // 종이 위 단추에서 연 메뉴 (본문 편집): 앱 글씨가 덮지 않게
    const uiEls = p?.citeDragging ? [] : [...(p?.scrollEl?.querySelectorAll('.cite-ui button:not(.cite-ref):not(.cite-tr), .cite-rs, .lasso-menu, .passage-block button, .pb-edit') || []), ...(pop ? [pop] : [])]
      .filter((el) => (el.checkVisibility ? el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) : true));
    const ui2 = window.__lumenibUI2 && p?.scrollEl ? uiShapes(p, uiEls) : null;
    nativeInk.postMessage({
      action: 'inkConfig', enabled: on,
      tool: tool.type,
      color: pen ? PEN_COLORS[tool.penColor] : HL_COLORS[tool.hlColor],
      width: pen ? PEN_SIZES[tool.penSize] : HL_SIZES[tool.hlSize],
      style: S.settings.penStyle, opts: S.settings.penOpts[S.settings.penStyle] || {},
      hlAlpha: S.settings.hlAlpha, hlStab: S.settings.hlStab, scale: p?.scale || 1,
      penLog: !!S.settings.penLog, // 펜 입력 기록 (12/9 베타 점검, 앱 129~)
      penTrim: penTrim(), // 펜 끝 처리 (12/8 베타 점검): 앱도 웹과 같은 단계로 삐침을 빼요
      stabMode: stabMode(), // 손떨림 보정 방식 (12/9 베타 비교): 앱이 쓰는 중에도 같은 방식으로 그려요 (앱 132~)
      eraserR: ERASER_SIZES[tool.eraserSize], eraserMode: tool.eraserMode,
      // 종이 위 버튼·메뉴 자리: 앱이 그리는 글씨가 그 위를 덮지 않게 비워요 (보이는 것만, 둥근 정도 포함)
      // 인용 아이콘(옮기기 · 빼기 · 너비 손잡이)은 버튼 전체가 아니라 아이콘 모양 자리만 비워요: 버튼 바탕이 없어서 그 둘레 글씨는 보여요 (11/26)
      ...(ui2 ? { ui2 } : {}),
      ui: ui2 || uiScrolling ? [] : uiEls
        .flatMap((el) => {
          // 인용 아이콘은 아이콘 모양을 따라 흰 테두리만큼 비워요 (12/4 민정님: 네모 상자 대신 아이콘에 흰 테두리)
          if (el.matches('.cite-ui button')) { const g = el.querySelector('svg')?.getBoundingClientRect(); return g && g.width ? iconHalo(el.matches('.cite-grip') ? 'grip' : 'x', g.left, g.top, g.width) : []; }
          const r = el.getBoundingClientRect();
          if (el.matches('.cite-rs')) { const k = r.width / 28; return r.width ? iconHalo('rs', r.right - 19 * k, r.bottom - 19 * k, 16 * k) : []; }
          return r.width && r.height ? [[r.left, r.top, r.width, r.height, Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, r.width / 2, r.height / 2)]] : [];
        }),
      sel: (() => { const sl = p?.selection, pg = sl && p.pages[sl.page]; if (!pg?.el) return null; const r = pg.el.getBoundingClientRect(), b = sl.box, k = p.scale; return [r.left + b[0] * k, r.top + b[1] * k, (b[2] - b[0]) * k, (b[3] - b[1]) * k]; })(), // 고른 상자: 이 근처에서 시작하면 옮기기라 앱이 올가미 선을 안 그려요
      pages: [...(p?.scrollEl?.querySelectorAll('.page') || [])].map(rect), // 종이 한 장씩의 자리: 네이티브 임시 선을 종이 안으로 잘라요
      area: rect(p?.scrollEl), exclude: [rect(toolbarEl), rect(toolbarEl?.querySelector('.tb-menu')), rect(p?.lassoMenu), rect(p?.selPal), rect(pop), ...btns].filter(Boolean),
    });
  }
  // 스크롤하면 종이·버튼 자리가 바뀌니 네이티브에 다시 알려요 (한 프레임에 한 번)
  // 스크롤하는 동안은 버튼 자리 비우기(ui)를 잠깐 꺼요: 앱의 구멍은 화면 기준이라 한 프레임 늦게 따라와서,
  // 버튼 바로 옆 글씨(인용 위 동그라미 등)가 스크롤할 때마다 깜빡였어요 (12/4 민정님 영상). 멈추면 다시 비워요
  if (nativeInk) { let q = 0; scrollEl.addEventListener('scroll', () => {
    if (window.__lumenibUI2) return; // 새 앱은 구멍이 글씨 판과 같이 움직여요 (아래 scroll 듣기가 자리만 다시 알려요)
    uiScrolling = true; clearTimeout(uiScrollT);
    uiScrollT = setTimeout(() => { uiScrolling = false; sendInkConfig(); }, 180);
    if (q) return; q = requestAnimationFrame(() => { q = 0; sendInkConfig(); });
  }, { passive: true }); }
  // 앱이 본 펜슬 탭(종이 밖). 웹킷이 펜슬 탭을 가끔 늦게 주거나 안 줘서 툴바가 느리거나 안 눌렸어요.
  //  - 툴바 도구·색·굵기·지우개 방식: 닿는 순간(down) 앱 신호로 바로 눌러요. 웹킷이 따로 주는 펜슬 누름은 무시해요(두 번 눌림 방지)
  //  - 그 밖의 버튼: 뗄 때(up) 웹이 그 탭을 못 받았으면 대신 눌러요
  const TB_CTRL = '[data-tool], [data-color], [data-size], [data-em]';
  let lastPenDown = 0, lastClick = 0, nativeDownAt = 0, tapStart = 0;
  document.addEventListener('pointerdown', (e) => { if (e.pointerType === 'pen' && e.pointerId !== 78) lastPenDown = performance.now(); }, { capture: true, passive: true });
  document.addEventListener('click', () => { lastClick = performance.now(); }, true);
  // 앱 신호로 이미 누른 툴바 버튼을 웹킷이 늦게 또 누르면 막아요 (펜이 한 번에 두 번 눌려 펜 설정까지 열리던 것)
  if (nativeInk) tbSlot.addEventListener('pointerdown', (e) => {
    if (e.pointerId === 78 || !e.target.closest?.(TB_CTRL)) return;
    if (e.pointerType === 'pen' || performance.now() - nativeDownAt < 800) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
  window.lumenibTap = (x, y, phase = 'up') => {
    const el = document.elementFromPoint(x, y);
    if (!el || !el.closest('.topbar')) return; // 맨 위 제목줄만
    const o = { clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'pen', pointerId: 78, isPrimary: true, button: 0 };
    const ctrl = el.closest(TB_CTRL);
    if (phase === 'down') {
      tapStart = performance.now();
      if (ctrl && tbSlot.contains(ctrl)) { nativeDownAt = performance.now(); ctrl.dispatchEvent(new PointerEvent('pointerdown', { ...o, buttons: 1 })); }
      return;
    }
    if (ctrl && tbSlot.contains(ctrl)) { window.dispatchEvent(new PointerEvent('pointerup', { ...o, buttons: 0 })); return; }
    // 그 밖의 제목줄 버튼(되돌리기·더보기·뒤로·완료): 잠깐 기다려 웹이 그 탭을 받았는지 보고, 못 받았을 때만 대신 눌러요
    const t0 = tapStart;
    setTimeout(() => {
      if (lastPenDown >= t0 - 50 || lastClick >= t0 - 50) return;
      el.dispatchEvent(new PointerEvent('pointerdown', { ...o, buttons: 1 }));
      el.dispatchEvent(new PointerEvent('pointerup', { ...o, buttons: 0 }));
      el.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true, cancelable: true }));
    }, 250);
  };
  // 펜슬로 종이에 쓰기 시작하면 열려 있던 툴바 창을 닫아요 (굿노트처럼 바로 써지게)
  window.lumenibCloseMenus = () => { toolbarEl?.querySelector('.tb-menu')?.remove(); };
  // 지우개 · 올가미: 네이티브가 받은 펜슬 움직임을 종이에 포인터 이벤트로 그대로 전해요
  let relayTarget = null, relayLast = [0, 0];
  window.lumenibPointer = (type, pts) => {
    const p = ns.paper;
    if (!p) return false;
    // 끝 신호가 점 없이 오거나(취소) 앞 동작이 안 끝난 채 새로 시작하면, 앞 동작을 꼭 끝내 줘요.
    // 안 그러면 올가미·지우개가 '하는 중'으로 남아 화면이 멈추거나 확대가 안 됐어요
    const end = (t) => { if (!relayTarget) return; relayTarget.dispatchEvent(new PointerEvent(t, { clientX: relayLast[0], clientY: relayLast[1], pointerType: 'pen', pointerId: 77, isPrimary: true, bubbles: true, cancelable: true, button: 0, buttons: 0 })); relayTarget = null; };
    if (!pts.length) { if (type === 'up' || type === 'cancel') end(type === 'up' ? 'pointerup' : 'pointercancel'); return true; }
    if (type === 'down') end('pointercancel');
    for (const [x, y, pr] of pts) {
      relayLast = [x, y];
      if (type === 'down') {
        const pageEl = document.elementFromPoint(x, y)?.closest('.page');
        relayTarget = p.pages.find((q) => q?.el === pageEl)?.el || null; // 긴 종이 한 장이 펜 입력을 받아요
      }
      if (!relayTarget) return false;
      relayTarget.dispatchEvent(new PointerEvent(type === 'down' ? 'pointerdown' : type === 'up' ? 'pointerup' : type === 'cancel' ? 'pointercancel' : 'pointermove',
        { clientX: x, clientY: y, pressure: pr, pointerType: 'pen', pointerId: 77, isPrimary: true, bubbles: true, cancelable: true, button: 0, buttons: type === 'up' ? 0 : 1 }));
      if (type === 'up' || type === 'cancel') { relayTarget = null; break; }
    }
    return true;
  };
  // iPad 앱: 웹 창 안의 슬라이더 자리에 진짜 iOS 슬라이더를 겹쳐 놓아요. 값이 바뀌면 웹 슬라이더에 input/change를 보내요
  // 웹 슬라이더 자리에 진짜 iPad 슬라이더를 띄워요. 여러 개를 동시에 (id별로) 둘 수 있어요
  const nativeRanges = new Map();
  let nativeRangeSeq = 0;
  window.lumenibSlider = (sid, v, done) => {
    const input = nativeRanges.get(sid);
    if (!input?.isConnected) return;
    input.value = v;
    input.dispatchEvent(new Event(done ? 'change' : 'input', { bubbles: true }));
  };
  function nativeRange(input) {
    if (!nativeInk) return;
    const id = 'r' + Date.now() + '_' + (++nativeRangeSeq);
    nativeRanges.set(id, input);
    input.style.visibility = 'hidden';
    const send = () => {
      const b = input.getBoundingClientRect();
      nativeInk.postMessage({ action: 'slider', id, min: +input.min, max: +input.max, step: +input.step || 1, value: +input.value, anchor: [b.left, b.top, b.width, b.height] });
    };
    requestAnimationFrame(send);
    const watch = setInterval(() => {
      if (!input.isConnected) { clearInterval(watch); nativeRanges.delete(id); nativeInk.postMessage({ action: 'sliderRemove', id }); }
    }, 150);
  }
  // 네이티브 펜 설정 · 굵기 창에서 바꾼 값을 받아요
  window.lumenibSetPen = (style, opts) => {
    S.settings.penStyle = style;
    // 네이티브는 이 펜 종류의 값만 보내요. 그 종류 칸에 넣어야 다시 열 때 남아 있어요 (전에는 바깥에 섞여 저장돼 사라졌어요)
    S.settings.penOpts[style] = Object.assign({}, S.settings.penOpts[style], opts);
    S.saveSettings(); track('pen_style_' + style);
    renderToolbar(); sendInkConfig();
  };
  window.__lumenibInkCfg = sendInkConfig; // 설정 → 베타 점검 → 펜 끝 처리를 바꾸면 앱에도 바로 알려요
  window.lumenibSetSize = (t, idx, v, done) => {
    sizeArr(t)[idx] = v;
    if (done) { S.saveSettings(); track('size_custom_' + t); renderToolbar(); } else showSizePreview(t);
    sendInkConfig();
  };
  // 네이티브 펜: 그리고 멈추면 도형으로 (굿노트처럼)
  window.lumenibSnap = (flat, scale) => snapForNative(flat, scale);
  window.lumenibInk = (pts, extra) => {
    const tk = extra?.tok; // 새 앱은 획마다 번호를 붙여 보내요. 그 번호로 받았는지·다 그렸는지 알려 줘요 (12/6)
    const post = () => nativeInk?.postMessage(tk != null ? { action: 'inkDrawn', tok: tk } : { action: 'inkDrawn' });
    const hl = tool.type === 'hl';
    // 형광펜: 웹 획이 서서히 나타나기 시작할 때 네이티브도 서서히 지워요 (겹쳐 진해지거나 비어 깜빡이지 않게)
    let ok = false;
    try { ok = !!ns.paper?.addExternalStroke(pts, { ...(hl ? { fadeIn: post } : {}), shape: !!extra?.shape, fix: !!extra?.fix, ...(tk != null ? { tok: tk } : {}) }); } // fix: 지나간 자리를 고정해 그린 새 앱(127~)
    catch (e) { track('ink_err'); tag('ink_err', (e?.message || e) + ' ' + (e?.stack || '').split('\n')[1]); } // 일부 iPadOS에서 글씨가 사라지던 것 추적 (12/1)
    if (ok) track('native_ink_stroke');
    else { // 웹이 획을 못 받은 까닭을 남겨요 (앱은 받지 못한 획을 지워요)
      const p = ns.paper;
      track('ink_reject'); tag('ink_reject', !p ? 'no-paper' : p.readonly ? 'readonly' : (tool.type !== 'pen' && tool.type !== 'hl') ? 'tool-' + tool.type : !pts?.length ? 'no-pts' : 'miss ' + pts[0].slice(0, 2).map(Math.round).join(','));
    }
    // 펜: 웹이 새 획을 실제로 화면에 그린 다음(두 프레임 뒤)에 네이티브가 임시 선을 지워요. 바로 지우면 한 번 깜빡였어요
    if (ok && !hl) requestAnimationFrame(() => requestAnimationFrame(post));
    return tk != null ? (ok ? 'tok' : false) : ok; // 'tok' = 번호 방식으로 받았어요 (옛 앱은 true/false만 봐요)
  };
  // 다른 앱에 갔다 돌아오면 아이패드 웹킷이 스크롤 칸(왼쪽 성경 등)을 절반쯤 또는 통째로 안 그린 채 두는 때가 있어요.
  // 스크롤하면 다시 그려져서, 돌아올 때 스크롤 칸을 1px 움직였다 되돌려 다시 그리게 해요 (12/4 민정님)
  const repaintScrollers = () => {
    for (const el of document.querySelectorAll('.bp-body, .paper-scroll')) {
      const st = el.scrollTop;
      el.scrollTop = st > 0 ? st - 1 : st + 1;
      setTimeout(() => { el.scrollTop = st; }, 34); // 두 프레임쯤 뒤 제자리로 (같은 프레임에 되돌리면 다시 안 그려요)
    }
  };
  const onBack = () => { if (document.visibilityState !== 'visible') return; setTimeout(repaintScrollers, 50); setTimeout(repaintScrollers, 400); };
  if (!window.__repaintOnBack) { // 노트를 열 때마다 붙지 않게 한 번만
    window.__repaintOnBack = true;
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('pageshow', onBack);
    window.addEventListener('focus', onBack);
  }
  if (nativeInk) {
    const mo = new MutationObserver(() => sendInkConfig());
    mo.observe(document.getElementById('overlay-root'), { childList: true });
    mo.observe(right, { childList: true, subtree: true, attributes: false });
    mo.observe(app.querySelector('.topbar'), { childList: true, subtree: true }); // 툴바(제목줄)에서 창이 열리고 닫히는 것
    mo.observe(document.body, { childList: true }); // 종이 위 단추에서 연 메뉴(.pop)가 열리고 닫히는 것
    window.addEventListener('resize', sendInkConfig);
    // 스크롤하면 인용 손잡이 같은 버튼 위치가 바뀌니 다시 알려 줘요
    let sRaf = 0;
    scrollEl.addEventListener('scroll', () => { cancelAnimationFrame(sRaf); sRaf = requestAnimationFrame(sendInkConfig); }, { passive: true });
    ns.offInk = () => { mo.disconnect(); window.removeEventListener('resize', sendInkConfig); nativeInk.postMessage({ action: 'inkConfig', enabled: false }); };
  }

  // ---------- PDF 내보내기 ----------
  // 지금 열린 노트를 쪽마다 그림으로 찍어(본문 · 인용 · 손글씨 그대로) A4 PDF로 만들어요. 기기 밖으로 보내지 않고 기기 안에서 만들어요.
  let pdfBusy = false;
  async function exportPdf() {
    const p = ns.paper;
    if (!p || pdfBusy) return;
    pdfBusy = true;
    // 앱이 글씨를 그리는 중이면 종이 캔버스에는 글씨가 없어요. 내보내는 동안만 웹이 직접 그려요 (11/24: PDF에 손글씨가 빠지던 것)
    const nat = p.nativeCanvas;
    if (nat) { p.nativeCanvas = false; p.markDirty(); }
    track('note_pdf_export');
    toast('PDF 만드는 중…', 60000);
    try {
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
      p.clearSelection();
      p.flushPages(true); // 아직 안 그린 장까지 다 그린 뒤 내보내요
      const n = p.note;
      // 연속 페이지 (12/4 민정님): 자르지 않고 긴 종이 한 장 그대로. 쓴 곳 끝까지 (끝의 빈 장은 빼요)
      // PDF 한 쪽은 높이 한도(14400pt, A4 17장쯤)가 있어서, 그보다 길면 그 한도마다 다음 쪽으로 이어요
      // 긴 종이를 A4 높이씩 찍어 이어 붙여요 (한 번에 찍으면 아이패드 캔버스 한도를 넘어요)
      const sheet = p.pages[0], el = sheet.el;
      const pages = sheet.tiles.slice(0, p.usedTiles());
      const W = 595.28, H = 841.89, PER = Math.floor(14400 / H);
      let doc = null;
      el.setAttribute('data-pdf-sheet', '');
      for (let i = 0; i < pages.length; i++) {
        const t = pages[i];
        const shot = await window.html2canvas(el, {
          scale: Math.min(3, 1400 / el.offsetWidth), backgroundColor: '#ffffff', logging: false,
          // 복사본 종이를 이 조각 높이로 줄이고 안의 것을 조각 위치만큼 올려서 찍어요 (x·y 자르기는 스크롤 안 종이에서 어긋났어요)
          height: t.hc,
          onclone: (d) => {
            const c = d.querySelector('[data-pdf-sheet]'); if (!c) return;
            c.style.height = t.hc + 'px'; c.style.overflow = 'hidden';
            for (const ch of c.children) ch.style.transform = `translateY(${-t.off}px)`;
          },
          ignoreElements: (x) => x.classList && (x.classList.contains('page-ui') || x.classList.contains('live') || x.classList.contains('lasso-menu')),
        });
        const k = i % PER, size = [W, H * Math.min(PER, pages.length - i + k)];
        if (!doc) doc = new window.jspdf.jsPDF({ unit: 'pt', format: size, compress: true });
        else if (k === 0) doc.addPage(size);
        doc.addImage(shot.toDataURL('image/jpeg', 0.9), 'JPEG', 0, k * H, W, H);
      }
      el.removeAttribute('data-pdf-sheet');
      const name = `${n.date || todayISO()} ${(n.title || (n.passages.length ? refList(n) : '설교 노트')).replace(/[\\/:*?"<>|]/g, ' ')}.pdf`;
      const file = new File([doc.output('blob')], name, { type: 'application/pdf' });
      toast('PDF가 준비됐어요', 1500);
      modal(`<div class="modal"><h3>PDF가 준비됐어요</h3><p class="desc">${esc(name)}</p>
        <div class="modal-actions"><button class="btn btn-secondary" data-a="no">닫기</button><button class="btn btn-primary" data-a="save">저장 · 공유</button></div></div>`, (d, close) => {
        d.querySelector('[data-a="no"]').addEventListener('click', close);
        d.querySelector('[data-a="save"]').addEventListener('click', async () => {
          // iPad는 공유 시트(파일에 저장 · 메일 · 카카오톡 등), 안 되면 내려받기
          if (navigator.canShare?.({ files: [file] })) {
            try { await navigator.share({ files: [file], title: name }); close(); return; } catch (e) { if (e.name === 'AbortError') return; }
          }
          const url = URL.createObjectURL(file);
          const a = document.createElement('a');
          a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 60000);
          close();
        });
      });
    } catch (e) {
      console.error(e);
      toast('PDF를 만들지 못했어요. 인터넷 연결을 확인해 주세요');
    } finally {
      pdfBusy = false;
      if (nat) p.restoreNativeCanvas();
    }
  }

  let savedT;
  function flashSaved() {
    const el = app.querySelector('.saved-label');
    if (!el) return;
    el.textContent = '저장 중…';
    clearTimeout(savedT);
    savedT = setTimeout(() => (el.textContent = '자동 저장됨'), 600);
  }

  async function mountPaper() {
    if (ns.paper) { ns.undo[ns.paper.note.id] = [ns.paper.undoStack, ns.paper.redoStack]; ns.paper.destroy(); }
    const n = activeNote();
    await fillTexts(n);
    const p = new Paper(scrollEl, n, {
      readonly: isReadonly(),
      fingerDraw: S.settings.fingerDraw,
      // 글씨만 바뀐 경우엔 성경 패널을 다시 그리지 않아요 (가볍게). 노트 구조가 바뀐 경우만
      onChange: (info) => { S.touch(n); flashSaved(); if (n === main && info?.structure) bp.render({ keepScroll: true }); },
      onHistory: () => renderToolbar(),
      onLayout: () => sendInkConfig(),
      onPassageEdit: (i, btn, n) => passageMenu(i, btn, n),
      onPassageOpen: (p) => openCiteInBible(p),
      onCiteOpen: (c) => openCiteInBible(c),
      onBlockTr: (t, btn) => blockTrMenu(t, btn),
    });
    if (ns.undo[n.id]) [p.undoStack, p.redoStack] = ns.undo[n.id];
    ns.paper = p;
    window.__lumenibPaper = p; // 회귀 점검(tools/regression.js)에서 씀
    await p.render();
    scrollEl.scrollTop = 0;
    renderToolbar();
  }

  // 도구 바꾸기 (펜슬 더블탭 '이전 도구로'를 위해 바로 전 도구를 기억해요)
  let prevTool = tool.type === 'pen' ? 'eraser' : 'pen';
  function setTool(t) {
    if (t !== tool.type) { prevTool = tool.type; tool.type = t; }
    ns.paper?.clearSelection();
    toolbarEl?.querySelector('.tb-menu')?.remove();
    renderToolbar();
  }

  // 아이패드 앱(Capacitor)에서 애플펜슬 더블탭·스퀴즈가 오면, iPad 설정 > Apple Pencil 에서 고른 동작을 따라가요
  // (ios/App/App/SceneDelegate.swift 가 action 을 넘겨줘요. action 없이 오면 예전 앱이라 되돌리기)
  const TOOL_NAME = { pen: '펜', hl: '형광펜', eraser: '지우개', lasso: '올가미' };
  window.lumenibPencil = (kind, action = 'undo') => {
    const p = ns.paper;
    if (!p || p.readonly || !p.scrollEl?.isConnected) return false;
    const pref = S.settings.pencilTap || 'system'; // 설정 > 화면과 입력 > Apple Pencil (11/26)
    if (pref === 'none') return true;
    if (pref !== 'system') action = pref;
    track('pencil_' + kind + '_' + action);
    if (action === 'switchEraser') {
      setTool(tool.type === 'eraser' ? (prevTool !== 'eraser' ? prevTool : 'pen') : 'eraser');
      toast(TOOL_NAME[tool.type], 900);
    } else if (action === 'switchPrevious') {
      setTool(prevTool);
      toast(TOOL_NAME[tool.type], 900);
    } else if (action === 'showColorPalette') {
      if (tool.type === 'pen' || tool.type === 'hl') openPalette(tool.type === 'pen' ? tool.penColor : tool.hlColor);
    } else if (action === 'showInkAttributes' || action === 'showContextualPalette') {
      if (tool.type === 'pen') openPenStyles();
    } else if (action === 'undo') {
      if (p.undoStack.length) { p.undo(); toast('되돌렸어요'); } else toast('되돌릴 게 없어요');
    }
    return true;
  };

  function openTab(id) {
    if (id === main.id) return switchTab(id);
    if (!ns.tabs.includes(id)) ns.tabs.push(id);
    track('task4_open_old_note_tab');
    switchTab(id);
  }
  function closeTab(id) {
    ns.tabs = ns.tabs.filter((t) => t !== id);
    if (ns.active === id) switchTab(main.id); else renderTabs();
  }
  async function switchTab(id) {
    if (pe) await endPassageEdit(false);
    ns.active = id;
    ns.infoOpen = false;
    renderTabs(); renderInfo();
    await mountPaper();
  }

  // ----- 인용 제목 누르면 왼쪽 성경이 그 구절로 (12/3 피그마 T5.인용구 누르면 이동) -----
  function openCiteInBible(c) {
    track('cite_open_in_bible');
    if (!ns.leftOpen) app.querySelector('[data-act="side"]')?.click(); // 성경 패널이 접혀 있으면 펼쳐요
    const multi = c.toCh && c.toCh !== c.ch; // 장을 넘는 본문·인용은 첫 장으로 가서 그 장 끝까지 깜빡여요
    bp.setLocation(c.book, c.ch, null, c.from);
    requestAnimationFrame(() => bp.flash(c.from, multi ? B.verseCount(c.book, c.ch) : c.to));
  }

  // ----- 본문 편집 (12/4 피그마 '노트 쓰기 · 본문 바꾸기' 아래 줄 A~D) -----
  // 본문마다 [본문 편집] → 메뉴: 구절 범위 바꾸기 · 다른 본문 추가 · 본문 삭제
  // 바꾸기·추가 중엔 종이에 점선 미리 보기, 왼쪽 아래 [취소] [적용]. 펜 도구는 흐리게 막아요. 적용하면 되돌리기 토스트
  const josaRo = (t) => /[036]$/.test(t) ? '으로' : '로'; // 숫자로 끝나는 구절: 삼·육·영(십)은 '으로'
  const josaEul = (t) => /[013678]$/.test(t) ? '을' : '를'; // 일·삼·육·칠·팔·영(십)은 받침 → '을'
  // n: 장을 넘는 본문 묶음이면 묶인 본문 수 (12/9) — 범위 바꾸기 · 추가 · 삭제를 묶음째로
  function passageMenu(i, anchor, n = 1) {
    if (pe || ns.active !== main.id || !main.passages[i]) return;
    track('passage_edit_menu');
    openMenu(anchor, [
      { id: 'range', title: '구절 범위 바꾸기', icon: 'pencil' },
      { id: 'add', title: '다른 본문 추가', icon: 'plus' },
      { divider: true },
      { id: 'del', title: '본문 삭제' },
    ], (id) => (id === 'del' ? deletePassage(i, n) : startPassageEdit(i, id, n)));
    sendInkConfig(); // 메뉴 자리는 앱 글씨 판에서 비워요
  }
  // 본문·인용 블록의 역본 바꾸기 (12/8 민정님): 메뉴에서 고르면 그 블록만 바꿔요. 블록 위에 글씨가 있으면 한 번 묻고, 바꾼 뒤엔 되돌리기
  function blockTrMenu(t, anchor) {
    const paper = ns.paper;
    if (!paper || paper.readonly || pe) return;
    const blk = t.kind === 'cite' ? t.c : paper.note.passages[t.i];
    const grp = t.kind === 'cite' ? [] : paper.note.passages.slice(t.i, t.i + (t.n || 1)); // 장을 넘는 본문 묶음은 같이 바꿔요
    if (!blk) return;
    const cur = B.trOf(blk);
    track('block_tr_menu');
    openMenu(anchor, B.TR_IDS.map((id) => ({ id, title: B.TR[id].name, sub: B.TR[id].sub, on: id === cur })), (id) => {
      if (id === cur) return;
      const go = async () => {
        const texts = t.kind === 'cite' ? [await B.getRange(blk, id).catch(() => null)] : await Promise.all(grp.map((p) => B.getVerses(p.book, p.ch, p.from, p.to, id).catch(() => null)));
        const text = texts[0];
        if (texts.some((x) => !x?.length) || ns.paper !== paper) { if (texts.some((x) => !x?.length)) toast('본문을 불러오지 못했어요. 잠시 뒤 다시 해 주세요'); return; }
        if (t.kind === 'cite') { if (!paper.note.citations.includes(blk)) return; paper.setCiteTr(blk, id, text); }
        else { const i = paper.note.passages.indexOf(blk); if (i < 0) return; if (grp.length > 1) paper.setPassagesTr(i, id, texts); else paper.setPassageTr(i, id, text); }
        track('block_tr_' + id);
        renderToolbar();
        if (paper.note === main) bp.render({ keepScroll: true });
        toastAction(`${B.trName(id)}${josaRo(B.trName(id))} 바꿨어요`, '되돌리기', () => { if (ns.paper === paper) { paper.undo(); if (paper.note === main) bp.render({ keepScroll: true }); renderToolbar(); } });
      };
      if (paper.blockHasInk(t)) actionSheet(anchor, { message: '역본을 바꾸면 이 블록 위의 필기 위치가 맞지 않을 수 있어요', buttons: [{ id: 'yes', title: `${B.trName(id)}${josaRo(B.trName(id))} 바꾸기` }] }, (k) => { if (k === 'yes') go(); });
      else go();
    }, { left: true });
    sendInkConfig(); // 메뉴 자리는 앱 글씨 판에서 비워요
  }
  function undoToast(msg) {
    toastAction(msg, '되돌리기', () => { if (ns.paper && ns.active === main.id) { ns.paper.undo(); bp.render({ keepScroll: true }); renderToolbar(); } });
  }
  function deletePassage(i, n = 1) {
    const p = main.passages[i]; if (!p) return;
    track('passage_delete');
    const r = n > 1 ? B.groupText(main.passages.slice(i, i + n), true) : B.refText(p, true);
    ns.paper.setPassages(main.passages.filter((_, k) => k < i || k >= i + n));
    undoToast(`${r}${josaEul(r)} 본문에서 뺐어요`);
  }
  function startPassageEdit(i, mode, n = 1) {
    if (pe || ns.active !== main.id) return;
    const cur = main.passages[i]; if (!cur) return;
    track(mode === 'range' ? 'passage_range_open' : 'passage_add_open');
    pe = { mode, i, n, orig: main.passages.map((p) => ({ ...p })) };
    app.querySelector('.screen')?.classList.add('pe-mode');
    // 범위 바꾸기: 그 본문 장으로 가서 지금 범위가 골라진 채 (마지막 절이 보이게). 추가: 왼쪽은 지금 자리 그대로, 아무것도 안 고름
    const last = main.passages[i + n - 1];
    if (mode === 'range' && n > 1) bp.setRange({ book: cur.book, ch: cur.ch, from: cur.from, toCh: last.ch, to: last.to, tr: cur.tr });
    else if (mode === 'range') bp.setLocation(cur.book, cur.ch, { from: cur.from, to: cur.to }, cur.to, true);
    else bp.clearSel();
    bp.renderFloat();
    drawPE();
    syncTopBar(); sendInkConfig();
  }
  function peBar(sel) {
    if (!pe) return null;
    const r = sel ? B.refText(sel, true) : '';
    return pe.mode === 'range'
      ? { hint: '앞뒤 구절을 눌러 범위를 늘리거나 줄여요', label: sel ? `${r}${josaRo(r)} 바꾸기` : '구절을 골라주세요', short: sel ? '바꾸기' : undefined, disabled: !sel, onCancel: () => endPassageEdit(false), onOk: () => endPassageEdit(true) }
      : { hint: '추가할 본문을 골라주세요.', label: sel ? `${r} 추가` : '본문 추가', short: '본문 추가', disabled: !sel, onCancel: () => endPassageEdit(false), onOk: () => endPassageEdit(true) };
  }
  let peSeq = 0;
  async function drawPE() {
    if (!pe) return;
    const seq = ++peSeq, sel = bp.combined;
    const pend = sel ? await Promise.all(B.splitRange(sel).map(withText)) : null; // 장을 넘으면 장마다 (12/9)
    if (!pe || seq !== peSeq) return; // 그 사이 또 바뀌었으면 마지막 것만
    const items = pe.orig.map((p) => ({ p })), n = pe.n || 1;
    if (pe.mode === 'range') items.splice(pe.i, n, ...(pend || pe.orig.slice(pe.i, pe.i + n)).map((p) => ({ p, dash: true })));
    else items.splice(pe.i + n, 0, ...(pend ? pend.map((p) => ({ p, dash: true })) : [{ slot: true }]));
    ns.paper?.passageEditor({ items });
  }
  async function endPassageEdit(apply) {
    if (!pe) return;
    const sel = apply ? bp.combined : null;
    if (apply && !sel) return;
    const nps = sel ? await Promise.all(B.splitRange(sel).map(withText)) : null, np = sel ? { ...sel } : null;
    if (!pe) return;
    const { mode, i, orig } = pe, n = pe.n || 1;
    pe = null;
    ns.paper?.passageEditor(null);
    app.querySelector('.screen')?.classList.remove('pe-mode');
    if (np && ns.paper) {
      const list = orig.map((p) => ({ ...p }));
      if (mode === 'range') list.splice(i, n, ...nps); else list.splice(i + n, 0, ...nps);
      const key = (l) => JSON.stringify(l.map((p) => [p.book, p.ch, p.from, p.to]));
      if (key(list) !== key(main.passages)) {
        ns.paper.setPassages(list);
        const r = B.refText(np, true), full = B.refText(np);
        if (mode === 'range') { track('passage_range_done'); undoToast(`본문을 ${r}${josaRo(r)} 바꿨어요`); }
        else { track('passage_add_done'); undoToast(`${full}${josaEul(full)} 본문에 추가했어요`); } // 추가한 본문 주황 깜빡임은 뺐어요 (12/4 민정님)
      }
    }
    bp.sel = null; bp.span = null; // 바꾸는 동안 골라 둔 구절은 풀어요
    bp.render({ keepScroll: true });
    syncTopBar(); sendInkConfig(); renderToolbar();
  }

  // ----- 본문 · 인용 넣기 -----
  async function ensureMainTab() { if (ns.active !== main.id) await switchTab(main.id); }
  async function setPassage(sel, silent) {
    await ensureMainTab();
    const parts = await Promise.all(B.splitRange(sel).map(withText)), p = { ...sel };
    if (parts.length > 1) ns.paper.setPassages(parts); else ns.paper.setPassage(parts[0]); // 장을 넘으면 장마다 본문, 화면엔 한 칸 (12/9)
    track('passage_set_in_note');
    bp.sel = null; bp.span = null; bp.render({ keepScroll: true });
    if (!silent) toast(`${B.refText(p, true)}을 오늘 본문으로 넣었어요`);
  }
  async function insertCite(sel, at) {
    await ensureMainTab();
    const c = await withText(sel);
    ns.paper.insertCitation({ book: c.book, ch: c.ch, from: c.from, to: c.to, ...(c.toCh && c.toCh !== c.ch ? { toCh: c.toCh } : {}), tr: B.trOf(c), text: c.text }, at); // 장을 넘는 인용은 한 상자 (toCh)
    track(at ? 'task3_cite_drag' : 'task3_cite_button');
    bp.sel = null; bp.span = null; bp.render({ keepScroll: true });
  }

  function dragHandlers() {
    let ghost = null, line = null;
    const clearMarks = () => { line?.remove(); line = null; scrollEl.querySelectorAll('.drop-on').forEach((e) => e.classList.remove('drop-on')); };
    return {
      enabled: () => !pe, // 본문 편집 중엔 본문을 다시 고르는 거라 인용 넣기(끌기)는 꺼요 (12/4 민정님)
      start: async (sel) => {
        const v = await B.getVerses(sel.book, sel.ch, sel.from, sel.from, B.trOf(sel));
        ghost = document.createElement('div');
        ghost.className = 'drag-ghost';
        ghost.innerHTML = `<small>${esc(B.refText(sel, true))}</small><span>${esc(v[0]?.t || '')}</span>`;
        document.body.appendChild(ghost);
      },
      move: (x, y) => {
        if (ghost) { ghost.style.left = x + 'px'; ghost.style.top = y + 'px'; }
        clearMarks();
        if (isReadonly() && ns.active !== main.id) return;
        const hit = ns.paper?.hitTest(x, y);
        if (!hit) return;
        if (hit.onPlaceholder) { scrollEl.querySelector('.passage-placeholder')?.classList.add('drop-on'); return; }
        line = document.createElement('div');
        line.className = 'drop-line';
        line.style.top = hit.y * ns.paper.scale + 'px';
        hit.el.appendChild(line);
      },
      drop: async (x, y, sel) => {
        ghost?.remove(); ghost = null; clearMarks();
        if (x == null) return;
        if (ns.active !== main.id) { toast('예전 노트에는 넣을 수 없어요'); return; }
        const hit = ns.paper?.hitTest(x, y);
        if (!hit) return;
        if (hit.onPlaceholder && !main.passages.length) return setPassage(sel);
        insertCite(sel, { page: hit.page, y: hit.y - 10 });
      },
    };
  }

  // ----- 위쪽 버튼 -----
  app.querySelector('[data-act="side"]').addEventListener('click', () => {
    ns.leftOpen = !ns.leftOpen;
    const p = ns.paper;
    p?.beginResizeAnim();
    leftEl.classList.toggle('closed', !ns.leftOpen);
    clearTimeout(ns.sideT);
    ns.sideT = setTimeout(() => p?.endResizeAnim(), 300); // 패널 애니메이션(.25초)이 끝나면 종이를 한 번 다시 그려요
  });
  // 왼쪽 위 뒤로 (피그마 Top Bar 화면=노트 쓰기, 11/21): 오른쪽 위 완료와 같은 방식으로 나가요 (저장 · 본문 확인)
  app.querySelector('[data-act="back"]').addEventListener('click', () => { track('note_back'); app.querySelector('[data-act="done"]').click(); });
  app.querySelector('[data-act="done"]').addEventListener('click', () => {
    if (pe) endPassageEdit(false); // 본문 편집 중이면 바꾸던 건 두고 나가요
    if (mainReadonly) return go(exitTo || 'home');
    if (!main.passages.length) return askPassage();
    finish();
  });

  function finish() {
    track('task_done_note_saved');
    main.done = true;
    S.touch(main);
    // 홈으로 먼저 넘어가고 저장은 바로 다음에 (노트가 클수록 나가는 순간이 늦던 것, 11/23). 앱을 닫을 땐 그때 바로 저장돼요
    // 노트 목록에서 열었으면 목록으로 돌아가요 (정책 13: 완료 → 노트 목록)
    if (exitTo) go(exitTo); else go('home', { highlight: main.id }); // 성경 탭에서 열었으면 읽던 곳으로
    setTimeout(() => S.saveNotes(true), 0);
  }

  // 본문 없이 완료하려 할 때: 본문 후보 제안
  async function askPassage() {
    track('task5_ask_passage_on_done');
    const cands = [];
    const top = Object.entries(ns.viewLog).sort((a, b) => b[1] - a[1])[0];
    if (top) {
      const [b, c] = top[0].split(':').map(Number);
      const s = ns.lastSel[top[0]];
      cands.push({ p: s ? { book: b, ch: c, ...s } : { book: b, ch: c, from: 1, to: B.verseCount(b, c) }, why: '오늘 가장 오래 본 곳' });
    }
    if (!cands.length && bp.view === 'verses') {
      const s = bp.sel || ns.lastSel[`${bp.book}:${bp.ch}`];
      cands.push({ p: s ? { book: bp.book, ch: bp.ch, ...s } : { book: bp.book, ch: bp.ch, from: 1, to: B.verseCount(bp.book, bp.ch) }, why: '지금 보고 있는 곳' });
    }
    main.citations.forEach((c) => {
      const p = { book: c.book, ch: c.ch, from: c.from, to: c.to, ...(c.toCh ? { toCh: c.toCh } : {}) };
      if (!cands.some((x) => B.refText(x.p) === B.refText(p))) cands.push({ p, why: '노트에 인용한 구절' });
    });
    let pick = cands.length ? 0 : -1;
    modal(`<div class="modal">
      <h3>오늘 본문을 정하고 마칠까요?</h3>
      <p class="desc">본문을 정해 두면 나중에 같은 본문 노트를 찾을 수 있어요.</p>
      <div class="opts">${cands.slice(0, 3).map((c, i) => `<button class="opt ${i === pick ? 'on' : ''}" data-i="${i}"><span class="radio"></span><span><b>${esc(B.refText(c.p))}</b><small>${c.why}</small></span></button>`).join('')}</div>
      <button class="link" data-a="manual">다른 구절 직접 고르기</button>
      <div class="modal-actions"><button class="btn btn-secondary" data-a="skip">본문 없이 저장</button><button class="btn btn-primary" data-a="ok" ${pick < 0 ? 'disabled' : ''}>이 본문으로 저장</button></div>
    </div>`, (d, close) => {
      d.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => {
        pick = +b.dataset.i;
        d.querySelectorAll('[data-i]').forEach((x) => x.classList.toggle('on', x === b));
        d.querySelector('[data-a="ok"]').disabled = false;
      }));
      d.querySelector('[data-a="manual"]').addEventListener('click', () => {
        close();
        if (!ns.leftOpen) app.querySelector('[data-act="side"]').click();
        toast('왼쪽에서 구절을 고른 뒤 "본문으로 넣기"를 눌러 주세요', 3200);
      });
      d.querySelector('[data-a="skip"]').addEventListener('click', () => { close(); finish(); });
      d.querySelector('[data-a="ok"]').addEventListener('click', async () => { close(); await setPassage(cands[pick].p, true); finish(); });
    });
  }

  cleanup = () => { releaseWake(); clearInterval(timer); ns.paper?.destroy(); clearTimeout(savedT); tbRO.disconnect(); ns.offInk?.(); document.removeEventListener('pointerdown', closeMenusOutside, true); window.removeEventListener('pointerup', tbRelease, true); window.removeEventListener('pointercancel', tbRelease, true); document.removeEventListener('pointerdown', tbOutside, true); clearTimeout(tbTimer); };

  renderTabs();
  renderInfo();
  await mountPaper();
  if (openOld) openTab(openOld);
}

// =========================================================
// 시작
// =========================================================
async function main() {
  applyTheme();
  const t0 = Date.now();
  await Promise.all([B.loadIndex(), S.loadNotes?.()]); // ?. : 캐시 때문에 store.js만 옛것이어도 앱이 멈추지 않게 // 노트는 기기의 큰 저장소(IndexedDB)에서 읽은 뒤 홈을 한 번에 그려요 (12/6)
  // 저장이 안 되면 한 번만 알려요 (12/6 민정님: 로그인 안 한 사람은 쓴 내용이 사라질 수 있어요)
  let saveWarned = false;
  if (S.saveHooks) S.saveHooks.failed = () => {
    C.pushNow?.().catch?.(() => {}); // 기기에 못 적었으면 서버에라도 바로 (로그인했을 때, 12/6)
    if (saveWarned) return;
    saveWarned = true;
    track('note_save_failed');
    if (C.currentUser()) toast(`기기에 저장하지 못했어요. ${C.isNativeApp() ? 'iPad' : '기기'} 저장 공간을 확인해 주세요`, 4000);
    else toastAction('저장하지 못했어요. 로그인하면 안전하게 보관돼요', '로그인', () => openLogin(), 6000);
  };
  S.initReading(B.books()); // 읽기 기록 (성경 탭 "다 읽었어요")
  C.ui.toast = toast;
  C.ui.askConsent = askConsentAfterLogin;
  // 홈은 서버 맞추기가 다 끝난 뒤 한 번만 다시 그려요 (12/6 민정님: 켜자마자 최근 노트가 몇 초 동안 계속 바뀌다가 마지막에 제 순서로)
  let homeDirty = false, homeT = 0;
  const redrawHome = () => {
    clearTimeout(homeT);
    homeT = setTimeout(() => { if (!homeDirty || C.pullState() || C.syncStatus().status === 'syncing') return; /* 서버 맞추기가 다 끝난 뒤 한 번 (12/6) */ homeDirty = false; if (curScreen === 'home' && !overlay.querySelector('.dim')) go('home'); }, 150);
  };
  C.on((what) => {
    if (curScreen === 'webblock' && (what === 'user' || what === 'notes')) WebBlockScreen();
    if ((what === 'notes' || what === 'user' || what === 'bible') && curScreen === 'home') { homeDirty = true; redrawHome(); }
    if (what === 'pull' && curScreen === 'home' && !updatePullLine()) { homeDirty = true; if (C.pullState()) setTimeout(() => { if (curScreen === 'home' && !updatePullLine() && !overlay.querySelector('.dim')) go('home'); }, 0); else redrawHome(); } // 알림 안에서 바로 다시 그리지 않아요 (12/11)
    if (what === 'status' && homeDirty) redrawHome();
    if (what === 'bible' && curScreen === 'bible' && !overlay.querySelector('.dim') && !app.querySelector('.bt-v.sel')) go('bible'); // 다른 기기에서 읽은 기록이 들어오면
  });
  C.restoreOwnerFast(); // 지난번 로그인한 계정 노트를 홈에 바로 (서버 확인은 뒤에서)
  // 처음 켠 사람(쓴 노트가 없고 안내를 안 본 사람)에게만 온보딩 (11/26)
  if (!S.settings.onboarded && !S.allNotes().length && !C.currentUser()) go('onboarding'); else go('home');
  C.init().catch((e) => console.warn('[cloud] init', e));
  if (window.__trackMsg) setTimeout(() => toast(window.__trackMsg), 600);
  const wait = Math.max(0, 900 - (Date.now() - t0));
  setTimeout(() => document.getElementById('splash').classList.add('hide'), wait);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
main();

// 앱 최소 빌드 안내 (12/5, 기준은 js/config.js). 웹이면 늘 통과. 빌드 번호를 못 알려 주는 아주 옛 앱(~55)은 0으로 봐요
const UPDATE_MSG = '새 버전이 나왔어요. TestFlight에서 업데이트해 주세요.';
const appBuild = () => {
  if (!C.isNativeApp() && !window.__lumenibForceApp) return Infinity;
  const m = /\((\d+)\)/.exec(window.__lumenibVersion || '');
  return m ? +m[1] : 0;
};
const updateNotice = () => toast(UPDATE_MSG, 4000);
function appCan(feature) {
  const need = FEATURE_MIN_BUILD[feature];
  if (!need || appBuild() >= need) return true;
  updateNotice(); track('app_update_needed_' + feature);
  return false;
}
let updateShown = false;
// 새 빌드를 받을 수 있는 기기인지 (12/9: iPad 7처럼 iPadOS 27을 못 받는 기기는 132를 설치할 수 없어서 안내를 안 띄워요)
// 앱 71부터는 iPadOS 27 이상에서만 설치돼요(최소 지원 버전) → 71 이상이면 이미 27 이상. 그보다 옛 앱은 앱이 알려 준 iPadOS 버전으로(없으면 모름 = 안 띄움)
const APP_MIN_OS = 27, APP_OS_SINCE = 71;
function canGetNewBuild() {
  if (appBuild() >= APP_OS_SINCE) return true;
  const m = /iPadOS (\d+)/.exec(window.__lumenibDevice || '');
  return !!m && +m[1] >= APP_MIN_OS;
}
function checkMinBuild(min = MIN_APP_BUILD) {
  if (updateShown || appBuild() >= min || !canGetNewBuild()) return false;
  updateShown = true; // 켤 때 한 번만
  setTimeout(updateNotice, 600); track('app_update_notice');
  return true;
}
checkMinBuild();
window.__lumenibUpdate = { appBuild, appCan, checkMinBuild, reset: () => { updateShown = false; }, MSG: UPDATE_MSG }; // 회귀 점검용

function hexToHsv(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round((h * 60 + 360) % 360), mx ? d / mx : 0, mx];
}
function hsvToHex(h, s, v) {
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return '#' + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}
