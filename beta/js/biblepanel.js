// 왼쪽 성경 패널 (본문 고르기 · 노트 쓰기에서 같이 써요)
import { icon, esc, chosung, firstCho } from './util.js';
import * as B from './bible.js';
import { recentBooks, pushRecentBook, settings, saveSettings } from './store.js';

// 역본 (12/8 피그마 Version): 기본 역본 · 대조 역본(구절 아래 작게). 성경 탭과 노트 왼쪽 성경이 같은 설정을 써요
export const trBase = () => (B.TR[settings.trBase] ? settings.trBase : B.TRANSLATION);
export const trCmp = () => (B.TR[settings.trCmp] && settings.trCmp !== trBase() ? settings.trCmp : '');
const CHIP_CHEV = '<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.75 5 6.25l2.5-2.5"/></svg>';
// 역본 칩 (피그마 Translation Chip 1050:46099): [한글 | KJV ⌄]
export const trChipHTML = (attr = 'data-act="tr"') => { const c = trCmp(); return `<button class="tr-chip" ${attr} aria-label="역본 ${esc(B.trName(trBase()))}${c ? ' · 대조 ' + esc(B.trName(c)) : ''}"><b>${B.TR[trBase()].short}</b>${c ? `<i></i><span>${B.TR[c].short}</span>` : ''}${CHIP_CHEV}</button>`; };
// 역본 메뉴 항목: 기본 역본(부제) | 대조 역본 · 구절 아래 작게 (기본 역본은 빠져요)
export const trMenuItems = () => {
  const base = trBase(), cmp = trCmp();
  return [{ header: '기본 역본' }, ...B.TR_IDS.map((id) => ({ id: 'base:' + id, title: B.TR[id].name, sub: B.TR[id].sub, on: id === base })),
    { divider: true }, { header: '대조 역본 · 구절 아래 작게' }, { id: 'cmp:', title: '없음', on: !cmp },
    ...B.TR_IDS.filter((id) => id !== base).map((id) => ({ id: 'cmp:' + id, title: B.TR[id].name, on: id === cmp }))];
};
// 메뉴에서 고르면: 대조로 보던 역본을 기본으로 고르면 서로 자리를 바꿔요
export function pickTr(id) {
  const [k, v] = id.split(':');
  if (k === 'base') { if (v === trBase()) return false; const old = trBase(); if (v === settings.trCmp) settings.trCmp = old; settings.trBase = v; }
  else { if ((v || '') === trCmp()) return false; settings.trCmp = v || ''; }
  saveSettings();
  return true;
}
// 구절 줄: 기본 글 + (대조가 켜져 있으면) 아래 작은 세리프 줄
// 구절 누르기 규칙 하나로 (12/8 민정님: 성경 탭은 1→2→3을 누르면 3부터 다시 시작하던 것) — 노트 왼쪽 성경 · 성경 탭이 같이 써요.
//  고른 게 없으면 그 절만 · 범위 밖 절 = 그 절까지 넓히기 · 하나만 고른 절을 다시 누르면 해제
//  끝 절을 다시 누르면 그 절만 빼기 · 가운데 절 = 가까운 쪽 끝을 그 절로 (위쪽이면 그 절부터, 아래쪽이면 그 절까지)
export function nextVerseSel(s, n) {
  if (!s) return { from: n, to: n };
  if (n < s.from || n > s.to) return { from: Math.min(s.from, n), to: Math.max(s.to, n) };
  if (s.from === s.to) return null;
  if (n === s.to) return { from: s.from, to: n - 1 };
  if (n === s.from) return { from: n + 1, to: s.to };
  if (n - s.from < s.to - n) return { from: n, to: s.to };
  return { from: s.from, to: n };
}
// 장을 넘는 선택 (12/9 민정님): 권 안에서 절에 차례 번호를 매겨(1장 1절 = 1) 한 범위로 다뤄요. 누르기 규칙은 nextVerseSel 그대로
export const absV = (b, c, v) => { let n = v; for (let i = 1; i < c; i++) n += B.verseCount(b, i); return n; };
export function relV(b, n) { let c = 1; while (c < B.chapterCount(b) && n > B.verseCount(b, c)) { n -= B.verseCount(b, c); c++; } return { ch: c, v: n }; }
export const verseBodyHTML = (t, c) => `<span class="vb"><span class="vt">${esc(t)}</span>${c ? `<span class="vc">${esc(c)}</span>` : ''}</span>`;


const SIZES = [15, 16, 18, 20];

