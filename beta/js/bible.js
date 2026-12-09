// 성경 본문 데이터 (바꿔 끼울 수 있는 별도 파일)
// data/bible/<번역본>/books.json + 01.json … 66.json
// 다른 번역본을 쓰려면 같은 형식의 폴더를 만들고 TRANSLATION만 바꾸면 돼요.

export const TRANSLATION = 'krv'; // 개역한글 (기본)
const base = `data/bible/${TRANSLATION}/`;
// 역본 (12/8 피그마 Version 1039:43519): 개역한글 + KJV + WEB (모두 저작권 없음). 개역개정 · 새번역은 허락을 받은 뒤에
// KJV: eBible.org eng-kjv (1769 Blayney), WEB: eBible.org engwebp — 둘 다 Public Domain. 책마다 파일 하나, 볼 때만 불러요
export const TR = {
  krv: { name: '개역한글', short: '한글', sub: '1961년, 옛 표현' },
  kjv: { name: 'KJV', short: 'KJV', sub: '영어, 1611년 고전 번역' },
  web: { name: 'WEB', short: 'WEB', sub: '영어, 현대 영어' },
};
export const TR_IDS = Object.keys(TR);
export const trOf = (p) => (p && TR[p.tr] ? p.tr : TRANSLATION); // 예전 노트 · 북마크(역본 없음) = 개역한글
export const trName = (tr) => (TR[tr] || TR[TRANSLATION]).name;
export const trRo = (tr) => ({ krv: '개역한글로', kjv: 'KJV로', web: 'WEB으로' })[tr] || trName(tr) + '로'; // ~로 (WEB = 웹이라 '으로')

let index = null;
const cache = new Map();

export async function loadIndex() {
  if (!index) index = await (await fetch(base + 'books.json')).json();
  return index;
}
export const books = () => index.books;
export const book = (id) => index.books[id - 1];
export const verseCount = (b, c) => index.books[b - 1].verses[c - 1];
export const chapterCount = (b) => index.books[b - 1].verses.length;

export async function loadBook(id, tr = TRANSLATION) {
  if (!TR[tr]) tr = TRANSLATION;
  const key = tr + ':' + id;
  if (!cache.has(key)) cache.set(key, fetchBook(`data/bible/${tr}/` + String(id).padStart(2, '0') + '.json').catch((e) => { cache.delete(key); throw e; }));
  return cache.get(key);
}
// 성경 파일은 기기에 한 번 받아 두고 다음부터는 바로 꺼내요 (12/8 3차 민정님: 노트를 열면 왼쪽 성경이 늦게 나올 때가 있음).
// 앱(아이패드)에선 서비스 워커가 안 돌아서, 브라우저 캐시가 지나면(10분) 매번 서버에 다시 물어봐 늦었어요. 본문은 바뀌지 않으니 받아 둔 걸 써요
const BIBLE_CACHE = 'lumenib-bible-v1';
async function fetchBook(url) {
  const get = async () => { const r = await fetch(url); if (!r.ok) throw new Error('bible ' + r.status); return r; };
  let c = null;
  try { c = typeof caches !== 'undefined' ? await caches.open(BIBLE_CACHE) : null; } catch { c = null; }
  if (c) {
    try { const hit = await c.match(url); if (hit) return await hit.json(); } catch { /* 깨진 항목이면 다시 받아요 */ }
    const r = await get();
    c.put(url, r.clone()).catch(() => {});
    return r.json();
  }
  return (await get()).json();
}
// 곧 볼 것 같은 권(최근 노트의 본문)을 미리 받아 둬요. 받는 중 실패는 조용히
export function prefetchBooks(ids, tr = TRANSLATION) {
  const run = () => [...new Set(ids)].slice(0, 8).forEach((id) => loadBook(id, tr).catch(() => {}));
  (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(run);
}
export async function getVerses(b, c, from = 1, to, tr = TRANSLATION) {
  const data = await loadBook(b, tr);
  const ch = data.chapters[c - 1] || [];
  const end = to || ch.length;
  return ch.slice(from - 1, end).map((t, i) => ({ n: from + i, t }));
}

// 표기: 로마서 8:35-37 / 롬 8:35-37
export function refText(p, short = false) {
  if (!p) return '';
  const b = book(p.book);
  const name = short ? b.abbr : b.name;
  if (!p.from) return `${name} ${p.ch}장`;
  if (p.toCh && p.toCh !== p.ch) return `${name} ${p.ch}:${p.from}-${p.toCh}:${p.to}`; // 장을 넘는 인용 (12/9)
  return `${name} ${p.ch}:${p.from}${p.to && p.to !== p.from ? '-' + p.to : ''}`;
}

// 장을 넘는 본문 (12/9 민정님: 말라기 2:10~3:1): 노트에는 장마다 한 본문으로 들어가요(2:10-17, 3:1).
// 앞 본문이 그 장 끝 절까지이고 뒤 본문이 다음 장 1절부터면 한 덩어리로 묶어 '말라기 2:10-3:1'로 보여 줘요
// 묶음은 장을 넘겨 이어 고른 본문(뒤 본문에 join 표시)만이에요. 예전 노트에 따로 넣은 두 본문은 그대로 두 칸 (손글씨 자리가 안 바뀌게)
export const continues = (a, b) => !!(a && b && b.join && a.book === b.book && b.ch === a.ch + 1 && a.from && b.from === 1 && (a.to || a.from) === verseCount(a.book, a.ch) && (a.tr || '') === (b.tr || ''));
// 장을 넘는 범위(toCh가 있는 인용 · 고른 범위)를 장마다 나눠요. 뒤 장에는 join 표시
export function splitRange(p) {
  if (!p.toCh || p.toCh === p.ch) { const { toCh, ...r } = p; return [r]; }
  const { toCh, ...base } = p, out = [];
  for (let c = p.ch; c <= toCh; c++) out.push({ ...base, ch: c, from: c === p.ch ? p.from : 1, to: c === toCh ? p.to : verseCount(p.book, c), ...(c > p.ch ? { join: true } : {}) });
  return out;
}
// 여러 장 범위의 구절 (뒤 장 첫 절 번호는 '3:1'처럼)
export async function getRange(p, tr) {
  const parts = splitRange(p), out = [];
  for (const [k, q] of parts.entries()) {
    const vs = await getVerses(q.book, q.ch, q.from, q.to, tr);
    vs.forEach((v, j) => out.push(k && !j ? { ...v, n: `${q.ch}:${v.n}` } : v));
  }
  return out;
}
export function groupRefs(ps) {
  const out = [];
  ps.forEach((p, i) => { const g = out[out.length - 1]; if (g && continues(ps[i - 1], p)) g.push(p); else out.push([p]); });
  return out;
}
export function groupText(g, short = false) {
  if (g.length === 1) return refText(g[0], short);
  const a = g[0], z = g[g.length - 1], b = book(a.book);
  return `${short ? b.abbr : b.name} ${a.ch}:${a.from}-${z.ch}:${z.to || z.from}`;
}
export const refsText = (ps, short = false) => groupRefs(ps).map((g) => groupText(g, short)).join(', ');

export function overlaps(a, b) {
  if (a.book !== b.book || a.ch !== b.ch) return false;
  const af = a.from || 1, at = a.to || a.from || 999;
  const bf = b.from || 1, bt = b.to || b.from || 999;
  return af <= bt && bf <= at;
}
