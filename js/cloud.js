// 로그인 + 노트 서버 보관 (Supabase)
// - 노트 목록(제목·날짜·본문 등)은 DB 표 notes 에, 손글씨는 노트마다 압축 파일 하나로 저장소 'ink' 에 올려요.
// - 기기에 먼저 저장하고(오프라인에서도 써짐), 고친 지 3초 뒤에 서버로 올려요. 두 기기에서 같은 노트를 고치면 나중에 고친 쪽이 남아요.
// - config.js 에 주소·키가 없으면 아무것도 하지 않아요.
import { SUPABASE_URL, SUPABASE_KEY, LOGIN, CONSENT, EMAIL_MODE } from './config.js';
import * as S from './store.js';

export const enabled = !!(SUPABASE_URL && SUPABASE_KEY);
export const loginOptions = LOGIN;
export const emailMode = EMAIL_MODE;
export const consentInfo = CONSENT;
const PENDING_CONSENT = 'lumenib.consentPending';
const BUCKET = 'ink';

let sb = null;
let user = null;
let status = 'off'; // off · syncing · ok · offline · error · quota
let lastSync = 0;
const subs = new Set();
const emit = (what) => subs.forEach((f) => { try { f(what); } catch (e) { console.error(e); } });
export const on = (f) => { subs.add(f); return () => subs.delete(f); };
// 회귀 점검용: 가짜 서버·계정을 끼워 봐요
export const __testSwap = (o) => { const old = { sb, user, pushMaxWait }; if ('sb' in o) sb = o.sb; if ('user' in o) user = o.user; if ('pushMaxWait' in o) pushMaxWait = o.pushMaxWait; return old; };
export const emitNotes = () => emit('notes'); // 기기 저장소에서 노트를 다시 읽었을 때 (12/6)
export const __testEmit = (what, st) => { if (st) status = st; emit(what); }; // 회귀 점검용 (서버 없이 동기화 알림 흉내)
export const currentUser = () => user;
export const syncStatus = () => ({ status, lastSync, pending: user ? S.ownedBy(user.id).filter((n) => n._dirty).length : 0 });

// 앱 쪽(app.js)이 채우는 화면 도우미: 동의 창, 알림
export const ui = { askConsent: async () => false, toast: () => {}, openNoteIds: () => [] }; // openNoteIds: 지금 열려 있는(쓰는 중인) 노트들

// 아이패드 앱(Capacitor) 안인지, 홈 화면에 추가한 웹앱인지
export const isNativeApp = () => !!window.Capacitor?.isNativePlatform?.();
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

function loadLib() {
  if (window.supabase?.createClient) return Promise.resolve();
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = new URL('./vendor/supabase.js', import.meta.url).href;
    s.onload = ok; s.onerror = () => fail(new Error('supabase load'));
    document.head.appendChild(s);
  });
}

const setStatus = (s) => { status = s; emit('status'); };
const redirectURL = () => location.origin + location.pathname;

// ---------- 시작 ----------
// 홈을 그리기 전에, 지난번 로그인한 계정의 노트를 바로 보여요 (11/25: 로그인 확인·동의 조회가 서버를 거쳐 끝날 때까지
// 내 노트가 숨겨져 홈 최근 노트가 늦게 떴어요). 서버 확인이 끝나면 그 결과로 다시 맞춰요
export function restoreOwnerFast() {
  if (!enabled) return;
  try {
    const raw = JSON.parse(localStorage.getItem('lumenib.auth') || 'null');
    const uid = raw?.user?.id || raw?.currentSession?.user?.id;
    if (uid) S.setOwner(uid);
  } catch {}
}
const CONSENT_OK = (uid) => 'lumenib.consentOk.' + uid;
// 동의 확인: 로그인 직전에 이번 버전으로 동의했거나, 이 기기·서버에 이번 버전 동의가 있으면 통과. 아니면 물어봐요 (앱을 열 때마다 한 번 확인)
// 동의 버전이 바뀌면(config.js CONSENT.VERSION) 로그인해 있던 사람도 다음에 앱을 열 때 한 번 물어봐요
async function checkConsent(u) {
  if (localStorage.getItem(PENDING_CONSENT) === CONSENT.VERSION) return true;
  if (localStorage.getItem(CONSENT_OK(u.id)) === CONSENT.VERSION) return true; // 이 기기에서 이미 확인한 동의는 서버에 다시 묻지 않아요
  const { data } = await sb.from('consents').select('version').eq('user_id', u.id).maybeSingle();
  if (data?.version === CONSENT.VERSION) return true;
  return ui.askConsent({ afterLogin: true, localCount: S.unownedCount() });
}
export const __checkConsent = (fakeSb, u) => { const o = sb; sb = fakeSb; return checkConsent(u).finally(() => { sb = o; }); }; // 회귀 점검용

