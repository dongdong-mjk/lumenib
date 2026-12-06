// 노트 · 설정 저장. 노트는 기기의 큰 저장소(IndexedDB, 12/6~)에 한 편씩, 설정은 localStorage에 저장하고,
// 로그인하면 cloud.js 가 내 노트(owner = 내 계정)를 서버에 올리고 내려받아요.
import { uid, todayISO } from './util.js';

const KEY_NOTES = 'lumenib.v1.notes';
const KEY_SET = 'lumenib.v1.settings';
const KEY_RECENT = 'lumenib.v1.recentBooks';

const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

// ---------- 미리 넣어 둔 예전 노트 (테스트용 예시 데이터) ----------
// ink = 손글씨 대신 손글씨 글꼴로 보여 주는 줄들. [줄 번호, html]
const h = (cls, t) => `<span class="${cls}">${t}</span>`;
const SEED = [
  {
    id: 'seed-rom835', date: '2025-11-09', title: '흔들리는 삶, 변함없는 사랑', preacher: '홍길동',
    passages: [{ book: 45, ch: 8, from: 35, to: 35 }],
    ink: [
      [0, h('hl-y', ' 말씀 묵상 ')],
      [1, '•  승리의 근거는 내 힘이 아니라'],
      [2, '    나를 사랑하시는 ' + h('hl-y', '주님') + '께 있다.'],
      [3, '•  어려움이 사라져야만 이기는 것이 아니다.'],
      [4, '    그 안에서도 ' + h('hl-y', '믿음을 지키며') + ' 걸어가는 것.'],
      [5, '          <span class="blue">→</span>  ' + h('ul', '이미 받은 사랑을 의지하기')],
      [7, h('hl-y', ' 오늘의 적용 ')],
      [8, '☐  문제보다 ' + h('hl-y', '주님의 사랑') + '을 먼저 바라보기'],
      [9, '☐  두려운 일 앞에서 ' + h('hl-y', '작은 순종') + ' 실천하기'],
      [10, '☐  오늘 붙들어 주신 ' + h('hl-y', '은혜') + ' 한 가지 기록하기'],
      [12, '오늘의 감사  ________________________'],
      [14, h('hl-b', ' 주님, 제 힘으로 버티려 하기보다 ')],
      [15, h('hl-b', ' 주님의 사랑 안에 머물게 하소서. ')],
    ],
  },
  {
    id: 'seed-rom837', date: '2025-06-15', title: '고난 한가운데서도 넉넉히', preacher: '홍길동',
    passages: [{ book: 45, ch: 8, from: 37, to: 37 }],
    ink: [
      [0, h('hl-y', ' 넉넉히 이긴다 ') + '  =  겨우 버티는 것 X'],
      [1, '                              <span class="red">넘치도록</span> 이기는 것 O'],
      [3, '•  고난이 없어서가 아니라'],
      [4, '    ' + h('hl-b', '주님이 함께 하시기 때문에') + ' 이긴다'],
      [5, '•  "모든 일에" → 예외 없음!'],
      [7, h('ul', '내 삶에 적용')],
      [8, '☐  이번 주 힘든 일을 적어 보고 기도하기'],
      [9, '☐  감사 세 가지 매일 쓰기'],
    ],
  },
  {
    id: 'seed-psa118a', date: '2026-11-15', title: '여호와께 감사하라', preacher: '김은혜',
    passages: [{ book: 19, ch: 118, from: 1, to: 4 }],
    ink: [[0, h('hl-y', ' 감사는 기억에서 시작된다 ')], [1, '•  그 인자하심이 영원함 → 오늘도 유효'], [3, '☐  한 주 동안 받은 은혜 적기']],
  },
  {
    id: 'seed-mat918', date: '2026-11-08', title: '네 믿음이 너를 구원하였다', preacher: '홍길동',
    passages: [{ book: 40, ch: 9, from: 18, to: 26 }],
    ink: [[0, h('hl-y', ' 옷자락이라도 ')], [1, '•  작은 믿음도 주님은 보신다'], [2, '•  "딸아 안심하라" → 관계의 회복']],
  },
  {
    id: 'seed-rev21', date: '2026-11-01', title: '처음 사랑을 회복하라', preacher: '이소망',
    passages: [{ book: 66, ch: 2, from: 1, to: 7 }],
    ink: [[0, h('hl-y', ' 처음 사랑 ')], [1, '•  수고와 인내가 있어도 사랑이 식을 수 있다'], [2, '☐  처음 믿을 때를 기억하기']],
  },
  {
    id: 'seed-mat914', date: '2026-10-25', title: '새 포도주는 새 부대에', preacher: '홍길동',
    passages: [{ book: 40, ch: 9, from: 14, to: 18 }],
    ink: [[0, h('hl-y', ' 새 부대 ')], [1, '•  익숙한 방식을 내려놓기']],
  },
  {
    id: 'seed-psa118b', date: '2025-03-02', title: '그 인자하심이 영원함이로다', preacher: '김은혜',
    passages: [{ book: 19, ch: 118, from: 1, to: 1 }],
    ink: [[0, h('hl-y', ' 영원한 인자하심 ')], [1, '•  상황은 변해도 하나님의 성품은 그대로']],
  },
  {
    id: 'seed-psa118c', date: '2024-09-08', title: '감사의 문으로 들어가라', preacher: '이소망',
    passages: [{ book: 19, ch: 118, from: 1, to: 4 }],
    ink: [[0, h('hl-y', ' 감사의 고백 ')], [1, '•  이스라엘 · 아론의 집 · 경외하는 자 → 모두']],
  },
].map((n) => ({ ...n, seed: true, paper: 'lined', pages: [{ strokes: [] }], citations: [] }));