// iPad 웹킷이 스크롤 칸의 길이를 예전 값으로 기억할 때가 있어요: 그러면 위아래로 밀어도 튕겨 돌아가고 한참 뒤에야 풀렸어요 (12/4 민정님 영상).
// 내용을 새로 그리거나 아래 여백이 바뀐 뒤에는 스크롤 칸을 한 번 껐다 켜서 길이를 다시 재게 해요 (보던 자리는 그대로)
// (한 작업 안에서 껐다 켜면 웹킷이 합쳐 버려서, 화면에 한 번 반영된 뒤에 다시 켜요)
function refreshScroller(el) {
  clearTimeout(el._rs);
  if (el._dragging) { el._rs = setTimeout(() => refreshScroller(el), 200); return; } // 끄는 중엔 스크롤 칸을 건드리지 않아요: 터치가 끊겨 끌던 인용이 사라졌어요 (12/6)
  el.style.overflowY = 'hidden';
  el._rs = setTimeout(() => { const t = el.scrollTop; el.style.overflowY = ''; el.scrollTop = t; }, 40);
}

// 고른 구절 위에서 시작한 터치는 iPad 스크롤이 가져가지 못하게 막아요 (12/6 민정님 영상: 노트로 끄는 중에 가끔 목록이 스크롤되며 끌던 인용이 사라짐)
// 세로 스크롤은 biblepanel이 직접 하니까 막아도 돼요. 고른 구절에만 붙여서 다른 곳 스크롤은 지금처럼 가볍게
const stopTouch = (e) => { if (e.cancelable && e.touches.length === 1) e.preventDefault(); };
function lockSelTouch(body, on = true) {
  // 노트로 끌기가 없는 곳(본문 고르기 · 성경 탭)은 막지 않아요: 막기만 하고 직접 스크롤하는 코드는 끌기가 있을 때만 있어서 고른 구절 위에서 스크롤이 안 됐어요 (12/10 민정님)
  body.classList.toggle('dragsel', on);
  for (const v of body.querySelectorAll('.verse')) {
    const on = v.classList.contains('sel') && body.classList.contains('dragsel');
    if (on && !v._lock) { v.addEventListener('touchmove', stopTouch, { passive: false }); v._lock = true; }
    else if (!on && v._lock) { v.removeEventListener('touchmove', stopTouch); v._lock = false; }
  }
}

// 고른 줄의 역본이 지금 기본·대조 어느 쪽도 아니면(메뉴에서 바꿈) 기본 역본으로
// 가져오는 역본은 늘 기본 역본 (12/8 민정님: 대조 줄은 보기만). 기본 역본을 바꿨으면 고른 것도 따라가요
function sel0Fix(bp, base) { const s = bp.sel; if (s && s.tr !== base) { s.tr = base; return true; } return false; }

export class BiblePanel {
  /**
   * opts.mode: 'pick' | 'note'
   * opts.marks(): { today: [passage], noteVerses: Set<number> (현재 장), chapterHasNotes(book,ch), chNotes: [note] }
   * opts.onChange(): 선택이나 위치가 바뀔 때
   * opts.actions(sel): [{label, kind, onClick}] 선택했을 때 아래에 뜨는 버튼
   * opts.onDrag: { move(x,y,sel), drop(x,y,sel) } 선택한 구절을 끌어서 노트로
   */
  constructor(el, opts) {
    this.el = el;
    this.o = opts;
    this.view = opts.start ? 'verses' : 'books';
    this.sort = 'toc';
    this.book = opts.start?.book || 1;
    // 처음 들어와 아직 권을 안 골랐으면 권 목록에 표시(테두리)를 안 해요 (11/26 민정님). 권·구절로 이동하면 표시
    this.picked = !!opts.start;
    this.ch = opts.start?.ch || 1;
    this.sel = null;
    this.query = '';
    this.chNotesOpen = false;
    this.render({ scrollTo: opts.start?.verse });
  }

  // scrollEnd: 그 절의 아래 끝이 화면 아래쪽(70%)에 오게 (본문 편집에서 마지막 절이 보이게, 12/4)
  setLocation(book, ch, sel = null, scrollTo, scrollEnd = false) {
    this.book = book; this.ch = ch; this.view = 'verses'; this.sel = sel; this.picked = true;
    this.span = sel && this.o.crossChapter ? { book, from: absV(book, ch, sel.from), to: absV(book, ch, sel.to), tr: sel.tr || trBase() } : null;
    this._scrollEnd = scrollEnd;
    this.render({ scrollTo: scrollTo || sel?.from });
    this.o.onChange?.();
  }