export async function init() {
  if (!enabled) return;
  // 로그인에서 돌아온 주소의 오류 표시 (?error_description=…)
  const q = new URLSearchParams(location.search + '&' + location.hash.slice(1));
  const err = q.get('error_description');
  try { await loadLib(); } catch { setStatus('offline'); return; }
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'lumenib.auth' },
  });
  const { data } = await sb.auth.getSession();
  if (q.has('code') || q.has('error') || location.hash.includes('access_token')) history.replaceState(null, '', location.pathname);
  if (err) ui.toast('로그인하지 못했어요: ' + err, 4000);
  sb.auth.onAuthStateChange((ev, session) => {
    // 이 안에서 바로 서버를 부르면 멈출 수 있어서 한 박자 뒤에 처리해요
    setTimeout(() => {
      if (ev === 'SIGNED_OUT') { if (user) S.dropOwner(user.id); user = null; S.setOwner(null); setStatus('off'); emit('user'); }
      else if (session?.user && (!user || user.id !== session.user.id)) afterLogin(session.user);
    }, 0);
  });
  if (data.session?.user) await afterLogin(data.session.user);
  else { S.setOwner(null); emit('user'); } // 미리 보여 준 계정이 실제로는 로그아웃돼 있었으면 되돌려요

  S.hooks.changed = () => schedulePush();
  S.bibleHooks.changed = () => { bibleDirty = true; schedulePush(); }; // 읽기 기록·북마크도 계정에
  S.catHooks.changed = () => schedulePush(); // 노트 분류도 계정에 (12/5)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') pushNow(); });
  window.addEventListener('online', () => { if (user) sync(); });
}

let loggingIn = false;
async function afterLogin(u) {
  if (loggingIn) return;
  loggingIn = true;
  try { const p = localStorage.getItem('lumenib.loginWith'); if (p) { localStorage.setItem('lumenib.provider.' + u.id, p); localStorage.removeItem('lumenib.loginWith'); } } catch {}
  try {
    // 1) 보관 동의 확인 (로그인 전에 동의했으면 그걸 저장, 아니면 지금 물어봄)
    const agreed = await checkConsent(u);
    if (!agreed) { await sb.auth.signOut({ scope: 'local' }); ui.toast('보관에 동의하지 않아 로그아웃했어요'); return; }
    if (localStorage.getItem(CONSENT_OK(u.id)) !== CONSENT.VERSION) {
      const { error } = await sb.from('consents').upsert({ user_id: u.id, version: CONSENT.VERSION, agreed_at: new Date().toISOString() });
      if (!error) { localStorage.removeItem(PENDING_CONSENT); localStorage.setItem(CONSENT_OK(u.id), CONSENT.VERSION); }
    }

    // 2) 이 기기에서 로그인 전에 쓴 노트를 내 계정으로
    user = u;
    S.setOwner(u.id);
    if (!S.ownedBy(u.id).length) pulling = { done: 0, total: 0 }; // 이 기기에 이 계정 노트가 아직 없으면 받기 전부터 '불러오고 있어요' (12/11)
    const moved = S.adoptUnowned(u.id);
    emit('user');
    refreshTester(); // 테스터 무료: 서버에 물어봐요 (기다리지 않아요)
    if (moved) ui.toast(`이 기기의 노트 ${moved}편을 내 계정에 보관해요`);
    await sync({ force: true });
  } finally { loggingIn = false; }
}

// ---------- 로그인 · 로그아웃 ----------
// 로그인 버튼을 누르기 전에 동의 창에서 '동의하고 계속'을 누르면 불러요
export const markConsent = () => localStorage.setItem(PENDING_CONSENT, CONSENT.VERSION);

