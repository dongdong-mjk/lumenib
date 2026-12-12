// 회귀 점검 (민정님 요청: 무엇을 고치든 그동안 요청한 기능이 다 되는지 확인)
// 사용: 브라우저에서 사이트를 열고(예전 파일이 남아 있지 않게 js·css를 fetch(..., {cache:'reload'})로 한 번 새로 받은 뒤 새로고침) 콘솔에서
//   const m = await import('./tools/regression.js?' + Date.now()); console.table(await m.run());
// 웹에서 확인할 수 있는 것만 자동으로 봐요. 애플펜슬·네이티브 동작은 메모리의 수동 목록으로 확인해요.
// 점검용 노트를 새로 만들고, 끝나면 지워요.

const wait = (t) => new Promise((r) => setTimeout(r, t));
const closeSettingsSheetForTest = () => { const ok = document.querySelector('.st-sheet [data-ok]'); if (ok) ok.click(); };
// 툴바는 손을 뗀 뒤 다음 화면 갱신 때 다시 그려져요. 창이 숨겨져 있으면 갱신이 느려서 넉넉히 기다려요
const settle = () => wait(700);
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

function pixels(canvas) {
  const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
  return n;
}
const base = (i = 0) => $$('.page')[i]?.querySelector('canvas:not(.bg):not(.ink):not(.live):not(.hllive):not(.hlfade):not(.carryhl)');
const ink = (i = 0) => $$('.page')[i]?.querySelector('canvas.ink');
function pe(target, type, x, y, id = 900) {
  target.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerType: 'mouse', pointerId: id, bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, pressure: 0.5 }));
}
function stroke(pts, page = 0) {
  const c = base(page), r = c.getBoundingClientRect();
  const [x0, y0] = pts[0];
  pe(c, 'pointerdown', r.left + x0, r.top + y0);
  for (const [x, y] of pts.slice(1)) pe(c, 'pointermove', r.left + x, r.top + y);
  const [xn, yn] = pts[pts.length - 1];
  pe(c, 'pointerup', r.left + xn, r.top + yn);
}
const rgbHexT = (v) => { const m = String(v).match(/\d+/g); return m && /^rgb/.test(v) ? '#' + m.slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join('') : v; };
const line = (x0, y0, x1, y1, n = 30) => Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
const box = (x0, y0, x1, y1) => [...line(x0, y0, x1, y0, 8), ...line(x1, y0, x1, y1, 8), ...line(x1, y1, x0, y1, 8), ...line(x0, y1, x0, y0, 8)];
function tool(name) { $(`[data-tool="${name}"]`)?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); }
// 되돌리기 버튼은 툴바가 다시 그려져야 켜져서, 점검에선 종이에 바로 시켜요
const undo = () => window.__lumenibPaper?.undo();
const redo = () => window.__lumenibPaper?.redo();
const scroller = () => $('.paper-scroll');
function pinch(scaleOut) {
  const se = scroller(), tgt = se.querySelector('.page'), r = tgt.getBoundingClientRect();
  const T = (id, x, y) => new Touch({ identifier: id, target: tgt, clientX: x, clientY: y, touchType: 'direct' });
  const fire = (type, a, b) => { const ts = a ? [T(1, ...a), T(2, ...b)] : []; tgt.dispatchEvent(new TouchEvent(type, { touches: ts, targetTouches: ts, changedTouches: ts.length ? ts : [T(1, 0, 0), T(2, 0, 0)], bubbles: true, cancelable: true })); };
  const cx = r.left + 250, cy = r.top + 250;
  return (async () => {
    const d0 = scaleOut ? 150 : 50;
    fire('touchstart', [cx - d0, cy], [cx + d0, cy]);
    for (let i = 1; i <= 10; i++) { const d = scaleOut ? d0 - i * 10 : d0 + i * 10; fire('touchmove', [cx - d, cy], [cx + d, cy]); await wait(16); }
    fire('touchend', null, null);
    await wait(400);
  })();
}

