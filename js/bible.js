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
  if (!cache.has(key)) cache.set(key, fetch(`data/bible/${tr}/` + String(id).padStart(2, '0') + '.json').then((r) => { if (!r.ok) throw new Error('bible ' + r.status); return r.json(); }).catch((e) => { cache.delete(key); throw e; }));
  return cache.get(key);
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
  return `${name} ${p.ch}:${p.from}${p.to && p.to !== p.from ? '-' + p.to : ''}`;
}

export function overlaps(a, b) {
  if (a.book !== b.book || a.ch !== b.ch) return false;
  const af = a.from || 1, at = a.to || a.from || 999;
  const bf = b.from || 1, bt = b.to || b.from || 999;
  return af <= bt && bf <= at;
}