  get selection() {
    return this.sel ? { book: this.book, ch: this.ch, from: this.sel.from, to: this.sel.to, tr: this.sel.tr || trBase() } : null;
  }
  // 장을 넘는 선택(opts.crossChapter, 노트 쓰기 본문 고르기): 장마다 한 본문으로 나눠 돌려줘요. 예) 말 2:10-17, 3:1
  get selections() {
    const s = this.span;
    if (!this.o.crossChapter || !s) return this.selection ? [this.selection] : [];
    const a = relV(s.book, s.from), z = relV(s.book, s.to), out = [];
    for (let c = a.ch; c <= z.ch; c++) out.push({ book: s.book, ch: c, from: c === a.ch ? a.v : 1, to: c === z.ch ? z.v : B.verseCount(s.book, c), tr: s.tr, ...(c > a.ch ? { join: true } : {}) });
    return out;
  }
  // 고른 범위 하나로 (장을 넘으면 toCh): 아래 막대 · 노트에 넣기 · 끌기에서 써요
  get combined() {
    if (!this.o.crossChapter) return this.selection;
    const ps = this.selections; if (!ps.length) return null;
    if (ps.length === 1) { const { join, ...p } = ps[0]; return p; }
    const a = ps[0], z = ps[ps.length - 1];
    return { book: a.book, ch: a.ch, from: a.from, toCh: z.ch, to: z.to, tr: a.tr };
  }
  // 장을 넘는 범위를 골라 둔 채로 열기 (본문 범위 바꾸기). 보이는 곳은 마지막 장
  setRange(p, scrollEnd = true) {
    const z = p.toCh || p.ch;
    this.book = p.book; this.ch = z; this.view = 'verses'; this.picked = true;
    this.span = { book: p.book, from: absV(p.book, p.ch, p.from), to: absV(p.book, z, p.to), tr: p.tr || trBase() };
    this.syncSpan();
    this._scrollEnd = scrollEnd;
    this.render({ scrollTo: p.to });
    this.o.onChange?.();
  }
  // 지금 장에 보이는 부분(this.sel)을 범위(this.span)에서 다시 계산해요
  syncSpan() {
    const s = this.span;
    if (!this.o.crossChapter) return;
    if (!s || s.book !== this.book) { this.span = null; this.sel = null; return; }
    const part = this.selections.find((p) => p.ch === this.ch);
    this.sel = part ? { from: part.from, to: part.to, tr: s.tr } : null;
  }
  // 다른 장으로 갈 때: 고른 범위가 그 장 마지막 절까지 닿아 있으면 다음 장에서 이어 고를 수 있게 그대로 두고, 아니면 풀어요
  keepSpanFor(book, ch) {
    const s = this.span;
    if (!s || s.book !== book) return false;
    const a = relV(s.book, s.from), z = relV(s.book, s.to);
    return (ch >= a.ch && ch <= z.ch) || (ch === z.ch + 1 && z.v === B.verseCount(book, z.ch));
  }
  goChapter(ch) {
    if (this.o.crossChapter && this.keepSpanFor(this.book, ch)) { this.ch = ch; this.syncSpan(); }
    else { this.ch = ch; this.sel = null; this.span = null; }
  }
  // 잠깐 회색으로 강조 (인용 제목을 눌러 그 구절로 왔을 때, 12/3)
  flash(from, to) {
    const body = this.el.querySelector('.bp-body');
    if (!body) return;
    body.querySelectorAll('.verse').forEach((v) => {
      const n = +v.dataset.n;
      if (n >= from && n <= to) { v.classList.remove('flash'); void v.offsetWidth; v.classList.add('flash'); }
    });
  }
  clearSel() { this.sel = null; this.span = null; if (!this.paintSel()) this.render({ keepScroll: true }); this.o.onChange?.(); }
  // 고른 구절만 바꿀 땐 목록을 다시 만들지 않고 표시만 바꿔요 (다시 만들면 스크롤이 끊기고 무거웠어요)
  paintSel() {
    const body = this.view === 'verses' && this.el.querySelector('.bp-body');
    if (!body || this._painted !== `${this.book}:${this.ch}`) return false;
    const s = this.sel;
    for (const v of body.querySelectorAll('.verse')) {
      const n = +v.dataset.n, inSel = !!s && n >= s.from && n <= s.to, c = v.classList;
      c.toggle('sel', inSel); c.toggle('first', inSel && n === s.from); c.toggle('last', inSel && n === s.to);
      c.toggle('today', v.dataset.today === '1' && !inSel);
    }
    lockSelTouch(body, !!this.o.onDrag);
    this.renderFloat();
    return true;
  }

  render({ scrollTo, keepScroll } = {}) {
    const prevScroll = this.el.querySelector('.bp-body')?.scrollTop || 0;
    if (this.view === 'books') {
      this.renderBooks();
      // 권 목록을 열면 보고 있던 권이 보이는 자리로 (맨 위가 아니라)
      if (!keepScroll) requestAnimationFrame(() => {
        const body = this.el.querySelector('.bp-body'), cur = body?.querySelector('.book-btn.cur');
        if (body && cur) body.scrollTop = Math.max(0, cur.offsetTop - body.clientHeight / 2 + cur.offsetHeight / 2);
      });
    }
    else if (this.view === 'chapters') this.renderChapters();
    else return this.renderVerses(scrollTo, keepScroll ? prevScroll : null);
    // 권 · 장 목록도 다시 그릴 때 보던 위치를 그대로 둬요
    if (keepScroll) { const body = this.el.querySelector('.bp-body'); if (body) body.scrollTop = prevScroll; }
  }