let userNotes = read(KEY_NOTES, []);

// ---------- 기기 노트 저장소: IndexedDB (12/6 민정님) ----------
// localStorage는 5MB 정도라 손글씨 노트 10편쯤이면 차서 저장이 조용히 실패했어요. IndexedDB는 iPad 용량의 15% 정도까지 써요.
// 노트를 한 편씩 따로 저장해요 (바뀐 노트만). 열 수 없으면(사생활 보호 모드 등) 예전처럼 localStorage에 저장해요.
// 옛 키(lumenib.v1.notes)와 같이 쓰기: 베타와 진짜 사이트가 같은 기기 저장소를 써서, 진짜 사이트가 아직 옛 코드인 동안에는
//  - 베타(새 코드)는 옛 키에도 같이 적어 둬요 (진짜 사이트로 돌아가도 노트가 그대로 보이게)
//  - 옛 코드가 옛 키를 고쳤으면(마지막으로 적어 둔 것과 다르면) 다음에 켤 때 그걸 받아들여요
// 진짜 사이트에 새 코드가 올라가면 진짜 사이트는 옛 키를 옮긴 뒤 지워요 (MIRROR_LS = 베타에서만)
const IS_BETA_PATH = typeof location !== 'undefined' && /\/beta\//.test(location.pathname);
let MIRROR_LS = IS_BETA_PATH;
export const __setMirror = (v) => { MIRROR_LS = v; }; // 회귀 점검용 (베타 주소처럼)
const IDB_NAME = 'lumenib', IDB_NOTES = 'notes', IDB_META = 'meta';
let idb = null;
const noteKey = (n) => (n.owner || '') + '\u0001' + n.id;
const savedSum = new Map(); // key → 저장한 내용의 지문
function strSum(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return str.length + ':' + h.toString(36); }
const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const txDone = (t) => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error || new Error('abort')); });
function openIdb() {
  return new Promise((ok, no) => {
    if (typeof indexedDB === 'undefined') { no(new Error('no idb')); return; }
    const r = indexedDB.open(IDB_NAME, 1);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains(IDB_NOTES)) d.createObjectStore(IDB_NOTES); if (!d.objectStoreNames.contains(IDB_META)) d.createObjectStore(IDB_META); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
    setTimeout(() => no(new Error('timeout')), 4000); // 열리지 않으면 localStorage로
  });
}
let meta = {};
const putMeta = (t) => t.objectStore(IDB_META).put(meta, 'state');
// 앱을 켤 때 한 번 (홈을 그리기 전에). 실패해도 지금처럼 localStorage로 계속 써요
export async function loadNotes() {
  let remirror = false;
  try {
    idb = await openIdb();
    meta = (await req(idb.transaction(IDB_META).objectStore(IDB_META).get('state'))) || {};
    let lsRaw = null; try { lsRaw = localStorage.getItem(KEY_NOTES); } catch {}
    const lsNew = lsRaw != null && strSum(lsRaw) !== meta.lsSum; // 옛 키가 처음이거나, 옛 코드가 고쳤어요
    if (!meta.migrated || lsNew) {
      const list = lsRaw ? JSON.parse(lsRaw) : (meta.migrated ? null : []);
      if (list && meta.migrated) {
        remirror = false;
        // 옛 키를 그대로 덮어쓰지 않고 합쳐요 (12/6): 같은 노트는 더 새것, 베타에서만 쓰고 옛 키에 못 적은 노트는 남겨요.
        // 옛 키에 적어 둔 적이 있는데 지금 없는 노트는 옛 코드가 지운 것이라 빼요
        const inLs = new Map(list.map((n, i) => [noteKey(n), i])), was = new Set(meta.lsKeys || []);
        for (const n of await req(idb.transaction(IDB_NOTES).objectStore(IDB_NOTES).getAll())) {
          const k = noteKey(n), i = inLs.get(k);
          if (i != null) { if ((Number(n.updatedAt) || 0) > (Number(list[i].updatedAt) || 0)) { list[i] = n; remirror = true; } }
          else if (!was.has(k)) { list.push(n); remirror = true; }
        }
      }
      if (list) {
        const t = idb.transaction([IDB_NOTES, IDB_META], 'readwrite'), st = t.objectStore(IDB_NOTES);
        st.clear();
        for (const n of list) st.put(n, noteKey(n));
        meta = { ...meta, migrated: true, lsSum: lsRaw != null ? strSum(lsRaw) : null, lsKeys: lsRaw != null ? JSON.parse(lsRaw).map(noteKey) : [], movedAt: Date.now() };
        putMeta(t);
        await txDone(t);
        const cnt = await req(idb.transaction(IDB_NOTES).objectStore(IDB_NOTES).count());
        if (cnt !== new Set(list.map(noteKey)).size) throw new Error('count ' + cnt + '/' + list.length); // 다 들어갔는지 확인
        userNotes = list;
      }
    } else {
      userNotes = await req(idb.transaction(IDB_NOTES).objectStore(IDB_NOTES).getAll());
    }
    savedSum.clear();
    for (const n of userNotes) savedSum.set(noteKey(n), strSum(JSON.stringify(n)));
    // 진짜 사이트(새 코드)는 옮기고 나면 옛 키를 지워요. 베타는 진짜 사이트(옛 코드)를 위해 남겨 둬요
    if (!MIRROR_LS && lsRaw != null) { try { localStorage.removeItem(KEY_NOTES); } catch {} meta.lsSum = null; const t = idb.transaction(IDB_META, 'readwrite'); putMeta(t); await txDone(t).catch(() => {}); }
    loadInfo = lsRaw == null ? '옛 키 없음' : lsNew || !meta.movedAt ? '옛 키 받아옴' : '옛 키 같음';
    if (remirror && MIRROR_LS) flushNotes(); // 합친 결과를 옛 키에도 적어 둬요
    try { navigator.storage?.persist?.(); } catch {} // 기기 공간이 모자랄 때 iPad가 지우지 않게 부탁
  } catch (e) {
    console.warn('[store] IndexedDB를 쓸 수 없어 기기 저장소(localStorage)에 저장해요', e);
    try { idb?.close(); } catch {}
    idb = null;
  }
  return !!idb;
}
export const noteBackend = () => (idb ? 'idb' : 'ls');
// 베타 설정 화면 맨 아래에 보이는 저장 상태 (12/6, 원인 찾기용)
let loadInfo = '';
export function storeInfo() {
  let ls = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ls += k.length + (localStorage.getItem(k) || '').length; } } catch {}
  return `${noteBackend()} · 노트 ${userNotes.length} · localStorage ${(ls * 2 / 1048576).toFixed(2)}MB${loadInfo ? ' · ' + loadInfo : ''}`;
}
export const saveHooks = { failed: () => {} }; // 저장 실패 안내 (app.js가 채워요)
let lastSave = Promise.resolve(true);
export const notesSaved = () => lastSave; // 회귀 점검용: 마지막 저장이 끝날 때까지
// 기다리던 저장을 바로 하고 끝날 때까지 (베타 모드 전환처럼 페이지를 바꾸기 전에, 12/6)
// 베타: 옛 키 적기는 떠날 때만, 그 자리에서 바로 (매번 통째로 쓰면 앱이 멈칫해요. 페이지가 닫히기 전에 끝나야 해요).
// 꽉 차서 실패해도 괜찮아요: 저장의 기준은 IndexedDB예요
function mirrorLs() {
  const raw = JSON.stringify(userNotes);
  try { localStorage.setItem(KEY_NOTES, raw); meta.lsSum = strSum(raw); meta.lsKeys = userNotes.map(noteKey); }
  catch { try { const cur = localStorage.getItem(KEY_NOTES); meta.lsSum = cur != null ? strSum(cur) : null; } catch {} }
}
export function flushNotes() {
  clearTimeout(saveTimer); savePending = false;
  if (idb && MIRROR_LS) mirrorLs();
  if (idb) { lastSave = lastSave.then(() => saveToIdb(true, true)).catch((e) => { console.warn('[store] 저장 실패', e); saveHooks.failed(e); return false; }); return lastSave; }
  saveNotes(true); return lastSave;
}
// 베타: 실제 사이트(옛 코드)가 막 떠나며 옛 키에 적은 것이 늦게 보일 때가 있어요(iPad). 켠 뒤 잠깐 있다 한 번 더 봐요 (12/6)
export async function recheckLegacy() {
  if (!idb || !MIRROR_LS || savePending) return false;
  let raw = null; try { raw = localStorage.getItem(KEY_NOTES); } catch {}
  if (raw == null || strSum(raw) === meta.lsSum) return false;
  await lastSave;
  return loadNotes();
}
// 노트마다 글자로 바꾸는 건 무거워서(손글씨가 많으면 수 MB), 겉으로 보이는 표시가 그대로인 노트는 건너뛰어요.
// 떠날 때(flush)는 전부 다시 비교해서 표시에 안 잡힌 고침도 빠짐없이 저장해요 (12/6)
const quickSig = new WeakMap();
function cheapSig(n) {
  let sc = 0; for (const pg of n.pages || []) sc += pg.strokes?.length || 0;
  return [n.updatedAt, n.owner, n.deleted ? 1 : 0, n._dirty ? 1 : 0, n.category || '', n.done ? 1 : 0, n.title, n.trashedAt || '', n.paper || '', n.passages?.length || 0, n.citations?.length || 0, n.pages?.length || 0, sc].join('|');
}
function saveToIdb(full = false) {
  const t = idb.transaction([IDB_NOTES, IDB_META], 'readwrite'), st = t.objectStore(IDB_NOTES);
  const now = new Map();
  let n0 = 0;
  for (const n of userNotes) {
    const k = noteKey(n), c = cheapSig(n), q = quickSig.get(n);
    let sum;
    if (!full && q && q.c === c && savedSum.get(k) === q.sum) sum = q.sum;
    else { sum = strSum(JSON.stringify(n)); quickSig.set(n, { c, sum }); }
    now.set(k, sum);
    if (savedSum.get(k) !== sum) { st.put(n, k); n0++; }
  }
  for (const k of savedSum.keys()) if (!now.has(k)) { st.delete(k); n0++; }
  let mirrored = full && MIRROR_LS; // 떠날 때 옛 키에 적은 지문(meta)도 같이 남겨요
  if (mirrored) putMeta(t);
  return txDone(t).then(() => { savedSum.clear(); now.forEach((v, k) => savedSum.set(k, v)); return true; });
}

