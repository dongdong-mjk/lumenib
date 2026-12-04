// Microsoft Clarity (사용성 테스트용). CLARITY_ID가 비어 있으면 아무것도 하지 않아요.
// 손글씨(캔버스)는 Clarity 녹화에 보이지 않아요. 터치 위치와 화면 흐름만 남아요.
const CLARITY_ID = 'zfyadfdcs2';

// 민정님 기기는 기록에서 빼기: 주소 끝에 ?me 를 붙여 한 번 열면 이 기기는 계속 빠져요. ?me=off 로 다시 켜요.
const OPT_KEY = 'lumenib.noTrack';
let optOut = false;
try {
  const q = new URLSearchParams(location.search);
  if (q.has('me')) {
    if (q.get('me') === 'off') localStorage.removeItem(OPT_KEY); else localStorage.setItem(OPT_KEY, '1');
    history.replaceState(null, '', location.pathname);
    window.__trackMsg = q.get('me') === 'off' ? '이 기기도 사용 기록에 다시 포함돼요' : '이 기기는 사용 기록에서 빠져요';
  }
  optOut = localStorage.getItem(OPT_KEY) === '1';
} catch {}
export const isTracking = () => on;
// 설정의 "앱 사용 기록 보내기" 스위치 (11/26). 끄면 바로 멈추고, 다음에 켤 때부터 불러오지 않아요
export const trackingPref = () => { try { return localStorage.getItem(OPT_KEY) !== '1'; } catch { return true; } };
export function setTrackingPref(v) {
  try { if (v) localStorage.removeItem(OPT_KEY); else localStorage.setItem(OPT_KEY, '1'); } catch {}
  if (!v && window.clarity) { try { window.clarity('consent', false); window.clarity('stop'); } catch {} }
}
const on = !!CLARITY_ID && !optOut && !/^(localhost|127\.)/.test(location.hostname);
if (on) {
  (function (c, l, a, r, i, t, y) {
    c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
    t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
    y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
  })(window, document, 'clarity', 'script', CLARITY_ID);
}
const c = (...a) => { if (on && window.clarity) window.clarity(...a); };

// 화면 이름: 녹화 · 히트맵을 화면별로 거를 때 써요 (필터의 '사용자 지정 태그 → screen')
export function screen(name) { c('set', 'screen', name); c('event', 'screen_' + name); }
// 과제 이벤트: 필터의 '사용자 지정 이벤트'에서 골라 봐요
export function track(name) { c('event', name); }
// 녹화에 붙는 태그 (필터의 '사용자 지정 태그'): 문제 난 기기를 골라 볼 때 써요 (12/1)
export function tag(k, v) { c('set', k, String(v).slice(0, 120)); }
// 어느 iPadOS에서 생기는지 바로 거를 수 있게 OS 버전을 태그로 (예: ios=18.6)
try { const m = navigator.userAgent.match(/OS (\d+)[_.](\d+)/); if (m) tag('ios', m[1] + '.' + m[2]); } catch {}
// iPad 앱은 주소창 정보가 맥처럼 나와서 위 번호가 안 잡혀요: 웹 엔진이 26 이상인지로 나눠 봐요 (webkit26 = yes/no)
try { tag('webkit26', CSS.supports('anchor-name: --a') ? 'yes' : 'no'); } catch {}
// 웹 오류를 녹화에 남겨요: 필터 '사용자 지정 이벤트 → js_error', 태그 js_error에 내용
window.addEventListener('error', (e) => { c('event', 'js_error'); tag('js_error', (e.message || '') + ' @' + (e.filename || '').split('/').pop() + ':' + (e.lineno || '')); });
window.addEventListener('unhandledrejection', (e) => { c('event', 'js_error'); tag('js_error', 'promise: ' + (e.reason?.message || e.reason || '')); });
// 아이패드 앱에서 쓴 건지, 웹(사파리 등)에서 쓴 건지 + 앱 빌드 (필터: 사용자 지정 태그 → app / build)
try { tag('app', window.webkit?.messageHandlers?.lumenibNative ? 'ipad-app' : 'web'); tag('site', /\/beta\/[^/]*$/.test(location.pathname) ? 'beta' : 'main'); if (window.__lumenibVersion) tag('build', window.__lumenibVersion); } catch {}