  head(extra = '') {
    const b = B.book(this.book);
    if (this.view === 'chapters') {
      return `<div class="bp-head"><button class="bp-drop" data-go="books">${esc(b.name)} ${icon.chevDown}</button></div>`;
    }
    return `<div class="bp-head">
      <button class="bp-drop" data-go="books">${esc(b.name)} ${icon.chevDown}</button>
      <button class="bp-drop" data-go="chapters">${this.ch}장 ${icon.chevDown}</button>
      <span class="spacer"></span>
      ${this.o.onTrChip ? trChipHTML() : ''}<button class="aa" data-act="aa" aria-label="글자 크기">A<span style="font-size:13px">a</span></button>${extra}</div>`;
  }

  // ---------- 권 고르기 ----------
  renderBooks() {
    const recent = recentBooks().map((id) => `<button class="chip" data-book="${id}">${esc(B.book(id).name)}</button>`).join('');
    const backHead = this.o.mode === 'note'
      ? `<div class="bp-head"><button class="bp-drop" data-go="verses">${icon.arrowLeft} ${esc(B.book(this.book).name)} ${this.ch}장</button></div>` : '';
    this.el.innerHTML = `${backHead}
      <label class="bp-search">${icon.search}<input type="search" enterkeyhint="search" placeholder="창세기 1:1, ㄹㅁ 8" value="${esc(this.query)}" autocomplete="off"><button type="button" class="bp-search-clear" aria-label="검색어 지우기" ${this.query ? '' : 'hidden'}>${icon.x}</button></label>
      <div class="bp-body"></div>`;
    const input = this.el.querySelector('input');
    const body = this.el.querySelector('.bp-body');
    const clear = this.el.querySelector('.bp-search-clear');
    input.addEventListener('input', () => { this.query = input.value; clear.hidden = !input.value; this.fillBooks(body, recent); this.bindCommon(body); });
    // 피그마 Search Bar: 입력 중·입력 완료일 때 오른쪽 × (브라우저 기본 지우기 버튼 대신)
    clear.addEventListener('pointerdown', (e) => e.preventDefault()); // 키보드 포커스 유지
    clear.addEventListener('click', () => { input.value = ''; input.dispatchEvent(new Event('input')); input.focus(); });
    this.fillBooks(body, recent);
    this.bindCommon();
  }

  fillBooks(body, recent) {
    const q = this.query.trim();
    if (q) { body.innerHTML = this.searchHTML(q); return; }
    const all = B.books();
    let grid;
    if (this.sort === 'toc') {
      grid = ['old', 'new'].map((t) => `<div class="group-label">${t === 'old' ? '구약' : '신약'}</div>
        <div class="book-grid">${all.filter((b) => b.testament === t).map((b) => `<button class="book-btn${this.picked && b.id === this.book ? ' cur' : ''}" data-book="${b.id}">${esc(b.name)}</button>`).join('')}</div>`).join('');
    } else {
      const sorted = [...all].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
      const groups = {};
      sorted.forEach((b) => (groups[firstCho(b.name)] ||= []).push(b));
      grid = Object.entries(groups).map(([k, list]) => `<div class="group-label">${k}</div>
        <div class="book-grid">${list.map((b) => `<button class="book-btn${this.picked && b.id === this.book ? ' cur' : ''}" data-book="${b.id}">${esc(b.name)}</button>`).join('')}</div>`).join('');
    }
    body.innerHTML = `<div class="recent">최근 ${recent}</div>
      <div class="seg"><button data-sort="toc" class="${this.sort === 'toc' ? 'on' : ''}">목차순</button><button data-sort="abc" class="${this.sort === 'abc' ? 'on' : ''}">가나다순</button></div>
      ${grid}<div style="height:24px"></div>`;
  }

  searchHTML(q) {
    const m = q.replace(/\s+/g, ' ').match(/^([^\d:]+?)\s*(\d+)?\s*(?:[:장.\s]\s*(\d+))?\s*(?:절)?$/);
    if (!m) return `<div class="empty-hint">예: 롬 8:35, 시편 23, ㅊㅅㄱ 1</div>`;
    const name = m[1].trim().replace(/\s/g, '');
    const ch = m[2] ? +m[2] : null, v = m[3] ? +m[3] : null;
    const hits = B.books().filter((b) => b.name.startsWith(name) || b.abbr === name || b.abbr.startsWith(name) || chosung(b.name).startsWith(name));
    if (!hits.length) return `<div class="empty-hint">"${esc(q)}"에 맞는 권이 없어요</div>`;
    return `<div class="search-results">${hits.slice(0, 12).map((b) => {
      const okCh = ch && ch <= b.verses.length ? ch : null;
      const okV = okCh && v && v <= b.verses[okCh - 1] ? v : null;
      const label = okCh ? `${b.name} ${okCh}${okV ? ':' + okV : '장'}` : b.name;
      return `<button class="search-row" data-jump="${b.id}|${okCh || ''}|${okV || ''}"><b>${esc(label)}</b><span>${okCh ? '' : b.verses.length + '장'}</span></button>`;
    }).join('')}</div>`;
  }

