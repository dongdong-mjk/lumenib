// 손글씨 노트 종이: 펜 · 형광펜 · 지우개 · 올가미
// 좌표는 종이 기준 논리 단위(폭 726)로 저장하고, 화면 크기에 맞춰 늘리고 줄여요.
import { esc, toast } from './util.js';
import { refText, trName, trOf, continues, groupText } from './bible.js';
// 본문 · 인용 제목 뒤 역본 (12/8 피그마 Passage Block: 12/16 Regular text/tertiary, 6 띄움, 늘 보여요)
const trTag = (p) => `<span class="pb-tr">${esc(trName(trOf(p)))}</span>`;
// 본문·인용 제목 옆 역본 단추 (12/8 피그마 '역본 버튼'): 글자는 종이에 그린 이름이 보이고, 단추는 그 위에 겹쳐 ⌄만 더해요
// 화살표는 피그마 아이콘(chevronBottomThick · chevronRightThick 12) 그대로 (12/8 3차)
const TR_CHEV = '<svg width="12" height="12" viewBox="0 0 12 12" fill="#6B6B6B" aria-hidden="true"><path d="M5.54 8.71c.25.25.67.25.92 0l4-4a.65.65 0 0 0-.92-.92L6 7.33 2.46 3.79a.65.65 0 0 0-.92.92l4 4Z"/></svg>';
const CHEV_R12 = '<svg width="12" height="12" viewBox="0 0 12 12" fill="#6B6B6B" aria-hidden="true"><path d="M3.79 1.54a.65.65 0 0 1 .92 0l4 4c.25.25.25.67 0 .92l-4 4a.65.65 0 0 1-.92-.92L7.33 6 3.79 2.46a.65.65 0 0 1 0-.92Z"/></svg>';
// 인용 상자 가장 좁은 폭 (12/8 3차): 제목 · 화살표 · 역본 단추 · 오른쪽 아이콘이 한 줄에 다 들어가는 만큼, 적어도 280
const citeMinW = (el) => { const lab = el?.querySelector('h5 .pb-tr'); return Math.max(280, lab ? Math.ceil(lab.offsetLeft + lab.offsetWidth + 2 + 12 + 6 + 56 + 12 + 2) : 280); };
const trBtnHTML = (p) => `<span class="pb-tr">${esc(trName(trOf(p)))}</span>${TR_CHEV}`;
import { settings } from './store.js';
import { getStroke, getStrokePoints } from './vendor/perfect-freehand.js';

export const PAGE_W = 726;
export const PAGE_H = 1027; // A4 비율
const LINE = 33.68; // 피그마 A4 줄 종이 간격
const MARGIN = 18.7;

// 피그마 Primitive pen/* 12색
export const PEN_PALETTE = ['#111111', '#5c5c5c', '#a3a3a3', '#004ce5', '#3e8ef7', '#1c9c6b', '#dc3333', '#f07a1a', '#e8b517', '#8b4fd9', '#d94f9a', '#7a5230'];
// 피그마 pen/highlighter-1~3 이 툴바 기본 3색
export const HL_PALETTE = ['#e8b517', '#1c9c6b', '#d94f9a', '#ffd84d', '#ff8fa3', '#8cbfff'];
// 툴바의 색 3칸 (고른 색을 바꿔 끼울 수 있어요)
if (!settings.penColors) settings.penColors = ['#111111', '#004ce5', '#dc3333'];
// 예전 기본 3색을 그대로 쓰던 사람은 피그마 색으로 바꿔요 (직접 고른 색은 그대로)
if (!settings.hlColors || settings.hlColors.join() === '#ffd84d,#ff8fa3,#8cbfff') settings.hlColors = ['#e8b517', '#1c9c6b', '#d94f9a'];
export const PEN_COLORS = settings.penColors;
export const HL_COLORS = settings.hlColors;
// 굵기 3칸 (굿노트처럼 고른 칸을 한 번 더 누르면 슬라이더로 바꿀 수 있어요). 칸마다 바꾼 값을 기억해요.
if (!Array.isArray(settings.penSizes) || settings.penSizes.length !== 3) settings.penSizes = [1.6, 2.6, 4];
if (!Array.isArray(settings.hlSizes) || settings.hlSizes.length !== 3) settings.hlSizes = [12, 18, 26];
export const PEN_SIZES = settings.penSizes;
export const HL_SIZES = settings.hlSizes;
export const SIZE_RANGE = { pen: [0.6, 10], hl: [4, 48], eraser: [4, 64] };
export const SIZE_DEFAULT = { pen: [1.6, 2.6, 4], hl: [12, 18, 26], eraser: [8, 18, 32] };
if (!Array.isArray(settings.eraserSizes) || settings.eraserSizes.length !== 3) settings.eraserSizes = [8, 18, 32];
export const ERASER_SIZES = settings.eraserSizes;
// 형광펜 진하기 (0.2 연하게 ~ 0.8 진하게). 새로 긋는 획부터 적용돼요.
export const HL_ALPHA_DEFAULT = 0.42;
if (typeof settings.hlAlpha !== 'number') settings.hlAlpha = HL_ALPHA_DEFAULT;
// 형광펜 손떨림 보정 (0 그대로 ~ 100 많이 다듬기). 새로 긋는 획부터 (11/23)
export const HL_STAB_DEFAULT = 60;
if (typeof settings.hlStab !== 'number') settings.hlStab = HL_STAB_DEFAULT;

// 펜 종류 (굿노트 참고). 기본은 필압 없는 볼펜.
// 예전 설정에서 필압을 켜 두었던 사람도 새 기본(볼펜)으로 시작해요.
export const PEN_STYLES = [
  { id: 'ball', name: '볼펜', desc: '누르는 힘과 상관없이 같은 굵기' },
  { id: 'fountain', name: '만년필', desc: '세게 누르면 굵게, 살살 쓰면 가늘게' },
  { id: 'brush', name: '붓펜', desc: '굵기 차이가 크고 끝이 붓처럼 가늘어져요' },
];
if (!PEN_STYLES.some((p) => p.id === settings.penStyle)) settings.penStyle = 'ball';
// 펜 종류마다 세부 설정 (굿노트 기본값처럼 50%). sharp = 팁 선명도, pressure = 필압 민감도, flat = 평평함(만년필 펜촉이 납작해서 방향 따라 굵기가 바뀜, 기본 0), stab = 손떨림 보정
export const PEN_OPT_DEFAULT = { sharp: 50, pressure: 50, flat: 0, stab: 50 };
if (!settings.penOpts) settings.penOpts = {};
for (const p of PEN_STYLES) settings.penOpts[p.id] = { ...PEN_OPT_DEFAULT, ...(settings.penOpts[p.id] || {}) };
// 어떤 설정이 어떤 펜에 쓰이는지 (굿노트: 볼펜은 끝 모양·필압 없음, 필압 조절은 만년필만)
export const PEN_OPT_FOR = { ball: ['stab'], fountain: ['sharp', 'pressure', 'flat', 'stab'], brush: ['sharp', 'stab'] };

export const tool = { type: 'pen', penColor: 0, penSize: 1, hlColor: 0, hlSize: 1, eraserSize: 1, eraserMode: 'stroke' };
// 마지막에 쓴 펜·형광펜·지우개 설정(색·굵기)은 앱을 다시 열어도 그대로 (12/12 민정님). 도구 자체는 노트에 들어올 때 늘 펜으로
const TOOL_KEY = 'lumenib.toolLast';
try {
  const t = JSON.parse(localStorage.getItem(TOOL_KEY) || 'null') || {};
  const ix = (v, arr) => (Number.isInteger(v) && v >= 0 && v < arr.length ? v : null);
  for (const [k, arr] of [['penColor', PEN_COLORS], ['penSize', PEN_SIZES], ['hlColor', HL_COLORS], ['hlSize', HL_SIZES], ['eraserSize', ERASER_SIZES]]) { const v = ix(t[k], arr); if (v != null) tool[k] = v; }
  if (t.eraserMode === 'stroke' || t.eraserMode === 'partial') tool.eraserMode = t.eraserMode;
} catch {}
export function saveTool() { try { const { type, ...rest } = tool; void type; localStorage.setItem(TOOL_KEY, JSON.stringify(rest)); } catch {} }

// iPadOS 26 이상의 웹 엔진인지 (iPad 앱은 주소창 정보(UA)가 맥처럼 나와서 OS 번호를 못 읽어요. 26에 새로 생긴 CSS 기능으로 가려요)
export const MODERN_WEBKIT = (() => { try { return CSS.supports('anchor-name: --a'); } catch { return false; } })();

// 메뉴를 여는 종이 위 단추 (12/12 민정님: 본문 편집을 눌렀다 떼면 한 번 깜빡임)
// 손을 떼는 순간 눌린 색(:active)이 먼저 빠지고, 메뉴가 열려 '열림' 색이 칠해지기까지 몇 화면(약 0.04초) 바탕이 비었어요.
// 눌린 색을 손 뗀 뒤 클릭이 올 때까지 붙잡아 둬요 (클릭이 안 오면 잠시 뒤 풀어요)
function holdPress(b) {
  b.setAttribute('data-press', '');
  const off = () => { document.removeEventListener('pointerup', up, true); document.removeEventListener('pointercancel', cancel, true); };
  const up = () => { off(); setTimeout(() => b.removeAttribute('data-press'), 400); };
  const cancel = () => { off(); b.removeAttribute('data-press'); };
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', cancel, true);
}

export class Paper {
  constructor(scrollEl, note, opts = {}) {
    this.scrollEl = scrollEl;
    this.note = note;
    toSheet(note); padTop(note); // 노트 위 여백을 늘리면 예전 노트 내용도 같이 내려요 (12/4). 통으로 한 장 (12/4 민정님): 예전 여러 장 노트는 열 때 긴 종이 한 장으로 이어 붙여요
    this.readonly = !!opts.readonly;
    // 아이패드 앱: 글씨는 앱이 처음부터 끝까지 그려요 (쓸 때와 뗄 때 똑같게, 11/24). 웹은 저장·지우개·올가미 계산만
    // iPadOS 18 이하(웹 엔진이 옛것)에서는 앱 글씨 판에 획이 안 보이고 사라졌어요 (12/1 테스터 제보, 26·27은 정상). 그 기기는 예전처럼 웹이 그려요
    this.nativeCanvas = this._nativeAtStart = !this.readonly && !!window.webkit?.messageHandlers?.lumenibCanvas && MODERN_WEBKIT; // 이 통로는 글씨 판을 가진 새 앱에만 있어요
    // 인용을 끌 때 같이 가는 글씨를 앱이 직접 옮기는 새 앱(11/25~). 옛 빌드는 웹이 따로 그린 판으로 옮겨요
    this.nativeSelX = this.nativeCanvas && !!window.webkit?.messageHandlers?.lumenibSelXform; // 고른 글씨를 앱 판 안에서 옮겨요 (새 빌드)
    this.nativeLasso = this.nativeCanvas && !!window.webkit?.messageHandlers?.lumenibLasso; // 올가미 메뉴를 앱이 글씨 판 위에 그려요 (새 빌드)
    this.nativeCarry = this.nativeCanvas && !!window.webkit?.messageHandlers?.lumenibCarry;
    // 두 손가락 확대 동안 종이(웹 화면)까지 앱이 직접 키우는 새 앱(11/25~). 웹이 키우면 한두 화면 늦게 따라왔어요
    this.nativeZoom = this.nativeCanvas && !!window.webkit?.messageHandlers?.lumenibPinch;
    this.onChange = opts.onChange || (() => {});
    this.onPassageEdit = opts.onPassageEdit; // 본문 편집 단추 (12/3 피그마 T4.노트 쓰기-본문 바꾸기)
    this.onBlockTr = opts.onBlockTr; // 본문·인용 제목 옆 역본 단추 (12/8)
    this.onCiteOpen = opts.onCiteOpen; // 인용 제목을 누르면 왼쪽 성경을 그 구절로 (12/3 피그마 T5.인용구 누르면 이동)
    this.onHistory = opts.onHistory || (() => {});
    this.onLayout = opts.onLayout;
    this.onPassageOpen = opts.onPassageOpen;
    this.fingerDraw = !!opts.fingerDraw;
    this.undoStack = [];
    this.redoStack = [];
    this.selection = null;
    this.pagesEl = document.createElement('div');
    this.pagesEl.className = 'pages';
    scrollEl.innerHTML = '';
    scrollEl.appendChild(this.pagesEl);
    scrollEl.className = 'paper-scroll' + (this.fingerDraw && !this.readonly ? ' finger' : '');
    this._ro = new ResizeObserver(() => {
      // 패널 접기·펴기 애니메이션 중에는 종이를 매 프레임 다시 그리지 않고 크기만 늘리고 줄여요 (끊김 방지). 끝나면 한 번만 다시 그려요
      if (this._animW0) {
        // 종이 가운데가 보이는 칸 가운데에 오도록 옮기면서 크기를 바꿔요 (열 때 오른쪽으로 밀렸다 줄어들던 것)
        const pe = this.pagesEl, se = this.scrollEl;
        pe.style.transform = 'none';
        const r = pe.getBoundingClientRect(), sr = se.getBoundingClientRect();
        const dx = (sr.left + se.clientWidth / 2) - (r.left + r.width / 2);
        pe.style.transform = `translateX(${dx}px) scale(${this.targetWidth() / this._animW0})`;
        return;
      }
      cancelAnimationFrame(this._raf); this._raf = requestAnimationFrame(() => this.layout());
    });
    this._ro.observe(scrollEl);
    // Apple Pencil로 쓸 때 화면이 같이 스크롤되지 않게 (손가락 스크롤은 그대로)
    // 손가락 필기를 켜면: 한 손가락 = 쓰기, 두 손가락 = 스크롤
    // 두 손가락 = 확대·축소 (+ 손가락 필기 모드에서는 이동도)
    this._cancels = [];
    this.zoom = 1;
    // 인용 옮기기·너비 조절 중에 손가락이 하나 더 닿으면(두 손가락 확대·축소) 인용은 제자리로 돌려요 (12/10 민정님)
    this._citeAborts = new Set();
    this._citePinch = (e) => { if (e.touches.length >= 2 && this._citeAborts.size) for (const f of [...this._citeAborts]) f(); };
    scrollEl.addEventListener('touchstart', this._citePinch, { capture: true, passive: true });
    this._touchBlock = (e) => {
      // 버튼(올가미 메뉴, 인용 빼기 등)은 펜슬로 눌러도 클릭이 되게 막지 않아요
      if (e.target.closest && e.target.closest('button, .lasso-menu, .cite-ui, input, a')) return;
      const stylus = [...e.touches].some((t) => t.touchType === 'stylus');
      if (stylus) {
        if (e.type === 'touchstart') this.pencilLanded();
        // 펜슬이 닿으면 방금 손바닥이 만든 '두 손가락 탭'은 되돌리기가 아니에요
        this._lastPencil = performance.now();
        if (this._tap2) this._tap2.ok = false;
        clearTimeout(this._tap2Timer);
        if (!this.readonly) e.preventDefault();
        return;
      }
      // 두 손가락 탭 = 되돌리기 (짧게 톡, 거의 안 움직였을 때만)
      if (e.type === 'touchstart') {
        // 손바닥은 닿는 면이 넓어요(반지름이 큼). 그런 접촉이나 펜슬을 쓰던 직후의 탭은 되돌리기로 안 봐요
        const palm = [...e.touches].some((t) => (t.radiusX || 0) > 40 || (t.radiusY || 0) > 40);
        if (e.touches.length === 2 && !this._tap2) this._tap2 = { t: performance.now(), pts: [...e.touches].map((t) => [t.identifier, t.clientX, t.clientY]), ok: !palm && performance.now() - (this._lastPencil || 0) > 800 };
        else if (this._tap2 && palm) this._tap2.ok = false;
        else if (e.touches.length > 2 && this._tap2) this._tap2.ok = false;
      } else if (this._tap2 && this._tap2.ok) {
        for (const t of e.touches) {
          const o = this._tap2.pts.find((q) => q[0] === t.identifier);
          if (o && Math.hypot(t.clientX - o[1], t.clientY - o[2]) > 12) this._tap2.ok = false;
        }
      }
      if (e.touches.length >= 2) {
        e.preventDefault();
        if (this._pinchHold) return; // 펜슬을 대는 동안 닿아 있던 손(손바닥)은, 다 뗄 때까지 확대·이동하지 않아요
        const [a, b] = e.touches;
        const cx = (a.clientX + b.clientX) / 2, cy = (a.clientY + b.clientY) / 2;
        const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (!this._pan) { this.startPinch(cx, cy, dist); this._cancels.forEach((f) => f()); }
        else this.movePinch(cx, cy, dist);
      }
    };
    this._touchEnd = (e) => {
      if (![...e.touches].some((t) => t.touchType !== 'stylus')) this._pinchHold = false; // 손가락이 다 떨어지면 다시 두 손가락 확대 가능
      if (e.touches.length < 2 && this._pan) this.endPinch();
      if (e.touches.length === 0 && this._tap2) {
        const tp = this._tap2; this._tap2 = null;
        if (tp.ok && performance.now() - tp.t < 350 && !this.readonly) {
          // 손바닥을 대고 곧바로 펜슬을 대는 경우가 있어서, 잠깐 기다렸다가 펜슬이 안 오면 되돌려요
          clearTimeout(this._tap2Timer);
          this._tap2Timer = setTimeout(() => {
            if (performance.now() - (this._lastPencil || 0) < 600) return;
            if (this.undoStack.length) { this.undo(); toast('되돌렸어요'); } else toast('되돌릴 게 없어요');
          }, 220);
        }
      }
    };
    this._onScroll = () => {
      this.bgWinCheck();
      if (this.pages?.[0]?.tiles?.some((q) => q.dirty)) this.flushPages(); // 아직 안 그린 조각이 보이면 바로 그려요
      // 스크롤 막대는 안 그려요 (12/11 민정님: 확대·축소·이동할 때 막대가 안 보이게)
      if (this.lassoMenu) this.positionLassoMenu(); // 선택 메뉴는 스크롤과 같이 바로 (화면 밖으로 밀려나지 않게)
    };
    scrollEl.addEventListener('scroll', this._onScroll, { passive: true });
    scrollEl.addEventListener('touchstart', this._touchBlock, { passive: false });
    scrollEl.addEventListener('touchmove', this._touchBlock, { passive: false });
    scrollEl.addEventListener('touchend', this._touchEnd);
    scrollEl.addEventListener('touchcancel', this._touchEnd);
  }

  destroy() {
    this._bounceStop?.(); this._bounceDone = this._bounceStop = null;
    try { this.hideLassoMenu(); } catch {} // 고른 채로 노트를 나가면 앱이 그린 올가미 메뉴가 홈 화면에 남았어요 (12/12)
    if (this.nativeCanvas) window.webkit.messageHandlers.lumenibCanvas.postMessage({ action: 'noteClear' });
    this._ro.disconnect();
    cancelAnimationFrame(this._flushRaf);
    this.scrollEl.removeEventListener('touchstart', this._touchBlock);
    this.scrollEl.removeEventListener('touchstart', this._citePinch, { capture: true });
    this.scrollEl.removeEventListener('scroll', this._onScroll);
    this._bars?.v.remove(); this._bars?.h.remove();
    this.scrollEl.removeEventListener('touchmove', this._touchBlock);
    this.scrollEl.removeEventListener('touchend', this._touchEnd);
    this.scrollEl.removeEventListener('touchcancel', this._touchEnd);
  }