export async function signInWith(provider) {
  markConsent();
  try { localStorage.setItem('lumenib.loginWith', provider); } catch {} // 이 기기에서 고른 로그인 방법 (같은 이메일로 여러 방법을 쓰면 서버 정보만으론 헷갈려요, 11/26)
  if (provider === 'apple' && hasNativeApple()) return signInWithAppleNative();
  if (hasNativeOAuth() && provider === 'google') return signInWithSystemBrowser(provider); // 카카오는 앱 안에서도 되니 그대로
  const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: redirectURL() } });
  if (error) throw error;
}
// 앱 안 구글(·카카오) 로그인 (11/26): 시스템 로그인 창 → lumenib://auth?code=… → 세션
export const hasNativeOAuth = () => !!window.webkit?.messageHandlers?.lumenibOAuth;
async function signInWithSystemBrowser(provider) {
  const { data, error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: 'lumenib://auth', skipBrowserRedirect: true } });
  if (error) throw error;
  return new Promise((resolve, reject) => {
    window.lumenibOAuth = async (r) => {
      window.lumenibOAuth = null;
      if (!r || r.error) { if (r?.error === 'cancel') { resolve(false); return; } reject(new Error(r?.error || 'oauth')); return; }
      try {
        const u = new URL(r.url);
        const code = u.searchParams.get('code');
        const err = u.searchParams.get('error_description') || u.searchParams.get('error');
        if (err) throw new Error(err);
        const { error: e2 } = await sb.auth.exchangeCodeForSession(code);
        if (e2) throw e2;
        resolve(true);
      } catch (e) { reject(e); }
    };
    window.webkit.messageHandlers.lumenibNative.postMessage({ action: 'oauth', url: data.url, scheme: 'lumenib' });
  });
}
// Apple로 로그인 (11/26): 앱 안에서만. iPad 기본 Apple 창 → identity token → Supabase
export const hasNativeApple = () => !!window.webkit?.messageHandlers?.lumenibApple;
function signInWithAppleNative() {
  return new Promise((resolve, reject) => {
    window.lumenibApple = async (r) => {
      window.lumenibApple = null;
      if (!r || r.error) { if (r?.error === 'cancel') { resolve(false); return; } reject(new Error(r?.error || 'apple')); return; }
      try {
        const { error } = await sb.auth.signInWithIdToken({ provider: 'apple', token: r.token, nonce: r.nonce });
        if (error) throw error;
        // Apple은 이름을 처음 한 번만 알려 줘요. 받으면 계정에 남겨요
        if (r.name) await sb.auth.updateUser({ data: { full_name: r.name } }).catch(() => {});
        resolve(true);
      } catch (e) { reject(e); }
    };
    window.webkit.messageHandlers.lumenibNative.postMessage({ action: 'appleSignIn' });
  });
}
export async function sendEmailCode(email) {
  markConsent();
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: redirectURL() } });
  if (error) throw error;
}
export async function verifyEmailCode(email, code) {
  const { error } = await sb.auth.verifyOtp({ email, token: code, type: 'email' });
  if (error) throw error;
}

export async function signOut({ force = false } = {}) {
  if (!user) return true;
  await pushNow();
  if (!force && syncStatus().pending) return false; // 아직 못 올린 노트가 있으면 앱이 한 번 더 물어봐요
  const id = user.id;
  await sb.auth.signOut({ scope: 'local' });
  S.dropOwner(id);
  user = null; S.setOwner(null); setStatus('off'); emit('user');
  return true;
}

// 내 계정과 서버의 노트를 모두 지워요 (되돌릴 수 없음)
export async function deleteAccount() {
  if (!user) return;
  const id = user.id;
  clearTimeout(pushTimer);
  for (;;) { // 손글씨 파일 먼저
    const { data, error } = await sb.storage.from(BUCKET).list(id, { limit: 1000 });
    if (error) throw error;
    if (!data?.length) break;
    const { error: e2 } = await sb.storage.from(BUCKET).remove(data.map((f) => `${id}/${f.name}`));
    if (e2) throw e2;
    if (data.length < 1000) break;
  }
  const { error } = await sb.rpc('delete_my_account');
  if (error) throw error;
  await sb.auth.signOut({ scope: 'local' }).catch(() => {});
  S.dropOwner(id);
  user = null; S.setOwner(null); setStatus('off'); emit('user');
}