  // ---------- 장 고르기 ----------
  renderChapters() {
    const b = B.book(this.book);
    const marks = this.o.marks?.() || {};
    this.el.innerHTML = `${this.head()}<div class="bp-body"><div class="ch-grid">${b.verses.map((_, i) => {
      const c = i + 1;
      const dot = marks.chapterHasNotes?.(this.book, c) ? '<i class="dot"></i>' : '';
      return `<button class="ch-btn ${c === this.ch ? 'cur' : ''}" data-ch="${c}">${dot}${c}장</button>`;
    }).join('')}</div></div>`;
    this.bindCommon();
  }

  // ---------- 구절 ----------
  async renderVerses(scrollTo, keepScroll) {
    const token = (this._tok = (this._tok || 0) + 1);
    const base = trBase(), cmp = trCmp();
    if (!this.el.firstElementChild) this.el.innerHTML = `${this.head()}<div class="bp-body"></div>`; // 처음 열 때 성경 파일을 받는 동안에도 위 줄(권·장)은 바로 보여요 (12/8 3차)
    const [verses, cv] = await Promise.all([B.getVerses(this.book, this.ch, 1, undefined, base).catch(() => B.getVerses(this.book, this.ch)), cmp ? B.getVerses(this.book, this.ch, 1, undefined, cmp).catch(() => []) : []]);
    if (token !== this._tok) return;
    const cmpOf = new Map(cv.map((v) => [v.n, v.t]));
    if (sel0Fix(this, base)) { /* 역본을 바꿔 고른 줄의 역본이 사라졌으면 기본으로 */ }
    const marks = this.o.marks?.() || {};
    const today = (marks.today || []).filter((p) => p.book === this.book && p.ch === this.ch);
    const isToday = (n) => today.some((p) => n >= p.from && n <= p.to);
    const noteVerses = marks.noteVerses || new Set();
    const sel = this.sel;
    const chNotes = marks.chNotes || [];
    const chNotesHTML = this.o.mode === 'note' && chNotes.length ? `
      <div class="ch-notes ${this.chNotesOpen ? 'open' : ''}">
        <button class="ch-notes-head" data-act="chnotes">이 장에 쓴 노트 <span class="badge num">${chNotes.length}</span>${this.chNotesOpen ? icon.chevUp : icon.chevDown}</button>
        ${this.chNotesOpen ? '<div class="ch-notes-list">' + chNotes.map((n) => `<button class="ch-note-row" data-note="${n.id}"><div class="txt">
          <div class="t1"><b>${esc(n.passages.map((p) => B.refText(p, true)).join(', '))}</b><i>·</i><em>${esc(String(n.date || '').split('-').slice(1).map(Number).join('/'))}</em></div>
          <div class="t2"><span>${esc(n.title || '제목 없음')}</span>${n.preacher ? `<i>·</i><em>${esc(n.preacher)}</em>` : ''}</div></div><i class="ch-chev" aria-hidden="true"></i></button>`).join('') + '</div>' : ''}
      </div>` : '';
    const last = B.chapterCount(this.book);
    this.el.innerHTML = `${this.head()}${chNotesHTML}
      <div class="bp-body" style="${this.o.viewStyle ? this.o.viewStyle() : `--verse-size:${settings.verseSize}px`}"><div class="verses">
      ${verses.map((v) => {
        const inSel = sel && v.n >= sel.from && v.n <= sel.to;
        const cls = ['verse', isToday(v.n) && !inSel ? 'today' : '', inSel ? 'sel' : '', inSel && v.n === sel.from ? 'first' : '', inSel && v.n === sel.to ? 'last' : ''].join(' ');
        return `<div class="${cls}" data-n="${v.n}"${isToday(v.n) ? ' data-today="1"' : ''}>${noteVerses.has(v.n) ? '<i class="has-note"></i>' : ''}<span class="vn">${v.n}</span>${verseBodyHTML(v.t, cmpOf.get(v.n))}</div>`;
      }).join('')}
      <div class="chapter-nav">
        ${this.ch > 1 ? `<button class="btn btn-text btn-pill" data-ch="${this.ch - 1}">${icon.arrowLeft} ${this.ch - 1}장</button>` : '<span></span>'}
        ${this.ch < last ? `<button class="btn btn-text btn-pill" data-ch="${this.ch + 1}">${this.ch + 1}장 ${icon.arrowRight}</button>` : '<span></span>'}
      </div></div></div>
      <div class="bp-float"></div>`;
    const body = this.el.querySelector('.bp-body');
    if (scrollTo) {
      const t = body.querySelector(`.verse[data-n="${scrollTo}"]`);
      if (t) body.scrollTop = this._scrollEnd ? Math.max(0, t.offsetTop + t.offsetHeight - body.clientHeight * 0.7) : Math.max(0, t.offsetTop - body.clientHeight * 0.3);
      this._scrollEnd = false;
    } else if (keepScroll != null) body.scrollTop = keepScroll;
    this._painted = `${this.book}:${this.ch}`;
    this.renderFloat();
    refreshScroller(body);
    this.bindCommon();
    this.bindVerses(body);
    lockSelTouch(body, !!this.o.onDrag);
  }