  // 펜슬이 종이에 닿은 순간 (12/11 민정님: 쓰려고 하면 종이가 계속 움직이거나 확대·축소됐어요)
  // - 확대 끝에서 돌아오는 중(고무줄)이면 그 자리에서 바로 끝내요
  // - 두 손가락 확대·이동이 진행 중이면 그건 펜슬을 쥔 손(손바닥)이 만든 거예요. 펜슬과 두 손가락을 같이 쓸 수는 없으니, 시작 전 모습으로 되돌려요
  pencilLanded() {
    this._bounceDone?.();
    this._pinchHold = true;
    const p = this._pan;
    if (!p) return;
    this._pan = null;
    p.lx = p.cx; p.ly = p.cy;
    this.applyPinch(p, 1);
    this.finishPinch(p);
  }
  // ---------- 확대 · 축소 ----------
  // 손가락을 움직이는 동안은 CSS로만 키웠다가, 손을 떼면 그 배율로 다시 선명하게 그려요
  // 최대 배율: 앱이 글씨를 그리면(벡터라 크게 키워도 선명) 6배, 웹만이면 3배 (웹 캔버스는 크게 키우면 흐려져요)
  maxZoom() { return this._nativeAtStart ? 6 : 3; }
  // 최대·최소를 넘겨 벌리면 끈끈하게 조금 더 커졌다가(고무줄), 손을 떼면 부드럽게 돌아와요 (12/9 굿노트처럼)
  rubberZoom(Z) {
    const M = this.maxZoom();
    if (Z > M) return M * Math.pow(Z / M, 0.35);
    if (Z < 1) return Math.pow(Z, 0.35);
    return Z;
  }
  startPinch(cx, cy, dist) {
    this._bounceDone?.(); // 돌아오는 중에 다시 잡으면 그 자리에서 끝내고 새로 시작
    const r = this.scrollEl.getBoundingClientRect();
    this._pan = { cx, cy, dist, ox: cx - r.left, oy: cy - r.top, z: 1, sl: this.scrollEl.scrollLeft, st: this.scrollEl.scrollTop };
    if (this.nativeZoom) return; // 앱이 종이 칸째로 키워요
    this.pagesEl.style.willChange = 'transform'; // 확대하는 동안만 그림처럼 (끝나면 글자를 다시 선명하게)
    const pr = this.pagesEl.getBoundingClientRect();
    this.pagesEl.style.transformOrigin = `${cx - pr.left}px ${cy - pr.top}px`;
  }
  movePinch(cx, cy, dist) {
    const p = this._pan;
    p.lx = cx; p.ly = cy;
    this.applyPinch(p, this.rubberZoom(this.zoom * dist / p.dist) / this.zoom);
  }
  applyPinch(p, z) {
    const cx = p.lx ?? p.cx, cy = p.ly ?? p.cy;
    p.z = z;
    // 오므리는 동안(시작 때보다 작아질 때)은 웹이 직접 줄여요 (12/12 민정님: 축소하는 도중 본문·인용·줄이 안 보이는 곳이 있음).
    // 앱이 종이 칸을 사진처럼 줄이면, 웹이 그려 둔 '보이던 부분' 밖은 비어 있어서 화면 안으로 들어오면 빈 곳이 돼요.
    // 웹이 줄이면 들어오는 곳을 웹이 새로 그려요. 키우는 동안은 그대로 앱이 (빠르게) 키워요. 배율 1에서 두 방식이 같아서 바꿔 탈 때 튀지 않아요
    const css = !this.nativeZoom || (z < 1 && !!window.__lumenibPinch2);
    p.css = this.nativeZoom && css;
    if (css) {
      if (this.nativeZoom && !p.origin) {
        p.origin = true; // will-change는 안 붙여요: 붙이면 웹킷이 종이를 따로 층으로 올려 앱 글씨 판을 덮어요 (12/12 시뮬레이터)
        const pr = this.pagesEl.getBoundingClientRect();
        this.pagesEl.style.transformOrigin = `${p.cx - pr.left}px ${p.cy - pr.top}px`;
        this.pinchBgLo(p);
      }
      this.pagesEl.style.transform = `translate(${cx - p.cx}px, ${cy - p.cy}px) scale(${z})`;
    } else if (p.origin) this.pagesEl.style.transform = '';
    if (this.nativeCanvas) {
      // 앱 글씨 판도 같은 변환으로 (기준점 = 종이 묶음 안 기준점, 종이 스크롤 안쪽 좌표)
      if (!p.org) { const pr = this.pagesEl.getBoundingClientRect(), sr = this.scrollEl.getBoundingClientRect(); p.org = [pr.left - sr.left + this.scrollEl.scrollLeft + (p.cx - pr.left), pr.top - sr.top + this.scrollEl.scrollTop + (p.cy - pr.top)]; }
      const t = [p.org[0], p.org[1], cx - p.cx, cy - p.cy, z];
      if (p.css) {
        // 웹이 종이를 줄일 땐 웹 화면이 그 모습을 실제로 내보낸 다음 화면에 앱 글씨 판을 같은 변환으로 (12/12 민정님: 축소 중 본문·인용과 글씨가 따로 움직임).
        // 바로 보내면 앱 판이 먼저 움직이고 웹 종이는 한두 화면 늦게 따라와서 어긋나 보였어요 (시뮬레이터 영상: 웹이 2화면 늦음)
        const seq = p.seq = (p.seq || 0) + 1;
        p.pend = t;
        const send = () => { if (p.done || (p.sent || 0) >= seq) return; p.sent = seq; if (seq === p.seq) p.pend = null; this.nativePinch(t, true); };
        const inRaf = p.inRaf; // 돌아가는 움직임(화면 갱신 안)에서 부른 건 한 화면만 기다려요
        requestAnimationFrame(() => (inRaf ? send() : requestAnimationFrame(send)));
      } else {
        p.seq = (p.seq || 0) + 1; p.sent = p.seq; p.pend = null; // 앱이 종이 칸째로 줄일 땐 바로 (웹·글씨가 한 층이라 늦을 일이 없어요)
        this.nativePinch(t, false);
      }
    }
  }
  endPinch() {
    const p = this._pan; this._pan = null;
    if (!p) return;
    const z0 = this.zoom, want = Math.min(this.maxZoom(), Math.max(1, z0 * p.z)) / z0;
    // 손 뗀 자리가 새 배율에서 스크롤할 수 없는 곳(종이 끝 밖)이면, 내려앉을 때 종이가 그 범위 안으로 한 번에 튀었어요 (12/12 민정님: 축소하면 화면이 튐).
    // 배율처럼 자리도 짧게 움직여 범위 안에서 내려앉아요
    const lx0 = p.lx ?? p.cx, ly0 = p.ly ?? p.cy, [ex, ey] = this.landShift(p, z0 * want);
    if (Math.abs(want - p.z) < 0.003 && Math.abs(ex) < 0.5 && Math.abs(ey) < 0.5) return this.finishPinch(p);
    // 고무줄 구간이면 손 뗀 모습에서 한계 배율까지 짧게 줄어들며 돌아와요 (끝나면 그 배율로 다시 선명하게)
    const from = p.z, t0 = performance.now(), dur = 240;
    let raf = 0;
    const done = () => { cancelAnimationFrame(raf); this._bounceDone = this._bounceStop = null; p.lx = lx0 + ex; p.ly = ly0 + ey; this.applyPinch(p, want); this.finishPinch(p); };
    this._bounceDone = done; this._bounceStop = () => cancelAnimationFrame(raf);
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / dur);
      if (k >= 1) return done();
      const e = 1 - Math.pow(1 - k, 3);
      p.lx = lx0 + ex * e; p.ly = ly0 + ey * e;
      p.inRaf = true; this.applyPinch(p, from + (want - from) * e); p.inRaf = false;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    setTimeout(() => { if (this._bounceDone === done) done(); }, dur + 150); // 화면 그리기가 멈춰 있어도(가려진 창) 꼭 끝나게
  }
  // 배율 z1로 내려앉을 때 스크롤 범위에 막혀 종이가 움직일 만큼 (화면 px, 손가락 이동 쪽 부호). finishPinch와 같은 계산을 미리 해요
  landShift(p, z1) {
    const el = this.scrollEl, z0 = this.zoom, cw = el.clientWidth, ch = el.clientHeight;
    const cs = getComputedStyle(el), pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0, pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
    const w1 = Math.round(Math.max(320, Math.min(cw - 40, 1100)) * z1);
    const ol1 = pl + Math.max(0, (cw - pl - pr - w1) / 2), ot1 = this.pagesEl.offsetTop;
    const h1 = this.pagesEl.offsetHeight * z1 / z0;
    const maxX = z1 > 1.001 ? Math.max(0, pl + w1 + pr - cw) : 0, maxY = Math.max(0, pt + h1 + pb - ch);
    const offL = this.pagesEl.offsetLeft, offT = this.pagesEl.offsetTop;
    const contentX = (p.sl + p.ox - offL) / z0, contentY = (p.st + p.oy - offT) / z0;
    const dx = (p.lx ?? p.cx) - p.cx, dy = (p.ly ?? p.cy) - p.cy;
    const sx = contentX * z1 + ol1 - p.ox - dx, sy = contentY * z1 + ot1 - p.oy - dy;
    const cl = (v, m) => Math.max(0, Math.min(m, v));
    return [sx - cl(sx, maxX), sy - cl(sy, maxY)];
  }
  // 오므리는 동안(웹이 종이를 줄일 때) 화면에 새로 들어오는 곳의 종이 줄 (12/12 영상): 줄 캔버스는 화면 둘레만 선명하게 그려 둬서
  // 많이 줄이면 줄이 중간에서 끊겨 보였어요. 줄일 수 있는 만큼 넓은 곳을 낮은 화질로 한 장 더 밑에 깔고, 끝나면 치워요
  pinchBgLo(p) {
    const page = this.pages?.[0];
    if (!page || page._bgLo || !this.scale) return;
    const zMin = Math.max(0.05, 0.7 / this.zoom);
    const r = this.scrollEl.getBoundingClientRect(), pr = page.el.getBoundingClientRect();
    const cx = p.cx - pr.left, cy = p.cy - pr.top, H = page.el.offsetHeight, W = page._w || page.el.offsetWidth;
    const hw = Math.max(p.cx - r.left, r.right - p.cx) / zMin, hh = Math.max(p.cy - r.top, r.bottom - p.cy) / zMin;
    const x0 = Math.max(0, Math.floor(cx - hw)), x1 = Math.min(W, Math.ceil(cx + hw)), y0 = Math.max(0, Math.floor(cy - hh)), y1 = Math.min(H, Math.ceil(cy + hh));
    if (x1 - x0 < 1 || y1 - y0 < 1) return;
    const d = Math.min(Math.min(window.devicePixelRatio || 1, 2), Math.sqrt(BG_WIN_PX / ((x1 - x0) * (y1 - y0))));
    const c = document.createElement('canvas');
    c.className = 'bg bg-lo';
    c.width = Math.max(1, Math.round((x1 - x0) * d)); c.height = Math.max(1, Math.round((y1 - y0) * d));
    c.style.left = x0 + 'px'; c.style.top = y0 + 'px'; c.style.width = (x1 - x0) + 'px'; c.style.height = (y1 - y0) + 'px';
    const ctx = c.getContext('2d'), k = d * this.scale, sc = this.scale;
    const px = (v) => Math.round(v * k - x0 * d), py = (v) => Math.round((v * sc - y0) * d);
    const u0 = y0 / sc, u1 = y1 / sc, end = Math.min(u1, this.sheetH - 12);
    const from = (start, step) => (u0 <= start ? start : start + Math.ceil((u0 - start) / step) * step);
    const type = this.note.paper || 'lined';
    if (type === 'lined') {
      ctx.fillStyle = '#e4e4e4';
      const lw = Math.max(1, Math.round(d * 0.9)), ly = page.linesTop + LINE;
      for (let y = from(ly, LINE); y < end; y += LINE) ctx.fillRect(px(MARGIN), py(y), px(PAGE_W - MARGIN) - px(MARGIN), lw);
    } else if (type === 'grid') {
      ctx.fillStyle = '#e8e8e8';
      const lw = Math.max(1, Math.round(d * 0.8));
      for (let y = from(24, 24); y < u1; y += 24) ctx.fillRect(0, py(y), c.width, lw);
      for (let x = 24; x < PAGE_W; x += 24) ctx.fillRect(px(x), 0, lw, c.height);
    } else if (type === 'dot') {
      ctx.fillStyle = '#c4c4c4';
      const rr = Math.max(1, 1.1 * k);
      for (let y = from(24, 24); y < u1; y += 24) for (let x = 24; x < PAGE_W; x += 24) { ctx.beginPath(); ctx.arc(px(x), py(y), rr, 0, 7); ctx.fill(); }
    }
    page.el.insertBefore(c, page.el.firstChild); // 맨 밑: 선명한 줄 조각이 있는 곳은 그게 위에 보여요
    page._bgLo = c;
  }
  finishPinch(p) {
    const el = this.scrollEl;
    this.pagesEl.style.transform = ''; this.pagesEl.style.transformOrigin = ''; this.pagesEl.style.willChange = '';
    // 끝 소식도 이 확대가 마지막에 쓰던 방식으로: 웹이 줄이다 뗐는데 1로 보내면 앱이 글씨 판 변환을 바로 풀어서, 새 자리가 오기 전 몇 화면 동안 옛 배율 큰 글씨가 보였어요 (12/12 영상)
    p.done = true;
    if (p.pend) this.nativePinch(p.pend, p.css); // 아직 못 보낸 마지막 모습: 새 자리가 올 때까지 글씨 판이 이 모습으로 있어요
    this.nativePinch(null, p.css);
    const z0 = this.zoom, z1 = Math.min(this.maxZoom(), Math.max(1, z0 * p.z));
    // 손가락 가운데 있던 종이 위치가 그대로 그 자리에 오게
    const offL = this.pagesEl.offsetLeft, offT = this.pagesEl.offsetTop;
    const contentX = (p.sl + p.ox - offL) / z0, contentY = (p.st + p.oy - offT) / z0;
    const dx = (p.lx ?? p.cx) - p.cx, dy = (p.ly ?? p.cy) - p.cy;
    this.zoom = z1;
    el.classList.toggle('zoomed', z1 > 1.001);
    this.layout();
    el.scrollLeft = contentX * z1 + this.pagesEl.offsetLeft - p.ox - dx;
    el.scrollTop = contentY * z1 + this.pagesEl.offsetTop - p.oy - dy;
    const lo = this.pages?.[0]?._bgLo;
    if (lo) { lo.remove(); this.pages[0]._bgLo = null; lo.width = lo.height = 1; } // 새 배율 줄을 다 그린 뒤에 치워요 (같은 화면 갱신)
  }

  setFingerDraw(on) {
    this.fingerDraw = on;
    this.scrollEl.classList.toggle('finger', on && !this.readonly);
  }

  // ---------- 그리기 준비 ----------
  // 종이 종류만 바꿀 때: 페이지를 새로 만들지 않고 배경만 다시 그려요 (확대·스크롤 위치 그대로)
  setPaper(type) {
    this.note.paper = type;
    this.scrollEl.classList.remove('paper-lined', 'paper-grid', 'paper-dot', 'paper-blank');
    this.scrollEl.classList.add('paper-' + (type || 'lined'));
    this.redrawBackgrounds();
  }
  // 종이 줄만 다시 (그린 조각은 바로, 안 그린 조각은 보일 때)
  redrawBackgrounds() {
    const p = this.pages?.[0];
    if (!p) return;
    for (const t of p.tiles) { if (t.released) t.dirty = true; else this.drawBackground(p, t); }
  }

  async render() {
    const n = this.note;
    this.pagesEl.innerHTML = '';
    this.pages = [];
    this.scrollEl.classList.remove('paper-lined', 'paper-grid', 'paper-dot', 'paper-blank');
    this.scrollEl.classList.add('paper-' + (n.paper || 'lined'));
    this._cancels = [];
    this.buildPage(0);
    this.layout();
  }

  // 긴 종이 길이: 쓴 곳 끝 아래에 빈 조각(A4 한 장 높이)이 늘 하나 더 있어요 (무한 스크롤)
  wantTiles() {
    let b = -1;
    for (const q of this.note.pages[0].strokes) { const bx = strokeBox(q); if (bx[3] > b) b = bx[3]; }
    for (const c of this.note.citations) { const bx = this.citeBox(c); const y1 = bx ? bx[3] : c.y + 46 + (c.text?.length || 1) * 20; if (y1 > b) b = y1; }
    // 본문 칸 끝도 쓴 곳처럼 쳐요: 본문이 길면 쓰기 전에도 그 아래 빈 종이가 한 장 더 있어요 (12/5)
    const lt = this.pages?.[0]?.linesTop;
    if (this.note.passages?.length && lt > b) b = lt;
    if (b < 0) return 1;
    return Math.floor(b / PAGE_H) + 1 + (this.readonly || this.note.readonlySeed ? 0 : 1);
  }
  // 내용이 있는 조각 수 (PDF는 여기까지)
  usedTiles() {
    const ro = this.readonly || this.note.readonlySeed;
    const w = this.wantTiles();
    return Math.max(1, ro || w === 1 ? w : w - 1);
  }
  // 쓴 곳이 끝에 가까워지면 종이를 늘려요. 늘었으면 true
  growSheet() {
    const p = this.pages?.[0];
    if (!p) return false;
    const want = this.wantTiles();
    if (want <= p.tiles.length) return false;
    while (p.tiles.length < want) this.addTile(p);
    this.sizeSheet(p);
    this.flushPages();
    return true;
  }
  // 늘리고 줄이기 둘 다 (되돌리기처럼 끝 내용이 사라질 때)
  fitSheet() {
    const p = this.pages?.[0];
    if (!p) return;
    const want = this.wantTiles();
    if (want === p.tiles.length) return;
    while (p.tiles.length < want) this.addTile(p);
    while (p.tiles.length > want) { const t = p.tiles.pop(); for (const c of [t.bg, t.base, t.ink, t.live, t.hlLive]) c?.remove(); }
    this.sizeSheet(p);
    this.flushPages();
  }
  // 그림을 그리는 조각 하나 (A4 한 장 높이). 저장은 통으로 한 장이고, 조각은 화면에 칠하는 단위일 뿐이에요
  addTile(page) {
    const t = page.tiles.length;
    const mk = (cls) => { const c = document.createElement('canvas'); if (cls) c.className = cls; c.width = 1; c.height = 1; return c; };
    // base = 형광펜(곱하기로 본문 글자 밑에 깔린 것처럼), ink = 펜 글씨(그대로, 종이 줄이 비치지 않게), live = 쓰는 중
    const tile = { t, y0: t * PAGE_H, y1: (t + 1) * PAGE_H, bg: mk('bg'), base: mk(''), ink: mk('ink'), live: mk('live'), released: true, dirty: true, off: 0, hc: 0, pw: 1, ph: 1 };
    page.el.insertBefore(tile.bg, page.inner);
    page.el.insertBefore(tile.base, page.ui); page.el.insertBefore(tile.ink, page.ui); page.el.insertBefore(tile.live, page.ui);
    page.tiles.push(tile);
    if (this.scale) this.sizeTile(page, tile);
    return tile;
  }
  sizeSheet(page) {
    const n = page.tiles.length;
    this.sheetH = n * PAGE_H;
    page.inner.style.height = page.ui.style.height = this.sheetH + 'px';
    if (this.scale) page.el.style.height = Math.round(this.sheetH * this.scale) + 'px';
    if (this.nativeCanvas && this.scale) queueMicrotask(() => this.nativeLayout());
  }
  sizeTile(page, t) {
    const s = this.scale, top = Math.round(t.y0 * s), h = Math.round(t.y1 * s) - top, w = page._w;
    t.off = top; t.hc = h;
    t.pw = Math.round(w * page.dpr); t.ph = Math.round(h * page.dpr);
    for (const c of [t.bg, t.base, t.ink, t.live, t.hlLive]) { if (!c) continue; c.style.top = top + 'px'; c.style.width = w + 'px'; c.style.height = h + 'px'; c.width = 1; c.height = 1; }
    t.released = true; t.dirty = true;
  }

  buildPage(i) {
    const pageEl = document.createElement('div');
    pageEl.className = 'page';
    const inner = document.createElement('div');
    inner.className = 'page-inner';
    const ui = document.createElement('div');
    ui.className = 'page-ui';
    pageEl.appendChild(inner);
    pageEl.appendChild(ui);
    this.pagesEl.appendChild(pageEl);
    const page = { i, el: pageEl, inner, ui, tiles: [], linesTop: 10, dpr: 1 };
    this.pages[i] = page;
    if (i === 0) this.renderPassage(page);
    this.renderCitations(page);
    this.renderSeedInk(page);
    const n = this.wantTiles();
    for (let k = 0; k < n; k++) this.addTile(page);
    this.sizeSheet(page);
    if (!this.readonly) this.bindPointer(page);
    return page;
  }

  renderPassage(page) {
    page.inner.querySelector('.passage-block')?.remove();
    const n = this.note;
    const box = document.createElement('div');
    box.className = 'passage-block';
    if (!n.passages.length) {
      box.innerHTML = `<div class="passage-placeholder" data-drop="passage">왼쪽에서 구절을 고르면 본문으로 넣을 수 있어요</div>`;
    } else {
      box.innerHTML = passagesHTML(n.passages.map((p) => ({ p })));
    }
    page.inner.appendChild(box);
    const h = box.offsetHeight || 120;
    page.linesTop = Math.max(140.3 + PAPER_TOP - 11.2, PAPER_TOP + h + 9);
    // 본문마다 제목 줄: 제목(›)을 누르면 왼쪽 성경이 그 본문으로, 오른쪽 [본문 편집]은 메뉴 (12/4 피그마 A). 화면에서만 (종이 위 단추 층)
    page.ui.querySelectorAll('.pb-edit, .pb-ref, .pb-trb').forEach((e) => e.remove());
    box.querySelectorAll('h4[data-pi]').forEach((h4) => {
      const i = +h4.dataset.pi, cnt = +h4.dataset.pn || 1, p = n.passages[i];
      if (!p) return;
      const all = n.passages.slice(i, i + cnt);
      const ref = cnt > 1 ? groupText(all) : refText(p);
      const top = PAPER_TOP + h4.offsetTop; // 본문 칸은 종이 위에서 PAPER_TOP
      if (this.onPassageOpen) {
        const r = document.createElement('button');
        r.className = 'pb-ref';
        r.setAttribute('aria-label', `${ref} 성경에서 보기`);
        r.innerHTML = `<span>${esc(ref)}</span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>`;
        r.style.top = (top - 4) + 'px'; // 높이 32를 제목 줄(24) 가운데에
        r.addEventListener('pointerdown', (e) => e.stopPropagation());
        r.addEventListener('click', () => this.onPassageOpen(cnt > 1 ? { ...p, toCh: all[cnt - 1].ch, to: all[cnt - 1].to } : p));
        if (this.passageEditing) r.hidden = true;
        page.ui.appendChild(r);
      }
      if (!this.readonly && this.onPassageEdit) {
        const b = document.createElement('button');
        b.className = 'pb-edit';
        b.textContent = '본문 편집';
        b.dataset.i = i;
        b.style.top = (top + 12 - 18) + 'px'; // 제목 줄(16/24) 가운데에 (높이 36)
        b.addEventListener('pointerdown', (e) => { e.stopPropagation(); holdPress(b); });
        b.addEventListener('click', () => { this.onPassageEdit(i, b, cnt); b.removeAttribute('data-press'); });
        if (this.passageEditing) b.hidden = true;
        page.ui.appendChild(b);
      }
      // 역본 단추 (12/8 민정님): 누르면 개역한글 · KJV · WEB 메뉴. 고른 역본으로 이 본문만 바꿔요
      const lab = h4.querySelector('.pb-tr');
      if (!this.readonly && this.onBlockTr && lab) {
        const t = document.createElement('button');
        t.className = 'pb-trb';
        t.setAttribute('aria-label', `역본 ${trName(trOf(p))} 바꾸기`);
        t.innerHTML = trBtnHTML(p);
        t.style.left = (box.offsetLeft + lab.offsetLeft - 6) + 'px';
        t.style.top = (top - 4) + 'px';
        t.addEventListener('pointerdown', (e) => { e.stopPropagation(); holdPress(t); });
        t.addEventListener('click', () => { this.onBlockTr({ kind: 'passage', i, n: cnt }, t); t.removeAttribute('data-press'); });
        if (this.passageEditing) t.hidden = true;
        page.ui.appendChild(t);
      }
    });
  }
  // 새로 붙인 본문을 잠깐 강조 (12/4 피그마 D)
  flashPassage(i) {
    const v = this.pages[0]?.inner.querySelectorAll('.passage-block .passage-verses')[i];
    if (!v) return;
    v.classList.remove('pb-flash'); void v.offsetWidth; v.classList.add('pb-flash');
    setTimeout(() => v.classList.remove('pb-flash'), 2000);
  }

  // 본문 편집 중 (12/4 피그마 B·C): 종이 위 본문 칸 자리에 미리 보기를 그려요. 고치는 본문은 점선, 추가할 자리는 점선 칸. null이면 끝
  // st = { items: [{ p, dash } | { slot: true }] }
  passageEditor(st) {
    const page = this.pages[0];
    if (!page) return;
    page.ui.querySelector('.pb-editor')?.remove();
    const box = page.inner.querySelector('.passage-block');
    this.passageEditing = !!st;
    this.scrollEl.classList.toggle('pe-editing', !!st);
    page.ui.querySelectorAll('.pb-edit, .pb-ref, .pb-trb').forEach((e) => { e.hidden = !!st; });
    if (box) box.style.visibility = st ? 'hidden' : '';
    if (!st) { // 편집 끝: 노트를 편집 전 모양으로 (적용하면 이어서 setPassages가 새 본문 높이에 맞춰 옮겨요)
      const sh = this._peShift;
      this._peShift = null;
      if (sh) { this.peRestore(sh); this.peRedraw(sh.base); }
      return;
    }
    if (!this._peShift) { // 편집 시작 때 노트 모양을 기억해 두고, 미리 보기 높이가 바뀔 때마다 거기서부터 다시 계산해요
      this._peShift = {
        base: page.linesTop, cur: page.linesTop,
        pages: this.note.pages.map((p) => ({ ...p })),
        cites: this.note.citations.map((c) => [c, c.page, c.y]),
      };
    }
    const ed = document.createElement('div');
    ed.className = 'pb-editor';
    ed.innerHTML = passagesHTML(st.items);
    page.ui.appendChild(ed);
    this._peShift.ed = ed;
    // 미리 보기가 늘거나 줄면 아래 노트도 같이 내려가거나 올라와요
    this.peLinesTop(Math.max(140.3 + PAPER_TOP - 11.2, PAPER_TOP + (ed.offsetHeight || 120) + 9));
  }

  // 본문 편집 중 미리 보기: 기억해 둔 모양에서 다시 계산해요 (되돌리기 기록엔 안 남아요)
  peLinesTop(target) {
    const sh = this._peShift;
    if (!this.pages[0] || !sh || sh.cur === target) return;
    sh.cur = target;
    this.peRestore(sh);
    this.shiftBelow(sh.base, target - sh.base);
    this.peRedraw(target);
  }
  peRestore(sh) {
    this.note.pages = sh.pages.map((p) => ({ ...p }));
    for (const [c, pg, y] of sh.cites) { c.page = pg; c.y = y; }
  }
  // 미리 보기를 화면에 (긴 종이 전체를 다시 그리고 편집 칸을 다시 붙여요). target = 첫 장 줄 시작 (null이면 본문 그대로)
  peRedraw(target) {
    const ed = this._peShift?.ed;
    this.rerenderKeepScroll();
    const p0 = this.pages[0];
    if (ed) {
      p0.ui.appendChild(ed);
      const box = p0.inner.querySelector('.passage-block'); if (box) box.style.visibility = 'hidden';
    }
    if (target != null && p0.linesTop !== target) {
      p0.linesTop = target;
      this.markDirty(); // 줄은 긴 종이 한 장 기준이라 모든 조각을 다시
      this.flushPages();
    }
  }
  // 다시 그려도 보던 자리를 그대로
  rerenderKeepScroll() {
    const el = this.scrollEl, sl = el.scrollLeft, st = el.scrollTop;
    this.render();
    el.scrollLeft = sl; el.scrollTop = st;
    // 종이를 통째로 다시 깔면 웹킷이 종이 스크롤 층을 조금 뒤에 새로 만들어요. 그때 앱 글씨 판이 옛 층에 남아 글씨가 안 보였어요
    // (12/8 민정님: 본문 편집 중 노트가 사라져 보임. 지워진 게 아니라 안 보였던 것). 새 층이 생긴 뒤에 한 번 더 붙여요
    if (this.nativeCanvas) {
      const again = () => { if (this.scrollEl.isConnected) this.nativeLayout(); };
      requestAnimationFrame(() => requestAnimationFrame(again));
      clearTimeout(this._reattachT); this._reattachT = setTimeout(again, 250);
    }
  }

  // 연속 페이지 (12/4 민정님): 본문 높이가 d만큼 바뀌면, 본문 아래의 모든 내용(글씨·인용, 뒤 장까지)을 한 덩어리로 d만큼 옮겨요.
  // 글씨를 하나씩 따지지 않아서 인용 위에 쓴 글씨도 인용과 같이 움직여요. 장 경계를 넘으면 그 장으로 옮겨 담아요 (보기엔 이어진 한 장)
  // 첫 장에서 본문 자리(before - 30 위)에 걸친 글씨는 본문 위에 쓴 것이라 그대로 둬요
  shiftBelow(before, d) {
    if (!d) return;
    const cut = before - 30, pg = this.note.pages[0], cites = this.note.citations;
    const citeMoves = (c) => c.y > cut;
    const moveIds = new Set(cites.filter(citeMoves).map(citeId));
    this.note.pages[0] = { ...pg, strokes: pg.strokes.map((q) => {
      const mv = q.cg ? moveIds.has(q.cg) : strokeBox(q)[1] > cut;
      if (!mv) return q;
      const pts = q.pts.slice();
      for (let k = 1; k < pts.length; k += 3) pts[k] = Math.round((pts[k] + d) * 10) / 10;
      return { ...q, pts };
    }) };
    for (const c of cites) if (citeMoves(c)) c.y = Math.round(c.y + d);
  }

  // 블록 위에 쓴 글씨가 있나 (역본을 바꾸기 전에 확인, 12/8): 본문 i 칸 · 인용 상자와 겹치는 획
  blockHasInk(t) {
    const page = this.pages[0]; if (!page) return false;
    let y0, y1, x0 = 18.7, x1 = PAGE_W - 18.7;
    if (t.kind === 'cite') {
      if (this.strokesInCite(0, t.c).size) return true;
      const el = citeEls.get(t.c); if (!el) return false;
      y0 = t.c.y; y1 = t.c.y + el.offsetHeight; x0 = citeX(t.c); x1 = x0 + citeW(t.c);
    } else {
      const box = page.inner.querySelector('.passage-block'), h = box?.querySelector(`h4[data-pi="${t.i}"]`), v = box?.querySelectorAll('.passage-verses')[t.i + (t.n || 1) - 1];
      if (!h || !v) return false;
      y0 = PAPER_TOP + h.offsetTop; y1 = PAPER_TOP + v.offsetTop + v.offsetHeight;
    }
    return (this.note.pages[0]?.strokes || []).some((q) => { const b = strokeBox(q); return b[0] < x1 && b[2] > x0 && b[1] < y1 && b[3] > y0; });
  }
  // 본문 하나의 역본만 바꿔요 (되돌리기 가능, 본문 높이가 바뀐 만큼 아래 내용이 같이 움직여요)
  setPassageTr(i, tr, text) {
    const list = this.note.passages.map((p) => ({ ...p }));
    if (!list[i]) return;
    list[i] = { ...list[i], tr, text };
    this.setPassages(list);
  }
  // 묶음(장을 넘는 본문) 전체의 역본을 한 번에: texts[k] = i+k번째 본문의 구절
  setPassagesTr(i, tr, texts) {
    const list = this.note.passages.map((p) => ({ ...p }));
    texts.forEach((text, k) => { if (list[i + k]) list[i + k] = { ...list[i + k], tr, text }; });
    this.setPassages(list);
  }
  // 인용 하나의 역본만 바꿔요. 상자 높이가 바뀐 만큼 그 아래 글씨·인용이 같이 움직여요 (본문 바꾸기와 같은 방법)
  setCiteTr(c, tr, text) {
    this.pushHistory();
    const h0 = citeEls.get(c)?.offsetHeight || 0;
    c.tr = tr; c.text = text;
    const page = this.pages[0];
    this.renderCitations(page);
    const d = (citeEls.get(c)?.offsetHeight || 0) - h0;
    if (d) { this.shiftBelow(c.y + h0, d); this.rerenderKeepScroll(); }
    else this.drawPage(page);
    this.onChange({ structure: true });
    this.onHistory();
  }

  // 본문 바꾸기 끝: 여러 본문을 한 번에 바꿔요 (되돌리기 가능, 아래 내용은 높이가 바뀐 만큼 한 덩어리로 같이 움직여요)
  setPassages(list) {
    this.pushHistory();
    this.note.passages = list;
    this.renderPassageAndShift();
    this.onChange({ structure: true });
    this.onHistory();
    return false;
  }

  renderCitations(page) {
    page.inner.querySelectorAll('.cite-block').forEach((e) => e.remove());
    page.ui.querySelectorAll('.cite-ui, .cite-rs').forEach((e) => e.remove());
    // 겹치면 마지막에 만진 인용이 위로 (z가 클수록 위, 같으면 넣은 순서)
    this.note.citations.filter((c) => c.page === page.i).map((c, i) => [c, i]).sort((a, b) => (a[0].z || 0) - (b[0].z || 0) || a[1] - b[1]).forEach(([c]) => {
      const el = document.createElement('div');
      el.className = 'cite-block';
      el.style.top = c.y + 'px';
      if (c.w) { el.style.right = 'auto'; el.style.width = c.w + 'px'; } // 너비를 바꾼 인용 (세로는 내용만큼)
      if (c.x != null) el.style.left = c.x + 'px';
      citeEls.set(c, el);
      el.innerHTML = `<h5>${esc(refText(c))}${trTag(c)}</h5>${(c.text || []).map((v) => `<div class="row"><span class="vn">${String(v.n).split(':').pop()}</span><span>${esc(v.t)}</span></div>`).join('')}`;
      page.inner.appendChild(el);
      if (!this.readonly) this.addCiteHandle(page, c, el);
    });
    this.updateCiteCover(page);
  }
  // 연속 페이지 (12/4 민정님): 앞 장 끝에 걸친 인용이 이음새에서 잘리지 않게, 이 장 위쪽에 이어지는 부분을 똑같이 그려요 (보기만, 만지기는 원래 인용으로)


  // 인용을 맨 위로: 겹친 인용 중 마지막에 만진 것이 위에 보여요 (11/23)
  raiseCite(page, c) {
    const el0 = citeEls.get(c);
    if (el0?.isConnected && !el0.nextElementSibling?.classList.contains('cite-block') && [...el0.parentElement.children].filter((q) => q.classList.contains('cite-block')).at(-1) === el0) return; // 이미 맨 위
    this.tagCiteStrokes(page.i); // 순서를 바꾸기 전에 글씨 묶음부터 정해요
    const top = Math.max(0, ...this.note.citations.map((q) => q.z || 0));
    if ((c.z || 0) !== top || this.note.citations.some((q) => q !== c && q.page === c.page && (q.z || 0) === top)) c.z = top + 1;
    const el = citeEls.get(c);
    if (el?.isConnected) el.parentElement.appendChild(el);
    this.updateCiteCover(page);
    if (this.citeCoverBoxes(page).size) this.drawPage(page); // 위아래가 바뀌면 묶음 글씨 가림도 다시
  }
  // 끄는 인용 자리만큼 그 장의 글씨 판(펜·형광펜)에 구멍을 내요. 옮기는 인용 글씨는 따로 그린 판이라 그대로 보여요
  citeHole(d, tp, box) {
    for (const t of d.holeTiles || []) for (const cv of [t.ink, t.base]) cv.style.clipPath = '';
    d.holeTiles = null;
    if (this.nativeCanvas) window.webkit.messageHandlers.lumenibCanvas.postMessage(tp ? { action: 'noteHole', i: tp.i, box } : { action: 'noteHole' }); // 앱이 그리는 글씨 판에도 같은 구멍
    if (!tp) return;
    const k = this.scale, W = tp._w;
    d.holeTiles = [];
    for (const t of tp.tiles) {
      if (box[3] < t.y0 || box[1] > t.y1) continue;
      const [x0, y0, x1, y1] = [box[0] * k, box[1] * k - t.off, box[2] * k, box[3] * k - t.off];
      const path = `path(evenodd, 'M0 0H${W}V${t.hc}H0Z M${x0} ${y0}H${x1}V${y1}H${x0}Z')`;
      for (const cv of [t.ink, t.base]) cv.style.clipPath = path;
      d.holeTiles.push(t);
    }
  }
  // 인용마다 그 위를 덮고 있는 인용 상자들 (겹친 것만). 그 인용 묶음 글씨를 그릴 때 이 자리는 비워요
  citeCoverBoxes(page) {
    if (!page?.inner) return new Map();
    this.tagCiteStrokes(page.i); // 새 글씨 묶음 정하기 (다 정해져 있으면 바로 끝나요)
    if (page._coverCache) return page._coverCache;
    const out = new Map();
    page._coverCache = out; // 인용이 바뀔 때(updateCiteCover·renderCitations) 다시 재요
    const list = [...page.inner.querySelectorAll('.cite-block')].map((el) => this.note.citations.find((c) => citeEls.get(c) === el)).filter(Boolean);
    const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    list.forEach((c, i) => {
      const b = this.citeBox(c);
      if (!b) return;
      // 끄는 중인 인용은 빼요: 그 인용이 지금 가리는 자리는 따라다니는 구멍(citeHole)이 맡아요 (원래 자리에 가림이 남던 것, 11/25)
      const above = list.slice(i + 1).filter((q) => q !== this._coverSkip).map((q) => this.citeBox(q)).filter((q) => q && hit(q, b));
      if (above.length) out.set(citeId(c), above);
    });
    return out;
  }
  // 아이콘(옮기기·빼기·너비 조절)은 맨 위 층에 있어서, 위에 겹친 인용이 덮는 자리면 숨겨요
  updateCiteCover(page) {
    if (!page?.inner) return;
    page._coverCache = null;
    const els = [...page.inner.querySelectorAll('.cite-block')];
    const list = els.map((el) => this.note.citations.find((c) => citeEls.get(c) === el)).filter(Boolean);
    const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    list.forEach((c, i) => {
      const above = list.slice(i + 1).map((q) => this.citeBox(q)).filter(Boolean);
      const b = this.citeBox(c);
      if (!b) return;
      const r = b[2] - 5, icons = [r - 64, b[1] + 5, r, b[1] + 37], rsBox = [b[2] - 28, b[3] - 28, b[2], b[3]];
      citeUis.get(c)?.classList.toggle('covered', above.some((a) => hit(icons, a)));
      citeRs.get(c)?.classList.toggle('covered', above.some((a) => hit(rsBox, a)));
    });
  }

  // 인용 블록: 오른쪽 위 손잡이로 위아래 옮기기, ×로 빼기
  addCiteHandle(page, c, el) {
    const u = document.createElement('div');
    u.className = 'cite-ui';
    citeUis.set(c, u);
    u.style.top = c.y + 'px';
    u.style.right = (PAGE_W - citeX(c) - citeW(c) + 5) + 'px';
    u.innerHTML = `<button class="cite-ref" aria-label="${esc(refText(c))} 성경에서 보기"><span>${esc(refText(c))}</span>${CHEV_R12}</button><button class="cite-grip" aria-label="옮기기"><svg width="18" height="18" viewBox="0 0 24 24" fill="#555"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></button><button class="cite-x" aria-label="빼기"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
    page.ui.appendChild(u);
    // 제목 단추는 상자 왼쪽 위(제목 글자 자리)에: 손잡이 묶음 기준으로 왼쪽으로 (12/3)
    const refBtn = u.querySelector('.cite-ref');
    // 역본 단추 (12/8): 제목 옆 역본 이름 위에 겹쳐요
    let trBtn = null;
    if (this.onBlockTr) {
      trBtn = document.createElement('button');
      trBtn.className = 'cite-tr';
      trBtn.setAttribute('aria-label', `역본 ${trName(trOf(c))} 바꾸기`);
      trBtn.innerHTML = trBtnHTML(c);
      trBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      trBtn.addEventListener('click', () => this.onBlockTr({ kind: 'cite', c }, trBtn));
      u.appendChild(trBtn);
    }
    // 상자 왼쪽 = 손잡이 묶음 왼쪽 + (69 - 너비). 제목 줄(높이 32)은 테두리 1 + 안쪽 여백 12 아래
    const placeRef = () => {
      const x0 = 69 - citeW(c), h5 = el.querySelector('h5'), top = 1 + (h5?.offsetTop ?? 12) + 9 - 16; // 높이 32 단추를 제목 줄(18) 가운데에
      refBtn.style.left = (x0 + 5) + 'px'; refBtn.style.top = top + 'px'; // 글자는 상자 안 13에서 시작 (단추 왼쪽 여백 8)
      const lab = h5?.querySelector('.pb-tr');
      if (trBtn && lab) { trBtn.style.left = (x0 + 1 + lab.offsetLeft - 6) + 'px'; trBtn.style.top = top + 'px'; }
    };
    placeRef();
    refBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    refBtn.addEventListener('click', () => this.onCiteOpen?.(c));
    // 오른쪽 아래 손잡이로 인용 상자 너비 조절 (높이는 내용만큼 따라와요)
    const rs = document.createElement('div');
    rs.className = 'cite-rs';
    rs.setAttribute('aria-label', '너비 조절');
    const placeRs = () => { rs.style.top = (c.y + el.offsetHeight - 28) + 'px'; rs.style.left = (citeX(c) + citeW(c) - 28) + 'px'; };
    placeRs();
    requestAnimationFrame(placeRs);
    page.ui.appendChild(rs);
    citeRs.set(c, rs);
    let rz = null;
    rs.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      try { rs.setPointerCapture(e.pointerId); } catch {}
      rz = { x0: e.clientX, cx: e.clientX, w0: citeW(c), cw0: c.w, id: e.pointerId, cov: this.citeCoverBoxes(page).size };
      // 두 손가락 확대·축소가 시작되면 너비는 처음대로 (12/10)
      const r0 = rz; r0.abort = () => { if (rz !== r0) return; if (r0.raf) cancelAnimationFrame(r0.raf); r0.cx = r0.x0; rsApply(); rsEnd({ pointerId: r0.id }); }; this._citeAborts.add(r0.abort);
      this.raiseCite(page, c);
    });
    const rsApply = () => {
      rz.raf = 0;
      const w = Math.round(Math.max(citeMinW(el), Math.min(PAGE_W - 20 - citeX(c), rz.w0 + (rz.cx - rz.x0) / this.scale)));
      c.w = w >= PAGE_W - 41 && citeX(c) <= 20 ? undefined : w; // 끝까지 늘리면 원래대로(가로 전체)
      el.style.right = c.w ? 'auto' : ''; el.style.width = c.w ? c.w + 'px' : '';
      u.style.right = (PAGE_W - citeX(c) - citeW(c) + 5) + 'px';
      placeRef();
      placeRs();
      if (this.selection?.cites?.has(c)) this.refreshSelBox(); // 올가미로 고른 인용이면 선택 테두리도 같이 (11/23)
      this.updateCiteCover(page);
      // 아이콘 자리가 바뀌었으니 앱에 알려요: 흰 테두리 구멍이 손잡이를 따라와요 (12/4).
      // 바로 보내면 앱 구멍이 웹 아이콘보다 먼저/늦게 움직여 어긋나 보여서, 인용 옮기기(noteCarryMove)처럼 웹이 그리는 다음 프레임에 맞춰 보내요
      if (!rz?.lay) { const r0 = rz; if (r0) r0.lay = requestAnimationFrame(() => { r0.lay = 0; this.onLayout?.(); }); else this.onLayout?.(); }
    };
    rs.addEventListener('pointermove', (e) => {
      if (!rz || e.pointerId !== rz.id) return;
      rz.cx = e.clientX;
      // 너비 조절은 화면에 한 번 그릴 때마다 한 번만 (움직임마다 하면 버벅였어요, 11/23)
      if (!rz.raf) rz.raf = requestAnimationFrame(rsApply);
    });
    const rsEnd = (e) => {
      if (!rz || e.pointerId !== rz.id) return;
      this._citeAborts.delete(rz.abort);
      if (rz.raf) { cancelAnimationFrame(rz.raf); rsApply(); }
      if (rz.lay) { cancelAnimationFrame(rz.lay); rz.lay = 0; } this.onLayout?.(); // 마지막 자리는 바로
      // 되돌리기 기록은 이 인용 자리·너비만 (노트 전체를 글자로 바꿔 두면 누르는 순간 느렸어요)
      if (citeW(c) !== rz.w0) { this._push({ t: 'cite', ci: this.note.citations.indexOf(c), page: c.page, y: c.y, x: c.x, w: rz.cw0, hasW: true, strokes: {} }); this.onChange({}); this.onHistory(); if (this.citeCoverBoxes(page).size || rz.cov) this.drawPage(page); }
      rz = null;
    };
    rs.addEventListener('pointerup', rsEnd);
    rs.addEventListener('pointercancel', rsEnd);
    const grip = u.querySelector('.cite-grip');
    let d = null;
    grip.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      try { grip.setPointerCapture(e.pointerId); } catch {}
      if (this.nativeCanvas) { this.ghostCiteDrag(this.pages[c.page] || page, c, e, grip); return; }
      if (this.selection) this.clearSelection(); // 올가미 선택 중에 옮기기 아이콘을 쓰면 선택은 풀어요 (선택 테두리만 남아 있던 것, 11/23)
      this.raiseCite(page, c);
      // 인용 안에 쓴 밑줄·메모도 같이 옮겨요 (11/21). 원래 획은 되돌리기 기록에 두고, 새 획으로 바꿔 끼워 옮겨요
      const pg = this.note.pages[0], inside = this.strokesInCite(0, c), carry = [], preStrokes = pg.strokes.slice();
      if (inside.size) pg.strokes = pg.strokes.map((s) => {
        if (!inside.has(s)) return s;
        const cl = { ...s, pts: s.pts.slice() };
        carry.push({ s: cl, ys: s.pts.filter((_, i) => i % 3 === 1), xs: s.pts.filter((_, i) => i % 3 === 0) });
        return cl;
      });
      const pr = page.el.getBoundingClientRect();
      // 되돌리기용으로 노트 전체를 저장하면 누르는 순간이 느려서, 이 인용 자리와 그 장 획 목록만 기억해요
      const cov0 = this.citeCoverBoxes(page).size;
      if (cov0) { this._coverSkip = c; page._coverCache = null; if (!carry.length || this.nativeCarry) this.drawPage(page); } // 끄는 인용이 원래 자리에서 가리던 아래 글씨를 바로 보이게
      d = { cov0, id: e.pointerId, lastY: e.clientY, lastX: e.clientX, x0: e.clientX, cx: citeX(c), cy: c.y, grab: (e.clientY - pr.top) / this.scale - c.y, cur: page, page0: page.i, page0Ref: page, before: { [page.i]: preStrokes }, moved: false, carry };
      // 두 손가락 확대·축소가 시작되면(다른 손가락이 닿으면) 옮기던 인용은 제자리로 (12/10 민정님: 손가락 하나가 옮기기 아이콘 위면 인용도 같이 움직였어요)
      { const dd = d, xOrig = c.x; dd.abort = () => { if (d !== dd) return; c.y = dd.cy; c.x = xOrig; dd.moved = false; up(null); }; this._citeAborts.add(dd.abort); }
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', up, true);
      window.addEventListener('pointercancel', up, true);
      // 끄는 동안엔 앱 글씨 판의 '버튼 자리 구멍'을 비워요. 안 그러면 인용 아이콘 3개가 있던 자리만 글씨가 안 보였다가 놓으면 보였어요 (11/26)
      this.citeDragging = true; this.onLayout?.();
      if (carry.length && this.nativeCarry) {
        // 아이패드 앱: 앱이 그 글씨 층을 그대로 옮겨요. 웹 판과 앱 판을 바꿔치기하지 않아 형광펜이 진해졌다 연해지지 않아요 (11/25)
        d.ncarry = true; d.org = this.nativeRect(page);
        // 같이 갈 글씨는 새 획(복사본)으로 바뀌었어요. 앱 판에도 복사본을 먼저 알리고 그 번호로 옮겨요
        // (원래 획 번호로 옮기면 앱이 못 찾아, 끄는 동안 위 인용 글씨가 안 보였어요, 11/25)
        this.nativeSync(page);
        // 인용 상자·손잡이 자리(종이 스크롤 안쪽 좌표)도 알려요: 앱이 그 층을 찾아 글씨와 같은 순간에 같이 옮겨요
        const sr = this.scrollEl.getBoundingClientRect(), rr = (x) => { const b = x.getBoundingClientRect(); return [b.left - sr.left + this.scrollEl.scrollLeft, b.top - sr.top + this.scrollEl.scrollTop, b.width, b.height]; };
        window.webkit.messageHandlers.lumenibCanvas.postMessage({ action: 'noteCarry', i: page.i, ids: carry.map((x) => nativeId(x.s)), rects: [rr(el), rr(u)] });
      } else if (carry.length) {
        // 끄는 동안엔 같이 갈 글씨를 따로 그린 판을 통째로 옮기기만 해요 (매번 페이지 전체를 다시 그리면 렉이 걸렸어요)
        this._hidden = new Set(carry.map((x) => x.s));
        this.drawPage(page);
        // 같이 갈 글씨 자리만 한 판으로 (긴 종이 전체 크기 판은 너무 커요)
        const cb = bbox(carry.map((x) => x.s)), mg = Math.max(...carry.map((x) => x.s.w || 2)) + 4;
        const gx = cb[0] - mg, gy = cb[1] - mg, gw = cb[2] - cb[0] + mg * 2, gh = cb[3] - cb[1] + mg * 2, k2 = this.scale * page.dpr;
        const mk = (cls) => { const cv = document.createElement('canvas'); cv.className = cls; cv.width = Math.max(1, Math.ceil(gw * k2)); cv.height = Math.max(1, Math.ceil(gh * k2)); Object.assign(cv.style, { left: gx * this.scale + 'px', top: gy * this.scale + 'px', width: gw * this.scale + 'px', height: gh * this.scale + 'px', pointerEvents: 'none' }); return cv; };
        const hc = mk('carryhl'), ic = mk('ink carryink');
        page.el.insertBefore(hc, page.ui); page.el.insertBefore(ic, page.ui);
        const hx = hc.getContext('2d'), ix = ic.getContext('2d');
        for (const x of [hx, ix]) x.setTransform(k2, 0, 0, k2, -gx * k2, -gy * k2);
        for (const { s } of carry) drawStroke(s.tool === 'hl' ? hx : ix, s);
        d.layers = [hc, ic];
      }
      el.classList.add('moving'); u.classList.add('moving');
      d.bx = citeX(c); d.by = c.y; // 끄는 동안엔 자리(top·left)는 그대로 두고 transform으로만 옮겨요 (다시 그리지 않아 빨라요)
      // 누르는 순간부터 이 인용 자리만큼 아래 글씨를 가려요 (누르자마자 아래 인용 글씨가 비치던 것, 11/25)
      if (cov0) this.citeHole(d, page, [citeX(c), c.y, citeX(c) + citeW(c), c.y + el.offsetHeight]);
      this.scrollEl.classList.add('cite-moving'); // 끄는 동안 다른 인용의 아이콘은 숨겨요 (옮기는 인용 위로 보이던 것)
      // 종이 위·아래 끝 가까이 끌고 가면 종이가 저절로 따라 스크롤돼요
      const tick = () => {
        if (!d) return;
        const r = this.scrollEl.getBoundingClientRect(), edge = 70;
        const v = d.lastY > r.bottom - edge ? Math.min(18, (d.lastY - (r.bottom - edge)) / 3) : d.lastY < r.top + edge ? -Math.min(18, ((r.top + edge) - d.lastY) / 3) : 0;
        if (v) { this.scrollEl.scrollTop += v; apply(); }
        d.raf = requestAnimationFrame(tick);
      };
      d.raf = requestAnimationFrame(tick);
    });
    // 인용 상자·손잡이를 지금 자리에 그대로 놓아요 (transform 없이)
    const placeFull = () => {
      const h = el.offsetHeight;
      el.style.transform = u.style.transform = '';
      el.style.left = citeX(c) + 'px';
      u.style.right = (PAGE_W - citeX(c) - citeW(c) + 5) + 'px';
      el.style.top = u.style.top = c.y + 'px';
      const rsEl = citeRs.get(c); if (rsEl) { rsEl.style.transform = ''; rsEl.style.top = (c.y + h - 28) + 'px'; rsEl.style.left = (citeX(c) + citeW(c) - 28) + 'px'; }
      if (d) { d.bx = citeX(c); d.by = c.y; }
    };
    const apply = () => {
      // 긴 종이 한 장 안에서 위아래로 (조각 경계와 상관없이)
      const h = d.h || (d.h = el.offsetHeight); // 끄는 동안 높이는 그대로라 한 번만 재요
      const tp = page, top = tp.el.getBoundingClientRect().top;
      const ny = Math.max(10, Math.min(this.sheetH - h - 10, (d.lastY - top) / this.scale - d.grab));
      if (Math.abs(ny - d.cy) > 1) d.moved = true;
      c.y = Math.round(ny);
      // 가로로도 자유롭게 (종이 밖으로는 안 나가요)
      const nx = Math.round(Math.max(20, Math.min(citeMaxX(c), d.cx + (d.lastX - d.x0) / this.scale)));
      if (nx !== d.cx || c.x != null) c.x = nx;
      if (Math.abs(nx - d.cx) > 1) d.moved = true;
      if (d.rebase) { placeFull(); d.rebase = false; }
      else { const dx = citeX(c) - d.bx, dy = c.y - d.by, tf = dx || dy ? `translate(${dx}px, ${dy}px)` : ''; el.style.transform = u.style.transform = tf; const rsEl = citeRs.get(c); if (rsEl) rsEl.style.transform = tf; }
      // 옮기는 인용 자리에는 아래 글씨가 비치지 않게 (올가미로 옮길 때처럼, 11/23)
      this.citeHole(d, tp, [citeX(c), c.y, citeX(c) + citeW(c), c.y + h]);
      if (d.layers) { const px = (c.y - d.cy) * this.scale, qx = (citeX(c) - d.cx) * this.scale; for (const l of d.layers) l.style.transform = `translate(${qx}px, ${px}px)`; }
      if (d.ncarry) {
        // 앱은 글씨를 바로 옮기지만 웹 상자는 다음 화면에 그려져서, 글씨가 상자보다 먼저 가 있었어요 (상자가 늦게 따라오는 느낌, 11/26).
        // 글씨 옮기기를 웹이 상자를 그리는 다음 프레임에 맞춰 보내요 (여러 번 움직여도 마지막 자리 하나만)
        const r = this.nativeRect(tp), k = this.scale;
        d.ncMsg = { action: 'noteCarryMove', t: [r[0] + citeX(c) * k - (d.org[0] + d.cx * k), r[1] + c.y * k - (d.org[1] + d.cy * k)], p: tp === d.page0Ref && !d.rebased ? [citeX(c) - d.bx, c.y - d.by] : null };
        if (!d.ncRaf) { const dd = d; dd.ncRaf = requestAnimationFrame(() => { dd.ncRaf = 0; if (dd.ncMsg && d === dd) window.webkit.messageHandlers.lumenibCanvas.postMessage(dd.ncMsg); }); }
      }
    };
    const onMove = (e) => {
      if (!d || e.pointerId !== d.id) return;
      d.lastY = e.clientY; d.lastX = e.clientX;
      apply();
    };
    const up = (e) => {
      if (!d || (e && e.pointerId !== d.id)) return;
      this._citeAborts.delete(d.abort);
      this.citeDragging = false; // 놓으면 구멍을 다시 (맨 끝 onLayout에서 새 자리로 알려요)
      cancelAnimationFrame(d.raf);
      if (d.ncRaf) { cancelAnimationFrame(d.ncRaf); d.ncRaf = 0; if (d.ncMsg) window.webkit.messageHandlers.lumenibCanvas.postMessage(d.ncMsg); } // 마지막 자리는 바로
      if (this._coverSkip) { this._coverSkip = null; for (const pg of this.pages) if (pg) pg._coverCache = null; }
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      placeFull(); // 놓은 자리에 실제로 놓아요
      el.classList.remove('moving'); u.classList.remove('moving');
      this.scrollEl.classList.remove('cite-moving');
      const dHole = d; // 구멍은 새 겹침으로 다시 그린 뒤에 없애요 (먼저 없애면 아래 인용 글씨가 잠깐 비쳤어요, 11/25)
      const from = this.pages[d.page0], to = d.cur;
      if (d.carry.length) {
        const delta = c.y - d.cy;
        const deltaX = citeX(c) - d.cx;
        for (const { s, ys, xs } of d.carry) { _dense.delete(s); for (let i = 1, j = 0; i < s.pts.length; i += 3, j++) { s.pts[i] = round(ys[j] + delta); s.pts[i - 1] = round(xs[j] + deltaX); } }
        this._hidden = null;
        d.layers?.forEach((l) => l.remove());
        // 놓은 자리로 겹침(어느 인용이 어느 인용을 덮는지)을 다시 재고 그려요. 끌기 시작할 때 잰 옛 겹침으로 그려서,
        // 아래 인용의 글씨·형광펜이 위 인용 위로 비쳐 보일 때가 있었어요 (11/25 영상)
        from._coverCache = null; to._coverCache = null;
        this.drawPage(from); if (to !== from) this.drawPage(to);
        if (d.ncarry) window.webkit.messageHandlers.lumenibCanvas.postMessage({ action: 'noteCarryEnd' }); // 새 자리 글씨가 판에 들어온 같은 순간에 옮기던 층을 치워요
      }
      const carried = d.carry.length > 0, cov0 = d.cov0;
      const moved = d.moved, entry = { t: 'cite', ci: this.note.citations.indexOf(c), page: d.page0, y: d.cy, x: d.cx, strokes: d.before };
      d = null;
      if (!this.readonly) this.growSheet(); // 끝 가까이 옮겼으면 종이를 늘려요
      this.updateCiteCover(to); if (to !== from) this.updateCiteCover(from); // 놓은 자리에서 겹침에 따라 아이콘 숨김 다시 계산
      // 겹침이 있거나 있었던 장만 묶음 글씨 가림을 다시 그려요 (글씨 많은 장에서 놓을 때 버벅이던 것)
      if (!carried && (cov0 || this.citeCoverBoxes(to).size)) this.drawPage(to);
      if (!carried && to !== from && (cov0 || this.citeCoverBoxes(from).size)) this.drawPage(from);
      this.citeHole(dHole, null);
      if (moved) { this._push(entry); this.onChange({}); this.onHistory(); }
      this.onLayout?.(); // 버튼 자리가 바뀌었으니 앱에 다시 알려요
    };
    u.querySelector('.cite-x').addEventListener('click', () => {
      this.pushHistory();
      // 인용 안에 쓴 밑줄·메모(획의 대부분이 인용 상자 안)도 같이 지워요 (11/21)
      const inside = this.strokesInCite(0, c);
      if (inside.size) this.note.pages[0].strokes = this.note.pages[0].strokes.filter((s) => !inside.has(s));
      this.note.citations = this.note.citations.filter((x) => x !== c);
      this.renderCitations(page);
      if (inside.size) this.drawPage(page);
      this.onChange({}); this.onHistory();
    });
  }

  renderSeedInk(page) {
    if (!this.note.ink || page.i !== 0) return;
    for (const [row, html] of this.note.ink) {
      const el = document.createElement('div');
      el.className = 'hand';
      el.style.top = page.linesTop + (row + 1) * LINE - LINE + 2 + 'px';
      el.style.fontSize = '25px';
      el.style.lineHeight = LINE + 'px';
      el.innerHTML = html;
      page.inner.appendChild(el);
    }
  }

  targetWidth() {
    const avail = this.scrollEl.clientWidth - 40;
    return Math.round(Math.max(320, Math.min(avail, 1100)) * (this.zoom || 1));
  }
  beginResizeAnim() {
    if (this._animW0) return;
    this._animW0 = parseFloat(this.pagesEl.style.width) || this.targetWidth();
    this.pagesEl.style.transformOrigin = 'top center';
    this.pagesEl.style.willChange = 'transform';
  }
  endResizeAnim() {
    if (!this._animW0) return;
    this._animW0 = 0;
    this.pagesEl.style.transform = ''; this.pagesEl.style.willChange = '';
    this.layout();
  }

  layout() {
    if (!this.pages) return;
    queueMicrotask(() => this.onLayout?.());
    const avail = this.scrollEl.clientWidth - 40;
    const w = Math.round(Math.max(320, Math.min(avail, 1100)) * (this.zoom || 1));
    this.scale = w / PAGE_W;
    const h0 = Math.round(PAGE_H * this.scale);
    // 크게 확대하면 캔버스가 너무 커져서(아이패드 한도 넘음) 버벅이고 그림이 빠질 수 있어요. 조각 하나 크기를 한도 안으로
    // 조각마다 캔버스가 여러 장이라, 한도를 낮추고(1000만 화소) 화면에서 먼 조각은 비워 둬요 (아이패드 메모리가 넘쳐 그림이 사라지던 것, 11/23)
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(10e6 / (w * h0)));
    this.pagesEl.style.width = w + 'px';
    for (const p of this.pages) {
      if (!p) continue;
      p._w = w; p.dpr = dpr; p._bgWin = null;
      p.el.style.width = w + 'px';
      p.inner.style.transform = p.ui.style.transform = `scale(${this.scale})`;
      this.sizeSheet(p);
      for (const t of p.tiles) this.sizeTile(p, t); // 그림은 보이는 조각부터 (아래 flushPages)
      p._liveBox = 'clean';
    }
    this.positionLassoMenu();
    if (this.nativeCanvas) queueMicrotask(() => this.nativeLayout());
    // 확대·축소 뒤 모든 조각을 한꺼번에 다시 그리면 버벅였어요. 스크롤 위치가 정해진 뒤(같은 순간 안) 보이는 조각만 바로 그리고 나머지는 보일 때
    // 앱이 글씨를 그리면 조각 그리기(flushPages)는 배경만 그려요: 획은 여기서 앱에 보내야 해요 (12/4 한 장 종이: 이게 빠져 글씨가 안 보였어요)
    queueMicrotask(() => { this.flushPages(); if (this.nativeCanvas) for (const p of this.pages) if (p) this.nativeSync(p); });
  }

  flushPages(all = false) {
    const page = this.pages?.[0];
    if (!page) return;
    const r = this.scrollEl.getBoundingClientRect(), m = r.height, pr = page.el.getBoundingClientRect(); // 화면 위아래로 한 화면씩 여유
    let drew = false;
    for (const t of page.tiles) {
      const top = pr.top + t.off, bot = top + t.hc;
      const near = bot > r.top - m && top < r.bottom + m;
      const far = bot < r.top - m * 2 || top > r.bottom + m * 2;
      if (t.dirty && (all || near)) { this.drawTile(page, t); drew = true; }
      else if (far && !all && !t.released && !this.selection) this.releaseTile(t); // 멀어진 조각은 화소를 비워요
    }
    if (drew && this.selection && !this._selOp) this.drawSelection(page); // 새로 보인 조각에도 선택 표시를
  }
  markDirty() { for (const t of this.pages?.[0]?.tiles || []) t.dirty = true; }
  // 화면 가까이 있는 조각 (쓰는 중 판·선택 표시는 여기에만 그려요). box를 주면 그 상자에 걸친 것만
  nearTiles(page, box = null) {
    const r = this.scrollEl.getBoundingClientRect(), m = r.height * 0.5, pr = page.el.getBoundingClientRect();
    return page.tiles.filter((t) => {
      if (box && (box[3] < t.y0 || box[1] > t.y1)) return false;
      const top = pr.top + t.off, bot = top + t.hc;
      return bot > r.top - m && top < r.bottom + m;
    });
  }
  // 장의 캔버스에 실제 화소를 잡아요 (보이기 직전에)
  // 종이 줄 캔버스(bg)는 drawBackground가 크기를 잡아요. 앱이 글씨를 그리면 글씨 캔버스(base·ink)는 화소를 안 잡아요 (안 쓰니까, 크게 확대해도 메모리 아끼게)
  allocTile(t) {
    if (!this.nativeCanvas) for (const c of [t.base, t.ink]) { if (c.width !== t.pw) c.width = t.pw; if (c.height !== t.ph) c.height = t.ph; }
    t.released = false;
  }
  releaseTile(t) {
    for (const c of [t.bg, t.base, t.ink, t.live, t.hlLive]) { if (c) { c.width = 1; c.height = 1; } }
    t.released = true; t.dirty = true;
  }
  // 쓰는 중 판(live)은 쓸 때만 화소를 잡고, 잠시 안 쓰면 비워요
  liveFor(page, t) {
    clearTimeout(page._liveFree);
    if (t.live.width !== t.pw || t.live.height !== t.ph) { t.live.width = t.pw; t.live.height = t.ph; }
    return t.live;
  }
  freeLiveSoon(page) {
    clearTimeout(page._liveFree);
    page._liveFree = setTimeout(() => {
      if (this.selection || page._liveBusy) return;
      for (const t of page.tiles) {
        t.live.width = 1; t.live.height = 1;
        if (t.hlLive && !page._hlS) { t.hlLive.width = 1; t.hlLive.height = 1; }
      }
      page._liveBox = 'clean';
    }, 2000);
  }

  // ---------- 그리기 ----------
  // 조각 캔버스에 긴 종이 좌표 그대로 그리게 (조각 자리만큼 올려요)
  tctx(page, t, canvas) {
    const ctx = canvas.getContext('2d'), k = page.dpr * this.scale;
    ctx.setTransform(k, 0, 0, k, 0, -t.off * page.dpr);
    return ctx;
  }

  // 종이 줄을 선명하게 그릴 창 (종이 안 좌표): 보이는 곳에서 사방으로 반 화면씩 더
  bgWin(page) {
    if (page._bgWin) return page._bgWin;
    const r = this.scrollEl.getBoundingClientRect(), pr = page.el.getBoundingClientRect();
    const x0 = r.left - pr.left, y0 = r.top - pr.top;
    return (page._bgWin = [x0 - r.width * 0.5, y0 - r.height * 0.5, x0 + r.width * 1.5, y0 + r.height * 1.5]);
  }
  // 스크롤로 창 끝에 가까워지면 창을 옮겨 다시 그려요
  bgWinCheck() {
    const page = this.pages?.[0], w = page?._bgWin;
    if (!w || this._pan) return;
    const r = this.scrollEl.getBoundingClientRect(), pr = page.el.getBoundingClientRect();
    const x0 = r.left - pr.left, y0 = r.top - pr.top, mx = r.width * 0.15, my = r.height * 0.15;
    if (x0 - mx >= w[0] && y0 - my >= w[1] && x0 + r.width + mx <= w[2] && y0 + r.height + my <= w[3]) return;
    page._bgWin = null;
    for (const t of page.tiles) if (!t.released) this.drawBackground(page, t);
  }
  // 종이 줄 · 모눈 · 점: 화면 픽셀에 딱 맞춰 그려서 간격이 고르게
  drawBackground(page, t) {
    if (!t) { for (const q of page.tiles) this.drawBackground(page, q); return; }
    if (t.released) { t.dirty = true; return; }
    const c = t.bg;
    // 크게 확대하면 조각 전체를 화면 선명도로 잡기엔 너무 커요: 화면 둘레(창)만 선명하게 그리고, 스크롤로 창을 벗어나면 다시 그려요 (12/9 최대 6배)
    let ox = 0, oy = t.off, cw = page._w, ch = t.hc, d = page.dpr;
    const D = Math.min(window.devicePixelRatio || 1, 2);
    if (this.nativeCanvas && cw * ch * D * D > BG_WIN_PX) {
      const win = this.bgWin(page);
      const x0 = Math.max(0, win[0]), x1 = Math.min(page._w, win[2]), y0 = Math.max(t.off, win[1]), y1 = Math.min(t.off + t.hc, win[3]);
      if (x1 - x0 < 1 || y1 - y0 < 1) { c.width = 1; c.height = 1; c.style.width = '0px'; c.style.height = '0px'; return; }
      ox = Math.floor(x0); oy = Math.floor(y0); cw = Math.ceil(x1) - ox; ch = Math.ceil(y1) - oy; d = D;
    }
    const W = Math.round(cw * d), H = Math.round(ch * d);
    if (c.width !== W) c.width = W;
    if (c.height !== H) c.height = H;
    c.style.left = ox + 'px'; c.style.top = oy + 'px'; c.style.width = cw + 'px'; c.style.height = ch + 'px';
    const ctx = c.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    const k = d * this.scale;
    const type = this.note.paper || 'lined';
    const px = (v) => Math.round(v * k - ox * d);
    const py = (v) => Math.round((v * this.scale - oy) * d);
    // 줄·모눈은 긴 종이 한 장 기준 자리에 그려요 (조각 경계에서 끊기지 않게)
    const firstAt = (y0, step) => (t.y0 <= y0 ? y0 : y0 + Math.ceil((t.y0 - y0) / step) * step);
    const last = t === page.tiles[page.tiles.length - 1];
    if (type === 'lined') {
      ctx.fillStyle = '#e4e4e4';
      const lw = Math.max(1, Math.round(d * 0.9));
      const y0 = (this.pages[0]?.linesTop ?? page.linesTop) + LINE, end = last ? t.y1 - 12 : t.y1;
      for (let y = firstAt(y0, LINE); y < end; y += LINE) ctx.fillRect(px(MARGIN), py(y), px(PAGE_W - MARGIN) - px(MARGIN), lw);
    } else if (type === 'grid') {
      ctx.fillStyle = '#e8e8e8';
      const lw = Math.max(1, Math.round(d * 0.8));
      for (let y = firstAt(24, 24); y < t.y1; y += 24) ctx.fillRect(0, py(y), c.width, lw);
      for (let x = 24; x < PAGE_W; x += 24) ctx.fillRect(px(x), 0, lw, c.height);
    } else if (type === 'dot') {
      ctx.fillStyle = '#c4c4c4';
      const r = Math.max(1, 1.1 * k);
      for (let y = firstAt(24, 24); y < t.y1; y += 24) for (let x = 24; x < PAGE_W; x += 24) { ctx.beginPath(); ctx.arc(px(x), py(y), r, 0, 7); ctx.fill(); }
    }
  }

  // rect(종이 단위 [x0,y0,x1,y1])를 주면 그 부분만 지우고 그 부분에 걸친 획만 다시 그려요 (지우개처럼 자주 다시 그릴 때 가볍게, 11/23)
  // rect(종이 단위 [x0,y0,x1,y1])를 주면 그 부분만 지우고 그 부분에 걸친 획만 다시 그려요 (지우개처럼 자주 다시 그릴 때 가볍게, 11/23)
  // 화면에서 먼 조각은 표시만 해 두고 보일 때 그려요
  drawPage(page, rect = null) {
    if (!page) return;
    const r = this.scrollEl.getBoundingClientRect(), m = r.height, pr = page.el.getBoundingClientRect();
    for (const t of page.tiles) {
      if (rect && (rect[3] < t.y0 || rect[1] > t.y1)) continue;
      const top = pr.top + t.off, bot = top + t.hc;
      if (t.released || !(bot > r.top - m && top < r.bottom + m)) { t.dirty = true; continue; }
      this.drawTile(page, t, rect);
    }
    if (this.nativeCanvas) this.nativeSync(page);
    if (rect) return; // 부분만 다시 그릴 땐 위 층(쓰는 중·선택)은 그대로 둬요
    this.clearLive(page, false);
    this.clearHlLive(page);
    if (this.selection && this.selection.page === page.i && !this._selOp) this.drawSelection(page);
  }
  drawTile(page, t, rect = null) {
    if (t.released) { this.allocTile(t); t.dirty = true; }
    else if (!this.nativeCanvas && t.ink.width !== t.pw) { this.allocTile(t); t.dirty = true; } // PDF처럼 웹이 잠깐 직접 그릴 때
    if (t.dirty) { t.dirty = false; this.drawBackground(page, t); rect = null; }
    if (this.nativeCanvas) return; // 글씨는 앱이 그려요
    const ctx = this.tctx(page, t, t.base), ictx = this.tctx(page, t, t.ink);
    const R = rect ? [rect[0], Math.max(rect[1], t.y0), rect[2], Math.min(rect[3], t.y1)] : [0, t.y0, PAGE_W, t.y1];
    for (const cx of [ctx, ictx]) {
      cx.save();
      if (rect) { cx.beginPath(); cx.rect(R[0], R[1], R[2] - R[0], R[3] - R[1]); cx.clip(); cx.__clip = R; }
      cx.clearRect(R[0], R[1], R[2] - R[0], R[3] - R[1]);
    }
    const strokes = this.note.pages[0].strokes;
    const sel = this.selection ? this.selection : null;
    const hid = this._hidden;
    // 인용 위에 쓴 글씨는 그 인용과 한 묶음: 그 인용을 덮고 있는 다른 인용 자리에서는 안 보여요 (11/23)
    const cover = this.citeCoverBoxes(page);
    const near = (s) => { const b = strokeBox(s), m = (s.w || 2) + 2; return b[2] + m >= R[0] && b[0] - m <= R[2] && b[3] + m >= R[1] && b[1] - m <= R[3]; };
    const draw = (cx, s) => {
      const bs = s.cg && cover.get(s.cg);
      if (!bs) return drawStroke(cx, s);
      cx.save();
      for (const b of bs) { cx.beginPath(); cx.rect(-50, t.y0 - 50, PAGE_W + 100, PAGE_H + 100); cx.rect(b[0], b[1], b[2] - b[0], b[3] - b[1]); cx.clip('evenodd'); }
      drawStroke(cx, s);
      cx.restore();
    };
    for (const s of strokes) if (s.tool === 'hl' && !(sel && sel.set.has(s)) && !this._hlFading?.has(s) && !hid?.has(s) && near(s)) draw(ctx, s);
    for (const s of strokes) if (s.tool !== 'hl' && !(sel && sel.set.has(s)) && !hid?.has(s) && near(s)) draw(ictx, s);
    ctx.restore(); ictx.restore(); ctx.__clip = ictx.__clip = null;
  }

  // ---------- 앱이 그리는 글씨 판 (아이패드) ----------
  // 이 장에 보일 획 목록을 앱에 알려요. 앱이 이미 가진 획은 번호만, 새 획은 내용까지
  nativeSync(page) {
    const h = window.webkit?.messageHandlers?.lumenibCanvas;
    if (!h) return;
    const sel = this.selection && this.selection.page === page.i ? this.selection : null, hid = this._hidden;
    // 고른 글씨도 앱 판에 그대로 둬요 (12/7: 웹이 따로 그리면 형광펜 겹친 곳 색이 달라졌어요). 빼는 건 웹이 대신 그릴 때(sel.ex)만
    const list = this.note.pages[page.i].strokes.filter((q) => !(sel?.ex && sel.set.has(q)) && !hid?.has(q));
    const sent = page._nsent || (page._nsent = new Set());
    const ids = [], add = {}, clip = {}, tok = {};
    const cover = this.citeCoverBoxes(page); // 인용 묶음 글씨는 위에 겹친 인용 자리에서 안 보여요
    for (const q of [...list.filter((x) => x.tool === 'hl'), ...list.filter((x) => x.tool !== 'hl')]) {
      const id = nativeId(q);
      ids.push(id);
      const cb = q.cg && cover.get(q.cg);
      if (cb) clip[id] = cb;
      // 같은 획인데 자리·색·굵기가 바뀌었으면(제자리에서 고친 경우) 다시 보내요
      const sig = q.pts.length + ',' + q.pts[0] + ',' + q.pts[1] + ',' + q.pts[q.pts.length - 2] + ',' + q.color + ',' + q.w;
      const fresh = _nsig.get(q) !== sig;
      _nsig.set(q, sig);
      if (_ntok.has(q)) { tok[id] = _ntok.get(q); _ntok.delete(q); }
      if (!sent.has(id) || fresh) add[id] = { tool: q.tool, color: q.color, w: q.w, a: q.a, st: q.st, sh: q.sh ? 1 : 0, ps: q.ps, po: q.po, sv: q.sv, pts: q.pts };
    }
    const hides = [...(page._nsent || [])].some((id) => !ids.includes(id)) && sel && [...sel.set].some((q) => (page._nsent || new Set()).has(nativeId(q)));
    page._nsent = new Set(ids);
    const msg = { action: 'notePage', i: page.i, ids, add, clip, rect: this.nativeRect(page), scale: this.scale, ...(Object.keys(tok).length ? { tok } : {}) };
    // 고른 글씨를 앱 판에서 빼는 건 웹이 고른 글씨를 실제로 화면에 그린 뒤에 (12/7: 형광펜이 많은 노트에서 고를 때 한 번 다 사라졌다 나타났어요.
    // 앱 판은 바로 빠지는데 웹 그림은 몇 장면 늦게 올라와서). 기다리는 동안 온 소식은 합쳐서 순서대로 보내요
    const q = page._npend;
    if (q) { Object.assign(q.add, msg.add); Object.assign(q.tok || (q.tok = {}), msg.tok || {}); q.ids = msg.ids; q.clip = msg.clip; q.rect = msg.rect; q.scale = msg.scale; return; }
    if (hides) {
      page._npend = msg;
      const go = () => { const m = page._npend; page._npend = null; if (m) { if (m.tok && !Object.keys(m.tok).length) delete m.tok; h.postMessage(m); } };
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(go, 0)));
      return;
    }
    h.postMessage(msg);
  }
  // 종이 자리 (종이 스크롤 안쪽 좌표)
  nativeRect(page) {
    const pr = page.el.getBoundingClientRect(), sr = this.scrollEl.getBoundingClientRect();
    return [pr.left - sr.left + this.scrollEl.scrollLeft - this.scrollEl.clientLeft, pr.top - sr.top + this.scrollEl.scrollTop - this.scrollEl.clientTop, pr.width, pr.height];
  }
  // PDF처럼 웹이 잠깐 직접 그린 뒤: 글씨 캔버스를 비우고 다시 앱이 그리게 해요 (겹쳐 진해지지 않게)
  restoreNativeCanvas() {
    this.nativeCanvas = true;
    for (const pg of this.pages || []) {
      if (!pg) continue;
      for (const t of pg.tiles) for (const cv of [t.base, t.ink]) { cv.width = 1; cv.height = 1; } // 비우고 화소도 돌려줘요
      pg._bgWin = null;
      for (const t of pg.tiles) if (!t.released) this.drawBackground(pg, t);
      this.nativeSync(pg);
    }
  }
  nativeLayout() {
    if (!this.nativeCanvas || !this.pages) return;
    const r = this.scrollEl.getBoundingClientRect();
    window.webkit.messageHandlers.lumenibCanvas.postMessage({ action: 'noteLayout', scale: this.scale, area: [r.left, r.top, r.width, r.height], count: this.pages.length,
      pages: this.pages.map((p, i) => (p ? [i, ...this.nativeRect(p)] : null)).filter(Boolean) });
  }
  nativePinch(t, css = false) {
    if (!this.nativeCanvas) return;
    // css는 이 확대(p)에서 받아요: 손 뗀 뒤 돌아가는 동안엔 this._pan이 비어서 1로 보내, 앱이 종이 칸을 한 번 더 줄였어요 (12/12 영상: 뗄 때 큰 글씨)
    window.webkit.messageHandlers.lumenibCanvas.postMessage({ action: 'notePinch', t, sv: this.nativeZoom ? (css ? 2 : 1) : 0 }); // 2: 웹이 종이를 줄이고 앱은 글씨 판만 (앱 136~)
  }
  // 같은 프레임 안의 여러 번 다시 그리기를 한 번으로 모아요
  drawPageSoon(page, rect = null) {
    // 바뀐 곳(rect)을 모아 두었다가 한 프레임에 한 번, 그 부분만 다시 그려요. rect가 없으면 장 전체
    if (!page._drawSoon) page._drawSoon = rect ? rect.slice() : 'all';
    else if (page._drawSoon !== 'all') page._drawSoon = rect ? [Math.min(page._drawSoon[0], rect[0]), Math.min(page._drawSoon[1], rect[1]), Math.max(page._drawSoon[2], rect[2]), Math.max(page._drawSoon[3], rect[3])] : 'all';
    if (page._drawRaf) return;
    page._drawRaf = requestAnimationFrame(() => { page._drawRaf = 0; this.flushDrawSoon(page); });
  }
  flushDrawSoon(page) {
    if (page._drawRaf) { cancelAnimationFrame(page._drawRaf); page._drawRaf = 0; }
    const r = page._drawSoon;
    page._drawSoon = null;
    if (r) this.drawPage(page, r === 'all' ? null : r);
  }

  // 새 획 하나만 덧그려요. 장 전체를 다시 그리면 글씨가 많을수록 무거워졌어요 (새 획은 맨 위에 그려지니 결과는 같아요)
  drawAdded(page, s) {
    if (this.nativeCanvas) { this.nativeSync(page); return; }
    if (this.selection || this._hidden || this._hlFading?.size) return this.drawPage(page);
    const b = strokeBox(s), m = (s.w || 2) + 2, box = [b[0] - m, b[1] - m, b[2] + m, b[3] + m];
    for (const t of page.tiles) {
      if (box[3] < t.y0 || box[1] > t.y1) continue;
      if (t.dirty || t.released) { this.drawPage(page, box); continue; }
      drawStroke(this.tctx(page, t, s.tool === 'hl' ? t.base : t.ink), s);
    }
    this.clearLive(page, false);
    this.clearHlLive(page);
  }

  // 쓰는 중 판(live)은 큰 캔버스라 통째로 지우면 무거워요. 지난번에 그린 상자만 알면 그만큼만 지워요 (지우개·올가미가 버벅이던 것, 11/23)
  clearLive(page) {
    this.hideSelFrame(page);
    const lb = page._liveBox;
    if (lb === 'clean') return;
    for (const t of page.tiles) {
      if (t.live.width <= 1) continue;
      if (lb && (lb[3] < t.y0 || lb[1] > t.y1)) continue;
      const ctx = this.tctx(page, t, t.live);
      if (lb) ctx.clearRect(lb[0], lb[1], lb[2] - lb[0], lb[3] - lb[1]);
      else ctx.clearRect(0, t.y0, PAGE_W, PAGE_H);
    }
    page._liveBox = 'clean';
  }
  // 쓰는 중 판에 그려요: 지난번 그림을 지우고, 화면 가까운 조각마다 fn(ctx)를 불러요. box = 이번에 그리는 범위 (모르면 null)
  liveDraw(page, fn, box = null) {
    this.clearLive(page);
    for (const t of this.nearTiles(page, box)) {
      const ctx = this.tctx(page, t, this.liveFor(page, t));
      ctx.setLineDash([]);
      fn(ctx);
    }
    page._liveBox = box;
  }
  // 방금 live 판에 그린 범위(종이 단위)를 알려 둬요

  toLocal(page, e) {
    const r = page.el.getBoundingClientRect();
    return [(e.clientX - r.left) / this.scale, (e.clientY - r.top) / this.scale];
  }

  bindPointer(page) {
    const c = page.el; // 조각 캔버스들이 받은 펜 입력이 여기로 모여요
    let cur = null; // 진행 중인 동작
    const accept = (e) => {
      if (this.passageEditing) return false; // 본문 바꾸는 중엔 종이에 쓰지 않아요
      // iPad 앱에서 네이티브 필기를 켜 두면 애플펜슬 펜·형광펜은 네이티브가 그려서 넘겨줘요 (addExternalStroke)
      if (window.__nativeInk && e.pointerType === 'pen' && e.pointerId !== 77) return false; // 진짜 펜슬은 네이티브가 받아서 그리거나 중계(77)해요
      // 손가락으로 쓰기를 켜 둬도 펜슬을 쓰는 동안(마지막 펜슬 입력 뒤 1.5초)은 손바닥·손가락이 안 써져요 (12/10 민정님: 오른쪽에 점이 생김)
      return e.pointerType !== 'touch' || (this.fingerDraw && !this._pan && !(e.timeStamp - (this._penAt ?? -1e9) < PALM_MS));
    };
    // 펜슬이 닿거나 움직이면 시각을 적어 둬요 (앱에선 앱이 그리는 펜슬도 웹에 같이 와요)
    const penSeen = (e) => { if (e.pointerType === 'pen') this._penAt = e.timeStamp; };
    c.addEventListener('pointerdown', penSeen, { passive: true, capture: true });
    c.addEventListener('pointermove', penSeen, { passive: true, capture: true });
    // 두 손가락 스크롤이 시작되면 손가락으로 쓰던 획은 버려요
    this._cancels.push(() => { if (cur && cur.touch && cur.kind !== 'erase') { const hl = cur.s?.tool === 'hl'; cur = null; if (hl) this.drawPage(page); else this.clearLive(page, false); } });

    // 올가미 선택 중 손가락으로 종이를 톡 누르면 선택 해제 (12/9 민정님: 펜슬로만 풀렸어요). 선택 상자 안을 누르거나 끌어 스크롤하면 그대로
    let fTap = null;
    c.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; if (!e.isPrimary) { fTap = null; return; } if (this.selection) fTap = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId }; }, { passive: true });
    c.addEventListener('pointerup', (e) => {
      const f = fTap; fTap = null;
      if (!f || e.pointerId !== f.id || !this.selection || this._pan || this._selOp) return;
      if (Math.hypot(e.clientX - f.x, e.clientY - f.y) > 10 || e.timeStamp - f.t > 400) return; // 끌기·길게 누르기는 아니에요
      if (e.target !== c && e.target.tagName !== 'CANVAS') return; // 종이 위 단추·메뉴는 그쪽이
      const [x, y] = this.toLocal(page, e), sel = this.selection;
      if (sel.page === page.i && (inBox(sel.box, x, y) || (sel.poly && pip(sel.poly, x, y)))) return;
      this.clearSelection();
    }, { passive: true });
    c.addEventListener('pointercancel', () => { fTap = null; }, { passive: true });

    c.addEventListener('pointerdown', (e) => {
      if (!accept(e) || e.button > 0) return;
      if (e.target !== c && e.target.tagName !== 'CANVAS') return; // 종이 위 단추·메뉴는 그쪽이
      e.preventDefault();
      page._liveBusy = true;
      try { c.setPointerCapture(e.pointerId); } catch {} // 앱에서 넘겨준 펜슬(가짜 포인터)은 잡을 수 없어요
      const [x, y] = this.toLocal(page, e);
      const pr = e.pointerType === 'pen' ? e.pressure : 0.5;
      const t = tool.type;
      // 선택 상자 네 모서리 손잡이: 반대쪽 모서리를 고정하고 비율 유지하며 크기 조절
      if (this.selection && t === 'lasso' && this.selection.page === page.i && !this.selection.cites?.size) {
        // 선택 상자 위 회전 손잡이 (굿노트처럼, 11/23): 상자 가운데를 중심으로 돌려요
        const rh = rotHandle(this.selection.box, this.scale);
        if (Math.hypot(x - rh.x, y - rh.y) <= 22 / this.scale) {
          const c0 = [(this.selection.box[0] + this.selection.box[2]) / 2, (this.selection.box[1] + this.selection.box[3]) / 2];
          cur = { kind: 'rotate', c: c0, a0: Math.atan2(y - c0[1], x - c0[0]), ang: 0 }; this._selOp = true;
          this.selOpBegin(page, cur);
          this.hideLassoMenu();
          return;
        }
      }
      if (this.selection && t === 'lasso' && this.selection.page === page.i) {
        const hr = 22 / this.scale;
        const h = this.selection.cites?.size ? null : selHandles(this.selection.box).find((q) => Math.hypot(x - q.x, y - q.y) <= hr); // 인용이 섞이면 크기 조절은 없어요
        if (h) {
          cur = { kind: 'scale', h, kx: 1, ky: 1 }; this._selOp = true;
          this.selOpBegin(page, cur);
          this.hideLassoMenu();
          return;
        }
      }
      if (this.selection && t === 'lasso' && this.selection.page === page.i && (inBox(this.selection.box, x, y) || (this.selection.poly && pip(this.selection.poly, x, y)))) {
        cur = { kind: 'move', x0: x, y0: y, dx: 0, dy: 0 }; this._selOp = true;
        this.selOpBegin(page, cur);
        this.hideLassoMenu();
        return;
      }
      const hadSel = !!this.selection || this.lassoMenu?.dataset.paste === '1';
      if (this.selection) this.clearSelection();
      else this.hideLassoMenu(); // 붙여넣기 메뉴
      if (cur && e.pointerType === 'touch') return;
      if (t === 'pen' || t === 'hl') {
        const s = t === 'pen'
          ? { tool: 'pen', color: PEN_COLORS[tool.penColor], w: PEN_SIZES[tool.penSize], ps: settings.penStyle, po: { ...settings.penOpts[settings.penStyle] }, sv: newPenSv(), pts: [x, y, pr] }
          : { tool: 'hl', color: HL_COLORS[tool.hlColor], w: HL_SIZES[tool.hlSize], a: settings.hlAlpha, st: settings.hlStab, pts: [x, y, 0.5] };
        cur = { kind: 'draw', s };
        this.drawLive(page, s);
        // 그리고 멈춰서 잠깐 기다리면 반듯한 도형으로 (굿노트·메모 앱의 '그리고 멈추기')
        const k = cur;
        k.hold = { x, y, t: setTimeout(() => this.trySnap(page, k), HOLD_MS) };
      } else if (t === 'eraser') {
        cur = { kind: 'erase', removed: [], before: this.note.pages[page.i].strokes.slice() };
        this.eraseAt(page, x, y, cur);
      } else if (t === 'lasso') {
        cur = { kind: 'lasso', pts: [x, y], hadSel };
      }
      if (cur) cur.touch = e.pointerType === 'touch';
    });
    // 진행 중인 동작은 시작한 그 포인터 하나에만 묶어요 (12/10 민정님: 손바닥이 시작한 획에 펜슬 움직임이 이어 붙어 점과 글씨가 선으로 이어졌어요)
    c.addEventListener('pointerdown', (e) => { if (cur && cur.pid == null) cur.pid = e.pointerId; });
    const mine = (e) => !cur || cur.pid == null || e.pointerId === cur.pid;

    c.addEventListener('pointermove', (e) => {
      if (!cur || !mine(e)) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of evs.length ? evs : [e]) {
        const [x, y] = this.toLocal(page, ev);
        const pr = ev.pointerType === 'pen' ? ev.pressure : 0.5;
        if (cur.kind === 'draw') {
          const p = cur.s.pts;
          const lx = p[p.length - 3], ly = p[p.length - 2];
          if ((x - lx) ** 2 + (y - ly) ** 2 < 0.6) continue;
          if (cur.snapped) { cur.s.pts = shapeAt(cur.shape, x, y); page._hlS = null; continue; } // 도형이 된 뒤 누른 채로 움직이면 크기·각도 조절 (직선은 끝점이 따라와요)
          p.push(round(x), round(y), Math.round(pr * 100) / 100);
          if (cur.hold && Math.hypot(x - cur.hold.x, y - cur.hold.y) > HOLD_SLOP) {
            clearTimeout(cur.hold.t);
            const k = cur;
            cur.hold = { x, y, t: setTimeout(() => this.trySnap(page, k), HOLD_MS) };
          }
        } else if (cur.kind === 'erase') {
          this.eraseAt(page, x, y, cur);
        } else if (cur.kind === 'lasso') {
          cur.pts.push(x, y);
        } else if (cur.kind === 'move') {
          cur.dx = x - cur.x0; cur.dy = y - cur.y0; // 인용도 가로·세로 자유롭게
          cur.dx = this.clampSelMove(cur.dx, 0)[0]; // 옆으로는 종이 밖으로 못 나가요 (위아래는 놓을 때 맞춰요)
          cur.cx = ev.clientX; cur.cy = ev.clientY;
          if (!cur.raf) {
            // 화면 위·아래 끝 가까이 끌면 종이가 따라 스크롤돼요 (올가미로 옮길 때도, 11/22)
            const k = cur;
            const tick = () => {
              if (cur !== k) return;
              const r = this.scrollEl.getBoundingClientRect(), edge = 70;
              const v = k.cy > r.bottom - edge ? Math.min(18, (k.cy - (r.bottom - edge)) / 3) : k.cy < r.top + edge ? -Math.min(18, ((r.top + edge) - k.cy) / 3) : 0;
              if (v) {
                const before = this.scrollEl.scrollTop;
                this.scrollEl.scrollTop += v;
                if (this.scrollEl.scrollTop !== before) {
                  const [mx, my] = this.toLocal(page, { clientX: k.cx, clientY: k.cy });
                  k.dx = this.clampSelMove(mx - k.x0, 0)[0]; k.dy = my - k.y0;
                  this.moveGhost(page, k); this.selXformOf(k);
                }
              }
              k.raf = requestAnimationFrame(tick);
            };
            cur.raf = requestAnimationFrame(tick);
          }
        } else if (cur.kind === 'rotate') {
          let a = Math.atan2(y - cur.c[1], x - cur.c[0]) - cur.a0;
          a = Math.atan2(Math.sin(a), Math.cos(a));
          // 1°씩 자유롭게 돌아요. 0°·90°·180°·270° 근처(3.5° 안)에서만 살짝 붙고, 붙은 뒤엔 6° 넘게 벗어나야 떨어져요 (12/12 민정님: 굿노트처럼 세밀하게)
          const D = Math.PI / 180, q90 = Math.round(a / (Math.PI / 2)) * (Math.PI / 2), off = Math.abs(a - q90);
          cur.snap = cur.snap != null && Math.abs(a - cur.snap) < 6 * D ? cur.snap : off < 3.5 * D ? q90 : null;
          cur.ang = cur.snap != null ? cur.snap : Math.round(a / D) * D;
        } else if (cur.kind === 'scale') {
          const h = cur.h, clamp = (v) => Math.max(0.2, Math.min(5, v));
          const fx = h.dx ? clamp((x - h.ax) / (h.x - h.ax)) : 1;
          const fy = h.dy ? clamp((y - h.ay) / (h.y - h.ay)) : 1;
          if (h.dx && h.dy) { const k = Math.max(fx, fy); cur.kx = cur.ky = k; } else { cur.kx = fx; cur.ky = fy; }
        }
      }
      if (cur.kind === 'draw') this.drawLive(page, cur.s);
      else if (cur.kind === 'lasso') { if (!(this.nativeCanvas && window.__nativeLasso)) this.drawLasso(page, cur.pts); } // 앱이 올가미 선을 바로 그려요
      else if (cur.kind === 'move') this.moveGhost(page, cur);
      else if (cur.kind === 'scale') this.scaleGhost(page, cur);
      else if (cur.kind === 'rotate') this.rotateGhost(page, cur);
      if (cur.kind === 'move' || cur.kind === 'scale' || cur.kind === 'rotate') this.selXformOf(cur);
    });

    const end = (e) => {
      if (cur && !mine(e)) return; // 다른 손가락·손바닥이 떨어진 것
      page._liveBusy = false; this.freeLiveSoon(page);
      if (!cur) return;
      const k = cur;
      cur = null;
      this._selOp = false;
      if (k.hold) clearTimeout(k.hold.t);
      if (k.raf) cancelAnimationFrame(k.raf);
      if (k.ghost) { k.ghost.remove(); for (const c of this.selection?.cites || []) for (const el of [citeEls.get(c), citeUis.get(c), citeRs.get(c)]) if (el) el.style.visibility = ''; }
      if (k.kind === 'draw') {
        if (!k.snapped) k.s.pts = slipPts(k.s); // 쓰는 중에 안 그린 미끄러진 머리·꼬리는 저장도 안 해요
        if (k.s.pts.length === 3) k.s.pts.push(k.s.pts[0] + 0.3, k.s.pts[1] + 0.3, k.s.pts[2]);
        this.pagePush(page.i);
        k.s.t = Date.now(); // 쓴 시각: 인용보다 나중에 쓴 글씨만 인용과 같이 움직여요
        this.note.pages[page.i].strokes.push(k.s);
        this.drawAdded(page, k.s);
        this.changed(page);
      } else if (k.kind === 'erase') {
        this.flushDrawSoon(page);
        this.clearLive(page, false);
        if (k.removed.length) {
          this._push({ t: 'page', i: page.i, strokes: k.before });
          this.changed(page);
        }
      } else if (k.kind === 'lasso') {
        this.finishLasso(page, k.pts, k.hadSel);
      } else if (k.kind === 'move') {
        if (k.opEx && this.selection) this.selection.ex = false;
        this.commitSelMove(page, k);
      } else if (k.kind === 'rotate') {
        if (k.opEx && this.selection) this.selection.ex = false;
        if (Math.abs(k.ang) > 0.001) {
          this.pagePush(this.selection.page);
          this.cloneSelection();
          const [cx, cy] = k.c, cs = Math.cos(k.ang), sn = Math.sin(k.ang);
          const rot = (x0, y0) => [cx + (x0 - cx) * cs - (y0 - cy) * sn, cy + (x0 - cx) * sn + (y0 - cy) * cs];
          for (const s of this.selection.set) {
            _dense.delete(s);
            for (let i = 0; i < s.pts.length; i += 3) { const [nx, ny] = rot(s.pts[i], s.pts[i + 1]); s.pts[i] = s.sh ? Math.round(nx * 100) / 100 : round(nx); s.pts[i + 1] = s.sh ? Math.round(ny * 100) / 100 : round(ny); }
          }
          this.selection.box = bbox([...this.selection.set]);
          if (this.selection.poly) this.selection.poly = this.selection.poly.map(([px, py]) => rot(px, py));
          this.drawPage(page);
          this.changed(page, false);
        }
        this.drawSelection(page);
        this.showLassoMenu();
      } else if (k.kind === 'scale') {
        if (k.opEx && this.selection) this.selection.ex = false;
        if (Math.abs(k.kx - 1) > 0.01 || Math.abs(k.ky - 1) > 0.01) {
          this.pagePush(this.selection.page);
          this.cloneSelection();
          const ox = k.h.ax, oy = k.h.ay, wk = Math.sqrt(k.kx * k.ky);
          for (const s of this.selection.set) {
            _dense.delete(s);
            s.w = Math.round(s.w * wk * 100) / 100;
            for (let i = 0; i < s.pts.length; i += 3) { s.pts[i] = round(ox + (s.pts[i] - ox) * k.kx); s.pts[i + 1] = round(oy + (s.pts[i + 1] - oy) * k.ky); }
          }
          this.selection.box = bbox([...this.selection.set]);
          if (this.selection.poly) this.selection.poly = this.selection.poly.map(([px, py]) => [ox + (px - ox) * k.kx, oy + (py - oy) * k.ky]);
          this.drawPage(page);
          this.changed(page, false);
        }
        this.drawSelection(page);
        this.showLassoMenu();
      }
      if (k.kind === 'move' || k.kind === 'scale' || k.kind === 'rotate') this.selOpEnd(page, k);
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
  }

  trySnap(page, k) {
    if (k.snapped || k.kind !== 'draw' || settings.autoShape === false) return; // 설정 > 화면과 입력 (11/26)
    const pts = snapShape(k.s.pts);
    if (!pts) return;
    k.snapped = true;
    k.shape = shapeState(pts, k.s.pts);
    k.s.pts = pts;
    k.s.sh = 1; // 도형은 다듬지 않고 꼭짓점 그대로 (펜·형광펜)
    page._hlS = null; // 형광펜 도형: 처음부터 다시 그려요
    this.drawLive(page, k.s);
  }

  drawLive(page, s) {
    if (s.tool === 'hl') { this.clearLive(page); this.drawHlLive(page, s); return; }
    const p = s.pts, m = (s.w || 2) * 2 + 4;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < p.length; i += 3) { if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1]; }
    const sp = slipPts(s), sd = sp !== s.pts ? { ...s, pts: sp } : s; // 닿으며·떼며 미끄러진 머리·꼬리는 쓰는 중에도 안 그려요
    this.liveDraw(page, (ctx) => drawStroke(ctx, sd, true), [x0 - m, y0 - m, x1 + m, y1 + m]);
  }

  // 형광펜 쓰는 중: 완성본처럼 본문·펜 글씨 밑(곱하기)에 깔리는 전용 캔버스에, 새로 그은 부분만 이어 그려요.
  // 캔버스에는 불투명하게 그리고 캔버스 자체를 투명하게 해서, 이음새가 겹쳐도 진해지지 않아요. (매번 전부 다시 그리면 늦고 끊겼어요)
  drawHlLive(page, s) {
    const tiles = this.nearTiles(page);
    const ctxOf = (t) => {
      let c = t.hlLive;
      if (!c) {
        c = t.hlLive = document.createElement('canvas');
        c.className = 'hllive';
        t.base.after(c);
        c.style.top = t.base.style.top;
      }
      if (c.width !== t.pw || c.height !== t.ph) { c.width = t.pw; c.height = t.ph; c._fresh = true; }
      c.style.width = t.base.style.width; c.style.height = t.base.style.height; c.style.top = t.base.style.top;
      return this.tctx(page, t, c);
    };
    if (page._hlS !== s) {
      for (const t of page.tiles) if (t.hlLive && t.hlLive.width > 1) this.tctx(page, t, t.hlLive).clearRect(0, t.y0, PAGE_W, PAGE_H);
      for (const t of tiles) { ctxOf(t).clearRect(0, t.y0, PAGE_W, PAGE_H); t.hlLive.style.opacity = String(s.a ?? HL_ALPHA_DEFAULT); }
      page._hlS = s; page._hlN = 0; page._hlBox = null;
    }
    const ctxs = tiles.map((t) => { const x = ctxOf(t); t.hlLive.style.opacity = String(s.a ?? HL_ALPHA_DEFAULT); x.strokeStyle = s.color; x.lineWidth = s.w; x.lineCap = 'round'; x.lineJoin = 'round'; return x; });
    const p = s.pts, n = p.length / 3;
    if (typeof s.st === 'number' && !s.sh) {
      // 손떨림 보정이 있는 새 획: 펜처럼 지나온 길을 통째로 다시 다듬어요 (펜 끝은 펜에 붙어 있어요). 완성본과 같은 계산
      const q = hlSmooth(p, s), m = s.w / 2 + 3;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < q.length; i += 2) { if (q[i] < x0) x0 = q[i]; if (q[i] > x1) x1 = q[i]; if (q[i + 1] < y0) y0 = q[i + 1]; if (q[i + 1] > y1) y1 = q[i + 1]; }
      const pb = page._hlBox;
      for (const ctx of ctxs) {
        if (pb) ctx.clearRect(pb[0], pb[1], pb[2] - pb[0], pb[3] - pb[1]);
        ctx.beginPath(); hlCurve(ctx, q); ctx.stroke();
      }
      page._hlBox = [x0 - m, y0 - m, x1 + m, y1 + m];
      page._hlN = n;
      return;
    }
    // 완성본(hlSmooth)과 같은 방식으로 새 점만 이어서 다듬어요 (계산은 한 번, 그리기는 조각마다)
    if (page._hlN === 0) { page._hlX = p[0]; page._hlY = p[1]; }
    const seg = [[page._hlX, page._hlY]];
    for (let k = Math.max(1, page._hlN); k < n; k++) {
      const e = hlStepEase(s, p[k * 3] - page._hlX, p[k * 3 + 1] - page._hlY);
      page._hlX += (p[k * 3] - page._hlX) * e; page._hlY += (p[k * 3 + 1] - page._hlY) * e;
      seg.push([page._hlX, page._hlY]);
    }
    if (n === 1) seg.push([p[0] + 0.01, p[1]]);
    for (const ctx of ctxs) { ctx.beginPath(); ctx.moveTo(seg[0][0], seg[0][1]); for (let i = 1; i < seg.length; i++) ctx.lineTo(seg[i][0], seg[i][1]); ctx.stroke(); }
    page._hlN = n;
  }

  clearHlLive(page) {
    if (!page._hlS) return;
    for (const t of page.tiles) if (t.hlLive && t.hlLive.width > 1) this.tctx(page, t, t.hlLive).clearRect(0, t.y0, PAGE_W, PAGE_H);
    page._hlS = null;
  }

  eraseAt(page, x, y, cur) {
    const r = ERASER_SIZES[tool.eraserSize];
    const d = this.eraseIn(this.note.pages[0].strokes, x, y, r, cur);
    if (d) this.drawPageSoon(page, d); // 한 프레임에 한 번, 지운 자리만 다시 그려요
    if (this.nativeCanvas && window.__nativeEraser) return; // 앱이 동그라미를 바로 그려요
    const e = r + 3 / this.scale;
    this.liveDraw(page, (ctx) => {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1 / this.scale; ctx.stroke();
    }, [x - e, y - e, x + e, y + e]);
  }
  // 한 장의 글씨 목록에서 (x, y) 지우개에 닿은 글씨를 지워요. 지운 자리 상자를 돌려줘요 (없으면 null)
  eraseIn(strokes, x, y, r, cur, onFirst) {
    const partial = tool.eraserMode === 'partial';
    let dirty = null;
    for (let i = strokes.length - 1; i >= 0; i--) {
      const orig = strokes[i];
      const rr = partial ? r : r + orig.w / 2;
      // 지우개에서 먼 획은 상자만 보고 건너뛰어요 (글씨가 많을 때 지우개가 버벅이던 것, 11/23)
      const ob = strokeBox(orig);
      if (x < ob[0] - rr || x > ob[2] + rr || y < ob[1] - rr || y > ob[3] + rr) continue;
      // 점 사이가 먼 획도 지우개가 정확히 닿게, 검사할 때만 촘촘하게 채운 점을 써요 (그리기는 원래 점으로)
      const s = { ...orig, pts: denseOf(orig) };
      const inside = (j) => { const dx = s.pts[j] - x, dy = s.pts[j + 1] - y; return dx * dx + dy * dy <= rr * rr; };
      let any = false;
      for (let j = 0; j < s.pts.length; j += 3) if (inside(j)) { any = true; break; }
      if (!any) continue;
      if (!dirty) onFirst?.();
      cur.removed.push(orig);
      const m = (orig.w || 2) + 4; // 지운 획이 있던 자리만 다시 그려요
      dirty = dirty ? [Math.min(dirty[0], ob[0] - m), Math.min(dirty[1], ob[1] - m), Math.max(dirty[2], ob[2] + m), Math.max(dirty[3], ob[3] + m)] : [ob[0] - m, ob[1] - m, ob[2] + m, ob[3] + m];
      if (!partial) { strokes.splice(i, 1); continue; }
      // 부분 지우기: 지우개에 닿은 점만 빼고 나머지를 조각으로 남겨요
      const pieces = [];
      let run = [];
      for (let j = 0; j < s.pts.length; j += 3) {
        if (inside(j)) { if (run.length >= 6) pieces.push(run); run = []; }
        else run.push(s.pts[j], s.pts[j + 1], s.pts[j + 2]);
      }
      if (run.length >= 6) pieces.push(run);
      strokes.splice(i, 1, ...pieces.map((pts) => ({ ...s, pts })));
    }
    return dirty;
  }

  drawLasso(page, pts) {
    const poly = [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) { const x = pts[i], y = pts[i + 1]; poly.push([x, y]); if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    const m = 6 / this.scale; // 그린 올가미 범위만 다음에 지워요
    this.liveDraw(page, (ctx) => this.strokeLasso(ctx, poly, false), [x0 - m, y0 - m, x1 + m, y1 + m]);
  }
  // 올가미 선: 그리는 동안과 고른 뒤가 똑같은 파란 점선 (굿노트처럼, 화면 기준 굵기 일정)
  strokeLasso(ctx, poly, close = true) {
    if (!poly?.length) return;
    const u = 1 / this.scale;
    ctx.save();
    // 펜슬 점이 촘촘하고 떨려서 점선이 뭉개져 보였어요: 화면 3px 안쪽 점은 건너뛰고 부드러운 곡선으로 이어요
    const q = [poly[0]];
    for (const p of poly) { const l = q[q.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) >= 3 * u) q.push(p); }
    if (q.length > 1 && q[q.length - 1] !== poly[poly.length - 1]) q.push(poly[poly.length - 1]);
    ctx.beginPath();
    ctx.moveTo(q[0][0], q[0][1]);
    for (let i = 1; i < q.length - 1; i++) ctx.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2);
    if (q.length > 1) ctx.lineTo(q[q.length - 1][0], q[q.length - 1][1]);
    if (close) ctx.closePath();
    ctx.setLineDash([6 * u, 5 * u]); ctx.strokeStyle = '#3d7bff'; ctx.lineWidth = 1.4 * u; ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  finishLasso(page, pts, hadSel = false) {
    const poly = [];
    for (let i = 0; i < pts.length; i += 2) poly.push([pts[i], pts[i + 1]]);
    // 올가미로 빈 곳을 톡 누르면(고른 것이 없을 때) 복사해 둔 글씨를 붙여넣을 수 있어요 (12/7 굿노트처럼)
    if (inkClip && !hadSel) {
      let ex = 0; for (const [x, y] of poly) ex = Math.max(ex, Math.hypot(x - poly[0][0], y - poly[0][1]));
      if (ex * this.scale < 8) { this.clearLive(page); this.showPasteMenu(page, poly[0][0], poly[0][1]); return; }
    }
    const set = new Set(), cites = new Set();
    if (poly.length > 4) {
      let lx0 = Infinity, ly0 = Infinity, lx1 = -Infinity, ly1 = -Infinity;
      for (const [x, y] of poly) { if (x < lx0) lx0 = x; if (x > lx1) lx1 = x; if (y < ly0) ly0 = y; if (y > ly1) ly1 = y; }
      for (const s of this.note.pages[0].strokes) {
        // 올가미 상자 밖의 획은 바로 건너뛰어요 (글씨가 많을 때 올가미가 느리던 것, 11/23)
        const sb = strokeBox(s);
        if (sb[2] < lx0 || sb[0] > lx1 || sb[3] < ly0 || sb[1] > ly1) continue;
        // 굿노트처럼: 획의 일부만 올가미 안에 들어와도 그 획 전체를 골라요 (점 사이도 촘촘히 보고)
        const d = denseOf(s);
        for (let j = 0; j < d.length; j += 3) if (pip(poly, d[j], d[j + 1])) { set.add(s); break; }
      }
      // 인용 블록: 일부만 둘러도 블록 전체가 같이 골라져요 (굿노트처럼)
      for (const c of this.note.citations) {
        if (c.page !== page.i) continue;
        const b = this.citeBox(c);
        if (!b) continue;
        const hit = poly.some(([x, y]) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3])
          || [0, 0.25, 0.5, 0.75, 1].some((fx) => [0, 0.5, 1].some((fy) => pip(poly, b[0] + (b[2] - b[0]) * fx, b[1] + (b[3] - b[1]) * fy)));
        if (hit) cites.add(c);
      }
      // 고른 인용 위에 쓴 글씨(인용 넣은 뒤에 쓴 것)도 같이 골라서 함께 움직여요
      var hit = new Set(set); // 올가미가 실제로 두른 글씨 ('글씨만'으로 바꿀 때 써요)
      for (const c of cites) for (const q of this.strokesInCite(0, c)) set.add(q);
      for (const c of [...cites].sort((a, b) => (a.z || 0) - (b.z || 0))) this.raiseCite(page, c);
    }
    if (!set.size && !cites.size) { this.clearLive(page); return; }
    let box = set.size ? bbox([...set]) : null;
    for (const c of cites) { const b = this.citeBox(c); box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b; }
    this.selection = { page: page.i, set, cites, box, poly, hit, full: cites.size ? { set, cites, box } : null };
    this.drawPage(page);
    this.showLassoMenu();
  }

  // 스크롤 막대: iPad 기본 막대는 종이(필기 층) 밑에 깔려 보여서, 종이 위에 얇은 막대를 직접 그려요.
  // 스크롤하는 동안만 보이고 잠시 뒤 사라져요.
  updateBars() {
    const el = this.scrollEl, host = el.parentElement;
    if (!host) return;
    if (!this._bars) {
      const v = document.createElement('div'), h = document.createElement('div');
      v.className = 'sb sb-v'; h.className = 'sb sb-h';
      host.append(v, h);
      this._bars = { v, h };
    }
    const { v, h } = this._bars;
    const top = el.offsetTop, left = el.offsetLeft, W = el.clientWidth, H = el.clientHeight, sh = el.scrollHeight, sw = el.scrollWidth;
    if (sh > H + 1) {
      const len = Math.max(36, (H * H) / sh), pos = (H - len - 6) * (el.scrollTop / (sh - H));
      v.style.cssText = `top:${top + 3 + pos}px;left:${left + W - 8}px;height:${len}px`;
      v.hidden = false;
    } else v.hidden = true;
    if (sw > W + 1) {
      const len = Math.max(36, (W * W) / sw), pos = (W - len - 12) * (el.scrollLeft / (sw - W));
      h.style.cssText = `left:${left + 3 + pos}px;top:${top + H - 8}px;width:${len}px`;
      h.hidden = false;
    } else h.hidden = true;
    host.classList.add('sb-on');
    clearTimeout(this._sbT);
    this._sbT = setTimeout(() => host.classList.remove('sb-on'), 900);
  }

  // 인용과 그 위에 쓴 글씨는 한 묶음이에요 (11/23): 글씨마다 어느 인용 것인지 표시(cg)를 붙여 두고 그걸로 같이 움직여요.
  // 겹친 인용 위에 쓴 글씨는 그때 맨 위에 있던 인용 것. 나중에 다른 인용을 그 위로 옮겨 와도 묶음이 바뀌지 않아요.
  strokesInCite(pageI, c) {
    this.tagCiteStrokes(pageI);
    const id = citeId(c), out = new Set();
    for (const s of this.note.pages[pageI]?.strokes || []) if (s.cg === id) out.add(s);
    return out;
  }
  // 아직 묶음 표시가 없는 글씨에 표시를 붙여요: 인용을 넣은 뒤에 쓴 글씨 중 점의 60% 이상이 상자 안이면, 겹친 것 중 맨 위 인용 것
  tagCiteStrokes(pageI) {
    const strokes = this.note.pages[pageI]?.strokes;
    if (!strokes?.some((s) => s.cg === undefined)) return;
    // 인용 상자가 아직 화면에 없으면(장을 만드는 중) 나중에 정해요. 지금 정하면 '묶음 없음'으로 잘못 굳어요
    if (this.note.citations.some((c) => c.page === pageI && !this.citeBox(c))) return;
    const order = [...(this.pages[pageI]?.inner?.querySelectorAll('.cite-block') || [])].map((el) => this.note.citations.find((c) => citeEls.get(c) === el)).filter(Boolean).reverse(); // 위에 있는 것부터
    const boxes = order.map((c) => [c, this.citeBox(c)]).filter(([, b]) => b);
    for (const s of strokes) {
      if (s.cg !== undefined) continue;
      let owner = null;
      if (s.t) for (const [c, b] of boxes) {
        if (s.t <= (c.t || 0)) continue; // 인용을 넣기 전에 쓴 원래 노트는 인용 것이 아니에요
        let n = 0, inn = 0;
        for (let i = 0; i < s.pts.length; i += 3) { n++; if (s.pts[i] >= b[0] - 4 && s.pts[i] <= b[2] + 4 && s.pts[i + 1] >= b[1] - 4 && s.pts[i + 1] <= b[3] + 4) inn++; }
        if (n && inn / n >= 0.6) { owner = c; break; }
      }
      s.cg = owner ? citeId(owner) : 0;
    }
  }

  // 인용 블록이 종이에서 차지하는 상자 (종이 단위)
  citeBox(c) {
    const el = citeEls.get(c);
    if (!el || !el.isConnected) return null;
    return [citeX(c), c.y, citeX(c) + citeW(c), c.y + el.offsetHeight];
  }

  // 올가미 돌리는 중: 고른 글씨를 한 번만 그린 판을 돌리기만 하고, 상자·손잡이만 다시 그려요 (글씨가 많으면 매번 다시 그려 느렸어요, 11/24)
  rotateGhost(page, k) {
    if (!k.ghost) this.moveGhost(page, k, false);
    const s = this.scale, [gx, gy] = k.ghostOrg, cv = k.ghostCv;
    cv.style.transformOrigin = `${(k.c[0] - gx) * s}px ${(k.c[1] - gy) * s}px`;
    cv.style.transform = `rotate(${k.ang}rad)`;
    this.drawSelection(page, 0, 0, null, k, true);
  }
  drawSelection(page, dx = 0, dy = 0, sc = null, rt = null, noStrokes = false) {
    const sel = this.selection;
    if (!sel) return;
    // 고른 인용 블록은 옮기는 동안 위아래로 같이 따라와요
    for (const c of sel.cites || []) {
      for (const el of [citeEls.get(c), citeUis.get(c), citeRs.get(c)]) if (el) el.style.transform = dx || dy ? `translate(${dx}px, ${dy}px)` : '';
    }
    const b = sel.box;
    const ox = sc ? sc.h.ax : 0, oy = sc ? sc.h.ay : 0, kx = sc ? sc.kx : 1, ky = sc ? sc.ky : 1;
    const u = 1 / this.scale;
    const nb = [ox + (b[0] - ox) * kx, oy + (b[1] - oy) * ky, ox + (b[2] - ox) * kx, oy + (b[3] - oy) * ky];
    this.liveDraw(page, (ctx) => {
      ctx.save(); ctx.translate(dx, dy);
      if (rt) { ctx.translate(rt.c[0], rt.c[1]); ctx.rotate(rt.ang); ctx.translate(-rt.c[0], -rt.c[1]); } // 돌리는 중: 글씨와 상자를 같이 돌려 보여요
      ctx.save(); ctx.translate(ox, oy); ctx.scale(kx, ky); ctx.translate(-ox, -oy);
      if (!noStrokes && (!this.nativeCanvas || sel.ex)) {
        for (const s of sel.set) if (s.tool === 'hl') drawStroke(ctx, s);
        for (const s of sel.set) if (s.tool !== 'hl') drawStroke(ctx, s);
      }
      ctx.restore();
      ctx.restore();
    }, null);
    // 상자·손잡이는 캔버스가 아니라 벡터(SVG)로: 확대하면 캔버스 화질이 낮아져 흐리고 깨져 보였어요 (12/12 민정님)
    this.showSelFrame(page, nb, { dx, dy, rt, handles: !rt && !sel.cites?.size, rot: !sel.cites?.size });
  }
  // 선택 상자 (화면 px 기준 굵기·크기 일정). nb = 종이 단위 상자
  showSelFrame(page, nb, o = {}) {
    let e = page._selSvg;
    if (!e) { e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); e.setAttribute('class', 'sel-frame'); e.setAttribute('aria-hidden', 'true'); page._selSvg = e; }
    if (e.parentNode !== page.el) page.el.appendChild(e);
    e.innerHTML = selFrameSvg(nb, this.scale, o);
    e.style.display = '';
  }
  hideSelFrame(page) { if (page?._selSvg) page._selSvg.style.display = 'none'; }

  // 올가미로 옮기는 동안: 고른 글씨·인용을 한 번만 따로 그린 판을 만들어 통째로 옮겨요.
  // 매번 다시 그리면 무거워서 펜슬 입력이 밀리고, 장 밖으로 나가면 안 보였어요 (11/22)
  moveGhost(page, k, withBox = true) {
    if (!k.ghost) {
      const sel = this.selection;
      const g = document.createElement('div');
      g.className = 'sel-ghost';
      Object.assign(g.style, { left: page.el.offsetLeft + 'px', top: page.el.offsetTop + 'px', width: page.el.offsetWidth + 'px', height: page.el.offsetHeight + 'px' });
      const inner = document.createElement('div');
      inner.className = 'sel-ghost-inner';
      inner.style.transform = `scale(${this.scale})`;
      for (const c of sel.cites || []) {
        const el = citeEls.get(c);
        if (!el) continue;
        const cl = el.cloneNode(true); cl.style.transform = ''; cl.classList.add('moving');
        inner.appendChild(cl);
        for (const o of [el, citeUis.get(c), citeRs.get(c)]) if (o) o.style.visibility = 'hidden'; // 크기 조절 손잡이도 같이 숨겨요 (원래 자리에 남아 있던 것)
      }
      g.appendChild(inner);
      // 고른 범위만 한 판으로 (장 전체 크기 판을 새로 만들면 옮기기 시작할 때 버벅였어요, 11/23)
      const gb = sel.box, gm = 30, k2 = this.scale * page.dpr;
      const gx = Math.max(0, gb[0] - gm), gy = Math.max(0, gb[1] - gm), gw = Math.min(PAGE_W, gb[2] + gm) - gx, gh = Math.min(this.sheetH, gb[3] + gm) - gy;
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.ceil(gw * k2)); cv.height = Math.max(1, Math.ceil(gh * k2));
      Object.assign(cv.style, { left: gx * this.scale + 'px', top: gy * this.scale + 'px', width: gw * this.scale + 'px', height: gh * this.scale + 'px' });
      g.appendChild(cv);
      const ctx = cv.getContext('2d');
      ctx.setTransform(k2, 0, 0, k2, -gx * k2, -gy * k2);
      if (!this.nativeCanvas || sel.ex) { // 앱 판이 있으면 글씨는 앱이 제자리에서 옮겨요 (selXform)
        for (const q of sel.set) if (q.tool === 'hl') drawStroke(ctx, q);
        for (const q of sel.set) if (q.tool !== 'hl') drawStroke(ctx, q);
      }
      if (withBox && !k.noFrame) { // 옮기는 동안 상자도 벡터로 같이 (12/12)
        const f = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); f.setAttribute('class', 'sel-frame');
        f.innerHTML = selFrameSvg(sel.box, this.scale, {}); g.appendChild(f);
      }
      this.pagesEl.appendChild(g);
      this.clearLive(page); // 원래 자리의 선택 그림은 지워요
      k.ghost = g; k.ghostCv = cv; k.ghostOrg = [gx, gy];
    }
    if (withBox) k.ghost.style.transform = `translate(${k.dx * this.scale}px, ${k.dy * this.scale}px)`;
  }

  // 올가미로 고른 것(인용 포함)을 k.dx·k.dy만큼 옮겨 놓아요. 올가미 옮기기와 인용 이동 버튼이 같이 써요 (11/26)
  // quiet: 이동 버튼에서 부른 것 → 놓은 뒤 선택 테두리·메뉴 없이 선택을 풀어요
  commitSelMove(page, k, quiet = false) {
    if (Math.abs(k.dx) + Math.abs(k.dy) > 1) {
      const sel = this.selection;
      // 긴 종이 안에 머물도록 맞춰요 (조각 경계와 상관없이 어디로든)
      const [cdx, dy] = this.clampSelMove(k.dx, k.dy);
      k.dx = cdx; k.dy = dy;
      // 되돌리기 기록: 인용 자리와 획 목록만 (노트 전체를 저장하면 손을 뗀 뒤 버벅여요)
      if (sel.cites?.size) this._push({ t: 'cites', items: [...sel.cites].map((c) => ({ ci: this.note.citations.indexOf(c), page: c.page, y: c.y, x: c.x })), strokes: { 0: this.note.pages[0].strokes.slice() } });
      else this.pagePush(0);
      this.cloneSelection();
      for (const s of sel.set) { _dense.delete(s); for (let i = 0; i < s.pts.length; i += 3) { s.pts[i] = round(s.pts[i] + k.dx); s.pts[i + 1] = round(s.pts[i + 1] + dy); } }
      // 인용 없이 글씨만 옮겼으면 원래 인용 묶음에서 빠지고, 놓은 자리에 따라 다시 묶여요
      const movedIds = new Set([...(sel.cites || [])].map(citeId));
      for (const s of sel.set) if (!movedIds.has(s.cg)) delete s.cg;
      if (sel.cites?.size) {
        for (const c of sel.cites) { const h = citeEls.get(c)?.offsetHeight || 60; c.page = 0; c.y = Math.round(Math.max(10, Math.min(this.sheetH - h - 10, c.y + dy))); const nx = Math.round(Math.max(20, Math.min(citeMaxX(c), citeX(c) + k.dx))); if (nx !== 20 || c.x != null) c.x = nx; }
        this.renderCitations(page);
        this.onChange({});
      }
      sel.box = moveBox(sel.box, k.dx, k.dy);
      if (sel.poly) sel.poly = sel.poly.map(([px, py]) => [px + k.dx, py + k.dy]);
      if (sel.cites?.size) this.drawPage(page); // 놓은 인용 아래 다른 인용 글씨는 가려요
      this.changed(page);
    }
    for (const c of this.selection.cites || []) for (const el of [citeEls.get(c), citeUis.get(c), citeRs.get(c)]) if (el) el.style.transform = '';
    if (quiet) { this.clearSelection(); this.drawPage(page); return; }
    this.drawSelection(page);
    this.showLassoMenu();
  }

  // 인용 이동 버튼 (아이패드 앱): 올가미로 옮길 때처럼 인용 상자와 그 위 글씨를 한 장으로 찍어 그 한 장만 옮겨요.
  // 상자는 웹이, 글씨는 앱이 따로 옮기면 상자가 한 박자 늦게 따라왔어요 (11/26)
  ghostCiteDrag(page, c, e, grip) {
    if (this.selection) this.clearSelection();
    this.hideLassoMenu();
    this.raiseCite(page, c);
    const set = new Set(this.strokesInCite(0, c));
    let box = this.citeBox(c);
    if (set.size) { const b = bbox([...set]); box = [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])]; }
    this.selection = { page: page.i, set, cites: new Set([c]), box, poly: null, hit: new Set(), full: null, ex: true };
    this.nativeSync(page); // 고른 글씨는 앱 판에서 빼요 (찍은 그림이 대신 보여요)
    const [x0, y0] = this.toLocal(page, e);
    const k = { kind: 'move', x0, y0, dx: 0, dy: 0, cx: e.clientX, cy: e.clientY, noFrame: true };
    this.moveGhost(page, k);
    this.scrollEl.classList.add('cite-moving');
    this.citeDragging = true; this.onLayout?.();
    const id = e.pointerId;
    const upd = () => { const [mx, my] = this.toLocal(page, { clientX: k.cx, clientY: k.cy }); k.dx = this.clampSelMove(mx - k.x0, 0)[0]; k.dy = my - k.y0; this.moveGhost(page, k); };
    const tick = () => {
      if (!k.live) return;
      const r = this.scrollEl.getBoundingClientRect(), edge = 70;
      const v = k.cy > r.bottom - edge ? Math.min(18, (k.cy - (r.bottom - edge)) / 3) : k.cy < r.top + edge ? -Math.min(18, ((r.top + edge) - k.cy) / 3) : 0;
      if (v) { const b0 = this.scrollEl.scrollTop; this.scrollEl.scrollTop += v; if (this.scrollEl.scrollTop !== b0) upd(); }
      k.raf = requestAnimationFrame(tick);
    };
    k.live = true; k.raf = requestAnimationFrame(tick);
    const move = (ev) => { if (ev.pointerId !== id || k.done) return; k.cx = ev.clientX; k.cy = ev.clientY; upd(); };
    const abort = () => { k.dx = k.dy = 0; end({ pointerId: id }); }; // 두 손가락 확대·축소가 시작되면 제자리로 (12/10)
    this._citeAborts.add(abort);
    const end = (ev) => {
      if (ev.pointerId !== id || k.done) return;
      k.done = true; this._citeAborts.delete(abort);
      k.live = false; cancelAnimationFrame(k.raf);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      this.scrollEl.classList.remove('cite-moving');
      this.citeDragging = false;
      k.ghost?.remove();
      for (const el of [citeEls.get(c), citeUis.get(c), citeRs.get(c)]) if (el) el.style.visibility = '';
      if (Math.abs(k.dx) + Math.abs(k.dy) > 1) { this.commitSelMove(page, k, true); this.onHistory?.(); }
      else { this.clearSelection(); this.drawPage(page); }
      this.updateCiteCover(page);
      this.onLayout?.();
    };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
  }

  // 올가미 크기 조절 중: 고른 글씨를 한 번만 그린 판을 늘리기만 해요 (움직일 때마다 전부 다시 그리면 여러 개일 때 버벅였어요, 11/24)
  scaleGhost(page, k) {
    if (!k.ghost) this.moveGhost(page, k, false);
    const s = this.scale, [gx, gy] = k.ghostOrg, cv = k.ghostCv;
    cv.style.transformOrigin = `${(k.h.ax - gx) * s}px ${(k.h.ay - gy) * s}px`;
    cv.style.transform = `scale(${k.kx}, ${k.ky})`;
    // 상자·손잡이만 쓰는 중 판에 다시 그려요 (가벼워요)
    const b = this.selection.box, ox = k.h.ax, oy = k.h.ay;
    const nb = [ox + (b[0] - ox) * k.kx, oy + (b[1] - oy) * k.ky, ox + (b[2] - ox) * k.kx, oy + (b[3] - oy) * k.ky];
    const u = 1 / s, m = 12 * u;
    this.clearLive(page);
    this.showSelFrame(page, [Math.min(nb[0], nb[2]), Math.min(nb[1], nb[3]), Math.max(nb[0], nb[2]), Math.max(nb[1], nb[3])], { handles: true });
    void u; void m;
  }

  // 올가미로 옮기기·크기·돌리기 (12/7): 새 앱은 고른 글씨 층을 앱 판 안 제자리에서 같이 움직여요 (형광펜 곱하기가 그대로).
  // 옛 앱(통로 없음)은 예전처럼 앱 판에서 빼고 웹이 찍은 그림을 옮겨요
  selOpBegin(page, k) {
    const sel = this.selection;
    if (!this.nativeCanvas || !sel) return;
    // 인용이 같이 골라졌으면 글씨도 웹이 찍은 한 장으로 같이 옮겨요 (12/8 민정님: 인용은 웹, 글씨는 앱이 따로 옮기니
    // 끄는 동안 인용 상자가 제자리에 멈춰 있다가 손을 떼야 따라왔어요 · 인용 이동 단추와 같은 방식)
    if (this.nativeSelX && !(k.kind === 'move' && sel.cites?.size)) { k.xids = [...sel.set].map(nativeId); return; }
    sel.ex = true; k.opEx = true;
    this.drawSelection(page); // 웹이 먼저 그리고
    this.nativeSync(page); // 앱 판에서는 그 뒤에 빠져요
  }
  selXformOf(k) {
    if (!k.xids) return;
    let m;
    if (k.kind === 'move') m = [1, 0, 0, 1, k.dx, k.dy];
    else if (k.kind === 'scale') { const ox = k.h.ax, oy = k.h.ay; m = [k.kx, 0, 0, k.ky, ox - ox * k.kx, oy - oy * k.ky]; }
    else { const [cx, cy] = k.c, cs = Math.cos(k.ang), sn = Math.sin(k.ang); m = [cs, sn, -sn, cs, cx - cx * cs + cy * sn, cy - cx * sn - cy * cs]; }
    window.webkit.messageHandlers.lumenibSelXform.postMessage({ action: 'selXform', ids: k.xids, m });
  }
  selOpEnd(page, k) {
    if (!k.xids && !k.opEx) return;
    this.nativeSync(page); // 옮긴 글씨(새 획)를 앱 판에
    if (k.xids) window.webkit.messageHandlers.lumenibSelXform.postMessage({ action: 'selXform', ids: k.xids, m: null }); // 옛 층은 빠졌고, 안 바뀐 것(톡 누르기만 등)은 제자리로
  }

  clearSelection() {
    const sel = this.selection;
    for (const c of sel?.cites || []) for (const el of [citeEls.get(c), citeUis.get(c), citeRs.get(c)]) if (el) el.style.transform = '';
    this.selection = null;
    this.hideLassoMenu();
    if (sel) this.drawPage(this.pages[sel.page]);
  }

  showLassoMenu() {
    this.hideLassoMenu();
    if (!this.selection) return;
    const m = document.createElement('div');
    m.className = 'lasso-menu' + (this.nativeLasso ? ' native' : '');
    // 인용이 같이 골라졌으면 '글씨만' ↔ '인용 포함'으로 바꿀 수 있어요 (인용 안 글씨만 옮기고 싶을 때, 11/23)
    const sel0 = this.selection, canOnly = sel0.full && sel0.hit?.size;
    const only = canOnly ? `<button data-a="only">${sel0.cites.size ? '글씨만' : '인용 포함'}</button>` : '';
    // 피그마 Selection Bar (12/7 민정님 디자인): [펜 ● · 형광펜 ▬] | [복제 · 잘라내기 · 삭제]. 고른 종류만, 한 종류에 색이 섞이면 색상휠
    const kinds = this.selKinds();
    const sw = kinds.map((k) => `<button data-a="color" data-hl="${k.hl ? 1 : 0}" class="lm-sw" aria-label="${k.hl ? '형광펜 색' : '펜 색'}"><i class="lm-dot${k.hl ? ' hl' : ''}${k.mixed ? ' mix' : ''}"${k.mixed ? '' : ` style="background:${k.color}"`}></i></button>`).join('');
    const color = kinds.length ? `<div class="lm-grp">${sw}</div><span class="lm-div"></span>` : '';
    const hasStrokes = sel0.set?.size > 0;
    // 아이콘 단추 (44×44). 복제는 굿노트처럼 바로 옆에 한 벌 더 놓고 그걸 골라 둬요
    const ic = (a, label, d, eo) => `<button data-a="${a}" class="lm-ic" aria-label="${label}" title="${label}" data-d="${d}"${eo ? ' data-eo="1"' : ''}>${svgP(d, eo)}</button>`;
    const copy = hasStrokes ? ic('copy', '복제', ICON_DUP) + (sel0.cites?.size ? '' : ic('cut', '잘라내기', ICON_CUT, 1)) : '';
    m.innerHTML = `${color}<div class="lm-grp">${copy}${only}${ic('del', '삭제', ICON_DEL)}</div>`;
    // 누르는 순간 바로 실행 (click을 기다리면 빠르게 연달아 누를 때 씹혀요)
    m.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      const b = e.target.closest('button');
      if (b?.dataset.a) this.lassoAct(b.dataset.a, '', b.dataset.hl === '1' ? 1 : 0);
    });
    this.pages[this.selection.page].el.appendChild(m);
    this.lassoMenu = m;
    this.positionLassoMenu();
    this.onLayout?.();
  }
  // 올가미 메뉴 단추 (웹 단추와 앱이 그린 단추 모두 여기로 와요)
  lassoAct(a, c, hl) {
    if (a === 'paste') { const p = this._pasteAt; if (p) this.pasteAt(this.pages[p.i], p.x, p.y); return; }
    if (!this.selection) return;
    if (a === 'color') { this.toggleSelPalette(hl == null ? null : !!+hl); return; } // 옛 앱(112 이전)은 종류 없이 와요 → 두 종류 다
    if (a === 'pal') { this.recolorSelection(!!hl, c); return; }
    if (a === 'copy') { this.duplicateSelection(); return; }
    if (a === 'cut') { this.copySelection(); this.deleteSelection(); return; }
    if (a === 'del') {
      const sel = this.selection;
      if (sel.cites?.size) this.pushHistory(); else this.pagePush(sel.page);
      const arr = this.note.pages[sel.page].strokes;
      const inCites = new Set();
      for (const c of sel.cites || []) for (const s of this.strokesInCite(sel.page, c)) inCites.add(s); // 지우는 인용 안의 획도 같이
      this.note.pages[sel.page].strokes = arr.filter((s) => !sel.set.has(s) && !inCites.has(s));
      if (sel.cites?.size) {
        this.note.citations = this.note.citations.filter((c) => !sel.cites.has(c));
        this.renderCitations(this.pages[sel.page]);
        this.onChange({});
      }
      this.selection = null; this.hideLassoMenu();
      this.drawPage(this.pages[sel.page]);
      this.changed(this.pages[sel.page]);
    } else if (a === 'only') {
      const sel = this.selection, pg = this.pages[sel.page];
      for (const c of sel.cites || []) for (const el of [citeEls.get(c), citeUis.get(c), citeRs.get(c)]) if (el) el.style.transform = '';
      if (sel.cites.size) { sel.set = new Set(sel.hit); sel.cites = new Set(); sel.box = bbox([...sel.set]); }
      else {
        sel.set = sel.full.set; sel.cites = sel.full.cites;
        sel.box = this.selBoxOf(sel.set, sel.cites);
      }
      this.drawPage(pg);
      this.showLassoMenu();
    } else if (a === 'done') this.clearSelection();
  }
  // 보이는 화면(종이 안 좌표)
  visRect(pageEl) {
    const pr = pageEl.getBoundingClientRect(), sr = this.scrollEl.getBoundingClientRect();
    return { l: Math.max(0, sr.left - pr.left), r: Math.min(pr.width, sr.right - pr.left), t: Math.max(0, sr.top - pr.top), b: Math.min(pr.height, sr.bottom - pr.top) };
  }
  positionLassoMenu() {
    if (!this.lassoMenu || !this.selection) { this.sendLassoNative(); return; }
    const b = this.selection.box, s = this.scale, m = this.lassoMenu, pageEl = m.parentElement;
    // 굿노트처럼 지금 보고 있는 화면 안에 띄워요 (선택 영역 위 모서리가 화면 밖이어도 메뉴는 보이게, 11/23)
    const vis = this.visRect(pageEl);
    const mw = m.offsetWidth, mh = m.offsetHeight || 54, pad = 8, gap = 12;
    let left = (b[0] + b[2]) / 2 * s - mw / 2; // 피그마처럼 고른 상자 위 가운데
    left = Math.max(vis.l + pad, Math.min(left, vis.r - mw - pad));
    const rotGap = this.selection.cites?.size ? 0 : 44; // 회전 손잡이 자리만큼 더 위로
    let top = b[1] * s - mh - gap - rotGap; // 기본: 선택 영역 위
    if (top < vis.t + pad) top = b[3] * s + gap <= vis.b - mh - pad ? b[3] * s + gap : vis.t + pad; // 위가 안 보이면 아래, 그것도 안 되면 화면 맨 위
    top = Math.max(vis.t + pad, Math.min(top, vis.b - mh - pad));
    m.style.left = left + 'px';
    m.style.top = top + 'px';
    if (this.selPal) this.placeSelPalette(); else this.sendLassoNative();
  }
  // 고른 것(획·인용)을 감싸는 상자
  selBoxOf(set, cites) {
    let box = set?.size ? bbox([...set]) : null;
    for (const c of cites || []) { const b = this.citeBox(c); if (b) box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b; }
    return box;
  }
  refreshSelBox() {
    const sel = this.selection;
    if (!sel) return;
    sel.box = this.selBoxOf(sel.set, sel.cites) || sel.box;
    this.drawSelection(this.pages[sel.page]);
    this.positionLassoMenu();
  }
  // 올가미로 옮길 때 종이 밖으로 못 나가게: 고른 상자가 종이 안에 머무는 만큼만 (인용은 종이 여백 20·10 안쪽)
  clampSelMove(dx, dy, box = this.selection?.box) {
    if (!box) return [dx, dy];
    const mx = this.selection?.cites?.size ? 20 : 0, my = this.selection?.cites?.size ? 10 : 0;
    const cl = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
    return [cl(dx, mx - box[0], PAGE_W - mx - box[2]), cl(dy, my - box[1], this.sheetH - my - box[3])];
  }
  hideLassoMenu() {
    this.selPal?.remove(); this.selPal = null;
    if (!this.lassoMenu) return;
    this.lassoMenu.remove(); this.lassoMenu = null;
    this.sendLassoNative();
    this.onLayout?.();
  }
  // 앱(새 빌드)에서는 메뉴와 색 창을 앱이 글씨 판 위에 그려요. 웹 것은 자리만 잡고 안 보이게 두고, 자리·내용을 앱에 알려요 (12/7: 웹 메뉴가 앱 글씨 아래로 깔렸어요)
  sendLassoNative() {
    if (!this.nativeLasso) return;
    const h = window.webkit?.messageHandlers?.lumenibLasso;
    if (!h) return;
    const m = this.lassoMenu;
    if (!m) { if (this._lassoSent) { this._lassoSent = false; h.postMessage({ action: 'lassoMenu' }); } return; }
    const R = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10); };
    const cs = getComputedStyle(m), cv = (n) => rgbHex(cs.getPropertyValue(n).trim() || '#000');
    const bar = {
      rect: R(m),
      // 피그마 bg/card · border/card · icon/primary · border/default · border/strong (라이트·다크 그대로)
      bg: cv('--bg-card'), border: cs.getPropertyValue('--border-card').trim() === 'transparent' ? '' : cv('--border-card'), icon: cv('--icon-primary'), div: cv('--border-default'), ring: cv('--border-strong'), text: cv('--text-primary'),
      divs: [...m.querySelectorAll('.lm-div')].map(R),
      items: [...m.querySelectorAll('button')].map((b) => ({
        a: b.dataset.a, rect: R(b), label: b.getAttribute('aria-label') || b.textContent.trim(), hl: b.dataset.hl === '1' ? 1 : 0,
        path: b.dataset.d || '', eo: b.dataset.eo ? 1 : 0,
        icon: { copy: 'plus.square.on.square', cut: 'scissors', del: 'trash' }[b.dataset.a] || '', // 옛 앱(111·112)은 이 이름으로 그려요
        text: b.classList.contains('lm-ic') || b.dataset.a === 'color' ? '' : b.textContent.trim(),
        fs: parseFloat(getComputedStyle(b).fontSize) || 13,
        dots: [...b.querySelectorAll('.lm-dot')].map((d) => ({ c: d.style.background ? rgbHex(d.style.background) : '#ffffff', hl: d.classList.contains('hl') ? 1 : 0, mix: d.classList.contains('mix') ? 1 : 0, rect: R(d) })),
      })),
    };
    const p = this.selPal;
    const pal = p ? {
      rect: R(p),
      heads: [...p.querySelectorAll('h6')].map((e) => ({ t: e.textContent, rect: R(e) })),
      sw: [...p.querySelectorAll('[data-c]')].map((e) => ({ c: e.dataset.c, hl: +e.dataset.hl, on: e.classList.contains('on') ? 1 : 0, rect: R(e.querySelector('i') || e) })),
    } : null;
    this._lassoSent = true;
    window.__lumenibLasso = (a, c, hl) => this.lassoAct(a, c, hl);
    h.postMessage({ action: 'lassoMenu', bar, pal });
  }

  // ---------- 올가미: 색 바꾸기 · 복사 · 잘라내기 · 붙여넣기 (12/7) ----------
  // 고른 글씨의 종류(펜·형광펜)와 지금 색 (모두 같은 색이면 그 색, 섞였으면 null)
  selKinds() {
    const sel = this.selection, out = [];
    if (!sel?.set?.size) return out;
    for (const hl of [false, true]) {
      const list = [...sel.set].filter((s) => (s.tool === 'hl') === hl);
      if (!list.length) continue;
      const c = list[0].color?.toLowerCase();
      out.push({ hl, color: list.every((s) => s.color?.toLowerCase() === c) ? c : null, firstColor: list[0].color });
    }
    return out.map((k) => ({ ...k, mixed: !k.color, color: k.color || k.firstColor })); // mixed: 같은 종류인데 색이 섞임 → 색상휠
  }
  toggleSelPalette(hl) {
    const same = this.selPal && this.selPalHl === hl;
    if (this.selPal) { this.selPal.remove(); this.selPal = null; }
    if (same) { this.sendLassoNative(); this.onLayout?.(); return; }
    this.selPalHl = hl;
    this.showSelPalette();
  }
  showSelPalette() {
    this.selPal?.remove();
    const sel = this.selection, menu = this.lassoMenu;
    if (!sel || !menu) return;
    const p = document.createElement('div');
    p.className = 'lasso-pal' + (this.nativeLasso ? ' native' : '');
    const kinds = this.selKinds().filter((k) => this.selPalHl == null || k.hl === this.selPalHl); // 누른 색(펜 또는 형광펜)만
    if (!kinds.length) return;
    const sw = (c, cur, hl) => `<button class="pal ${cur && c.toLowerCase() === cur ? 'on' : ''}" data-c="${c}" data-hl="${hl ? 1 : 0}" aria-label="${c}"><i style="background:${c}"></i></button>`;
    p.innerHTML = kinds.map((k) => {
      const base = k.hl ? HL_PALETTE : PEN_PALETTE, mine = (k.hl ? settings.myHl : settings.myPen) || [];
      const all = [...base, ...mine.filter((c) => !base.includes(c))];
      const allSame = [...sel.set].filter((s) => (s.tool === 'hl') === k.hl).every((s) => s.color?.toLowerCase() === k.color?.toLowerCase());
      return `<h6>${k.hl ? '형광펜 색' : '펜 색'}</h6><div class="pal-grid">${all.map((c) => sw(c, allSame ? k.color : null, k.hl)).join('')}</div>`;
    }).join('');
    p.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      const b = e.target.closest('[data-c]');
      if (!b) return;
      this.lassoAct('pal', b.dataset.c, b.dataset.hl === '1');
    });
    menu.parentElement.appendChild(p);
    this.selPal = p;
    this.placeSelPalette();
    this.onLayout?.();
  }
  // 색 창은 고른 글씨를 가리지 않는 쪽에 (12/7 민정님: 바꾸는 색이 안 보여요). 위·아래·오른쪽·왼쪽 중 덜 가리는 곳, 메뉴와는 안 겹치게
  placeSelPalette() {
    const p = this.selPal, menu = this.lassoMenu, sel = this.selection;
    if (!p || !menu || !sel) return;
    const s = this.scale, vis = this.visRect(menu.parentElement), pad = 8, gap = 10;
    const pw = p.offsetWidth, ph = p.offsetHeight;
    const rotGap = sel.cites?.size ? 0 : 44;
    const bx = { l: sel.box[0] * s - 12, t: sel.box[1] * s - 12 - rotGap, r: sel.box[2] * s + 12, b: sel.box[3] * s + 12 };
    const mn = { l: menu.offsetLeft, t: menu.offsetTop, r: menu.offsetLeft + menu.offsetWidth, b: menu.offsetTop + menu.offsetHeight };
    const clampX = (x) => Math.max(vis.l + pad, Math.min(x, vis.r - pw - pad));
    const clampY = (y) => Math.max(vis.t + pad, Math.min(y, vis.b - ph - pad));
    const menuAbove = mn.b <= bx.t + 1;
    const cands = [
      menuAbove ? [mn.l, mn.t - ph - 6] : [mn.l, mn.b + 6], // 메뉴 바깥쪽 (고른 것과 반대편)
      [mn.l, Math.max(bx.b, mn.b) + gap], // 고른 것 아래
      [mn.l, Math.min(bx.t, mn.t) - ph - gap], // 고른 것 위
      [bx.r + gap, mn.t], // 오른쪽
      [bx.l - pw - gap, mn.t], // 왼쪽
      [bx.r + gap, (bx.t + bx.b - ph) / 2],
      [bx.l - pw - gap, (bx.t + bx.b - ph) / 2],
      menuAbove ? [mn.l, mn.b + 6] : [mn.l, mn.t - ph - 6], // 안 되면 메뉴 바로 옆
    ];
    const ov = (a, x, y) => Math.max(0, Math.min(a.r, x + pw) - Math.max(a.l, x)) * Math.max(0, Math.min(a.b, y + ph) - Math.max(a.t, y));
    let best = null;
    cands.forEach(([x0, y0], k) => {
      const x = clampX(x0), y = clampY(y0);
      const cost = ov(bx, x, y) + ov(mn, x, y) * 50 + k; // 메뉴를 가리면 안 돼요. 같으면 앞 순서
      if (!best || cost < best.cost) best = { x, y, cost };
    });
    p.style.left = best.x + 'px'; p.style.top = best.y + 'px';
    this.sendLassoNative();
  }
  // 고른 글씨 중 한 종류(펜 또는 형광펜)만 새 색으로. 되돌리기 한 번에 원래대로
  recolorSelection(hl, c) {
    const sel = this.selection;
    if (!sel) return;
    const page = this.pages[sel.page], arr = this.note.pages[sel.page].strokes, map = new Map();
    if (![...sel.set].some((s) => (s.tool === 'hl') === hl && s.color?.toLowerCase() !== c.toLowerCase())) return;
    this.pagePush(sel.page);
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      if (sel.set.has(s) && (s.tool === 'hl') === hl) { const n = { ...s, color: c }; arr[i] = n; map.set(s, n); }
    }
    const swap = (set) => new Set([...set].map((s) => map.get(s) || s));
    sel.set = swap(sel.set);
    if (sel.hit) sel.hit = swap(sel.hit);
    if (sel.full) sel.full.set = swap(sel.full.set);
    this.drawPage(page);
    this.changed(page);
    this.showLassoMenu();
    this.showSelPalette();
  }
  // 복사해 둔 글씨 (인용은 빼요). 다른 노트에서 빈 곳을 톡 눌러 붙여넣을 수 있어요
  copySelection() {
    const sel = this.selection;
    if (!sel?.set?.size) return;
    const list = [...sel.set].map((s) => { const n = JSON.parse(JSON.stringify(s)); delete n.cg; return n; });
    inkClip = { strokes: list, box: bbox(list) };
  }
  // 복사 = 굿노트처럼 바로 오른쪽 아래에 한 벌 더 놓고 그걸 골라 둬요 (복사해 둔 것으로도 남아 다른 노트에 붙일 수 있어요)
  duplicateSelection() {
    const sel = this.selection;
    if (!sel?.set?.size) return;
    this.copySelection();
    const b = inkClip.box, off = 24;
    const dx = b[2] + off <= PAGE_W ? off : -off, dy = b[3] + off <= this.sheetH ? off : -off;
    this.placeClip(this.pages[sel.page], (b[0] + b[2]) / 2 + dx, (b[1] + b[3]) / 2 + dy);
  }
  deleteSelection() {
    const sel = this.selection;
    if (!sel) return;
    this.pagePush(sel.page);
    this.note.pages[sel.page].strokes = this.note.pages[sel.page].strokes.filter((s) => !sel.set.has(s));
    this.selection = null; this.hideLassoMenu();
    this.drawPage(this.pages[sel.page]);
    this.changed(this.pages[sel.page]);
  }
  showPasteMenu(page, x, y) {
    this.hideLassoMenu();
    const m = document.createElement('div');
    m.className = 'lasso-menu' + (this.nativeLasso ? ' native' : ''); m.dataset.paste = '1';
    m.innerHTML = '<button data-a="paste" class="lm-txt">붙여넣기</button>'; // 12/7: 툴바와 같은 흰 알약, 글자는 다 보이게
    this._pasteAt = { i: page.i, x, y };
    m.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      if (e.target.closest('button')?.dataset.a === 'paste') this.lassoAct('paste');
    });
    page.el.appendChild(m);
    this.lassoMenu = m;
    const s = this.scale, vis = this.visRect(page.el);
    const mw = m.offsetWidth, mh = m.offsetHeight || 54, pad = 8;
    m.style.left = Math.max(vis.l + pad, Math.min(x * s - mw / 2, vis.r - mw - pad)) + 'px';
    let top = y * s - mh - 12; // 누른 곳 바로 위, 자리가 없으면 아래
    if (top < vis.t + pad) top = y * s + 12;
    m.style.top = Math.max(vis.t + pad, Math.min(top, vis.b - mh - pad)) + 'px';
    this.sendLassoNative();
    this.onLayout?.();
  }
  // 누른 자리가 가운데가 되게 붙여넣고, 붙인 글씨를 골라 둬요 (바로 옮기거나 색을 바꿀 수 있게)
  pasteAt(page, x, y) {
    if (!inkClip) return;
    this.hideLassoMenu();
    this.placeClip(page, x, y);
  }
  placeClip(page, x, y) {
    const b = inkClip.box;
    let dx = x - (b[0] + b[2]) / 2, dy = y - (b[1] + b[3]) / 2;
    const cl = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
    dx = cl(dx, -b[0], PAGE_W - b[2]); dy = cl(dy, -b[1], this.sheetH - b[3]);
    const now = Date.now();
    const list = inkClip.strokes.map((s) => {
      const n = JSON.parse(JSON.stringify(s));
      for (let j = 0; j + 1 < n.pts.length; j += 3) { n.pts[j] += dx; n.pts[j + 1] += dy; }
      n.t = now;
      return n;
    });
    this.selection = null;
    this.pagePush(page.i);
    this.note.pages[page.i].strokes.push(...list);
    const set = new Set(list);
    this.selection = { page: page.i, set, cites: new Set(), box: bbox(list), poly: null, hit: new Set(list), full: null };
    this.drawPage(page);
    this.changed(page);
    this.showLassoMenu();
  }

  // ---------- 바뀐 내용 저장 · 되돌리기 ----------
  snapshot() {
    return JSON.stringify({ pages: this.note.pages, citations: this.note.citations, passages: this.note.passages });
  }
  // 되돌리기 기록은 두 가지예요.
  // 'page': 획만 바뀐 동작(쓰기·지우기·올가미). 그 장의 획 목록만 기억하고 되돌릴 때도 그 장만 다시 그려요 → 빠름
  // 'full': 본문·인용처럼 노트 구조가 바뀐 동작. 노트 전체를 저장하고 전체를 다시 그려요
  // 획 객체는 한 번 만들면 고치지 않아요(고칠 땐 새로 만들어 바꿔 끼우기). 그래야 기록끼리 서로 안 섞여요.
  pushHistory() { this._push({ t: 'full', json: this.snapshot() }); }
  pagePush(i) { this._push({ t: 'page', i, strokes: this.note.pages[i].strokes.slice() }); }
  _push(e) {
    this.undoStack.push(e);
    if (this.undoStack.length > 60) this.undoStack.shift();
    this.redoStack = [];
  }
  _now(e) {
    if (e.t === 'cites') {
      return { t: 'cites', items: e.items.map(({ ci }) => { const c = this.note.citations[ci]; return { ci, page: c?.page, y: c?.y, x: c?.x }; }), strokes: Object.fromEntries(Object.keys(e.strokes).map((k) => [k, (this.note.pages[k]?.strokes || []).slice()])) };
    }
    if (e.t === 'cite') {
      const c = this.note.citations[e.ci];
      return { t: 'cite', ci: e.ci, page: c?.page, y: c?.y, x: c?.x, w: c?.w, hasW: e.hasW, strokes: Object.fromEntries(Object.keys(e.strokes).map((k) => [k, (this.note.pages[k]?.strokes || []).slice()])) };
    }
    return e.t === 'page'
      ? { t: 'page', i: e.i, strokes: (this.note.pages[e.i]?.strokes || []).slice() }
      : { t: 'full', json: this.snapshot() };
  }
  _apply(e) {
    if (e.t === 'full') return this.restore(e.json);
    if (e.t === 'cites') {
      // 올가미로 인용 여러 개 옮기기를 되돌려요 (빠름)
      const touched = new Set(Object.keys(e.strokes).map(Number));
      for (const it of e.items) { const c = this.note.citations[it.ci]; if (!c) continue; touched.add(c.page); c.page = it.page; c.y = it.y; if (it.x == null) delete c.x; else c.x = it.x; touched.add(it.page); }
      for (const k of Object.keys(e.strokes)) if (this.note.pages[k]) this.note.pages[k].strokes = e.strokes[k].slice();
      if (this.selection) { this.selection = null; this.hideLassoMenu(); }
      for (const i of touched) { const pg = this.pages[i]; if (pg) { this.renderCitations(pg); this.drawPage(pg); } }
      this.fitSheet();
      this.onChange({}); this.onHistory();
      return;
    }
    if (e.t === 'cite') {
      // 인용 옮기기: 인용 자리와 관련된 장의 획만 되돌려요 (빠름)
      const c = this.note.citations[e.ci];
      if (!c) return;
      const touched = new Set([c.page, e.page, ...Object.keys(e.strokes).map(Number)]);
      c.page = e.page; c.y = e.y; if (e.x == null) delete c.x; else c.x = e.x;
      if (e.hasW) { if (e.w == null) delete c.w; else c.w = e.w; }
      for (const k of Object.keys(e.strokes)) if (this.note.pages[k]) this.note.pages[k].strokes = e.strokes[k].slice();
      if (this.selection) { this.selection = null; this.hideLassoMenu(); }
      for (const i of touched) { const pg = this.pages[i]; if (pg) { this.renderCitations(pg); this.drawPage(pg); } }
      this.fitSheet();
      this.onChange({}); this.onHistory();
      return;
    }
    const pages = this.note.pages;
    const before = pages[e.i].strokes;
    pages[e.i].strokes = e.strokes.slice();
    const hadSel = !!this.selection;
    if (this.selection) { this.selection = null; this.hideLassoMenu(); }
    this.fitSheet();
    const page = this.pages[e.i];
    // 바뀐 획이 있던 자리만 다시 그려요 (글씨가 많을수록 되돌리기가 느려지던 것, 11/23)
    const a = new Set(before), b = new Set(pages[e.i].strokes);
    let rect = null;
    for (const q of [...before.filter((x) => !b.has(x)), ...pages[e.i].strokes.filter((x) => !a.has(x))]) {
      const bx = strokeBox(q), m = (q.w || 2) + 4;
      rect = rect ? [Math.min(rect[0], bx[0] - m), Math.min(rect[1], bx[1] - m), Math.max(rect[2], bx[2] + m), Math.max(rect[3], bx[3] + m)] : [bx[0] - m, bx[1] - m, bx[2] + m, bx[3] + m];
    }
    if (hadSel || !rect || (rect[2] - rect[0]) * (rect[3] - rect[1]) > PAGE_W * PAGE_H * 0.5) this.drawPage(page);
    else { this.drawPage(page, rect); this.clearLive(page); }
    this.changed(page, false);
  }
  // 되돌리면서 끝에 빈 장이 두 장 이상 남으면 한 장만 남겨요

  // 올가미로 옮기거나 크기를 바꾸기 전에 고를 획을 새 객체로 바꿔 끼워요
  cloneSelection() {
    const sel = this.selection;
    const pg = this.note.pages[sel.page];
    const next = new Set(), map = new Map();
    pg.strokes = pg.strokes.map((s) => {
      if (!sel.set.has(s)) return s;
      const c = { ...s, pts: s.pts.slice() };
      next.add(c); map.set(s, c);
      return c;
    });
    sel.set = next;
    // '글씨만 ↔ 인용 포함' 전환용 목록도 새 획으로 바꿔 둬요
    const re = (st) => st && new Set([...st].map((q) => map.get(q) || q));
    sel.hit = re(sel.hit);
    if (sel.full) sel.full.set = re(sel.full.set);
  }
  restore(json) {
    const d = JSON.parse(json);
    this.note.pages = d.pages; this.note.citations = d.citations; this.note.passages = d.passages;
    this.selection = null; this.hideLassoMenu();
    // 되돌리기로 노트를 다시 그려도 보던 자리(확대·스크롤)를 그대로 둬요 (왼쪽 위로 튀던 것)
    const el = this.scrollEl, sl = el.scrollLeft, st = el.scrollTop;
    this.render();
    el.scrollLeft = sl; el.scrollTop = st;
    this.onChange({ structure: true });
    this.onHistory();
  }
  undo() { if (!this.undoStack.length) return; const e = this.undoStack.pop(); this.redoStack.push(this._now(e)); this._apply(e); }
  redo() { if (!this.redoStack.length) return; const e = this.redoStack.pop(); this.undoStack.push(this._now(e)); this._apply(e); }

  changed(page, maybeGrow = true) {
    if (maybeGrow && !this.readonly) this.growSheet(); // 끝 가까이 썼으면 종이를 늘려요 (무한 스크롤)
    this.onChange({});
    this.onHistory();
  }

  // 연속 페이지: 이 장 글씨가 위·아래 장으로 넘쳐 있으면(또는 넘쳐 있었으면) 그 장도 다시 그려요 (웹 캔버스일 때)



  // ---------- 본문 · 인용 넣기 ----------
  setPassage(p) {
    this.pushHistory();
    this.note.passages = [p];
    this.renderPassageAndShift();
    this.onChange({ structure: true });
    this.onHistory();
  }
  renderPassageAndShift() {
    const page = this.pages[0];
    const before = page.linesTop;
    this.renderPassage(page);
    this.redrawBackgrounds();
    const d = page.linesTop - before;
    // 본문 블록 높이가 바뀌면 그 아래 내용 전체가 한 덩어리로 같이 움직여요 (연속 페이지, 12/4)
    if (d) { this.shiftBelow(before, d); this.rerenderKeepScroll(); return; }
    this.drawPage(page);
  }

  insertCitation(cite, at) {
    this.pushHistory();
    let pageIdx, y;
    if (at) { pageIdx = at.page; y = at.y; }
    else {
      // 지금 보이는 화면의 가운데쯤에
      const r = this.scrollEl.getBoundingClientRect();
      const hit = this.hitTest(r.left + r.width / 2, r.top + r.height * 0.55);
      pageIdx = hit ? hit.page : 0; y = hit ? hit.y : 200;
    }
    pageIdx = 0;
    const page = this.pages[0];
    y = Math.max(y, page.linesTop - 10);
    const estH = 46 + (cite.text?.length || 1) * 20;
    y = Math.max(20, Math.min(y, this.sheetH - estH - 20));
    if (!at) {
      // 같은 자리에 이미 인용이 있으면 그 아래로 (겹쳐서 하나가 사라진 것처럼 보였어요)
      const others = this.note.citations.filter((q) => q.page === pageIdx).sort((a, b) => a.y - b.y);
      for (const q of others) { const h = citeEls.get(q)?.offsetHeight || 60; if (y + estH > q.y && y < q.y + h) y = q.y + h + 12; }
      y = Math.min(y, this.sheetH - estH - 20);
    }
    const c = { ...cite, page: pageIdx, y: Math.round(y), t: Date.now() };
    this.note.citations.push(c);
    this.renderCitations(page);
    this.changed(page);
    return c;
  }

  // iPad 앱의 네이티브 필기 엔진이 그린 획을 받아 노트에 넣어요. pts = [[clientX, clientY, 누르는 힘], ...]
  // 지금 고른 도구(펜·형광펜)와 펜 설정으로 만들고, 되돌리기·저장은 웹에서 그린 것과 똑같이 처리해요.
  addExternalStroke(pts, opts) {
    if (this.readonly || !pts?.length || (tool.type !== 'pen' && tool.type !== 'hl')) return false;
    const hit = this.hitTest(pts[0][0], pts[0][1]);
    if (!hit) return false;
    const page = this.pages[hit.page];
    if (this.selection) this.clearSelection();
    const r = page.el.getBoundingClientRect();
    const fine = (v) => (opts?.shape ? Math.round(v * 100) / 100 : round(v)); // 도형(원)은 더 촘촘한 단위로 (확대 시 지글거림)
    const loc = ([cx, cy, pr]) => [fine((cx - r.left) / this.scale), fine((cy - r.top) / this.scale), Math.round(pr * 100) / 100];
    const [x0, y0, p0] = loc(pts[0]);
    const shaped = !!opts?.shape;
    const s = tool.type === 'pen'
      ? { tool: 'pen', color: PEN_COLORS[tool.penColor], w: PEN_SIZES[tool.penSize], ps: settings.penStyle, po: { ...settings.penOpts[settings.penStyle] }, sv: opts?.fix === 4 ? newPenSv() : opts?.fix ? 3 : 2, pts: [x0, y0, p0] }
      : { tool: 'hl', color: HL_COLORS[tool.hlColor], w: HL_SIZES[tool.hlSize], a: settings.hlAlpha, st: settings.hlStab, pts: [x0, y0, 0.5] };
    for (let i = 1; i < pts.length; i++) {
      const [x, y, pr] = loc(pts[i]);
      const p = s.pts;
      // 네이티브가 그린 점을 하나도 빼지 않아요. 점을 솎으면 손떨림 보정 결과가 쓰는 중에 본 선과 달라졌어요
      if (x === p[p.length - 3] && y === p[p.length - 2]) continue;
      p.push(x, y, s.tool === 'hl' ? 0.5 : pr);
    }
    if (s.pts.length === 3) s.pts.push(s.pts[0] + 0.3, s.pts[1] + 0.3, s.pts[2]);
    if (shaped) s.sh = 1;
    this.pagePush(page.i);
    s.t = Date.now();
    if (opts?.tok != null) _ntok.set(s, opts.tok);
    this.note.pages[page.i].strokes.push(s);
    if (s.tool === 'hl' && opts?.fadeIn) this.fadeInHl(page, s, opts.fadeIn);
    else this.drawAdded(page, s);
    this.changed(page);
    return true;
  }

  // 형광펜은 반투명이라 네이티브 임시 획과 겹치거나 비는 순간이 티가 났어요.
  // 새 획을 따로 깐 캔버스에서 서서히 나타나게 하고(네이티브는 같은 시간 동안 서서히 사라짐), 다 나타나면 원래 캔버스로 합쳐요.
  fadeInHl(page, s, onStart) {
    if (this.nativeCanvas) { this.nativeSync(page); onStart?.(); return; } // 앱이 그린 그대로 남아요 (서서히 바꿔치기 없음)
    this._hlFading ||= new WeakSet();
    this._hlFading.add(s);
    this.drawPage(page);
    const b = strokeBox(s), m = (s.w || 2) + 2, cs = [];
    for (const t of page.tiles) {
      if (b[3] + m < t.y0 || b[1] - m > t.y1 || t.released) continue;
      const c = document.createElement('canvas');
      c.className = 'hlfade';
      c.width = t.pw; c.height = t.ph;
      c.style.width = t.base.style.width; c.style.height = t.base.style.height; c.style.top = t.base.style.top;
      c.style.opacity = '0';
      t.base.after(c);
      drawStroke(this.tctx(page, t, c), s);
      cs.push(c);
    }
    for (const c of cs) void c.offsetWidth; // 투명한 상태를 먼저 확정해야 서서히 나타나요
    requestAnimationFrame(() => {
      for (const c of cs) c.style.opacity = '1';
      onStart();
      setTimeout(() => { this._hlFading.delete(s); if (this.pages[page.i] === page) this.drawPage(page); for (const c of cs) c.remove(); }, 200);
    });
  }

  hitTest(clientX, clientY) {
    for (const p of this.pages) {
      const r = p.el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        const ph = p.inner.querySelector('.passage-placeholder');
        let onPh = false;
        if (ph) { const pr = ph.getBoundingClientRect(); onPh = clientY >= pr.top && clientY <= pr.bottom && clientX >= pr.left && clientX <= pr.right; }
        return { page: p.i, y: (clientY - r.top) / this.scale, onPlaceholder: onPh, el: p.el };
      }
    }
    return null;
  }
}

// 통으로 한 장 (12/4 민정님): 예전 노트의 2·3…장 글씨·인용을 긴 종이 한 장 자리로 옮겨요 (위치는 그대로, 장 높이만큼 아래로)
// 노트 위 여백 (본문 칸이 시작하는 높이). 바꾸면 예전 노트는 열 때 내용 전체를 차이만큼 같이 옮겨요 (n.top에 적어 둬서 한 번만)
export const PAPER_TOP = 32;
export function padTop(n) {
  if (!n || n.top === PAPER_TOP) return false;
  const d = PAPER_TOP - (n.top ?? 11.2);
  n.top = PAPER_TOP;
  if (!d) return false;
  for (const pg of n.pages || []) {
    pg.strokes = (pg.strokes || []).map((q) => {
      const pts = q.pts.slice();
      for (let k = 1; k < pts.length; k += 3) pts[k] = Math.round((pts[k] + d) * 10) / 10;
      return { ...q, pts };
    });
  }
  for (const c of n.citations || []) c.y = Math.round((c.y + d) * 10) / 10;
  return true;
}
export function toSheet(n) {
  if (!n || !Array.isArray(n.pages) || !n.pages.length) { if (n) n.pages = [{ strokes: [] }]; return false; }
  const many = n.pages.length > 1 || (n.citations || []).some((c) => c.page) || n.pages[0].spill != null;
  if (!many) return false;
  const all = [];
  n.pages.forEach((pg, i) => {
    for (const q of pg?.strokes || []) {
      if (!i) { all.push(q); continue; }
      const pts = q.pts.slice();
      for (let k = 1; k < pts.length; k += 3) pts[k] = Math.round((pts[k] + i * PAGE_H) * 10) / 10;
      const { sp, ...rest } = q;
      all.push({ ...rest, pts });
    }
  });
  const { spill, ...p0 } = n.pages[0];
  n.pages = [{ ...p0, strokes: all }];
  for (const c of n.citations || []) { if (c.page) c.y = Math.round(c.y + c.page * PAGE_H); c.page = 0; delete c.sp; }
  return true;
}

// ---------- 그리기 도우미 ----------
const REF_SIZE = 2.6 * 1.25;
function drawStroke(ctx, s, live = false) {
  const p = s.pts;
  ctx.setLineDash([]);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (s.tool === 'hl') {
    // 형광펜: 획을 따로 불투명하게 그린 뒤 한 번에 반투명·곱하기로 얹어요.
    // 돼지꼬리처럼 스스로 겹치는 곳이 더 진해지지 않게 (쓰는 중 모습과도 같아요)
    // 다듬은 점은 획마다 기억해요 (다시 그릴 때마다 계산하면 지우개가 형광펜에 닿을 때 멈칫했어요, 11/23)
    let hc = _hlCache.get(s);
    if (!hc || hc.pts !== p || hc.n !== p.length || hc.st !== s.st) {
      const qq = s.sh ? hlRaw(p) : hlSmooth(p, s);
      let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
      for (let i = 0; i < qq.length; i += 2) { if (qq[i] < a0) a0 = qq[i]; if (qq[i] > a1) a1 = qq[i]; if (qq[i + 1] < b0) b0 = qq[i + 1]; if (qq[i + 1] > b1) b1 = qq[i + 1]; }
      hc = { pts: p, n: p.length, st: s.st, q: qq, box: [a0, b0, a1, b1] };
      _hlCache.set(s, hc);
    }
    const q = hc.q;
    let [x0, y0, x1, y1] = hc.box;
    // 일부만 다시 그릴 땐(지우개) 그 부분만큼만 따로 그려요. 큰 형광펜일수록 통째로 그려서 오래 멈췄어요
    const cr = ctx.__clip;
    if (cr) { const pd = s.w / 2 + 2; x0 = Math.max(x0, cr[0] - pd); y0 = Math.max(y0, cr[1] - pd); x1 = Math.min(x1, cr[2] + pd); y1 = Math.min(y1, cr[3] + pd); if (x0 > x1 || y0 > y1) return; }
    if (hc.loops === undefined) {
      // 스스로 겹치는 획(돼지꼬리)만 따로 그려 겹친 곳이 진해지지 않게. 대부분의 곧은 형광펜은 바로 그려요 (다시 그리기가 무거웠어요)
      let L = 0; for (let i = 2; i < q.length; i += 2) L += Math.hypot(q[i] - q[i - 2], q[i + 1] - q[i - 1]);
      const bw0 = hc.box[2] - hc.box[0], bh0 = hc.box[3] - hc.box[1];
      hc.loops = L > (bw0 + bh0) * 1.15 + s.w;
      // 펜 굵기보다 좁게 급히 꺾이는 곳이 있으면 한 번에 그은 선 안쪽에 흰 틈이 생겨요 (11/23 '흐려' 형광펜). 그런 획도 따로 그려요
      if (!hc.loops) hc.loops = hlTightTurn(q, s.w);
    }
    // 아이패드 그리기 엔진은 굵은 선을 한 번에 그으면 꺾인 곳·끝에 흰 초승달 틈을 남겨요 (11/23, 맥 브라우저에선 안 생김).
    // 그래서 형광펜은 늘 따로 그리는 판에 짧은 마디로 그어서 얹어요
    if (false) {
      ctx.save();
      ctx.globalAlpha = s.a ?? HL_ALPHA_DEFAULT; ctx.globalCompositeOperation = 'multiply';
      ctx.strokeStyle = s.color; ctx.lineWidth = s.w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      if (typeof s.st === 'number' && !s.sh) hlCurve(ctx, q);
      else { ctx.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) ctx.lineTo(q[i], q[i + 1]); if (q.length === 2) ctx.lineTo(q[0] + 0.01, q[1]); }
      ctx.stroke(); ctx.restore();
      return;
    }
    // 화면 변환(늘리기·돌리기 중 포함)을 그대로 따라가요. 가로·세로 배율이 다르거나 돌아가 있으면 예전엔 잘려 그려졌어요 (11/23)
    const m = ctx.getTransform(), pad = s.w * Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)) / 2 + 2;
    let dx0 = Infinity, dy0 = Infinity, dx1 = -Infinity, dy1 = -Infinity;
    for (const [px, py] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
      const tx = m.a * px + m.c * py + m.e, ty = m.b * px + m.d * py + m.f;
      if (tx < dx0) dx0 = tx; if (tx > dx1) dx1 = tx; if (ty < dy0) dy0 = ty; if (ty > dy1) dy1 = ty;
    }
    const bx = Math.floor(dx0 - pad), by = Math.floor(dy0 - pad);
    const bw = Math.ceil(dx1 - dx0 + pad * 2) + 2, bh = Math.ceil(dy1 - dy0 + pad * 2) + 2;
    if (bw <= 0 || bh <= 0) return;
    const off = hlScratch(bw, bh), o = off.getContext('2d');
    o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, bw, bh);
    o.setTransform(m.a, m.b, m.c, m.d, m.e - bx, m.f - by);
    o.strokeStyle = s.color; o.lineWidth = s.w; o.lineCap = 'round'; o.lineJoin = 'round'; // 굿노트처럼 끝이 부드럽게 (11/21)
    // 따로 그리는 판(불투명)에는 짧은 마디로 나눠 그어요. 한 번에 그으면 급히 꺾인 곳 안쪽이 비어 흰 틈이 생겼어요
    // 마디 길이는 굵기의 15% 정도로 (곡선이 각져 보이지 않으면서 마디 수는 적게)
    if (!hc.seg) {
      const gap = Math.max(0.8, s.w * 0.15), sg = [q[0], q[1]];
      for (let i = 2; i < q.length; i += 2) { if (Math.hypot(q[i] - sg[sg.length - 2], q[i + 1] - sg[sg.length - 1]) >= gap || i === q.length - 2) sg.push(q[i], q[i + 1]); }
      hc.seg = sg;
    }
    const sg = hc.seg;
    if (sg.length <= 2) { o.beginPath(); o.moveTo(sg[0], sg[1]); o.lineTo(sg[0] + 0.01, sg[1]); o.stroke(); }
    else for (let i = 2; i < sg.length; i += 2) { o.beginPath(); o.moveTo(sg[i - 2], sg[i - 1]); o.lineTo(sg[i], sg[i + 1]); o.stroke(); }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = s.a ?? HL_ALPHA_DEFAULT;
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(off, 0, 0, bw, bh, bx, by, bw, bh);
    ctx.restore();
    hlScratchDone();
    return;
  }
  // 펜: 필압을 부드럽게 다듬은 외곽선을 만들어 면으로 채워요 (선 가장자리가 매끈하게)
  // 굵기마다 다듬는 정도가 달라지지 않게, 가운데 굵기 기준으로 좌표를 키웠다 줄여서 계산해요
  // 다 쓴 획은 모양(외곽선) 계산을 기억해 두고 다시 그릴 때 그대로 써요 (장 전체를 다시 그릴 때 가장 무거운 부분)
  if (s.sh) {
    // 도형: 필압 없이 고른 굵기, 모서리는 둥글게 이어요 (꼭짓점에 점이 뭉치거나 꺾여 보이던 것)
    const o2 = styleOpts(penStyleOf(s), s.po, !s.sv);
    ctx.save();
    ctx.strokeStyle = s.color; ctx.lineWidth = shapeWidth(s.w, o2); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(p[0], p[1]);
    for (let i = 3; i < p.length; i += 3) ctx.lineTo(p[i], p[i + 1]);
    ctx.stroke(); ctx.restore();
    return;
  }
  const key = live ? null : penKey(s);
  if (key) {
    const c = _penPath.get(s);
    if (c && c.key === key) {
      if (c.lw) { ctx.save(); ctx.strokeStyle = s.color; ctx.lineWidth = c.lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(c.path); ctx.restore(); }
      else { ctx.fillStyle = s.color; ctx.fill(c.path); }
      return;
    }
  }
  const { st, o, k, pts } = penPrep(s);
  if (s.sv && st === 'ball') {
    // 볼펜(굵기 일정): 가운데 선을 둥근 끝으로 한 번에 그어요. 굵은 선으로 작은 원을 그려도 테두리가 떨리지 않아요 (11/23)
    const sp = getStrokePoints(pts, strokeOpts(o, live, true, s.sv >= 3));
    const path = new Path2D();
    const P0 = sp[0].point;
    path.moveTo(P0[0] / k, P0[1] / k);
    if (sp.length === 1) path.lineTo(P0[0] / k + 0.01, P0[1] / k);
    for (let i = 1; i < sp.length - 1; i++) { const a = sp[i].point, b = sp[i + 1].point; path.quadraticCurveTo(a[0] / k, a[1] / k, (a[0] + b[0]) / 2 / k, (a[1] + b[1]) / 2 / k); }
    if (sp.length > 1) { const z = sp[sp.length - 1].point; path.lineTo(z[0] / k, z[1] / k); }
    const lw = REF_SIZE / k; // 외곽선 방식에서 볼펜(필압 없음) 굵기 = size (반지름 size/2). 11/23 처음엔 1.41배로 넣어 뗄 때 굵어졌어요
    if (key) _penPath.set(s, { key, path, lw });
    ctx.save(); ctx.strokeStyle = s.color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(path); ctx.restore();
    return;
  }
  if (s.sv) {
    // 만년필·붓펜(새 획): 굵기가 바뀌는 짧은 마디(두 원을 잇는 모양)를 겹쳐 하나로 칠해요.
    // 테두리를 한 줄로 따라가는 방식은 좁게 돌 때 꼬여서 떨렸어요. 쓰는 중과 뗀 뒤가 같은 계산이에요 (11/23, 앱 lumenCapsulePath 와 같음)
    const path = capsulePath(getStrokePoints(pts, strokeOpts(o, live, true, s.sv >= 3)), o, k, s.sv === 4 ? 2 : s.sv >= 3);
    if (key) _penPath.set(s, { key, path });
    ctx.fillStyle = s.color; ctx.fill(path);
    return;
  }
  const raw = getStroke(pts, strokeOpts(o, live, !!s.sv));
  const outline = raw.map(([x, y]) => [x / k, y / k]);
  if (!outline.length) return;
  const path = new Path2D();
  path.moveTo(outline[0][0], outline[0][1]);
  for (let i = 1; i < outline.length; i++) {
    const [x0, y0] = outline[i], [x1, y1] = outline[(i + 1) % outline.length];
    path.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
  }
  path.closePath();
  if (key) _penPath.set(s, { key, path });
  ctx.fillStyle = s.color;
  ctx.fill(path);
}
// 획이 바뀌면(옮기기·크기 바꾸기 등) 다시 계산하도록, 모양을 정하는 값들로 열쇠를 만들어요
// 도형 선 굵기: 같은 펜으로 보통 세기로 그은 선과 비슷하게
const shapeWidth = (w, o) => w * 1.25 * o.scale * (1 - (o.thinning || 0) * 0.5);
const _penPath = new WeakMap();
// 앱 글씨 판에서 획을 알아보는 번호 (획 객체마다 하나, 저장되지 않아요)
const _nid = new WeakMap(); let _nidSeq = 0;
// 올가미 메뉴 아이콘 (앱은 같은 모양의 SF Symbols)
// 올가미 메뉴 아이콘: 민정님 피그마 Selection Bar 그대로 (24×24 채움, icon/primary). 앱도 같은 패스를 받아 그려요
const svgP = (d, eo) => `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path${eo ? ' fill-rule="evenodd" clip-rule="evenodd"' : ''} d="${d}"/></svg>`;
const ICON_DUP = 'M18 9.00195C19.6569 9.00195 21 10.3451 21 12.002V18.002C21 19.6588 19.6569 21.002 18 21.002H12C10.3431 21.002 9 19.6588 9 18.002V12.002C9 10.3451 10.3431 9.00195 12 9.00195H18ZM12 10.8018C11.3373 10.8018 10.7998 11.3392 10.7998 12.002L10.7998 18.002C10.7998 18.6647 11.3373 19.2021 12 19.2021H18C18.6627 19.2021 19.2002 18.6647 19.2002 18.002V12.002C19.2002 11.3392 18.6627 10.8018 18 10.8018L12 10.8018ZM15 11.752C15.4142 11.752 15.75 12.0877 15.75 12.502V14.252L17.5 14.252C17.9142 14.252 18.25 14.5877 18.25 15.002C18.25 15.4162 17.9142 15.752 17.5 15.752L15.75 15.752L15.75 17.502C15.75 17.9162 15.4142 18.252 15 18.252C14.5858 18.252 14.25 17.9162 14.25 17.502L14.25 15.752H12.5C12.0858 15.752 11.75 15.4162 11.75 15.002C11.75 14.5877 12.0858 14.252 12.5 14.252H14.25V12.502C14.25 12.0877 14.5858 11.752 15 11.752ZM12 2.10156C14.1541 2.10156 15.9004 3.8479 15.9004 6.00195C15.9004 6.49901 15.4971 6.90234 15 6.90234C14.5029 6.90234 14.0996 6.49901 14.0996 6.00195C14.0996 4.84201 13.1599 3.90234 12 3.90234L6 3.90234C4.84006 3.90234 3.90039 4.84201 3.90039 6.00195L3.90039 12.002C3.90039 13.1619 4.84006 14.1016 6 14.1016C6.49706 14.1016 6.90039 14.5049 6.90039 15.002C6.90039 15.499 6.49706 15.9023 6 15.9023C3.84594 15.9023 2.09961 14.156 2.09961 12.002V6.00195C2.09961 3.8479 3.84594 2.10156 6 2.10156H12Z';
const ICON_CUT = 'M21.5656 15.6133C21.9726 15.8985 22.0714 16.4602 21.7863 16.8672C21.5011 17.2741 20.9394 17.373 20.5324 17.0879L14.2014 12.6494L9.91327 15.6543C10.0018 15.9374 10.049 16.2386 10.049 16.5508C10.049 18.2076 8.70586 19.5508 7.04901 19.5508C5.3922 19.5507 4.04901 18.2076 4.04901 16.5508C4.04901 14.894 5.3922 13.5508 7.04901 13.5508C7.7399 13.5508 8.37486 13.7863 8.88202 14.1787L12.633 11.5498L8.88202 8.92187C8.37478 9.31455 7.74012 9.55078 7.04901 9.55078C5.3922 9.55073 4.04901 8.2076 4.04901 6.55078C4.04901 4.89396 5.3922 3.55083 7.04901 3.55078C8.70586 3.55078 10.049 4.89393 10.049 6.55078C10.049 6.86268 10.0016 7.16349 9.91327 7.44629L14.2014 10.4512L20.5324 6.01367C20.9394 5.72848 21.5011 5.82737 21.7863 6.23437C22.0714 6.6414 21.9726 7.20305 21.5656 7.48828L15.7697 11.5498L21.5656 15.6133ZM8.24921 6.55078C8.24921 5.88804 7.71175 5.35059 7.04901 5.35059C6.38631 5.35064 5.84882 5.88807 5.84882 6.55078C5.84882 7.21349 6.38631 7.75092 7.04901 7.75098C7.71175 7.75098 8.24921 7.21352 8.24921 6.55078ZM8.24921 16.5508C8.24921 15.888 7.71175 15.3506 7.04901 15.3506C6.38631 15.3506 5.84882 15.8881 5.84882 16.5508C5.84882 17.2135 6.38631 17.7509 7.04901 17.751C7.71175 17.751 8.2492 17.2135 8.24921 16.5508Z';
const ICON_DEL = 'M14.0977 3.30078C15.1292 3.30097 16.0089 4.05072 16.1719 5.06934L16.3691 6.30078H19.8008C20.2977 6.30089 20.7012 6.70418 20.7012 7.20117C20.701 7.69805 20.2977 8.10146 19.8008 8.10156H18.9014V18.4014C18.9012 20.0028 17.6025 21.3018 16.001 21.3018H8.00098C6.39947 21.3018 5.10078 20.0028 5.10059 18.4014L5.10059 8.10156H4.20117C3.7042 8.10156 3.30091 7.69812 3.30078 7.20117C3.30078 6.70412 3.70412 6.30078 4.20117 6.30078H7.63379L7.83105 5.06934C7.99407 4.05071 8.87274 3.30094 9.9043 3.30078H14.0977ZM6.90137 8.10156L6.90137 18.4014C6.90156 19.0087 7.39358 19.501 8.00098 19.501H16.001C16.6084 19.501 17.1004 19.0087 17.1006 18.4014V8.10156H6.90137ZM10.2012 9.90039C10.6981 9.90049 11.1014 10.3039 11.1016 10.8008V16.8008C11.1016 17.2978 10.6981 17.7011 10.2012 17.7012C9.70412 17.7012 9.30078 17.2978 9.30078 16.8008V10.8008C9.30091 10.3038 9.7042 9.90039 10.2012 9.90039ZM13.8008 9.90039C14.2978 9.90039 14.701 10.3038 14.7012 10.8008V16.8008C14.7012 17.2978 14.2978 17.7012 13.8008 17.7012C13.3038 17.7011 12.9004 17.2978 12.9004 16.8008V10.8008C12.9005 10.3039 13.3039 9.90049 13.8008 9.90039ZM9.9043 5.10156C9.75714 5.10172 9.63177 5.20822 9.6084 5.35352L9.45703 6.30078L14.5459 6.30078L14.3945 5.35352C14.3712 5.20822 14.2448 5.10175 14.0977 5.10156L9.9043 5.10156Z';
// 'rgb(1, 2, 3)' → '#010203'
function rgbHex(v) { const m = String(v).match(/\d+(\.\d+)?/g); if (!m || m.length < 3 || !/^rgb/.test(v)) return v; return '#' + m.slice(0, 3).map((n) => Math.round(+n).toString(16).padStart(2, '0')).join(''); }
let inkClip = null; // 올가미로 복사한 글씨 (앱을 켜 둔 동안 노트를 바꿔도 남아요)
export const __inkClip = () => inkClip; // 회귀 점검용
const _nsig = new WeakMap(); // 앱에 보낸 획의 모양 요약
// 앱이 붙여 보낸 획 번호(tok): 웹이 노트에 넣은 그 획을 앱에 알려 줄 때 같이 보내요 (12/6, 빠르게 쓸 때 임시 획 짝이 엇갈려 획이 사라지던 것)
const _ntok = new WeakMap();
const nativeId = (s) => { let id = _nid.get(s); if (!id) { id = ++_nidSeq; _nid.set(s, id); } return id; };
// 종이 위 본문 칸 (본문 칸 · 편집 미리 보기 같은 모양). items: [{ p, dash } | { slot: true }]
// 장을 넘겨 이어 고른 본문(12/9 민정님: 말라기 2:10-3:1)은 데이터는 장마다지만 한 칸으로: 제목 하나 · 사이 간격 없음 · 뒤 장 첫 절은 '3:1'
// passage-verses는 본문마다 하나씩이라(i번째 = i번째 본문) 다른 코드가 그대로 써요. h4는 묶음마다 하나 (data-pi = 묶음 첫 본문 번호)
function passageGroups(items) {
  const out = [];
  items.forEach((it, i) => { const g = out[out.length - 1], prev = items[i - 1]; if (g && !it.slot && prev && !prev.slot && !!prev.dash === !!it.dash && continues(prev.p, it.p)) g.push(i); else out.push([i]); });
  return out;
}
function passagesHTML(items) {
  return passageGroups(items).map((g) => {
    const it = items[g[0]];
    if (it.slot) return '<div class="pe-slot">왼쪽 성경에서 추가할 구절을 골라주세요</div>';
    const title = g.length > 1 ? groupText(g.map((i) => items[i].p)) : refText(it.p);
    return `<h4 data-pi="${g[0]}" data-pn="${g.length}"><span class="pb-t">${esc(title)}</span>${trTag(it.p)}</h4>
        ${g.map((i, k) => `<div class="passage-verses${items[i].dash ? ' pe-dash' : ''}${k ? ' pv-join' : ''}">${(items[i].p.text || []).map((v, j) => `<div class="row"><span class="vn">${v.n}</span><span>${esc(v.t)}</span></div>`).join('')}</div>`).join('')}`;
  }).join('<div style="height:14px"></div>');
}
const citeRs = new WeakMap();
const citeW = (c) => c.w || PAGE_W - 40; // 인용 상자 너비 (종이 단위, 기본은 가로 전체)
const citeX = (c) => (c.x ?? 20); // 인용 상자 왼쪽 (종이 단위)
const citeMaxX = (c) => PAGE_W - 20 - citeW(c);
// 인용마다 바뀌지 않는 이름 (글씨 묶음 표시에 써요)
const citeId = (c) => c.id || (c.id = 'c' + (c.t || 0).toString(36) + Math.random().toString(36).slice(2, 7));
function penKey(s) {
  const p = s.pts, n = p.length;
  return n + '|' + p[0] + ',' + p[1] + '|' + p[n - 3] + ',' + p[n - 2] + '|' + p[n >> 1] + '|' + s.w + '|' + (s.ps || '') + '|' + (s.po ? JSON.stringify(s.po) : '') + '|' + (s.sv || 0) + '|' + (s.np ? 1 : 0);
}
const round = (v) => Math.round(v * 10) / 10;

// ---------- 그리고 멈추면 도형으로 ----------
const HOLD_MS = 500, HOLD_SLOP = 5; // 펜슬을 멈춰도 아주 조금 흔들려서 3이면 멈춤으로 안 잡힐 때가 있었어요
// 손으로 그린 점들을 직선 · 원(정원) · 타원 · 다각형(삼각형 · 사각형 · 오각형 …) · 별 중 맞는 것으로 바꿔요. 맞는 게 없으면 null.
function snapShape(raw) {
  // 그리고 멈추면 (11/23 다시):
  //  1) 거의 곧은 선 → 직선 (수평·수직 근처면 딱 맞춤)
  //  2) 꺾어서 그린 선(세모·네모·ㄱ·ㄷ·지그재그 …) → 각 구간을 곧은 선으로. 끝이 시작점 근처면 닫힌 도형
  //     멈춘 뒤 누른 채로 움직이면 마지막 꼭짓점이 펜을 따라오고, 시작점에 가까이 대면 붙어요
  //  3) 둥글게 거의 한 바퀴 → 원·타원 (그린 기울기 그대로)
  const P = [];
  let prSum = 0;
  for (let i = 0; i < raw.length; i += 3) { P.push([raw[i], raw[i + 1]]); prSum += raw[i + 2]; }
  if (P.length < 4) return null;
  const pr = Math.round((prSum / P.length) * 100) / 100;
  let len = 0;
  for (let i = 1; i < P.length; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  if (len < 20) return null;
  const xs = P.map((q) => q[0]), ys = P.map((q) => q[1]);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const a = P[0], b = P[P.length - 1];
  // 원은 0.01 단위까지 (0.1로 반올림하면 크게 확대했을 때 계단처럼 지글거렸어요)
  const out = (list, kind, verts) => { const o = [], rr = kind === 'ellipse' ? (v) => Math.round(v * 100) / 100 : round; for (const [x, y] of list) o.push(rr(x), rr(y), pr); o.kind = kind; o.verts = verts; return o; };
  const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
  // 1) 직선
  // 직선 판정은 그은 길이 대신 '처음·끝 거리 ≈ 전체 크기'로 봐요.
  // 펜슬은 멈춰 있어도 미세하게 떨려서 길이가 부풀어, 아이패드에서만 직선으로 안 잡혔어요 (마우스는 안 떨려서 됐어요)
  if (ab > 0.85 * size) {
    // 펜을 댈 때·뗄 때 생기는 작은 갈고리는 빼고 봐요
    const cut = Math.floor(P.length * 0.08), mid = P.slice(cut, P.length - cut);
    const dev = Math.max(...(mid.length > 2 ? mid : P).map((q) => segDist(q, a, b)));
    if (dev < Math.max(5, ab * 0.1)) { const e = axisSnap(a, b); return out(sampleSeg(a, e), 'line', [a, e]); }
  }
  const closedish = ab < Math.max(14, size * 0.25);
  // 2) 꺾은선: 큰 꺾임만 꼭짓점으로 (짧은 흔들림·작은 꺾임은 무시)
  let poly = null;
  for (const f of [0.12, 0.09, 0.07]) {
    const eps = Math.max(3, size * f);
    let vs = closedish ? cleanLoop(polyVertices(P, eps), size) : dropSmallTurns(rdp(P, eps), size * 0.12);
    if (vs.length < 3 || vs.length > (closedish ? 6 : 8)) { if (!(closedish && vs.length === 10)) continue; }
    const segs = closedish ? vs.map((q, i) => [q, vs[(i + 1) % vs.length]]) : vs.slice(0, -1).map((u, k) => [u, vs[k + 1]]);
    let err = 0;
    for (const q of P) err += Math.min(...segs.map(([u, v]) => segDist(q, u, v)));
    err /= P.length * size;
    if (err < 0.045 && (!poly || vs.length < poly.vs.length)) poly = { vs, err };
  }
  // 3) 원·타원
  const ell = fitEllipse(P);
  const sweep = ell ? angleSweep(P, ell.c) : 0;
  const round_ = ell && ell.err < 0.12 && sweep > 1.45 * Math.PI;
  // 둥근 모양이면 원이 우선 (꼭짓점이 많거나, 다각형보다 원이 더 잘 맞을 때)
  const preferCircle = round_ && (!poly || poly.vs.length > 6 || ell.err < poly.err * 2.5);
  if (poly && !preferCircle) {
    if (closedish) {
      // 닫힌 도형: 시작·끝 위치와 상관없이 꼭짓점끼리 이어서 닫아요 (튀어나온 꼬리 없이)
      let vs = poly.vs.map((q) => q.slice());
      if (vs.length === 4) vs = squareUp(vs); // 네 각이 거의 직각이면 반듯한 네모 (기울기는 그린 대로)
      let k = 0;
      vs.forEach((q, i) => { if (Math.hypot(q[0] - a[0], q[1] - a[1]) < Math.hypot(vs[k][0] - a[0], vs[k][1] - a[1])) k = i; });
      const loop = [...vs.slice(k), ...vs.slice(0, k)];
      loop.push(loop[0].slice());
      const po = out(chainPts(loop), 'closed-poly', loop);
      // 늘리는 방향 기준: 네모면 그 기울기, 아니면 가로·세로
      po.rot = vs.length === 4 ? (((Math.atan2(vs[1][1] - vs[0][1], vs[1][0] - vs[0][0]) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2)) : 0;
      return po;
    }
    const vs = poly.vs.map((q) => q.slice());
    vs[0] = a.slice(); vs[vs.length - 1] = b.slice();
    return out(chainPts(vs), 'open', vs);
  }
  if (!round_) return null;
  let { c, rx, ry, rot } = ell;
  if (Math.abs(rx - ry) / Math.max(rx, ry) < 0.12) rx = ry = (rx + ry) / 2;
  // 원은 아주 촘촘한 점으로 (확대해도 짧은 직선이 이어진 것처럼 보이지 않게)
  const n = Math.max(120, Math.round((2 * Math.PI * Math.max(rx, ry)) / 0.6));
  const start = Math.atan2(a[1] - c[1], a[0] - c[0]) - rot, dir = turnDir(P), cs = Math.cos(rot), sn = Math.sin(rot);
  const o = [];
  for (let i = 0; i <= n; i++) { const t = start + dir * (i / n) * Math.PI * 2, ex = rx * Math.cos(t), ey = ry * Math.sin(t); o.push([c[0] + ex * cs - ey * sn, c[1] + ex * sn + ey * cs]); }
  const eo = out(o, 'ellipse', null); eo.rot = rot; return eo;
}
// 꼭짓점 사이를 촘촘한 점으로 (그리기·지우개가 정확하게 닿도록)
function chainPts(vs) {
  const o = [];
  for (let i = 0; i < vs.length - 1; i++) o.push(...sampleSeg(vs[i], vs[i + 1], 2).slice(i ? 1 : 0));
  return o;
}
// 닫힌 꼭짓점 고리 정리: 작은 꺾임(35° 미만)과 아주 짧은 변(전체의 12% 미만)의 꼭짓점은 빼요
function cleanLoop(vs, size) {
  vs = vs.slice();
  for (let changed = true; changed && vs.length > 3;) {
    changed = false;
    for (let i = 0; i < vs.length && vs.length > 3; i++) {
      const p0 = vs[(i - 1 + vs.length) % vs.length], p1 = vs[i], p2 = vs[(i + 1) % vs.length];
      const v1 = [p1[0] - p0[0], p1[1] - p0[1]], v2 = [p2[0] - p1[0], p2[1] - p1[1]];
      const turn = Math.abs(Math.atan2(v1[0] * v2[1] - v1[1] * v2[0], v1[0] * v2[0] + v1[1] * v2[1]));
      if (turn < 35 * DEG || Math.hypot(v1[0], v1[1]) < size * 0.12) { vs.splice(i, 1); changed = true; i--; }
    }
  }
  return vs;
}
// 네 각이 모두 직각에 가까우면(±20°) 반듯한 직사각형으로. 기울기는 그린 대로, 수평·수직 8° 안이면 딱 맞춤
function squareUp(vs) {
  const ang = (u, v) => Math.atan2(v[1] - u[1], v[0] - u[0]);
  for (let i = 0; i < 4; i++) {
    const p0 = vs[(i + 3) % 4], p1 = vs[i], p2 = vs[(i + 1) % 4];
    const a1 = ang(p1, p0), a2 = ang(p1, p2);
    let d = Math.abs(a1 - a2) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d;
    if (Math.abs(d - Math.PI / 2) > 20 * DEG) return vs;
  }
  // 변 방향 평균으로 회전각 (90° 단위로 접어서)
  let sx = 0, sy = 0;
  for (let i = 0; i < 4; i++) { const t = ang(vs[i], vs[(i + 1) % 4]) * 4; sx += Math.cos(t); sy += Math.sin(t); }
  let rot = Math.atan2(sy, sx) / 4;
  const g = ((rot % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
  if (g < 8 * DEG) rot -= g; else if (Math.PI / 2 - g < 8 * DEG) rot += Math.PI / 2 - g;
  const c = [avg(vs.map((q) => q[0])), avg(vs.map((q) => q[1]))], cs = Math.cos(rot), sn = Math.sin(rot);
  const loc = vs.map(([x, y]) => [(x - c[0]) * cs + (y - c[1]) * sn, -(x - c[0]) * sn + (y - c[1]) * cs]);
  const hw = (Math.max(...loc.map((q) => q[0])) - Math.min(...loc.map((q) => q[0]))) / 2;
  const hh = (Math.max(...loc.map((q) => q[1])) - Math.min(...loc.map((q) => q[1]))) / 2;
  const ox = (Math.max(...loc.map((q) => q[0])) + Math.min(...loc.map((q) => q[0]))) / 2, oy = (Math.max(...loc.map((q) => q[1])) + Math.min(...loc.map((q) => q[1]))) / 2;
  // 그린 순서(방향)를 지켜서 꼭짓점을 돌려줘요
  const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [c[0] + (x + ox) * cs - (y + oy) * sn, c[1] + (x + ox) * sn + (y + oy) * cs]);
  const order = corners.map((q) => vs.reduce((bi, v, i) => (Math.hypot(v[0] - q[0], v[1] - q[1]) < Math.hypot(vs[bi][0] - q[0], vs[bi][1] - q[1]) ? i : bi), 0));
  const res = vs.map((_, i) => corners[order.indexOf(i)] || vs[i]);
  return res;
}
// 거의 일직선으로 이어지는 꼭짓점은 빼요 (손 떨림으로 생긴 잔 꺾임)
function dropSmallTurns(vs, eps) {
  vs = vs.slice();
  for (let changed = true; changed && vs.length > 2;) {
    changed = false;
    for (let i = 1; i < vs.length - 1; i++) {
      const p0 = vs[i - 1], p1 = vs[i], p2 = vs[i + 1];
      const v1 = [p1[0] - p0[0], p1[1] - p0[1]], v2 = [p2[0] - p1[0], p2[1] - p1[1]];
      const turn = Math.abs(Math.atan2(v1[0] * v2[1] - v1[1] * v2[0], v1[0] * v2[0] + v1[1] * v2[1]));
      if (turn < 20 * DEG || Math.hypot(v1[0], v1[1]) < eps * 0.8) { vs.splice(i, 1); changed = true; i--; }
    }
  }
  return vs;
}
// 타원 맞춤: 가운데·기울기는 점들의 퍼짐(공분산)으로, 반지름은 그 축으로 투영한 거리로
function fitEllipse(P) {
  const n = P.length;
  const cx = avg(P.map((q) => q[0])), cy = avg(P.map((q) => q[1]));
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of P) { sxx += (x - cx) ** 2; syy += (y - cy) ** 2; sxy += (x - cx) * (y - cy); }
  const rot = 0.5 * Math.atan2(2 * sxy, sxx - syy), cs = Math.cos(rot), sn = Math.sin(rot);
  const loc = P.map(([x, y]) => [(x - cx) * cs + (y - cy) * sn, -(x - cx) * sn + (y - cy) * cs]);
  const rx = (Math.max(...loc.map((q) => q[0])) - Math.min(...loc.map((q) => q[0]))) / 2;
  const ry = (Math.max(...loc.map((q) => q[1])) - Math.min(...loc.map((q) => q[1]))) / 2;
  if (rx < 4 || ry < 4) return null;
  const ox = (Math.max(...loc.map((q) => q[0])) + Math.min(...loc.map((q) => q[0]))) / 2, oy = (Math.max(...loc.map((q) => q[1])) + Math.min(...loc.map((q) => q[1]))) / 2;
  const c = [cx + ox * cs - oy * sn, cy + ox * sn + oy * cs];
  const err = loc.reduce((s2, [x, y]) => s2 + Math.abs(Math.hypot((x - ox) / rx, (y - oy) / ry) - 1), 0) / n;
  return { c, rx, ry, rot, err };
}
// 가운데를 기준으로 몇 도를 돌았는지 (원을 거의 다 그렸는지 보려고)
function angleSweep(P, c) {
  let tot = 0, prev = Math.atan2(P[0][1] - c[1], P[0][0] - c[0]);
  for (let i = 1; i < P.length; i++) { const t = Math.atan2(P[i][1] - c[1], P[i][0] - c[0]); let d = t - prev; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; tot += d; prev = t; }
  return Math.abs(tot);
}
const avg = (arr) => arr.reduce((s, v) => s + v, 0) / arr.length;
const DEG = Math.PI / 180;
// 대충 그린 꼭짓점 → 반듯한 도형 (굿노트처럼 '정리된' 모양)
//  삼각형: 밑변이 거의 수평이면 이등변(꼭대기가 한쪽 끝 근처면 직각), 아니면 정삼각형
//  사각형: 직사각형(비율이 비슷하면 정사각형), 꼭짓점이 상자 변 가운데에 있으면 마름모. 거의 수평이면 가로세로로
//  꼭짓점 5개 이상: 정다각형 (별은 반듯한 별)
function regularShape(vs, [x0, y0, x1, y1]) {
  const n = vs.length;
  const c = [avg(vs.map((q) => q[0])), avg(vs.map((q) => q[1]))];
  const ang = (u, v) => Math.atan2(v[1] - u[1], v[0] - u[0]);
  const nearAxis = (t, tol = 15 * DEG) => { const g = Math.abs(t) % (Math.PI / 2); return g < tol || g > Math.PI / 2 - tol; };
  const ring = (k, r, a0, rr = null) => Array.from({ length: k }, (_, i) => { const t = a0 + (i * 2 * Math.PI) / k, R = rr ? rr[i % 2] : r; return [c[0] + R * Math.cos(t), c[1] + R * Math.sin(t)]; });
  // 회전은 '위쪽이 꼭짓점' 또는 '밑변이 수평'에 가까우면 그쪽으로 맞춰요
  const snapRot = (a0, k) => { const step = Math.PI / k, up = -Math.PI / 2; const d = ((a0 - up) % (2 * step) + 2 * step) % (2 * step); return d < 12 * DEG || d > 2 * step - 12 * DEG ? up + Math.round((a0 - up) / (2 * step)) * 2 * step : a0; };
  if (n === 3) {
    for (let i = 0; i < 3; i++) {
      const u = vs[i], v = vs[(i + 1) % 3], apex = vs[(i + 2) % 3];
      if (!nearAxis(ang(u, v)) || Math.abs(u[1] - v[1]) > Math.abs(u[0] - v[0])) continue; // 수평에 가까운 밑변
      const baseY = (u[1] + v[1]) / 2, left = Math.min(u[0], v[0]), right = Math.max(u[0], v[0]);
      const w = right - left;
      let ax = (left + right) / 2;
      if (Math.abs(apex[0] - left) < w * 0.2) ax = left; else if (Math.abs(apex[0] - right) < w * 0.2) ax = right; // 직각삼각형
      return [[left, baseY], [right, baseY], [ax, apex[1]]];
    }
    const r = avg(vs.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1])));
    return ring(3, r, snapRot(Math.atan2(vs[0][1] - c[1], vs[0][0] - c[0]), 3));
  }
  if (n === 4) {
    const w = x1 - x0, h = y1 - y0;
    // 마름모: 꼭짓점이 상자 각 변의 가운데 근처
    const mids = [[(x0 + x1) / 2, y0], [x1, (y0 + y1) / 2], [(x0 + x1) / 2, y1], [x0, (y0 + y1) / 2]];
    if (vs.every((q) => mids.some((m) => Math.hypot(q[0] - m[0], q[1] - m[1]) < Math.max(w, h) * 0.18))) {
      if (Math.abs(w - h) / Math.max(w, h) < 0.15) { const s2 = (w + h) / 4; return [[c[0], c[1] - s2], [c[0] + s2, c[1]], [c[0], c[1] + s2], [c[0] - s2, c[1]]]; }
      return mids;
    }
    // 직사각형: 첫 변 방향으로 돌린 상자
    let t = ang(vs[0], vs[1]);
    if (nearAxis(t, 20 * DEG)) t = 0;
    const cos = Math.cos(t), sin = Math.sin(t);
    const loc = vs.map((q) => [(q[0] - c[0]) * cos + (q[1] - c[1]) * sin, -(q[0] - c[0]) * sin + (q[1] - c[1]) * cos]);
    let hw = (Math.max(...loc.map((q) => q[0])) - Math.min(...loc.map((q) => q[0]))) / 2;
    let hh = (Math.max(...loc.map((q) => q[1])) - Math.min(...loc.map((q) => q[1]))) / 2;
    if (Math.abs(hw - hh) / Math.max(hw, hh) < 0.12) hw = hh = (hw + hh) / 2; // 정사각형
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [c[0] + x * cos - y * sin, c[1] + x * sin + y * cos]);
  }
  const r = vs.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1]));
  if (n === 10) {
    const odd = r.filter((_, i) => i % 2), even = r.filter((_, i) => i % 2 === 0);
    const [ro, ri, off] = avg(even) > avg(odd) ? [avg(even), avg(odd), 0] : [avg(odd), avg(even), 1];
    if (ri / ro < 0.75) {
      const a0 = snapRot(Math.atan2(vs[off][1] - c[1], vs[off][0] - c[0]), 5);
      return ring(10, 0, a0 - 0, null).map((_, i) => { const tt = a0 + (i * Math.PI) / 5, R = i % 2 ? ro * 0.38 : ro; return [c[0] + R * Math.cos(tt), c[1] + R * Math.sin(tt)]; });
    }
  }
  return ring(n, avg(r), snapRot(Math.atan2(vs[0][1] - c[1], vs[0][0] - c[0]), n));
}
// 그린 방향 (시계/반시계)
function turnDir(P) {
  let area = 0;
  for (let i = 0; i < P.length; i++) { const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length]; area += x1 * y2 - x2 * y1; }
  return area >= 0 ? 1 : -1;
}
// 닫힌 획에서 꼭짓점 찾기: 단순화한 뒤, 거의 일직선인 꼭짓점과 너무 가까운 꼭짓점을 빼요
function polyVertices(P, eps) {
  let far = 0;
  P.forEach((q, i) => { if (Math.hypot(q[0] - P[0][0], q[1] - P[0][1]) > Math.hypot(P[far][0] - P[0][0], P[far][1] - P[0][1])) far = i; });
  let vs = [...rdp(P.slice(0, far + 1), eps).slice(0, -1), ...rdp(P.slice(far), eps).slice(0, -1)];
  for (let changed = true; changed && vs.length > 3;) {
    changed = false;
    for (let i = 0; i < vs.length && vs.length > 3; i++) {
      const p0 = vs[(i - 1 + vs.length) % vs.length], p1 = vs[i], p2 = vs[(i + 1) % vs.length];
      const close = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < eps * 1.2;
      const straight = segDist(p1, p0, p2) < eps * 0.6;
      if (close || straight) { vs.splice(i, 1); changed = true; i--; }
    }
  }
  return vs;
}
// 직선이 수평·수직에서 8° 안쪽이면 딱 수평·수직으로 (시작점 기준, 길이는 그대로)
const AXIS_SNAP = (8 * Math.PI) / 180;
function axisSnap(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), t = Math.atan2(dy, dx);
  for (const k of [0, Math.PI / 2, Math.PI, -Math.PI / 2, -Math.PI]) {
    if (Math.abs(t - k) < AXIS_SNAP) return [a[0] + L * Math.round(Math.cos(k)), a[1] + L * Math.round(Math.sin(k))];
  }
  return b;
}
function sampleSeg(a, b, step = 4) {
  const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
  const o = [];
  for (let i = 0; i <= n; i++) o.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  return o;
}
function segDist(q, u, v) {
  const dx = v[0] - u[0], dy = v[1] - u[1], l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((q[0] - u[0]) * dx + (q[1] - u[1]) * dy) / l2));
  return Math.hypot(q[0] - u[0] - t * dx, q[1] - u[1] - t * dy);
}
function rdp(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const a = pts[0], b = pts[pts.length - 1];
  let idx = 0, max = 0;
  for (let i = 1; i < pts.length - 1; i++) { const d = segDist(pts[i], a, b); if (d > max) { max = d; idx = i; } }
  if (max <= eps) return [a, b];
  return [...rdp(pts.slice(0, idx + 1), eps).slice(0, -1), ...rdp(pts.slice(idx), eps)];
}
export { snapShape as _snapShapeForTest };
// 도형으로 바뀐 순간의 상태. 누른 채로 움직이면 이걸 기준으로 바꿔요
//  직선: 시작점 고정, 끝점이 펜을 따라와요 / 열린 꺾은선: 마지막 꼭짓점이 펜을 따라오고 시작점에 가까이 가면 붙어서 닫혀요
//  닫힌 도형·원: 가운데를 기준으로 크기·각도
function shapeState(pts, raw) {
  const n = pts.length / 3;
  let cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i += 3) { cx += pts[i]; cy += pts[i + 1]; }
  const kind = pts.kind || 'closed';
  const ref = [raw[raw.length - 3], raw[raw.length - 2]];
  return { kind, line: kind === 'line', verts: pts.verts, rot: pts.rot || 0, base: pts.slice(), c: kind === 'line' ? [pts[0], pts[1]] : [cx / n, cy / n], ref, p: pts[2] };
}
const MERGE_DIST = 14; // 끝점을 시작점에 이만큼(종이 단위) 가까이 대면 붙어요
function shapeAt(sh, x, y) {
  const [cx, cy] = sh.c;
  if (sh.kind === 'line') {
    const out = [], N = 24;
    [x, y] = axisSnap([cx, cy], [x, y]);
    for (let i = 0; i <= N; i++) out.push(round(cx + ((x - cx) * i) / N), round(cy + ((y - cy) * i) / N), sh.p);
    return out;
  }
  if (sh.kind === 'open' && sh.verts) {
    // 마지막 꼭짓점(펜 끝)이 펜을 따라와요. 시작점에 가까이 대면 붙어서 닫혀요
    const vs = sh.verts.slice(0, -1).map((q) => q.slice()), s0 = vs[0];
    // 시작점에 한 번 붙으면 계속 붙어 있어요. 그다음부터는 붙은 꼭짓점(시작=끝)만 펜을 따라 움직여요 (굿노트처럼, 11/23)
    if (!sh.joined && Math.hypot(x - s0[0], y - s0[1]) < MERGE_DIST) sh.joined = true;
    if (sh.joined) { vs[0] = [x, y]; vs.push(vs[0]); }
    else vs.push([x, y]);
    const out = [];
    for (const q of chainPts(vs)) out.push(round(q[0]), round(q[1]), sh.p);
    return out;
  }
  // 닫힌 도형·원 (굿노트처럼): 펜 반대쪽을 고정하고, 펜 쪽을 잡아당기듯 가로·세로를 따로 늘려요 (비율이 펜 위치대로 바뀜)
  return stretchShape(sh.base, [cx, cy], sh.ref, [x, y], sh.rot || 0);
}
function stretchShape(base, c, ref, pen, rot) {
  // 도형 테두리 상자(기울기 기준)에서 펜 쪽 모서리를 잡고, 대각선 반대 모서리는 꼼짝 않게 고정해요
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const toL = (x, y) => [x * cs + y * sn, -x * sn + y * cs];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < base.length; i += 3) { const [u, v] = toL(base[i], base[i + 1]); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
  const R = toL(ref[0], ref[1]), Pn = toL(pen[0], pen[1]);
  const hx = R[0] >= (x0 + x1) / 2 ? x1 : x0, hy = R[1] >= (y0 + y1) / 2 ? y1 : y0; // 펜 쪽 모서리
  const ax = hx === x1 ? x0 : x1, ay = hy === y1 ? y0 : y1; // 고정 모서리
  const lim = (v) => Math.sign(v || 1) * Math.min(40, Math.max(0.02, Math.abs(v)));
  // 펜이 모서리에서 조금 떨어져 끝났어도 그 차이만큼 유지해서 튀지 않게
  const W = hx - ax, H = hy - ay;
  let sx = Math.abs(W) > 4 ? (Pn[0] - (R[0] - hx) - ax) / W : null, sy = Math.abs(H) > 4 ? (Pn[1] - (R[1] - hy) - ay) / H : null;
  if (sx == null) sx = sy ?? 1; if (sy == null) sy = sx;
  sx = lim(sx); sy = lim(sy);
  const f = (v) => Math.round(v * 100) / 100; // 원도 매끄럽게 (0.01 단위)
  const out = [];
  for (let i = 0; i < base.length; i += 3) {
    const [u, v] = toL(base[i], base[i + 1]), X = ax + (u - ax) * sx, Y = ay + (v - ay) * sy;
    out.push(f(X * cs - Y * sn), f(X * sn + Y * cs), base[i + 2]);
  }
  return out;
}
// iPad 앱: 네이티브 펜이 '멈춤'을 알려 오면 도형으로 바꿔 줘요 (좌표는 화면, scale로 종이 단위로 바꿔 계산)
export function snapForNative(flat, scale) {
  const P = [];
  for (let i = 0; i < flat.length; i += 3) P.push(flat[i] / scale, flat[i + 1] / scale, flat[i + 2]);
  const pts = snapShape(P);
  if (!pts) return null;
  const back = (a) => a.map((v, i) => (i % 3 === 2 ? v : v * scale));
  return { line: pts.kind === 'line', kind: pts.kind, rot: pts.rot || 0, verts: pts.verts ? pts.verts.flatMap(([x, y]) => [x * scale, y * scale]) : null, merge: MERGE_DIST * scale, pts: back(pts) };
}
// 예전 획: np(필압 끔) → 볼펜, 표시 없음 → 만년필(그때 기본이 필압 켜짐)
const penStyleOf = (s) => s.ps || (s.np ? 'ball' : 'fountain');
// 펜 종류 + 세부 설정 → 그리는 방식. po가 없는 예전 획은 그때 모양 그대로.
// 펜 점 준비 (그리기와 점검이 같은 계산을 써요): 종이 단위 → 기준 굵기 단위로 키우고, 끝 정리 · 다듬기
function penPrep(s) {
  const p = s.pts, st = penStyleOf(s), o = styleOpts(st, s.po, !s.sv);
  const size = s.w * 1.25 * o.scale, k = REF_SIZE / size;
  let pts = [];
  for (let i = 0; i < p.length; i += 3) pts.push([p[i] * k, p[i + 1] * k, p[i + 2]]);
  // 펜이 막 닿아 점이 하나뿐일 때 (12/9 민정님: 첫 점이 튐): 다듬기 계산은 점 하나면 오른쪽 아래로 (펜 굵기 쯤) 가짜 점을 붙여서
  // 첫 프레임에 늘 대각선 덩어리가 생겼다가 다음 점이 오면 사라졌어요. 새 획은 제자리 점으로 (앱 lumenPenPath 와 같음)
  if (s.sv >= 3 && pts.length === 1) pts.push([pts[0][0] + 0.001, pts[0][1], pts[0][2]]);
  if (s.sv) pts = cleanPenEnd(pts, s.sv >= 3, s.sv === 4); // 펜을 멈출 때 끝에 몰린 점·되돌아온 잔떨림 정리 (세로 획 끝이 잘록했다 뭉치던 것, 11/23)
  if (st === 'ball') pts = pts.map((q) => [q[0], q[1], 0.5]); // 볼펜은 힘과 상관없이 같은 굵기 (끝 정리에는 실제 힘을 써요)
  if (s.po && !o.legacy && st !== 'ball' && !s.sh) startPressure(pts);
  if (s.sv === 4 && !s.sh) {
    // 새 획(sv 4, 12/9 민정님: 보정 100%인데 안 매끄러움 · 보정 0인데 앞 글씨가 움직임): 끈 당기기 보정
    // 그려지는 점은 펜이 '끈 길이' 넘게 멀어질 때만 펜 쪽으로 끌려와요(손떨림은 끈 안에서 흡수). 끝은 늘 지금 펜 자리.
    // 이미 그린 점은 다시 계산하지 않아요: 지나간 자리는 절대 안 움직이고, 뗀 뒤도 쓰는 중과 같아요
    const stab = Math.max(0, Math.min(100, s.po?.stab ?? 50)) / 100;
    pts = ropeSmooth(pts, stab * ROPE_MAX * k);
    if (o.sigma) { gaussSmooth(pts, Math.max(1, stab * 3), true, 0); smoothPressureCausal(pts); }
  } else if (o.sigma && !s.sh) { gaussSmooth(pts, o.sigma, s.sv >= 3, s.sv === 5 ? 99 : FIX_AHEAD); smoothPressure(pts); } // sv 5 = 예전 보정(앞뒤 섞기) + 12/9 고친 것들
  if (o.flat) applyFlatNib(pts, o.flat);
  return { st, o: s.sv === 4 ? { ...o, stream: 0 } : o, k, pts };
}
// 점검용: 새 획(sv 2·3) 가운데 선 (종이 단위). 쓰는 중 한 점씩 늘려 가며 지나간 자리가 움직이는지 재요 (12/9)
export function penCenterForTest(s) {
  const { o, k, pts } = penPrep(s);
  return getStrokePoints(pts, strokeOpts(o, true, true, s.sv >= 3)).map((q) => [q.point[0] / k, q.point[1] / k]);
}
function styleOpts(st, po, legacy = false) {
  if (!po) return { ball: { scale: 1, thinning: 0, taper: 0, stream: 0.5 }, fountain: { scale: 1, thinning: 0.6, taper: 0, stream: 0.5 }, brush: { scale: 1.4, thinning: 0.75, taper: 14, stream: 0.5 } }[st];
  // 손떨림 보정 (11/22, 굿노트처럼): 선 끝은 펜촉에 바로 붙어 따라오고(stream 작게), 지나온 부분을 앞뒤 점과 고르게 다듬어요(sigma).
  // 예전 획(sv 없음)은 그때 방식(늦게 따라오는 stream) 그대로 그려요
  // 0%면 쓰는 그대로 (굿노트처럼): 따라오는 지연(stream)과 외곽 다듬기(smooth)를 보정 값에 맞춰요. 50%가 예전 기본값과 같아요 (11/23)
  const stream = legacy ? 0.25 + (po.stab / 100) * 0.6 : (po.stab / 100) * 0.3;
  // 보정 0%여도 아주 약하게(1)는 다듬어요. 펜슬 점의 미세한 떨림 때문에 선이 군데군데 끊겨 보였어요
  const sigma = legacy ? 0 : Math.max(1, (po.stab / 100) * 6);
  const smooth = legacy ? 0.6 : 0.3 + (po.stab / 100) * 0.6;
  if (legacy) return { ...styleOptsBody(st, po, stream, sigma), legacy: true, smooth };
  return { ...styleOptsBody(st, po, stream, sigma), smooth };
}
function styleOptsBody(st, po, stream, sigma) {
  if (st === 'ball') return { scale: 1, thinning: 0, taper: 0, stream, sigma };
  if (st === 'fountain') {
    const flat = (po.flat || 0) / 100;
    return { scale: 1, thinning: Math.max(0.2 + (po.pressure / 100) * 0.8, 0.85 * flat), taper: (po.sharp / 100) * 12, stream, flat, sigma };
  }
  return { scale: 1.4, thinning: 0.8, taper: (po.sharp / 100) * 26, stream, sigma };
}
// 펜슬은 닿는 첫 순간 누르는 힘이 0에 가깝게 잡혀서 선 시작이 가늘게 나왔다 굵어졌어요(페이드인처럼).
// 처음 몇 점은 그다음 점들의 힘까지 보고 큰 쪽을 써서, 누르는 순간부터 제 굵기로 시작해요
function startPressure(pts) {
  const K = Math.min(6, pts.length);
  let m = 0;
  for (let i = 0; i < K; i++) m = Math.max(m, pts[i][2]);
  for (let i = 0; i < K; i++) pts[i][2] = Math.max(pts[i][2], m);
}
// 끈 당기기 (sv 4): 끈 길이 L(REF 단위)보다 펜이 멀어질 때만 그리는 점이 펜 쪽으로 따라가요. 마지막은 지금 펜 자리
export const ROPE_MAX = 6;
const PALM_MS = 1500; // 펜슬을 쓴 뒤 이 시간 안의 손가락 터치는 손바닥으로 봐요
// 손떨림 보정 방식 (12/9 베타 비교): old = 예전(128 이전처럼 앞뒤 점을 섞어 다듬음 · 펜 끝 가까운 점은 쓰는 동안 조금 움직임) = sv 5
// rope = 끈 당기기(지나간 자리 절대 안 움직임) = sv 4. 새로 쓰는 획부터 바뀌어요. 앱은 inkConfig.stabMode 로 같은 방식으로 그려요
export const STAB_MODES = [['old', '예전 보정'], ['rope', '끈 당기기']];
export const stabMode = () => (settings.stabMode === 'rope' ? 'rope' : 'old');
const newPenSv = () => (stabMode() === 'rope' ? 4 : 5); // 보정 100%일 때 끈 길이 (종이 단위 pt). 앱 LUMEN_ROPE_MAX 와 같아요
function ropeSmooth(pts, L) {
  if (!(L > 0) || pts.length < 3) return pts;
  let c = pts[0];
  const out = [c];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i], dx = p[0] - c[0], dy = p[1] - c[1], d = Math.hypot(dx, dy);
    if (d > L) { c = [p[0] - (dx * L) / d, p[1] - (dy * L) / d, p[2]]; out.push(c); }
  }
  const last = pts[pts.length - 1], z = out[out.length - 1];
  if (Math.hypot(last[0] - z[0], last[1] - z[1]) > 0.01) out.push(last);
  return out;
}
// 누르는 힘 다듬기 (sv 4): 지나온 점만 봐요 (앞 점을 보면 다음 점이 올 때 지나간 굵기가 바뀌어요)
function smoothPressureCausal(pts) {
  for (let i = pts.length - 1; i >= 1; i--) pts[i][2] = (pts[i - 1][2] + 3 * pts[i][2]) / 4;
}
// 누르는 힘이 한두 점만 뚝 떨어지면 선이 끊겨 보여서, 앞뒤 점과 살짝 섞어요
function smoothPressure(pts) {
  if (pts.length < 3) return;
  const z = pts.map((q) => q[2]);
  for (let i = 1; i < pts.length - 1; i++) pts[i][2] = (z[i - 1] + 2 * z[i] + z[i + 1]) / 4;
}
// 지나온 점을 앞뒤로 고르게 다듬기 (양 끝 점은 그대로, 끝에 가까울수록 덜 다듬어서 펜촉 쪽은 바로 붙어 있어요)
// 획 끝 정리 (앱 LumenInk.swift cleanPenEnd 와 같음): 좌표는 REF_SIZE 기준 단위
//  1) 거의 같은 자리에 몰린 점은 하나로 (멈추며 뗄 때 끝에 점이 몰려 방향이 흔들렸어요)
//  2) 끝에서 진행 방향과 크게 꺾이거나 되돌아온 짧은 점은 빼요 (그 자리에서 선이 잘록해졌다 뭉쳐 보였어요)
export const cleanPenEndForTest = (pts) => cleanPenEnd(pts); // 점검용
// 펜을 떼며 미끄러진 끝 (12/7 볼펜 끝 삐침, 앱 lumenSlipTail 과 같음): 쓰는 중에 바로 알아보고 그리지도, 저장하지도 않아요 (쓰는 중 = 뗀 뒤).
// 끝의 짧은 꼬리(펜 굵기 w 이하)가 ① 앞 구간 최대 힘의 60% 아래로 힘이 빠지고 ② 쓰던 방향에서 30° 넘게 비껴가면 미끄러짐.
// 힘을 준 채 꺾는 획(ㄱ)·작은 원은 그대로. 그리는 방식은 그대로라 예전 글씨는 안 바뀌어요. 돌려주는 값 = 끝에서 뺄 점 수
export function slipTail(p, w) {
  const n = p.length / 3;
  if (n < 5 || !(w > 0)) return 0;
  const X = (i) => p[i * 3], Y = (i) => p[i * 3 + 1], Z = (i) => p[i * 3 + 2], dist = (i, j) => Math.hypot(X(j) - X(i), Y(j) - Y(i));
  let best = 0, tl = 0;
  for (let k = 1; k <= Math.min(10, n - 3); k++) {
    const a = n - 1 - k;
    tl += dist(a, a + 1);
    if (tl > w) break;
    let b = a, d = 0, pRef = Z(a);
    while (b > 0 && d < w * 0.8) { d += dist(b - 1, b); b--; pRef = Math.max(pRef, Z(b)); }
    if (d < w * 0.8) break; // 너무 짧은 획은 판단 안 해요
    let low = true;
    for (let m = a + 1; m < n; m++) if (Z(m) >= pRef * 0.6) { low = false; break; }
    if (!low) continue;
    const rx = X(a) - X(b), ry = Y(a) - Y(b), rl = Math.hypot(rx, ry), tx = X(n - 1) - X(a), ty = Y(n - 1) - Y(a), tlen = Math.hypot(tx, ty);
    const cos = tlen < 1e-6 || rl < 1e-6 ? -1 : (rx * tx + ry * ty) / (rl * tlen);
    if (cos < 0.866) best = k;
  }
  return best;
}
// 펜이 닿으며 미끄러진 시작 (12/7 민정님: 끝을 고치니 시작 삐침이 거슬림): 끝과 같은 규칙을 거꾸로 (앱 lumenSlipHead 와 같음)
export function slipHead(p, w) {
  const r = [];
  for (let i = p.length - 3; i >= 0; i -= 3) r.push(p[i], p[i + 1], p[i + 2]);
  return slipTail(r, w);
}
// 끝만(약하게) (12/8 민정님: 삐침 수정 뒤 원이 안 닫히고 시작·끝이 사라짐): 아주 짧은 꼬리(펜 굵기 절반 이하)가
// 90° 넘게 꺾였을 때만 빼요. 시작점 근처로 돌아오는 획(원·ㅇ)은 아예 안 건드려요. 앱 lumenSlipTailWeak 와 같음
export function slipTailWeak(p, w) {
  const n = p.length / 3;
  if (n < 5 || !(w > 0)) return 0;
  const X = (i) => p[i * 3], Y = (i) => p[i * 3 + 1];
  let x0 = X(0), x1 = x0, y0 = Y(0), y1 = y0;
  for (let i = 1; i < n; i++) { x0 = Math.min(x0, X(i)); x1 = Math.max(x1, X(i)); y0 = Math.min(y0, Y(i)); y1 = Math.max(y1, Y(i)); }
  if (Math.hypot(X(n - 1) - X(0), Y(n - 1) - Y(0)) < Math.max(w * 3, Math.hypot(x1 - x0, y1 - y0) * 0.35)) return 0; // 돌아오는 획
  const t = slipTail(p, w * 0.5);
  if (!t) return 0;
  const a = n - 1 - t, dist = (i, j) => Math.hypot(X(j) - X(i), Y(j) - Y(i));
  let b = a, d = 0;
  while (b > 0 && d < w * 0.8) { d += dist(b - 1, b); b--; }
  const rx = X(a) - X(b), ry = Y(a) - Y(b), tx = X(n - 1) - X(a), ty = Y(n - 1) - Y(a), rl = Math.hypot(rx, ry), tl = Math.hypot(tx, ty);
  return rl > 1e-6 && tl > 1e-6 && (rx * tx + ry * ty) / (rl * tl) <= 0 ? t : 0; // 90° 이상만
}
const slipW = (s) => (s.w || 2) * 1.25; // 펜 굵기(종이 단위, 그릴 때 size 와 같음)
// 펜 끝 처리 (12/8 베타 점검 · 비교용): off = 삐침 수정 전과 같음(기본) · tail = 끝만 · both = 시작+끝 · weak = 끝만(약하게)
export const PEN_TRIM = [['off', '끔'], ['weak', '끝만(약하게)'], ['tail', '끝만'], ['both', '시작+끝']];
export const penTrim = () => (PEN_TRIM.some((x) => x[0] === settings.penTrim) ? settings.penTrim : 'off');
// 펜 획에서 뺄 점 수 [앞, 뒤]: 닿으며·떼며 미끄러진 머리와 꼬리. 남는 점이 2개 아래면 안 빼요
const BG_WIN_PX = 8e6; // 종이 줄 캔버스 한 장이 이보다 크면 화면 둘레만 그려요
export const slipCuts = (s, mode = penTrim()) => {
  if (mode === 'off' || s.tool !== 'pen' || s.sh) return [0, 0];
  const w = slipW(s);
  if (mode === 'weak') { const t = slipTailWeak(s.pts, w); return s.pts.length / 3 - t >= 2 ? [0, t] : [0, 0]; }
  const t = slipTail(s.pts, w), h = mode === 'both' ? slipHead(t ? s.pts.slice(0, s.pts.length - t * 3) : s.pts, w) : 0;
  return s.pts.length / 3 - h - t >= 2 ? [h, t] : [0, 0];
};
const slipPts = (s) => { const [h, t] = slipCuts(s); return h || t ? s.pts.slice(h * 3, s.pts.length - t * 3) : s.pts; };
// v4 (sv 4, 12/9): 처음 몇 점도 늘 같은 규칙으로 솎아요. 예전엔 점이 4개가 될 때까지 안 솎다가 갑자기 솎아서 획 시작이 움직였어요
function cleanPenEnd(pts, fixed = false, v4 = false) {
  if (pts.length < (v4 ? 2 : 4)) return pts;
  const gap = REF_SIZE * 0.12, out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const l = out[out.length - 1], q = pts[i];
    if (Math.hypot(q[0] - l[0], q[1] - l[1]) >= gap) out.push(q);
    // 새 획(sv 3, 12/9): 펜 끝은 늘 지금 펜 자리까지. 빼면 굵은 펜에서 끝이 펜보다 늦게 따라오다 한 번에 튀었어요 (프레임마다 끝 모양이 바뀜)
    else if (i === pts.length - 1 && fixed && Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.01) out.push(q);
  }
  if (v4) return out; // 새 획은 끝을 자르지 않아요(아래는 fixed 면 어차피 안 잘라요)
  if (out.length < 4) return out.length >= 2 ? out : pts;
  // 끝 쪽 진행 방향: 끝에서 REF_SIZE*2 만큼 앞의 점 → 끝에서 REF_SIZE*0.8 앞의 점
  const n = out.length, len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  let j = n - 1, d = 0;
  while (j > 0 && d < REF_SIZE * 0.8) { d += len(out[j - 1], out[j]); j--; }
  let i0 = j; d = 0;
  while (i0 > 0 && d < REF_SIZE * 1.2) { d += len(out[i0 - 1], out[i0]); i0--; }
  const dx = out[j][0] - out[i0][0], dy = out[j][1] - out[i0][1], dl = Math.hypot(dx, dy);
  if (dl < 1e-6) return out;
  // 펜을 들면서 힘이 빠진 곳만 잔떨림으로 봐요. 힘을 준 채 작게 도는 원은 그대로 둬요 (11/24: 작은 원에서 끝이 잘려 버벅이며 따라오던 것)
  let pRef = 0; for (let m = i0; m <= j; m++) pRef = Math.max(pRef, out[m][2] ?? 0.5);
  // 새 획(sv 3, 12/9 민정님: 끝 처리 '끔'인데도 끝이 가끔 튐): 펜을 떼는 순간에만 힘이 빠진 끝점이 들어와 그때서야 끝을 잘랐어요.
  // 쓰는 중에 보인 모양 그대로 두려고 새 획은 자르지 않아요 (끝 다듬기는 '펜 끝 처리' 설정에서만)
  const lifting = !fixed && (out[n - 1][2] ?? 0.5) < pRef * 0.6; // 마지막 점에서 힘이 많이 빠졌으면 = 펜을 드는 중
  let cut = n, back = 0;
  for (let m = n - 1; m > j; m--) {
    const sx = out[m][0] - out[m - 1][0], sy = out[m][1] - out[m - 1][1];
    const sl = Math.hypot(sx, sy) || 1e-9;
    // 진행 방향에서 60° 넘게 꺾인 끝 + 힘이 빠지는 중 = 펜을 떼며 생긴 잔떨림
    if (lifting && (sx * dx + sy * dy) / (dl * sl) < 0.5 && (out[m][2] ?? 0.5) < pRef * 0.9) { back += sl; cut = m; } else break;
  }
  return back > 0 && back < REF_SIZE * 0.8 && cut > 2 ? out.slice(0, cut) : out;
}
// 펜이 지나간 자리는 다시 안 움직이게 (12/9 민정님: 굵은 볼펜으로 쓰면 지나간 획이 뒤늦게 움직임, 굿노트는 그대로).
// 예전(sv 2)은 앞뒤 R(보정 50%면 6)점을 섞어서, 새 점이 올 때마다 펜 끝에서 6점 뒤까지 자리가 계속 바뀌었어요.
// 새 획(sv 3)은 뒤쪽은 그대로 섞고 앞쪽은 2점까지만 봐요: 펜 끝 2점 뒤부터는 자리가 정해져 다시 안 움직여요 (앱 lumenGauss 와 같음)
const FIX_AHEAD = 2;
// sv 4 (12/9 민정님: 보정 0인데도 앞 글씨가 움직임): 앞쪽 점은 아예 안 봐요(ahead 0). 펜 끝 2점 뒤까지 펜 떨림만큼 흔들리던 게 없어져요
// 새 획(sv 4)은 펜 끝 점도 같은 규칙(지나온 점만)으로 다듬어요: 끝점이 다음 점이 올 때 '그제야 다듬어져' 옮겨지지 않아요.
// 보정이 셀수록 그려지는 끝이 펜을 조금 늦게 따라와요(끈 당기기처럼). 지나간 자리는 다시 계산되지 않아요 (12/9 민정님: 100%에도 안 매끄러움)
function gaussSmooth(pts, sigma, fixed = false, ahead = FIX_AHEAD) {
  const tipToo = fixed && ahead === 0;
  if (sigma < 0.5 || pts.length < (tipToo ? 2 : 3)) return;
  const n = pts.length, R = Math.ceil(sigma * 2), src = pts.map((q) => [q[0], q[1]]);
  for (let i = 1; i < (tipToo ? n : n - 1); i++) {
    const r = Math.min(R, i, n - 1 - i), a = fixed ? Math.min(R, i) : r, b = fixed ? Math.min(ahead, n - 1 - i) : r;
    let sx = 0, sy = 0, sw = 0;
    for (let j = -a; j <= b; j++) { const w = Math.exp(-(j * j) / (2 * sigma * sigma)); sx += src[i + j][0] * w; sy += src[i + j][1] * w; sw += w; }
    pts[i][0] = sx / sw; pts[i][1] = sy / sw;
  }
}
// 굵기가 갑자기 부풀지 않게 (앱 lumenSmoothRadii 와 같음, 11/23): 작은 원을 그릴 때 방향이 바뀌는 곳마다 누르는 힘이 튀어 혹이 생겼어요
//  1) 앞뒤와 섞기 3번  2) 지나온 거리 1당 반지름이 0.25 넘게 바뀌지 않게 (앞·뒤 두 번)
function smoothRadii(r, P, fixed = false) {
  const n = r.length;
  if (fixed === 2) {
    // sv 4: 지나온 점만 보고 다듬어요 (뒤로 줄이기 없음) — 지나간 굵기가 다시 안 바뀌어요
    if (n < 2) return;
    for (let pass = 0; pass < 3; pass++) for (let i = n - 1; i >= 1; i--) r[i] = (r[i - 1] + 3 * r[i]) / 4;
    for (let i = 1; i < n; i++) r[i] = Math.min(r[i], r[i - 1] + 0.25 * Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    return;
  }
  if (n < 3) return;
  for (let pass = 0; pass < 3; pass++) { const o = r.slice(); for (let i = 1; i < n - 1; i++) r[i] = (o[i - 1] + 2 * o[i] + o[i + 1]) / 4; }
  const d = (i) => Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  for (let i = 1; i < n; i++) r[i] = Math.min(r[i], r[i - 1] + 0.25 * d(i));
  // 새 획(sv 3): 뒤로 줄이기는 펜 끝 몇 점 안에서만 (끝에서 힘이 빠지면 한참 지나간 굵기까지 가늘어지며 움직였어요)
  for (let i = n - 2, m = fixed ? Math.max(0, n - 1 - 4) : 0; i >= m; i--) r[i] = Math.min(r[i], r[i + 1] + 0.25 * d(i + 1));
}
// 펜 점(다듬은 가운데 선 + 누르는 힘) → 굵기가 바뀌는 마디들의 합. 좌표는 REF 단위, k로 나눠 종이 단위로
export function capsulePath(sp, o, k, fixed = false) {
  const path = new Path2D();
  if (!sp.length) return path;
  const ease = (t) => Math.sin((t * Math.PI) / 2), g = o.taper || 0;
  const rad = sp.map((q) => {
    let m = o.thinning ? REF_SIZE * ease(0.5 - o.thinning * (0.5 - q.pressure)) : REF_SIZE / 2;
    if (g && q.runningLength < g) { const t = q.runningLength / g; m *= t * (2 - t); }
    return Math.max(0.01, m) / k;
  });
  const P = sp.map((q) => [q.point[0] / k, q.point[1] / k]);
  smoothRadii(rad, P, fixed);
  const circle = (c, r) => { path.moveTo(c[0] + r, c[1]); path.arc(c[0], c[1], r, 0, -Math.PI * 2, true); };
  if (P.length === 1) { circle(P[0], rad[0]); return path; }
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], ra = rad[i - 1], rb = rad[i];
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
    if (d <= Math.abs(ra - rb) + 1e-6) { circle(ra > rb ? a : b, Math.max(ra, rb)); continue; }
    const th = Math.atan2(dy, dx), ph = Math.acos((ra - rb) / d);
    // 두 원을 감싸는 모양: 늘 같은 방향(각도가 줄어드는 쪽)으로 돌아 겹쳐도 비지 않게
    path.moveTo(a[0] + ra * Math.cos(th + ph), a[1] + ra * Math.sin(th + ph));
    path.lineTo(b[0] + rb * Math.cos(th + ph), b[1] + rb * Math.sin(th + ph));
    path.arc(b[0], b[1], rb, th + ph, th - ph, true);
    path.lineTo(a[0] + ra * Math.cos(th - ph), a[1] + ra * Math.sin(th - ph));
    path.arc(a[0], a[1], ra, th - ph, th + ph - Math.PI * 2, true);
    path.closePath();
  }
  return path;
}
function strokeOpts(o, live, sv = false, fixed = false) {
  // 새 획(sv): 쓰는 중과 뗀 뒤가 같게 끝은 늘 같은 방식 (끝 가늘어짐은 펜을 들며 약해지는 힘으로). 예전 획은 그때 방식 그대로 (11/23)
  // 지나간 자리 고정 획(sv 3, 12/9): 시작에서 펜 굵기만큼 점을 건너뛰지 않아요. 건너뛰면 그 길이를 쓰는 동안 시작점→펜 끝 곧은 막대가
  // 펜을 따라 돌다가 지나간 뒤에야 제 모양이 됐어요 (굵은 펜일수록 길어서, 작은 ㅇ은 거의 다 막대로 돌았어요)
  return {
    size: fixed ? 1e-6 : REF_SIZE, thinning: o.thinning, smoothing: o.smooth ?? 0.6, streamline: o.stream, // 쓰는 중과 완성본이 같은 보정
    simulatePressure: false, last: sv ? false : !live, // 새 획: 끝점도 쓰는 중처럼 다듬은 자리로 (true면 쓰는 중 끝이 매번 튀어 덜덜 떨렸어요)
    easing: (t) => Math.sin((t * Math.PI) / 2),
    start: { taper: o.taper, cap: true }, end: { taper: sv ? 0 : live ? 0 : o.taper, cap: true },
  };
}
// 평평함: 펜촉이 45° 기울어진 납작한 만년필처럼, 긋는 방향에 따라 굵기가 달라져요 (누르는 힘에 섞어 넣어요)
function applyFlatNib(pts, k) {
  const nib = -Math.PI / 4;
  const n = pts.length;
  const f = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 2)], b = pts[Math.min(n - 1, i + 2)];
    if (a === b) return 0.6;
    return 0.05 + 0.95 * Math.abs(Math.sin(Math.atan2(b[1] - a[1], b[0] - a[0]) - nib));
  });
  for (let i = 0; i < n; i++) pts[i][2] = pts[i][2] * (1 - k) + f[i] * k;
}
// 펜 종류 메뉴의 미리보기 획 (실제 그리는 방식 그대로, 누르는 힘이 바뀌는 물결)
export function penSamplePath(style, w = 84, h = 22, po = settings.penOpts[style]) {
  const o = styleOpts(style, po), pts = [];
  const cycles = Math.max(1, Math.round(w / h / 1.6)); // 넓은 미리보기는 물결을 여러 번 (방향마다 굵기 차이가 보이게)
  for (let i = 0, N = 40 * cycles; i <= N; i++) {
    const t = i / N;
    pts.push([4 + t * (w - 8), h / 2 + Math.sin(t * Math.PI * 2 * cycles) * (h / 2 - 5), 0.25 + 0.65 * Math.sin(t * Math.PI)]);
  }
  const sc = REF_SIZE / (2.6 * 1.25 * o.scale);
  const sp = pts.map(([x, y, pr]) => [x * sc, y * sc, style === 'ball' ? 0.5 : pr]);
  if (o.flat) applyFlatNib(sp, o.flat);
  const out = getStroke(sp, strokeOpts(o, false)).map(([x, y]) => [x / sc, y / sc]);
  if (!out.length) return '';
  // 종이에 그릴 때처럼 점 사이를 곡선으로 이어요
  const f = (v) => v.toFixed(1);
  let d = `M${f(out[0][0])} ${f(out[0][1])}`;
  for (let i = 1; i < out.length; i++) {
    const [x0, y0] = out[i], [x1, y1] = out[(i + 1) % out.length];
    d += `Q${f(x0)} ${f(y0)} ${f((x0 + x1) / 2)} ${f((y0 + y1) / 2)}`;
  }
  return d + 'Z';
}
// 형광펜은 끝이 납작해서(butt) 첫·마지막 짧은 구간의 방향이 끝 모양을 정해요.
// 펜슬은 대고 뗄 때 펜촉이 아주 조금씩 흔들린 점을 많이 보내서, 그 방향대로 끝이 비뚤게 잘렸어요.
// 시작점·끝점 근처(굵기의 절반 안쪽)의 흔들린 점과 너무 촘촘한 점을 빼고 그려요. 저장된 점은 그대로예요.
let _hlOff = null;
// 형광펜 한 획을 따로 그리는 판. 가로·세로를 따로 키우면 (넓은 획 + 긴 획) 아이패드 캔버스 한도를 넘어 판이 망가지고,
// 예전 획 조각이 엉뚱하게 찍혀 형광펜이 뾰족뾰족해졌어요. 이번 획에 맞는 크기로 새로 만들고, 큰 판은 쓰고 나면 버려요 (11/23)
function hlScratch(w, h) {
  if (!_hlOff || _hlOff.width < w || _hlOff.height < h) {
    _hlOff = document.createElement('canvas');
    _hlOff.width = w; _hlOff.height = h;
  }
  return _hlOff;
}
function hlScratchDone() { if (_hlOff && _hlOff.width * _hlOff.height > 4e6) { _hlOff.width = _hlOff.height = 1; _hlOff = null; } }
// 형광펜 선: 들어온 점을 살짝 늦게 따라가게 다듬어요 (굿노트처럼 부드럽게). 쓰는 중과 뗀 뒤가 같은 선이에요
const HL_EASE = 0.35;
function hlRaw(p) { const q = []; for (let i = 0; i < p.length; i += 3) q.push(p[i], p[i + 1]); return q; }
// 획마다 보정 세기(st)를 기억해요. 예전 획(st 없음)은 원래 방식(점마다 0.35) 그대로
function hlStepEase(s, dx, dy) {
  if (s.sh) return 1;
  return HL_EASE;
}
// 새 획(st 있음): 펜처럼 '지나온 거리' 기준 가우시안으로 다듬어요. 양 끝은 고정이라 펜 끝은 펜에 붙어 있고,
// 세기를 올리면 손 떨림(물결)이 확실히 펴져요 (점마다 조금씩 다듬던 방식은 펜슬 점이 촘촘해서 티가 안 났어요, 11/23)
export const hlSmoothPath = (p, s) => hlSmooth(p, s); // 점검용
// 형광펜 양 끝 정리 (앱 lumenHlTrimEnds 와 같음): 끝에서 굵기의 0.7배 안쪽에서 진행 방향과 60° 넘게 꺾인 짧은 조각은 빼요
function hlTrimEnds(X, Y, w) {
  const lim = w * 0.7, look = w * 1.5;
  const trim = (rev) => {
    const n = X.length;
    if (n < 4) return;
    const at = (i) => (rev ? n - 1 - i : i);
    // 끝에서 lim 지난 지점(j)과 거기서 look 더 간 지점(i0)으로 진행 방향
    let j = 0, d = 0;
    while (j < n - 1 && d < lim) { d += Math.hypot(X[at(j + 1)] - X[at(j)], Y[at(j + 1)] - Y[at(j)]); j++; }
    let i0 = j; d = 0;
    while (i0 < n - 1 && d < look) { d += Math.hypot(X[at(i0 + 1)] - X[at(i0)], Y[at(i0 + 1)] - Y[at(i0)]); i0++; }
    const dx = X[at(j)] - X[at(i0)], dy = Y[at(j)] - Y[at(i0)], dl = Math.hypot(dx, dy); // 끝 쪽을 향하는 방향
    if (dl < 1e-6 || i0 === j) return;
    let cut = 0;
    for (let k = j; k > 0; k--) {
      const sx = X[at(k - 1)] - X[at(k)], sy = Y[at(k - 1)] - Y[at(k)], sl = Math.hypot(sx, sy) || 1e-9;
      if ((sx * dx + sy * dy) / (dl * sl) < 0.5) { cut = k; break; }
    }
    if (cut > 0) { if (rev) { X.splice(n - cut, cut); Y.splice(n - cut, cut); } else { X.splice(0, cut); Y.splice(0, cut); } }
  };
  trim(false); trim(true);
}
// 굵기의 절반보다 좁은 거리 안에서 60° 넘게 꺾이는 곳이 있는지
function hlTightTurn(q, w) {
  const n = q.length / 2;
  if (n < 3) return false;
  const win = Math.max(1, w * 0.6);
  for (let i = 1; i < n - 1; i++) {
    // i 앞뒤로 win 만큼 떨어진 점의 방향 차이
    let a = i, b = i, da = 0, db = 0;
    while (a > 0 && da < win) { da += Math.hypot(q[a * 2] - q[a * 2 - 2], q[a * 2 + 1] - q[a * 2 - 1]); a--; }
    while (b < n - 1 && db < win) { db += Math.hypot(q[b * 2 + 2] - q[b * 2], q[b * 2 + 3] - q[b * 2 + 1]); b++; }
    if (da < 0.3 || db < 0.3) continue;
    const ux = q[i * 2] - q[a * 2], uy = q[i * 2 + 1] - q[a * 2 + 1], vx = q[b * 2] - q[i * 2], vy = q[b * 2 + 1] - q[i * 2 + 1];
    const c = (ux * vx + uy * vy) / ((Math.hypot(ux, uy) * Math.hypot(vx, vy)) || 1);
    if (c < 0.5) return true;
  }
  return false;
}
// 점과 점 사이를 꺾지 않고 곡선으로 (가운데 점을 지나는 2차 곡선). 확대해도 각이 안 보이게, 쓰는 중과 완성본 같게
function hlCurve(ctx, q) {
  ctx.moveTo(q[0], q[1]);
  if (q.length === 2) { ctx.lineTo(q[0] + 0.01, q[1]); return; }
  for (let i = 2; i < q.length - 2; i += 2) ctx.quadraticCurveTo(q[i], q[i + 1], (q[i] + q[i + 2]) / 2, (q[i + 1] + q[i + 3]) / 2);
  ctx.lineTo(q[q.length - 2], q[q.length - 1]);
}
function hlSmooth(p, s = {}) {
  const n = p.length / 3;
  if (!n) return [];
  if (typeof s.st !== 'number' || s.sh) {
    let x = p[0], y = p[1];
    const q = [x, y];
    for (let i = 1; i < n; i++) { const e = hlStepEase(s, p[i * 3] - x, p[i * 3 + 1] - y); x += (p[i * 3] - x) * e; y += (p[i * 3 + 1] - y) * e; q.push(x, y); }
    q.push(p[(n - 1) * 3], p[(n - 1) * 3 + 1]); // 끝은 펜을 뗀 자리까지
    return q;
  }
  // 1) 너무 촘촘한 점은 0.8 간격으로 솎아요 (계산을 가볍게)
  const X = [p[0]], Y = [p[1]];
  for (let i = 1; i < n; i++) { const x = p[i * 3], y = p[i * 3 + 1]; if (Math.hypot(x - X[X.length - 1], y - Y[Y.length - 1]) >= 0.8 || i === n - 1) { X.push(x); Y.push(y); } }
  hlTrimEnds(X, Y, s.w || 12); // 펜을 대고 떼는 순간 생긴 짧은 꺾임(끝 뭉침·흰 틈)은 빼요 (11/23)
  const m = X.length, S = [0];
  for (let i = 1; i < m; i++) S.push(S[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]));
  // 테두리는 늘 매끈하게(기본 4), 슬라이더는 펜 손떨림 보정처럼 선의 흐름을 더 부드럽게 (0% 4 → 100% 22, 종이 단위) (11/23 민정님)
  const sig = 4 + (Math.max(0, Math.min(100, s.st)) / 100) * 18;
  const total = S[m - 1], q = [];
  let lo = 0;
  for (let i = 0; i < m; i++) {
    const sg = Math.min(sig, S[i] / 2, (total - S[i]) / 2); // 끝으로 갈수록 덜 다듬어서 양 끝은 그대로
    if (sg < 0.05) { q.push(X[i], Y[i]); continue; } // 양 끝 점은 그대로
    const r = sg * 2.5;
    while (S[lo] < S[i] - r) lo++;
    let sx = 0, sy = 0, sw = 0;
    for (let j = lo; j < m && S[j] <= S[i] + r; j++) { const d = S[j] - S[i], w = Math.exp(-(d * d) / (2 * sg * sg)); sx += X[j] * w; sy += Y[j] * w; sw += w; }
    q.push(sx / sw, sy / sw);
  }
  return q;
}
function hlPoints(p, w) {
  const n = p.length / 3;
  if (n < 3) { const q = []; for (let i = 0; i < p.length; i += 3) q.push(p[i], p[i + 1]); return q; }
  const near = w * 0.5, x0 = p[0], y0 = p[1], xn = p[p.length - 3], yn = p[p.length - 2];
  const q = [x0, y0];
  for (let i = 3; i < p.length - 3; i += 3) {
    const x = p[i], y = p[i + 1];
    if (Math.hypot(x - x0, y - y0) < near || Math.hypot(x - xn, y - yn) < near) continue;
    if (Math.hypot(x - q[q.length - 2], y - q[q.length - 1]) < 1.5) continue;
    q.push(x, y);
  }
  q.push(xn, yn);
  return q;
}
// 점 사이가 멀면 사이 점을 채워 넣어요 (부분 지우개가 정확하게 닿도록)
const _dense = new WeakMap();
const _hlCache = new WeakMap(); // 형광펜 획마다 다듬은 점·상자
function denseOf(stroke) { let d = _dense.get(stroke); if (!d) { d = densify(stroke.pts); _dense.set(stroke, d); } return d; }
function densify(p) {
  const out = [p[0], p[1], p[2]];
  for (let i = 3; i < p.length; i += 3) {
    const x0 = out[out.length - 3], y0 = out[out.length - 2], p0 = out[out.length - 1];
    const d = Math.hypot(p[i] - x0, p[i + 1] - y0), n = Math.floor(d / 2.5);
    for (let k = 1; k < n; k++) { const t = k / n; out.push(round(x0 + (p[i] - x0) * t), round(y0 + (p[i + 1] - y0) * t), Math.round((p0 + (p[i + 2] - p0) * t) * 100) / 100); }
    out.push(p[i], p[i + 1], p[i + 2]);
  }
  return out;
}
function pip(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const citeEls = new WeakMap(); // 인용 → 화면의 블록
const citeUis = new WeakMap(); // 인용 → 오른쪽 손잡이(옮기기 · 빼기)
// 획 하나의 상자 (점이 바뀌면 다시 계산)
const _sbox = new WeakMap();
function strokeBox(s) {
  const c = _sbox.get(s);
  if (c && c.pts === s.pts && c.n === s.pts.length) return c.b;
  let a = Infinity, b = Infinity, cc = -Infinity, d = -Infinity;
  for (let i = 0; i < s.pts.length; i += 3) { const x = s.pts[i], y = s.pts[i + 1]; if (x < a) a = x; if (y < b) b = y; if (x > cc) cc = x; if (y > d) d = y; }
  const box = [a, b, cc, d];
  _sbox.set(s, { pts: s.pts, n: s.pts.length, b: box });
  return box;
}
function bbox(strokes) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const s of strokes) for (let i = 0; i < s.pts.length; i += 3) {
    a = Math.min(a, s.pts[i]); b = Math.min(b, s.pts[i + 1]); c = Math.max(c, s.pts[i]); d = Math.max(d, s.pts[i + 1]);
  }
  return [a - 10, b - 10, c + 10, d + 10];
}
// 선택 상자 손잡이: 위치(x,y), 늘리는 방향(dx,dy), 고정되는 반대쪽 점(ax,ay)
// 회전 손잡이 자리: 선택 상자 위 가운데에서 화면 기준 28px 위
// 회전 손잡이 아이콘 (피그마 Icon 'refresh', 24×24)
const ICON_REFRESH = 'M20.2148 9.63818C20.7042 9.55202 21.1705 9.87923 21.2568 10.3687C21.5593 12.0849 21.3789 13.8495 20.7382 15.4653L20.6035 15.7866C19.9015 17.3816 18.771 18.7483 17.3408 19.7358L17.0507 19.9282C15.4828 20.927 13.6535 21.4385 11.7949 21.3979C10.0422 21.3597 8.3377 20.8315 6.87203 19.8774L5.86617 20.8843C5.36225 21.3882 4.50014 21.0314 4.49996 20.3188V17.0503C4.49996 16.6085 4.85805 16.2506 5.29976 16.2505H8.56832C9.28096 16.2505 9.63843 17.1117 9.13473 17.6157L8.18062 18.5688C9.28908 19.2134 10.5452 19.571 11.8339 19.5991C13.3364 19.6319 14.8154 19.218 16.083 18.4106L16.3183 18.2544C17.4747 17.456 18.3885 16.3506 18.956 15.061C19.5612 13.6855 19.7451 12.1611 19.4843 10.6812C19.398 10.1917 19.7254 9.72455 20.2148 9.63818ZM12.205 2.60303C13.9574 2.64127 15.6614 3.1688 17.1269 4.12256L18.1347 3.11572C18.6387 2.61195 19.4999 2.96854 19.5 3.68115V6.94971C19.5 7.39148 19.1419 7.74943 18.7002 7.74951H15.4316C14.7189 7.74951 14.3622 6.88825 14.8662 6.38428L15.8193 5.43018C14.711 4.78582 13.4546 4.43001 12.166 4.40186L11.8847 4.40088C10.4794 4.42218 9.10544 4.83331 7.91695 5.59033L7.6816 5.74658C6.52524 6.5451 5.61136 7.65031 5.04391 8.93994L4.93551 9.19971C4.41767 10.506 4.271 11.9324 4.51558 13.3198C4.60167 13.8092 4.2745 14.2765 3.78512 14.3628C3.29587 14.4489 2.82959 14.1215 2.74312 13.6323C2.44057 11.9161 2.62104 10.1515 3.26168 8.53564L3.39644 8.21436C4.09837 6.61932 5.22885 5.25271 6.65914 4.26514L6.94918 4.07275C8.41928 3.1362 10.119 2.62842 11.8574 2.60205L12.205 2.60303Z';
// 선택 상자 SVG (화면 px). 굵기·손잡이 크기는 배율과 상관없이 일정, 벡터라 확대해도 선명해요
function selFrameSvg(nb, s, { dx = 0, dy = 0, rt = null, handles = true, rot = false } = {}) {
  const X = (v) => +(v * s).toFixed(2), x0 = X(nb[0]), y0 = X(nb[1]), x1 = X(nb[2]), y1 = X(nb[3]);
  let out = `<rect class="sf-box" x="${x0}" y="${y0}" width="${Math.max(0, x1 - x0)}" height="${Math.max(0, y1 - y0)}"/>`;
  if (handles) for (const q of selHandles(nb)) out += `<circle class="sf-h" cx="${X(q.x)}" cy="${X(q.y)}" r="${q.dx && q.dy ? 7 : 6}"/>`;
  if (rot) {
    const rh = rotHandle(nb, s), hx = X(rh.x), hy = X(rh.y);
    out += `<line class="sf-ln" x1="${X((nb[0] + nb[2]) / 2)}" y1="${y0}" x2="${hx}" y2="${hy + 12}"/><circle class="sf-rc" cx="${hx}" cy="${hy}" r="12"/>`;
    out += `<path class="sf-ic" d="${ICON_REFRESH}" transform="translate(${hx - 8} ${hy - 8}) scale(${16 / 24})"/>`;
  }
  const t = [dx || dy ? `translate(${X(dx)} ${X(dy)})` : '', rt ? `rotate(${(rt.ang * 180 / Math.PI).toFixed(3)} ${X(rt.c[0])} ${X(rt.c[1])})` : ''].join(' ').trim();
  return t ? `<g transform="${t}">${out}</g>` : out;
}
function rotHandle(b, scale) { return { x: (b[0] + b[2]) / 2, y: b[1] - 28 / scale }; }
function selHandles(b) {
  const mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2, out = [];
  for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = dx < 0 ? b[0] : dx > 0 ? b[2] : mx, y = dy < 0 ? b[1] : dy > 0 ? b[3] : my;
    const ax = dx < 0 ? b[2] : dx > 0 ? b[0] : mx, ay = dy < 0 ? b[3] : dy > 0 ? b[1] : my;
    out.push({ x, y, dx, dy, ax, ay });
  }
  return out;
}
const inBox = (b, x, y) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
const moveBox = (b, dx, dy) => [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy];