export function displayName() {
  if (!user) return '';
  const m = user.user_metadata || {};
  return m.lumenib_name || m.full_name || m.name || m.nickname || m.preferred_username || user.email || '내 계정'; // lumenib_name: 설정에서 직접 바꾼 이름 (12/8)
}
export function providerName() {
  // app_metadata.provider는 계정을 처음 만든 방식이라, 같은 이메일로 다른 방식(구글↔카카오)으로 들어오면 틀려요.
  // 가장 최근에 로그인한 연결(identity)을 써요 (11/26 민정님: 구글로 들어왔는데 카카오라고 나옴)
  const p = currentProvider();
  return { google: 'Google', kakao: '카카오', apple: 'Apple', email: '이메일' }[p] || '';
}
// 로그인한 계정의 프로필 사진 (카카오: avatar_url / picture, 구글: picture). 없으면 '' (11/26)
// 지금 로그인한 방식: 이 기기에서 로그인할 때 누른 버튼 → 없으면 가장 최근에 로그인한 연결 → 처음 가입한 방식
function currentProvider() {
  if (!user) return '';
  let p = null;
  try { p = localStorage.getItem('lumenib.provider.' + user.id); } catch {}
  if (p) return p;
  const ids = (user.identities || []).slice().sort((a, b) => new Date(b.last_sign_in_at || 0) - new Date(a.last_sign_in_at || 0));
  return ids[0]?.provider || user.app_metadata?.provider || '';
}
const currentIdentity = () => (user?.identities || []).find((i) => i.provider === currentProvider());
export function avatarUrl() {
  // 1) 앱에서 직접 바꾼 사진 2) 지금 로그인한 방식의 사진 3) 없으면 '' (기본 아바타)
  if (user?.user_metadata?.lumenib_avatar_url) return user.user_metadata.lumenib_avatar_url;
  const idd = currentIdentity()?.identity_data;
  const m = idd || user?.user_metadata || {};
  const u = m.avatar_url || m.picture || m.profile_image || m.profile_image_url || '';
  return typeof u === 'string' ? u.replace(/^http:\/\//, 'https://') : '';
}

// ---------- 동기화 ----------
const path = (id) => `${user.id}/${id}.json.gz`;
// 서버에서 내려받은 양 (베타 설정 맨 아래 한 줄에 보여요, 12/7: Supabase 전송량 점검용). 이번 실행 · 이 기기 누적
const strSum = (t) => { let h = 0x811c9dc5; for (let k = 0; k < t.length; k++) { h ^= t.charCodeAt(k); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36) + t.length; };
const DL_KEY = 'lumenib.dlBytes';
const dl = { run: 0, runFiles: 0, total: (() => { try { return Number(localStorage.getItem(DL_KEY)) || 0; } catch { return 0; } })() };
function countDl(blob) {
  const b = blob?.size || 0; dl.run += b; dl.runFiles++; dl.total += b;
  try { localStorage.setItem(DL_KEY, String(dl.total)); } catch {}
}
export const downloadInfo = () => `받음 이번 ${(dl.run / 1024).toFixed(0)}KB(${dl.runFiles}개) · 누적 ${(dl.total / 1048576).toFixed(1)}MB`;

// 읽기 기록 · 북마크: 계정 폴더의 파일 하나 (_bible.json.gz). 받아서 합치고, 기기 쪽이 더 새것이 있으면 올려요
let bibleDirty = false;
async function syncBible() {
  if (!user) return false;
  const file = `${user.id}/_bible.json.gz`;
  // 서버 파일이 지난번 맞춘 뒤로 그대로면 다시 받지 않아요 (목록의 파일 정보만 봐요, 12/7 전송량 줄이기).
  // 그때 기기 쪽 기록 모양(sum)도 같이 적어 두어서, 기기에서 바뀐 게 있으면 올리기만 해요
  const tagKey = 'lumenib.bibleTag.' + user.id;
  const fileTag = async () => {
    const { data: ls } = await sb.storage.from(BUCKET).list(user.id, { search: '_bible.json.gz', limit: 5 });
    const m = (ls || []).find((f) => f.name === '_bible.json.gz');
    return m ? `${m.updated_at || ''}|${m.metadata?.eTag || ''}|${m.metadata?.size || ''}` : '';
  };
  const sum = () => strSum(JSON.stringify(S.bibleLogSnapshot()));
  const tag = await fileTag();
  let saved = ''; try { saved = localStorage.getItem(tagKey) || ''; } catch {}
  const same = !!tag && saved.startsWith(tag + '#');
  let changedLocal = false, needUpload;
  if (same) needUpload = saved !== tag + '#' + sum();
  else {
    let remote = null;
    if (tag) {
      const { data, error } = await sb.storage.from(BUCKET).download(file);
      if (!error && data) { countDl(data); remote = JSON.parse(await gunzip(data)); }
    }
    ({ changedLocal, needUpload } = S.mergeBibleLog(remote));
    if (!remote) needUpload = true;
  }
  let newTag = tag;
  if (needUpload) {
    const body = await gzip(JSON.stringify(S.bibleLogSnapshot()));
    const { error: e2 } = await sb.storage.from(BUCKET).upload(file, body, { upsert: true, contentType: 'application/gzip' });
    if (e2) throw e2;
    newTag = await fileTag().catch(() => '');
  }
  try { if (newTag) localStorage.setItem(tagKey, newTag + '#' + sum()); else localStorage.removeItem(tagKey); } catch {}
  bibleDirty = false;
  if (changedLocal) emit('bible');
  return changedLocal;
}

// 서버에 올릴 모양: 기기 전용 표시와 성경 본문 글자(데이터에서 다시 채움)는 빼요
function packNote(n) {
  const { _dirty, owner, ...rest } = n;
  const strip = (p) => { const { text, ...r } = p; return r; };
  return { ...rest, passages: (n.passages || []).map(strip), citations: (n.citations || []).map(strip) };
}
async function gzip(str) {
  const blob = new Blob([str], { type: 'application/json' });
  if (!window.CompressionStream) return blob; // 아주 오래된 브라우저: 압축 없이
  return new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob();
}
async function gunzip(blob) {
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b) return new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text();
  return blob.text();
}