// 지금 로그인한 계정 (없으면 null = 이 기기에만 저장하는 노트만 보여요)
let owner = null;
const visible = (n) => !n.deleted && (owner ? n.owner === owner : !n.owner);
export const setOwner = (uid) => { owner = uid || null; };
export const hooks = { changed: () => {} }; // cloud.js 가 채워요

// 예시 노트도 노트 목록에서 지울 수 있어요 (지운 예시는 설정에 번호만 기억, 11/25)
// 예시 노트는 앱에서 뺐어요 (11/25 민정님: 테스트로 만든 노트 없애기). 다시 보이게 하려면 true
const SHOW_EXAMPLES = false;
const seedShown = (n) => SHOW_EXAMPLES && !(settings.hiddenSeeds || []).includes(n.id) && !(settings.trashedSeeds || {})[n.id];
const byRecent = (a, b) => (b.date + (b.updatedAt || '')).localeCompare(a.date + (a.updatedAt || ''));
export const allNotes = () => { purgeTrash(); return [...userNotes.filter((n) => visible(n) && !n.trashedAt), ...SEED.filter(seedShown)].sort(byRecent); };

// ---------- 휴지통 (12/1 피그마 T8.노트 목록 · 휴지통) ----------
// 지운 노트는 30일 동안 휴지통에 있다가 저절로 완전히 지워져요. 휴지통에서 복구하거나 바로 완전히 지울 수 있어요
export const TRASH_DAYS = 30;
const DAY = 86400000;
// 휴지통에 들어간 시각 (예시 노트는 설정에 따로 적어 둬요)
export const trashedAt = (n) => n.trashedAt || (settings.trashedSeeds || {})[n.id] || 0;
export const trashLeftDays = (n) => Math.max(1, Math.ceil((trashedAt(n) + TRASH_DAYS * DAY - Date.now()) / DAY));
export const trashedNotes = () => {
  purgeTrash();
  const seeds = SHOW_EXAMPLES ? SEED.filter((n) => !(settings.hiddenSeeds || []).includes(n.id) && (settings.trashedSeeds || {})[n.id]) : [];
  return [...userNotes.filter((n) => visible(n) && n.trashedAt), ...seeds].sort((a, b) => trashedAt(b) - trashedAt(a));
};
let purging = false;
function purgeTrash() {
  if (purging) return;
  purging = true;
  try {
    const old = Date.now() - TRASH_DAYS * DAY;
    const ids = userNotes.filter((n) => visible(n) && n.trashedAt && n.trashedAt < old).map((n) => n.id);
    const seeds = Object.entries(settings.trashedSeeds || {}).filter(([, t]) => t < old).map(([id]) => id);
    if (ids.length || seeds.length) eraseNotes([...ids, ...seeds]);
  } finally { purging = false; }
}
export const getNote = (id) => userNotes.find((n) => n.id === id && (owner ? n.owner === owner : !n.owner)) || (SHOW_EXAMPLES ? SEED.find((n) => n.id === id) : undefined);