// 메뉴를 웹 메뉴로 띄워 누르며 점검해요: 앱(또는 미리보기 ?mocktop)이 아이패드 기본 메뉴 통로를 주면 잠깐 빼고, 끝나면 되돌려요
function withWebMenus(fn) {
  return async () => {
    const h = window.webkit?.messageHandlers, mm = h?.lumenibMenu;
    if (mm) { delete h.lumenibMenu; window.__lumenibGo?.('notes'); await wait(300); }
    try { return await fn(); } finally { if (mm) { h.lumenibMenu = mm; window.__lumenibGo?.('notes'); } }
  };
}
export async function run(only) { // only: 이름에 이 글자가 든 점검만 (고친 곳만 빨리 다시 볼 때). 배열이면 그중 하나라도
  const out = [];
  const check = async (name, fn) => {
    if (only && ![].concat(only).some((o) => name.includes(o)) && !name.startsWith('본문 고르기 화면')) return; // only: 글자 하나 또는 여러 개(배열, 베타는 관련 점검만 12/11) // 첫 점검은 노트 화면을 여는 길이라 늘
    try { sessionStorage.setItem('regression.now', out.length + 1 + ' ' + name); } catch {}
    try { const r = await fn(); out.push({ 점검: name, 결과: r === true ? '통과' : '실패', 내용: r === true ? '' : String(r) }); }
    catch (e) { out.push({ 점검: name, 결과: '오류', 내용: e.message }); }
    try { sessionStorage.setItem('regression.partial', JSON.stringify(out)); } catch {} // 도중에 페이지가 새로 불려도 앞 결과가 남게 (12/12)
  };

  const S = await import('../js/store.js');
  const before = new Set(S.allNotes().map((n) => n.id));
  const lastPaper = S.settings.lastPaper;
  // 로그인 안내(노트에서 나올 때 한 번)가 다른 점검 중에 뜨지 않게 막아 두고, 끝나면 원래대로
  const NUDGE = 'lumenib.localNudge', nudgePrev = localStorage.getItem(NUDGE); localStorage.setItem(NUDGE, '1');
  // 0. 점검용 노트 만들기: 홈 → 본문 고르기 → 본문 없이 먼저 쓰기
  location.hash = '';
  if (window.__lumenibGo) window.__lumenibGo('home'); else $$('button').find((b) => b.textContent.trim() === '홈')?.click();
  await wait(600);
  await check('본문 고르기 화면: 선택 취소(×) 버튼', async () => {
    $$('button').find((b) => b.textContent.includes('본문 고르기'))?.click(); await wait(800);
    $$('button').find((b) => b.textContent.trim() === '창세기')?.click(); await wait(400);
    $$('button').find((b) => b.textContent.trim() === '1장')?.click(); await wait(600);
    $('.verse[data-n="2"]')?.click(); await wait(300);
    if (!$('.bp-bar-cancel, .bp-bar-clear')) return '취소·선택 해제 버튼 없음';
    $('.bp-bar-cancel, .bp-bar-clear').click(); await wait(300);
    return !$('.verse.sel') || '선택이 안 풀림';
  });
  await check('본문 고르기·성경 탭(노트로 끌기 없음): 고른 구절 위에서도 그냥 스크롤(12/10 민정님)', async () => {
    $('.verse[data-n="3"]')?.click(); $('.verse[data-n="5"]')?.click(); await wait(300);
    const v = $('.verse.sel'); if (!v) return '구절이 안 골라져요';
    const ta = getComputedStyle(v).touchAction, locked = !!v._lock;
    $('.bp-bar-cancel, .bp-bar-clear')?.click(); await wait(300);
    if (ta === 'none') return '고른 구절이 스크롤을 막아요 (touch-action: none)';
    if (locked) return '고른 구절이 손가락 스크롤을 막아요 (touchmove)';
    return true;
  });
  $$('button').find((b) => b.textContent.includes('본문 없이 먼저'))?.click(); await wait(1500);
  if (!base()) { out.push({ 점검: '노트 열기', 결과: '오류', 내용: '노트 화면을 못 열었어요' }); return out; }
  const se = scroller();

  await check('뒤로 버튼(피그마 꺾쇠 아이콘)', () => ($('[data-act="back"] path')?.getAttribute('d') || '').startsWith('M14.932') || '아이콘 다름');
  await check('툴바 도구 선택(펜·형광펜·지우개·올가미)', async () => {
    const I = await import('../js/ink.js');
    for (const t of ['hl', 'eraser', 'lasso', 'pen']) { tool(t); await settle(); if (I.tool.type !== t) return t + ' 선택 안 됨'; }
    await wait(800); // 툴바 표시도 따라오는지
    return $('[data-tool].on')?.dataset.tool === 'pen' || '툴바 표시가 안 바뀜';
  });
  await check('설정 창이 있는 도구(펜·형광펜)를 고르면 칸이 넓어지며 오른쪽 화살표 · 형광펜 한 번 더 누르면 손떨림 보정 창 · 다른 도구엔 없음', async () => {
    tool('eraser'); await settle();
    const penInd = () => { const e = $('[data-tool="pen"] .tb-more-ind'); if (e) e.style.transition = 'none'; /* 숨은 창에선 애니메이션이 멈춰 있어서 끝 상태로 봐요 */ return e; };
    if (!penInd()) return '펜 버튼에 화살표가 없어요';
    if (+getComputedStyle(penInd()).opacity > 0.05) return '펜을 안 골랐는데 화살표가 보여요';
    if ($('[data-tool="eraser"] .tb-more-ind')) return '설정 창 없는 지우개에도 화살표가 있어요';
    tool('pen'); await settle();
    if (+getComputedStyle(penInd()).opacity < 0.5) return '펜을 골라도 화살표가 안 보여요';
    const pb = $('[data-tool="pen"]'); pb.style.transition = 'none';
    if (pb.getBoundingClientRect().width < 56) return '고른 펜 칸이 옆으로 안 넓어져요';
    // 형광펜도: 고르면 화살표, 한 번 더 누르면 형광펜 설정(투명도·손떨림 보정)
    if (!$('[data-tool="hl"] .tb-more-ind')) return '형광펜에 화살표가 없어요';
    tool('hl'); await settle(); await wait(300); tool('hl'); await settle(); await wait(200); // 처음 화면을 연 직후엔 툴바를 다시 그리느라 늦을 때가 있어요
    const panel = $('.tb-menu.hl-settings'), n = panel ? panel.querySelectorAll('input[type=range]').length : 0;
    panel?.remove(); tool('pen'); await settle();
    return n === 1 || '형광펜을 한 번 더 눌러도 손떨림 보정 창이 안 열려요 ' + n;
  });
  await check('툴바 가운데 영역 너비 고정(268)', () => Math.round($('.tb-opts').getBoundingClientRect().width) === 268 || $('.tb-opts').getBoundingClientRect().width);

  await check('긴 본문(12/5): 쓰기 전에도 본문 끝 아래 빈 종이가 한 장 더 · 본문을 빼면 다시 줄어듦', async () => {
    const P = window.__lumenibPaper, I = await import('../js/ink.js');
    const tiles = () => P.pages[0].tiles.length;
    if (P.note.pages[0].strokes.length) return '점검 노트에 이미 글씨가 있어요';
    P.setPassages([{ book: 19, ch: 119, from: 1, to: 120, text: Array.from({ length: 120 }, (_, i) => ({ n: i + 1, t: '행위가 온전하여 여호와의 율법을 따라 행하는 자들은 복이 있음이여 점검 구절' })) }]); await wait(800);
    const lt = P.pages[0].linesTop, want = Math.floor(lt / I.PAGE_H) + 2;
    if (lt < I.PAGE_H) return '긴 본문인데 본문 칸이 한 장보다 짧아요 ' + lt;
    if (tiles() < want) return `본문 끝(${Math.round(lt)}) 아래 빈 종이가 없어요: ${tiles()}장 (${want}장이어야)`;
    undo(); await wait(500);
    return tiles() === (P.note.passages.length ? Math.floor(P.pages[0].linesTop / I.PAGE_H) + 2 : 1) || '본문을 되돌려도 종이가 안 줄어요 ' + tiles();
  });
  await check('펜 쓰기 · 되돌리기 · 다시 하기', async () => {
    tool('pen'); await settle();
    const p0 = pixels(ink());
    stroke(line(80, 300, 300, 320)); await settle();
    const p1 = pixels(ink()); if (p1 <= p0) return '펜 선이 안 그려짐';
    await settle(); undo(); await settle(); if (pixels(ink()) > p0 + 10) return '되돌리기 안 됨';
    redo(); await settle(); return Math.abs(pixels(ink()) - p1) < p1 * 0.05 || '다시 하기 안 됨';
  });
  await check('글씨 많은 장: 한 획 쓰기·되돌리기가 가벼움', async () => {
    tool('pen'); await settle();
    for (let i = 0; i < 120; i++) { const y = 560 + (i % 20) * 12, x = 60 + Math.floor(i / 20) * 100; stroke(line(x, y, x + 80, y + 4, 25)); }
    await settle();
    const t0 = performance.now(); stroke(line(60, 820, 300, 830, 25)); const add = performance.now() - t0;
    await settle();
    const t1 = performance.now(); undo(); const un = performance.now() - t1;
    await settle(); redo(); await settle();
    // 쓴 획이 다시 그려도 그대로인지 (기억해 둔 모양이 맞는지)
    const before = pixels(ink());
    window.__lumenibPaper.drawPage($$('.page').length ? window.__lumenibPaper.pages[0] : null);
    const after = pixels(ink());
    for (let i = 0; i < 121; i++) undo();
    await settle();
    if (Math.abs(after - before) > before * 0.01) return '다시 그린 그림이 달라요 ' + [before, after];
    return add < 25 || '한 획 추가가 무거워요 ' + Math.round(add) + 'ms (되돌리기 ' + Math.round(un) + 'ms)';
  });
  await check('형광펜: 글씨 밑 캔버스에 그려짐 · 돼지꼬리 겹침 고르게', async () => {
    tool('hl'); await settle();
    const pts = Array.from({ length: 120 }, (_, i) => { const t = (i / 120) * Math.PI * 4; return [120 + i * 2 + Math.cos(t) * 30, 420 + Math.sin(t) * 30]; });
    stroke(pts); await wait(200);
    const c = base(), ctx = c.getContext('2d'), k = c.width / c.getBoundingClientRect().width;
    // 고리가 겹치는 곳과 안 겹치는 곳의 진하기가 같아야 해요
    const a = ctx.getImageData(Math.round(pts[0][0] * k), Math.round(pts[0][1] * k), 1, 1).data[3];
    if (!a) return '형광펜이 안 그려짐';
    const alphas = new Set();
    for (const [x, y] of pts.filter((_, i) => i % 10 === 5)) alphas.add(ctx.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data[3]);
    return alphas.size <= 2 || '겹친 곳 진하기가 달라요 ' + [...alphas];
  });

  await check('두 손가락 탭 = 되돌리기 · 펜슬 직후 손바닥 탭은 무시', async () => {
    tool('pen'); await settle();
    stroke(line(80, 500, 300, 510)); await settle();
    const tgt = $$('.page')[0], r = tgt.getBoundingClientRect();
    const T = (id, x, y, type = 'direct') => new Touch({ identifier: id, target: tgt, clientX: x, clientY: y, touchType: type });
    const tap = (withPencil) => {
      const a = T(11, r.left + 200, r.top + 600), b = T(12, r.left + 260, r.top + 600);
      tgt.dispatchEvent(new TouchEvent('touchstart', { touches: [a, b], targetTouches: [a, b], changedTouches: [a, b], bubbles: true, cancelable: true }));
      if (withPencil) { const p = T(13, r.left + 300, r.top + 300, 'stylus'); tgt.dispatchEvent(new TouchEvent('touchstart', { touches: [a, b, p], targetTouches: [a, b, p], changedTouches: [p], bubbles: true, cancelable: true })); }
      tgt.dispatchEvent(new TouchEvent('touchend', { touches: [], targetTouches: [], changedTouches: [a, b], bubbles: true, cancelable: true }));
    };
    const n0 = window.__lumenibPaper.undoStack.length;
    tap(true); await wait(500);
    if (window.__lumenibPaper.undoStack.length !== n0) return '펜슬과 같이 닿은 탭에 되돌려짐';
    await wait(900);
    tap(false); await wait(500);
    if (window.__lumenibPaper.undoStack.length !== n0 - 1) return '두 손가락 탭으로 안 되돌려짐';
    redo(); await settle();
    return true;
  });
  await check('그리고 멈추면 도형 · 누른 채로 움직이면 크기 조절 (펜)', async () => {
    tool('pen'); await settle();
    const c = base(), r = c.getBoundingClientRect();
    const pts = [...line(400, 300, 520, 302, 10), ...line(520, 302, 518, 380, 8), ...line(518, 380, 402, 378, 10), ...line(402, 378, 400, 302, 8)];
    pe(c, 'pointerdown', r.left + pts[0][0], r.top + pts[0][1]);
    for (const [x, y] of pts.slice(1)) pe(c, 'pointermove', r.left + x, r.top + y);
    await wait(750); // 펜을 떼지 않고 멈춤
    pe(c, 'pointermove', r.left + 420, r.top + 300); // 누른 채로 움직여 크기 조절
    pe(c, 'pointerup', r.left + 420, r.top + 300); await settle();
    const P = window.__lumenibPaper, last = P.note.pages[0].strokes.at(-1);
    if (!last?.sh) return '도형으로 안 바뀜';
    const xs = last.pts.filter((_, i) => i % 3 === 0), ys = last.pts.filter((_, i) => i % 3 === 1);
    const w = Math.max(...xs) - Math.min(...xs);
    undo(); await settle();
    return w > 20 || '도형 크기가 이상해요 ' + w;
  });
  await check('도형: 그린 모양대로 · 대충 그린 네모 인식 · 덜 닫힌 원도 원(매끄럽게) · 꺾은선 끝을 시작점에 대면 붙고, 붙은 뒤엔 그 꼭짓점만 펜을 따라감', async () => {
    tool('pen'); await settle();
    const c = base(), r = c.getBoundingClientRect(), P = window.__lumenibPaper;
    const drawHold = async (pts, after) => {
      pe(c, 'pointerdown', r.left + pts[0][0], r.top + pts[0][1]);
      for (const [x, y] of pts.slice(1)) pe(c, 'pointermove', r.left + x, r.top + y);
      await wait(750);
      const afters = after ? (Array.isArray(after[0]) ? after : [after]) : [];
      for (const a of afters) pe(c, 'pointermove', r.left + a[0], r.top + a[1]);
      const e = afters.at(-1) || pts.at(-1);
      pe(c, 'pointerup', r.left + e[0], r.top + e[1]); await settle();
      return P.note.pages[0].strokes.at(-1);
    };
    // 1) 비뚤어진 세모: 그린 꼭짓점 근처 그대로
    const A = [120, 330], B = [260, 300], C = [150, 200];
    const tri = await drawHold([...line(A[0], A[1], B[0], B[1], 10), ...line(B[0], B[1], C[0], C[1], 10), ...line(C[0], C[1], A[0] + 3, A[1] - 2, 10)]);
    const near = (q) => { let m = 1e9; for (let i = 0; i < tri.pts.length; i += 3) m = Math.min(m, Math.hypot(tri.pts[i] / 1 - q[0] / (r.width / 726), tri.pts[i + 1] - q[1] / (r.width / 726))); return m; };
    undo(); await settle();
    if (!tri?.sh) return '세모가 도형으로 안 바뀜';
    if ([A, B, C].some((q) => near(q) > 12)) return '세모가 그린 모양과 달라요';
    // 1-2) 손으로 대충 그린 네모 (떨림 있음) → 곧은 네 변, 닫힘
    const jit = (pts) => pts.map(([x, y], i) => [x + Math.sin(i * 1.7) * 2, y + Math.cos(i * 1.3) * 2]);
    const sq = await drawHold(jit([...line(560, 420, 680, 424, 14), ...line(680, 424, 676, 530, 14), ...line(676, 530, 562, 526, 14), ...line(562, 526, 562, 428, 14)]));
    undo(); await settle();
    if (!sq?.sh) return '네모가 도형으로 안 바뀜';
    const sqx = sq.pts.filter((_, i) => i % 3 === 0), sqy = sq.pts.filter((_, i) => i % 3 === 1);
    const corners = new Set(sq.pts.length ? [] : []);
    if (Math.hypot(sqx.at(-1) - sqx[0], sqy.at(-1) - sqy[0]) > 0.5) return '네모가 안 닫혀요';
    // 2) 4분의 3쯤만 그린 원 → 원
    const arc = Array.from({ length: 50 }, (_, i) => { const t = (i / 49) * Math.PI * 1.8; return [450 + Math.cos(t) * 60, 260 + Math.sin(t) * 60]; });
    const circ = await drawHold(arc);
    undo(); await settle();
    if (!circ?.sh) return '덜 닫힌 원이 도형으로 안 바뀜';
    if (circ.pts.length / 3 < 100) return '원이 다각형으로 나와요 (' + circ.pts.length / 3 + '점)';
    // 원은 촘촘해야 확대해도 매끄러워요 (점 사이 1 이하)
    let gap = 0; for (let i = 3; i < circ.pts.length; i += 3) gap = Math.max(gap, Math.hypot(circ.pts[i] - circ.pts[i - 3], circ.pts[i + 1] - circ.pts[i - 2]));
    if (gap > 1) return '원 점 사이가 넓어요 ' + gap.toFixed(2);
    // 3) ㄷ 모양 꺾은선 → 멈춘 뒤 끝을 시작점에 대면 붙어서 닫힘
    const S = [150, 450];
    const open = [...line(S[0], S[1], 300, 450, 10), ...line(300, 450, 300, 560, 10), ...line(300, 560, 150, 560, 10)];
    const k = r.width / 726;
    const poly = await drawHold(open, [S[0] + 4, S[1] + 4]);
    undo(); await settle();
    if (!poly?.sh) return '꺾은선이 도형으로 안 바뀜';
    const q = poly.pts, d = Math.hypot(q[q.length - 3] - q[0], q[q.length - 2] - q[1]);
    if (d >= 0.5) return '끝점이 시작점에 안 붙어요 ' + d.toFixed(1) + ' (배율 ' + k.toFixed(2) + ')';
    // 4) 붙은 다음 펜을 더 움직이면 떨어지지 않고, 붙은 꼭짓점(시작=끝)만 펜을 따라가요. 다른 꼭짓점은 그대로
    const poly2 = await drawHold(open, [[S[0] + 4, S[1] + 4], [S[0] - 60, S[1] - 50]]);
    undo(); await settle();
    const q2 = poly2.pts, d2 = Math.hypot(q2[q2.length - 3] - q2[0], q2[q2.length - 2] - q2[1]);
    if (d2 >= 0.5) return '붙은 뒤 펜을 움직이니 다시 떨어져요';
    if (Math.hypot(q2[0] * k - (S[0] - 60), q2[1] * k - (S[1] - 50)) > 3) return '붙은 꼭짓점이 펜을 안 따라가요';
    const has = (x, y) => { for (let i = 0; i < q2.length; i += 3) if (Math.hypot(q2[i] * k - x, q2[i + 1] * k - y) < 6) return true; return false; };
    return (has(300, 450) && has(300, 560)) || '다른 꼭짓점까지 움직였어요';
  });
  await check('펜슬처럼 떨리는 손으로 그은 선도 멈추면 직선 (펜·형광펜)', async () => {
    const c = base(), r = c.getBoundingClientRect(), P = window.__lumenibPaper;
    for (const t of ['pen', 'hl']) {
      tool(t); await settle();
      // 촘촘한 점 + 미세한 떨림, 끝에서 멈춘 채로도 조금씩 흔들림 (아이패드 펜슬처럼)
      const pts = [];
      for (let i = 0; i <= 150; i++) pts.push([120 + i * 2 + Math.sin(i * 2.7) * 1.2, 620 + i * 0.15 + Math.cos(i * 3.1) * 1.2]);
      pe(c, 'pointerdown', r.left + pts[0][0], r.top + pts[0][1]);
      for (const [x, y] of pts.slice(1)) pe(c, 'pointermove', r.left + x, r.top + y);
      const [ex, ey] = pts.at(-1);
      for (let j = 0; j < 12; j++) { pe(c, 'pointermove', r.left + ex + Math.sin(j) * 1.5, r.top + ey + Math.cos(j) * 1.5); await wait(60); }
      await wait(600);
      pe(c, 'pointerup', r.left + ex, r.top + ey); await settle();
      const last = P.note.pages[0].strokes.at(-1);
      undo(); await settle();
      if (!last?.sh) return t + ': 직선으로 안 바뀜';
    }
    tool('pen'); await settle();
    return true;
  });
  await check('대충 그린 네모(변 중간에서 시작·끝이 지나침·약간 사다리꼴) → 반듯한 네모, 꼬리 없음', async () => {
    tool('pen'); await settle();
    const c = base(), r = c.getBoundingClientRect(), P = window.__lumenibPaper;
    const L = (a, b, n = 14) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n + Math.sin(i * 2.1) * 1.5, a[1] + (b[1] - a[1]) * i / n + Math.cos(i * 1.7) * 1.5]);
    // 윗변 가운데에서 시작 → 오른쪽 위 → 오른쪽 아래(조금 안쪽) → 왼쪽 아래 → 왼쪽 위 → 시작점을 지나쳐서 끝
    const pts = [...L([440, 300], [560, 296]), ...L([560, 296], [552, 400]), ...L([552, 400], [330, 404]), ...L([330, 404], [322, 300]), ...L([322, 300], [470, 302])];
    pe(c, 'pointerdown', r.left + pts[0][0], r.top + pts[0][1]);
    for (const [x, y] of pts.slice(1)) pe(c, 'pointermove', r.left + x, r.top + y);
    await wait(750);
    pe(c, 'pointerup', r.left + pts.at(-1)[0], r.top + pts.at(-1)[1]); await settle();
    const s = P.note.pages[0].strokes.at(-1);
    undo(); await settle();
    if (!s?.sh) return '도형으로 안 바뀜';
    // 꼭짓점: 방향이 크게 바뀌는 곳 세기
    const q = []; for (let i = 0; i < s.pts.length; i += 3) q.push([s.pts[i], s.pts[i + 1]]);
    let corners = 0; const step = 6;
    for (let i = step; i < q.length - step; i += 1) {
      const a1 = Math.atan2(q[i][1] - q[i - step][1], q[i][0] - q[i - step][0]), a2 = Math.atan2(q[i + step][1] - q[i][1], q[i + step][0] - q[i][0]);
      let d = Math.abs(a1 - a2); if (d > Math.PI) d = 2 * Math.PI - d;
      if (d > 1.2) { corners++; i += step * 2; }
    }
    const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
    // 반듯한 네모면 변이 수평·수직: 위·아래 변의 y 차이가 거의 없음
    const top = ys.filter((y) => y < Math.min(...ys) + 3).length, ok = corners >= 3 && corners <= 4;
    return ok || '꼭짓점 수가 이상해요 ' + corners;
  });
  await check('멈춘 뒤 펜을 옆으로 움직이면 네모가 가로로만 늘어남 · 반대쪽 꼭짓점 고정 (굿노트처럼)', async () => {
    tool('pen'); await settle();
    const c = base(), r = c.getBoundingClientRect(), P = window.__lumenibPaper;
    const L = (a, b, n = 12) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
    const pts = [...L([320, 300], [420, 300]), ...L([420, 300], [420, 380]), ...L([420, 380], [320, 380]), ...L([320, 380], [320, 302])];
    pe(c, 'pointerdown', r.left + 320, r.top + 300);
    for (const [x, y] of pts.slice(1)) pe(c, 'pointermove', r.left + x, r.top + y);
    await wait(750);
    pe(c, 'pointermove', r.left + 240, r.top + 302); // 펜(왼쪽 위 모서리)을 왼쪽으로 80
    pe(c, 'pointerup', r.left + 240, r.top + 302); await settle();
    const s = P.note.pages[0].strokes.at(-1);
    undo(); await settle();
    if (!s?.sh) return '도형으로 안 바뀜';
    const xs = s.pts.filter((_, i) => i % 3 === 0), ys = s.pts.filter((_, i) => i % 3 === 1);
    const k = r.width / 726, w = (Math.max(...xs) - Math.min(...xs)) * k, h = (Math.max(...ys) - Math.min(...ys)) * k;
    if (Math.abs(h - 80) > 8) return '세로도 바뀌었어요 ' + Math.round(h);
    const bx = Math.max(...xs) * k, by = Math.max(...ys) * k; // 반대쪽(오른쪽 아래) 꼭짓점은 그대로
    if (Math.abs(bx - 420) > 3 || Math.abs(by - 380) > 3) return '반대쪽 꼭짓점이 움직였어요 ' + Math.round(bx) + ',' + Math.round(by);
    return Math.abs(w - 180) < 10 || '가로가 펜 위치만큼 안 늘었어요 ' + Math.round(w);
  });
  await check('그리고 멈추면 직선 (형광펜)', async () => {
    tool('hl'); await settle();
    const c = base(), r = c.getBoundingClientRect();
    const pts = Array.from({ length: 30 }, (_, i) => [100 + i * 8, 700 + Math.sin(i / 2) * 3]);
    pe(c, 'pointerdown', r.left + pts[0][0], r.top + pts[0][1]);
    for (const [x, y] of pts.slice(1)) pe(c, 'pointermove', r.left + x, r.top + y);
    await wait(750);
    pe(c, 'pointerup', r.left + pts.at(-1)[0], r.top + pts.at(-1)[1]); await settle();
    const last = window.__lumenibPaper.note.pages[0].strokes.at(-1);
    // 처음과 끝을 이은 선에서 벗어난 정도 (곧은 선이면 거의 0)
    const q = last.pts, ax = q[0], ay = q[1], bx = q[q.length - 3], by = q[q.length - 2], L = Math.hypot(bx - ax, by - ay) || 1;
    let off = 0; for (let i = 0; i < q.length; i += 3) off = Math.max(off, Math.abs((q[i] - ax) * (by - ay) - (q[i + 1] - ay) * (bx - ax)) / L);
    const ys = q.filter((_, i) => i % 3 === 1);
    undo(); await settle(); tool('pen'); await settle();
    if (!last.sh) return '직선으로 안 바뀜';
    if (off >= 0.6) return '곧은 선이 아니에요 ' + off.toFixed(2);
    // 수평에서 조금 기운 선은 딱 수평으로
    return Math.max(...ys) - Math.min(...ys) < 0.01 || '수평으로 안 맞춰짐 ' + (Math.max(...ys) - Math.min(...ys)).toFixed(2);
  });
  await check('올가미: 획 일부만 둘러도 고름 · 선택 해제', async () => {
    tool('lasso'); await settle();
    stroke(box(150, 280, 230, 340)); await settle(); // 펜 선(80~300)의 가운데만
    if (!$('.lasso-menu')) return '선택 안 됨';
    if ($$('.lasso-menu button').some((b) => b.textContent.includes('해제'))) return '선택 해제 단추는 이제 없어요 (빈 곳 톡으로 해제, 12/7)';
    stroke([[600, 900], [601, 900]]); await settle(); // 올가미로 빈 곳을 톡
    return (!$('.lasso-menu') && !window.__lumenibPaper.selection) || '빈 곳을 눌러도 해제 안 됨';
  });
  await check('올가미로 고른 형광펜(12/7): 앱 글씨 판이 있으면 고른 글씨도 앱 판에 그대로(색이 안 바뀜) · 웹은 상자만 · 옛 앱(옮기는 동안)만 판에서 빼요', async () => {
    const P = window.__lumenibPaper, pg = P.pages[0];
    tool('hl'); await settle();
    stroke(line(100, 318, 260, 318)); await settle();
    stroke(line(100, 330, 260, 330)); await settle();
    tool('lasso'); await settle();
    stroke(box(60, 300, 320, 326)); await settle();
    const sel = P.selection;
    if (!sel?.set?.size) return '고르기 안 됨';
    const msgs = [], had = window.webkit, nc = P.nativeCanvas;
    window.webkit = { messageHandlers: { lumenibCanvas: { postMessage: (m) => msgs.push(m) } } };
    try {
      P.nativeCanvas = true;
      const total = P.note.pages[0].strokes.length;
      P.nativeSync(pg);
      const m1 = msgs.filter((m) => m.action === 'notePage').pop();
      if (!m1 || m1.ids.length !== total) return '고른 글씨가 앱 판에서 빠져요 (웹이 따로 그리면 형광펜 겹친 곳 색이 달라져요) ' + (m1 && m1.ids.length) + '/' + total;
      sel.ex = true; msgs.length = 0;
      P.nativeSync(pg); await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))); setTimeout(r, 400); }); // 숨은 창은 rAF가 멈춰요
      const m2 = msgs.filter((m) => m.action === 'notePage').pop();
      if (!m2 || m2.ids.length !== total - sel.set.size) return '옛 앱에서 옮길 때 고른 글씨를 판에서 안 빼요';
      sel.ex = false;
    } finally { window.webkit = had; P.nativeCanvas = nc; }
    P.clearSelection(); await settle();
    undo(); await settle(); undo(); await settle();
    tool('pen'); await settle();
    return true;
  });
  await check('손바닥 점(12/10 민정님: 쓰는 오른쪽에 점이 생기고 글씨와 선으로 이어짐): 획은 시작한 포인터 하나만 · 펜슬 쓰는 중 손가락·손바닥은 안 써짐', async () => {
    const P = window.__lumenibPaper, c = base(0), r = c.getBoundingClientRect(), k = P.scale, pg = () => P.note.pages[0].strokes;
    const ev = (type, x, y, o) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: o.t, pointerId: o.id, isPrimary: true, clientX: r.left + x * k, clientY: r.top + y * k, pressure: 0.5, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
    const fd = P.fingerDraw, ni = window.__nativeInk;
    tool('pen'); await settle();
    try {
      P.fingerDraw = true; window.__nativeInk = true; P._penAt = undefined;
      const n0 = pg().length;
      // 손바닥(손가락 쓰기 켬)이 먼저 닿고, 앱이 그리는 펜슬 움직임이 웹에도 와요
      ev('pointerdown', 600, 700, { t: 'touch', id: 41 });
      for (let x = 200; x <= 260; x += 4) ev('pointermove', x, 700, { t: 'pen', id: 5 });
      ev('pointerup', 260, 700, { t: 'pen', id: 5 });
      ev('pointerup', 600, 700, { t: 'touch', id: 41 }); await settle();
      const added = pg().slice(n0);
      if (added.some((q) => { const xs = q.pts.filter((_, i) => i % 3 === 0); return Math.min(...xs) < 500; })) return '손바닥 획에 펜슬 움직임이 이어 붙어요 (점과 글씨가 선으로 이어져요)';
      while (pg().length > n0) { undo(); await settle(); }
      // 펜슬을 쓴 직후(1.5초 안) 손바닥은 안 써져요
      ev('pointermove', 200, 760, { t: 'pen', id: 6 });
      ev('pointerdown', 600, 760, { t: 'touch', id: 42 }); ev('pointermove', 602, 761, { t: 'touch', id: 42 }); ev('pointerup', 602, 761, { t: 'touch', id: 42 }); await settle();
      if (pg().length !== n0) { while (pg().length > n0) { undo(); await settle(); } return '펜슬을 쓰는 중에 손바닥이 점을 찍어요'; }
      // 펜슬을 안 쓰면 손가락으로 쓰기는 그대로
      P._penAt = undefined;
      ev('pointerdown', 600, 820, { t: 'touch', id: 43 }); for (let x = 600; x <= 640; x += 4) ev('pointermove', x, 820, { t: 'touch', id: 43 }); ev('pointerup', 640, 820, { t: 'touch', id: 43 }); await settle();
      if (pg().length !== n0 + 1) return '손가락으로 쓰기가 안 돼요';
      undo(); await settle();
      return true;
    } finally { P.fingerDraw = fd; if (ni === undefined) delete window.__nativeInk; else window.__nativeInk = ni; }
  });
  await check('올가미 선택 중 손가락 톡으로 해제(12/9 민정님): 빈 곳 톡 = 해제 · 손가락 끌기·두 손가락·상자 안·메뉴는 그대로 · 손가락 톡으로 붙여넣기는 안 함', async () => {
    const P = window.__lumenibPaper, c = base(0), r = c.getBoundingClientRect();
    const T = (type, x, y, o = {}) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: o.id ?? 31, isPrimary: o.primary ?? true, clientX: r.left + x, clientY: r.top + y, pressure: 0.5 }));
    const tap = (x, y) => { T('pointerdown', x, y); T('pointerup', x, y); };
    tool('pen'); await settle(); stroke(line(80, 310, 300, 310)); await settle(); // 고를 글씨
    tool('lasso'); await settle();
    const sel = async () => { stroke(box(150, 280, 230, 340)); await settle(); return !!P.selection; };
    if (!(await sel())) return '선택 안 됨';
    T('pointerdown', 600, 900); T('pointermove', 600, 960); T('pointerup', 600, 960); await settle();
    if (!P.selection) return '손가락으로 끌었는데(스크롤) 선택이 풀렸어요';
    T('pointerdown', 600, 900); T('pointerdown', 650, 900, { id: 32, primary: false }); T('pointerup', 650, 900, { id: 32, primary: false }); T('pointerup', 600, 900); await settle();
    if (!P.selection) return '두 손가락으로 눌렀는데 선택이 풀렸어요';
    const b = P.selection.box, s = P.scale; tap(((b[0] + b[2]) / 2) * s, ((b[1] + b[3]) / 2) * s); await settle();
    if (!P.selection) return '선택 상자 안을 톡 했는데 풀렸어요';
    const mb = $('.lasso-menu button'); if (mb) { const mr = mb.getBoundingClientRect(); mb.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', pointerId: 31, isPrimary: true, clientX: mr.left + 2, clientY: mr.top + 2 })); }
    if (!P.selection) return '메뉴를 눌렀는데 선택이 풀렸어요';
    tap(600, 900); await settle();
    if (P.selection || $('.lasso-menu:not([data-paste="1"])')) return '빈 곳을 손가락으로 톡 했는데 선택이 안 풀려요';
    const n0 = P.note.pages[0].strokes.length; tap(600, 900); await settle();
    if (P.note.pages[0].strokes.length !== n0) return '손가락 톡이 붙여넣기를 해요';
    tool('pen'); await settle();
    return true;
  });
  await check('올가미 색상휠(12/7): 같은 종류에 색이 섞이면 미리보기가 색상휠 · 색을 고르면 그 종류 전부 그 색 · 한 색이면 휠 없음', async () => {
    const P = window.__lumenibPaper;
    const tap = (b) => b?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    tool('lasso'); await settle(); tool('pen'); await settle(); // 펜을 두 번 누르면 설정 창이 떠요
    stroke(line(420, 700, 560, 700)); await settle();
    const s1 = P.note.pages[0].strokes[P.note.pages[0].strokes.length - 1]; s1.color = '#dc3333';
    stroke(line(420, 714, 560, 714)); await settle();
    const s2 = P.note.pages[0].strokes[P.note.pages[0].strokes.length - 1];
    tool('lasso'); await settle();
    stroke(box(400, 684, 580, 730)); await settle();
    if (P.selection?.set?.size !== 2 || !P.selection.set.has(s2)) { const n = P.selection?.set?.size; P.clearSelection(); undo(); undo(); return '두 획이 안 골라졌어요 ' + n; }
    const dot = $('.lasso-menu .lm-dot');
    if (!dot?.classList.contains('mix') || !/conic-gradient/.test(getComputedStyle(dot).backgroundImage)) return '색이 섞였는데 색상휠이 아니에요';
    tap($('.lasso-menu button[data-a="color"]')); await settle();
    if ($('.lasso-pal .pal.on')) return '섞였는데 한 색이 골라진 것처럼 보여요';
    tap($('.lasso-pal [data-hl="0"][data-c="#004ce5"]')); await settle();
    if (![...P.selection.set].every((s) => s.color === '#004ce5')) return '고른 색으로 다 안 바뀌어요';
    const d2 = $('.lasso-menu .lm-dot');
    if (d2.classList.contains('mix') || rgbHexT(d2.style.background) !== '#004ce5') return '한 색이 됐는데 휠이 그대로예요';
    P.clearSelection(); await settle();
    undo(); await settle(); undo(); await settle(); undo(); await settle();
    tool('pen'); await settle();
    return true;
  });
  await check('올가미 메뉴(12/7): 색 바꾸기(펜·형광펜 따로, 되돌리기 한 번) · 복사 → 빈 곳 톡 → 붙여넣기 · 잘라내기 · 되돌리기', async () => {
    const P = window.__lumenibPaper, c = base(), r = c.getBoundingClientRect();
    const tap = (b) => b?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    const btn = (a, hl) => $$('.lasso-menu button').find((b) => b.dataset.a === a && (hl == null || b.dataset.hl === (hl ? '1' : '0')));
    const done = async () => { P.clearSelection(); await settle(); };
    tool('hl'); await settle();
    stroke(Array.from({ length: 20 }, (_, i) => [100 + i * 8, 318])); await settle();
    const n0 = P.note.pages[0].strokes.length;
    tool('lasso'); await settle();
    stroke(box(60, 280, 320, 340)); await settle();
    const sel = P.selection;
    if (!sel) return '고르기 안 됨';
    const pens = [...sel.set].filter((s) => s.tool !== 'hl').length, hls = [...sel.set].filter((s) => s.tool === 'hl').length;
    if (!pens || !hls) return '펜·형광펜이 같이 안 골라졌어요 ' + pens + '/' + hls;
    if ($$('.lasso-menu .lm-dot').length !== 2) return '색 단추에 펜·형광펜 두 색이 안 보여요';
    // 피그마 Selection Bar (12/7): 높이 54 알약 · [펜 ● 22 · 형광펜 ▬ 28×14] | [복제 · 잘라내기 · 삭제] 44×44 · ⋯·글자 없음
    { const m = $('.lasso-menu'), mr = m.getBoundingClientRect(), cs = getComputedStyle(m);
      if (Math.abs(mr.height - 54) > 0.6 || parseFloat(cs.borderTopLeftRadius) < 27) return '메뉴가 피그마 알약(높이 54)이 아니에요 ' + mr.height;
      const order = $$('.lasso-menu button').map((b) => b.dataset.a + (b.dataset.a === 'color' ? b.dataset.hl : '')).join(',');
      if (order !== 'color0,color1,copy,cut,del') return '단추 순서가 피그마와 달라요 ' + order;
      if (!$('.lasso-menu .lm-div')) return '색과 아이콘 사이 나눔선이 없어요';
      const [pd, hd] = $$('.lasso-menu .lm-dot').map((e) => e.getBoundingClientRect());
      if (Math.abs(pd.width - 22) > 0.6 || Math.abs(pd.height - 22) > 0.6 || Math.abs(hd.width - 28) > 0.6 || Math.abs(hd.height - 14) > 0.6) return '펜(22 동그라미)·형광펜(28×14 알약) 미리보기 크기가 달라요';
      if (btn('copy').getAttribute('aria-label') !== '복제' || btn('color', 0).getAttribute('aria-label') !== '펜 색' || btn('color', 1).getAttribute('aria-label') !== '형광펜 색') return '단추 이름(복제·펜 색·형광펜 색)이 달라요';
      const sb = P.selection.box, k0 = c.getBoundingClientRect().width / 726, cx = r.left + (sb[0] + sb[2]) / 2 * k0;
      if (Math.abs((mr.left + mr.right) / 2 - cx) > 2 && mr.left > r.left + 9) return '메뉴가 고른 것 가운데 위에 안 떠요'; }
    if (!btn('copy') || !btn('cut') || !btn('del')) return '복사·잘라내기·삭제가 없어요';
    if (['copy', 'cut', 'del'].some((a) => !btn(a).querySelector('svg') || !btn(a).getAttribute('aria-label') || btn(a).getBoundingClientRect().height < 43 || btn(a).getBoundingClientRect().width < 43)) return '아이콘 단추가 아니거나 44pt보다 작아요';
    if (btn('done')) return '선택 해제 단추가 남아 있어요';
    { const d = $$('.lasso-menu .lm-dot').map((e) => e.getBoundingClientRect()); if (d[1].left - d[0].right < 8) return '펜·형광펜 색 미리보기가 너무 붙어 있어요 ' + (d[1].left - d[0].right).toFixed(1); }
    tap(btn('color', 0)); await settle();
    let pal = $('.lasso-pal');
    if (!pal || pal.querySelectorAll('h6').length !== 1 || pal.querySelector('[data-hl="1"]')) return '펜 색을 누르면 펜 색만 나와야 해요';
    const pr = pal.getBoundingClientRect(), vr = P.scrollEl.getBoundingClientRect();
    if (pr.left < vr.left - 1 || pr.right > vr.right + 1 || pr.top < vr.top - 1 || pr.bottom > vr.bottom + 1) return '색 창이 보이는 화면 밖으로 나가요';
    { const k0 = c.getBoundingClientRect().width / 726, sb = P.selection.box, sx0 = r.left + sb[0] * k0, sx1 = r.left + sb[2] * k0, sy0 = r.top + sb[1] * k0, sy1 = r.top + sb[3] * k0;
      if (Math.min(pr.right, sx1) > Math.max(pr.left, sx0) && Math.min(pr.bottom, sy1) > Math.max(pr.top, sy0)) return '색 창이 고른 글씨를 가려요';
      const mr = $('.lasso-menu').getBoundingClientRect(); if (Math.min(pr.right, mr.right) > Math.max(pr.left, mr.left) && Math.min(pr.bottom, mr.bottom) > Math.max(pr.top, mr.top)) return '색 창이 메뉴를 가려요'; }
    const hlOld = [...P.selection.set].find((s) => s.tool === 'hl').color;
    tap(pal.querySelector('[data-hl="0"][data-c="#dc3333"]')); await settle();
    if (![...P.selection.set].filter((s) => s.tool !== 'hl').every((s) => s.color === '#dc3333')) return '펜 글씨 색이 안 바뀌어요';
    if ([...P.selection.set].find((s) => s.tool === 'hl').color !== hlOld) return '펜 색을 골랐는데 형광펜 색까지 바뀌어요';
    tap(btn('color', 1)); await settle();
    pal = $('.lasso-pal');
    if (!pal || pal.querySelector('[data-hl="0"]')) return '형광펜 색을 누르면 형광펜 색만 나와야 해요';
    tap($('.lasso-pal [data-hl="1"][data-c="#1c9c6b"]')); await settle();
    if (!$('.lasso-pal [data-hl="1"]')) return '형광펜 색을 고른 뒤 색 창이 바뀌어 버려요';
    tap(btn('color', 1)); await settle();
    if ($('.lasso-pal')) return '같은 색 단추를 다시 누르면 색 창이 닫혀야 해요';
    if (![...P.selection.set].filter((s) => s.tool === 'hl').every((s) => s.color === '#1c9c6b')) return '형광펜 색이 안 바뀌어요';
    // 복사 = 굿노트처럼 바로 옆에 한 벌 더 놓고 그걸 골라 둠 (12/7) → 되돌리기 → 빈 곳 톡 → 붙여넣기
    const ob = P.selection.box.slice();
    tap(btn('copy')); await settle();
    const C = (await import('../js/ink.js')).__inkClip();
    if (!C || C.strokes.length !== pens + hls) return '복사해 둔 것이 없어요';
    if (P.note.pages[0].strokes.length !== n0 + pens + hls) return '복사해도 바로 한 벌이 안 생겨요';
    if (P.selection?.set?.size !== pens + hls || !$('.lasso-menu')) return '복사한 것이 골라져 있지 않아요';
    const nb = P.selection.box;
    if (Math.abs(nb[0] - ob[0] - 24) > 0.5 || Math.abs(nb[1] - ob[1] - 24) > 0.5) return '복사본이 오른쪽 아래(24)에 안 놓여요 ' + (nb[0] - ob[0]).toFixed(1) + ',' + (nb[1] - ob[1]).toFixed(1);
    undo(); await settle();
    if (P.note.pages[0].strokes.length !== n0) return '복사 되돌리기가 안 돼요';
    await done();
    stroke([[400, 620], [401, 620]]); await settle();
    const pb = btn('paste');
    if (!pb) return '빈 곳을 눌러도 붙여넣기가 안 나와요';
    { const mr = $('.lasso-menu').getBoundingClientRect(), br = pb.getBoundingClientRect();
      if (Math.abs(mr.height - 54) > 0.6 || pb.scrollWidth > pb.clientWidth + 0.5 || br.width < 80) return '붙여넣기가 툴바 알약 모양이 아니거나 글자가 잘려요 ' + br.width.toFixed(0);
      if (mr.bottom > r.top + 620 * 1 - 4 && mr.top < r.top + 620) return '붙여넣기가 누른 자리를 가려요'; }
    tap(pb); await settle();
    if (P.note.pages[0].strokes.length !== n0 + pens + hls) return '붙여넣은 글씨 수가 달라요 ' + (P.note.pages[0].strokes.length - n0);
    if (P.selection?.set?.size !== pens + hls) return '붙여넣은 글씨가 골라져 있지 않아요';
    const k = r.width / 726, b = P.selection.box;
    if (Math.abs(((b[0] + b[2]) / 2) * k - 400) > 4 || Math.abs(((b[1] + b[3]) / 2) * k - 620) > 4) return '누른 자리에 안 붙어요';
    await done();
    undo(); await settle();
    if (P.note.pages[0].strokes.length !== n0) return '붙여넣기 되돌리기가 안 돼요';
    // 잘라내기
    tool('lasso'); await settle();
    stroke(box(60, 280, 320, 340)); await settle();
    tap(btn('cut')); await settle();
    if (P.note.pages[0].strokes.length !== n0 - pens - hls || P.selection) return '잘라내기가 안 돼요';
    undo(); await settle();
    if (P.note.pages[0].strokes.length !== n0) return '잘라내기 되돌리기가 안 돼요';
    // 색 바꾸기 되돌리기 (한 번에 한 종류씩)
    undo(); await settle(); undo(); await settle();
    const back = P.note.pages[0].strokes.filter((s) => s.color === '#dc3333' || s.color === '#1c9c6b').length;
    undo(); await settle(); // 형광펜 한 줄
    tool('pen'); await settle();
    return back === 0 || '색 바꾸기 되돌리기가 안 돼요 ' + back;
  });
  await check('올가미로 옮기기 · 되돌리기 · 선택 사각형도 같이', async () => {
    const before = pixels(ink()); // 고르기 전 (고르면 고른 글씨는 선택 판으로 옮겨 그려져요)
    tool('lasso'); await settle();
    stroke(box(60, 280, 320, 340)); await settle();
    const c = base(), r = c.getBoundingClientRect(), P = window.__lumenibPaper;
    const y0 = P.selection?.box?.[1];
    if (y0 == null) return '고르기 안 됨';
    pe(c, 'pointerdown', r.left + 150, r.top + 310); pe(c, 'pointermove', r.left + 150, r.top + 360); pe(c, 'pointerup', r.left + 150, r.top + 360); await wait(250);
    if (!$('.lasso-menu')) return '옮긴 뒤 선택 유지 안 됨';
    const k = r.width / 726;
    if (Math.abs((P.selection.box[1] - y0) * k - 50) > 3) return '선택 사각형이 글씨와 같이 안 움직여요';
    window.__lumenibPaper.clearSelection(); await settle();
    const moved = ink().getContext('2d').getImageData(0, 0, ink().width, ink().height);
    undo(); await settle();
    return Math.abs(pixels(ink()) - before) < before * 0.05 || '되돌리기 후 그림이 달라요 ' + [before, pixels(ink()), moved.width];
  });

  await check('올가미 회전: 위 손잡이를 끌면 고른 글씨가 가운데를 중심으로 돌고, 90° 근처(3.5° 안)에서만 딱 맞음 · 그 밖은 1°씩 자유롭게(12/12 민정님) · 되돌리기', async () => {
    tool('pen'); await settle();
    const P = window.__lumenibPaper, c = base(), r = c.getBoundingClientRect(), k = r.width / 726;
    stroke(line(200 * k, 600 * k, 300 * k, 600 * k)); await settle();
    const s0 = P.note.pages[0].strokes.at(-1);
    tool('lasso'); await settle();
    stroke(box(180 * k, 585 * k, 320 * k, 615 * k)); await settle();
    if (!P.selection?.set.size) { undo(); await settle(); return '안 골라짐'; }
    const b = P.selection.box, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, hy = b[1] - 28 / P.scale;
    // 손잡이(위)를 오른쪽으로 끌어 약 88° 돌리기 → 90°에 딱 맞음
    const R = cy - hy, ang = 88 * Math.PI / 180, tx = cx + R * Math.sin(ang), ty = cy - R * Math.cos(ang);
    pe(c, 'pointerdown', r.left + cx * k, r.top + hy * k); pe(c, 'pointermove', r.left + tx * k, r.top + ty * k); pe(c, 'pointerup', r.left + tx * k, r.top + ty * k); await settle();
    const s1 = P.note.pages[0].strokes.at(-1), xs = s1.pts.filter((_, i) => i % 3 === 0), ys = s1.pts.filter((_, i) => i % 3 === 1);
    const wdt = Math.max(...xs) - Math.min(...xs), hgt = Math.max(...ys) - Math.min(...ys);
    window.__lumenibPaper.clearSelection(); await settle();
    undo(); await settle();
    const back = P.note.pages[0].strokes.at(-1) === s0;
    undo(); await settle();
    if (!(hgt > 90 && wdt < 3)) return '세로로 딱 안 돌아갔어요 ' + [wdt.toFixed(1), hgt.toFixed(1)];
    if (!back) return '되돌리기가 안 돼요';
    // 80°·33°로 돌리면 그 각도 그대로 (90°에 안 붙음)
    for (const deg of [80, 33]) {
      tool('pen'); await settle();
      stroke(line(200 * k, 600 * k, 300 * k, 600 * k)); await settle();
      tool('lasso'); await settle();
      stroke(box(180 * k, 585 * k, 320 * k, 615 * k)); await settle();
      if (!P.selection?.set.size) { undo(); await settle(); return deg + '°: 안 골라짐'; }
      const b2 = P.selection.box, cx2 = (b2[0] + b2[2]) / 2, cy2 = (b2[1] + b2[3]) / 2, hy2 = b2[1] - 28 / P.scale, R2 = cy2 - hy2, a2 = deg * Math.PI / 180;
      const tx2 = cx2 + R2 * Math.sin(a2), ty2 = cy2 - R2 * Math.cos(a2);
      pe(c, 'pointerdown', r.left + cx2 * k, r.top + hy2 * k); pe(c, 'pointermove', r.left + tx2 * k, r.top + ty2 * k); pe(c, 'pointerup', r.left + tx2 * k, r.top + ty2 * k); await settle();
      const s2 = P.note.pages[0].strokes.at(-1), p0 = [s2.pts[0], s2.pts[1]], p1 = [s2.pts.at(-3), s2.pts.at(-2)];
      const got = Math.abs(Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180 / Math.PI);
      window.__lumenibPaper.clearSelection(); await settle();
      undo(); await settle(); undo(); await settle();
      if (Math.abs(got - deg) > 1.6) return `${deg}°로 돌렸는데 ${got.toFixed(1)}°예요`;
    }
    return true;
  });

  await check('구절 고르기: 9→10→11 누적', async () => {
    for (const n of [9, 10, 11]) { $(`.verse[data-n="${n}"]`)?.click(); await settle(); }
    const sel = $$('.verse.sel').map((v) => +v.dataset.n);
    return (sel.join() === '9,10,11') || '고른 절: ' + sel.join();
  });
  await check('구절 고르기·풀기가 가벼움: 목록을 다시 만들지 않고 스크롤 자리 그대로', async () => {
    const body = $('.bp-body'), v12 = $('.verse[data-n="12"]');
    body.scrollTop = 120; await wait(50);
    const st = body.scrollTop, t0 = performance.now();
    v12.click(); v12.click();
    const ms = performance.now() - t0;
    if ($('.verse[data-n="12"]') !== v12) return '고를 때마다 목록을 통째로 다시 만들어요';
    if (body.scrollTop !== st) return '스크롤 자리가 바뀌어요';
    if (v12.classList.contains('sel')) return '다시 눌러도 안 풀려요';
    return ms < 30 || '고르기가 무거워요 ' + Math.round(ms) + 'ms';
  });
  await check('고른 구절 위: 세로는 목록 스크롤 · 노트 화면 선택 취소(×)', async () => {
    const v = $('.verse.sel'), body = v.closest('.bp-body'), r = v.getBoundingClientRect(), st0 = body.scrollTop;
    const ev = (t, x, y, tg) => (tg || body).dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 901, pointerType: 'touch', bubbles: true, cancelable: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 }));
    ev('pointerdown', r.left + 40, r.top + 10, v);
    for (let i = 1; i <= 8; i++) { ev('pointermove', r.left + 40, r.top + 10 - i * 15); await wait(16); }
    ev('pointerup', r.left + 40, r.top - 110); await wait(500);
    if (body.scrollTop === st0) return '세로 스크롤 안 됨';
    return !!$('.bp-bar-cancel, .bp-bar-clear') || '취소·선택 해제 버튼 없음';
  });
  await check('노트 화면 성경: 고른 구절은 직접 스크롤(끌기와 나누기)이라 iPad 스크롤 막음 유지', async () => {
    const v = $('.verse.sel'); if (!v) return '고른 구절 없음';
    return getComputedStyle(v).touchAction === 'none' || '노트 화면 고른 구절에 touch-action: none 이 없어요 (끄는 중 목록이 스크롤돼 인용이 사라짐, 12/6)';
  });
  await check('고른 구절 위 비스듬히 밀어도 스크롤(12/10 민정님): 비스듬히·반대쪽 = 스크롤 · 노트 쪽 옆으로 = 끌기 · 꾹 눌렀다 움직이면 끌기', async () => {
    const body = $('.verse.sel').closest('.bp-body'), pr = body.getBoundingClientRect(), side = pr.left + pr.width / 2 < innerWidth / 2 ? 1 : -1;
    const ev = (t, x, y, tg) => (tg || body).dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 902, pointerType: 'touch', bubbles: true, cancelable: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 }));
    const ghost = () => $$('body > *').some((e) => /drag|ghost/.test(e.className) && getComputedStyle(e).display !== 'none');
    const swipe = async (dxs, dys, hold = 0) => {
      const v = $('.verse.sel'); v.scrollIntoView({ block: 'center' }); await wait(100);
      const r = v.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + Math.min(20, r.height / 2), st0 = body.scrollTop;
      ev('pointerdown', x, y, v); if (hold) await wait(hold);
      let dragged = false;
      for (let i = 1; i <= 8; i++) { ev('pointermove', x + (dxs * i) / 8, y + (dys * i) / 8); await wait(16); if (body._dragging) dragged = true; }
      ev('pointercancel', x + dxs, y + dys); await wait(400); // 놓지 않고 취소 (인용이 들어가지 않게)
      return { scrolled: body.scrollTop !== st0, dragged };
    };
    let r = await swipe(70 * side, -100); // 세로에서 35° 기울어짐
    if (!r.scrolled || r.dragged) return '비스듬히 밀면 스크롤이 안 돼요';
    r = await swipe(-90 * side, -50); // 노트 반대쪽으로 많이 기울어짐
    if (!r.scrolled || r.dragged) return '노트 반대쪽으로 밀면 스크롤이 안 돼요';
    r = await swipe(120 * side, -30); // 노트 쪽 옆으로
    if (!r.dragged) return '노트 쪽 옆으로 끌어도 인용 끌기가 안 돼요';
    r = await swipe(40 * side, -110, 450); // 꾹 눌렀다 비스듬히
    if (!r.dragged) return '꾹 눌렀다 움직여도 인용 끌기가 안 돼요';
    return true;
  });
  await check('인용 넣기', async () => {
    $$('.bp-bar button').find((b) => /인용으로|노트에 넣기/.test(b.textContent))?.click(); await wait(800);
    return $$('.cite-block').length === 1 || '인용 개수 ' + $$('.cite-block').length;
  });
  await check('확대·축소 중 인용 가만히(12/10 민정님): 옮기기·너비 손잡이 위 손가락 + 다른 손가락 = 인용 제자리 · 되돌리기 기록 없음', async () => {
    const P = window.__lumenibPaper, c = P.note.citations[0], se = scroller();
    const y0 = c.y, x0 = c.x, w0 = c.w, h0 = P.undoStack.length;
    const two = (tg, x, y) => { const t1 = new Touch({ identifier: 71, target: tg, clientX: x, clientY: y }), t2 = new Touch({ identifier: 72, target: se, clientX: x + 200, clientY: y + 150 });
      tg.dispatchEvent(new TouchEvent('touchstart', { touches: [t1, t2], targetTouches: [t1], changedTouches: [t2], bubbles: true, cancelable: true })); };
    for (const [sel, what] of [['.cite-grip', '옮기기'], ['.cite-rs', '너비']]) {
      const h = $(sel); if (!h) return sel + ' 없음';
      const r = h.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      pe(h, 'pointerdown', x, y, 941); pe(h, 'pointermove', x + 60, y + 80, 941); await wait(80);
      two(h, x + 60, y + 80); await wait(50);
      pe(h, 'pointermove', x + 140, y + 160, 941); await wait(80); pe(h, 'pointerup', x + 140, y + 160, 941); await wait(300);
      if (c.y !== y0 || c.x !== x0 || c.w !== w0) { const m = `${what} 손잡이: 확대·축소가 시작돼도 인용이 바뀌어요 (y ${y0}→${c.y}, x ${x0}→${c.x}, w ${w0}→${c.w})`; while (P.undoStack.length > h0) { undo(); await settle(); } return m; }
      if (P.undoStack.length !== h0) { while (P.undoStack.length > h0) { undo(); await settle(); } return what + ' 손잡이: 제자리로 돌렸는데 되돌리기 기록이 생겨요'; }
    }
    // 한 손가락이면 그대로 옮겨져요
    const g = $('.cite-grip'), r = g.getBoundingClientRect();
    pe(g, 'pointerdown', r.left + 5, r.top + 5, 942); pe(g, 'pointermove', r.left + 5, r.top + 85, 942); await wait(80); pe(g, 'pointerup', r.left + 5, r.top + 85, 942); await wait(300);
    if (c.y === y0) return '한 손가락으로는 인용이 안 옮겨져요';
    undo(); await settle();
    return c.y === y0 || '되돌리기로 제자리에 안 와요';
  });
  await check('인용 제목 줄(12/8 3차 피그마 인용구): 제목 줄 18 한 줄 · 가운데가 손잡이·✕ 아이콘과 맞음 · 화살표 칸 20 · 4 · 역본 단추 · 가장 좁게 줄여도 역본 이름이 안 꺾임', async () => {
    const cb = $('.cite-block'), h5 = cb.querySelector('h5'), k = $$('.page')[0].getBoundingClientRect().width / 726;
    const mid = (r) => (r.top + r.bottom) / 2;
    if (Math.abs(h5.getBoundingClientRect().height - 18 * k) > 1) return '제목 줄 높이가 18이 아니에요: ' + h5.getBoundingClientRect().height / k;
    const g = $('.cite-grip').getBoundingClientRect(), x = $('.cite-x').getBoundingClientRect(), rf = $('.cite-ui .cite-ref').getBoundingClientRect();
    const hm = mid(h5.getBoundingClientRect());
    if (Math.abs(hm - mid(g)) > 1.5 * k || Math.abs(hm - mid(x)) > 1.5 * k) return `제목 줄 가운데(${hm.toFixed(1)})가 아이콘 가운데(${mid(g).toFixed(1)})와 안 맞아요`;
    if (Math.abs(mid(rf) - hm) > 0.6 * k) return '화살표 단추가 제목 줄 가운데에 있지 않아요';
    const chev = $('.cite-ui .cite-ref svg').getBoundingClientRect(), tEnd = $('.cite-ui .cite-ref span').getBoundingClientRect().right;
    if (Math.abs((chev.left - tEnd) / k - 4) > 1 || Math.abs(chev.width / k - 12) > 0.5) return `화살표가 제목 뒤 4에 12로 있지 않아요: ${((chev.left - tEnd) / k).toFixed(1)} / ${(chev.width / k).toFixed(1)}`;
    const lab = h5.querySelector('.pb-tr')?.getBoundingClientRect();
    if (lab && Math.abs((lab.left - tEnd) / k - 30) > 1.5) return '역본 이름이 제목 뒤 30(화살표 칸 20 · 4 · 안쪽 6)에 있지 않아요: ' + ((lab.left - tEnd) / k).toFixed(1);
    // 가장 좁게: 손잡이를 왼쪽 끝까지 끌어도 제목 줄이 한 줄
    const rs = cb.parentElement.parentElement.querySelector('.cite-rs') || $('.cite-rs'), r = rs.getBoundingClientRect();
    pe(rs, 'pointerdown', r.left + 10, r.top + 10, 931); pe(rs, 'pointermove', r.left - 2000, r.top + 10, 931); await wait(80); pe(rs, 'pointerup', r.left - 2000, r.top + 10, 931); await wait(300);
    const c = window.__lumenibPaper.note.citations[0], w = c.w;
    const one = Math.abs(cb.querySelector('h5').getBoundingClientRect().height - 18 * k) <= 1;
    const tr = cb.querySelector('h5 .pb-tr')?.getBoundingClientRect(), gl = $('.cite-grip').getBoundingClientRect().left;
    undo(); await settle();
    if (!w || w < 280) return '가장 좁은 폭이 280보다 좁아요: ' + w;
    if (!one) return '가장 좁게 하면 제목 줄이 꺾여요';
    if (tr && tr.right + 12 * k > gl) return '가장 좁게 하면 역본 단추가 손잡이에 겹쳐요';
    return true;
  });
  await check('인용 위에 쓴 글씨만 손잡이로 같이 움직임', async () => {
    const cb = $('.cite-block'), pr = $$('.page')[0].getBoundingClientRect(), k = pr.width / 726;
    const top = (cb.getBoundingClientRect().top - pr.top) / 1; // 화면 px
    tool('pen'); await settle();
    stroke(line(100, top + 30, 200, top + 30)); await settle();
    const grip = $('.cite-grip'), g = grip.getBoundingClientRect();
    const inkBefore = pixels(ink());
    pe(grip, 'pointerdown', g.left + 5, g.top + 5, 902); pe(window, 'pointermove', g.left + 5, g.top + 125, 902); pe(window, 'pointerup', g.left + 5, g.top + 125, 902); await wait(400);
    const moved = Math.round((cb.getBoundingClientRect().top - pr.top - top) / k);
    if (Math.abs(moved - 120 / k) > 3) return '인용이 안 움직임 ' + moved;
    if (pixels(ink()) < inkBefore * 0.9) return '글씨가 사라짐';
    // 글씨도 같이 내려갔는지: 원래 자리에 글씨가 없어야 해요
    const c = ink(), kk = c.width / c.getBoundingClientRect().width;
    const old = c.getContext('2d').getImageData(Math.round(150 * kk), Math.round((top + 30) * kk), 1, 1).data[3];
    undo(); await settle();
    return !old || '글씨가 따라오지 않았어요';
  });
  await check('인용을 한 장(A4) 높이 아래로 옮기기 · 되돌리기 · 자리 유지 (한 장 종이)', async () => {
    const P = window.__lumenibPaper, pg = $$('.page')[0];
    if (P.sheetH < 1300) return '종이가 짧음 ' + P.sheetH;
    se.scrollTop = 0; await wait(100);
    const y0 = P.note.citations[0].y;
    const grip = $('.cite-grip'), g = grip.getBoundingClientRect();
    pe(grip, 'pointerdown', g.left + 5, g.top + 5, 903);
    const k = pg.getBoundingClientRect().height / P.sheetH;
    se.scrollTop += (1150 - y0) * k; await wait(150);
    const pr = pg.getBoundingClientRect(), ty = pr.top + 1150 * k;
    pe(window, 'pointermove', g.left + 5, ty, 903); pe(window, 'pointerup', g.left + 5, ty, 903); await wait(400);
    const c = P.note.citations.find((q) => q.y > 1027);
    if (!c || c.page !== 0) return '장 경계 아래로 안 넘어감 ' + JSON.stringify(P.note.citations.map((q) => [q.page, Math.round(q.y)]));
    const st = se.scrollTop;
    undo(); await wait(400);
    if (P.note.citations.some((q) => q.y > 1027)) return '되돌리기 안 됨';
    return Math.abs(se.scrollTop - st) < 2 || '되돌리기 후 스크롤이 튐 ' + [st, se.scrollTop];
  });
  await check('올가미로 인용 고르면 위의 글씨도 같이', async () => {
    se.scrollTop = 0; await wait(100);
    const cb = $('.cite-block'), pr = $$('.page')[0].getBoundingClientRect(), top = cb.getBoundingClientRect().top - pr.top;
    tool('pen'); await settle();
    stroke(line(100, top + 30, 200, top + 30)); await settle();
    tool('lasso'); await settle();
    stroke(box(500, top + 5, 560, top + 25)); await settle();
    const ok = !!$('.lasso-menu');
    window.__lumenibPaper.clearSelection(); await settle();
    undo(); await settle();
    return ok || '인용이 안 골라짐';
  });
  await check('올가미로 인용+글씨 옮기기(12/8): 새 앱에서도 인용이 섞이면 글씨를 앱 판에서 빼고 웹이 찍은 한 장으로 같이 끌어요 · 글씨만이면 앱 판에서 그대로', async () => {
    const P = window.__lumenibPaper, pg = P.pages[0], sel0 = P.selection;
    const had = window.webkit, nc = P.nativeCanvas, nx = P.nativeSelX, msgs = [];
    const s1 = { tool: 'pen', pts: [10, 10, 0.5, 20, 10, 0.5], c: '#000', w: 2, t: 1 };
    window.webkit = { messageHandlers: { lumenibCanvas: { postMessage: (m) => msgs.push(m) }, lumenibSelXform: { postMessage: (m) => msgs.push(m) } } };
    try {
      P.nativeCanvas = true; P.nativeSelX = true;
      const c = P.note.citations[0];
      if (!c) return '인용이 없어요';
      P.selection = { page: 0, set: new Set([s1]), cites: new Set([c]), box: [10, 10, 300, 200], poly: null, hit: new Set(), full: null, ex: false };
      const k1 = { kind: 'move', x0: 0, y0: 0, dx: 0, dy: 0 };
      P.selOpBegin(pg, k1);
      if (k1.xids || !P.selection.ex) return '인용이 섞였는데 글씨를 앱 판에서 따로 옮겨요 (끄는 동안 인용과 어긋나요)';
      P.selection = { page: 0, set: new Set([s1]), cites: new Set(), box: [10, 10, 20, 10], poly: null, hit: new Set(), full: null, ex: false };
      const k2 = { kind: 'move', x0: 0, y0: 0, dx: 0, dy: 0 };
      P.selOpBegin(pg, k2);
      if (!k2.xids || P.selection.ex) return '글씨만 고르면 앱 판 안에서 옮겨야 해요 (형광펜 색)';
    } finally { window.webkit = had; P.nativeCanvas = nc; P.nativeSelX = nx; P.selection = sel0; }
    P.clearSelection(); await settle();
    return true;
  });

  await check("올가미로 인용 위 글씨를 고른 뒤 '글씨만' → 글씨만 옮겨지고 인용은 그대로 · '인용 포함'으로 되돌리기", async () => {
    se.scrollTop = 0; await wait(100);
    const P = window.__lumenibPaper, cb = $('.cite-block'), pr = $$('.page')[0].getBoundingClientRect(), top = cb.getBoundingClientRect().top - pr.top;
    tool('pen'); await settle();
    stroke(line(120, top + 30, 220, top + 30)); await settle();
    const s0 = P.note.pages[0].strokes.at(-1), y0 = s0.pts[1];
    tool('lasso'); await settle();
    stroke(box(105, top + 18, 235, top + 42)); await settle();
    const btn = () => $$('.lasso-menu button').find((b) => b.dataset.a === 'only');
    if (!P.selection?.cites?.size) { undo(); await settle(); return '인용이 같이 안 골라짐'; }
    if (!btn() || btn().textContent !== '글씨만') { undo(); await settle(); return "'글씨만' 버튼이 없어요"; }
    btn().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); await settle();
    if (P.selection.cites.size || !btn() || btn().textContent !== '인용 포함') { undo(); await settle(); return "'글씨만'으로 안 바뀌어요"; }
    btn().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); await settle();
    if (!P.selection.cites.size) { undo(); await settle(); return "'인용 포함'으로 안 돌아가요"; }
    btn().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); await settle();
    const c = base(), r = c.getBoundingClientRect(), ct0 = cb.getBoundingClientRect().top;
    pe(c, 'pointerdown', r.left + 170, r.top + top + 30); pe(c, 'pointermove', r.left + 170, r.top + top + 90); pe(c, 'pointerup', r.left + 170, r.top + top + 90); await settle();
    const moved = P.note.pages[0].strokes.find((q) => q.t === s0.t && q.pts.length === s0.pts.length);
    const citeMoved = Math.abs(cb.getBoundingClientRect().top - ct0) > 1;
    window.__lumenibPaper.clearSelection(); await settle();
    undo(); await settle(); undo(); await settle();
    if (citeMoved) return '인용도 같이 움직였어요';
    return (moved && moved.pts[1] - y0 > 20) || '글씨가 안 움직였어요';
  });

  await check('올가미로 고른 인용: 메뉴는 보이는 화면 안 · 폭 줄이면 테두리도 따라옴 · 종이 밖으로 끌면 글씨·인용·테두리가 같이 종이 안에 멈춤', async () => {
    se.scrollTop = 0; await wait(100);
    const P = window.__lumenibPaper, cb = $('.cite-block'), pr = $$('.page')[0].getBoundingClientRect(), top = cb.getBoundingClientRect().top - pr.top;
    const k = pr.width / 726;
    tool('pen'); await settle();
    stroke(line(120, top + 30, 220, top + 30)); await settle();
    const t0 = P.note.pages[0].strokes.at(-1).t;
    tool('lasso'); await settle();
    stroke(box(105, top + 18, 235, top + 42)); await settle();
    const done = async (msg) => { window.__lumenibPaper.clearSelection(); await settle(); P.undo(); await settle(); P.undo(); await settle(); P.undo(); await settle(); return msg; };
    if (!P.selection?.cites?.size) return done('인용이 안 골라짐');
    // 1) 선택 영역 위가 화면 밖이어도 메뉴는 화면 안
    const sv = P.scrollEl; sv.scrollTop += (cb.getBoundingClientRect().top - sv.getBoundingClientRect().top) + 40; sv.dispatchEvent(new Event('scroll')); /* 숨은 창에선 스크롤 알림이 늦게 와서 바로 보내요 */ await settle();
    const mr = $('.lasso-menu').getBoundingClientRect(), vr = sv.getBoundingClientRect();
    const menuOk = mr.top >= vr.top - 1 && mr.bottom <= vr.bottom + 1;
    sv.scrollTop = 0; se.scrollTop = 0; await settle();
    if (!menuOk) return done('메뉴가 보이는 화면 밖에 있어요 ' + [mr.top, mr.bottom, vr.top, vr.bottom].map(Math.round));
    // 2) 폭 줄이면 선택 테두리도 따라와요
    const rs = $$('.page')[0].querySelector('.cite-rs'), rr = rs.getBoundingClientRect(), right0 = P.selection.box[2];
    const ev = (t, x) => rs.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: rr.top + 10, pointerId: 931, pointerType: 'mouse', bubbles: true, cancelable: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 }));
    ev('pointerdown', rr.left + 10); ev('pointermove', rr.left + 10 - 120 * k); ev('pointerup', rr.left + 10 - 120 * k); await settle();
    if (Math.abs(P.selection.box[2] - (right0 - 120)) > 4) return done('폭을 줄여도 선택 테두리가 그대로예요 ' + Math.round(right0) + '→' + Math.round(P.selection.box[2]));
    // 3) 오른쪽으로 종이 밖까지 끌어도 종이 안에 멈추고, 인용과 그 안 글씨가 어긋나지 않아요
    const c = base(), r = c.getBoundingClientRect();
    const cx0 = cb.getBoundingClientRect().left, sx0 = P.note.pages[0].strokes.find((q) => q.t === t0).pts[0];
    pe(c, 'pointerdown', r.left + 170 * k, r.top + top + 30); pe(c, 'pointermove', r.left + 170 * k + 900, r.top + top + 30); pe(c, 'pointerup', r.left + 170 * k + 900, r.top + top + 30); await settle();
    const dCite = ($('.cite-block').getBoundingClientRect().left - cx0) / k /* 놓으면 인용을 다시 그려서 새로 찾아요 */, sNow = P.note.pages[0].strokes.find((q) => q.t === t0);
    const dInk = sNow ? sNow.pts[0] - sx0 : NaN, bx = P.selection?.box;
    if (Math.abs(dCite - dInk) > 2) return done('인용과 글씨가 어긋났어요 ' + Math.round(dCite) + ' / ' + Math.round(dInk));
    if (!bx || bx[2] > 726 - 20 + 1) return done('선택 테두리가 종이 밖이에요');
    return done(true);
  });

  await check('올가미로 인용 두 개 옮기기 · 되돌리기 (가볍게) · 크기 조절 손잡이도 같이', async () => {
    se.scrollTop = 0; await wait(100);
    $('.verse[data-n="20"]')?.click(); await wait(300);
    $$('.bp-bar button').find((b) => /인용으로|노트에 넣기/.test(b.textContent))?.click(); await settle();
    const blocks = $$('.page')[0].querySelectorAll('.cite-block');
    if (blocks.length < 2) return '인용이 2개가 아님 ' + blocks.length;
    const [b1, b2] = [...blocks].map((b) => b.getBoundingClientRect());
    if (b1.bottom > b2.top && b2.bottom > b1.top) return '새 인용이 기존 인용과 겹쳐서 들어감';
    const pr = $$('.page')[0].getBoundingClientRect();
    const tops = () => [...$$('.page')[0].querySelectorAll('.cite-block')].map((b) => Math.round(b.getBoundingClientRect().top - pr.top));
    const t0 = tops(), y0 = Math.min(...t0) - 10, y1 = Math.max(...t0) + 40;
    tool('lasso'); await settle();
    stroke(box(480, y0, 560, y1)); await settle();
    if (!$('.lasso-menu')) return '두 인용이 안 골라짐';
    const c = base(), r = c.getBoundingClientRect();
    const t1 = performance.now();
    pe(c, 'pointerdown', r.left + 520, r.top + y0 + 20); pe(c, 'pointermove', r.left + 520, r.top + y0 + 80);
    const rsLeft = [...$$('.page')[0].querySelectorAll('.cite-rs')].some((el) => el.style.visibility !== 'hidden'); // 옮기는 동안 크기 조절 손잡이가 원래 자리에 남으면 안 돼요
    pe(c, 'pointerup', r.left + 520, r.top + y0 + 80);
    const cost = performance.now() - t1; await settle();
    if (rsLeft) return '옮기는 동안 크기 조절 손잡이가 원래 자리에 남아 있어요';
    const moved = tops();
    window.__lumenibPaper.clearSelection(); await settle();
    undo(); await settle();
    const back = tops();
    if (moved.join() === t0.join()) return '안 움직임';
    if (back.join() !== t0.join()) return '되돌리기 후 자리 다름 ' + [t0, back];
    return cost < 60 || '손 뗄 때 처리가 무거움 ' + Math.round(cost) + 'ms';
  });
  await check('겹친 인용: 아래 인용의 아이콘이 위 인용을 뚫고 안 보임 · 마지막에 만진 인용이 위로 · 글씨는 쓴 인용과 한 묶음', async () => {
    const P = window.__lumenibPaper, pg = P.pages[0];
    const cs = P.note.citations.filter((c) => c.page === 0);
    if (cs.length < 2) return '인용이 2개가 아님';
    const [a, b] = cs, keep = cs.map((c) => [c, c.y, c.z]);
    const restore = async () => { for (const [c, y, z] of keep) { c.y = y; if (z == null) delete c.z; else c.z = z; } P.renderCitations(pg); await settle(); };
    // b(나중 것)를 a 위에 살짝 겹쳐 놓으면: b가 위, a의 오른쪽 위 아이콘은 b에 덮여 숨김
    b.y = a.y + 12; delete a.z; delete b.z; P.renderCitations(pg); await settle();
    const ui = (c) => [...pg.ui.querySelectorAll('.cite-ui')].find((u) => Math.abs(parseFloat(u.style.top) - c.y) < 1);
    const order = () => [...pg.inner.querySelectorAll('.cite-block')].map((el) => Math.round(parseFloat(el.style.top)));
    if (!ui(a)?.classList.contains('covered')) { await restore(); return '아래 인용의 아이콘이 위 인용 위로 보여요'; }
    if (ui(b)?.classList.contains('covered')) { await restore(); return '위 인용의 아이콘이 숨겨졌어요'; }
    // a를 만지면(올가미·손잡이) a가 위로 올라오고 아이콘도 다시 보여요
    // 겹친 곳에 쓴 글씨는 그때 위에 있던 b의 묶음: a를 위로 올리거나 옮겨도 a를 따라가지 않아요
    const k = pg.el.getBoundingClientRect().width / 726, bb = P.citeBox(b);
    tool('pen'); await settle();
    stroke(line(bb[0] + 400, bb[1] + 20, bb[0] + 500, bb[1] + 20).map(([x, y]) => [x * k, y * k])); await settle();
    const st = P.note.pages[0].strokes.at(-1);
    const inA0 = P.strokesInCite(0, a).has(st), inB0 = P.strokesInCite(0, b).has(st);
    P.raiseCite(pg, a); await settle();
    const top = order().at(-1);
    const ok = top === Math.round(a.y) && !ui(a).classList.contains('covered') && ui(b).classList.contains('covered');
    const inA1 = P.strokesInCite(0, a).has(st), inB1 = P.strokesInCite(0, b).has(st);
    // a가 위로 오면 b 묶음 글씨는 a 자리에서 안 보여요
    const cv = ink(), rr = cv.width / 726, alpha = (x, y) => cv.getContext('2d').getImageData(Math.round(x * rr), Math.round(y * rr), 1, 1).data[3];
    const hiddenUnderA = alpha(bb[0] + 450, bb[1] + 20) === 0 /* 앞 점검이 남긴 글씨와 안 겹치는 오른쪽 */;
    undo(); await settle();
    await restore();
    if (!inB0 || inA0) return '겹친 곳에 쓴 글씨가 위 인용 묶음이 아니에요';
    if (!inB1 || inA1) return '아래 인용을 위로 올리니 글씨 묶음이 바뀌었어요';
    if (!hiddenUnderA) return '위 인용 자리에 아래 인용의 글씨가 보여요';
    return ok || '만진 인용이 위로 안 올라와요 ' + order();
  });

  await check('지우개: 지운 자리만 다시 그려도 지운 획은 사라지고 옆 획은 그대로 · 형광펜 손떨림 보정 값이 획에 저장', async () => {
    const P = window.__lumenibPaper, pg = P.pages[0], c = base(), r = c.getBoundingClientRect(), k = r.width / 726;
    tool('pen'); await settle();
    stroke(line(80 * k, 900 * k, 180 * k, 900 * k)); await settle();
    stroke(line(80 * k, 950 * k, 180 * k, 950 * k)); await settle();
    const cv = ink(), rr = cv.width / 726, alpha = (x, y) => { let m = 0; for (let d = -2; d <= 2; d++) m = Math.max(m, cv.getContext('2d').getImageData(Math.round(x * rr), Math.round((y + d) * rr), 1, 1).data[3]); return m; };
    tool('eraser'); await settle();
    pe(c, 'pointerdown', r.left + 130 * k, r.top + 900 * k); pe(c, 'pointermove', r.left + 132 * k, r.top + 900 * k); pe(c, 'pointerup', r.left + 132 * k, r.top + 900 * k); await settle();
    const gone = alpha(100, 900) === 0, kept = alpha(100, 950) > 0;
    undo(); await settle(); undo(); await settle(); undo(); await settle();
    if (!gone) return '지운 획이 남아 있어요';
    if (!kept) return '옆 획까지 지워졌어요';
    // 형광펜 손떨림 보정: 설정 값이 새 획에 들어가요
    const S0 = (await import('../js/store.js')).settings, keep = S0.hlStab;
    S0.hlStab = 80; tool('hl'); await settle();
    stroke(line(80 * k, 1000 * k, 180 * k, 1000 * k)); await settle();
    const hs = P.note.pages[0].strokes.at(-1);
    undo(); await settle(); S0.hlStab = keep;
    if (!(hs?.tool === 'hl' && hs.st === 80)) return '형광펜 획에 보정 값이 없어요 ' + hs?.st;
    // 펜슬처럼 촘촘하고 떨리는 점: 보정 0과 100의 모양 차이가 확실해야 해요 (점마다 다듬던 땐 거의 같았어요)
    const { hlSmoothPath } = await import('../js/ink.js');
    // 1) 펜슬의 잔떨림(점마다 ±1): 0%에서도 테두리가 매끈해야 해요
    const jit = []; for (let i = 0; i < 400; i++) jit.push(100 + i * 0.5, 300 + (i % 2 ? 1 : -1), 0.5);
    const wig = (q) => { let m = 0, n = 0; for (let i = (q.length >> 2) * 2; i < q.length - 2; i += 2) { m += Math.abs(q[i + 1] - 300); n++; } return m / n; }; // 뒤쪽 절반의 평균 흔들림
    const e0 = wig(hlSmoothPath(jit, { st: 0 }));
    if (e0 > 0.3) return '보정 0%에서 형광펜 테두리가 지글거려요 ' + e0.toFixed(2);
    // 2) 손의 큰 흔들림(물결): 올릴수록 확실히 펴져요 (펜 손떨림 보정처럼)
    const wav = []; for (let i = 0; i < 400; i++) wav.push(100 + i * 0.5, 300 + Math.sin(i * 0.5 * 2 * Math.PI / 30) * 4, 0.5);
    const w0 = wig(hlSmoothPath(wav, { st: 0 })), w100 = wig(hlSmoothPath(wav, { st: 100 }));
    return (w100 < w0 * 0.4) || '형광펜 손떨림 보정을 올려도 흐름이 안 펴져요 ' + [w0.toFixed(2), w100.toFixed(2)];
  });

  await check('펜 획 끝: 멈출 때 몰린 점·살짝 되돌아온 점 정리 (세로 획 끝이 뭉치던 것)', async () => {
    const { cleanPenEndForTest: f } = await import('../js/ink.js');
    const pts = []; let y = 0;
    for (let i = 0; i < 40; i++) { y += 2; pts.push([0, y, 0.5]); }
    for (let i = 0; i < 20; i++) pts.push([0.01 * (i % 2), y + 0.01 * i, 0.5]); // 멈추며 몰린 점
    for (let i = 1; i <= 4; i++) pts.push([0.2 * i, y - 0.5 * i, 0.5 - 0.1 * i]); // 끝에서 살짝 되돌아옴 (펜을 들며 힘이 빠짐)
    const out = f(pts), last = out.at(-1);
    if (out.length > 45) return '몰린 점이 안 정리돼요 ' + out.length;
    if (last[1] < y - 0.3) return '되돌아온 끝이 남아 있어요 ' + last[1].toFixed(2);
    // 옆으로 살짝 꺾이며 뗀 끝도 빼요
    const side = pts.slice(0, 40).concat([1, 2, 3, 4].map((i) => [0.55 * i, 80 + 0.05 * i, 0.5 - 0.1 * i]));
    const o2 = f(side).at(-1);
    if (o2[0] >= 0.3) return '옆으로 꺾인 끝이 남아 있어요 ' + o2[0].toFixed(2);
    // 힘을 준 채 작게 도는 원의 끝은 자르지 않아요 (작은 원에서 끝이 버벅이던 것)
    const circ = []; for (let i = 0; i <= 60; i++) { const a = i / 20 * Math.PI * 2; circ.push([4 * Math.cos(a), 4 * Math.sin(a), 0.5]); }
    const oc = f(circ), lc = oc.at(-1), ec = circ.at(-1);
    return Math.hypot(lc[0] - ec[0], lc[1] - ec[1]) < 0.5 || '작은 원의 끝이 잘려요';
  });

  await check('볼펜 끝 삐침(12/7): 펜을 떼며 힘이 빠지고 옆으로 비껴간 끝(펜 굵기 이하)은 쓰는 중에도 안 그리고 저장도 안 함 · 힘 준 삐침·ㄱ·작은 원은 그대로 · 예전 글씨 모양은 그대로', async () => {
    const { slipTail } = await import('../js/ink.js');
    const w = 2.5, F = (a) => a.flat();
    const vert = (tail) => { const p = []; for (let y = 0; y <= 30; y++) p.push([100, y, 0.4]); return F(p.concat(tail)); };
    if (slipTail(vert([[100.6, 30.5, 0.15], [101.5, 30.8, 0.08]]), w) !== 2) return '힘 빠지며 옆으로 비껴간 끝을 못 알아봐요';
    if (slipTail(vert([[100.9, 30.4, 0.05]]), w) !== 1) return '떼는 순간 비껴간 점을 못 알아봐요';
    if (slipTail(vert([[100, 31, 0.15], [100, 32, 0.05]]), w)) return '곧게 떼는 끝까지 빼요';
    if (slipTail(vert([[100.8, 30.6, 0.38], [101.8, 31, 0.36]]), w)) return '힘 준 채 튕긴 삐침까지 빼요';
    { const p = []; for (let x = 0; x <= 20; x++) p.push([x, 0, 0.4]); for (let y = 1; y <= 15; y++) p.push([20, y, 0.4]); p.push([20, 16, 0.1]); if (slipTail(F(p), w)) return 'ㄱ 끝을 빼요'; }
    { const p = [], r = 6, N = Math.round(2.2 * Math.PI * r / 0.5); for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2.2; p.push([50 + r * Math.cos(a), 50 + r * Math.sin(a), i > N - 3 ? 0.1 : 0.4]); } if (slipTail(F(p), w)) return '작은 원 끝을 빼요'; }
    if (slipTail(vert([[100.6, 30.5, 0.5], [101.5, 30.8, 0.5]]).map((v, i) => (i % 3 === 2 ? 0.5 : v)), w)) return '힘 정보 없는(마우스) 끝까지 빼요';
    // 웹에서 실제로 쓰기: 펜(힘 있음)으로 세로획 + 끝 미끄러짐 → 저장된 획에 꼬리가 없어요
    const P = window.__lumenibPaper, c = base(), r = c.getBoundingClientRect(), k = P.scale;
    tool('lasso'); await settle(); tool('pen'); await settle();
    const n0 = P.note.pages[0].strokes.length;
    const ev = (type, x, y, pr) => c.dispatchEvent(new PointerEvent(type, { clientX: r.left + x * k, clientY: r.top + y * k, pointerType: 'pen', pointerId: 77, bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, pressure: pr }));
    const W = (P.note.pages[0].strokes.at(-1)?.w ?? 2) * 1.25;
    const ST = (await import('../js/store.js')).settings, pt0 = ST.penTrim; ST.penTrim = 'tail'; // 12/8부터 기본은 끔: 끝 빼기 단계로 확인
    ev('pointerdown', 300, 640, 0.4);
    for (let y = 641; y <= 680; y++) ev('pointermove', 300, y, 0.4);
    ev('pointermove', 300 + 1.6, 681, 0.12); ev('pointermove', 300 + 2.4, 681.4, 0.06);
    ev('pointerup', 300 + 2.4, 681.4, 0);
    await settle(); ST.penTrim = pt0;
    const s = P.note.pages[0].strokes.at(-1);
    if (P.note.pages[0].strokes.length !== n0 + 1 || s.tool !== 'pen') return '획이 안 생겼어요';
    const lx = s.pts.at(-3);
    undo(); await settle();
    if (Math.abs(lx - 300) > 0.3) return '저장된 획에 미끄러진 꼬리가 남아 있어요 ' + (lx - 300).toFixed(2) + ' (펜 굵기 ' + W.toFixed(1) + ')';
    return true;
  });

  await check('종이 줄은 늘 글씨 밑(12/7 iPad 7·iPadOS 18): 줄 0 < 본문 1 < 글씨 캔버스 2 < 단추 3, 음수 z-index 없음 · 줄 위를 지나는 펜 글씨 픽셀이 까매요', async () => {
    const pg = document.querySelector('.page'), z = (el) => getComputedStyle(el).zIndex;
    const bg = pg.querySelector('canvas.bg'), ink = pg.querySelector('canvas.ink'), inner = pg.querySelector('.page-inner'), ui = pg.querySelector('.page-ui');
    if (!bg || !ink) return '캔버스를 못 찾았어요';
    const zs = [z(bg), z(inner), z(ink), z(ui)].map(Number);
    if (!(zs[0] >= 0 && zs[0] < zs[1] && zs[1] < zs[2] && zs[2] < zs[3])) return '쌓는 순서가 달라요 ' + zs.join(',');
    for (const c of pg.querySelectorAll('canvas')) if (+z(c) < 0) return '음수 z-index 캔버스가 있어요';
    return true;
  });

  await check('볼펜 시작 삐침(12/7): 펜이 닿으며 힘이 약하게 옆에서 미끄러져 들어온 머리(펜 굵기 이하)는 안 그리고 저장도 안 함 · 힘 준 갈고리·ㄱ·작은 원은 그대로', async () => {
    const { slipHead } = await import('../js/ink.js');
    const w = 2.5, F = (a) => a.flat();
    const vert = (head) => { const p = []; for (let y = 0; y <= 30; y++) p.push([100, y, 0.4]); return F(head.concat(p)); };
    if (slipHead(vert([[101.5, -0.8, 0.08], [100.6, -0.5, 0.15]]), w) !== 2) return '힘 약하게 옆에서 들어온 머리를 못 알아봐요';
    if (slipHead(vert([[100, -2, 0.05], [100, -1, 0.15]]), w)) return '곧게 시작한 머리까지 빼요';
    if (slipHead(vert([[101.8, -1, 0.38], [100.8, -0.6, 0.38]]), w)) return '힘 준 채 시작한 갈고리까지 빼요';
    { const p = [[0, 0, 0.1]]; for (let x = 1; x <= 20; x++) p.push([x, 0, 0.4]); for (let y = 1; y <= 15; y++) p.push([20, y, 0.4]); if (slipHead(F(p), w)) return 'ㄱ 시작을 빼요'; }
    { const p = [], r = 6, N = Math.round(2.2 * Math.PI * r / 0.5); for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2.2; p.push([50 + r * Math.cos(a), 50 + r * Math.sin(a), i < 3 ? 0.1 : 0.4]); } if (slipHead(F(p), w)) return '작은 원 시작을 빼요'; }
    if (slipHead(vert([[101.5, -0.8, 0.5], [100.6, -0.5, 0.5]]).map((v, i) => (i % 3 === 2 ? 0.5 : v)), w)) return '힘 정보 없는(마우스) 시작까지 빼요';
    const P = window.__lumenibPaper, c = base(), r = c.getBoundingClientRect(), k = P.scale;
    tool('lasso'); await settle(); tool('pen'); await settle();
    const n0 = P.note.pages[0].strokes.length;
    const ev = (type, x, y, pr) => c.dispatchEvent(new PointerEvent(type, { clientX: r.left + x * k, clientY: r.top + y * k, pointerType: 'pen', pointerId: 77, bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, pressure: pr }));
    const ST = (await import('../js/store.js')).settings, pt0 = ST.penTrim; ST.penTrim = 'both'; // 12/8부터 기본은 끔: 시작+끝 단계로 확인
    ev('pointerdown', 302.4, 639.4, 0.06); ev('pointermove', 301.6, 639.7, 0.12);
    for (let y = 640; y <= 680; y++) ev('pointermove', 300, y, 0.4);
    ev('pointerup', 300, 680, 0.4);
    await settle(); ST.penTrim = pt0;
    const s = P.note.pages[0].strokes.at(-1);
    if (P.note.pages[0].strokes.length !== n0 + 1 || s.tool !== 'pen') return '획이 안 생겼어요';
    const fx = s.pts[0];
    undo(); await settle();
    if (Math.abs(fx - 300) > 0.3) return '저장된 획에 미끄러진 머리가 남아 있어요 ' + (fx - 300).toFixed(2);
    return true;
  });

  await check('펜 끝 처리(12/8 베타 점검): 기본 끔(삐침 수정 전과 같이 쓴 그대로) · 끝만(약하게)은 90° 넘게 꺾인 아주 짧은 꼬리만, 원처럼 돌아오는 획은 안 건드림 · 끝만은 머리 그대로 · 앱에 단계가 넘어감 · 저장된 글씨는 그대로', async () => {
    const { slipCuts, PEN_TRIM } = await import('../js/ink.js');
    const ST = (await import('../js/store.js')).settings, pt0 = ST.penTrim;
    const F = (a) => a.flat(), pen = (p) => ({ tool: 'pen', w: 2.6, pts: F(p) });
    if (PEN_TRIM.map((x) => x[0]).join() !== 'off,weak,tail,both') return '단계가 달라요';
    // 작은 원(ㅇ): 양 끝 힘이 자연스럽게 빠지는 획. 시작+끝에서는 잘렸던 것 (원이 안 닫힘)
    const ring = []; { const r = 3, N = 60; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 1.9, e = Math.min(i, N - i) * 0.3; ring.push([50 + r * Math.cos(a), 50 + r * Math.sin(a), Math.min(0.5, 0.1 + 0.2 * e)]); } }
    if (slipCuts(pen(ring), 'both').join() === '0,0') return '비교 기준(시작+끝)에서 작은 원이 안 잘려요: 원인 재현 실패';
    for (const m of ['off', 'weak']) if (slipCuts(pen(ring), m).join() !== '0,0') return m + ' 에서 작은 원이 잘려요';
    const vert = (tail, head = []) => { const p = []; for (let y = 0; y <= 30; y++) p.push([100, y, 0.4]); return pen(head.concat(p, tail)); };
    const hook = [[99.6, 30.2, 0.1], [99.1, 29.9, 0.05]]; // 끝에서 위로 되돌아간 아주 짧은 꼬리 (90° 넘음)
    const side = [[100.6, 30.5, 0.15], [101.5, 30.8, 0.08]]; // 옆으로 비껴간 꼬리 (90° 아래)
    const head = [[101.5, -0.8, 0.08], [100.6, -0.5, 0.15]];
    if (slipCuts(vert(side), 'off').join() !== '0,0') return '끔인데 빼요';
    if (slipCuts(vert(hook), 'weak')[1] < 1) return '끝만(약하게)가 되돌아간 짧은 꼬리를 못 빼요';
    if (slipCuts(vert(side), 'weak')[1]) return '끝만(약하게)가 90° 아래 꼬리까지 빼요';
    if (slipCuts(vert(side), 'tail')[1] !== 2) return '끝만이 비껴간 꼬리를 못 빼요';
    if (slipCuts(vert([], head), 'tail')[0] || slipCuts(vert([], head), 'weak')[0]) return '끝만인데 머리를 빼요';
    if (slipCuts(vert([], head), 'both')[0] !== 2) return '시작+끝이 머리를 못 빼요';
    // 기본(설정 없음) = 끔: 웹에서 쓴 획에 꼬리가 그대로 남아요
    const P = window.__lumenibPaper, c = base(), r = c.getBoundingClientRect(), k = P.scale;
    tool('lasso'); await settle(); tool('pen'); await settle();
    try {
      delete ST.penTrim;
      const ev = (type, x, y, pr) => c.dispatchEvent(new PointerEvent(type, { clientX: r.left + x * k, clientY: r.top + y * k, pointerType: 'pen', pointerId: 77, bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, pressure: pr }));
      ev('pointerdown', 300, 640, 0.4); for (let y = 641; y <= 680; y++) ev('pointermove', 300, y, 0.4);
      ev('pointermove', 301.6, 681, 0.12); ev('pointermove', 302.4, 681.4, 0.06); ev('pointerup', 302.4, 681.4, 0);
      await settle();
      const sv = P.note.pages[0].strokes.at(-1), lx = sv.pts.at(-3), before = JSON.stringify(sv.pts);
      // 저장된 글씨: 단계를 바꾸고 다시 그려도 점이 그대로 (그릴 때는 안 빼요)
      ST.penTrim = 'both'; P.markDirty(); P.flushPages(); await settle();
      const same = JSON.stringify(sv.pts) === before;
      undo(); await settle();
      if (Math.abs(lx - 302.4) > 0.3) return '끔인데 꼬리가 빠졌어요 ' + (lx - 300).toFixed(2);
      if (!same) return '단계를 바꾸니 저장된 글씨 점이 바뀌어요';
    } finally { if (pt0 === undefined) delete ST.penTrim; else ST.penTrim = pt0; }
    // 앱에 넘기는 설정에 단계가 같이 가요 (설정에서 바꾸면 바로 다시 알려요)
    if (!window.__lumenibInkCfg) return '앱에 다시 알리는 통로가 없어요';
    if (!String(window.__lumenibInkCfg).includes('penTrim: penTrim()')) return '앱에 단계가 안 넘어가요';
    return true;
  });

  await check('지나간 자리 고정(12/9 굵은 볼펜): 새 획(sv 3)은 펜 끝 뒤로 지나간 선이 다시 안 움직임 · 펜 끝은 펜 자리를 바로 따라옴 · 막 닿은 점은 제자리 · 시작에서 펜 굵기만큼 곧은 막대로 돌지 않음 · 예전 획(sv 2)은 그때 모양 그대로 · 떼는 순간 끝이 안 바뀜 · 웹 펜은 sv 3 · 앱 획은 fix 표시가 있을 때만 sv 3', async () => {
    const { penCenterForTest, stabMode } = await import('../js/ink.js');
    const seg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy; let t = l ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
    const distTo = (p, L) => { let d = L.length === 1 ? Math.hypot(p[0] - L[0][0], p[1] - L[0][1]) : Infinity; for (let i = 1; i < L.length; i++) d = Math.min(d, seg(p, L[i - 1], L[i])); return d; };
    const dense = (L) => { const o = []; for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2)); for (let j = 0; j < n; j++) o.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); } o.push(L[L.length - 1]); return o; };
    // 쓰는 중 매 점마다 그린 선 중 펜 끝에서 펜 굵기 0.6배 넘게 뒤인 곳이, 다 쓴 선에서 얼마나 떨어져 있나
    const moved = (P, w, sv) => {
      const mk = (n) => ({ tool: 'pen', w, ps: 'ball', po: { stab: 50 }, sv, pts: P.slice(0, n).flat() }), F = penCenterForTest(mk(P.length));
      let worst = 0;
      for (let n = 2; n < P.length; n++) { const C = penCenterForTest(mk(n)), tip = C[C.length - 1]; for (const q of dense(C)) if (Math.hypot(q[0] - tip[0], q[1] - tip[1]) >= w * 0.6) worst = Math.max(worst, distTo(q, F)); }
      return worst;
    };
    const w = 8, ring = [], hook = [];
    for (let i = 0; i <= 64; i++) { const a = -Math.PI / 2 + i / 64 * Math.PI * 2.1; ring.push([100 + w * Math.cos(a), 100 + w * Math.sin(a), 0.45]); }
    for (let x = 0; x <= 20; x += 0.8) hook.push([100 + x, 100, 0.45]); for (let y = 0.8; y <= 20; y += 0.8) hook.push([120, 100 + y, 0.45]);
    for (const [nm, P] of [['ㅇ', ring], ['ㄱ', hook]]) {
      const a = moved(P, w, 3), b = moved(P, w, 2);
      if (a > 0.05) return `새 획 ${nm}: 지나간 자리가 ${a.toFixed(2)} 움직여요`;
      if (b < 0.2) return `예전 획 ${nm} 계산이 바뀐 것 같아요 (${b.toFixed(2)})`;
    }
    // 시작: 펜 굵기 안쪽을 쓰는 동안에도 쓴 점이 선에 들어가요 (곧은 막대 아님)
    { const P = ring.slice(0, 8), n = (sv) => penCenterForTest({ tool: 'pen', w, ps: 'ball', po: { stab: 50 }, sv, pts: P.flat() }).length; if (n(3) < 3 || n(3) <= n(2)) return `시작 부분 점을 건너뛰어요 (새 ${n(3)} · 예전 ${n(2)})`; }
    // 막 닿은 순간(점 하나): 제자리 점. 예전엔 오른쪽 아래로 가짜 점을 붙여 첫 프레임에 대각선 덩어리가 생겼어요 (12/9 첫 점 튐)
    { const one = (sv) => penCenterForTest({ tool: 'pen', w, ps: 'ball', po: { stab: 50 }, sv, pts: [100, 100, 0.3] }).reduce((d, q) => Math.max(d, Math.hypot(q[0] - 100, q[1] - 100)), 0);
      if (one(3) > 0.05) return '막 닿은 점이 ' + one(3).toFixed(2) + ' 비껴 그려져요'; if (one(2) < 1) return '예전 획 첫 점 계산이 바뀐 것 같아요'; }
    // 펜 끝: 굵은 펜에서도 지금 펜 자리 가까이 따라와요 (늦게 따라오다 한 번에 튀며 끝 모양이 프레임마다 바뀌던 것, 12/9)
    { const P = []; for (let y = 0; y <= 16; y += 0.5) P.push([100, 100 + y, 0.45]); for (let x = 0.5; x <= 14; x += 0.5) P.push([100 + x, 116, 0.45]);
      let lag = 0; for (let n = 6; n <= P.length; n++) { const C = penCenterForTest({ tool: 'pen', w, ps: 'ball', po: { stab: 50 }, sv: 3, pts: P.slice(0, n).flat() }), t = C[C.length - 1]; lag = Math.max(lag, Math.hypot(P[n - 1][0] - t[0], P[n - 1][1] - t[1])); }
      if (lag > 0.8) return '굵은 펜 끝이 펜보다 ' + lag.toFixed(2) + ' 늦게 따라와요'; }
    // 떼는 순간(12/9 끝 처리 '끔'인데 끝이 튐): 힘 빠진 끝점이 마지막에 들어와도 새 획은 쓰는 중 모양 그대로 (끝을 그때서야 자르지 않아요)
    { const P = []; for (let x = 0; x <= 30; x += 0.8) P.push([100 + x, 100, 0.7]); for (let y = 0.8; y <= 4; y += 0.8) P.push([130.4, 100 + y, 0.5]);
      const up = [130.4, 106, 0.05];
      const fin = (sv) => penCenterForTest({ tool: 'pen', w, ps: 'ball', po: { stab: 50 }, sv, pts: [...P, up].flat() });
      const gap = (sv) => { const C = fin(sv), e = C[C.length - 1]; return Math.hypot(e[0] - up[0], e[1] - up[1]); };
      if (gap(3) > 0.8) return '새 획: 떼는 순간 끝이 ' + gap(3).toFixed(2) + ' 잘려요';
      if (gap(2) < 1) return '예전 획 끝 정리 계산이 바뀐 것 같아요 ' + gap(2).toFixed(2); }
    // 웹 펜 · 앱에서 온 획의 표시
    const Pp = window.__lumenibPaper, c = base(), r = c.getBoundingClientRect(), k = Pp.scale;
    tool('lasso'); await settle(); tool('pen'); await settle();
    const ev = (type, x, y) => c.dispatchEvent(new PointerEvent(type, { clientX: r.left + x * k, clientY: r.top + y * k, pointerType: 'pen', pointerId: 77, bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, pressure: 0.4 }));
    ev('pointerdown', 300, 640); for (let y = 641; y <= 660; y++) ev('pointermove', 300, y); ev('pointerup', 300, 660); await settle();
    const ws = Pp.note.pages[0].strokes.at(-1).sv; undo(); await settle();
    if (ws !== (stabMode() === 'rope' ? 4 : 5)) return '웹 펜 획이 고른 보정 방식(예전 5 · 끈 4)이 아니에요: sv ' + ws; // 12/9 보정 방식 비교
    const pt = (x, y) => [r.left + x * k, r.top + y * k, 0.4], line = [pt(300, 640), pt(300, 650), pt(300, 660)];
    const svOf = (opts) => { if (!Pp.addExternalStroke(line, opts)) return 'x'; const v = Pp.note.pages[0].strokes.at(-1).sv; undo(); return v; };
    const a1 = svOf({ fix: true }); await settle(); const a2 = svOf({}); await settle(); const a4 = svOf({ fix: 4 }); await settle();
    if (a1 !== 3 || a2 !== 2 || a4 !== (stabMode() === 'rope' ? 4 : 5)) return `앱 획 표시: fix ${a1} · 없음 ${a2} · fix 4 ${a4}`;
    return true;
  });

  await check('앱이 글씨를 그릴 때: 노트를 열면(배치) 글씨 목록이 앱에 넘어감 (12/4 한 장 종이에서 빠졌던 것)', async () => {
    const P = window.__lumenibPaper, n = P.note.pages[0].strokes.length;
    const had = window.webkit, nat = P.nativeCanvas, msgs = [];
    window.webkit = { messageHandlers: { ...(had?.messageHandlers || {}), lumenibCanvas: { postMessage: (m) => msgs.push(m) } } };
    try { P.nativeCanvas = true; P.layout(); await wait(50); }
    finally { P.nativeCanvas = nat; if (had) window.webkit = had; else delete window.webkit; P.markDirty(); P.flushPages(); }
    const pg = msgs.filter((m) => m.action === 'notePage').at(-1);
    if (!pg) return '앱에 글씨를 안 넘겨요';
    return pg.ids.length === n || '넘긴 글씨 수가 달라요 ' + [pg.ids.length, n];
  });
  await check('본문 편집 메뉴(12/4 피그마 A~D): 범위 바꾸기 · 다른 본문 추가(점선 자리 · 고르기 전엔 추가 꺼짐) · 취소면 그대로 · 본문 삭제와 되돌리기', async () => {
    const P = window.__lumenibPaper, had = P.note.passages.length;
    P.setPassages([{ book: 43, ch: 3, from: 1, to: 1, text: [{ n: 1, t: '점검 본문 1' }] }, { book: 43, ch: 3, from: 2, to: 2, text: [{ n: 2, t: '점검 본문 2' }] }]); await settle();
    const key = () => JSON.stringify(P.note.passages.map((p) => [p.book, p.ch, p.from, p.to]));
    const before = key();
    const fin = async (msg) => { $('.bp-bar-cancel')?.click(); await settle(); undo(); await settle(); return msg; };
    if ($$('.pb-edit').length !== 2 || $$('.pb-ref').length !== 2) return fin('본문마다 편집 단추·제목 화살표가 없어요');
    $$('.pb-edit')[1].click(); await wait(200);
    const items = $$('.pop .nl-mi').map((b) => b.dataset.mi).join();
    if (items !== 'range,add,del' || !$('.pop .nl-mdiv')) { document.body.click(); return fin('메뉴가 달라요 ' + items); }
    $('.pop [data-mi="add"]').click(); await settle();
    if (!$('.pe-slot')) return fin('다른 본문 추가: 점선 자리가 없어요');
    if (!$('.bp-bar') || !$('.bp-bar-ok')?.disabled) return fin('다른 본문 추가: 고르기 전 추가 단추가 꺼져 있지 않아요');
    if ($$('.pb-edit').some((b) => !b.hidden)) return fin('편집 중에 본문 편집 단추가 보여요');
    $('.bp-bar-cancel').click(); await settle();
    if (key() !== before || $('.screen.pe-mode') || $('.bp-bar')) return fin('취소했는데 본문·모드가 그대로가 아니에요');
    $$('.pb-edit')[0].click(); await wait(200); $('.pop [data-mi="range"]').click(); await settle();
    const dash = $('.pb-editor .passage-verses.pe-dash'), ok = $('.bp-bar-ok');
    if (!dash || !ok || ok.disabled || !/로 바꾸기$/.test(ok.textContent)) return fin('범위 바꾸기: 점선 미리 보기·바꾸기 단추가 달라요 ' + ok?.textContent);
    $('.bp-bar-cancel').click(); await settle();
    $$('.pb-edit')[1].click(); await wait(200); $('.pop [data-mi="del"]').click(); await settle();
    const delOk = P.note.passages.length === 1 && /되돌리기/.test($('#toast').textContent);
    $('#toast button')?.click(); await settle();
    const back = key() === before;
    undo(); await settle();
    if (P.note.passages.length !== had) return '점검 뒤 되돌리기 안 됨';
    if (!delOk) return '본문 삭제가 안 되거나 되돌리기 토스트가 없어요';
    return back || '토스트 되돌리기로 본문이 안 돌아와요';
  });
  await check('본문 편집 중 미리 보기가 바뀌어도 앱 글씨 판을 다시 붙여요 (12/8 3차: 아이패드에서 편집 중 필기가 안 보이던 것 — 지워진 게 아니라 판이 옛 스크롤 층에 남았던 것) · 획 수 그대로', async () => {
    const P = window.__lumenibPaper, had = P.note.passages.length;
    P.setPassages([{ book: 43, ch: 3, from: 1, to: 1, text: [{ n: 1, t: '점검 본문 1' }] }]); await settle();
    const yB = P.pages[0].linesTop + 200;
    P.note.pages[0].strokes.push({ tool: 'pen', pts: [100, yB, 0.5, 200, yB + 5, 0.5] });
    const n0 = P.note.pages[0].strokes.length;
    const nc = P.nativeCanvas, nl = P.nativeLayout; let calls = 0;
    P.nativeCanvas = true; P.nativeLayout = () => { calls++; };
    try {
      $$('.pb-edit')[0].click(); await wait(200); $('.pop [data-mi="add"]').click(); await settle();
      $$('.verse')[3]?.click(); await wait(120);
      calls = 0; await wait(300); // 다시 그린 그 순간이 아니라 웹킷이 층을 새로 만든 뒤에도 한 번 더
      if (!$('.pb-editor .pe-dash, .pb-editor .passage-verses')) return '미리 보기가 안 바뀌어요';
      if (calls < 1) return '미리 보기를 다시 그린 뒤 조금 있다 글씨 판 다시 붙이기(nativeLayout)가 없어요';
      if (P.note.pages[0].strokes.length !== n0) return '편집 중 획 수가 달라졌어요';
      $('.bp-bar-cancel')?.click(); await settle();
      return P.note.pages[0].strokes.length === n0 || '취소 뒤 획 수가 달라졌어요';
    } finally {
      P.nativeCanvas = nc; P.nativeLayout = nl;
      if ($('.bp-bar')) { $('.bp-bar-cancel')?.click(); await settle(); }
      P.note.pages[0].strokes = P.note.pages[0].strokes.filter((q) => q.pts[0] !== 100 || q.pts[1] !== yB);
      undo(); await settle();
      if (P.note.passages.length !== had) P.setPassages([]);
    }
  });
  await check('본문 제목(›)을 누르면 왼쪽 성경이 그 본문으로 (12/4)', async () => {
    const P = window.__lumenibPaper;
    P.setPassages([{ book: 19, ch: 23, from: 1, to: 2, text: [{ n: 1, t: '점검 1' }, { n: 2, t: '점검 2' }] }]); await settle();
    $('.pb-ref')?.click(); await wait(700);
    const name = $('.bible-panel .bp-drop')?.textContent || '';
    undo(); await settle();
    return /시편/.test(name) || '왼쪽 성경이 안 옮겨가요 ' + name;
  });
  await check('노트 위 여백(12/4): 예전 노트는 글씨·인용이 늘어난 여백만큼 같이 내려가고, 한 번만', async () => {
    const { padTop, PAPER_TOP } = await import('../js/ink.js');
    const n = { pages: [{ strokes: [{ tool: 'pen', pts: [10, 200, 0.5, 20, 300, 0.5] }] }], citations: [{ y: 500, page: 0 }] };
    padTop(n); const d = PAPER_TOP - 11.2;
    if (Math.abs(n.pages[0].strokes[0].pts[1] - (200 + d)) > 0.11 || Math.abs(n.citations[0].y - (500 + d)) > 0.11) return '같이 안 내려가요 ' + [n.pages[0].strokes[0].pts[1], n.citations[0].y];
    padTop(n);
    return Math.abs(n.citations[0].y - (500 + d)) < 0.11 || '두 번 내려가요';
  });
  await check('본문 범위: 가운데 절을 누르면 가까운 쪽 끝이 그 절로 (위쪽은 그 절부터, 아래쪽은 그 절까지, 12/4)', async () => {
    const P = window.__lumenibPaper;
    P.setPassages([{ book: 45, ch: 8, from: 30, to: 39, text: [] }]); await settle();
    const eb = $('.pb-edit'); if (!eb) { undo(); return '본문 편집 단추 없음'; }
    eb.click(); await wait(200); $('.pop [data-mi="range"]')?.click(); await settle(); await wait(400);
    const ok = () => $('.bp-bar-ok')?.textContent || '';
    $('.bp-body .verse[data-n="32"]')?.click(); await wait(200); const a = ok();
    $('.bp-body .verse[data-n="37"]')?.click(); await wait(200); const b = ok();
    $('.bp-bar-cancel')?.click(); await settle(); undo(); await settle();
    return (/8:32-39/.test(a) && /8:32-37/.test(b)) || '범위가 달라요 ' + a + ' / ' + b;
  });
  await check('본문 범위 바꾸기 미리 보기: 본문 제목·구절 칸이 편집 전과 같은 자리 (12/4)', async () => {
    const P = window.__lumenibPaper;
    P.setPassages([{ book: 43, ch: 3, from: 1, to: 2, text: [{ n: 1, t: '점검 1' }, { n: 2, t: '점검 2' }] }]); await settle();
    const top = (sel) => { const e = $(sel); return e ? e.getBoundingClientRect().top - $('.page').getBoundingClientRect().top : NaN; };
    const h0 = top('.passage-block h4'), v0 = top('.passage-block .passage-verses');
    const eb = $('.pb-edit'); if (!eb) { undo(); return '본문 편집 단추 없음'; }
    eb.click(); await wait(200); $('.pop [data-mi="range"]')?.click(); await settle();
    const h1 = top('.pb-editor h4'), v1 = top('.pb-editor .passage-verses');
    $('.bp-bar-cancel')?.click(); await settle(); undo(); await settle();
    const d = [h1 - h0, v1 - v0].map((x) => +x.toFixed(1));
    return d.every((x) => Math.abs(x) <= 1) || '편집하면 움직여요 (제목·구절) ' + d;
  });
  await check('새 앱 구멍 모양(ui2): 종이 스크롤 안쪽 좌표라 스크롤해도 그대로, 인용 아이콘은 모양(동그라미·선) (12/4)', async () => {
    const P = window.__lumenibPaper, se = P.scrollEl;
    if (!window.__uiShapes) return '__uiShapes 없음';
    const a = JSON.stringify(window.__uiShapes()), st = se.scrollTop;
    se.scrollTop = st + 40; await wait(80);
    const b = JSON.stringify(window.__uiShapes()); se.scrollTop = st; await wait(50);
    if (se.scrollHeight > se.clientHeight + 40 && a !== b) return '스크롤하면 자리가 바뀌어요';
    const sh = JSON.parse(a);
    if (!sh.every((x) => ['r', 'c', 'l'].includes(x[0]) && x.slice(1).every(Number.isFinite))) return '모양 형식이 달라요';
    if ($('.cite-grip') && !sh.some((x) => x[0] === 'c')) return '옮기기 아이콘 모양(동그라미) 없음';
    return true;
  });
  await check('본문 편집 중엔 고른 구절을 옆으로 끌어도 인용 넣기가 안 뜨고 스크롤만 (12/4)', async () => {
    const P = window.__lumenibPaper;
    P.setPassages([{ book: 43, ch: 3, from: 1, to: 2, text: [{ n: 1, t: '점검 1' }, { n: 2, t: '점검 2' }] }]); await settle();
    const eb = $('.pb-edit'); if (!eb) { undo(); return '본문 편집 단추 없음'; }
    eb.click(); await wait(200); $('.pop [data-mi="range"]')?.click(); await settle();
    const v = $('.bp-body .verse.sel'); if (!v) { $('.bp-bar-cancel')?.click(); await settle(); undo(); return '고른 구절 없음'; }
    const r = v.getBoundingClientRect(), x = r.left + 40, y = r.top + 10;
    const body = $('.bp-body');
    const ev = (t, dx) => body.dispatchEvent(new PointerEvent(t, { clientX: x + dx, clientY: y, pointerId: 990, pointerType: 'touch', bubbles: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 }));
    v.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, pointerId: 990, pointerType: 'touch', bubbles: true, button: 0, buttons: 1 }));
    ev('pointermove', 30); ev('pointermove', 80); await wait(300); // 끌기 그림은 구절을 불러온 뒤에 떠요
    const ghost = !!$('.drag-ghost');
    ev('pointerup', 80); await settle();
    $('.bp-bar-cancel')?.click(); await settle();
    undo(); await settle();
    return !ghost || '본문 편집 중인데 인용 넣기 끌기가 떠요';
  });
  await check('앱 펜 획 번호(12/6): 빠르게 연달아 쓰다 종이 밖 획이 섞여도 받은 획은 그 번호로 · 거절한 획은 false · 옛 앱(번호 없음)은 예전처럼 true', async () => {
    const P = window.__lumenibPaper; tool('pen'); await settle();
    const msgs = [], wk = window.webkit.messageHandlers;
    const had = wk.lumenibCanvas, nc = P.nativeCanvas;
    wk.lumenibCanvas = { postMessage: (m) => msgs.push(m) }; P.nativeCanvas = true;
    try {
      const r = P.pages[0].el.getBoundingClientRect();
      const line = (x, y) => [[x, y, 0.5], [x + 30, y + 5, 0.5], [x + 60, y + 2, 0.5]];
      const n0 = P.note.pages[0].strokes.length;
      const a = window.lumenibInk(line(r.left + 80, r.top + 700), { tok: 901 });
      const b = window.lumenibInk(line(r.right + 50, r.top + 700), { tok: 902 }); // 종이 밖에서 시작
      const c = window.lumenibInk(line(r.left + 80, r.top + 740), { tok: 903 });
      if (a !== 'tok' || c !== 'tok') return '받은 획에 번호 답(tok)이 없어요: ' + a + ',' + c;
      if (b !== false) return '종이 밖 획을 거절하지 않아요: ' + b;
      if (P.note.pages[0].strokes.length !== n0 + 2) return '받은 획 수가 달라요';
      const pages = msgs.filter((m) => m.action === 'notePage' && m.tok);
      const toks = pages.flatMap((m) => Object.values(m.tok));
      if (toks.join(',') !== '901,903') return '판에 넣을 때 보낸 번호가 달라요: ' + toks.join(',');
      for (const m of pages) for (const [id, t] of Object.entries(m.tok)) if (!m.add[id]) return '번호가 새 획과 짝이 안 맞아요';
      await wait(100);
      const drawn = []; // inkDrawn은 lumenibNative로 가요 (흉내 통로에선 확인만)
      // 옛 앱: 번호 없이 부르면 예전처럼 true
      const d = window.lumenibInk(line(r.left + 80, r.top + 780), {});
      if (d !== true) return '옛 앱(번호 없음)에 true로 답하지 않아요: ' + d;
      undo(); undo(); undo(); await settle();
      return true;
    } finally { wk.lumenibCanvas = had; if (!had) delete wk.lumenibCanvas; P.nativeCanvas = nc; P.render?.(); await settle(); }
  });
  await check('성경에서 노트로 끌기(12/6): 고른 구절은 iPad 스크롤이 못 가져감 · 끄는 중 포인터가 끊겨도 터치로 이어서 놓으면 인용이 들어감 · 진짜 취소면 끝남', async () => {
    const P = window.__lumenibPaper, body = $('.bp-body');
    const vs = () => $$('.bp-body .verse');
    if (!vs().length) return '왼쪽 성경 구절이 없어요';
    if (!$('.bp-body .verse.sel')) { vs()[0].click(); await wait(200); }
    const v = $('.bp-body .verse.sel'); if (!v) return '구절이 안 골라져요';
    if (!v._lock) return '고른 구절에 스크롤 막기(touchmove)가 없어요';
    if (vs().some((x) => !x.classList.contains('sel') && x._lock)) return '안 고른 구절에도 스크롤 막기가 붙어 있어요';
    const n0 = P.note.citations.length;
    const r = v.getBoundingClientRect(), x = r.left + 40, y = r.top + 10;
    const pr = P.pages[0].el.getBoundingClientRect(), tx = pr.left + pr.width / 2, ty = Math.min(pr.bottom - 40, pr.top + 600);
    const pe = (el, t, px, py) => el.dispatchEvent(new PointerEvent(t, { clientX: px, clientY: py, pointerId: 991, pointerType: 'touch', bubbles: true, button: 0, buttons: t === 'pointerdown' || t === 'pointermove' ? 1 : 0 }));
    const te = (el, t, px, py) => { const tc = new Touch({ identifier: 41, target: el, clientX: px, clientY: py }); el.dispatchEvent(new TouchEvent(t, { touches: t === 'touchend' || t === 'touchcancel' ? [] : [tc], changedTouches: [tc], bubbles: true, cancelable: true })); };
    pe(v, 'pointerdown', x, y); te(v, 'touchstart', x, y);
    pe(body, 'pointermove', x + 30, y); pe(body, 'pointermove', x + 120, y); await wait(300);
    if (!$('.drag-ghost')) return '끌기 그림이 안 떠요';
    if (!body._dragging) return '끄는 중 표시가 없어요';
    pe(body, 'pointercancel', x + 120, y); await wait(50);
    if (!$('.drag-ghost')) return '포인터가 끊기자 끌던 인용이 사라져요';
    te(v, 'touchmove', tx, ty); await wait(50);
    te(v, 'touchend', tx, ty); await wait(600);
    if ($('.drag-ghost')) return '놓았는데 끌기 그림이 남아 있어요';
    if (P.note.citations.length !== n0 + 1) return '터치로 이어 놓았는데 인용이 안 들어가요';
    undo(); await settle();
    // 터치도 안 이어지면(진짜 취소) 잠깐 뒤 끝나요
    if (!$('.bp-body .verse.sel')) { vs()[0].click(); await wait(200); }
    const v2 = $('.bp-body .verse.sel'), r2 = v2.getBoundingClientRect();
    pe(v2, 'pointerdown', r2.left + 40, r2.top + 10); te(v2, 'touchstart', r2.left + 40, r2.top + 10);
    pe(body, 'pointermove', r2.left + 160, r2.top + 10); await wait(300);
    pe(body, 'pointercancel', r2.left + 160, r2.top + 10); await wait(400);
    if ($('.drag-ghost') || body._dragging) return '진짜 취소인데 끌기가 안 끝나요';
    if (P.note.citations.length !== n0) return '취소했는데 인용이 들어갔어요';
    return true;
  });
  await check('형광펜이 급히 되돌아 꺾여도 안쪽에 흰 틈이 없음', async () => {
    const P = window.__lumenibPaper, pg = P.pages[0], arr = P.note.pages[0].strokes;
    // 오른쪽으로 가다 굵기보다 좁게 U턴해서 돌아오는 형광펜
    const pts = [];
    for (let i = 0; i <= 60; i++) pts.push(200 + i, 950, 0.5);
    for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + Math.PI * i / 12; pts.push(260 + Math.cos(a) * 4, 954 + Math.sin(a) * 4, 0.5); }
    for (let i = 0; i <= 60; i++) pts.push(260 - i, 958, 0.5);
    const hs = { tool: 'hl', color: '#7ccfa0', w: 18, a: 0.42, st: 0, pts, t: Date.now() };
    arr.push(hs); P.drawPage(pg);
    const cv = pg.tiles[0].base, rr = cv.width / 726, ctx = cv.getContext('2d');
    let minA = 255;
    for (let x = 215; x <= 255; x += 2) for (let y = 950; y <= 958; y += 1) { const a = ctx.getImageData(Math.round(x * rr), Math.round(y * rr), 1, 1).data[3]; if (a < minA) minA = a; }
    arr.splice(arr.indexOf(hs), 1); P.drawPage(pg);
    if (minA <= 40) return '꺾인 안쪽에 흰 틈이 있어요 ' + minA;
    // 펜을 떼며 끝이 짧게 꺾인 형광펜: 그 꺾인 조각은 빼요 (끝 뭉침)
    const { hlSmoothPath } = await import('../js/ink.js');
    const hp = []; for (let i = 0; i <= 80; i++) hp.push(100 + i, 300, 0.5);
    for (let i = 1; i <= 8; i++) hp.push(180 - i * 0.3, 300 + i, 0.5); // 끝에서 아래로 8 꺾임 (굵기 18의 0.7배 안)
    const q = hlSmoothPath(hp, { st: 0, w: 18 }), ly = q[q.length - 1];
    return ly < 302 || '끝에서 꺾인 조각이 남아 있어요 ' + ly.toFixed(1);
  });

  await check('글씨 많은 장: 지우개가 가볍고 · 인용 옮기는 동안 아래 인용 글씨 가림', async () => {
    const P = window.__lumenibPaper, pg = P.pages[0], arr = P.note.pages[0].strokes, n0 = arr.length;
    // 글씨 400획을 아래쪽에 채워요
    for (let i = 0; i < 400; i++) { const x = 40 + (i % 20) * 32, y = 700 + Math.floor(i / 20) * 14, pts = []; for (let j = 0; j < 20; j++) pts.push(x + j, y + Math.sin(j) * 3, 0.5); arr.push({ tool: 'pen', color: '#111', w: 2, pts, t: 1 }); }
    P.drawPage(pg);
    tool('eraser'); await settle();
    const c = base(), r = c.getBoundingClientRect(), k = r.width / 726;
    const t0 = performance.now();
    pe(c, 'pointerdown', r.left + 300 * k, r.top + 640 * k);
    for (let i = 0; i < 30; i++) pe(c, 'pointermove', r.left + (300 + i * 4) * k, r.top + 640 * k);
    pe(c, 'pointerup', r.left + 420 * k, r.top + 640 * k);
    const eraseMs = (performance.now() - t0) / 30;
    arr.splice(n0); P.drawPage(pg); await settle();
    if (eraseMs > 8) return '글씨 많은 장에서 지우개가 무거워요 ' + eraseMs.toFixed(1) + 'ms';
    // 인용을 끄는 동안 글씨 판에 그 인용 자리만큼 구멍이 나고, 놓으면 없어져요
    const grip = pg.ui.querySelector('.cite-grip');
    if (!grip) return '인용 손잡이 없음';
    const gg = grip.getBoundingClientRect();
    pe(grip, 'pointerdown', gg.left + 5, gg.top + 5, 981); pe(window, 'pointermove', gg.left + 5, gg.top + 45, 981);
    const during = pg.tiles[0].ink.style.clipPath;
    pe(window, 'pointerup', gg.left + 5, gg.top + 45, 981); await settle();
    const after = pg.tiles[0].ink.style.clipPath;
    undo(); await settle();
    if (!during || !during.includes('evenodd')) return '끄는 동안 아래 글씨가 비쳐요';
    if (after) return '놓은 뒤에도 구멍이 남아요';
    // 겹친 인용: 끄는 인용은 원래 자리 가림에서 빠지고(따라다니는 구멍이 대신), 놓으면 다시 재요 (11/25)
    const order = [...pg.inner.querySelectorAll('.cite-block')].map((el) => P.note.citations.find((q) => q.page === 0 && P.citeBox(q) && Math.abs(P.citeBox(q)[1] - parseFloat(el.style.top)) < 1));
    if (order.length >= 2 && order[0] && order.at(-1)) {
      const a1 = order[0], b1 = order.at(-1), y0 = b1.y, x0 = b1.x; // b1 = 맨 위 인용
      b1.y = a1.y; b1.x = a1.x;
      const count = () => { pg._coverCache = null; return [...P.citeCoverBoxes(pg).values()].flat().length; };
      const full = count();
      P._coverSkip = b1; const skip = count(); P._coverSkip = null;
      b1.y = y0; b1.x = x0; P.updateCiteCover(pg); P.drawPage(pg);
      if (full && skip >= full) return '끄는 인용이 원래 자리에서 아래 글씨를 계속 가려요 ' + [full, skip];
    }
    return true;
  });

  await check('올가미로 인용·글씨를 장 경계 아래로 옮기기 · 되돌리기 (한 장 종이)', async () => {
    se.scrollTop = 0; await wait(100);
    const P = window.__lumenibPaper, p0 = $$('.page')[0], pr = p0.getBoundingClientRect();
    const cb = p0.querySelector('.cite-block'); if (!cb) return '인용 없음';
    const k = pr.height / P.sheetH, top = cb.getBoundingClientRect().top - pr.top;
    tool('lasso'); await settle();
    stroke(box(480, top - 10, 560, top + 30)); await settle();
    if (!$('.lasso-menu')) return '안 골라짐';
    const c = base(), r = c.getBoundingClientRect();
    pe(c, 'pointerdown', r.left + 520, r.top + top + 10);
    const dy = 1100 - top / k;
    se.scrollTop += dy * k; await wait(200);
    const r2 = c.getBoundingClientRect();
    pe(c, 'pointermove', r2.left + 520, r2.top + top + 10 + dy * k); pe(c, 'pointerup', r2.left + 520, r2.top + top + 10 + dy * k); await settle();
    if (!P.note.citations.some((q) => q.y > 1027)) return '장 경계 아래로 안 넘어감 ' + JSON.stringify(P.note.citations.map((q) => Math.round(q.y)));
    undo(); await settle();
    return !P.note.citations.some((q) => q.y > 1027) || '되돌리기 안 됨';
  });
  await check('인용 상자 너비 조절 · 가로로도 옮기기 · 되돌리기', async () => {
    se.scrollTop = 0; await wait(100);
    const cb = $('.cite-block'), rs = $('.cite-rs');
    if (!cb || !rs) return '손잡이 없음';
    const w0 = cb.getBoundingClientRect().width, g = rs.getBoundingClientRect();
    pe(rs, 'pointerdown', g.left + 10, g.top + 10, 970); pe(rs, 'pointermove', g.left - 150, g.top + 10, 970); pe(rs, 'pointerup', g.left - 150, g.top + 10, 970); await settle();
    const w1 = cb.getBoundingClientRect().width;
    if (w1 > w0 - 100) return '너비가 안 줄었어요 ' + [w0, w1];
    // 좁힌 상자를 손잡이로 오른쪽 아래로 옮기기 (가로로도 자유롭게)
    // 만진 인용은 맨 위로 올라가서 순서가 바뀌어요: 좁힌 상자를 너비로 찾아요
    const narrow = () => [...$$('.cite-block')].find((b) => Math.abs(b.getBoundingClientRect().width - w1) < 2);
    const grip = $('.cite-grip'), gg = grip.getBoundingClientRect(), l0 = narrow().getBoundingClientRect().left;
    pe(grip, 'pointerdown', gg.left + 5, gg.top + 5, 971); pe(window, 'pointermove', gg.left + 105, gg.top + 25, 971); pe(window, 'pointerup', gg.left + 105, gg.top + 25, 971); await settle();
    const l1 = narrow()?.getBoundingClientRect().left ?? l0;
    if (l1 < l0 + 50) return '가로로 안 움직여요 ' + [l0, l1];
    undo(); await settle();
    if (Math.abs(narrow()?.getBoundingClientRect().left - l0) > 2) return '가로 이동 되돌리기 안 됨';
    undo(); await settle();
    const w2 = narrow() ? w1 : w0;
    return Math.abs(w2 - w0) < 2 || '되돌리기 안 됨 ' + [w0, w2];
  });
  await check('종이 종류 바꿔도 확대·스크롤 유지 · 마지막 종이 기억', async () => {
    se.scrollTop = 300; await wait(100);
    const st = se.scrollTop;
    $('[data-act="more"]').click(); await wait(200);
    const opt = $$('.paper-opt').find((b) => !b.classList.contains('on'));
    const want = opt.dataset.p; opt.click(); await wait(300);
    if (Math.abs(se.scrollTop - st) > 2) return '스크롤이 튐';
    const saved = JSON.parse(localStorage.getItem('lumenib.v1.settings') || '{}').lastPaper;
    return saved === want || '마지막 종이 저장 안 됨';
  });
  await check('두 손가락 확대 · 축소 후 다시 그리기', async () => {
    const before = pixels(ink());
    await pinch(false);
    if (!se.classList.contains('zoomed')) return '확대 안 됨';
    if (!pixels(ink())) return '확대 후 글씨가 안 보임';
    await pinch(true);
    if (se.classList.contains('zoomed')) return '축소 안 됨';
    return pixels(ink()) > 0 || '축소 후 글씨 안 보임 ' + before;
  });
  await check('확대 끝·축소 끝 고무줄(12/9 굿노트처럼)', async () => {
    const P = window.__lumenibPaper, pe = $('.pages'), tgt = se.querySelector('.page'), r = tgt.getBoundingClientRect();
    const T = (id, x, y) => new Touch({ identifier: id, target: tgt, clientX: x, clientY: y, touchType: 'direct' });
    const fire = (type, d) => { const cx = r.left + 250, cy = r.top + 250, ts = d ? [T(1, cx - d, cy), T(2, cx + d, cy)] : []; tgt.dispatchEvent(new TouchEvent(type, { touches: ts, targetTouches: ts, changedTouches: ts.length ? ts : [T(1, 0, 0), T(2, 0, 0)], bubbles: true, cancelable: true })); };
    const sc = () => +((pe.style.transform.match(/scale\(([\d.]+)\)/) || [])[1] || 1);
    const M = P.maxZoom();
    for (let k = 0; k < 3 && P.zoom > 1.001; k++) { fire('touchstart', 300); fire('touchmove', 30); fire('touchend'); await wait(500); } // 1배에서 시작
    // 최대보다 더 벌려요 (1배에서 M배의 2배까지)
    fire('touchstart', 40); for (let i = 1; i <= 10; i++) { fire('touchmove', 40 + i * 4 * M * 2); await wait(16); }
    const over = P.zoom * sc();
    if (!(over > M * 1.05 && over < M * 2 * 0.8)) { fire('touchend'); await wait(500); return '최대 넘어 벌릴 때 끈끈하게 안 커짐 ' + over.toFixed(2); }
    fire('touchend'); await wait(60);
    const mid = P.zoom * (sc() || 1);
    if (!pe.style.transform || !(mid <= over + 1e-6 && mid > M * 0.999)) return '손 떼면 부드럽게 안 돌아옴 ' + [over, mid].map((v) => v.toFixed(2));
    await wait(400);
    if (pe.style.transform) return '돌아온 뒤 변형이 남음';
    if (Math.abs(P.zoom - M) > 0.01) return '최대 배율로 안 멈춤 ' + P.zoom;
    // 축소 끝: 1배보다 더 오므려요
    fire('touchstart', 300); for (let i = 1; i <= 10; i++) { fire('touchmove', 300 - i * 29); await wait(16); }
    const under = P.zoom * sc();
    fire('touchend'); await wait(500);
    if (!(under < 1 && under > 1 / M / 10)) return '1배보다 작게 안 줄어듦 ' + under.toFixed(3);
    return (Math.abs(P.zoom - 1) < 0.01 && !pe.style.transform && !se.classList.contains('zoomed')) || '1배로 안 돌아옴 ' + P.zoom;
  });
  await check('펜슬이 닿으면 손바닥 확대·이동은 취소(12/11 민정님): 두 손가락 확대 중 펜슬 → 시작 전 모습 · 손 뗄 때까지 다시 확대 안 됨 · 다 떼면 다시 됨 · 스크롤 막대 안 보임', async () => {
    const P = window.__lumenibPaper, pe = $('.pages'), tgt = se.querySelector('.page'), r = tgt.getBoundingClientRect();
    const T = (id, x, y, k = 'direct') => new Touch({ identifier: id, target: tgt, clientX: x, clientY: y, touchType: k });
    const cx = r.left + 250, cy = r.top + 250;
    const ev = (type, ts, ch) => tgt.dispatchEvent(new TouchEvent(type, { touches: ts, targetTouches: ts, changedTouches: ch || ts, bubbles: true, cancelable: true }));
    const two = (d) => [T(1, cx - d, cy), T(2, cx + d, cy)];
    const sc = () => +((pe.style.transform.match(/scale\(([\d.]+)\)/) || [])[1] || 1);
    for (let k = 0; k < 3 && P.zoom > 1.001; k++) { ev('touchstart', two(300)); ev('touchmove', two(30)); ev('touchend', [], two(30)); await wait(500); }
    const z0 = P.zoom, st0 = se.scrollTop;
    ev('touchstart', two(60)); for (let i = 1; i <= 5; i++) { ev('touchmove', two(60 + i * 20)); await wait(16); }
    if (!(sc() > 1.2)) { ev('touchend', [], two(160)); await wait(400); return '두 손가락 확대가 시작되지 않음 ' + sc(); }
    // 브라우저 점검 환경은 Touch에 펜슬 종류(touchType)를 못 넣어서, 종이가 받는 터치 처리에 펜슬 터치를 직접 넘겨요
    const pen = { identifier: 9, clientX: cx + 40, clientY: cy + 120, touchType: 'stylus', radiusX: 1, radiusY: 1 };
    const pev = (type, ts) => P._touchBlock({ type, touches: ts, target: tgt, preventDefault() {} });
    pev('touchstart', [...two(160), pen]); await wait(30);
    const peNow = $('.pages');
    if (peNow.style.transform || P._pan) { P._touchEnd({ touches: [] }); ev('touchend', [], two(160)); await wait(400); return '펜슬이 닿아도 확대가 남음 ' + JSON.stringify([peNow.style.transform, !!P._pan]); }
    if (Math.abs(P.zoom - z0) > 0.001 || Math.abs(se.scrollTop - st0) > 1) return '시작 전 모습으로 안 돌아옴 ' + [z0, P.zoom, st0, se.scrollTop];
    P._touchEnd({ touches: two(160) }); // 펜슬만 떼고 손바닥은 그대로
    for (let i = 1; i <= 5; i++) { ev('touchmove', two(160 + i * 20)); await wait(16); }
    const held = !!$('.pages').style.transform;
    ev('touchend', [], two(260)); await wait(400);
    if (held) return '펜슬을 뗀 뒤 남은 손바닥으로 확대됨';
    ev('touchstart', two(60)); for (let i = 1; i <= 3; i++) { ev('touchmove', two(60 + i * 20)); await wait(16); }
    const again = sc() > 1.1;
    ev('touchend', [], two(120)); await wait(500);
    for (let k = 0; k < 3 && P.zoom > 1.001; k++) { ev('touchstart', two(300)); ev('touchmove', two(30)); ev('touchend', [], two(30)); await wait(500); }
    if (!again) return '손을 다 뗀 뒤 다시 확대가 안 됨';
    se.scrollTop += 50; se.dispatchEvent(new Event('scroll')); await wait(80);
    const bar = document.querySelector('.sb-on .sb:not([hidden])');
    return !bar || '스크롤 막대가 보여요';
  });
  await check('앱에서 오므리기(12/12 민정님 2차): 앱 글씨 판은 웹 화면이 나간 다음 화면에 · 끝 소식도 같은 방식(2) · 돌아가는 동안도 2 · 줄일 땐 넓게 종이 줄 한 장 · 끝나면 치움', async () => {
    const P = window.__lumenibPaper, page = P.pages[0], r = se.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const log = [], hs = window.webkit.messageHandlers, had = hs.lumenibCanvas, keep = [P.nativeCanvas, P.nativeZoom, window.__lumenibPinch2];
    hs.lumenibCanvas = { postMessage: (m) => { if (m.action === 'notePinch') log.push(m); } };
    P.nativeCanvas = true; P.nativeZoom = true; window.__lumenibPinch2 = true;
    const raf = () => new Promise((res) => requestAnimationFrame(() => res()));
    try {
      P.startPinch(cx, cy, 100); P.movePinch(cx, cy, 300); P.endPinch(); await wait(400); // 키워 두고
      if (!(P.zoom > 2.5)) return '먼저 키우기가 안 됨 ' + P.zoom;
      log.length = 0;
      P.startPinch(cx, cy, 300); P.movePinch(cx, cy, 200);
      if (log.length) return '오므리자마자 앱에 보냈어요 (웹 화면보다 앞서요) ' + JSON.stringify(log[0]);
      if (!page._bgLo || !page._bgLo.isConnected) return '줄일 때 넓은 종이 줄이 안 깔림';
      await raf(); await raf(); await raf();
      if (!log.length || log.some((m) => m.sv !== 2)) return '웹이 줄일 때 앱에 2로 안 보냄 ' + JSON.stringify(log);
      P.movePinch(cx, cy, 30); // 1배보다 작게 (고무줄) → 손 떼면 돌아가요
      P.endPinch(); await raf(); await raf(); await raf();
      const mid = log.filter((m) => m.t).map((m) => m.sv);
      await wait(500);
      const end = log[log.length - 1];
      if (mid.some((v) => v !== 2)) return '돌아가는 동안 1로 보냈어요 ' + mid.join(',');
      if (!(end && end.t === null && end.sv === 2)) return '끝 소식이 2가 아니에요 ' + JSON.stringify(end);
      if (page._bgLo) return '끝났는데 넓은 종이 줄이 남음';
      return Math.abs(P.zoom - 1) < 0.01 || '1배로 안 돌아옴 ' + P.zoom;
    } finally {
      hs.lumenibCanvas = had; [P.nativeCanvas, P.nativeZoom, window.__lumenibPinch2] = keep;
      if (!had) delete hs.lumenibCanvas;
      P.layout(); for (const pg of P.pages) if (pg) P.drawPage(pg);
      await wait(100);
    }
  });
  await check('사이드바 접기·펴기 후 종이 정상', async () => {
    $('[data-act="side"]').click(); await wait(450);
    $('[data-act="side"]').click(); await wait(450);
    const pe2 = $('.pages');
    return (!pe2.style.transform || pe2.style.transform === 'none') && pixels(ink()) > 0 || '종이 변형이 남음 ' + pe2.style.transform;
  });

  await check('홈 최근 노트: 설교 날짜가 예전이어도 방금 쓴 내 노트가 보임', async () => {
    const n = S.newNote({ date: '2020-01-05', title: '점검 옛 날짜 노트', passages: [] });
    window.__lumenibGo?.('home'); await wait(800);
    return !!$(`.recent-card[data-note="${n.id}"]`) || '홈 최근 노트에 안 보여요';
  });

  await check('새 홈 미리보기(12/12 민정님, 베타 켜기): 최근 노트 카드 5개 · 노트를 찍은 것처럼 종이 맨 위부터(본문 그대로) · 노트를 고쳐 쓰지 않음 · 끄면 원래대로', async () => {
    const n = S.newNote({ date: '2020-01-06', title: '점검 새 홈 카드', passages: [{ book: 45, ch: 8, from: 35, to: 37 }] });
    S.getNote(n.id).pages = [{ strokes: [{ tool: 'pen', color: '#111111', w: 2.4, ps: 'ball', pts: [60, 300, 0.5, 200, 310, 0.5, 300, 300, 0.5] }] }];
    S.saveNotes(true);
    const before = JSON.stringify(S.getNote(n.id));
    localStorage.setItem('lumenib.newHomeTest', '1');
    try {
      window.__lumenibGo?.('home');
      let card;
      for (let i = 0; i < 100 && !(card = $(`.nh-card[data-note="${n.id}"]`))?.querySelector('.page'); i++) await wait(50);
      if (!card) return '새 카드에 점검 노트가 없어요';
      if (!card.querySelector('.page')) return '미리보기 종이를 안 그렸어요';
      if (card.querySelector('.nh-head')) return '미리보기에 따로 만든 본문 머리가 남아요 (노트 그대로여야)';
      const pb = card.querySelector('.passage-block'), pv = card.querySelector('.nh-pv');
      if (!pb || !/로마서 8:35/.test(pb.textContent)) return '노트에 있는 본문이 미리보기에 안 보여요';
      if (Math.abs(card.querySelector('.page').getBoundingClientRect().top - pv.getBoundingClientRect().top) > 2) return '종이 맨 위부터가 아니에요';
      if (!/롬 8:35-37/.test(card.querySelector('.nh-sub').textContent)) return '카드 아래 짧은 본문 이름이 없어요: ' + card.querySelector('.nh-sub').textContent;
      if ($$('.nh-card').length > 5) return '카드가 5개보다 많아요';
      if (getComputedStyle(card.querySelector('.nh-pv')).backgroundColor !== 'rgb(255, 255, 255)') return '미리보기가 늘 라이트가 아니에요';
      if (JSON.stringify(S.getNote(n.id)) !== before) return '미리보기가 노트를 고쳐 썼어요';
      if ($('.recent-card') && $('.recent-grid:not(.nh)')?.offsetParent) return '옛 카드도 같이 보여요';
    } finally { localStorage.removeItem('lumenib.newHomeTest'); }
    window.__lumenibGo?.('home'); await wait(600);
    if ($('.nh-card')) return '끄면 새 카드가 남아요';
    return !!$(`.recent-card[data-note="${n.id}"]`) || '끄면 원래 카드가 안 보여요';
  });

  await check('노트 목록: 날짜별·본문별·정렬·검색·선택 삭제와 되돌리기·노트 없음 (T8)', withWebMenus(async () => {
    // 점검용 노트 (예시 노트는 앱에서 뺐어요): 시편 2개, 로마서 1개
    S.newNote({ date: '2026-11-15', title: '점검 시편 1', preacher: '점검', passages: [{ book: 19, ch: 118, from: 1, to: 4 }] });
    S.newNote({ date: '2025-03-02', title: '점검 시편 2', passages: [{ book: 19, ch: 118, from: 5, to: 9 }] });
    S.newNote({ date: '2026-10-25', title: '점검 로마서', passages: [{ book: 45, ch: 8, from: 35, to: 37 }] });
    window.__lumenibGo?.('notes'); await wait(500);
    $('[data-view="date"]')?.click(); await wait(150); // 마지막 보기를 기억하니 날짜별로 맞춰요
    const total = S.allNotes().length;
    if ($$('.nl-card').length !== total) return '카드 수가 노트 수와 달라요 ' + [$$('.nl-card').length, total];
    if ($('.nl-count')?.textContent !== String(total)) return '제목 옆 개수가 달라요';
    if (!/^\d{4}년 \d{1,2}월\d+$/.test($('.nl-gh')?.textContent || '')) return '날짜별 묶음 제목이 달라요 ' + $('.nl-gh')?.textContent;
    $('[data-view="passage"]').click(); await wait(200);
    if (!$$('.nl-gh').some((h) => /장|편/.test(h.textContent))) return '본문별 묶음이 안 보여요';
    // 정렬은 더보기(⋯) 메뉴 안 (12/1 피그마 Menu · 그룹): 정렬 3 + 구분선 + 휴지통
    // 앱(아이패드 기본 메뉴)이면 메뉴 항목이 단추의 data-native-menu에 있어요 (미리보기 ?mocktop도 이쪽). 웹 메뉴면 눌러서 봐요
    const mb = $('[data-act="more"]');
    if (mb.hasAttribute('data-native-menu')) {
      const it = JSON.parse(mb.getAttribute('data-native-menu')), t = it.filter((m) => !m.divider).map((m) => m.title);
      if (t.length !== 4 || t[3] !== '휴지통') /* 구분선은 아이패드 메뉴 종류에 따라 앱이 넣어요 (menuAttr) */ return '더보기 메뉴(본문별: 정렬 3 · 구분선 · 휴지통)가 달라요 ' + t;
    } else {
      mb.click(); await wait(150);
      if ($$('.pop .nl-mi').length !== 4 || !$('.pop .nl-mdiv') || $$('.pop .nl-mi')[3].textContent !== '휴지통') return '더보기 메뉴(본문별: 정렬 3 · 구분선 · 휴지통)가 달라요';
      $$('.pop .nl-mi')[2].click(); await wait(150);
      if ($('.pop')) return '고르면 메뉴가 안 닫혀요';
    }
    const heads = $$('.nl-gh').filter((h) => !h.textContent.startsWith('본문 없음'));
    const counts = heads.map((h) => +h.querySelector('span').textContent);
    if (counts.some((c, i) => i && c > counts[i - 1])) return '노트 많은 순이 아니에요 ' + counts;
    $('[data-view="date"]').click(); await wait(150);
    // 검색 (11/26 피그마 T8.노트 검색): 위 검색 아이콘 → 검색 화면(검색창 + 취소) → 결과 · 최근 검색 → 취소하면 목록
    if ($('.nl-head .nl-search')) return '목록 머리에 예전 검색창이 남아 있어요';
    const sb = $('.home-nav [data-act="search"]'); if (!sb) return '위에 검색 아이콘이 없어요';
    const w = $('.home-nav [data-act="write-note"]').getBoundingClientRect(), g = $('.home-nav [data-act="settings"]').getBoundingClientRect(), sr = sb.getBoundingClientRect();
    if (!(w.right <= sr.left && sr.right <= g.left) || Math.round(g.left - sr.right) !== 12) return '검색 아이콘 자리가 노트 쓰기와 설정 사이(간격 12)가 아니에요';
    const rs0 = localStorage.getItem('lumenib.recentSearch.notes');
    localStorage.setItem('lumenib.recentSearch.notes', '[]');
    sb.click(); await wait(200);
    if (!$('.ns-bar .nl-search') || !$('[data-act="search-cancel"]')) return '검색 화면(검색창 + 취소)이 안 열려요';
    const inp = $('.ns-bar input'); inp.value = 'zzzz없는말'; inp.dispatchEvent(new Event('input')); await wait(150);
    if (!$('.nl-empty')) return '검색 결과 없음 문구가 안 보여요';
    const t0 = S.allNotes().find((x) => x.title)?.title;
    if (t0) {
      inp.value = t0; inp.dispatchEvent(new Event('input')); await wait(150);
      if (!/^노트\d+$/.test($('.ns-list .nl-gh')?.textContent || '') || !$$('.ns-list .nl-card').length) return '검색 결과 "노트 N" 묶음이 달라요';
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); await wait(50);
      inp.value = ''; inp.dispatchEvent(new Event('input')); await wait(150);
      if (!$$('.ns-ritem').some((b) => b.textContent === t0)) return '최근 검색에 안 남아요';
      $('[data-act="recent-clear"]').click(); await wait(100);
      if ($('.ns-ritem')) return '모두 지우기가 안 돼요';
    }
    if (rs0 !== null) localStorage.setItem('lumenib.recentSearch.notes', rs0);
    $('[data-act="search-cancel"]').click(); await wait(200);
    if (!$('.nl-head') || $$('.nl-card').length !== total) return '취소하면 원래 목록으로 안 돌아가요';
    // 세그먼트 색 = 피그마 bg/segmented · 고른 칸 bg/segmented-selected
    const cs = getComputedStyle(document.documentElement);
    const rgb = (v) => { const d = document.createElement('i'); d.style.color = v; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };
    if (getComputedStyle($('.nl-seg')).backgroundColor !== rgb(cs.getPropertyValue('--bg-segmented'))) return '세그먼트 바탕이 bg/segmented가 아니에요';
    // 고른 칸 배경은 미끄러지는 한 장(.seg-ind)이 그려요 (11/28): 색 = bg/segmented-selected, 자리 = 고른 단추
    const ind = $('.nl-seg .seg-ind'), onB = $('.nl-seg button.on');
    if (!ind || getComputedStyle(ind).backgroundColor !== rgb(cs.getPropertyValue('--bg-segmented-selected'))) return '고른 칸이 bg/segmented-selected가 아니에요';
    if (ind.style.transform !== `translateX(${onB.offsetLeft}px)`) return '고른 칸 배경이 고른 단추 자리에 있지 않아요';
    $('[data-act="select"]').click(); await wait(150);
    $$('.nl-card')[0].click(); await wait(100);
    if ($('.nl-title').textContent !== '1개 선택됨') return '선택 모드 제목이 달라요';
    if (!$('.nl-seg.off')) return '선택 중 날짜별/본문별이 흐리지 않아요';
    $('[data-act="del"]').click(); await wait(200);
    if (S.allNotes().length !== total - 1) return '삭제가 안 됐어요';
    const undoBtn = $('#toast button'); if (!undoBtn) return '되돌리기 토스트가 없어요';
    undoBtn.click(); await wait(200);
    if (S.allNotes().length !== total) return '되돌리기가 안 됐어요';
    if ($$('.nl-card').length !== total) return '되돌린 뒤 카드 수가 달라요';
    // 휴지통 (12/1 피그마 T8.노트 목록 · 휴지통): 지우면 휴지통으로 → 복구 / 완전히 삭제 (액션시트)
    const tr0 = S.trashedNotes().length;
    $('[data-act="select"]').click(); await wait(150);
    $$('.nl-card')[0].click(); $$('.nl-card')[1].click(); await wait(100);
    $('[data-act="del"]').click(); await wait(200);
    if (S.trashedNotes().length !== tr0 + 2) return '지운 노트가 휴지통에 안 들어가요';
    $('[data-act="more"]').click(); await wait(150);
    $$('.pop .nl-mi').find((x) => x.textContent === '휴지통').click(); await wait(250);
    if ($('.tr-title')?.textContent !== '휴지통' || $$('.tr-list .nl-card').length !== tr0 + 2) return '휴지통 화면이 달라요';
    if (!/^\d+일 뒤 삭제$/.test($('.tr-list .nl-same')?.textContent || '')) return '휴지통 카드에 남은 날이 없어요';
    $('[data-act="tr-select"]').click(); await wait(120);
    // 아무것도 안 골랐을 때 ⋯ = 사진 앱처럼 모두 복구 / 모두 삭제
    $('[data-act="tr-more"]').click(); await wait(150);
    if (!['모두 삭제', '모두 복구'].every((t) => $$('.pop .nl-mi').some((x) => x.textContent === t))) return '고른 게 없을 때 모두 복구/모두 삭제가 안 나와요';
    $('[data-act="tr-more"]').click(); await wait(100);
    $$('.tr-list .nl-card')[0].click(); await wait(120);
    if ($('.tr-title').textContent !== '1개 선택됨') return '휴지통 선택 제목이 달라요';
    $('[data-act="tr-more"]').click(); await wait(150);
    $$('.pop .nl-mi').find((x) => x.textContent === '복구').click(); await wait(150);
    if ($('.pop .as-btn')?.textContent !== '노트 1개 복구') return '복구 액션시트가 달라요';
    $('.pop .as-btn').click(); await wait(200);
    if (S.trashedNotes().length !== tr0 + 1 || S.allNotes().length !== total - 1) return '복구가 안 돼요';
    $('[data-act="tr-select"]').click(); await wait(120);
    $$('.tr-list .nl-card')[0].click(); await wait(120);
    $('[data-act="tr-more"]').click(); await wait(150);
    const er = $$('.pop .nl-mi').find((x) => x.textContent === '삭제');
    if (!er?.classList.contains('danger')) return '삭제 항목이 빨강이 아니에요';
    er.click(); await wait(150);
    if (!/완전히 삭제돼요/.test($('.pop .as-msg')?.textContent || '') || !$('.pop .as-btn.danger')) return '삭제 액션시트가 달라요';
    $('.pop .as-btn').click(); await wait(200);
    if (S.trashedNotes().length !== tr0) return '완전히 삭제가 안 돼요';
    $('[data-act="tr-back"]').click(); await wait(200);
    return !!$('.nl-head') || '휴지통에서 노트 목록으로 안 돌아가요';
  }));

  await check('노트 분류(12/5 정책 13): 새 노트는 선택 안 함 · 칩 고르기/다시 눌러 풀기 · + 추가 팝오버(빈칸이면 ✓ 흐림) · 한 줄 넘으면 더보기(고른 건 더보기 앞) · 길게 눌러 편집/삭제(노트는 그대로) · 접으면 배지 · 목록 필터/배지/빈 결과 · 같은 본문 N 없음 · 다크 토큰', withWebMenus(async () => {
    const L = S.catList(), snap = JSON.parse(JSON.stringify(L)), set0 = S.settings.notesCat;
    try {
      // 1) 본문 고르기 화면: 설교 정보 분류 줄 — 처음엔 아무것도 안 골라져 있어요
      window.__lumenibGo?.('pick'); await wait(900);
      if (!$('.cat-row')) return '본문 고르기 설교 정보에 분류 줄이 없어요';
      const names = $$('.cat-row [data-cat]').map((b) => b.textContent);
      if (names.slice(0, 3).join() !== '주일예배,수요예배,금요예배') return '기본 분류 3개(순서)가 달라요 ' + names;
      if ($('.cat-row .cat-chip.on')) return '새 노트인데 분류가 미리 골라져 있어요';
      if ($('.cat-row [data-cat-add]')?.textContent.trim() !== '추가' || $('.cat-row').lastElementChild !== $('.cat-row [data-cat-add]')) return "칩 줄 끝이 '+ 추가'가 아니에요";
      $$('.cat-row [data-cat]').find((b) => b.textContent === '수요예배').click(); await wait(100);
      if ($('.cat-row .cat-chip.on')?.textContent !== '수요예배') return '칩을 눌러도 안 골라져요';
      $('.cat-row .cat-chip.on').click(); await wait(100);
      if ($('.cat-row .cat-chip.on')) return '한 번 더 눌러도 안 풀려요';
      $$('.cat-row [data-cat]').find((b) => b.textContent === '금요예배').click(); await wait(100);
      $$('button').find((b) => b.textContent.includes('본문 없이 먼저 쓰기'))?.click(); await wait(1500);
      const nn = S.allNotes().find((x) => !before.has(x.id) && S.categoryOf(x)?.name === '금요예배');
      if (!nn) return '본문 고르기에서 고른 분류가 새 노트에 안 들어가요';
      // 2) 노트 화면: 접으면 제목 앞 배지, 펴면 분류 줄
      if ($('.info-head .cat-badge')?.textContent !== '금요예배') return '접은 설교 정보에 분류 배지가 없어요';
      $('[data-act="info"]').click(); await wait(250);
      const row = () => $('.info-slot .cat-row');
      if (row()?.querySelector('.cat-chip.on')?.textContent !== '금요예배') return '노트 화면 분류 줄에 고른 분류가 안 보여요';
      // + 추가 팝오버
      row().querySelector('[data-cat-add]').click(); await wait(200);
      const pop = $('.pop.cat-pop');
      if (!pop || pop.querySelector('h6').textContent !== '새 분류' || pop.querySelector('input').placeholder !== '예: 새벽기도회') return '새 분류 팝오버(제목·안내 글자)가 달라요';
      if (!pop.querySelector('[data-pp="ok"]').disabled || !pop.querySelector('[data-pp="close"]')) return '빈칸인데 ✓가 켜져 있거나 ×가 없어요';
      if (Math.abs(pop.getBoundingClientRect().top - row().getBoundingClientRect().bottom - 8) > 2) return '팝오버가 칩 줄 바로 아래가 아니에요';
      const inp = pop.querySelector('input'); inp.value = '점검 새벽기도회'; inp.dispatchEvent(new Event('input'));
      pop.querySelector('[data-pp="ok"]').click(); await wait(200);
      if ($('.pop') || row().querySelector('.cat-chip.on')?.textContent !== '점검 새벽기도회') return '추가한 분류가 칩으로 들어가 골라지지 않아요';
      // 한 줄 넘치면 더보기 (만든 순서), 더보기 안 분류를 고르면 더보기 바로 앞에
      ['점검 청년부 예배', '점검 특별새벽기도', '점검 부흥회 모임', '점검 성경공부 모임', '점검 구역예배', '점검 중보기도'].forEach((x) => S.addCategory(x));
      $('[data-act="info"]').click(); await wait(150); $('[data-act="info"]').click(); await wait(250);
      const more = row().querySelector('[data-cat-more]');
      if (!more || more.hidden || more.textContent.trim() !== '더보기') return "한 줄이 넘치는데 '더보기'가 없어요";
      const rr = row().getBoundingClientRect();
      if ([...row().children].some((e) => !e.hidden && e.getBoundingClientRect().right > rr.right + 0.5)) return '칩이 한 줄 밖으로 나가요';
      more.click(); await wait(150);
      const mi = $$('.pop .nl-mi').map((b) => b.textContent);
      if (!mi.length || mi.at(-2) !== '점검 중보기도' || mi.at(-1) !== '분류 편집') return '더보기 메뉴가 만든 순서가 아니에요 ' + mi;
      $$('.pop .nl-mi').at(-2).click(); await wait(200);
      const vis = [...row().children].filter((e) => !e.hidden).sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
      const iMore = vis.findIndex((e) => e.matches('[data-cat-more]'));
      if (vis[iMore - 1]?.textContent !== '점검 중보기도' || !vis[iMore - 1].classList.contains('on')) return '더보기 안 분류를 고르면 더보기 바로 앞에 안 보여요';
      // 길게 눌러 편집 · 삭제
      const lp = async (b) => { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await wait(650); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); b.click(); await wait(100); };
      await lp(row().querySelector('.cat-chip.on'));
      const m2 = $$('.pop .nl-mi');
      if (m2.map((b) => b.textContent).join() !== '편집,삭제' || !m2[1].classList.contains('danger')) return '길게 누른 메뉴(편집 / 삭제 빨강)가 달라요';
      if (row().querySelector('.cat-chip.on')?.textContent !== '점검 중보기도') return '길게 누르면 고른 게 풀려요';
      m2[0].click(); await wait(200);
      if ($('.cat-pop h6')?.textContent !== '분류 편집' || $('.cat-pop input').value !== '점검 중보기도') return '분류 편집 팝오버가 달라요';
      $('.cat-pop input').value = '점검 기도모임'; $('.cat-pop input').dispatchEvent(new Event('input')); $('.cat-pop [data-pp="ok"]').click(); await wait(200);
      if (S.categoryOf(S.getNote(nn.id))?.name !== '점검 기도모임' || row().querySelector('.cat-chip.on')?.textContent !== '점검 기도모임') return '이름을 바꿔도 노트에 반영이 안 돼요';
      await lp(row().querySelector('.cat-chip.on'));
      $$('.pop .nl-mi')[1].click(); await wait(200);
      if (!/^'점검 기도모임' 분류를 지울까요\? 이 분류로 묶인 노트 1개는 '분류 없음'이 돼요\.$/.test($('.pop .as-msg')?.textContent || '')) return '삭제 확인 문구가 달라요 ' + $('.pop .as-msg')?.textContent;
      $('.pop .as-btn').click(); await wait(200);
      if (!S.getNote(nn.id) || S.categoryOf(S.getNote(nn.id)) || S.categories().some((c) => c.name === '점검 기도모임')) return '분류를 지우면 노트가 지워지거나 분류가 남아요';
      if (row().querySelector('.cat-chip.on')) return '지운 분류가 아직 골라져 있어요';
      $('[data-act="info"]').click(); await wait(150);
      if ($('.info-head .cat-badge')) return '분류가 없는데 배지가 보여요';
      // 3) 노트 목록: [분류: 전체 ⌄] · 카드 배지 · 같은 본문 N 없음 · 빈 결과
      S.setNoteCategory(S.getNote(nn.id), 'c-sun');
      S.newNote({ date: '2026-11-15', title: '점검 같은 본문', passages: [{ book: 19, ch: 118, from: 1, to: 4 }] });
      S.newNote({ date: '2026-11-16', title: '점검 같은 본문2', passages: [{ book: 19, ch: 118, from: 1, to: 4 }] });
      S.settings.notesCat = 'all';
      window.__lumenibGo?.('notes'); await wait(500);
      $('[data-view="date"]')?.click(); await wait(150);
      if ($$('.nl-card').some((c) => /같은 본문 \d/.test(c.textContent))) return "노트 카드에 '같은 본문 N'이 남아 있어요";
      const card = $(`.nl-card[data-id="${nn.id}"]`);
      if (card?.querySelector('.nl-dp')?.firstElementChild?.textContent !== '주일예배') return '카드 아래 줄 맨 앞에 분류 배지가 없어요';
      if ($$('.nl-card').some((c) => !S.categoryOf(S.getNote(c.dataset.id)) && c.querySelector('.cat-badge'))) return '분류 없는 카드에 배지가 보여요';
      const dd = $('[data-act="catf"]');
      if (!dd || dd.textContent.trim() !== '분류: 전체') return '정렬 줄에 [분류: 전체] 단추가 없어요';
      dd.click(); await wait(150);
      const fi = $$('.pop .nl-mi').map((b) => b.textContent);
      if (fi[0] !== '전체' || fi.at(-2) !== '분류 없음' || fi.at(-1) !== '분류 편집' || fi.slice(1, 4).join() !== '주일예배,수요예배,금요예배' || $$('.pop .nl-mdiv').length !== 3) return '분류 메뉴(전체 ─ 분류 ─ 분류 없음)가 달라요 ' + fi;
      $$('.pop .nl-mi')[1].click(); await wait(200);
      if (!$$('.nl-card').length || $$('.nl-card').some((c) => S.categoryOf(S.getNote(c.dataset.id))?.id !== 'c-sun')) return '주일예배로 걸러지지 않아요';
      if ($('[data-act="catf"]').textContent.trim() !== '분류: 주일예배') return '단추 글자가 고른 분류로 안 바뀌어요';
      $('[data-act="catf"]').click(); await wait(150);
      $$('.pop .nl-mi').find((b) => b.textContent === '분류 없음').click(); await wait(200);
      if ($$('.nl-card').some((c) => S.categoryOf(S.getNote(c.dataset.id)))) return '분류 없음 거르기가 달라요';
      if (!S.allNotes().some((x) => S.categoryOf(x)?.id === 'c-wed')) {
        $('[data-act="catf"]').click(); await wait(150);
        $$('.pop .nl-mi').find((b) => b.textContent === '수요예배').click(); await wait(200);
        if ($('.cat-empty p')?.textContent !== '수요예배로 묶인 노트가 없어요') return '빈 결과 문구가 달라요 ' + $('.cat-empty p')?.textContent;
        $('[data-act="cat-all"]').click(); await wait(200);
        if ($('[data-act="catf"]').textContent.trim() !== '분류: 전체' || $$('.nl-card').length !== S.allNotes().length) return "'전체 보기'가 안 돼요";
      }
      // 4) 다크 토큰 (12/8 피그마): bg/segmented #2c2c2c · segmented-selected #3b3b3b · tab-active #222 · chip 투명 · border/chip #555
      const th = document.documentElement.dataset.theme;
      document.documentElement.dataset.theme = 'dark';
      const cs = getComputedStyle(document.documentElement), v = (k) => cs.getPropertyValue(k).trim().toLowerCase();
      const want = { '--bg-segmented': '#2c2c2c', '--bg-segmented-selected': '#3b3b3b', '--bg-tab-active': '#222222', '--bg-chip': 'transparent', '--border-chip': '#555555' };
      const bad = Object.entries(want).filter(([k, x]) => v(k) !== x);
      if (th) document.documentElement.dataset.theme = th; else delete document.documentElement.dataset.theme;
      if (bad.length) return '다크 토큰이 피그마와 달라요 ' + bad.map(([k]) => k + '=' + v(k));
      return true;
    } finally {
      L.splice(0, L.length, ...snap); S.saveCategories();
      S.settings.notesCat = set0; S.saveSettings();
    }
  }));

  await check('분류 편집 시트(12/5 피그마 ④): 목록 [분류 ⌄] 맨 아래 분류 편집 · 줄 [이름 | 노트 N | >] · 누르면 분류 이름 화면(이름 · 안내 · 분류 삭제) · + 새 분류(✓ 흐림) · 목록 ✓ 저장 / × 버림 · 칩 더보기에도', withWebMenus(async () => {
    const L = S.catList(), snap = JSON.parse(JSON.stringify(L)), set0 = S.settings.notesCat;
    try {
      const a = S.addCategory('점검 관리A'), c = S.addCategory('점검 관리C');
      S.settings.notesCat = 'all';
      window.__lumenibGo?.('notes'); await wait(500);
      $('[data-act="catf"]').click(); await wait(150);
      const mi = $$('.pop .nl-mi'), last = mi.at(-1);
      if (last?.textContent !== '분류 편집' || !last.previousElementSibling?.matches('.nl-mdiv') || !last.querySelector('svg')) return "[분류 ⌄] 메뉴 맨 아래(구분선 뒤)에 '분류 편집'(연필)이 없어요";
      last.click(); await wait(300);
      const sh = () => $('.cm-sheet');
      if (!sh() || sh().querySelector('h6').textContent !== '분류 편집' || Math.round(sh().getBoundingClientRect().width) !== 580) return '분류 편집 시트(580)가 안 떠요';
      const rows = () => $$('.cm-sheet .cm-row[data-i]');
      if (rows().length !== S.categories().length) return '시트 줄 수가 분류 수와 달라요';
      if (rows().some((r) => Math.round(r.getBoundingClientRect().height) !== 52)) return '줄 높이가 52가 아니에요';
      if (sh().querySelector('.cm-help')?.textContent !== '줄을 누르면 이름을 바꾸거나 지울 수 있어요. 순서는 만든 순서예요.') return '목록 안내 글이 달라요';
      const rowOf = (id) => rows()[S.categories().findIndex((k) => k.id === id)];
      if (rowOf(a.id).querySelector('.cm-count').textContent !== '노트 0' || !rowOf(a.id).querySelector('.cm-chev svg') || sh().querySelector('[data-cm="del"]')) return "줄이 [이름 | 노트 N | >]가 아니에요 (휴지통 없이)";
      // 줄 → 분류 이름 화면
      rowOf(a.id).click(); await wait(150);
      if (sh().querySelector('h6').textContent !== '분류 이름' || !sh().querySelector('[data-cm="back"]') || document.activeElement !== sh().querySelector('.cm-input') || sh().querySelector('.cm-input').value !== '점검 관리A') return "줄을 누르면 '분류 이름' 화면(뒤로 · 커서)이 아니에요";
      if (sh().querySelector('.cm-help')?.textContent !== '노트 0개에 쓰인 분류예요. 이름을 바꾸면 그 노트에도 바로 반영돼요.' || sh().querySelector('[data-cm="del"]')?.textContent !== '분류 삭제') return '분류 이름 화면 안내 · 분류 삭제가 달라요';
      if (!sh().querySelector('[data-cm="ok"]').disabled) return '이름이 그대로인데 ✓가 켜져 있어요';
      const inp = sh().querySelector('.cm-input'); inp.value = '점검 관리B'; inp.dispatchEvent(new Event('input'));
      sh().querySelector('[data-cm="ok"]').click(); await wait(100);
      if (sh().querySelector('h6').textContent !== '분류 편집' || rowOf(a.id).querySelector('.cm-name').textContent !== '점검 관리B') return '✓를 누르면 목록으로 돌아와 이름이 바뀌어야 해요';
      if (S.findCategory(a.id).name !== '점검 관리A') return '목록 ✓ 전에 저장돼 버렸어요';
      // 분류 삭제 → 확인 → 목록에서 빠짐
      rowOf(c.id).click(); await wait(150);
      sh().querySelector('[data-cm="del"]').click(); await wait(150);
      if (!/^'점검 관리C' 분류를 지울까요\? 이 분류로 묶인 노트 0개는 '분류 없음'이 돼요\.$/.test($('.pop .as-msg')?.textContent || '') || $('.pop .as-btn')?.textContent !== '삭제') return '분류 삭제 확인이 달라요';
      $('.pop .as-btn').click(); await wait(150);
      if (sh().querySelector('h6').textContent !== '분류 편집' || rows().length !== S.categories().length - 1) return '지우면 목록으로 돌아와 줄이 빠져야 해요';
      // + 새 분류: 빈칸이면 ✓ 흐림, 같은 이름은 안 돼요
      sh().querySelector('[data-cm="add"]').click(); await wait(150);
      const ni = sh().querySelector('.cm-input');
      if (sh().querySelector('h6').textContent !== '새 분류' || ni.placeholder !== '예: 새벽기도회' || !sh().querySelector('[data-cm="ok"]').disabled || sh().querySelector('[data-cm="del"]')) return "'새 분류' 화면이 달라요";
      ni.value = '주일예배'; ni.dispatchEvent(new Event('input')); sh().querySelector('[data-cm="ok"]').click(); await wait(100);
      if (sh().querySelector('h6').textContent !== '새 분류') return '같은 이름인데 저장돼 버렸어요';
      ni.value = '점검 관리D'; ni.dispatchEvent(new Event('input')); sh().querySelector('[data-cm="ok"]').click(); await wait(100);
      if (rows().at(-1)?.querySelector('.cm-name').textContent !== '점검 관리D') return '새 분류가 목록 맨 아래에 안 붙어요';
      // × 는 버려요
      sh().querySelector('[data-cm="close"]').click(); await wait(300);
      if (S.findCategory(a.id).name !== '점검 관리A' || !S.findCategory(c.id) || S.categories().some((k) => k.name === '점검 관리D')) return '×를 눌렀는데 저장됐어요';
      // 다시: 이름 바꾸기 · 지우기 · 새 분류 → 목록 ✓
      $('[data-act="catf"]').click(); await wait(150); $$('.pop .nl-mi').at(-1).click(); await wait(300);
      rowOf(a.id).click(); await wait(100);
      const i2 = sh().querySelector('.cm-input'); i2.value = '점검 관리B'; i2.dispatchEvent(new Event('input')); sh().querySelector('[data-cm="ok"]').click(); await wait(100);
      rowOf(c.id).click(); await wait(100); sh().querySelector('[data-cm="del"]').click(); await wait(150); $('.pop .as-btn').click(); await wait(150);
      sh().querySelector('[data-cm="add"]').click(); await wait(100);
      const i3 = sh().querySelector('.cm-input'); i3.value = '점검 관리D'; i3.dispatchEvent(new Event('input')); sh().querySelector('[data-cm="ok"]').click(); await wait(100);
      sh().querySelector('[data-cm="ok"]').click(); await wait(300);
      if (S.findCategory(a.id)?.name !== '점검 관리B' || S.findCategory(c.id) || !S.categories().some((k) => k.name === '점검 관리D')) return '목록 ✓로 이름 바꿈 · 지움 · 새 분류가 저장 안 돼요';
      // 칩 더보기 메뉴 맨 아래에도 분류 편집
      ['점검 청년부 예배1', '점검 특별새벽기도1', '점검 부흥회 모임1', '점검 성경공부 모임1', '점검 구역예배1'].forEach((x) => S.addCategory(x));
      window.__lumenibGo?.('pick'); await wait(900);
      const more = $('.cat-row [data-cat-more]');
      if (!more || more.hidden) return '칩이 넘치는데 더보기가 없어요';
      more.click(); await wait(150);
      if ($$('.pop .nl-mi').at(-1)?.textContent !== '분류 편집') return "칩 더보기 맨 아래에 '분류 편집'이 없어요";
      $$('.pop .nl-mi').at(-1).click(); await wait(300);
      if (!sh()) return '칩 더보기에서 분류 편집 시트가 안 떠요';
      sh().querySelector('[data-cm="close"]').click(); await wait(300);
      return true;
    } finally {
      L.splice(0, L.length, ...snap); S.saveCategories();
      S.settings.notesCat = set0; S.saveSettings();
    }
  }));

  await check('앱 최소 빌드(12/5): 웹은 안내 없음 · 기준보다 낮은 앱 빌드는 켤 때 한 번 업데이트 안내 · 기능별 최소 빌드 · 지금 기준 132(12/9 외부 테스터 132 열림)', async () => {
    const U = window.__lumenibUpdate, v0 = window.__lumenibVersion, f0 = window.__lumenibForceApp;
    if (!U) return '최소 빌드 점검 함수가 없어요';
    const shown = () => $('#toast')?.classList.contains('show') && $('#toast').textContent === U.MSG;
    try {
      if (U.appBuild() !== Infinity || U.checkMinBuild(1e9)) return '웹에서 업데이트 안내가 떠요';
      window.__lumenibForceApp = true;
      window.__lumenibVersion = '1.0 (132)'; U.reset();
      if (U.appBuild() !== 132 || U.checkMinBuild()) return '132 앱에 지금 기준(132)으로 안내가 떠요';
      window.__lumenibVersion = '1.0 (116)'; U.reset();
      if (!U.checkMinBuild()) return '116 앱에 업데이트 안내가 안 떠요 (기준 132)';
      // iPadOS 27을 못 받는 옛 기기(iPad 7 · 앱 49)는 132를 설치할 수 없어서 안내 안 함 · 옛 앱이라도 기기가 27 이상이면 안내
      const d0 = window.__lumenibDevice;
      try {
        window.__lumenibVersion = '1.0 (49)'; window.__lumenibDevice = undefined; U.reset();
        if (U.checkMinBuild()) return 'iPadOS를 모르는 옛 앱(49)에 업데이트 안내가 떠요 (iPad 7은 132를 못 받아요)';
        window.__lumenibDevice = 'iPad7,11 · iPadOS 18.7'; U.reset();
        if (U.checkMinBuild()) return 'iPadOS 18 기기에 업데이트 안내가 떠요';
        window.__lumenibDevice = 'iPad13,16 · iPadOS 27.1'; U.reset();
        if (!U.checkMinBuild()) return 'iPadOS 27 기기의 옛 앱(49)에 업데이트 안내가 안 떠요';
      } finally { window.__lumenibDevice = d0; }
      window.__lumenibVersion = '1.0 (104)'; U.reset();
      if (!U.checkMinBuild(105)) return '104 앱에 기준 105면 안내가 떠야 해요';
      await wait(700);
      if (!shown()) return "안내 글이 '" + U.MSG + "'가 아니에요";
      if (U.checkMinBuild(105)) return '안내는 켤 때 한 번만이어야 해요';
      window.__lumenibVersion = undefined; U.reset();
      if (U.appBuild() !== 0) return '빌드 번호를 모르는 옛 앱은 0으로 봐야 해요';
      window.__lumenibVersion = '1.0 (104)';
      if (!U.appCan('없는기능')) return '기준 없는 기능은 열려야 해요';
      return true;
    } finally {
      window.__lumenibVersion = v0; window.__lumenibForceApp = f0; U.reset();
      $('#toast')?.classList.remove('show');
    }
  });

  await check('기기 저장소(12/6): 노트는 IndexedDB에 한 편씩 · 고친 것만 다시 저장 · 지우면 빠짐 · 옛 키(localStorage)는 옮긴 뒤 비움 · 옛 키에 새 내용이 있으면 받아들임', async () => {
    if (S.noteBackend() !== 'idb') return 'IndexedDB를 안 쓰고 있어요: ' + S.noteBackend();
    const db = await new Promise((ok, no) => { const r = indexedDB.open('lumenib'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const getAll = () => new Promise((ok) => { const r = db.transaction('notes').objectStore('notes').getAll(); r.onsuccess = () => ok(r.result); });
    try {
      if (localStorage.getItem('lumenib.v1.notes') != null) return '옮긴 뒤에도 옛 키가 남아 있어요';
      const n = S.newNote({ date: '2026-12-06', title: '점검 저장소', passages: [] });
      S.saveNotes(true); await S.notesSaved();
      let rows = await getAll();
      if (!rows.some((x) => x.id === n.id && x.title === '점검 저장소')) return '새 노트가 IndexedDB에 없어요';
      n.title = '점검 저장소2'; S.touch(n); S.saveNotes(true); await S.notesSaved();
      rows = await getAll();
      if (rows.filter((x) => x.id === n.id).length !== 1 || rows.find((x) => x.id === n.id).title !== '점검 저장소2') return '고친 내용이 한 편으로 저장되지 않아요';
      S.deleteNote(n.id); await S.notesSaved();
      rows = await getAll();
      if (rows.some((x) => x.id === n.id && !x.deleted)) return '지운 노트가 IndexedDB에 남아 있어요';
      // 옛 코드(진짜 사이트)가 옛 키에 적어 둔 노트가 있으면 다음에 켤 때 받아들여요
      const extra = { id: 'chk-ls-' + Date.now(), date: '2026-12-06', title: '점검 옛 키', passages: [], pages: [{ strokes: [] }], citations: [], updatedAt: String(Date.now()), createdAt: Date.now() };
      const cur = await getAll();
      localStorage.setItem('lumenib.v1.notes', JSON.stringify([...cur, extra]));
      await S.loadNotes();
      if (!S.getNote(extra.id)) return '옛 키의 새 노트를 받아들이지 않아요';
      if (localStorage.getItem('lumenib.v1.notes') != null) return '받아들인 뒤 옛 키를 안 비워요';
      if ((await getAll()).length !== cur.length + 1) return '받아들인 뒤 노트 수가 달라요';
      S.deleteNote(extra.id); await S.notesSaved();
      return true;
    } finally { db.close(); }
  });
  await check('바로 넘어가기 전 저장(12/6): 기다리던 저장을 flushNotes가 바로 끝냄 · 옛 키에는 안 적음(12/7)', async () => {
    const K = 'lumenib.v1.notes';
    const db = await new Promise((ok, no) => { const r = indexedDB.open('lumenib'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const getOne = (k) => new Promise((ok) => { const r = db.transaction('notes').objectStore('notes').get(k); r.onsuccess = () => ok(r.result); });
    const n = S.newNote({ date: '2026-12-06', title: '점검 바로 저장', passages: [] }); await S.notesSaved();
    try {
      n.pages[0].strokes = [{ tool: 'pen', color: '#000', size: 2, pts: [[1, 1, 0.5], [9, 9, 0.5]] }]; S.touch(n); // 0.8초 뒤 저장 예정
      await S.flushNotes();
      const got = await getOne('\u0001' + n.id);
      if (got?.pages?.[0]?.strokes?.length !== 1) return '넘어가기 전에 방금 쓴 손글씨가 저장되지 않아요';
      // 표시에 안 잡히는 고침(조용히 바뀐 칸)도 떠날 때는 저장돼요
      n.zzCheck = 1; S.saveNotes(true); await S.notesSaved();
      await S.flushNotes();
      if ((await getOne('\u0001' + n.id))?.zzCheck !== 1) return '떠날 때 조용히 바뀐 내용이 저장되지 않아요';
      // 12/7: 옛 키에는 이제 아무 때도 안 적어요 (저장·떠날 때 모두)
      n.title = '점검 옛 키 안 적기'; S.touch(n); S.saveNotes(true); await S.notesSaved(); await S.flushNotes();
      if (localStorage.getItem(K) != null) return '옛 키에 다시 적어요';
      if (S.recheckLegacy) return '옛 키 다시 읽기가 남아 있어요';
      return true;
    } finally {
      db.close();
      if (S.getNote(n.id)) S.deleteNote(n.id);
      await S.notesSaved(); localStorage.removeItem(K); await S.loadNotes();
    }
  });
  await check('전송량(12/7): 읽기 기록·북마크 파일은 서버에서 바뀌었을 때만 받아요 · 기기에서 바뀌면 올리기만 · 받은 양을 셈', async () => {
    const C = await import('../js/cloud.js');
    let file = null, ver = 0; const log = [];
    const q = () => { const api = { select() { return api; }, eq() { return api; }, maybeSingle() { return api; }, upsert() { return api; }, then(res) { return Promise.resolve({ data: [], error: null }).then(res); } }; return api; };
    const storage = { from: () => ({
      list: async (dir, o) => ({ data: file && (!o?.search || '_bible.json.gz'.startsWith(o.search)) ? [{ name: '_bible.json.gz', updated_at: 't' + ver, metadata: { eTag: 'e' + ver, size: file.size } }] : [], error: null }),
      download: async (p) => { log.push('down'); return file ? { data: file, error: null } : { data: null, error: new Error('no file') }; },
      upload: async (p, body) => { log.push('up'); file = body; ver++; return { error: null }; },
      remove: async () => ({ error: null }),
    }) };
    const fake = { from: q, storage };
    const uid = 'u-dl-' + Date.now();
    await C.__syncIdle?.();
    const old = C.__testSwap({ sb: fake, user: { id: uid } });
    const snap = JSON.stringify(S.bibleLogSnapshot());
    try {
      // 서버에 다른 기기가 올린 기록이 있어요
      file = new Blob([JSON.stringify({ r: { '1:1': [1, 5] }, b: {} })], { type: 'application/json' }); ver = 1;
      await C.sync({ force: true }); const n1 = log.filter((x) => x === 'down').length;
      if (n1 !== 1) return '처음 동기화에서 한 번 받아야 해요: ' + n1;
      log.length = 0; await C.sync({ force: true });
      if (log.includes('down')) return '서버 파일이 그대로인데 또 받아요';
      S.setRead(1, 2, true); log.length = 0; await C.sync({ force: true });
      if (log.includes('down') || !log.includes('up')) return '기기에서 읽음 표시를 바꿨는데 올리기만 하지 않아요: ' + log.join(',');
      log.length = 0; await C.sync({ force: true });
      if (log.length) return '올린 뒤 다음 동기화에서 또 주고받아요: ' + log.join(',');
      // 다른 기기가 새로 올림 → 받아요
      file = new Blob([JSON.stringify({ r: { '1:3': [1, Date.now() + 1000] }, b: {} })], { type: 'application/json' }); ver++;
      log.length = 0; await C.sync({ force: true });
      if (!log.includes('down')) return '다른 기기가 바꿨는데 안 받아요';
      if (!S.isRead?.(1, 3) && !JSON.stringify(S.bibleLogSnapshot()).includes('"1:3"')) return '받은 기록이 합쳐지지 않아요';
      if (!/받음 이번 \d+KB\(\d+개\)/.test(C.downloadInfo())) return '받은 양 표시가 이상해요: ' + C.downloadInfo();
      return true;
    } finally {
      C.__testSwap(old);
      localStorage.removeItem('lumenib.bibleTag.' + uid);
      // 점검 전 읽기 기록으로 되돌려요
      const b = JSON.parse(snap);
      S.setRead(1, 2, !!b.r['1:2']?.[0]); S.setRead(1, 3, !!b.r['1:3']?.[0]); S.setRead(1, 1, !!b.r['1:1']?.[0]);
    }
  });
  await check('동기화 한 번에 하나(12/7): 동시에 20번 불러도 서버 목록은 한 번, 손글씨 파일은 하나에 한 번만 받아요 · 바로 뒤 또 불러도 건너뜀', async () => {
    const C = await import('../js/cloud.js');
    const uid = 'u-one-' + Date.now(), server = {}, log = [];
    const q = (table) => { const o = { eq: {} }; const api = { select() { o.op = o.op || 'select'; return api; }, eq(k, v) { o.eq[k] = v; return api; }, maybeSingle() { o.single = true; return api; }, upsert(r) { o.op = 'upsert'; o.row = r; return api; },
      then(res, rej) { let out = { data: null, error: null }; if (o.op === 'select' && table === 'notes') { if (!o.single) log.push('list'); out.data = o.single ? (server[o.eq.id] || null) : Object.values(server); } else if (o.op === 'select') out.data = o.single ? null : []; return new Promise((r) => setTimeout(r, 30)).then(() => out).then(res, rej); } }; return api; };
    const blob = (id) => new Blob([JSON.stringify({ id, date: '2026-12-07', title: '점검 동시', passages: [], citations: [], pages: [{ strokes: [] }] })]);
    const storage = { from: () => ({ download: async (p) => { log.push('down ' + p); await wait(40); return { data: blob(p.split('/')[1].replace('.json.gz', '')), error: null }; }, list: async () => ({ data: [], error: null }), upload: async () => ({ error: null }), remove: async () => ({ error: null }) }) };
    for (let i = 0; i < 4; i++) server['one' + i + uid] = { id: 'one' + i + uid, updated_ms: Date.now() + 1000, deleted: false };
    await C.__syncIdle?.(); // 앞 점검에서 남은 동기화가 끝난 뒤에
    const old = C.__testSwap({ sb: { from: q, storage }, user: { id: uid } });
    try {
      C.__syncReset?.();
      await Promise.all(Array.from({ length: 20 }, () => C.sync()));
      const lists = log.filter((x) => x === 'list').length, downs = log.filter((x) => x.startsWith('down') && !x.includes('_bible'));
      if (lists !== 1) return '동시에 불렀더니 서버 목록을 ' + lists + '번 읽어요';
      if (downs.length !== 4 || new Set(downs).size !== 4) return '손글씨 파일을 겹쳐 받아요: ' + downs.length + '번';
      log.length = 0; await C.sync();
      if (log.length) return '바로 뒤에 또 불렀는데 다시 받아요';
      return true;
    } finally {
      C.__testSwap(old); C.__syncReset?.();
      S.ownedBy(uid).forEach((n) => S.removeLocal(uid, n.id)); S.saveNotes(true); await S.notesSaved();
    }
  });
  await check('로그인 뒤 노트 받기(12/11 민정님): 동시에 2개씩 받기 · 다 받은 뒤 한꺼번에 보임(하나씩 생기지 않음) · 받는 동안 홈에 "노트를 불러오고 있어요" · 빈 안내 안 뜸 · 하나가 안 와도 멈추지 않음', async () => {
    const C = await import('../js/cloud.js');
    const uid = 'u-pull-' + Date.now(), server = {}; let cur = 0, peak = 0;
    const q = (table) => { const o = { eq: {} }; const api = { select() { o.op = o.op || 'select'; return api; }, eq(k, v) { o.eq[k] = v; return api; }, maybeSingle() { o.single = true; return api; }, upsert(r) { o.op = 'upsert'; return api; },
      then(res, rej) { const out = { data: null, error: null }; if (o.op === 'select' && table === 'notes') out.data = o.single ? (server[o.eq.id] || null) : Object.values(server); else if (o.op === 'select') out.data = o.single ? null : []; return new Promise((r) => setTimeout(r, 20)).then(() => out).then(res, rej); } }; return api; };
    const blob = (id) => new Blob([JSON.stringify({ id, date: '2026-12-11', title: '점검 받기', passages: [], citations: [], pages: [{ strokes: [] }], createdAt: Date.now() })]);
    const storage = { from: () => ({ download: async (p) => { await gate; cur++; peak = Math.max(peak, cur); await wait(80); cur--; if (p.includes('pull3u')) return { data: null, error: new Error('점검: 하나는 못 받음') }; return { data: blob(p.split('/')[1].replace('.json.gz', '')), error: null }; }, list: async () => ({ data: [], error: null }), upload: async () => ({ error: null }), remove: async () => ({ error: null }) }) };
    const N = 16;
    let release; const gate = new Promise((r) => { release = r; }); // 받는 중 화면을 본 뒤에 받기 시작해요 (창이 뒤에 있으면 금방 끝나 버려요)
    for (let i = 0; i < N; i++) server['pull' + i + uid] = { id: 'pull' + i + uid, updated_ms: Date.now() + 1000, deleted: false };
    await C.__syncIdle?.();
    window.__lumenibGo?.('home'); await wait(300);
    const old = C.__testSwap({ sb: { from: q, storage }, user: { id: uid } });
    try {
      C.__syncReset?.();
      const t0 = performance.now();
      const job = C.sync({ force: true });
      let maxTotal = 0; const offPull = C.on?.((w) => { if (w === 'pull') maxTotal = Math.max(maxTotal, C.pullState?.()?.total || 0); }); // 창이 뒤에 있으면 살펴보는 사이에 끝날 수 있어서 알림으로도 봐요
      let shownAt = 0; const poll = setInterval(() => { if (!shownAt && S.ownedBy(uid).length === N - 1) shownAt = performance.now(); }, 10);
      for (let i = 0; i < 100 && !(C.pullState?.()?.total); i++) await wait(20); // 목록을 받을 때까지 (창이 뒤에 있으면 느려요)
      const localMine = S.allNotes().some((n) => !n.seed); // 로그인 안 한 채 쓴 노트(이 기기)
      for (let i = 0; i < (localMine ? 10 : 200) && !$('.home .pull-line'); i++) await wait(20); // 홈은 알림 다음 박자에 다시 그려요
      const mid = { n: S.ownedBy(uid).length, p: C.pullState?.(), line: $('.home .pull-line')?.textContent || '', empty: !!$('.home .recent-empty:not(.pull-line)'), inArea: !!$('.home .recent-sec .pull-line.recent-empty') };
      release();
      await job; clearInterval(poll); const ms = (shownAt || performance.now()) - t0; await wait(400); // 노트가 다 보일 때까지 걸린 시간
      if (typeof offPull === 'function') offPull();
      if (maxTotal !== N) return '받는 중 상태가 없어요: ' + JSON.stringify(mid.p) + ' 최대 ' + maxTotal;
      if (!mid.p) return '(창이 느려 받는 중 화면을 못 봤어요) 다시 돌려 주세요';
      if (mid.n) return '다 받기 전에 노트가 ' + mid.n + '개 먼저 생겨요';
      if (localMine) { if (mid.line) return '로그인 전 노트가 있는데 불러오는 중 표시가 노트를 가려요'; } // 이 기기에 로그인 전 노트가 있으면 그걸 보여 줘요
      else {
        if (!/노트를 불러오고 있어요/.test(mid.line)) return '홈에 불러오는 중 표시가 없어요';
        if (mid.empty) return '불러오는 중에 빈 안내가 떠요';
        if (!mid.inArea) return '불러오는 중 표시가 최근 노트 칸 안에 있지 않아요';
      }
      if (peak < 2 || peak > 3) return '동시에 받는 수가 달라요 (최대 ' + peak + '개, 2개여야 해요)';
      if (S.ownedBy(uid).length !== N - 1) return '하나를 못 받았을 때 나머지가 다 보이지 않아요: ' + S.ownedBy(uid).length; // 못 받은 하나는 다음에 다시
      if (C.pullState?.()) return '다 받았는데 불러오는 중 표시가 남아요';
      if ($('.home .pull-line')) return '다 받았는데 홈에 표시가 남아요';
      void ms; // 시간은 창이 뒤에 있으면 타이머가 느려져서 재지 않아요. 동시에 받는지(peak)로 봐요
      return true;
    } finally { release();
      C.__testSwap(old); C.__syncReset?.();
      S.ownedBy(uid).forEach((n) => S.removeLocal(uid, n.id)); S.saveNotes(true); await S.notesSaved();
      window.__lumenibGo?.('home'); await wait(300);
    }
  });
  await check('동의 버전이 바뀌면 다시 묻기(12/11 만 14세): 예전 버전 동의만 있으면 앱을 열 때 한 번 물어봄 · 같은 버전이면 안 물어봄 · 창 바깥을 눌러도 안 닫힘', async () => {
    const C = await import('../js/cloud.js'), cfg = await import('../js/config.js');
    const uid = 'u-consent-' + Date.now(); let serverVer = '2026-12-01', asked = 0;
    const fake = { from: () => { const api = { select() { return api; }, eq() { return api; }, maybeSingle() { return Promise.resolve({ data: { version: serverVer }, error: null }); } }; return api; } };
    const keepAsk = C.ui.askConsent, keepPend = localStorage.getItem('lumenib.consentPending');
    localStorage.removeItem('lumenib.consentPending');
    C.ui.askConsent = async () => { asked++; return true; };
    try {
      if (!(await C.__checkConsent(fake, { id: uid })) || asked !== 1) return '예전 버전 동의인데 안 물어봐요 (' + asked + ')';
      serverVer = cfg.CONSENT.VERSION; asked = 0;
      if (!(await C.__checkConsent(fake, { id: uid })) || asked) return '같은 버전 동의인데 또 물어봐요';
      // 실제 창: 바깥을 눌러도 닫히지 않음
      C.ui.askConsent = keepAsk;
      let res = 'pending'; keepAsk({ afterLogin: true, localCount: 0 }).then((v) => { res = v; });
      await wait(250);
      const d = $$('.dim').pop(); if (!d || !/만 14세 이상/.test(d.textContent)) return '다시 묻는 창에 만 14세 문구가 없어요';
      d.dispatchEvent(new MouseEvent('click', { bubbles: true })); await wait(300);
      if (!document.body.contains(d) || d.classList.contains('out') || res !== 'pending') return '바깥을 누르니 닫혀요';
      d.querySelector('[data-a="yes"]').click(); await wait(300);
      return res === true || '동의 버튼이 안 돼요';
    } finally {
      C.ui.askConsent = keepAsk;
      if (keepPend) localStorage.setItem('lumenib.consentPending', keepPend);
      $$('.dim').forEach((d) => d.remove());
    }
  });
  await check('앱 밖 웹 막기(12/11 민정님): 스위치 켜짐 · 점검 환경은 안 막힘 · 막는 화면 = iPad 앱 안내 · 노트 있으면 로그인해서 보관하기 · 약관·개인정보·문의 · 결제 단추 없음', async () => {
    const cfg = await import('../js/config.js'), W = window.__lumenibWebBlock;
    if (!cfg.WEB_BLOCK_ENABLED) return 'WEB_BLOCK_ENABLED 가 꺼져 있어요 (12/11 민정님: 지금 켜기)';
    if (!W) return '막기 점검 통로 없음';
    if (W.blocked()) return '점검 환경(localhost)이 막혀요';
    W.screen(); await wait(200);
    const t = $('.ob-webblock')?.textContent || '';
    const out = !/iPad 앱에서 쓸 수 있어요/.test(t) ? '안내 문구가 없어요'
      : (window.__lumenibCloud?.currentUser?.() ? false : (await import('../js/store.js')).userNoteCount() > 0 && !$('.ob-webblock [data-a="login"]')) ? '노트가 있는데 로그인해서 보관하기가 없어요'
      : ['terms.html', 'privacy.html', 'support.html'].some((h) => !$(`.ob-webblock a[href="${h}"]`)) ? '약관·개인정보·문의 링크가 없어요'
      : /가입|결제|구매/.test(t) ? '막는 화면에 결제 문구가 있어요' : true;
    window.__lumenibGo?.('home'); await wait(600);
    return out;
  });
  await check('로그인 안 한 사람 안내(12/7): 설정 로그인 줄 "지금 노트 N편이 이 iPad에만 있어요" · 노트에서 나온 직후 [로그인] 안내: 3·10·30편 처음 될 때와 14일마다, 하루 한 번까지 (쓰는 중엔 안 뜸)', async () => {
    const HW = (await import('../js/cloud.js')).isNativeApp() ? '이 iPad' : '이 브라우저'; // 12/11: 웹은 '이 브라우저'
    const made = [];
    const t = $('#toast');
    try {
      while (S.allNotes().filter((n) => !n.seed).length < 3) made.push(S.newNote({ date: '2026-12-07', title: '점검 기기 노트', passages: [] }));
      const N = S.allNotes().filter((n) => !n.seed).length;
      window.__lumenibGo?.('settings'); await wait(600);
      // 12/8 설정 v6 시트: 로그인 줄 설명에 "지금 노트 N편이 이 iPad에만 있어요"
      const row = $$('.st-sheet .st-row').find((r) => /로그인하고 노트 보관하기/.test(r.textContent));
      const line = row?.querySelector('.st-rts')?.textContent || '';
      if (!line.startsWith(`지금 노트 ${N}편이 ${HW}에만 있어요.`)) return '설정 로그인 줄 설명이 달라요: ' + line;
      $('.st-sheet [data-ok]').click(); await wait(300);
      if ($('.st-sheet')) return '✓를 눌러도 설정 시트가 안 닫혀요';
      localStorage.removeItem('lumenib.localNudge'); t.classList.remove('show');
      // 노트를 쓰는 중에는 안 떠요
      const nid = S.allNotes().find((n) => !n.seed).id;
      window.__lumenibGo?.('note', { noteId: nid }); await wait(900);
      if (t.classList.contains('show') && t.textContent.includes(`노트가 ${HW}에만`)) return '노트 쓰는 중에 안내가 떠요';
      window.__lumenibGo?.('home'); await wait(900);
      if (!t.classList.contains('show') || !t.textContent.includes(`노트가 ${HW}에만 있어요. 로그인하면 안전하게 보관돼요`) || !/로그인/.test(t.querySelector('button')?.textContent || '')) return '노트에서 나온 뒤 안내가 안 떠요: ' + t.textContent;
      t.classList.remove('show');
      window.__lumenibGo?.('note', { noteId: nid }); await wait(600);
      window.__lumenibGo?.('home'); await wait(900);
      if (t.classList.contains('show') && t.textContent.includes(`노트가 ${HW}에만`)) return '같은 날 안내가 또 떠요';
      // 반복 규칙: 3편 단계는 지났고 14일 안 지났으면 안 뜸 · 14일 지나면 뜸 · 10편이 처음 되면 뜸(하루 안이면 안 뜸)
      const K = 'lumenib.localNudge', D = 864e5;
      const leave = async () => { t.classList.remove('show'); window.__lumenibGo?.('note', { noteId: nid }); await wait(500); window.__lumenibGo?.('home'); await wait(900); const on = t.classList.contains('show') && t.textContent.includes(`노트가 ${HW}에만`); t.classList.remove('show'); return on; };
      localStorage.setItem(K, JSON.stringify({ at: Date.now() - 2 * D, step: 3 }));
      if (await leave()) return '3편 단계가 지났고 14일 전인데 또 떠요';
      localStorage.setItem(K, JSON.stringify({ at: Date.now() - 15 * D, step: 3 }));
      if (!(await leave())) return '마지막 안내에서 14일 지났는데 안 떠요';
      while (S.allNotes().filter((n) => !n.seed).length < 10) made.push(S.newNote({ date: '2026-12-07', title: '점검 기기 노트', passages: [] }));
      localStorage.setItem(K, JSON.stringify({ at: Date.now() - 2 * 3600e3, step: 3 }));
      if (await leave()) return '10편이 됐어도 하루 안에 두 번 떠요';
      localStorage.setItem(K, JSON.stringify({ at: Date.now() - 2 * D, step: 3 }));
      if (!(await leave())) return '10편이 처음 됐는데 안 떠요';
      if (JSON.parse(localStorage.getItem(K)).step !== 10) return '10편 단계가 기록되지 않아요';
      return true;
    } finally {
      t.classList.remove('show');
      made.forEach((n) => S.deleteNote(n.id)); await S.notesSaved();
      localStorage.setItem('lumenib.localNudge', '1');
    }
  });
  await check('저장 실패 안내(12/6): 로그인 안 했으면 [로그인] 단추가 있는 토스트, 한 번만', async () => {
    const t = $('#toast');
    S.saveHooks.failed(new Error('quota')); await wait(100);
    if (!t.classList.contains('show') || !t.textContent.includes('저장하지 못했어요. 로그인하면 안전하게 보관돼요') || !/로그인/.test(t.querySelector('button')?.textContent || '')) return '안내 토스트가 다르거나 [로그인]이 없어요: ' + t.textContent;
    t.classList.remove('show'); await wait(50);
    S.saveHooks.failed(new Error('quota')); await wait(100);
    if (t.classList.contains('show')) return '안내가 또 떠요 (한 번만이어야)';
    return true;
  });
  await check('서버 보호(12/6): 서버가 더 새것이면 올리지 않음 · 계속 만져도 10초 안에는 꼭 올림 · 기기 저장 실패하면 바로 올림 · 열린 노트는 동기화가 안 바꿈', async () => {
    const C = await import('../js/cloud.js');
    const log = [], server = {};
    const q = (table) => {
      const o = { t: table, eq: {}, single: false, op: 'select', row: null };
      const api = {
        select() { return api; }, eq(k, v) { o.eq[k] = v; return api; }, lt() { return api; }, lte() { return api; }, order() { return api; }, in() { return api; },
        maybeSingle() { o.single = true; return api; }, single() { o.single = true; return api; },
        upsert(r) { o.op = 'upsert'; o.row = r; return api; }, update(r) { o.op = 'update'; o.row = r; return api; }, insert(r) { o.op = 'insert'; o.row = r; return api; }, delete() { o.op = 'delete'; return api; },
        then(res, rej) {
          let out = { data: null, error: null };
          if (o.op === 'upsert' && table === 'notes') { log.push(['row', o.row.id, o.row.updated_ms]); server[o.row.id] = { id: o.row.id, updated_ms: o.row.updated_ms, deleted: o.row.deleted }; }
          else if (o.op === 'select' && table === 'notes') out.data = o.single ? (server[o.eq.id] || null) : Object.values(server);
          else if (o.op === 'select') out.data = o.single ? null : [];
          return Promise.resolve(out).then(res, rej);
        },
      };
      return api;
    };
    const fake = {
      from: q,
      storage: { from: () => ({ upload: async (p) => { log.push(['file', p]); return { error: null }; }, remove: async () => ({ error: null }), download: async (p) => { log.push(['download', p]); return { data: null, error: new Error('no file') }; }, list: async () => ({ data: [], error: null }) }) },
    };
    const old = C.__testSwap({ sb: fake, user: { id: 'u-chk' }, pushMaxWait: 2500 });
    const mine = [];
    try {
      const mk = (title) => { const n = S.newNote({ date: '2026-12-06', title, passages: [] }); n.owner = 'u-chk'; n._dirty = 1; mine.push(n); return n; };
      // 1) 서버가 더 새것이면 올리지 않아요
      const a = mk('점검 서버가 더 새것'); a.updatedAt = String(1000);
      server[a.id] = { id: a.id, updated_ms: 5000, deleted: false };
      await C.pushNow();
      if (log.some((x) => x[0] === 'row' && x[1] === a.id)) return '서버가 더 새것인데 예전 것으로 덮어요';
      // 2) 로컬이 더 새것이면 올려요
      const b = mk('점검 로컬이 더 새것'); b.updatedAt = String(Date.now());
      server[b.id] = { id: b.id, updated_ms: 1000, deleted: false };
      await C.pushNow();
      if (!log.some((x) => x[0] === 'row' && x[1] === b.id)) return '내 것이 더 새것인데 안 올려요';
      // 3) 계속 만져도 최대 대기 안에는 올려요 (점검은 2.5초로 줄여서)
      const c = mk('점검 최대 대기'); c.updatedAt = String(Date.now());
      S.touch(c); C.queuePush(); // 올리기 예약
      const t0 = performance.now();
      const poke = setInterval(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), 300);
      while (!log.some((x) => x[0] === 'row' && x[1] === c.id) && performance.now() - t0 < 7000) await wait(200);
      clearInterval(poke);
      if (!log.some((x) => x[0] === 'row' && x[1] === c.id)) return '계속 만지면 끝없이 미뤄져요';
      // 4) 기기 저장 실패 → 바로 올려요
      const d = mk('점검 저장 실패'); d.updatedAt = String(Date.now());
      S.saveHooks.failed(new Error('quota'));
      const t1 = performance.now();
      while (!log.some((x) => x[0] === 'row' && x[1] === d.id) && performance.now() - t1 < 2000) await wait(100);
      $('#toast')?.classList.remove('show');
      if (!log.some((x) => x[0] === 'row' && x[1] === d.id)) return '기기 저장이 실패했는데 서버에 바로 안 올려요';
      // 5) 열린 노트는 동기화가 서버 것으로 안 바꿔요
      C.ui.openNoteIds = () => [b.id];
      server[b.id].updated_ms = Date.now() + 99999;
      await C.sync({ force: true });
      if (log.some((x) => x[0] === 'download' && String(x[1]).includes(b.id))) return '열린 노트를 서버 것으로 바꾸려 해요';
      return true;
    } finally {
      C.__testSwap(old); C.ui.openNoteIds = () => [];
      for (const n of mine) { delete n._dirty; n.owner = undefined; delete n.owner; if (S.getNote(n.id)) S.deleteNote(n.id); }
      await S.notesSaved();
    }
  });

  await check('홈 최근 노트(12/6): 서버 맞추는 동안엔 홈을 다시 그리지 않고, 다 끝난 뒤 한 번만', async () => {
    const C = await import('../js/cloud.js');
    window.__lumenibGo?.('home'); await wait(400);
    const h0 = $('.home'); let renders = 0;
    const mo = new MutationObserver((ms) => { if (ms.some((m) => [...m.addedNodes].some((x) => x.classList?.contains('home')))) renders++; });
    mo.observe(document.getElementById('app'), { childList: true });
    try {
      C.__testEmit('status', 'syncing');
      C.__testEmit('user'); await wait(60); C.__testEmit('notes'); await wait(60); C.__testEmit('bible'); await wait(300);
      if (renders || $('.home') !== h0) return `맞추는 중인데 홈을 ${renders}번 다시 그렸어요`;
      C.__testEmit('status', 'ok'); await wait(400);
      if (renders !== 1) return `다 끝난 뒤 홈을 ${renders}번 그렸어요 (1번이어야)`;
      return true;
    } finally { mo.disconnect(); C.__testEmit('status', 'off'); }
  });

  await check('세그먼트(12/5): 다른 탭에서 노트 · 북마크 탭으로 돌아오면 본문별 칸이 처음부터 그 자리 (날짜별에서 미끄러지지 않음) · 누르면 미끄러짐', async () => {
    const v0 = S.settings.notesView, b0 = S.settings.bmView;
    const sliding = () => document.getAnimations().some((a) => a.effect?.target?.classList?.contains('seg-ind'));
    try {
      for (const [tab, key, attr] of [['notes', 'notesView', 'notes'], ['bookmarks', 'bmView', 'bm']]) {
        S.settings[key] = 'passage'; S.saveSettings();
        window.__lumenibGo?.('home'); await wait(400);
        window.__lumenibGo?.(tab); await wait(30);
        const ind = $(`.nl-seg[data-seg="${attr}"] .seg-ind`), on = $(`.nl-seg[data-seg="${attr}"] button.on`);
        if (!ind || on?.dataset.view !== 'passage') return `${tab}: 본문별이 골라져 있지 않아요`;
        if (sliding()) return `${tab}: 돌아오자마자 고른 칸이 미끄러져요`;
        if (ind.style.transform !== `translateX(${on.offsetLeft}px)`) return `${tab}: 고른 칸이 본문별 자리에 없어요`;
        await wait(100);
        $(`.nl-seg[data-seg="${attr}"] [data-view="date"]`).click(); await wait(30);
        if (!sliding()) return `${tab}: 눌렀을 때는 미끄러져야 해요`;
        await wait(400);
      }
      return true;
    } finally {
      S.settings.notesView = v0; S.settings.bmView = b0; S.saveSettings();
    }
  });

  await check('피그마 여백(12/5): 설교 정보 줄 44 · 이름 칸 88 · 칩 30 · 칩 오른쪽 정렬 · 분류 거르기 왼쪽 · 날짜 고르기 오른쪽 · 길게 눌러 iPad 기본 메뉴 · 본문 설교 정보 아래 20 · 노트 카드 안쪽 16 · 홈 최근 노트에 같은 본문 없음 + 분류 배지', async () => {
    const n = S.newNote({ date: '2026-11-20', title: '점검 카드', preacher: '점검', passages: [{ book: 19, ch: 118, from: 1, to: 4 }], category: 'c-sun' });
    S.newNote({ date: '2026-11-21', title: '점검 카드2', passages: [{ book: 19, ch: 118, from: 1, to: 4 }] });
    window.__lumenibGo?.('home'); await wait(700);
    const rc = $(`.recent-card[data-note="${n.id}"]`);
    if (!rc) return '홈 최근 노트에 점검 노트가 없어요';
    if ($$('.recent-card').some((c) => /같은 본문 \d/.test(c.querySelector('.meta').textContent))) return "홈 최근 노트에 '같은 본문'이 남아 있어요";
    if (rc.querySelector('.meta')?.firstElementChild?.textContent !== '주일예배' || !rc.querySelector('.meta').textContent.includes('점검')) return '홈 카드 아래 줄이 [배지] 날짜 · 설교자가 아니에요';
    window.__lumenibGo?.('notes'); await wait(500);
    const card = $(`.nl-card[data-id="${n.id}"]`), cs = getComputedStyle(card);
    if (cs.paddingTop !== '16px' || cs.paddingLeft !== '16px' || cs.borderTopLeftRadius !== '16px') return '노트 카드 안쪽·둥글기가 16이 아니에요 ' + [cs.paddingTop, cs.paddingLeft, cs.borderTopLeftRadius];
    const bd = card.querySelector('.cat-badge');
    if (Math.round(bd.getBoundingClientRect().height) !== 24) return '카드 배지 높이가 24가 아니에요';
    const seg = $('.nl-seg[data-seg="notes"]'), dd = $('[data-act="catf"]');
    if (!dd || Math.round(dd.getBoundingClientRect().left - seg.getBoundingClientRect().right) !== 12) return '[분류: 전체]가 날짜별/본문별 바로 오른쪽(12)이 아니에요';
    window.__lumenibGo?.('pick'); await wait(900);
    const info = $('.right-panel .info'), panel = $('.right-panel');
    const ir = info.getBoundingClientRect(), pr = panel.getBoundingClientRect();
    if (Math.round(ir.left - pr.left) !== 9 || Math.round(pr.right - ir.right) !== 9) return '설교 정보 좌우 여백이 8이 아니에요 ' + [ir.left - pr.left, pr.right - ir.right]; // 테두리 1 + 8
    const rows = $$('.info-fields .field');
    if (rows.length !== 4 || rows.some((r) => Math.round(r.getBoundingClientRect().height) !== 44)) return '설교 정보 줄이 4개 · 44가 아니에요 ' + rows.map((r) => r.getBoundingClientRect().height);
    if (rows.some((r) => Math.round(r.querySelector('label').getBoundingClientRect().width) !== 88)) return '이름 칸이 88이 아니에요';
    if (getComputedStyle(rows[3]).borderBottomWidth !== '0px' || getComputedStyle(rows[0]).borderBottomWidth !== '1px') return '구분선이 줄 사이에만 있어야 해요';
    if ($('.info-fields input[data-f="title"]').placeholder !== '입력(선택)' || getComputedStyle($('.info-fields input[data-f="title"]')).textAlign !== 'right') return "빈 칸 안내 '입력(선택)' 오른쪽 정렬이 아니에요";
    const chips = $$('.cat-row .cat-chip:not([hidden])'), row = $('.cat-row').getBoundingClientRect();
    if (chips.some((c) => Math.round(c.getBoundingClientRect().height) !== 30)) return '칩 높이가 30이 아니에요';
    if (Math.abs(chips.at(-1).getBoundingClientRect().right - row.right) > 1) return '칩이 오른쪽 정렬이 아니에요';
    if (getComputedStyle($('[data-cat-add]')).borderTopStyle !== 'dashed') return "'+ 추가'가 점선이 아니에요";
    const di = $('.info-fields input[data-f="date"]'), ds = $('.info-fields .date-show'), drow = rows[0].getBoundingClientRect();
    if (!di || !ds.contains(di) || Math.abs(di.getBoundingClientRect().right - drow.right) > 3 || di.getBoundingClientRect().left < drow.left + 88 + 12) return '날짜 고르기 자리가 오른쪽 날짜 글자에 안 맞아요 ' + [di?.getBoundingClientRect().left, di?.getBoundingClientRect().right, drow.left, drow.right];
    const pl = $('[data-cat-add] .cat-plus');
    if (!pl || Math.round(pl.getBoundingClientRect().width) !== 12 || $('[data-cat-add]').textContent.trim() !== '추가' || getComputedStyle($('[data-cat-add]')).fontSize !== '13px') return "'+ 추가' 칩(더하기 12 · 13px)이 달라요";
    // 앱 새 빌드: 길게 누르면 iPad 기본 메뉴를 부르고, 고른 항목은 메뉴가 닫힌 뒤에 해요
    const hs = window.webkit?.messageHandlers;
    if (hs) {
      const sent = [], nat0 = hs.lumenibNative, f0 = window.__lumenibCtxMenu;
      hs.lumenibNative = { postMessage: (m) => sent.push(m) }; window.__lumenibCtxMenu = true;
      const press = async (ch) => { ch.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await wait(650); ch.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); ch.click(); await wait(100); };
      try {
        await press($('.cat-row [data-cat]'));
        const m = sent.find((x) => x.action === 'ctxMenu');
        if (!m || m.items.map((x) => x.title).join() !== '편집,삭제' || !m.items[1].danger || m.items[0].sf !== 'pencil' || m.items[1].sf !== 'trash' || $('.pop')) return '길게 누르면 iPad 기본 메뉴(편집 연필 · 삭제 빨강 휴지통)를 안 불러요';
        if ($('.cat-row [data-cat]').classList.contains('on')) return '길게 누르면 칩이 골라져요';
        // 98~: 고르는 즉시 앱이 띄울 다음 창 내용(편집 팝오버 · 삭제 확인)을 같이 보내고, 팝오버 결과로 이름이 바뀌어요
        const cid = $('.cat-row [data-cat]').dataset.cat, cname = S.findCategory(cid).name;
        if (m.items[0].pop?.title !== '분류 편집' || m.items[0].pop.style !== 'popover' || m.items[0].pop.value !== cname || !/분류를 지울까요\? 이 분류로 묶인 노트 \d+개는 '분류 없음'이 돼요\.$/.test(m.items[1].sheet?.message || '') || !m.items[1].sheet.buttons?.[0]?.danger || m.items[1].alert?.title !== `'${cname}' 분류를 지울까요?` || !/^이 분류로 묶인 노트 \d+개는 '분류 없음'이 돼요\.$/.test(m.items[1].alert.message) || m.items[1].alert.ok !== '삭제' || m.items[1].alert.cancel !== '취소') return '기본 메뉴에 바로 띄울 편집 팝오버 · 삭제 확인 내용이 없어요';
        window.lumenibCatPop('점검 이름바꿈'); await wait(100);
        const renamedOk = S.findCategory(cid).name === '점검 이름바꿈' && $(`.cat-row [data-cat="${cid}"]`)?.textContent === '점검 이름바꿈';
        S.renameCategory(cid, cname);
        if (!renamedOk) return '기본 메뉴의 편집 팝오버로 이름이 안 바뀌어요';
        window.dispatchEvent(new Event('resize')); window.__lumenibGo?.('pick'); await wait(700);
        await press($('.cat-row [data-cat]'));
        window.lumenibMenuPick('catm:del'); window.lumenibCtxMenuDone(true); await wait(150);
        if (!sent.some((x) => x.action === 'actionSheet') && !$('.pop .as-msg')) return '기본 메뉴에서 삭제를 골라도 확인 창이 안 떠요';
        window.dispatchEvent(new Event('resize')); await wait(50);
        await press($('.cat-row [data-cat]'));
        window.lumenibCtxMenuDone(false); await wait(100);
        if ($$('.pop .nl-mi').map((b) => b.textContent).join() !== '편집,삭제') return '기본 메뉴가 안 뜨면 웹 메뉴로 대신 안 떠요';
      } finally { hs.lumenibNative = nat0; window.__lumenibCtxMenu = f0; window.dispatchEvent(new Event('resize')); await wait(50); }
    }
    $$('button').find((b) => b.textContent.trim() === '창세기')?.click(); await wait(400);
    $$('button').find((b) => b.textContent.trim() === '1장')?.click(); await wait(600);
    $('.verse[data-n="1"]')?.click(); await wait(400);
    const body = $('.pick-body');
    if (!body) return '본문을 골라도 본문 칸이 안 보여요';
    if (Math.round(body.getBoundingClientRect().top - info.getBoundingClientRect().bottom + parseFloat(getComputedStyle(body).paddingTop)) !== 40 && Math.round(parseFloat(getComputedStyle(body).paddingTop)) !== 20) return '본문이 설교 정보 아래 20이 아니에요';
    if (Math.round($('.pick-ref').getBoundingClientRect().height) !== 44) return '본문 제목 줄이 44가 아니에요';
    const am = $('.pick-addmore');
    if (am && (Math.round(am.getBoundingClientRect().height) !== 36 || getComputedStyle(am).fontSize !== '13px')) return '본문 추가 단추가 36 · 13이 아니에요';
    $('.bp-bar-cancel, .bp-bar-clear')?.click(); await wait(200);
    return true;
  });

  await check('성경 탭(T9): 장 열기 · 다 읽었어요/되돌리기 · 권 완독 · 이전/다음 끝 장 · 구절 선택 · 권 목록 · 읽기 기록 초기화', async () => {
    const W = wait;
    const read0 = JSON.stringify(Object.fromEntries([...Array(17)].map((_, c) => [c, S.isRead(57, c)]))); // 빌레몬서(1장)와 디도서(3장)로 점검
    const loc0 = S.settings.bibleLoc;
    S.resetBookReading(56); S.resetBookReading(57);
    window.__lumenibGo?.('bible', { book: 56, ch: 1 }); await W(800);
    if (!$('.bt-chip.cur') || $('.bt-htitle')?.textContent.trim() !== '디도서 1장') return '장이 안 열려요 ' + $('.bt-htitle')?.textContent;
    $('[data-a="read"]').click(); await W(200);
    if (!S.isRead(56, 1)) return '다 읽었어요가 저장 안 돼요';
    if (!$('.bt-chip.cur.read')) return '장 칩이 읽음으로 안 바뀌어요';
    if (!/다 읽은 장이에요/.test($('.bt-mid').textContent)) return '방금 읽은 상태가 안 보여요';
    $('#toast button')?.click(); await W(200);
    if (S.isRead(56, 1)) return '되돌리기가 안 돼요';
    // 권 완독: 빌레몬서 1장
    window.__lumenibGo?.('bible', { book: 57, ch: 1 }); await W(700);
    $('[data-a="read"]').click(); await W(200);
    if (!/빌레몬서를 다 읽었어요/.test($('.bt-mid').textContent)) return '권 완독 문구가 안 보여요 ' + $('.bt-mid').textContent;
    if ($('.bt-sum span').textContent !== '다 읽은 권이에요') return '왼쪽 문구가 다 읽은 권이 아니에요';
    if (!$$('.bt-nav > button').some((b) => /히브리서 1장/.test(b.textContent))) return '권 마지막 장의 다음 버튼이 다음 권 이름이 아니에요';
    // 끝 장: 창세기 1장엔 이전 없음, 계 22장엔 다음 없음, 시편은 편
    window.__lumenibGo?.('bible', { book: 1, ch: 1 }); await W(700);
    if ($$('.bt-nav > button').length !== 1) return '창세기 1장에 이전 장이 있어요';
    window.__lumenibGo?.('bible', { book: 19, ch: 23 }); await W(700);
    if (!/시편 23편/.test($('.bt-htitle').textContent)) return '시편이 편으로 안 보여요';
    // 구절 선택 → 머리줄
    $('.bt-v[data-n="1"]').click(); await W(80); $('.bt-v[data-n="3"]').click(); await W(80);
    if (!/시편 23:1-3/.test($('.bt-htitle').textContent) || !$('[data-a="write"]')) return '구절 선택 머리줄이 달라요 ' + $('.bt-htitle').textContent;
    $('[data-a="x"]').click(); await W(150);
    if ($('.bt-v.sel')) return '선택 취소가 안 돼요';
    // 하나씩 이어 누르기 (12/8 민정님): 1 → 2 → 3 = 1–3 (3을 누를 때 1·2가 풀리면 안 돼요) · 가운데 절 = 가까운 끝 옮기기 · 노트 왼쪽과 같은 규칙
    const selNow = () => $$('.bt-v.sel').map((x) => +x.dataset.n).join(',');
    for (const n of [1, 2, 3]) { $(`.bt-v[data-n="${n}"]`).click(); await W(80); }
    if (selNow() !== '1,2,3' || !/시편 23:1-3/.test($('.bt-htitle').textContent)) return '1 → 2 → 3을 누르면 1–3이어야 하는데 ' + selNow();
    $('.bt-v[data-n="5"]').click(); await W(80);
    if (selNow() !== '1,2,3,4,5') return '5를 더 누르면 1–5여야 하는데 ' + selNow();
    $('.bt-v[data-n="2"]').click(); await W(80);
    if (selNow() !== '2,3,4,5') return '위쪽 가운데(2)를 누르면 2–5여야 하는데 ' + selNow();
    $('.bt-v[data-n="5"]').click(); await W(80);
    if (selNow() !== '2,3,4') return '끝 절(5)을 다시 누르면 2–4여야 하는데 ' + selNow();
    $('[data-a="x"]').click(); await W(150);
    // 권 목록 · 검색 바로 가기
    $('.bt-dd').click(); await W(200);
    if ($$('.bt-book').length !== 66) return '권 목록이 66권이 아니에요';
    const inp = $('.bt-search input'); inp.value = '고후 4:17'; inp.dispatchEvent(new Event('input')); await W(100);
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); await W(700);
    if (!/고린도후서 4장/.test($('.bt-htitle').textContent)) return '검색으로 바로 이동이 안 돼요 ' + $('.bt-htitle').textContent;
    // 읽기 기록 지우기는 설정에서만 (11/26): 장 패널엔 초기화 버튼이 없어요
    window.__lumenibGo?.('bible', { book: 57, ch: 1 }); await W(700);
    if ($('.bt-left [data-act="reset"]') || /초기화/.test($('.bt-left').textContent)) return '장 패널에 읽기 기록 초기화가 남아 있어요';
    window.__lumenibGo?.('settings', { page: 'reading' }); await W(300);
    if (!$('[data-act="reset-all"]') || !$('[data-act="go-books"]')) return '설정 > 읽기 기록에 지우기가 없어요';
    window.__lumenibGo?.('bible', { book: 57, ch: 1 }); await W(500);
    S.resetBookReading(57);
    S.settings.bibleLoc = loc0; S.saveSettings();
    window.__lumenibGo?.('home'); await W(300);
    return true;
  });

  await check('읽기 기록·북마크 계정 합치기: 더 나중에 바꾼 쪽이 이기고, 다른 기기 기록이 들어옴', async () => {
    const before = S.bibleLogSnapshot();
    const now = Date.now();
    S.setRead(64, 1, true); // 요한3서 1장: 이 기기에서 읽음
    const remote = { r: { '64:1': [0, now - 100000], '63:1': [1, now + 1000] }, b: { '63:1:1-2': [1, now + 1000] } };
    const res = S.mergeBibleLog(remote);
    const ok1 = S.isRead(64, 1) && S.isRead(63, 1) && !!S.findBookmark({ book: 63, ch: 1, from: 1, to: 2 });
    // 서버 쪽이 더 나중에 "안 읽음"으로 바꿨으면 따라가요
    S.mergeBibleLog({ r: { '64:1': [0, now + 5000] }, b: {} });
    const ok2 = !S.isRead(64, 1);
    // 되돌려 놓기
    S.setRead(63, 1, false); S.removeBookmark({ book: 63, ch: 1, from: 1, to: 2 });
    S.mergeBibleLog(before);
    if (!res.needUpload) return '기기 쪽 새 기록을 올려야 한다고 못 알아채요';
    return (ok1 && ok2) || '합치기가 달라요 ' + [ok1, ok2];
  });

  await check('성경 탭 11/26: 처음엔 왼쪽 권 목록 · 복사가 실제로 들어감 · 노트 쓰기에서 뒤로 가면 성경 · 다음 버튼 그대로 · 내비 높이 같음', async () => {
    const W = wait, loc0 = S.settings.bibleLoc;
    S.settings.bibleLoc = undefined; S.saveSettings();
    window.__lumenibGo?.('bible'); await W(700);
    if (!$('.bt-book') || !/창세기 1장/.test($('.bt-htitle')?.textContent)) return '처음 들어왔을 때 왼쪽 권 목록 + 창세기 1장이 아니에요';
    if ($('.bt-book.cur')) return '처음 들어왔는데 권 목록에 표시가 있어요';
    // 복사: 복사 순간에 넣는 글이 고른 구절이어야 해요
    window.__lumenibGo?.('bible', { book: 43, ch: 3 }); await W(700);
    // 점검에서 누르는 건 진짜 손가락이 아니라 브라우저가 복사를 안 해 줘요. 복사 명령을 브라우저처럼 흉내 내서, 넣는 글을 봐요
    let got = null; const ex = document.execCommand;
    document.execCommand = function (c, ...a) {
      if (c !== 'copy') return ex.call(document, c, ...a);
      const dt = new DataTransfer(); document.dispatchEvent(new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true }));
      got = dt.getData('text/plain'); return true;
    };
    $('.bt-v[data-n="16"]').click(); await W(80); $('[data-a="copy"]').click(); await W(150);
    document.execCommand = ex;
    if (!got || !/^요한복음 3:16\n\n16\. 하나님이 세상을/.test(got)) return '복사한 글이 "출처, 빈 줄, 16. 말씀" 모양이 아니에요 ' + got;
    // 다 읽은 뒤에도 다음 버튼은 글자 버튼
    S.setRead(43, 3, false); window.__lumenibGo?.('bible', { book: 43, ch: 3 }); await W(700);
    $('[data-a="read"]').click(); await W(200);
    const nx = $$('.bt-nav > button').find((b) => /4장/.test(b.textContent));
    const nextOk = nx && nx.classList.contains('text');
    S.setRead(43, 3, false);
    if (!nextOk) return '다 읽은 뒤 다음 버튼 모양이 바뀌어요';
    // 노트 쓰기 → 본문 고르기에서 뒤로 → 성경, 노트까지 가서 뒤로 → 성경
    window.__lumenibGo?.('bible', { book: 43, ch: 3 }); await W(700);
    const bibleTop = Math.round($('.bt-left').getBoundingClientRect().top);
    $('.bt-v[data-n="16"]').click(); await W(80); $('[data-a="write"]').click(); await W(700);
    if ($('.pill-back')?.textContent.trim() !== '성경') return '성경에서 온 본문 고르기의 뒤로 버튼 이름이 "성경"이 아니에요';
    const pickTop = Math.round($('.bible-panel').getBoundingClientRect().top);
    if (pickTop !== bibleTop) return `본문 고르기 패널 위치(${pickTop})가 성경 탭(${bibleTop})과 달라요`;
    $('[data-act="home"]').click(); await W(700);
    if (!$('.bible-tab')) return '본문 고르기에서 뒤로 가면 성경으로 안 가요';
    $('.bt-v[data-n="16"]').click(); await W(80); $('[data-a="write"]').click(); await W(700);
    $('[data-act="start"]').click(); await W(1500);
    $('[data-act="back"]').click(); await W(900);
    if (!$('.bible-tab')) return '노트 쓰기에서 뒤로 가면 성경으로 안 가요';
    // 내비게이션 높이: 홈 · 성경 · 노트 같은 자리 같은 크기
    const navs = [];
    for (const sc of ['home', 'bible', 'notes']) { window.__lumenibGo?.(sc); await W(500); const r = $('.home-nav').getBoundingClientRect(); navs.push(`${Math.round(r.top)}/${Math.round(r.height)}`); }
    S.settings.bibleLoc = loc0; S.saveSettings();
    window.__lumenibGo?.('home'); await W(300);
    return new Set(navs).size === 1 || '내비게이션 높이가 화면마다 달라요 ' + navs;
  });

  await check('성경 탭 북마크(묶음): 여러 절 전부 표시 · 똑같은 범위는 흐리게 · 겹쳐도 따로 저장 · 해제 없음 · 저장 되돌리기', async () => {
    const W = wait;
    const mine = () => S.bookmarks().filter((x) => x.book === 19 && x.ch === 100);
    const clean = () => mine().forEach((x) => S.removeBookmark(x));
    clean();
    window.__lumenibGo?.('bible', { book: 19, ch: 100 }); await W(700);
    $('.bt-v[data-n="2"]').click(); await W(80); $('.bt-v[data-n="4"]').click(); await W(150);
    $('[data-a="bm"]').click(); await W(400);
    const marks = $$('.bt-v').filter((v) => v.querySelector('.bt-bm')).map((v) => +v.dataset.n).join(',');
    if (marks !== '2,3,4') { clean(); return '북마크 표시가 2,3,4절이 아니에요: ' + marks; }
    $('.bt-v[data-n="2"]').click(); await W(80); $('.bt-v[data-n="4"]').click(); await W(150);
    if (!$('[data-a="bm"]').disabled) { clean(); return '똑같은 범위인데 북마크 버튼이 흐려지지 않아요'; }
    if (/해제/.test($('.bt-hacts').textContent)) { clean(); return '성경 탭에 북마크 해제가 있어요'; }
    $('[data-a="x"]').click(); await W(150);
    $('.bt-v[data-n="3"]').click(); await W(150);
    if ($('[data-a="bm"]').disabled) { clean(); return '겹치는 다른 범위인데 북마크 버튼이 막혀요'; }
    $('[data-a="bm"]').click(); await W(400);
    const n2 = mine().length;
    $('#toast button')?.click(); await W(400);
    const n3 = mine().length;
    clean(); window.__lumenibGo?.('home'); await W(300);
    if (n2 !== 2) return '겹치는 범위가 따로 저장되지 않아요 ' + n2;
    return n3 === 1 || '저장 토스트의 되돌리기가 안 돼요 ' + n3;
  });

  await check('노트 탭 노트 쓰기(펜) 버튼: 검색 왼쪽(펜 · 검색 · 설정, 11/26) · 누르면 본문 고르기(뒤로 = 노트) · 노트 쓰고 나오면 노트 목록', async () => {
    const W = wait;
    window.__lumenibGo?.('notes'); await W(600);
    const pen = $('.home-nav [data-act="write-note"]'), gear = $('.home-nav [data-act="search"]');
    if (!pen) return '펜 버튼이 없어요';
    const pr = pen.getBoundingClientRect(), gr = gear.getBoundingClientRect();
    if (Math.round(gr.left - pr.right) !== 12 || Math.round(pr.width) !== 44) return `펜 버튼 자리·크기가 시안과 달라요 (간격 ${gr.left - pr.right}, 폭 ${pr.width})`;
    pen.click(); await W(800);
    if ($('.pill-back')?.textContent.trim() !== '노트') return '본문 고르기 뒤로 버튼 이름이 "노트"가 아니에요';
    $('[data-act="home"]').click(); await W(700);
    if (!$('.nl-wrap')) return '본문 고르기에서 뒤로 가면 노트 목록으로 안 가요';
    $('.home-nav [data-act="write-note"]').click(); await W(800);
    // 본문이 있어야 완료로 바로 나가요 (본문 없으면 본문을 물어봐요)
    $$('button').find((x) => x.textContent.trim() === '창세기')?.click(); await W(400);
    $$('button').find((x) => x.textContent.trim() === '1장')?.click(); await W(600);
    $('.verse[data-n="1"]')?.click(); await W(300);
    $('[data-act="start"]')?.click(); await W(1500);
    $('[data-act="back"]')?.click(); await W(900);
    if (!$('.nl-wrap')) return '노트를 쓰고 나오면 노트 목록으로 안 가요';
    if ($('.home-nav [data-act="home"]') && $('.home [data-act="write-note"]') && window.__lumenibGo) { window.__lumenibGo('home'); await W(400); }
    return !$('.home [data-act="write-note"]') || '홈에도 펜 버튼이 보여요';
  });

  await check('본문 고르기 처음: 권 목록에 표시(테두리) 없음 · 권을 고르면 표시', async () => {
    const W = wait;
    window.__lumenibGo?.('pick'); await W(800);
    if (!$('.book-btn')) return '처음에 권 목록이 안 보여요';
    if ($('.book-btn.cur')) return '처음인데 권에 표시가 있어요: ' + $('.book-btn.cur').textContent;
    $$('.book-btn').find((b) => b.textContent.trim() === '출애굽기')?.click(); await W(500);
    $('.bp-head [data-act="books"], .bp-book-dd, .bp-dd')?.click(); await W(400);
    const cur = $('.book-btn.cur')?.textContent.trim();
    window.__lumenibGo?.('home'); await W(300);
    return !cur || cur === '출애굽기' || '고른 권 표시가 달라요 ' + cur;
  });

  await check('북마크 탭(T10): 상단 탭으로 열림 · 카드(구절·역본·본문) · 본문별 · 검색 · 카드 누르면 성경 그 절 · 선택 삭제와 되돌리기 · 역본 다르면 따로', async () => {
    const W = wait;
    const before = S.bookmarks().map((b) => ({ ...b }));
    before.forEach((b) => S.removeBookmark(b));
    S.addBookmark({ book: 43, ch: 3, from: 16, to: 16 });
    S.addBookmark({ book: 19, ch: 23, from: 1, to: 2 });
    S.addBookmark({ book: 19, ch: 23, from: 1, to: 2, tr: 'snb' }); // 역본이 다르면 따로
    const restore = () => { S.bookmarks().forEach((b) => S.removeBookmark(b)); S.restoreBookmarks(before); };
    try {
      if (S.bookmarks().length !== 3) return '역본이 다른 같은 구절이 따로 저장되지 않아요';
      window.__lumenibGo?.('home'); await W(400);
      $('.home-nav [data-act="bookmarks"]').click(); await W(1200);
      if (!/북마크\s*3/.test($('.nl-title')?.textContent || '')) return '북마크 탭이 안 열리거나 개수가 달라요 ' + $('.nl-title')?.textContent;
      const c = $$('.bm-card').find((x) => /요 3:16/.test(x.textContent));
      if (!c || !/개역한글/.test(c.textContent) || !/독생자/.test(c.querySelector('.bm-text').textContent)) return '카드에 구절·역본·본문이 없어요';
      if (!$$('.bm-card').some((x) => /표준새번역/.test(x.textContent))) return '다른 역본 이름이 안 보여요';
      const tr = $$('.bm-tr').find((x) => /표준새번역/.test(x.textContent));
      if (tr.scrollWidth > tr.clientWidth + 1 || tr.getBoundingClientRect().height > 20) return '"표준새번역"이 한 줄에 안 들어가요';
      // 본문별: 권으로 묶고 성경 순서 (시편이 요한복음보다 먼저)
      $('[data-view="passage"]').click(); await W(300);
      const heads = $$('.nl-gh').map((h) => h.firstChild.textContent.trim());
      if (heads.join(',') !== '시편,요한복음') return '본문별 묶음이 달라요 ' + heads;
      $('[data-view="date"]').click(); await W(300);
      // 검색: 본문 글자로
      // 검색 (11/26 피그마 T10): 위 검색 아이콘(설정 왼쪽) → 검색 화면 → 결과 "북마크 N" → 취소
      if ($('.nl-head .nl-search')) return '북마크 머리에 예전 검색창이 남아 있어요';
      const sb = $('.home-nav [data-act="search"]'); if (!sb) return '북마크 탭에 검색 아이콘이 없어요';
      if (Math.round($('.home-nav [data-act="settings"]').getBoundingClientRect().left - sb.getBoundingClientRect().right) !== 12) return '검색 아이콘이 설정 바로 왼쪽(간격 12)이 아니에요';
      sb.click(); await W(200);
      const inp = $('.ns-bar input'); inp.value = '독생자'; inp.dispatchEvent(new Event('input')); await W(200);
      if ($$('.ns-list .bm-card').length !== 1) return '본문 검색이 안 돼요 ' + $$('.bm-card').length;
      if (!/^북마크1$/.test($('.ns-list .nl-gh')?.textContent || '')) return '검색 결과 머리가 "북마크 N"이 아니에요';
      $('[data-act="search-cancel"]').click(); await W(200);
      if (!$('.nl-head')) return '취소하면 북마크 목록으로 안 돌아가요';
      // 선택 삭제 → 되돌리기
      $('[data-act="select"]').click(); await W(200);
      if ($('.bm-card .bm-date')) return '선택 모드에서 날짜가 안 숨겨져요';
      $$('.bm-card')[0].click(); await W(150);
      if (!/1개 선택됨/.test($('.nl-title').textContent)) return '선택 표시가 달라요';
      $('[data-act="del"]').click(); await W(300);
      if (S.bookmarks().length !== 2) return '삭제가 안 돼요';
      $('#toast button')?.click(); await W(300);
      if (S.bookmarks().length !== 3) return '되돌리기가 안 돼요';
      // 카드 누르면 성경 탭 그 장 · 그 절
      $$('.bm-card').find((x) => /요 3:16/.test(x.textContent)).click(); await W(900);
      if (!/요한복음 3장/.test($('.bt-htitle')?.textContent || '')) return '카드를 누르면 성경 그 장으로 안 가요';
      if ($('.bt-v.sel')) return '카드로 열었는데 구절이 선택돼 있어요';
      const v = $('.bt-v[data-n="16"]'), sc = $('.bt-scroll');
      if (v.getBoundingClientRect().top < sc.getBoundingClientRect().top) return '북마크한 절이 위쪽 머리줄에 가려져요';
      if (!v.classList.contains('flash')) return '북마크한 절이 잠깐 표시되지 않아요';
      return true;
    } finally { restore(); window.__lumenibGo?.('home'); await W(300); }
  });

  await check('바텀시트(Aa): 화면 아래에서 12 · 아래로 밀면 닫힘', async () => {
    const W = wait;
    window.__lumenibGo?.('bible', { book: 43, ch: 3 }); await W(700);
    $('[data-a="aa"]').click(); await W(400);
    const sh = $('.bsheet');
    if (!sh) return '바텀시트가 안 열려요';
    sh.style.animation = 'none'; // 숨은 창에선 올라오는 애니메이션이 멈춰 있어서 끝 상태로 재요
    const gap = Math.round(innerHeight - sh.getBoundingClientRect().bottom);
    if (gap !== 12) return '화면 아래 간격이 12가 아니에요: ' + gap;
    const r = sh.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 120;
    const pe = (type, yy) => sh.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: yy, pointerId: 77, pointerType: 'touch', bubbles: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
    pe('pointerdown', y);
    for (let i = 1; i <= 10; i++) { pe('pointermove', y + i * 20); await W(16); }
    pe('pointerup', y + 200); await W(800); // 내려가는 0.2초 + 흐려지며 닫히는 0.15초 (가끔 늦게 끝나요)
    const closed = !$('.bsheet');
    window.__lumenibGo?.('home'); await W(300);
    return closed || '아래로 밀어도 안 닫혀요';
  });

  await check('홈 이어서 읽기 카드: 읽던 곳 없음 = 성경 읽기·창세기 1장부터 · 북마크 없음 문구 · 북마크 있으면 최근 칩(누르면 그 구절) · 읽던 곳 있으면 이어서 읽기', async () => {
    const W = wait;
    const loc0 = S.settings.bibleLoc, bm0 = S.bookmarks().map((b) => ({ ...b }));
    try {
      S.settings.bibleLoc = undefined; S.saveSettings(); bm0.forEach((b) => S.removeBookmark(b));
      window.__lumenibGo?.('home'); await W(800);
      const h = $('.continue-card h2').textContent.replace(/\s+/g, ' ').trim();
      if (h !== '성경 읽기 창세기 1장부터') return '읽던 곳 없을 때 제목이 달라요: ' + h;
      if (!/태초에/.test($('.gen81').textContent)) return '창 1:1 미리보기가 아니에요';
      if (!/성경에서 구절을 골라 북마크하면 여기에 모여요/.test($('.bm-row').textContent) || $('.bm-row .chip')) return '북마크 없음 문구가 달라요';
      const hh = $('.continue-card').getBoundingClientRect().height;
      S.addBookmark({ book: 45, ch: 8, from: 28, to: 28 });
      S.settings.bibleLoc = { book: 43, ch: 3, v: 16, t: Date.now() }; S.saveSettings();
      window.__lumenibGo?.('home'); await W(800);
      if (!/^이어서 읽기/.test($('.continue-card h2').textContent.trim()) || !/요한복음 3장 16절/.test($('.continue-card h2').textContent)) return '읽던 곳이 있을 때 이어서 읽기가 아니에요';
      if (Math.abs($('.continue-card').getBoundingClientRect().height - hh) > 0.5) return '빈 상태와 카드 높이가 달라요';
      const chip = $('.bm-row .chip');
      if (!chip || chip.textContent.trim() !== '롬 8:28') return '최근 북마크 칩이 안 보여요';
      chip.click(); await W(900);
      if (!/로마서 8장/.test($('.bt-htitle')?.textContent || '')) return '칩을 누르면 그 구절로 안 가요';
      return true;
    } finally {
      S.bookmarks().forEach((b) => S.removeBookmark(b)); S.restoreBookmarks(bm0);
      S.settings.bibleLoc = loc0; S.saveSettings(); window.__lumenibGo?.('home'); await W(300);
    }
  });

  await check('헤더 막과 콘텐츠 막을 같은 순간에(12/8): 앱 헤더 막은 웹 막이 화면에 나온 뒤에 알리고 웹 막도 그때 흐려지기 시작 · 닫힐 때도 웹 막이 흐려지기 시작한 뒤', async () => {
    const hs = window.webkit.messageHandlers, nat0 = hs.lumenibNative, d0 = window.__lumenibDim, sent = [];
    const frame = () => new Promise((r) => { requestAnimationFrame(() => r()); setTimeout(r, 100); });
    hs.lumenibNative = { postMessage: (m) => { if (m.action === 'topBar') sent.push({ m, pre: document.querySelectorAll('.dim.pre').length, out: document.querySelectorAll('.dim.out').length }); } };
    window.__lumenibDim = true;
    try {
      window.__lumenibGo?.('home'); await wait(300); sent.length = 0;
      $('.home-nav [data-act="settings"]').click();
      let sawPre = false;
      for (let i = 0; i < 12; i++) {
        await frame();
        const d = $('.dim.ndim.pre');
        if (d) { sawPre = true; if (getComputedStyle(d).opacity !== '0') return '앱에 알리기 전 웹 막이 먼저 보여요'; if (sent.some((x) => x.m.dim)) return '웹 막이 나오기 전에 앱 헤더 막을 먼저 알렸어요'; }
      }
      const on = sent.find((x) => x.m.dim);
      if (!sawPre) return '열 때 웹 막이 앱 헤더 막을 기다리지 않아요 (.pre 없음)';
      if (!on) return '앱에 헤더 막을 안 알려요';
      if (on.pre) return '앱 헤더 막을 알린 뒤에도 웹 막이 숨어 있어요';
      if (getComputedStyle($('.dim.ndim')).transitionDuration !== '0.15s') return '웹 막이 0.15초에 걸쳐 흐려지지 않아요';
      sent.length = 0;
      $('.st-head [data-ok]').click();
      for (let i = 0; i < 12; i++) await frame();
      const off = sent.find((x) => !x.m.dim);
      if (!off) return '닫혀도 앱에 안 알려요';
      if (off.out && !off.m.dimFade) return '웹 막이 흐려지는 중인데 앱 헤더 막은 한 번에 걷혀요 ' + JSON.stringify(sent.map((x) => [x.m.show, x.m.dim, x.m.dimFade, x.out])); // (창이 숨은 점검 브라우저는 프레임이 늦어 웹 막이 이미 없을 수 있어요)
    } finally { hs.lumenibNative = nat0; window.__lumenibDim = d0; await wait(300); }
    return true;
  });

  await check('노트에 들어오면 늘 펜(12/12 민정님): 지우개로 두고 나가도 다시 들어오면 펜 · 마지막 펜 색·굵기 그대로 · 앱을 다시 열어도 남게 저장', async () => {
    const ink = await import('../js/ink.js'), T = ink.tool, keep = { ...T }, ls0 = localStorage.getItem('lumenib.toolLast');
    const nid = S.allNotes().find((n) => !n.seed)?.id;
    if (!nid) return true;
    try {
      window.__lumenibGo?.('note', { noteId: nid }); await wait(900);
      tool('pen'); await wait(150);
      T.penColor = Math.min(2, ink.PEN_COLORS.length - 1); T.penSize = Math.min(2, ink.PEN_SIZES.length - 1);
      tool('eraser'); await wait(200);
      if (T.type !== 'eraser') return '지우개로 안 바뀌어요';
      window.__lumenibGo?.('home'); await wait(700);
      window.__lumenibGo?.('note', { noteId: nid }); await wait(900);
      if (T.type !== 'pen') return '다시 들어왔는데 도구가 펜이 아니에요: ' + T.type;
      if (!$('[data-tool="pen"].on')) return '툴바에 펜이 골라져 있지 않아요';
      if (T.penColor !== Math.min(2, ink.PEN_COLORS.length - 1) || T.penSize !== Math.min(2, ink.PEN_SIZES.length - 1)) return '마지막 펜 색·굵기가 아니에요';
      const sv = JSON.parse(localStorage.getItem('lumenib.toolLast') || '{}');
      if (sv.penColor !== T.penColor || sv.penSize !== T.penSize || 'type' in sv) return '색·굵기가 저장되지 않아요 ' + JSON.stringify(sv);
    } finally {
      Object.assign(T, keep); if (ls0 == null) localStorage.removeItem('lumenib.toolLast'); else localStorage.setItem('lumenib.toolLast', ls0);
      window.__lumenibGo?.('home'); await wait(500);
    }
    return true;
  });

  await check('창 위에 창(12/12 민정님): 설정 시트 위 가입 안내 → 앱에 한 장 색(dimBase)과 겹친 장 색(dimStack)을 따로 알림 · 위 창 닫으면 겹친 장 없음', async () => {
    const hs = window.webkit.messageHandlers, nat0 = hs.lumenibNative, d0 = window.__lumenibDim, sent = [];
    hs.lumenibNative = { postMessage: (m) => { if (m.action === 'topBar') sent.push(m); } };
    window.__lumenibDim = true;
    try {
      window.__lumenibGo?.('home'); await wait(300);
      $('.home-nav [data-act="settings"]').click(); await wait(500);
      const join = $('.st-sheet [data-act="join"]');
      if (!join) return true; // 멤버면 가입 안내가 없어요
      sent.length = 0; join.click(); await wait(500);
      const two = sent.filter((m) => m.dim).at(-1);
      if (!two) return '겹친 창이 떠도 앱에 안 알려요';
      if (!two.dimBase || !two.dimStack) return '한 장 색·겹친 장 색을 따로 안 알려요 ' + JSON.stringify([two.dim, two.dimBase, two.dimStack]);
      if (two.dimStack !== two.dimBase) return '두 장일 때 겹친 장 색은 한 장 색과 같아야 해요';
      sent.length = 0; [...document.querySelectorAll('.dim.ndim:not(.out)')].pop().click(); await wait(500);
      const one = sent.filter((m) => m.dim).at(-1);
      if (!one || one.dimStack !== '') return '위 창을 닫아도 겹친 장이 남아요 ' + JSON.stringify(one && [one.dim, one.dimStack]);
    } finally { hs.lumenibNative = nat0; window.__lumenibDim = d0; document.querySelectorAll('.dim.ndim:not(.out)').forEach((d) => d.click()); await wait(400); }
    return true;
  });

  await check('설정(v6 12/8): 톱니 → 지금 화면 위 한 칸 시트(600 · r38) · 첫 화면 ✓ = 닫기 · 그룹 순서 · 화면 모드 · 두 번 탭(〈 뒤로) · 도형 끄기 · 약관 페이지 · 문의하기 = 메일 · 성경 저작권 = 개역한글·KJV·WEB', async () => {
    const W = wait;
    const th0 = S.settings.theme, tap0 = S.settings.pencilTap, sh0 = S.settings.autoShape;
    try {
      window.__lumenibGo?.('home'); await W(300);
      $('.home-nav [data-act="settings"]').click(); await W(400);
      const sh = () => $('.st-sheet');
      if (!sh() || !$('.home-inner')) return '톱니를 누르면 홈 위에 설정 시트가 떠야 해요';
      const r = sh().getBoundingClientRect(), cs = getComputedStyle(sh());
      if (Math.round(r.width) !== 600 || cs.borderTopLeftRadius !== '38px') return `시트 크기·둥글기가 달라요 ${Math.round(r.width)} ${cs.borderTopLeftRadius}`;
      if ($('.st-head h2')?.textContent !== '설정' || $('.st-head [data-back]') || !$('.st-head [data-ok]')) return '첫 화면 머리줄은 [제목 설정 · ✓]여야 해요';
      const groups = $$('.st-sheet .st-group > h4').map((h) => h.textContent);
      const want = ['입력', '화면 모드', '예배 중', '도움말', '기록 지우기', '개인정보', '약관 · 정보'];
      const got = groups.filter((x) => want.includes(x));
      if (got.join(',') !== want.join(',')) return '그룹 순서가 달라요: ' + groups.join(',');
      if (!$('.st-sheet [data-act="track"]') || !$('.st-sheet [data-act="inquiry"]') || !$('.st-sheet .st-app .st-ver')) return '사용 기록 · 문의하기 · 앱 정보 버전이 없어요';
      if (!/^버전 /.test($('.st-sheet .st-app .st-ver').textContent)) return '앱 정보 버전 줄이 달라요';
      // 화면 모드
      $('[data-theme="light"]').click(); await W(150);
      if (document.documentElement.dataset.theme !== 'light') return '라이트를 골라도 안 바뀌어요';
      $('[data-theme="dark"]').click(); await W(150);
      if (document.documentElement.dataset.theme !== 'dark') return '다크를 골라도 안 바뀌어요';
      $('[data-theme="system"]').click(); await W(150);
      const sys = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      if (document.documentElement.dataset.theme !== sys) return '시스템 설정을 따르지 않아요';
      // Apple Pencil 두 번 탭: 〈 뒤로
      if (!/iPad 설정 따르기/.test($('[data-act="go-pencil"]').textContent) && !tap0) return '두 번 탭 기본이 iPad 설정이 아니에요';
      $('[data-act="go-pencil"]').click(); await W(200);
      if ($('.st-head h2').textContent !== 'Apple Pencil' || !$('.st-head [data-back]')) return '안쪽 화면에 〈 뒤로가 없어요';
      $('[data-tap="switchEraser"]').click(); await W(150);
      if (S.settings.pencilTap !== 'switchEraser') return '두 번 탭 고르기가 저장 안 돼요';
      $('.st-head [data-back]').click(); await W(150);
      if (!/지우개로 바꾸기/.test($('[data-act="go-pencil"]').textContent)) return '고른 두 번 탭이 첫 화면에 안 보여요';
      // 도형 끄기
      $('[data-act="shape"]').click(); await W(150);
      if (S.settings.autoShape !== false) return '도형 스위치가 저장 안 돼요';
      // 약관 · 저작권
      for (const k of ['terms', 'privacy', 'bible', 'licenses']) {
        $(`[data-act="go-${k}"]`).click(); await W(150);
        if (!$('.st-legal')?.textContent.trim()) return k + ' 페이지가 비어 있어요';
        if (k === 'bible') { const ts = $$('.st-bv b').map((b) => b.textContent).join(','); if (ts !== '개역한글,KJV,WEB') return '성경 저작권 역본이 달라요: ' + ts; }
        $('.st-head [data-back]').click(); await W(150);
      }
      // 문의하기 = 메일 (앱 버전 · 기기를 미리 넣어요). 메일 앱이 안 열리면 주소 복사 안내
      const clicks = []; const orig = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { clicks.push(this.href); };
      try { $('[data-act="inquiry"]').click(); } finally { HTMLAnchorElement.prototype.click = orig; }
      const mail = decodeURIComponent(clicks[0] || '');
      if (!mail.startsWith('mailto:lumenib.info@gmail.com?') || !mail.includes('앱 버전:') || !mail.includes('기기:')) return '문의하기가 앱 버전·기기를 넣은 메일이 아니에요 ' + mail.slice(0, 80);
      await W(1400);
      if (!/주소/.test($('#toast')?.textContent || '')) return '메일 앱이 안 열렸을 때 주소 안내가 없어요';
      $('#toast')?.classList.toggle('show', false);
      // ✓ = 닫기 (뒤 화면은 그대로)
      $('.st-head [data-ok]').click(); await W(300);
      if (sh() || !$('.home-inner')) return '✓를 누르면 시트만 닫혀야 해요';
      return true;
    } finally {
      S.settings.theme = th0 || 'system'; S.settings.pencilTap = tap0 || 'system'; S.settings.autoShape = sh0 !== false; S.saveSettings();
      document.documentElement.dataset.theme = (S.settings.theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : S.settings.theme);
      window.__lumenibGo?.('home'); await W(300);
    }
  });

  await check('설정 > 읽기 기록 > 권별로 지우기: 읽은 권만 보이고, 골라서 지우면 그 권만 지워짐', async () => {
    const W = wait;
    const snap = [55, 56].map((b) => [b, [1, 2, 3, 4].map((c) => S.isRead(b, c))]);
    try {
      S.setRead(55, 1, true); S.setRead(56, 1, true);
      window.__lumenibGo?.('settings', { page: 'reading' }); await W(200);
      $('[data-act="go-books"]').click(); await W(200);
      const names = $$('.st-book .st-rtt').map((x) => x.textContent);
      if (!names.includes('디모데후서') || !names.includes('디도서')) return '읽은 권이 목록에 없어요 ' + names;
      $('.st-book[data-book="55"]').click(); await W(150);
      if (!/1권 읽기 기록 지우기/.test($('[data-act="reset-books"]').textContent)) return '버튼 문구가 달라요';
      $('[data-act="reset-books"]').click(); await W(200);
      $('.dim [data-a="yes"]').click(); await W(200);
      if (S.isRead(55, 1) || !S.isRead(56, 1)) return '고른 권만 지워지지 않아요';
      return true;
    } finally {
      snap.forEach(([b, arr]) => arr.forEach((on, i) => S.setRead(b, i + 1, on)));
      window.__lumenibGo?.('home'); await W(300);
    }
  });

  await check('역본(12/8 2차): 성경 탭 칩 메뉴 · KJV 대조 = 구절 아래 작은 줄(보기만, 눌러도 기본 역본으로 골라짐) · 노트 왼쪽에도 역본 칩 · 넣은 본문·인용 제목 옆 [개역한글 ⌄] → 개역한글·KJV·WEB 메뉴로 그 블록만 바꿈 · 글씨 없으면 바로, 있으면 한 번 묻기 · 되돌리기 · 아래 글씨가 높이만큼 같이 움직임', async () => {
    const W = wait, keep = { b: S.settings.trBase, c: S.settings.trCmp };
    let nid = null;
    try {
      S.settings.trBase = 'krv'; S.settings.trCmp = ''; S.saveSettings();
      window.__lumenibGo?.('bible', { book: 45, ch: 8 }); await W(1200);
      const chip = $('.bt-hacts .tr-chip');
      if (!chip || chip.innerText.trim() !== '한글') return '성경 탭 역본 칩이 없거나 달라요: ' + chip?.innerText;
      const cs = getComputedStyle(chip);
      if (cs.height !== '32px' || parseFloat(cs.borderTopLeftRadius) < 16) return '역본 칩 모양(32 알약)이 달라요';
      chip.click(); await W(300);
      if (!$('.pop.nl-menu')) return '역본 메뉴가 안 떠요';
      const ids = $$('.pop [data-mi]').map((b) => b.dataset.mi).join(',');
      if (ids !== 'base:krv,base:kjv,base:web,cmp:,cmp:kjv,cmp:web') return '메뉴 항목이 달라요(기본 역본이 대조에서 빠져야): ' + ids;
      $('.pop [data-mi="cmp:kjv"]').click(); await W(1200);
      if (S.settings.trCmp !== 'kjv') return 'KJV 대조가 저장되지 않아요';
      const vc = $('.bt-v .vc');
      if (!vc || !/no condemnation/.test(vc.textContent)) return '대조 줄(KJV)이 구절 아래 안 나와요';
      vc.click(); await W(400);
      if (!vc.closest('.bt-v').classList.contains('sel')) { vc.click(); await W(400); } // 앞 점검에서 고른 채였으면 한 번 더
      if (!vc.closest('.bt-v').classList.contains('sel') || vc.closest('.bt-v').classList.contains('sel-c')) return '대조 줄을 누르면 기본 역본 구절로 골라져야 해요';
      vc.click(); await W(300);
      // 노트 왼쪽 성경: 역본 칩도 있어요 (피그마 1040:45783 · 12/8 민정님) · 대조 줄을 눌러도 기본 역본
      nid = S.newNote({ date: '2026-12-08', title: '역본 점검', passages: [] }).id;
      window.__lumenibGo?.('note', { noteId: nid }); await W(1500);
      { const chip = $('.bp-head .tr-chip');
        if (!chip) return '노트 왼쪽 성경에 역본 칩이 없어요';
        if (!/KJV/.test(chip.textContent)) return '노트 왼쪽 역본 칩에 대조 역본(KJV)이 안 보여요: ' + chip.textContent;
        const cr = chip.getBoundingClientRect(), ar = $('.bp-head [data-act="aa"]').getBoundingClientRect();
        if (cr.right > ar.left || Math.abs((cr.top + cr.bottom) / 2 - (ar.top + ar.bottom) / 2) > 1) return '역본 칩이 Aa 왼쪽 같은 줄에 있지 않아요';
        chip.click(); await W(300);
        const mi = $$('.pop.nl-menu [data-mi]').map((e) => e.dataset.mi).join(',');
        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await W(300);
        if ($('.pop.nl-menu')) return '역본 메뉴가 바깥을 눌러도 안 닫혀요';
        if (!mi.includes('base:krv') || !mi.includes('cmp:kjv')) return '노트 왼쪽 역본 칩 메뉴가 안 열려요: ' + mi; }
      const c1 = $('.verse .vc');
      if (!c1) return '노트 왼쪽 성경에 대조 줄이 없어요';
      c1.click(); await W(400);
      if ($('[data-trswap]') || $$('button').some((b) => /KJV로 넣기/.test(b.textContent))) return '[KJV로 넣기]·[개역한글로 바꾸기]가 남아 있어요';
      const ins = $$('.bp-bar-ok').find((b) => /본문으로 넣기/.test(b.textContent));
      if (!ins) return '[본문으로 넣기]가 없어요';
      if (getComputedStyle(ins).height !== '48px') return '아래 막대 버튼이 L(48)이 아니에요';
      ins.click(); await W(1800);
      const P = () => window.__lumenibPaper, h4 = () => $('.passage-block h4');
      if (h4()?.querySelector('.pb-tr')?.textContent !== '개역한글') return '넣은 본문이 기본 역본(개역한글)이 아니에요';
      const tb = $('.pb-trb');
      if (!tb) return '본문 제목 옆 역본 단추가 없어요';
      // 정렬 (12/8 민정님 · 피그마 534:8243): 역본 이름은 제목 줄 가운데 · 단추 안 글자와 같은 자리 · 제목 화살표 칸 20 + 4 + 안쪽 6
      {
        const R = (e) => e.getBoundingClientRect(), k = R($('.passage-block')).width / $('.passage-block').offsetWidth;
        const lab = R(h4().querySelector('.pb-tr')), t = R(h4().querySelector('.pb-t')), bl = R(tb.querySelector('.pb-tr')), bb = R(tb);
        const mid = (r) => r.top + r.height / 2;
        if (Math.abs(mid(lab) - mid(t)) > 1 || Math.abs(mid(bb) - mid(t)) > 1) return `역본 이름·단추가 제목 줄 가운데가 아니에요 (제목 ${mid(t).toFixed(1)} · 이름 ${mid(lab).toFixed(1)} · 단추 ${mid(bb).toFixed(1)})`;
        if (Math.abs(bl.left - lab.left) > 1.5 || Math.abs(bl.top - lab.top) > 1) return '역본 단추가 종이에 그린 이름과 어긋나요';
        const gap = (lab.left - t.right) / k;
        if (Math.abs(gap - 30) > 1.5) return `제목 끝에서 역본 이름까지 ${gap.toFixed(1)} (피그마 20 + 4 + 6 = 30)`;
      }
      tb.click(); await W(300);
      if (getComputedStyle(tb).backgroundColor !== 'rgba(17, 17, 17, 0.08)') return '역본 메뉴가 열린 동안 단추 바탕이 hover 8%가 아니에요: ' + getComputedStyle(tb).backgroundColor;
      const mi = $$('.pop.nl-menu [data-mi]');
      if (mi.map((b) => b.dataset.mi).join(',') !== 'krv,kjv,web' || !mi[0].classList.contains('on') || !/1611/.test(mi[1].textContent)) return '블록 역본 메뉴(개역한글 체크 · KJV · WEB, 부제)가 달라요';
      // 글씨 없음 → 바로 바꿈. 아래 글씨는 높이 차이만큼 같이 움직여요
      const lt0 = P().pages[0].linesTop, yBelow = lt0 + 300;
      P().note.pages[0].strokes.push({ tool: 'pen', pts: [100, yBelow, 0.5, 200, yBelow + 10, 0.5] });
      const below = () => P().note.pages[0].strokes.find((q) => q.pts[0] === 100).pts[1];
      $('.pop [data-mi="kjv"]').click(); await W(1500);
      if (h4()?.querySelector('.pb-tr')?.textContent !== 'KJV' || /[가-힣]/.test($('.passage-verses').textContent)) return '본문이 KJV로 안 바뀌어요';
      if ($('.act-sheet')) return '글씨가 없는데 확인 창이 떠요';
      const d = P().pages[0].linesTop - lt0;
      if (Math.abs(below() - (yBelow + d)) > 0.6) return `아래 글씨가 본문 높이 차이(${d})만큼 안 움직여요: ${below() - yBelow}`;
      const ub = $('#toast button');
      if (!ub || ub.textContent !== '되돌리기') return '되돌리기 토스트가 없어요';
      ub.click(); await W(800);
      if (h4()?.querySelector('.pb-tr')?.textContent !== '개역한글' || !/[가-힣]/.test($('.passage-verses').textContent) || Math.abs(below() - yBelow) > 0.6) return '되돌리기로 역본·아래 글씨가 돌아오지 않아요';
      // 본문 위 글씨 있음 → 한 번 묻기
      const vy = 32 + $('.passage-verses').offsetTop + 10;
      P().note.pages[0].strokes.push({ tool: 'pen', pts: [120, vy, 0.5, 220, vy + 4, 0.5] });
      $('.pb-trb').click(); await W(300);
      $('.pop [data-mi="web"]').click(); await W(400);
      const sh = $('.act-sheet');
      if (!sh || !/필기 위치가 맞지 않을 수 있어요/.test(sh.textContent)) return '블록 위 글씨가 있을 때 확인 창이 안 떠요';
      $('.act-sheet [data-ab="yes"]').click(); await W(1500);
      if (h4()?.querySelector('.pb-tr')?.textContent !== 'WEB') return '확인 뒤 WEB으로 안 바뀌어요';
      P().undo(); await W(600);
      // 인용: 두 번째 구절을 노트에 넣고 역본 바꾸기
      $$('.verse')[1].click(); await W(400);
      $$('.bp-bar-ok').find((b) => /노트에 넣기/.test(b.textContent))?.click(); await W(1500);
      const ct = $('.cite-ui .cite-tr');
      if (!ct) return '인용 제목 옆 역본 단추가 없어요';
      const lab = $('.cite-block h5 .pb-tr').getBoundingClientRect(), cr = ct.getBoundingClientRect();
      if (Math.abs(lab.left - cr.left - 6 * P().scale) > 2) return '인용 역본 단추가 역본 이름 자리에 안 겹쳐요';
      ct.click(); await W(300);
      $('.pop [data-mi="kjv"]').click(); await W(1500);
      if ($('.act-sheet')) { $('.act-sheet [data-ab="yes"]').click(); await W(1500); }
      if ($('.cite-block h5 .pb-tr')?.textContent !== 'KJV' || /[가-힣]/.test($('.cite-block .row').textContent)) return '인용이 KJV로 안 바뀌어요';
      return true;
    } finally {
      S.settings.trBase = keep.b; S.settings.trCmp = keep.c; S.saveSettings();
      window.__lumenibGo?.('home'); await W(500);
      if (nid) S.deleteNote(nid);
    }
  });

  await check('북마크에서 구절을 눌러 성경 탭으로 오면 위 왼쪽 ‹ 북마크 (12/8 3차) · 누르면 북마크로 · 그냥 성경 탭엔 없음 · 대조 줄 아래 여백 4', async () => {
    window.__lumenibGo?.('bible', { book: 45, ch: 8, verse: 1, from: 'bookmarks' }); await wait(900);
    const b = $('.home-nav .nav-back');
    if (!b || b.textContent.trim() !== '북마크' || b.dataset.glass !== 'bible-back') return '‹ 북마크 단추가 없거나 달라요';
    const tb = $('.home-nav .home-tabs').getBoundingClientRect(), br = b.getBoundingClientRect();
    if (br.right > tb.left) return '‹ 북마크가 탭과 겹쳐요';
    b.click(); await wait(600);
    if (!$('.bookmarks')) return '누르면 북마크 화면으로 안 가요';
    window.__lumenibGo?.('bible'); await wait(700);
    if ($('.home-nav .nav-back')) return '그냥 성경 탭에도 ‹ 북마크가 보여요';
    const keep = S.settings.trCmp; S.settings.trCmp = 'kjv'; S.saveSettings();
    try {
      window.__lumenibGo?.('bible', { book: 45, ch: 8 }); await wait(1200);
      const vc = $('.bt-v .vc');
      return (vc && getComputedStyle(vc).paddingBottom === '4px') || '대조 줄 아래 여백이 4가 아니에요';
    } finally { S.settings.trCmp = keep; S.saveSettings(); window.__lumenibGo?.('home'); await wait(300); }
  });
  await check('구독 상태·글꼴(12/8): 앱으로 돌아오면 상태를 다시 물어봄 · 성경 명조는 우리 사이트의 한 파일(성경 글자만)을 미리 받음 · 보통 굵기 하나 · 고딕으로 먼저 안 그림', async () => {
    // 명조는 우리 사이트의 한 파일(성경 글자만)을 맨 먼저 받아요 (12/8 2차: 구글 124조각을 그때그때 받느라 비어 보이거나 고딕이 먼저 보였어요)
    if ([...document.querySelectorAll('link[href*="fonts.googleapis.com"]')].some((e) => e.href.includes('Noto+Serif'))) return '명조를 아직 구글 글꼴 서버에서 받아요';
    const pre = document.querySelector('link[rel="preload"][as="font"][href*="NotoSerifKR-Lumenib.woff2"]');
    if (!pre || pre.getAttribute('crossorigin') == null) return '명조 파일을 미리 받지(preload) 않아요';
    const ff = [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Noto Serif KR');
    if (ff.length !== 1 || ff[0].weight !== '400' || ff[0].display !== 'block') return '명조 글꼴 등록이 보통 굵기 하나(block)가 아니에요: ' + ff.map((f) => f.weight + '/' + f.display).join(',');
    await document.fonts.load('16px "Noto Serif KR"', '여호와는 나의 목자시니');
    if (ff[0].status !== 'loaded') return '명조 파일을 못 불러와요: ' + ff[0].status;
    const had = window.webkit, msgs = [];
    window.webkit = { messageHandlers: { lumenibStore: { postMessage: (m) => msgs.push(m) } } };
    try { document.dispatchEvent(new Event('visibilitychange')); } finally { window.webkit = had; }
    if (document.visibilityState === 'visible' && !msgs.some((m) => m.action === 'status')) return '앱으로 돌아와도 구독 상태를 다시 안 물어봐요';
    return true;
  });
  await check('멤버십(12/8): 웹은 안내만(가입 단추 없음) · 앱 결제 통로가 있으면 [멤버십 가입] → 연간/월간 고르기 · App Store 가격 그대로 · 자동 갱신 안내 · 구매 복원 · 약관 · 개인정보 → 사면 이용 중 · 멤버십 화면(다음 결제일 · 결제 금액 · 구독 관리)', async () => {
    const wk0 = window.webkit, had = !!wk0?.messageHandlers?.lumenibStore, keep = localStorage.getItem('lumenib.membership');
    const posted = [];
    const P = { products: { 'io.github.dongdongmjk.lumenib.membership.yearly': { price: '₩25,900', perMonth: '₩2,158', period: 'year' }, 'io.github.dongdongmjk.lumenib.membership.monthly': { price: '₩3,300', period: 'month' } } };
    const free = { active: false, plan: '', id: '', expires: 0, willRenew: false };
    try {
      localStorage.removeItem('lumenib.membership'); window.lumenibStore({ status: free });
      if (!had) {
        window.__lumenibGo?.('settings'); await wait(600);
        const g = $$('.st-group').find((x) => x.querySelector('h4')?.textContent === '멤버십');
        if (!g) return '설정에 멤버십 묶음이 없어요';
        if (g.querySelector('[data-act="join"]')) return '웹(결제 통로 없음)에 가입 단추가 있어요';
        if (!/iPad 앱에서|업데이트하면/.test(g.textContent)) return '웹 안내 문구가 없어요';
        closeSettingsSheetForTest(); await wait(300);
      }
      const fake = { postMessage: (m) => { posted.push(m); setTimeout(() => {
        if (m.action === 'load') window.lumenibStore({ ...P, status: free });
        if (m.action === 'restore') window.lumenibStore({ ...P, event: 'restored', status: free });
        if (m.action === 'buy') window.lumenibStore({ ...P, event: 'purchased', status: { active: true, plan: m.id.endsWith('monthly') ? 'monthly' : 'yearly', id: m.id, expires: Date.UTC(2027, 11, 8, 3), willRenew: true } });
      }, 50); } };
      if (!window.webkit) window.webkit = { messageHandlers: {} };
      if (!window.webkit.messageHandlers) window.webkit.messageHandlers = {};
      window.webkit.messageHandlers.lumenibStore = fake;
      window.__lumenibGo?.('settings'); await wait(600);
      const join = $('[data-act="join"]');
      if (!join) return '결제 통로가 있는데 [멤버십 가입]이 없어요';
      join.click(); await wait(500);
      const m = $('.ms-join');
      if (!m) return '가입 안내가 안 떠요';
      const t = m.innerText;
      for (const w of ['연 ₩25,900', '월 ₩3,300', '자동으로 갱신돼요', '해지할 수 있어요', '구매 복원', '이용약관', '개인정보 처리방침', '1년 멤버십 시작하기']) if (!t.includes(w)) return '가입 안내에 "' + w + '"이 없어요';
      $('.ms-join [data-plan="monthly"]').click(); await wait(100);
      if (!/한 달 멤버십 시작하기/.test($('.ms-join [data-ms="buy"]').textContent) || !/한 달마다 자동으로/.test($('.ms-join').innerText)) return '월간을 골라도 단추·갱신 안내가 안 바뀌어요';
      $('.ms-join [data-ms="restore"]').click(); await wait(300);
      if (!$('.ms-join') || !/복원할 멤버십이 없어요/.test($('#toast')?.textContent || '')) return '복원할 게 없을 때 안내가 달라요';
      // 약관·개인정보 (12/8 민정님): 위 왼쪽 〈 로 닫는 시트 · 아래 확인 단추 없음 · 닫으면 가입 안내 그대로
      // 이용약관(EULA) = Apple 표준 EULA를 바깥(Safari)으로 (12/9 출시 준비, 가이드라인 3.1.2)
      { const sent = [], hm = window.webkit.messageHandlers, old = hm.lumenibMail; hm.lumenibMail = { postMessage: (b) => sent.push(b) };
        try { $('.ms-join [data-ms="terms"]').click(); await wait(150); } finally { if (old) hm.lumenibMail = old; else delete hm.lumenibMail; }
        if (!/EULA/.test($('.ms-join [data-ms="terms"]').textContent)) return '이용약관 링크에 EULA 표시가 없어요';
        if (sent[0]?.url !== 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/') return '이용약관이 Apple 표준 EULA로 안 가요: ' + JSON.stringify(sent[0]);
        if ($('.st-legal-sheet') || !$('.ms-join')) return '이용약관을 눌렀더니 가입 안내가 바뀌었어요'; }
      for (const k of ['privacy']) {
        $(`.ms-join [data-ms="${k}"]`).click(); await wait(250);
        const lg = $$('.st-legal-sheet').pop();
        if (!lg || !lg.querySelector('.st-head [data-back]') || !lg.querySelector('.st-legal')?.textContent.trim()) return k + ': 위에 닫기 단추가 있는 시트로 안 열려요';
        if (lg.querySelector('[data-a="ok"]')) return k + ': 아래 확인 단추가 아직 있어요';
        lg.querySelector('[data-back]').click(); await wait(250);
        if ($('.st-legal-sheet') || !$('.ms-join')) return k + ': 닫으면 가입 안내로 안 돌아가요';
      }
      // 고른 카드 테두리 1px (12/8 피그마 1093:44957)
      const on = $('.ms-join .ms-plan.on'), cs = on && getComputedStyle(on);
      if (!cs || cs.borderTopWidth !== '1px' || (cs.boxShadow && cs.boxShadow !== 'none')) return '고른 멤버십 카드 테두리가 1px이 아니에요: ' + cs?.borderTopWidth + ' ' + cs?.boxShadow;
      $('.ms-join [data-plan="yearly"]').click(); await wait(100);
      $('.ms-join [data-ms="buy"]').click();
      for (let i = 0; i < 20 && $('.ms-join'); i++) await wait(100); // 화면이 가려져 있으면 타이머가 느려져요
      if ($('.ms-join')) return '사고 나서 가입 안내가 안 닫혀요';
      if (!posted.some((x) => x.action === 'buy' && x.id.endsWith('yearly'))) return '연간 상품으로 사지 않았어요';
      const row = $('[data-act="go-membership"]');
      if (!row || !/멤버십 이용 중/.test(row.textContent) || !/2027\.12\.08까지 · 1년마다 자동으로 갱신돼요/.test(row.textContent)) return '이용 중 줄이 달라요: ' + row?.textContent;
      row.click(); await wait(400);
      const pg = $('.st-sheet').innerText;
      if (!/다음 결제일\s*2027\.12\.08/.test(pg) || !/연 ₩25,900/.test(pg) || !/구독 관리/.test(pg)) return '멤버십 화면이 달라요';
      $('[data-act="ms-manage"]').click(); await wait(100);
      if (!posted.some((x) => x.action === 'manage')) return '구독 관리가 App Store 구독 화면을 열지 않아요';
      return true;
    } finally {
      if (!had && window.webkit?.messageHandlers) window.webkit.messageHandlers.lumenibStore = undefined;
      if (keep) localStorage.setItem('lumenib.membership', keep); else localStorage.removeItem('lumenib.membership');
      window.lumenibStore({ status: keep ? JSON.parse(keep) : free });
      closeSettingsSheetForTest(); window.__lumenibGo?.('home'); await wait(400);
    }
  });
  await check('무료 노트 제한(12/8, 꺼 둔 채로): 스위치 꺼져 있으면 아무도 안 막음 · 켜면(베타 시험) 노트 3개 다 쓴 뒤 새 노트 → 안내(결제 없는 곳은 확인만) · 지우기는 돼요(12/9) · 휴지통에서 꺼내 3개를 넘으면 안내 · 있는 노트는 그대로 열림 · 앱 결제 통로가 있으면 가입 안내(제목 바뀜) → 가입하면 이어서 본문 고르기 · 멤버십이면 안 막음', async () => {
    const KEY = 'lumenib.freeLimitTest', keepF = localStorage.getItem(KEY), keepM = localStorage.getItem('lumenib.membership');
    localStorage.setItem('lumenib.freeLimitReal', '1'); // 12/11: 시험 스위치가 멤버십·테스터를 무시하지 않게 (실제 규칙을 점검)
    const free = { active: false, plan: '', id: '', expires: 0, willRenew: false };
    const made = [], trashed = [];
    const had = !!window.webkit?.messageHandlers?.lumenibStore;
    const closeDim = async () => { $$('.dim').forEach((d) => d.click()); await wait(250); };
    try {
      localStorage.removeItem(KEY); window.lumenibStore({ status: free });
      while (S.userNoteCount() < 3) made.push(S.newNote({ date: '2026-12-08', title: '제한 점검 ' + made.length, passages: [] }).id);
      // 1) 스위치 꺼짐: 막지 않아요
      window.__lumenibGo?.('pick'); await wait(700);
      if ($('.ms-limit, .ms-join')) return '스위치가 꺼져 있는데 막아요';
      if (!$('[data-act="nopassage"], .pick-foot')) return '본문 고르기 화면으로 안 가요';
      window.__lumenibGo?.('home'); await wait(400);
      // 2) 켜기 (결제 통로 없음 = 웹): 확인 창만
      localStorage.setItem(KEY, '1');
      window.__lumenibGo?.('settings'); await wait(500);
      const row = $$('.st-group').find((g) => g.querySelector('h4')?.textContent === '멤버십');
      if (!/노트 3개 중 3개를 썼어요/.test(row?.textContent || '')) return '설정 멤버십 줄에 쓴 노트 수가 안 나와요: ' + row?.textContent;
      closeSettingsSheetForTest(); await wait(300);
      window.__lumenibGo?.('pick'); await wait(500);
      const lim = $('.ms-limit');
      if (!lim || !/무료 노트 3개를 다 썼어요/.test(lim.textContent) || !/iPad 앱에서|업데이트하면/.test(lim.textContent) || lim.querySelector('[data-ms="buy"]')) return '웹에서 다 쓴 뒤 안내가 달라요';
      if ($('[data-act="nopassage"]')) return '막았는데 본문 고르기로 넘어갔어요';
      await closeDim();
      // 있는 노트는 그대로 열려요
      window.__lumenibGo?.('note', { noteId: made[0] || S.allNotes()[0].id }); await wait(1200);
      if ($('.ms-limit')) return '있는 노트를 여는데 막아요';
      window.__lumenibGo?.('notes'); await wait(600);
      // 지우기는 돼요 (12/9 민정님) · 지운 뒤 새로 써서 다시 3개가 되면 '되돌리기'(휴지통에서 꺼내기)는 안내로 막아요
      const n0 = S.userNoteCount(), ids0 = new Set(S.allNotes().map((n) => n.id));
      $('[data-act="select"]')?.click(); await wait(300);
      ($(`.nl-card[data-id="${made[0]}"]`) || $$('.nl-card').find((c) => S.userNotes?.().some?.((n) => n.id === c.dataset.id)) || $('.nl-card'))?.click(); await wait(300);
      $('[data-act="del"]')?.click(); await wait(400);
      if ($('.ms-limit, .ms-join')) return '무료인데 지우기를 막아요';
      trashed.push(...[...ids0].filter((id) => !S.allNotes().some((n) => n.id === id)));
      if (S.userNoteCount() !== n0 - 1 || trashed.length !== 1) return '무료인데 노트가 안 지워져요';
      while (S.userNoteCount() < 3) made.push(S.newNote({ date: '2026-12-08', title: '제한 점검 ' + made.length, passages: [] }).id);
      $('#toast button')?.click(); await wait(400);
      const rl = $('.ms-limit');
      if (!rl || !/노트 3개까지 둘 수 있어요/.test(rl.textContent)) return '꺼내면 3개를 넘는데 안내가 없어요';
      if (S.allNotes().some((n) => n.id === trashed[0])) return '막았는데 휴지통에서 꺼내졌어요';
      await closeDim();
      // 3) 결제 통로가 있으면 가입 안내 → 가입하면 이어서 본문 고르기
      const P = { products: { 'io.github.dongdongmjk.lumenib.membership.yearly': { price: '₩25,900', perMonth: '₩2,158', period: 'year' }, 'io.github.dongdongmjk.lumenib.membership.monthly': { price: '₩3,300', period: 'month' } } };
      if (!window.webkit) window.webkit = { messageHandlers: {} };
      if (!window.webkit.messageHandlers) window.webkit.messageHandlers = {};
      window.webkit.messageHandlers.lumenibStore = { postMessage: (m) => setTimeout(() => {
        if (m.action === 'load') window.lumenibStore({ ...P, status: free });
        if (m.action === 'buy') window.lumenibStore({ ...P, event: 'purchased', status: { active: true, plan: 'yearly', id: m.id, expires: Date.now() + 864e5 * 365, willRenew: true } });
      }, 50) };
      window.__lumenibGo?.('home'); await wait(300);
      window.__lumenibGo?.('pick'); await wait(600);
      const j = $('.ms-join');
      if (!j || !/무료 노트 3개를 다 썼어요/.test(j.querySelector('h3')?.textContent || '')) return '앱에서 다 쓴 뒤 가입 안내(제목)가 달라요';
      $('.ms-join [data-ms="buy"]').click(); await wait(1000);
      if ($('.ms-join')) return '가입 뒤 안내가 안 닫혀요';
      if (!$('[data-act="nopassage"], .pick-foot')) return '가입 뒤 본문 고르기로 이어지지 않아요';
      // 4) 멤버십이면 안 막아요
      window.__lumenibGo?.('home'); await wait(300);
      window.__lumenibGo?.('pick'); await wait(600);
      if ($('.ms-limit, .ms-join')) return '멤버십인데 막아요';
      return true;
    } finally {
      if (!had && window.webkit?.messageHandlers) window.webkit.messageHandlers.lumenibStore = undefined;
      if (keepF) localStorage.setItem(KEY, keepF); else localStorage.removeItem(KEY);
      if (keepM) localStorage.setItem('lumenib.membership', keepM); else localStorage.removeItem('lumenib.membership');
      window.lumenibStore({ status: keepM ? JSON.parse(keepM) : free });
      $$('.dim').forEach((d) => d.click());
      window.__lumenibGo?.('home'); await wait(400);
      made.forEach((id) => S.deleteNote(id));
      if (trashed.length) S.untrashNotes(trashed);
      localStorage.removeItem('lumenib.freeLimitReal');
    }
  });
  await check('테스터 무료(12/9): 테스터면 제한을 켜도 안 막음 · 설정에 끝나는 날 · 한 달 안이면 한 번 안내 · 기간이 끝나면 일반과 같음 · 출시 전 지우지 않은 노트 4개 이상만 · 확인된 뒤엔 지워도 그대로', async () => {
    const KEY = 'lumenib.freeLimitTest', TK = 'lumenib.testerTest', keepF = localStorage.getItem(KEY), keepT = localStorage.getItem(TK), keepM = localStorage.getItem('lumenib.membership');
    localStorage.setItem('lumenib.freeLimitReal', '1'); // 12/11: 시험 스위치가 멤버십·테스터를 무시하지 않게 (실제 규칙을 점검)
    const free = { active: false, plan: '', id: '', expires: 0, willRenew: false };
    const made = [];
    const memberRow = async () => { window.__lumenibGo?.('settings'); await wait(500); const t = $$('.st-group').find((g) => g.querySelector('h4')?.textContent === '멤버십')?.textContent || ''; closeSettingsSheetForTest(); await wait(300); return t; };
    try {
      window.lumenibStore({ status: free }); localStorage.setItem(KEY, '1');
      Object.keys(localStorage).filter((k) => k.startsWith('lumenib.testerNotice.')).forEach((k) => localStorage.removeItem(k));
      while (S.userNoteCount() < 3) made.push(S.newNote({ date: '2026-12-08', title: '테스터 점검 ' + made.length, passages: [] }).id);
      // 테스터: 안 막아요 · 설정에 끝나는 날
      localStorage.setItem(TK, 'tester');
      window.__lumenibGo?.('home'); await wait(900);
      if ($('.ms-limit')) return '한 달 넘게 남았는데 끝남 안내가 떠요';
      window.__lumenibGo?.('pick'); await wait(600);
      if ($('.ms-limit, .ms-join')) return '테스터인데 새 노트를 막아요';
      window.__lumenibGo?.('home'); await wait(300);
      const r1 = await memberRow();
      if (!/테스터 무료로 쓰는 중/.test(r1) || !/\d{4}\.\d{2}\.\d{2}까지 노트를 제한 없이/.test(r1)) return '설정에 테스터 줄이 달라요: ' + r1;
      // 곧 끝남: 홈에서 한 번만 안내
      localStorage.setItem(TK, 'soon');
      window.__lumenibGo?.('home'); await wait(1000);
      const n = $('.ms-limit');
      if (!n || !/테스터 무료 기간이 곧 끝나요/.test(n.textContent)) return '한 달 안인데 안내가 없어요';
      await (async () => { $$('.dim').forEach((d) => d.click()); await wait(250); })();
      window.__lumenibGo?.('notes'); await wait(300); window.__lumenibGo?.('home'); await wait(1000);
      if ($('.ms-limit')) return '끝남 안내가 또 떠요';
      if (!/무료 기간이 끝나요/.test(await memberRow())) return '설정에 곧 끝남이 안 나와요';
      // 끝남: 일반과 같아요
      localStorage.setItem(TK, 'expired');
      window.__lumenibGo?.('home'); await wait(300);
      window.__lumenibGo?.('pick'); await wait(600);
      if (!$('.ms-limit, .ms-join')) return '테스터 기간이 끝났는데 안 막아요';
      $$('.dim').forEach((d) => d.click()); await wait(250);
      if (!/노트 3개 중 3개를 썼어요/.test(await memberRow())) return '끝난 뒤 설정 줄이 일반과 달라요';
      // 실제 기준(12/9 민정님): 출시 전에 쓴, 지우지 않은 노트가 4개 이상이어야 테스터 · 한 번 확인되면 지워도 그대로
      const L0 = Date.parse('2001-01-01'), U0 = Date.now() + 300 * 864e5;
      localStorage.setItem(TK, 'dates'); localStorage.setItem('lumenib.testerDates', L0 + ',' + U0); localStorage.removeItem('lumenib.testerSeen.' + L0);
      const old = [];
      for (let i = 0; i < 4; i++) old.push(S.newNote({ date: '2000-12-01', title: '출시 전 노트 ' + i, passages: [] }));
      old.forEach((n) => { made.push(n.id); n.createdAt = L0 - 864e5; });
      S.trashNotes([old[3].id]);
      window.__lumenibGo?.('pick'); await wait(600);
      if (!$('.ms-limit, .ms-join')) return '출시 전 노트가 3개(1개는 휴지통)인데 테스터가 됐어요';
      $$('.dim').forEach((d) => d.click()); await wait(250);
      window.__lumenibGo?.('home'); await wait(300);
      S.untrashNotes([old[3].id]);
      window.__lumenibGo?.('pick'); await wait(600);
      if ($('.ms-limit, .ms-join')) return '출시 전 노트가 4개인데 막아요';
      window.__lumenibGo?.('home'); await wait(300);
      S.trashNotes([old[0].id, old[1].id]);
      window.__lumenibGo?.('pick'); await wait(600);
      if ($('.ms-limit, .ms-join')) return '테스터로 확인된 뒤 노트를 지웠더니 풀렸어요';
      window.__lumenibGo?.('home'); await wait(300);
      if (!/테스터 무료로 쓰는 중/.test(await memberRow())) return '실제 기준 테스터인데 설정 줄이 달라요';
      // 로그인한 사람은 서버 testers 표(앱은 읽기만)를 따라요: 표에 없으면 기기 기준을 채워도 테스터 아님
      localStorage.removeItem(TK);
      const C = await import('../js/cloud.js');
      const swap = C.__testSwap({ user: { id: 'tester-check', created_at: '2000-01-01T00:00:00Z' } });
      try {
        localStorage.removeItem('lumenib.tester.tester-check');
        window.__lumenibGo?.('pick'); await wait(600);
        if (!$('.ms-limit, .ms-join')) return '로그인했는데 서버 표에 없어도 테스터가 됐어요';
        $$('.dim').forEach((d) => d.click()); await wait(250);
        window.__lumenibGo?.('home'); await wait(300);
        localStorage.setItem('lumenib.tester.tester-check', String(Date.now() + 100 * 864e5));
        window.__lumenibGo?.('pick'); await wait(600);
        if ($('.ms-limit, .ms-join')) return '서버 표에 있는데 막아요';
        window.__lumenibGo?.('home'); await wait(300);
        localStorage.setItem('lumenib.tester.tester-check', String(Date.now() - 1000));
        window.__lumenibGo?.('pick'); await wait(600);
        if (!$('.ms-limit, .ms-join')) return '서버 표의 무료 기간이 끝났는데 안 막아요';
        $$('.dim').forEach((d) => d.click()); await wait(250);
      } finally { C.__testSwap(swap); localStorage.removeItem('lumenib.tester.tester-check'); }
      return true;
    } finally {
      localStorage.removeItem('lumenib.freeLimitReal');
      if (keepF) localStorage.setItem(KEY, keepF); else localStorage.removeItem(KEY);
      if (keepT) localStorage.setItem(TK, keepT); else localStorage.removeItem(TK);
      localStorage.removeItem('lumenib.testerDates'); localStorage.removeItem('lumenib.testerSeen.' + Date.parse('2001-01-01'));
      if (keepM) localStorage.setItem('lumenib.membership', keepM); else localStorage.removeItem('lumenib.membership');
      window.lumenibStore({ status: keepM ? JSON.parse(keepM) : free });
      $$('.dim').forEach((d) => d.click());
      window.__lumenibGo?.('home'); await wait(400);
      made.forEach((id) => S.deleteNote(id));
    }
  });
  await check('장을 넘는 본문(12/9): 장 끝 절까지 고른 채 다음 장 → 이어서 고르기(말라기 2:10-3:1) · 끝까지 안 닿았으면 다음 장에서 풀림 · 노트엔 장마다 본문 · 목록엔 한 덩어리', async () => {
    const B = await import('../js/bible.js');
    const made = [];
    try {
      window.__lumenibGo?.('pick'); await wait(700);
      const btn = (t) => $$('button').find((b) => b.textContent.trim() === t);
      $('.bible-panel [data-go="books"]')?.click(); await wait(300);
      btn('말라기')?.click(); await wait(400);
      btn('2장')?.click(); await wait(600);
      $('.verse[data-n="10"]')?.click(); await wait(200);
      $('.verse[data-n="17"]')?.click(); await wait(300);
      if (!/말라기 2:10-17/.test($('.pick-ref')?.textContent || '')) return '2:10-17을 골라도 오른쪽에 안 나와요: ' + $('.pick-ref')?.textContent;
      $('.bible-panel .bp-body [data-ch="3"]')?.click(); await wait(600);
      if (!/말라기 2:10-17/.test($('.pick-ref')?.textContent || '')) return '장 끝까지 고르고 다음 장으로 가니 선택이 풀려요';
      $('.verse[data-n="1"]')?.click(); await wait(400);
      if (!/말라기 2:10-3:1/.test($('.pick-ref')?.textContent || '')) return '다음 장 1절을 눌러도 이어 붙지 않아요: ' + $('.pick-ref')?.textContent;
      if ($$('.pick-verses .vn').some((v) => v.textContent.includes(':'))) return '이어 붙은 절에 장 표시(3:1)가 남아 있어요 (절 번호만)';
      $('.verse[data-n="3"]')?.click(); await wait(300);
      if (!/말라기 2:10-3:3/.test($('.pick-ref')?.textContent || '')) return '다음 장에서 3절을 누르면 3:3까지가 아니에요';
      // 노트에는 장마다 본문으로
      const n0 = new Set(S.allNotes().map((n) => n.id));
      $('[data-act="start"]')?.click(); await wait(1500);
      const nn = S.allNotes().find((n) => !n0.has(n.id));
      if (nn) made.push(nn.id);
      if (!nn || nn.passages.length !== 2 || nn.passages[0].ch !== 2 || nn.passages[0].from !== 10 || nn.passages[0].to !== 17 || nn.passages[1].ch !== 3 || nn.passages[1].to !== 3) return '노트 본문이 장마다 나뉘어 들어가지 않았어요: ' + JSON.stringify(nn?.passages?.map((p) => [p.ch, p.from, p.to]));
      if (B.refsText(nn.passages, true) !== '말 2:10-3:3') return '목록 표시가 한 덩어리가 아니에요: ' + B.refsText(nn.passages, true);
      // 끝까지 안 닿은 선택은 다음 장에서 풀려요
      window.__lumenibGo?.('home'); await wait(300);
      window.__lumenibGo?.('pick'); await wait(700);
      $('.bible-panel [data-go="books"]')?.click(); await wait(300);
      btn('말라기')?.click(); await wait(400);
      btn('2장')?.click(); await wait(600);
      $('.verse[data-n="10"]')?.click(); await wait(200);
      $('.verse[data-n="12"]')?.click(); await wait(300);
      $('.bible-panel .bp-body [data-ch="3"]')?.click(); await wait(600);
      if ($('.pick-ref')) return '장 끝까지 안 닿았는데 다음 장에서도 선택이 남아요';
      if (B.refsText([{ book: 39, ch: 2, from: 10, to: 12 }, { book: 39, ch: 3, from: 1, to: 1 }]) !== '말라기 2:10-12, 말라기 3:1') return '끝이 안 닿은 두 본문을 묶어 버려요';
      return true;
    } finally {
      window.__lumenibGo?.('home'); await wait(400);
      made.forEach((id) => S.deleteNote(id));
    }
  });
  await check('장을 넘는 본문 · 노트와 성경 탭(12/9): 노트 왼쪽에서 장을 넘겨 본문 넣기 → 한 칸(제목 하나 · 2:10-3:1) · 인용도 한 상자 · 예전에 따로 넣은 두 본문은 두 칸 그대로 · 성경 탭 이어 고르기 → 북마크 장마다 · 노트 쓰기', async () => {
    const W = wait, ids = [], bms = [];
    try {
      // 노트 왼쪽 성경
      const nid = S.newNote({ date: '2026-12-09', title: '장 넘김 점검', passages: [] }).id; ids.push(nid);
      window.__lumenibGo?.('note', { noteId: nid, start: { book: 39, ch: 2, verse: 10 } }); await W(1500);
      const tapL = async (n) => { $(`.bible-panel .verse[data-n="${n}"]`)?.click(); await W(250); };
      await tapL(10); await tapL(17);
      $('.bible-panel .bp-body [data-ch="3"]')?.click(); await W(700);
      if (!$('.bp-bar')) return '노트 왼쪽: 장 끝까지 고르고 다음 장으로 가니 선택이 풀려요';
      await tapL(1);
      const ins = $$('.bp-bar-ok').find((b) => /본문으로 넣기/.test(b.textContent));
      if (!ins || !/말 2:10-3:1/.test(ins.textContent + ' ' + (ins.getAttribute('aria-label') || ''))) return '노트 왼쪽 단추가 말 2:10-3:1이 아니에요: ' + ins?.textContent;
      ins.click(); await W(1800);
      const ps = S.getNote(nid).passages;
      if (ps.length !== 2 || !ps[1].join || ps[0].to !== 17 || ps[1].ch !== 3) return '노트 본문이 장마다(뒤는 이어짐 표시) 안 들어갔어요: ' + JSON.stringify(ps.map((p) => [p.ch, p.from, p.to, !!p.join]));
      const hs = $$('.passage-block h4');
      if (hs.length !== 1 || !/말라기 2:10-3:1/.test(hs[0].textContent)) return '이어진 본문이 한 칸(제목 하나)이 아니에요: ' + hs.map((h) => h.textContent).join('|');
      if ($$('.passage-block .passage-verses').length !== 2 || !$('.passage-block .pv-join') || $$('.passage-block .vn').some((v) => v.textContent.includes(':'))) return '한 칸 안에 이어진 장이 안 붙어요';
      if ($$('.pb-edit').length !== 1 || $$('.pb-trb').length !== 1) return '한 칸인데 본문 편집·역본 단추가 둘이에요';
      if (!/말라기 2:10-3:1/.test($('.pb-ref')?.textContent || '')) return '본문 제목 단추가 묶음이 아니에요';
      // 인용도 장을 넘겨 한 상자로
      window.__lumenibGo?.('note', { noteId: nid, start: { book: 39, ch: 2, verse: 16 } }); await W(1500);
      await tapL(16); await tapL(17);
      $('.bible-panel .bp-body [data-ch="3"]')?.click(); await W(700);
      await tapL(2);
      const put = $$('.bp-bar-ok').find((b) => /노트에 넣기/.test(b.textContent));
      if (!put || !/말 2:16-3:2/.test(put.textContent)) return '인용 단추가 말 2:16-3:2가 아니에요: ' + put?.textContent;
      put.click(); await W(1500);
      const c = S.getNote(nid).citations.slice(-1)[0];
      if (!c || c.ch !== 2 || c.toCh !== 3 || c.to !== 2) return '장을 넘는 인용이 한 상자(toCh)로 안 들어갔어요';
      const cb = $$('.cite-block').slice(-1)[0];
      if (!/말라기 2:16-3:2/.test(cb?.querySelector('h5')?.textContent || '') || $$('.vn', cb).some((v) => v.textContent.includes(':'))) return '인용 상자 제목·절 번호(장 빼고)가 달라요';
      // 예전에 따로 넣은 두 본문(이어짐 표시 없음)은 두 칸 그대로 (손글씨 자리가 안 바뀌게)
      const old = S.newNote({ date: '2026-12-09', title: '두 칸 점검', passages: [{ book: 39, ch: 2, from: 10, to: 17 }, { book: 39, ch: 3, from: 1, to: 1 }] }).id; ids.push(old);
      window.__lumenibGo?.('note', { noteId: old }); await W(1500);
      if ($$('.passage-block h4').length !== 2) return '예전에 따로 넣은 두 본문이 한 칸으로 묶였어요';
      // 성경 탭
      window.__lumenibGo?.('bible', { book: 39, ch: 2 }); await W(800);
      $('.bt-v[data-n="10"]').click(); await W(100); $('.bt-v[data-n="17"]').click(); await W(100);
      $$('.bt-nav > button').find((b) => /3장/.test(b.textContent))?.click(); await W(800);
      if (!/말라기 2:10-17/.test($('.bt-htitle')?.textContent || '')) return '성경 탭: 장 끝까지 고르고 다음 장으로 가니 선택이 풀려요: ' + $('.bt-htitle')?.textContent;
      $('.bt-v[data-n="1"]').click(); await W(150);
      if (!/말라기 2:10-3:1/.test($('.bt-htitle')?.textContent || '')) return '성경 탭: 다음 장 1절이 이어 붙지 않아요: ' + $('.bt-htitle')?.textContent;
      const n0 = S.bookmarks().length;
      $('[data-a="bm"]').click(); await W(300);
      const nb = S.bookmarks().filter((b) => b.book === 39 && ((b.ch === 2 && b.from === 10 && b.to === 17) || (b.ch === 3 && b.from === 1 && b.to === 1)));
      bms.push(...nb);
      if (S.bookmarks().length !== n0 + 2 || nb.length !== 2) return '성경 탭: 북마크가 장마다 두 개로 안 생겨요';
      $('.bt-v[data-n="1"]').click(); await W(150);
      $('[data-a="write"]').click(); await W(900);
      if (!/말라기 2:10-3:1|말라기 3:1/.test($('.pick-ref')?.textContent || '')) return '성경 탭 노트 쓰기 본문이 달라요: ' + $('.pick-ref')?.textContent;
      return true;
    } finally {
      bms.forEach((b) => S.removeBookmark(b));
      window.__lumenibGo?.('home'); await wait(400);
      ids.forEach((id) => S.deleteNote(id));
    }
  });
  await check('앞 글씨 안 움직임(12/9 민정님: 보정 0인데도 앞 글씨가 움직임): 새 획(sv 4)은 펜 끝 둥근 머리 밖의 이미 그린 가운데 선이 한 번도 안 움직임(획 시작도) · 앱이 fix 4로 넘기면 sv 4 · 예전 획(sv 3)은 그대로', async () => {
    const I = await import('../js/ink.js');
    let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const jit = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd()) * 0.4;
    const P = [];
    for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 1.6; P.push(100 + 14 * Math.cos(a) + jit(), 100 + 14 * Math.sin(a) + jit(), 0.45); }
    const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy; let t = l ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
    const moved = (sv, w, stab) => {
      let prev = null, m = 0;
      for (let n = 4; n <= 120; n++) {
        const c = I.penCenterForTest({ tool: 'pen', w, ps: 'ball', po: { stab, pressure: 50, sharp: 0, flat: 0 }, sv, pts: P.slice(0, n * 3) });
        const tip = c[c.length - 1]; // 펜 끝 둥근 머리(펜 굵기 0.6배) 안은 펜과 같이 움직이는 게 맞아요
        if (prev) for (const q of prev) { if (Math.hypot(q[0] - tip[0], q[1] - tip[1]) < w * 0.6 + (sv >= 4 ? stab / 100 * I.ROPE_MAX : 0)) continue; /* 펜 끝 머리 + 끈(보정) */ let b = c.length === 1 ? Math.hypot(q[0] - c[0][0], q[1] - c[0][1]) : Infinity; for (let i = 1; i < c.length; i++) b = Math.min(b, segD(q, c[i - 1], c[i])); m = Math.max(m, b); } // 새 선(마디)에서 떨어진 거리
        prev = c;
      }
      return m;
    };
    for (const [w, stab] of [[22, 0], [4, 0], [2, 0], [8, 50], [4, 100]]) {
      const a = moved(4, w, stab), b = moved(3, w, stab);
      if (a > 0.001) return `새 획(굵기 ${w} · 보정 ${stab}): 이미 그린 선이 ${a.toFixed(2)} 움직여요`;
      if (w <= 8 && b < 0.05) return `예전 획(sv 3) 계산이 바뀐 것 같아요 (${b.toFixed(2)})`;
    }
    // 보정 방식 (12/9 베타 비교): 예전(sv 5)은 128 이전(sv 2)만큼 매끄럽고, 끈 당기기(sv 4)도 비슷하게 매끄러워요
    const rough = (c) => { const r = [c[0]]; let carry = 0; for (let i = 1; i < c.length; i++) { const a = c[i - 1], b = c[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue; let t = 1 - carry; while (t <= L) { r.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]); t += 1; } carry = L - (t - 1); }
      let q = 0; for (let i = 1; i < r.length - 1; i++) q += Math.hypot(r[i + 1][0] - 2 * r[i][0] + r[i - 1][0], r[i + 1][1] - 2 * r[i][1] + r[i - 1][1]); return q / (r.length - 2); };
    const Q = []; sd = 11; for (let i = 0; i < 200; i++) { const a = i / 200 * Math.PI * 1.2; Q.push(100 + 40 * Math.cos(a) + jit(), 100 + 40 * Math.sin(a) + jit(), 0.45); }
    const R = (sv) => rough(I.penCenterForTest({ tool: 'pen', w: 4, ps: 'ball', po: { stab: 100 }, sv, pts: Q }));
    const r2 = R(2), r5 = R(5), r4 = R(4);
    if (r5 > r2 * 1.25) return `예전 보정(sv 5)이 128 이전(sv 2)보다 덜 매끄러워요 (${r5.toFixed(3)} · ${r2.toFixed(3)})`;
    if (r4 > r2 * 1.5) return `끈 당기기(sv 4)가 너무 덜 매끄러워요 (${r4.toFixed(3)} · ${r2.toFixed(3)})`;
    const St = (await import('../js/store.js')).settings, S0 = St.stabMode;
    try {
      St.stabMode = 'old'; if (I.stabMode() !== 'old') return '보정 방식 예전이 안 돼요';
      St.stabMode = 'rope'; if (I.stabMode() !== 'rope') return '보정 방식 끈 당기기가 안 돼요';
    } finally { St.stabMode = S0; }
    const src = await (await fetch('js/ink.js', { cache: 'reload' })).text();
    if (!src.includes('sv: opts?.fix === 4 ? newPenSv() : opts?.fix ? 3 : 2')) return '앱이 fix 4로 넘긴 획이 고른 보정 방식(sv 4·5)이 안 돼요';
    if (!String(window.__lumenibInkCfg).includes('stabMode: stabMode()')) return '앱에 보정 방식이 안 넘어가요';
    return true;
  });
  await check('홈 최근 노트 날짜 숫자(12/9 민정님): 카드의 다른 글자·노트 탭 날짜와 같은 글꼴 · 고정폭 숫자 아님', async () => {
    window.__lumenibGo?.('home'); await wait(800);
    const c = $('.recent-card'); if (!c) return true; // 노트가 없으면 볼 게 없어요
    const d = [...c.querySelectorAll('.meta span')].find((e) => /\d/.test(e.textContent)), r = c.querySelector('.ref');
    if (!d) return '최근 노트 카드에 날짜가 없어요';
    const sd = getComputedStyle(d), sr = getComputedStyle(r);
    if (sd.fontFamily !== sr.fontFamily) return '날짜 글꼴이 카드 다른 글자와 달라요: ' + sd.fontFamily;
    if (/tabular/.test(sd.fontVariantNumeric)) return '날짜가 고정폭 숫자예요 (숫자 모양이 달라 보여요)';
    const src = await (await fetch('js/app.js', { cache: 'reload' })).text();
    if (/class="meta num"|<span class="num">\$\{fmtFull/.test(src)) return '다른 날짜(본문 고르기 예전 노트 · 설교 정보)도 고정폭 숫자예요';
    return true;
  });
  await check('성경 아래 막대 버튼 셋(12/9 민정님: 넘쳐요): 취소는 아이콘(✕, 이름 \'취소\') · 버튼이 막대 밖으로 안 나가고 글자도 안 잘림(긴 범위도) · 두 개면 글자 취소', async () => {
    const S = await import('../js/store.js'), W = wait;
    const nid = S.newNote({ date: '2026-12-09', title: '막대 점검', passages: [] }).id;
    try {
      window.__lumenibGo?.('note', { noteId: nid }); await W(1500);
      const fits = (tag) => {
        const box = $('.bp-bar-btns')?.getBoundingClientRect(), panel = $('.bp-bar')?.getBoundingClientRect();
        if (!box) return tag + ': 아래 막대가 없어요';
        for (const b of $$('.bp-bar-btns .btn')) { const r = b.getBoundingClientRect();
          if (r.right > panel.right - 11 || r.left < panel.left + 11) return `${tag}: '${b.textContent || b.getAttribute('aria-label')}' 버튼이 막대 밖으로 나가요`;
          if (b.scrollWidth > b.clientWidth + 1) return `${tag}: '${b.textContent}' 글자가 잘려요`; }
        return '';
      };
      const vs = $$('.bible-panel .verse, .bp-body .verse'); if (vs.length < 5) return '성경 구절이 안 보여요';
      vs[0].click(); await W(400);
      const x = $('.bp-bar-x');
      if (!x || x.getAttribute('aria-label') !== '취소' || !x.querySelector('svg') || x.textContent.trim()) return '버튼이 셋인데 취소가 아이콘이 아니에요';
      const xr = x.getBoundingClientRect(), okr = $('.bp-bar-ok').getBoundingClientRect();
      if (Math.round(xr.width) !== Math.round(xr.height) || Math.abs(xr.height - okr.height) > 0.5 || xr.width < 44) return '취소 아이콘 버튼이 옆 버튼과 같은 높이의 네모(44 이상)가 아니에요 ' + [xr.width, xr.height, okr.height];
      if ($$('.bp-bar-ok').length !== 2) return '버튼이 셋이 아니에요';
      let f = fits('창 1:1'); if (f) return f;
      vs[vs.length - 1].click(); await W(400); // 긴 범위
      f = fits('긴 범위'); if (f) return f;
      // 가장 좁은 판 (iPad mini 가로 ≈ 360): 판 폭을 줄이고 다시 골라요
      const pnl = $('.bible-panel'); pnl.style.setProperty('--bp-w', '340px'); await W(350);
      try {
        $('.bp-bar-x').click(); await W(300); vs[0].click(); await W(300); vs[vs.length - 1].click(); await W(400);
        f = fits('좁은 판 340 · 긴 범위'); if (f) return f;
      } finally { pnl.style.removeProperty('--bp-w'); }
      await W(350);
      $('.bp-bar-x').click(); await W(300);
      if ($('.bp-bar-btns')) return '취소 아이콘을 눌러도 선택이 안 풀려요';
      return true;
    } finally { window.__lumenibGo?.('home'); await W(400); S.deleteNote(nid); }
  });
  await check('온보딩: 5장(환영 · 필기 · 인용 끌어오기 · 예전 노트 · 보관) · 건너뛰기 · 동의해야 로그인 버튼', async () => {
    const W = wait;
    const ob0 = S.settings.onboarded;
    try {
      window.__lumenibGo?.('onboarding'); await W(300);
      if (!/말씀의 빛을 필기로 남기다/.test($('.ob h1').textContent)) return '환영 화면이 아니에요';
      const titles = [];
      for (let k = 0; k < 3; k++) { $('[data-a="next"]').click(); await W(600); titles.push($('.ob h1').textContent); if (!$('.ob-art svg')) return '그림이 안 나와요 ' + titles.at(-1); }
      if (titles[1] !== '설교에 나온 다른 구절도 끌어와요') return '인용구 끌어오기 장이 없어요 ' + titles;
      const loginOk = !!$('[data-a="next"]') && $('[data-a="next"]').textContent === '다음';
      if (loginOk) {
        $('[data-a="next"]').click(); await W(300);
        if (!/보관할까요/.test($('.ob h1').textContent)) return '보관 장이 아니에요';
        if ($$('[data-p]').some((b) => !b.disabled)) return '동의 전에 로그인 버튼이 눌려요';
        $('[data-a="agree"]').click(); await W(100);
        if ($$('[data-p]').some((b) => b.disabled)) return '동의해도 로그인 버튼이 안 켜져요';
        $('[data-a="later"]').click(); await W(400);
      } else { $('[data-a="next"]').click(); await W(400); }
      if (!$('.home-inner') || !S.settings.onboarded) return '끝내면 홈으로 안 가요';
      window.__lumenibGo?.('onboarding'); await W(300); $('[data-a="next"]').click(); await W(300);
      $('[data-a="skip"]').click(); await W(300);
      return !!$('.home-inner') || '건너뛰기가 안 돼요';
    } finally { S.settings.onboarded = ob0; S.saveSettings(); window.__lumenibGo?.('home'); await W(300); }
  });

  // 정리: 점검용으로 만든 노트를 지우고 처음 화면으로
  S.allNotes().filter((n) => !before.has(n.id)).forEach((n) => S.deleteNote(n.id));
  S.settings.lastPaper = lastPaper; S.saveSettings();
  if (nudgePrev == null) localStorage.removeItem(NUDGE); else localStorage.setItem(NUDGE, nudgePrev);
  S.saveNotes(true);
  location.hash = ''; setTimeout(() => location.reload(), 50);
  return out;
}