async function upload(n) {
  // 서버에 이 노트의 더 새 버전이 있으면 덮지 않아요 (12/6: 다른 화면·기기에서 쓴 손글씨를 예전 것으로 덮을 수 있었어요). 동기화가 받아와요
  const local = Number(n.updatedAt) || 0;
  const { data: cur, error: e0 } = await sb.from('notes').select('updated_ms').eq('id', n.id).maybeSingle();
  if (e0) throw e0;
  if (cur && Number(cur.updated_ms) > local) return 'stale';
  const packed = n.deleted ? null : packNote(n), body = n.deleted ? null : await gzip(JSON.stringify(packed));
  if (!n.deleted) {
    const { error } = await sb.storage.from(BUCKET).upload(path(n.id), body, { upsert: true, contentType: 'application/gzip' });
    if (error) throw error;
  } else {
    await sb.storage.from(BUCKET).remove([path(n.id)]);
  }
  // 완전히 지운 노트 (12/6 민정님): 다른 기기에서도 지워지게 줄(번호 · 지워졌음 · 시각)은 남기고 내용은 모두 비워요
  const row = n.deleted
    ? { id: n.id, user_id: user.id, title: '', preacher: '', note_date: null, passages: [], done: false, deleted: true, file_bytes: 0, updated_ms: Number(n.updatedAt) || Date.now() }
    : {
      id: n.id, user_id: user.id, title: n.title || '', preacher: n.preacher || '', note_date: n.date || null,
      passages: packed.passages, done: !!n.done, deleted: false,
      file_bytes: body.size, updated_ms: Number(n.updatedAt) || Date.now(),
    };
  // 노트 분류 (12/5): 서버에 categories 표·notes.category_id 칸이 있을 때만 같이 적어요 (없으면 손글씨 파일 안에만 있어요)
  if (catServer) row.category_id = n.deleted ? null : S.categoryOf(n)?.id || null;
  let { error } = await sb.from('notes').upsert(row);
  if (error && 'category_id' in row) {
    if (error.code === '23503') { row.category_id = null; ({ error } = await sb.from('notes').upsert(row)); } // 서버에 아직 없는 분류
    else if (/category_id/.test(error.message || '')) { catServer = false; delete row.category_id; ({ error } = await sb.from('notes').upsert(row)); } // 칸이 아직 없음
  }
  if (error) {
    if (String(error.message).includes('quota_exceeded')) { await sb.storage.from(BUCKET).remove([path(n.id)]); throw Object.assign(new Error('quota'), { quota: true }); }
    throw error;
  }
}

// 같은 파일을 받는 중이면 새로 받지 않고 그걸 같이 기다려요 (12/7)
const inflight = new Map();
function download(id) {
  const p = path(id);
  if (inflight.has(p)) return inflight.get(p).then((t) => JSON.parse(t));
  const job = (async () => {
    const { data, error } = await sb.storage.from(BUCKET).download(p);
    if (error) throw error;
    countDl(data);
    return gunzip(data);
  })().finally(() => inflight.delete(p));
  inflight.set(p, job);
  return job.then((t) => JSON.parse(t));
}

// ---------- 노트 분류 (12/5): 표 categories (계정마다, 지운 분류는 deleted 표시) ----------
// catServer: null = 아직 모름, false = 서버에 표가 없음(SQL 실행 전) → 기기에만 저장하고 조용히 넘어가요
let catServer = null;
async function syncCats() {
  if (!user || catServer === false) return false;
  const { data: rows, error } = await sb.from('categories').select('id, name, sort_order, created_at, updated_ms, deleted');
  if (error) { // 표가 아직 없으면(SQL 실행 전) 이번엔 기기에만. 인터넷이 끊긴 것뿐이면 다음 동기화 때 다시 해 봐요
    if (/PGRST20|42P01|does not exist|schema cache/i.test(`${error.code} ${error.message}`)) catServer = false;
    console.warn('[cloud] categories', error.message); return false;
  }
  catServer = true;
  let changed = false;
  if (!rows.length) S.catsOf(user.id).forEach((c) => { c._dirty = 1; }); // 첫 로그인: 기본 3개(와 이 기기 분류)를 올려요
  for (const r of rows) if (S.putRemoteCat(user.id, r)) changed = true;
  const remote = new Set(rows.map((r) => r.id));
  S.catsOf(user.id).forEach((c) => { if (!remote.has(c.id)) c._dirty = 1; });
  S.saveCategories();
  await pushCats();
  if (changed) emit('notes');
  return changed;
}
async function pushCats() {
  if (!user || !catServer) return;
  const dirty = S.catsOf(user.id).filter((c) => c._dirty);
  if (!dirty.length) return;
  const rows = dirty.map((c) => ({ id: c.id, user_id: user.id, name: c.name, sort_order: c.sort, updated_ms: c.updatedAt || 0, deleted: !!c.deleted, ...(c.createdAt ? { created_at: new Date(c.createdAt).toISOString() } : {}) }));
  const stamps = dirty.map((c) => c.updatedAt);
  const { error } = await sb.from('categories').upsert(rows);
  if (error) throw error;
  dirty.forEach((c, i) => { if (c.updatedAt === stamps[i]) delete c._dirty; });
  S.saveCategories();
}