  renderFloat() {
    const f = this.el.querySelector('.bp-float');
    if (!f) return;
    const sel = this.combined; // 장을 넘는 범위면 하나로 (말 2:10-3:1)
    // 아래 막대 (12/8 민정님 통일): 늘 바탕을 깐 막대 = 안내 문장 + 버튼.
    //  · 본문 바꾸기 모드: [취소] [적용]   · 구절만 고르는 화면: [선택 해제] 한 개 (예전 왼쪽 X만)
    //  · 노트에 넣기 등: [취소] [버튼] (예전 바탕 없는 X + 버튼)
    let bar = this.o.bar?.(sel);
    if (!bar && sel) {
      const acts = this.o.actions ? this.o.actions(sel) : [];
      bar = { hint: this.o.selHint?.(sel) ?? '앞뒤 구절을 눌러 범위를 늘리거나 줄여요', acts, onCancel: () => this.clearSel() };
    }
    if (this.el.classList.contains('bp-has-bar') !== !!bar) {
      this.el.classList.toggle('bp-has-bar', !!bar);
      const body = this.el.querySelector('.bp-body'); if (body) refreshScroller(body); // 아래 여백이 바뀌어 스크롤 길이도 바뀌어요
    }
    if (bar) {
      const acts = bar.acts || [{ label: bar.label, short: bar.short, disabled: bar.disabled, onClick: () => bar.onOk() }];
      const hint = bar.hintHTML ?? esc(bar.hint || '');
      f.innerHTML = `<div class="bp-bar">${hint ? `<p class="bp-bar-hint">${hint}</p>` : ''}<div class="bp-bar-btns">${acts.length
        ? `${acts.length >= 2 // 버튼이 셋이면 취소는 아이콘 (12/9 민정님: 버튼이 넘쳐요)
          ? `<button class="btn btn-l btn-secondary bp-bar-cancel bp-bar-x" aria-label="취소" title="취소">${icon.x}</button>`
          : `<button class="btn btn-l btn-secondary bp-bar-cancel">취소</button>`}${acts.map((a, i) => `<button class="btn btn-l ${a.kind === 'outline' || a.kind === 'secondary' ? 'btn-secondary' : 'btn-primary'} bp-bar-ok" data-a="${i}"${a.disabled ? ' disabled' : ''}>${esc(a.label)}</button>`).join('')}`
        : `<button class="btn btn-l btn-secondary bp-bar-clear">선택 해제</button>`}</div></div>`;
      f.querySelector('.bp-bar-cancel, .bp-bar-clear')?.addEventListener('click', () => bar.onCancel());
      f.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => { const a = acts[+b.dataset.a]; if (!a.disabled) a.onClick(sel); }));
      // 그래도 글자가 넘치면(좁은 판 · 긴 범위 '말 2:10-3:1') 짧은 이름으로 (예: '본문으로 넣기'). 글자는 자르지 않아요
      f.querySelectorAll('[data-a]').forEach((b) => { const a = acts[+b.dataset.a]; if (a.short && b.scrollWidth > b.clientWidth + 1) { b.textContent = a.short; b.setAttribute('aria-label', a.label); b.title = a.label; } }); // 읽어 주기·길게 누르기엔 전체 이름
      bar.bind?.(f);
      return;
    }
    const pill = this.o.backPill?.(this.book, this.ch);
    f.innerHTML = pill ? `<button class="back-today">${icon.backReturn} ${esc(pill.label)}</button>` : '';
    f.querySelector('.back-today')?.addEventListener('click', pill?.onClick);
  }

  bindCommon(root) {
    const el = root || this.el;
    el.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { this.view = b.dataset.go; this.query = ''; this.render({ scrollTo: this.sel?.from }); }));
    el.querySelectorAll('[data-sort]').forEach((b) => b.addEventListener('click', () => { this.sort = b.dataset.sort; this.render(); }));
    el.querySelectorAll('[data-book]').forEach((b) => b.addEventListener('click', () => {
      this.book = +b.dataset.book; this.sel = null; this.span = null; pushRecentBook(this.book); this.picked = true;
      if (B.chapterCount(this.book) === 1) { this.ch = 1; this.view = 'verses'; } else this.view = 'chapters';
      this.render(); this.o.onChange?.();
    }));
    el.querySelectorAll('[data-ch]').forEach((b) => b.addEventListener('click', () => {
      this.goChapter(+b.dataset.ch); this.view = 'verses'; this.render(); this.o.onChange?.();
    }));
    el.querySelectorAll('[data-jump]').forEach((b) => b.addEventListener('click', () => {
      const [bk, ch, v] = b.dataset.jump.split('|').map((x) => +x || null);
      this.book = bk; this.query = ''; pushRecentBook(bk); this.picked = true;
      if (!ch) { this.view = B.chapterCount(bk) === 1 ? 'verses' : 'chapters'; this.ch = 1; this.render(); this.o.onChange?.(); return; }
      this.setLocation(bk, ch, v ? { from: v, to: v } : null, v);
    }));
    el.querySelector('[data-act="tr"]')?.addEventListener('click', (e) => this.o.onTrChip?.(e.currentTarget));
    el.querySelector('[data-act="aa"]')?.addEventListener('click', () => {
      if (this.o.onAa) { this.o.onAa(); return; } // 성경 탭과 같은 보기 설정 바텀시트 (11/26)
      const i = SIZES.indexOf(settings.verseSize);
      settings.verseSize = SIZES[(i + 1) % SIZES.length]; saveSettings();
      el.querySelector('.bp-body').style.setProperty('--verse-size', settings.verseSize + 'px');
    });
    el.querySelector('[data-act="chnotes"]')?.addEventListener('click', () => { this.chNotesOpen = !this.chNotesOpen; this.render({ keepScroll: true }); });
    // 펼친 목록 밖(본문)을 누르면 접어요
    if (this.chNotesOpen) el.querySelector('.bp-body')?.addEventListener('pointerdown', () => { this.chNotesOpen = false; this.render({ keepScroll: true }); }, { once: true, capture: true });
    el.querySelectorAll('[data-note]').forEach((b) => b.addEventListener('click', () => this.o.onOpenNote?.(b.dataset.note)));
  }

  // 보기 설정(글꼴·크기·간격)을 바꾸면 바로 본문에 적용
  applyView() { const b = this.el.querySelector('.bp-body'); if (b && this.o.viewStyle) b.setAttribute('style', this.o.viewStyle()); }

  bindVerses(body) {
    let drag = null, lastTouch = null;
    let suppressClick = false;
    body.addEventListener('click', (e) => {
      if (suppressClick) { suppressClick = false; return; }
      const v = e.target.closest('.verse');
      if (!v) return;
      const n = +v.dataset.n;
      const tr = trBase(); // 대조 줄을 눌러도 기본 역본 구절로 골라요 (12/8)
      // 누르는 대로 이어서 골라요 (11/21): 9 → 10 → 11 을 누르면 9–11.
      //  고른 범위 밖 절 = 그 절까지 넓히기, 끝 절을 다시 누르면 그 절만 빼기, 하나만 고른 절을 다시 누르면 해제
      //  가운데 절 = 가까운 쪽 끝을 그 절로 옮기기: 위쪽 절이면 그 절부터, 아래쪽 절이면 그 절까지 (12/4 민정님: 위를 짧게 하기가 안 되던 것)
      if (this.o.crossChapter) {
        const s = this.span, next = nextVerseSel(s, absV(this.book, this.ch, n));
        this.span = next && { book: this.book, ...next, tr: s?.tr || tr };
        this.syncSpan();
      } else {
        const next = nextVerseSel(this.sel, n);
        this.sel = next && { ...next, tr: this.sel?.tr || tr };
      }
      if (!this.paintSel()) this.render({ keepScroll: true });
      this.o.onChange?.();
    });
    if (!this.o.onDrag) return;
    // 고른 구절 위에서: 노트 쪽 옆으로 움직이면 노트로 끌기, 그 밖엔 목록 스크롤 (꾹 눌렀다 움직이면 끌기).
    // 브라우저에 맡기면 방향을 잘못 읽어 끌기가 중간에 끊겨서, 방향 판단과 스크롤을 직접 해요 (11/21)
    body.addEventListener('pointerdown', (e) => {
      suppressClick = false;
      const v = e.target.closest('.verse.sel');
      if (!v || e.button > 0) return;
      drag = { x0: e.clientX, y0: e.clientY, t0: e.timeStamp, mode: null, id: e.pointerId, ly: e.clientY, lt: e.timeStamp, vy: 0,
        touchId: e.pointerType !== 'mouse' && lastTouch && Math.abs(e.timeStamp - lastTouch.at) < 80 ? lastTouch.id : null };
      cancelAnimationFrame(this._fling);
      try { body.setPointerCapture(e.pointerId); } catch {}
    }, { passive: true });
    const move = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.mode) {
        const dx = Math.abs(e.clientX - drag.x0), dy = Math.abs(e.clientY - drag.y0);
        if (Math.hypot(dx, dy) < 8) return;
        // 노트 쪽으로 옆으로 끌 때만 인용 끌기, 나머지(세로·비스듬히·반대쪽)는 목록 스크롤 (12/10 민정님: 고른 구절 위에서 스크롤이 안 됨 —
        // 손가락·펜슬로 밀면 보통 조금 비스듬해서, 예전엔 세로에서 30° 넘게 기울면 끌기로 읽었어요).
        // 꾹 누르고(0.35초) 움직이면 어느 방향이든 끌기 (비스듬히 노트로 끌고 싶을 때)
        const pr = body.getBoundingClientRect(), side = pr.left + pr.width / 2 < innerWidth / 2 ? 1 : -1; // 노트가 있는 쪽
        const toward = (e.clientX - drag.x0) * side > 0, held = e.timeStamp - drag.t0 > 350;
        drag.mode = this.o.onDrag.enabled?.() === false || !(held || (toward && dx >= dy)) ? 'scroll' : 'drag'; // 끌기를 꺼 둔 때(본문 편집 중)는 늘 스크롤
        suppressClick = true;
        if (drag.mode === 'drag') { body._dragging = true; this.o.onDrag.start?.(this.combined); }
      }
      if (drag.mode === 'scroll') { // 고른 구절은 touch-action: none 이라 막을 필요 없어요
        const dt = Math.max(1, e.timeStamp - drag.lt);
        body.scrollTop -= e.clientY - drag.ly;
        drag.vy = (e.clientY - drag.ly) / dt;
        drag.ly = e.clientY; drag.lt = e.timeStamp;
        return;
      }
      drag.lx = e.clientX; drag.ly2 = e.clientY;
      this.o.onDrag.move(e.clientX, e.clientY, this.combined);
    };
    // 터치 번호를 기억해 두고(포인터가 끊길 때 이어 받기), 포인터가 끊긴 뒤엔 터치로 끌기를 이어가요
    const tOf = (e) => drag && [...e.changedTouches].find((t) => t.identifier === drag.touchId);
    // 포인터와 터치 중 어느 쪽이 먼저 올지 몰라서 양쪽에서 맞춰요
    body.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      lastTouch = { id: e.changedTouches[0].identifier, at: e.timeStamp };
      if (drag && drag.touchId == null) drag.touchId = lastTouch.id;
    }, { passive: true });
    this._offTouch?.(); // 다시 그릴 때 문서에 붙인 것은 떼고 새로
    const tMove = (e) => {
      const t = drag?.viaTouch && tOf(e); if (!t) return;
      clearTimeout(drag.tmo); drag.tmo = null;
      drag.lx = t.clientX; drag.ly2 = t.clientY;
      this.o.onDrag.move(t.clientX, t.clientY, this.combined);
    };
    const tEnd = (e) => { const t = drag?.viaTouch && tOf(e); if (t) finish({ clientX: t.clientX, clientY: t.clientY }); };
    const tCancel = (e) => { if (drag?.viaTouch && tOf(e)) finish(null); };
    document.addEventListener('touchmove', tMove, { passive: true });
    document.addEventListener('touchend', tEnd, { passive: true });
    document.addEventListener('touchcancel', tCancel, { passive: true });
    this._offTouch = () => { document.removeEventListener('touchmove', tMove); document.removeEventListener('touchend', tEnd); document.removeEventListener('touchcancel', tCancel); };
    const up = (e) => {
      if (!drag || e.pointerId !== drag.id || drag.viaTouch) return;
      // 끄는 중에 iPad가 포인터를 끊어도(pointercancel) 손가락·펜슬은 아직 닿아 있을 수 있어요: 터치로 이어서 끌어요 (12/6)
      if (e.type === 'pointercancel' && drag.mode === 'drag' && drag.touchId != null) {
        const d = drag; d.viaTouch = true; d.lx = d.lx ?? e.clientX; d.ly2 = d.ly2 ?? e.clientY;
        d.tmo = setTimeout(() => { if (drag === d) finish(null); }, 250); // 터치도 안 이어지면 그때 취소
        return;
      }
      finish(e.type === 'pointercancel' ? null : e);
    };
    const finish = (e) => {
      const d = drag; drag = null; body._dragging = false;
      if (!d) return;
      clearTimeout(d.tmo);
      if (d.mode) setTimeout(() => (suppressClick = false), 300);
      if (d.mode === 'drag') this.o.onDrag.drop(e ? e.clientX : null, e ? e.clientY : null, this.combined);
      if (d.mode === 'scroll' && Math.abs(d.vy) > 0.05) {
        // 손을 떼면 미끄러지듯 조금 더 스크롤
        let v = d.vy * 16, last = performance.now();
        const step = (t) => {
          const k = (t - last) / 16; last = t;
          body.scrollTop -= v * k; v *= Math.pow(0.95, k);
          if (Math.abs(v) > 0.3) this._fling = requestAnimationFrame(step);
        };
        this._fling = requestAnimationFrame(step);
      }
    };
    // 수동(passive)으로 붙여요: 목록 어디를 만져도 웹킷이 JS를 기다렸다가 스크롤하던 것 (가끔 늦던 원인)
    body.addEventListener('pointermove', move, { passive: true });
    body.addEventListener('pointerup', up, { passive: true });
    body.addEventListener('pointercancel', up, { passive: true });
  }
}