export function newNote({ date, title, preacher, passages, paper, category }) {
  const n = {
    id: uid(), date: date || todayISO(), title: title || '', preacher: preacher || '', category: category || null,
    passages: passages || [], paper: paper || settings.lastPaper || 'lined', pages: [{ strokes: [] }], citations: [],
    createdAt: Date.now(), updatedAt: String(Date.now()), done: false,
  };
  if (owner) { n.owner = owner; n._dirty = 1; }
  userNotes.unshift(n);
  saveNotes();
  hooks.changed(n);
  return n;
}

let saveTimer;
// 저장은 노트 전체를 글자로 바꿔 쓰는 무거운 일이라, 쓰는 도중에 하면 그동안 툴바 누름 등이 늦게 먹혔어요.
// 손을 대고 있지 않을 때까지 기다렸다가(마지막 터치 뒤 0.8초) 저장해요. 앱을 닫거나 화면을 떠날 땐 바로 저장해요.
let lastTouchAt = 0, savePending = false;
if (typeof document !== 'undefined') {
  // passive: 화면 전체에 붙는 감시라, 수동(passive)이 아니면 웹킷이 모든 터치마다 JS를 기다렸다가 스크롤을 시작해요
  document.addEventListener('pointerdown', () => { lastTouchAt = performance.now(); }, { capture: true, passive: true });
  document.addEventListener('pointerup', () => { lastTouchAt = performance.now(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNotes(); });
  window.addEventListener('pagehide', () => flushNotes());
}
export const quietMs = () => performance.now() - lastTouchAt; // 마지막 터치 뒤 지난 시간
export function saveNotes(now = false) {
  clearTimeout(saveTimer);
  savePending = true;
  const run = () => {
    savePending = false;
    if (idb) {
      lastSave = lastSave.then(() => saveToIdb()).catch((e) => { console.warn('[store] 저장 실패', e); saveHooks.failed(e); return false; });
      return;
    }
    if (!write(KEY_NOTES, userNotes)) { console.warn('저장 공간이 부족해요'); saveHooks.failed(new Error('quota')); lastSave = Promise.resolve(false); }
    else lastSave = Promise.resolve(true);
  };
  const later = () => {
    const quiet = performance.now() - lastTouchAt;
    if (quiet < 800) saveTimer = setTimeout(later, 800 - quiet); else run();
  };
  if (now) run(); else saveTimer = setTimeout(later, 800);
}
export function touch(note) {
  if (note.seed) return;
  note.updatedAt = String(Date.now());
  if (note.owner) note._dirty = 1;
  saveNotes();
  hooks.changed(note);
}
export function deleteNote(id) {
  const n = userNotes.find((x) => x.id === id && (owner ? x.owner === owner : !x.owner));
  if (!n) return;
  if (n.owner) { // 서버에도 지웠다고 알려야 해서 표시만 남겨요
    Object.assign(n, { deleted: true, pages: [{ strokes: [] }], citations: [], updatedAt: String(Date.now()), _dirty: 1 });
    hooks.changed(n);
  } else userNotes = userNotes.filter((x) => x !== n);
  saveNotes(true);
}

// 노트 목록에서 지우면 휴지통으로 가요 (12/1). 되돌리기는 그대로 다시 꺼내요 (restoreNotes에 이 값을 넘겨요)
export function trashNotes(ids) {
  const now = Date.now(), snap = [];
  for (const id of ids) {
    if (SEED.some((x) => x.id === id)) {
      settings.trashedSeeds = { ...(settings.trashedSeeds || {}), [id]: now };
      snap.push({ seed: id, trash: true });
      continue;
    }
    const n = userNotes.find((x) => x.id === id && visible(x));
    if (!n || n.trashedAt) continue;
    n.trashedAt = now; n.updatedAt = String(now);
    if (n.owner) { n._dirty = 1; hooks.changed(n); }
    snap.push({ id, trash: true });
  }
  saveSettings(); saveNotes(true);
  return snap;
}
// 휴지통에서 꺼내요 (휴지통 '복구'와 지운 직후 '되돌리기')
export function untrashNotes(ids) {
  const now = Date.now();
  for (const id of ids) {
    if ((settings.trashedSeeds || {})[id]) { const t = { ...settings.trashedSeeds }; delete t[id]; settings.trashedSeeds = t; continue; }
    const n = userNotes.find((x) => x.id === id && visible(x));
    if (!n || !n.trashedAt) continue;
    delete n.trashedAt; n.updatedAt = String(now);
    if (n.owner) { n._dirty = 1; hooks.changed(n); }
  }
  saveSettings(); saveNotes(true);
}
// 휴지통에서 완전히 지워요 (되돌릴 수 없어요)
export function eraseNotes(ids) {
  for (const id of ids) {
    if (SEED.some((x) => x.id === id)) {
      const t = { ...(settings.trashedSeeds || {}) }; delete t[id]; settings.trashedSeeds = t;
      settings.hiddenSeeds = [...new Set([...(settings.hiddenSeeds || []), id])];
      continue;
    }
    deleteNote(id);
  }
  saveSettings();
}
export function restoreNotes(snap) {
  const back = (snap || []).filter((it) => it.trash).map((it) => it.seed || it.id);
  if (back.length) untrashNotes(back);
  for (const it of snap || []) {
    if (it.trash) continue;
    if (it.seed) { settings.hiddenSeeds = (settings.hiddenSeeds || []).filter((x) => x !== it.seed); continue; }
    const copy = it.note;
    delete copy.deleted;
    copy.updatedAt = String(Date.now());
    if (copy.owner) copy._dirty = 1;
    const i = userNotes.findIndex((x) => x.id === copy.id && x.owner === copy.owner);
    if (i >= 0) userNotes[i] = copy; else userNotes.push(copy);
    hooks.changed(copy);
  }
  saveSettings();
  saveNotes(true);
}

// 로그인 안 한 상태의 노트만 지워요 (로그인한 계정의 노트는 서버에 있어서 그대로)
export function resetAll() {
  userNotes = userNotes.filter((n) => n.owner);
  saveNotes(true);
  localStorage.removeItem(KEY_RECENT);
  delete catStore['']; saveCats(); // 분류도 기본 3개로
}

// ---------- 서버 동기화용 (cloud.js) ----------
export const ownedBy = (uid) => userNotes.filter((n) => n.owner === uid);
export const unownedCount = () => userNotes.filter((n) => !n.owner && !n.deleted).length;
// 로그인 전에 이 기기에서 쓴 노트를 내 계정으로 옮겨요 (동의 화면에서 알려 줌)
export function adoptUnowned(uid) {
  let k = 0;
  const remap = adoptCategories(uid);
  userNotes.forEach((n) => { if (!n.owner) { n.owner = uid; n._dirty = 1; if (n.category && remap[n.category]) n.category = remap[n.category]; k++; } });
  if (k) saveNotes(true);
  return k;
}
// 서버에서 받은 노트로 바꾸거나 새로 넣어요
export function putRemote(uid, note) {
  note.owner = uid;
  delete note._dirty;
  const i = userNotes.findIndex((n) => n.id === note.id && n.owner === uid);
  if (i >= 0) userNotes[i] = note; else userNotes.push(note);
}
export function removeLocal(uid, id) { userNotes = userNotes.filter((n) => !(n.id === id && n.owner === uid)); }
// 로그아웃하면 그 계정 노트는 이 기기에서 빼요 (서버에 그대로 있어요)
export function dropOwner(uid) { userNotes = userNotes.filter((n) => n.owner !== uid); saveNotes(true); clearBibleLocal(); delete catStore[uid]; saveCats(); }

// ---------- 설정 ----------
export const settings = Object.assign({ theme: 'system', fingerDraw: false, verseSize: 16, pencilTap: 'system', autoShape: true, keepAwake: true }, read(KEY_SET, {}));
// 예전엔 기본이 다크라 모두 'dark'로 저장돼 있었어요. 한 번만 시스템 설정을 따르게 바꿔요 (11/26 민정님)
if (!settings.themeV2) { settings.theme = 'system'; settings.themeV2 = true; write(KEY_SET, settings); }
export const saveSettings = () => write(KEY_SET, settings);

// ---------- 최근 고른 권 ----------
export const recentBooks = () => read(KEY_RECENT, [45, 19, 43]);
export function pushRecentBook(id) {
  const r = [id, ...recentBooks().filter((x) => x !== id)].slice(0, 3);
  write(KEY_RECENT, r);
}

// ---------- 성경 읽기 현황 (예시 데이터: 1,189장 중 355장) ----------
export function readingSeed(chapterCounts) {
  // 정해진 규칙으로 만든 예시 값이라 새로고침해도 같아요.
  // 몇 권은 다 읽고, 나머지는 앞에서부터 조금씩 읽은 모양. 합계 355장.
  const full = new Set([1, 8, 32, 37, 29, 33, 41, 45, 50, 51, 52, 53, 59, 60, 62, 63, 64, 65]);
  let seed = 11;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const prefix = chapterCounts.map((n, i) => (full.has(i + 1) ? n : rnd() < 0.45 ? Math.floor(rnd() * n * 0.6) : 0));
  let total = prefix.reduce((a, b) => a + b, 0);
  // 합계를 355에 맞추기 (다 읽은 권은 그대로)
  for (let guard = 0; total !== 355 && guard < 20000; guard++) {
    const i = Math.floor(rnd() * chapterCounts.length);
    if (full.has(i + 1)) continue;
    if (total > 355 && prefix[i] > 0) { prefix[i]--; total--; }
    else if (total < 355 && prefix[i] < chapterCounts[i] - 1) { prefix[i]++; total++; }
  }
  const out = [];
  chapterCounts.forEach((n, i) => { for (let c = 0; c < n; c++) out.push(c < prefix[i] ? 1 : 0); });
  return out;
}

// ---------- 성경 읽기 기록 (11/25: 성경 탭 "다 읽었어요"로 직접 표시) ----------
// "권:장" → 1. 예시 노트처럼, 예시 읽기 기록도 SHOW_EXAMPLES일 때만 처음에 깔아요
const KEY_READ = 'lumenib.v1.read';
let readMap = read(KEY_READ, null);
export function initReading(books) {
  if (readMap) return;
  readMap = {};
  if (SHOW_EXAMPLES) {
    const arr = readingSeed(books.map((b) => b.verses.length));
    let i = 0;
    books.forEach((b) => b.verses.forEach((_, c) => { if (arr[i++]) readMap[`${b.id}:${c + 1}`] = 1; }));
  }
  write(KEY_READ, readMap);
}
export const isRead = (book, ch) => !!readMap?.[`${book}:${ch}`];
export function setRead(book, ch, on) {
  if (!readMap) readMap = {};
  const k = `${book}:${ch}`;
  if (on) readMap[k] = 1; else delete readMap[k];
  write(KEY_READ, readMap);
  logBible('r', k, on ? 1 : 0);
}
export function resetBookReading(book) {
  for (const k of Object.keys(readMap || {})) if (k.startsWith(book + ':')) { delete readMap[k]; logBible('r', k, 0); }
  write(KEY_READ, readMap);
}
export const readCount = (book, chapters) => { let n = 0; for (let c = 1; c <= chapters; c++) if (isRead(book, c)) n++; return n; };
export const readingArray = (books) => { const out = []; books.forEach((b) => b.verses.forEach((_, c) => out.push(isRead(b.id, c + 1) ? 1 : 0))); return out; };

// ---------- 북마크 (성경 탭에서 구절 범위 하나 = 북마크 하나) ----------
const KEY_BM = 'lumenib.v1.bookmarks';
export const bookmarks = () => read(KEY_BM, []);
// 북마크 = 고른 범위 하나로 묶음 + 역본(tr). 같은 구절이라도 역본이 다르면 따로 저장해요 (11/26 민정님)
export const DEFAULT_TR = 'krv'; // 개역한글
const trOf = (p) => p.tr || DEFAULT_TR;
const sameBm = (a, b) => a.book === b.book && a.ch === b.ch && a.from === b.from && a.to === b.to && trOf(a) === trOf(b);
export const findBookmark = (p) => bookmarks().find((b) => sameBm(b, p));
export function addBookmark(p) { write(KEY_BM, [{ book: p.book, ch: p.ch, from: p.from, to: p.to, tr: trOf(p), t: Date.now() }, ...bookmarks().filter((b) => !sameBm(b, p))]); logBible('b', bmKey(p), 1); }
export function removeBookmark(p) { write(KEY_BM, bookmarks().filter((b) => !sameBm(b, p))); logBible('b', bmKey(p), 0); }
// 북마크 탭 선택 삭제 · 되돌리기 (저장 날짜 그대로 돌려놔요)
export function removeBookmarks(list) { const snap = list.map((b) => ({ ...b })); snap.forEach((b) => removeBookmark(b)); return snap; }
export function restoreBookmarks(snap) {
  const rest = bookmarks().filter((b) => !snap.some((x) => sameBm(x, b)));
  write(KEY_BM, [...snap, ...rest].sort((a, b) => (b.t || 0) - (a.t || 0)));
  snap.forEach((b) => logBible('b', bmKey(b), 1));
}
// 개역한글은 예전 키 그대로(이미 저장된 기록과 맞게), 다른 역본은 @역본을 붙여요
const bmKey = (p) => `${p.book}:${p.ch}:${p.from}-${p.to}${trOf(p) === DEFAULT_TR ? '' : '@' + trOf(p)}`;

// ---------- 읽기 기록 · 북마크를 로그인 계정에 같이 보관 (11/25 민정님) ----------
// 바꾼 것마다 [켬/끔, 바꾼 시각]을 남겨 두고, 서버 것과 합칠 때 더 나중에 바꾼 쪽을 따라요 (아이패드 두 대에서 따로 읽어도 다 모여요)
const KEY_BLOG = 'lumenib.v1.bibleLog';
let bibleLog = read(KEY_BLOG, null);
if (!bibleLog) { // 처음: 지금 기기에 있는 기록을 남겨 둬요 (로그인하면 계정으로 올라가요)
  bibleLog = { r: {}, b: {} };
  for (const k of Object.keys(read(KEY_READ, {}) || {})) bibleLog.r[k] = [1, 1];
  for (const b of read(KEY_BM, [])) bibleLog.b[bmKey(b)] = [1, b.t || 1];
  write(KEY_BLOG, bibleLog);
}
export const bibleHooks = { changed: () => {} }; // cloud.js 가 채워요
function logBible(kind, key, on) {
  bibleLog[kind][key] = [on, Date.now()];
  write(KEY_BLOG, bibleLog);
  bibleHooks.changed();
}
export const bibleLogSnapshot = () => JSON.parse(JSON.stringify(bibleLog));
// 서버 기록과 합쳐요. 돌려주는 값: { changedLocal, needUpload }
export function mergeBibleLog(remote) {
  let changedLocal = false, needUpload = false;
  for (const kind of ['r', 'b']) {
    const L = bibleLog[kind], R = remote?.[kind] || {};
    for (const [k, rv] of Object.entries(R)) {
      const lv = L[k];
      if (!lv || rv[1] > lv[1]) { L[k] = rv; changedLocal = true; }
    }
    for (const [k, lv] of Object.entries(L)) { const rv = R[k]; if (!rv || lv[1] > rv[1]) needUpload = true; }
  }
  if (changedLocal) {
    write(KEY_BLOG, bibleLog);
    readMap = {};
    for (const [k, v] of Object.entries(bibleLog.r)) if (v[0]) readMap[k] = 1;
    write(KEY_READ, readMap);
    const old = new Map(bookmarks().map((b) => [bmKey(b), b]));
    const list = [];
    for (const [k, v] of Object.entries(bibleLog.b)) {
      if (!v[0]) continue;
      const [base, tr = DEFAULT_TR] = k.split('@');
      const [book, ch, range] = base.split(':'); const [from, to] = range.split('-').map(Number);
      list.push(old.get(k) || { book: +book, ch: +ch, from, to, tr, t: v[1] });
    }
    write(KEY_BM, list.sort((a, b) => (b.t || 0) - (a.t || 0)));
  }
  return { changedLocal, needUpload };
}
// 로그아웃하면 그 계정 읽기 기록·북마크도 이 기기에서 빼요 (노트처럼, 서버에는 그대로)
export function clearBibleLocal() {
  readMap = {}; bibleLog = { r: {}, b: {} };
  write(KEY_READ, readMap); write(KEY_BLOG, bibleLog); write(KEY_BM, []);
}

// ---------- 노트 분류 (12/5 피그마 · 정책 13 '노트 분류') ----------
// 노트 하나에 분류 하나(없어도 돼요). 기본 = 주일예배 · 수요예배 · 금요예배, 그 뒤는 만든 순서.
// 계정마다 따로: 로그인 안 한 기기는 '' 칸, 로그인하면 계정 id 칸. 서버(표 categories)와는 cloud.js가 맞춰요.
// 지운 분류는 deleted 표시만 남겨 두었다가 서버에 알려요(다른 기기에서도 사라지게). 노트는 그대로, 분류만 '분류 없음'.
const KEY_CATS = 'lumenib.v1.categories';
export const DEFAULT_CATS = [['c-sun', '주일예배'], ['c-wed', '수요예배'], ['c-fri', '금요예배']];
const catStore = read(KEY_CATS, {});
const saveCats = () => write(KEY_CATS, catStore);
export const catHooks = { changed: () => {} }; // cloud.js 가 채워요
const defaultCats = () => DEFAULT_CATS.map(([id, name], i) => ({ id, name, sort: i, createdAt: 0, updatedAt: 0 }));
const catKey = () => owner || '';
// 이 계정(또는 이 기기)의 분류 원본 목록. 처음이면 기본 3개를 만들어요
export function catList(key = catKey()) {
  if (!catStore[key]) { catStore[key] = defaultCats(); saveCats(); }
  return catStore[key];
}
const catOrder = (a, b) => (a.sort - b.sort) || (a.createdAt - b.createdAt);
export const categories = () => catList().filter((c) => !c.deleted).sort(catOrder);
export const findCategory = (id) => (id ? categories().find((c) => c.id === id) || null : null);
// 노트의 분류 (지워졌거나 모르는 분류면 null = 분류 없음)
export const categoryOf = (n) => findCategory(n?.category);
const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
function markCat(c) { c.updatedAt = Date.now(); if (owner) c._dirty = 1; saveCats(); catHooks.changed(); }
// 새 분류 (같은 이름이 있으면 그걸 돌려줘요)
export function addCategory(name) {
  name = String(name || '').trim();
  if (!name) return null;
  const same = categories().find((c) => sameName(c.name, name));
  if (same) return same;
  const now = Date.now(), list = catList();
  const c = { id: 'c-' + uid(), name, sort: Math.max(100, ...list.map((x) => x.sort + 1)), createdAt: now, updatedAt: now };
  list.push(c);
  markCat(c);
  return c;
}
// 이름 바꾸기: 노트에는 id만 있어서 그 분류로 묶인 노트 모두에 바로 반영돼요. 같은 이름이 따로 있으면 false
export function renameCategory(id, name) {
  name = String(name || '').trim();
  const c = catList().find((x) => x.id === id && !x.deleted);
  if (!c || !name) return false;
  if (categories().some((x) => x.id !== id && sameName(x.name, name))) return false;
  if (c.name === name) return true;
  c.name = name;
  markCat(c);
  return true;
}
// 이 분류로 묶인 노트 수 (휴지통 빼고)
export const categoryCount = (id) => allNotes().filter((n) => n.category === id).length;
// 분류 지우기: 노트는 지우지 않고 '분류 없음'으로 (휴지통 노트도). 돌려주는 값 = 바뀐 노트 수
export function deleteCategory(id) {
  const c = catList().find((x) => x.id === id);
  if (!c) return 0;
  c.deleted = true;
  markCat(c);
  let k = 0;
  for (const n of userNotes) if (visible(n) && n.category === id) { n.category = null; touch(n); k++; }
  return k;
}
export function setNoteCategory(n, id) {
  if (!n || n.seed) return;
  n.category = id || null;
  touch(n);
}
// 로그인할 때: 이 기기('')의 분류를 계정으로 옮겨요. 같은 id(기본 3개)나 같은 이름은 계정 것과 합치고, 노트의 분류 id를 바꿀 표를 돌려줘요
function adoptCategories(uidv) {
  const remap = {};
  const local = catStore[''];
  if (!local) return remap;
  const mine = catStore[uidv];
  if (!mine) { catStore[uidv] = local.map((c) => ({ ...c, _dirty: 1 })); }
  else {
    for (const c of local) {
      if (c.deleted) continue;
      const byId = mine.find((x) => x.id === c.id);
      if (byId) { if (!byId.deleted && c.updatedAt > byId.updatedAt) Object.assign(byId, { name: c.name, updatedAt: c.updatedAt, _dirty: 1 }); if (!byId.deleted) continue; }
      const byName = mine.find((x) => !x.deleted && sameName(x.name, c.name));
      if (byName) { if (byName.id !== c.id) remap[c.id] = byName.id; continue; }
      const id = byId ? 'c-' + uid() : c.id; // 계정에서 지운 기본 분류를 이 기기에서 쓰고 있었으면 새 분류로
      if (id !== c.id) remap[c.id] = id;
      mine.push({ ...c, id, _dirty: 1 });
    }
  }
  delete catStore[''];
  saveCats();
  return remap;
}
// ---- 서버 맞추기용 (cloud.js) ----
export const catsOf = (uidv) => catList(uidv);
// 서버 줄 하나 넣기: 서버가 더 새것이면 바꿔요
export function putRemoteCat(uidv, r) {
  const list = catList(uidv);
  const c = { id: r.id, name: r.name, sort: Number(r.sort_order) || 0, createdAt: Date.parse(r.created_at) || 0, updatedAt: Number(r.updated_ms) || 0, ...(r.deleted ? { deleted: true } : {}) };
  const i = list.findIndex((x) => x.id === c.id);
  if (i < 0) list.push(c);
  else if (c.updatedAt > (list[i].updatedAt || 0) || (c.updatedAt === list[i].updatedAt && !list[i]._dirty)) list[i] = c;
  else return false;
  return true;
}
export const saveCategories = saveCats;