let pushTimer = null, pushFirst = 0, pushMaxWait = 10000;
let running = null;
export const queuePush = () => schedulePush(); // 회귀 점검용
function schedulePush() {
  if (!user) return;
  clearTimeout(pushTimer);
  // 올리기(노트 전체를 글자로 바꾸고 압축)는 무거워서, 화면을 만지는 중이면 손을 뗀 뒤 2초까지 미뤄요 (말씀 목록 스크롤·선택이 가끔 늦던 것)
  // 그래도 마지막으로 고친 뒤 길어도 PUSH_MAX_WAIT 안에는 꼭 올려요 (계속 만지면 끝없이 미뤄져 손글씨가 서버에 못 올라갔어요, 12/6)
  if (!pushFirst) pushFirst = Date.now();
  const later = () => { const q = S.quietMs(); if (q < 2000 && Date.now() - pushFirst < pushMaxWait) pushTimer = setTimeout(later, Math.min(2000 - q, pushMaxWait - (Date.now() - pushFirst))); else pushNow(); };
  pushTimer = setTimeout(later, 3000);
  emit('status');
}
export async function pushNow() {
  clearTimeout(pushTimer); pushFirst = 0;
  if (!user) return;
  if (running) { await running; }
  if (catServer) await pushCats().catch((e) => console.warn('[cloud] categories', e)); // 분류를 먼저 (노트가 가리키는 분류가 서버에 있어야 해요)
  const dirty = S.ownedBy(user.id).filter((n) => n._dirty);
  if (!dirty.length) { if (bibleDirty) await syncBible().catch((e) => console.warn('[cloud] bible', e)); return; }
  let stale = false;
  running = (async () => {
    setStatus('syncing');
    try {
      for (const n of dirty) {
        const stamp = n.updatedAt;
        const r = await upload(n);
        if (r === 'stale') { delete n._dirty; stale = true; continue; } // 서버 것이 더 새것: 올리지 않고 받아와요
        if (n.updatedAt === stamp) delete n._dirty; // 올리는 사이에 또 고쳤으면 다음에 다시 올려요
        if (n.deleted && !n._dirty) S.removeLocal(user.id, n.id);
      }
      S.saveNotes();
      if (bibleDirty) await syncBible();
      lastSync = Date.now();
      setStatus('ok');
    } catch (e) {
      console.warn('[cloud] push', e);
      setStatus(e.quota ? 'quota' : navigator.onLine === false ? 'offline' : 'error');
      if (e.quota) ui.toast('보관 용량(500MB)이 다 찼어요. 이 기기에는 계속 저장돼요', 4000);
    } finally { running = null; }
    if (stale) setTimeout(() => sync({ force: true }).catch(() => {}), 0);
  })();
  return running;
}

// 서버 → 기기, 그다음 기기 → 서버
// skipId: 지금 열려 있는 노트는 바꾸지 않아요 (쓰는 중에 내용이 바뀌면 안 되니까)
// 한 번에 하나만 (12/7: 홈 다시 그리기·저장소 다시 읽기 등이 겹쳐 동기화가 한꺼번에 수십 개 돌면서 같은 손글씨 파일을 수백 번 받았어요).
// 도는 중에 또 부르면 새로 시작하지 않고, 끝난 뒤 한 번만 더 해요. 바로 전에 끝났으면(5초 안) 건너뛰어요 (force면 그래도 해요)
let syncing = null, syncAgain = null, lastPull = 0, listed = false; // listed: 지금 도는 동기화가 서버 목록을 이미 읽었는지
const SYNC_GAP = 5000;
export function sync(opts = {}) {
  if (!user) return Promise.resolve(0);
  if (syncing) { if (listed) syncAgain = { ...(syncAgain || {}), ...opts }; return syncing; } // 목록을 읽기 전이면 지금 도는 게 최신을 봐요
  if (!opts.force && Date.now() - lastPull < SYNC_GAP) return Promise.resolve(0);
  syncing = (async () => {
    await null; // syncing 이 먼저 정해진 뒤에 시작해요 (12/11: 시작하자마자 알린 '불러오는 중'에 화면이 또 sync를 불러 끝없이 겹쳤어요)
    let total = 0, o = opts;
    try {
      for (let i = 0; i < 2 && o; i++) { // 처음 한 번 + 도는 중에 다시 불렸으면 한 번 더
        syncAgain = null; listed = false;
        total += await syncOnce(o);
        lastPull = Date.now();
        o = syncAgain;
      }
    } finally { syncing = null; syncAgain = null; }
    return total;
  })();
  return syncing;
}
export const __syncReset = () => { lastPull = 0; }; // 회귀 점검용
export const __syncIdle = () => syncing || Promise.resolve(); // 회귀 점검용: 도는 동기화가 끝날 때까지
// 계정 노트를 처음 받아 오는 중(이 기기에 그 계정 노트가 아직 없을 때)이면 { done, total }. 화면이 '노트를 불러오고 있어요'를 보여요 (12/11)
let pulling = null;
// 동시에 받는 수 (12/11: 6개는 손글씨가 많은 계정에서 받다가 멈췄어요. 크게 늘리지 않아요)
const PULL_PARALLEL = 2, PULL_TIMEOUT = 45000;
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
export const pullState = () => pulling;
function setPull(v) { pulling = v; emit('pull'); }
async function syncOnce({ skipId } = {}) {
  if (!user) return 0;
  if (running) await running;
  setStatus('syncing');
  if (!S.ownedBy(user.id).length) setPull({ done: 0, total: 0 }); // 목록을 받기 전부터 (빈 화면 대신)
  let changed = 0;
  try { if (await syncCats()) changed++; } catch (e) { console.warn('[cloud] categories', e); }
  let bibleDone = false;
  try {
    const { data: rows, error } = await sb.from('notes').select('id, updated_ms, deleted');
    if (error) throw error;
    listed = true;
    const local = new Map(S.ownedBy(user.id).map((n) => [n.id, n]));
    // 열려 있는 노트는 어떤 경우에도 서버 것으로 바꾸지 않아요 (쓰는 중에 바뀌면 획이 사라져요, 12/6 민정님). 닫은 뒤 다음 동기화 때 맞춰요
    const busy = new Set([skipId, ...(ui.openNoteIds?.() || [])].filter(Boolean));
    const need = [];
    for (const r of rows) {
      if (busy.has(r.id)) continue;
      const l = local.get(r.id);
      const lMs = l ? Number(l.updatedAt) || 0 : -1;
      if (r.updated_ms <= lMs) continue; // 기기 쪽이 같거나 더 새것
      if (r.deleted) { if (l) { S.removeLocal(user.id, r.id); changed++; } continue; }
      need.push(r);
    }
    // 받아 오기 (12/11 민정님: 로그인 뒤 노트가 하나씩 생겨서 일부가 사라진 것 같았어요)
    // 예전: 하나씩 차례로 받으면서 받는 대로 목록에 넣음 → 이제: 동시에 6개씩 받고, 다 받은 뒤 한꺼번에 넣어요. 받는 동안은 '불러오고 있어요' 표시
    // 읽기 기록·북마크는 작은 파일 하나라서 노트보다 먼저 받아요 (12/11: 노트를 받는 동안 홈 '성경 읽기 현황'이 0%로 보였어요)
    try { await syncBible(); } catch (e) { console.warn('[cloud] bible', e); }
    bibleDone = true;
    if (need.length) {
      if (pulling || need.length >= 3) setPull({ done: 0, total: need.length });
      let next = 0, done = 0, failed = 0;
      const put = (r, note) => {
        if ((ui.openNoteIds?.() || []).includes(r.id)) return; // 받는 사이에 연 노트는 건드리지 않아요
        note.updatedAt = String(r.updated_ms);
        S.putRemote(user.id, note);
        changed++;
      };
      const batch = []; // 다 받은 뒤 한꺼번에 넣어요 (받는 중엔 '불러오고 있어요'만)
      const worker = async () => {
        while (next < need.length && user) {
          const r = need[next++];
          try { batch.push([r, await withTimeout(download(r.id), PULL_TIMEOUT)]); }
          catch (e) { failed++; console.warn('[cloud] note', r.id, e?.message || e); } // 하나가 안 와도 멈추지 않아요. 다음 동기화 때 다시 받아요
          done++; if (pulling) setPull({ done, total: need.length });
        }
      };
      await Promise.all(Array.from({ length: Math.min(PULL_PARALLEL, need.length) }, worker));
      if (!user) return 0;
      batch.forEach(([r, note]) => put(r, note));
      if (failed) { ui.toast?.(`노트 ${failed}개를 받지 못했어요. 잠시 뒤 다시 받아요`, 3000); setTimeout(() => sync({ force: true }).catch(() => {}), 15000); }
    }
    if (pulling) { setPull(null); if (changed) { emit('notes'); changed = 0; S.saveNotes(true); } }
    // 서버에 없는 노트는 올릴 목록에
    const remote = new Set(rows.map((r) => r.id));
    S.ownedBy(user.id).forEach((n) => { if (!remote.has(n.id) && !n.deleted) n._dirty = 1; });
    S.saveNotes(true);
    if (!bibleDone) { try { await syncBible(); } catch (e) { console.warn('[cloud] bible', e); } } // 읽기 기록·북마크
    lastSync = Date.now();
    setStatus('ok');
  } catch (e) {
    console.warn('[cloud] pull', e);
    setStatus(navigator.onLine === false ? 'offline' : 'error');
  }
  if (pulling) setPull(null);
  await pushNow();
  if (changed) emit('notes');
  return changed;
}

// ---------- 프로필 사진 바꾸기 (11/26) ----------
// 내 폴더(ink/<계정>/)에 _avatar_<시각>.jpg 로 올리고, 1년짜리 서명 주소를 계정 정보에 남겨요. 예전 사진은 지워요
export const hasCustomAvatar = () => !!user?.user_metadata?.lumenib_avatar_url;
async function removeAvatarFiles(keep) {
  const { data } = await sb.storage.from(BUCKET).list(user.id, { search: '_avatar_' });
  const old = (data || []).map((f) => `${user.id}/${f.name}`).filter((p) => p !== keep);
  if (old.length) await sb.storage.from(BUCKET).remove(old);
}
export async function setAvatar(blob) {
  if (!user) throw new Error('login');
  const path = `${user.id}/_avatar_${Date.now()}.jpg`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
  const { data, error: e2 } = await sb.storage.from(BUCKET).createSignedUrl(path, 60 * 60 * 24 * 365);
  if (e2) throw e2;
  const { data: u, error: e3 } = await sb.auth.updateUser({ data: { lumenib_avatar_url: data.signedUrl, lumenib_avatar_path: path } });
  if (e3) throw e3;
  user = u.user; emit('user');
  removeAvatarFiles(path).catch(() => {});
}
// 테스터 무료 (12/9): 서버가 판단해서 testers 표에 적어요(supabase/migrations/20261209_testers.sql). 앱은 읽기만 해요.
// 끝나는 시각(밀리초)을 계정마다 이 기기에 기억해 두고(오프라인에서도), 로그인할 때 · 앱을 열 때 다시 물어요
const TESTER_CACHE = (id) => 'lumenib.tester.' + id;
export const testerUntil = () => (user ? Number(localStorage.getItem(TESTER_CACHE(user.id))) || 0 : 0);
let testerAsking = false;
export async function refreshTester() {
  if (!user || !sb || testerAsking) return;
  testerAsking = true;
  try {
    const { data, error } = await sb.rpc('claim_tester');
    if (error) return; // 표가 아직 없으면(실행 전) 테스터 아님으로 둬요
    const until = data?.free_until ? Date.parse(data.free_until + 'T00:00:00+09:00') || 0 : 0;
    if (until) localStorage.setItem(TESTER_CACHE(user.id), String(until)); else localStorage.removeItem(TESTER_CACHE(user.id));
    emit('tester');
  } catch {} finally { testerAsking = false; }
}
// 이름 바꾸기 (12/8 설정 v6): 계정 정보(user_metadata)에 남겨요. 20자까지
export async function setDisplayName(name) {
  if (!user) throw new Error('login');
  const v = String(name || '').trim().slice(0, 20);
  if (!v) throw new Error('empty');
  const { data: u, error } = await sb.auth.updateUser({ data: { lumenib_name: v } });
  if (error) throw error;
  user = u.user; emit('user');
}
export async function clearAvatar() {
  if (!user) return;
  const { data: u, error } = await sb.auth.updateUser({ data: { lumenib_avatar_url: null, lumenib_avatar_path: null } });
  if (error) throw error;
  user = u.user; emit('user');
  removeAvatarFiles(null).catch(() => {});
}
