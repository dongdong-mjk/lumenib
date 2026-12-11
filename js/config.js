// 서버(Supabase) 연결 정보. 둘 다 '공개용' 값이라 코드에 넣어도 괜찮아요.
// (진짜 비밀번호인 service_role / secret 키는 절대 여기에 넣지 않아요.)
// 비어 있으면 로그인 기능이 숨겨지고, 지금처럼 기기에만 저장해요.
export const SUPABASE_URL = 'https://pyfjmqahwsbapsjrbnbx.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_hveg52_968ainpoKQmLs8A_pFDYOdy7'; // Publishable key (공개용)

// 로그인 버튼: Supabase에서 켠 것만 true
// 구글·카카오는 콘솔 설정이 끝나면 true. 이메일은 쓰지 않기로 함(11/21 민정님: 버튼이 너무 많아서). 다 false면 로그인 줄이 숨겨져요.
export const LOGIN = { google: true, kakao: true, apple: true, email: false }; // apple: 앱 안에서만 보여요(iPad 기본 Apple 로그인 창, 11/26)
// 이메일 로그인 방식: 'link' = 메일 속 링크 누르기 (기본 메일 템플릿), 'code' = 메일 속 숫자 넣기 (SMTP 연결 후 템플릿에 {{ .Token }} 넣었을 때)
export const EMAIL_MODE = 'link';

// 첫 로그인 때 보여 주는 보관 안내 (바꾸면 VERSION도 올려요 → 다음 로그인 때 다시 동의 받아요)
export const CONSENT = {
  VERSION: '2026-12-11', // 12/11: 만 14세 이상 확인 추가 (로그인한 사람은 다음에 앱을 열 때 한 번 다시 동의)
  // 이전: '2026-12-01' // 11/26: 테스트용 보관 기간 문구를 출시용(탈퇴할 때까지)으로 바꿈 → 다음 로그인 때 한 번 다시 동의
  KEEP_UNTIL: '탈퇴할 때까지예요. 탈퇴하면 바로 지워요.',
};

// 앱 최소 빌드 (12/5): 앱은 이 사이트를 그때그때 불러와서, 웹을 올리면 옛 빌드도 바로 새 웹을 받아요.
// 보통은 기능 표시(__lumenibCatPop 등)를 보고 옛 빌드에선 웹이 대신 그려서 괜찮아요.
// 꼭 새 앱이 있어야 하는 변경이 생기면 아래 숫자를 올려요 (TestFlight에 그 빌드를 먼저 올린 뒤에).
//  - MIN_APP_BUILD: 이보다 낮은 빌드는 켤 때 한 번 "새 버전이 나왔어요" 안내 (막지는 않아요). 12/9 132 = 외부 테스터에게 132가 열려서, 그보다 낮은 앱은 켤 때 한 번 업데이트 안내
//  - FEATURE_MIN_BUILD: 기능별 최소 빌드. 낮은 빌드에서 그 기능을 누르면 같은 안내를 띄우고 그 기능은 열지 않아요
//    쓰는 법: 웹 코드에서 if (!appCan('기능이름')) return;  그리고 여기 { 기능이름: 빌드번호 } 추가
// 웹(브라우저)에서는 안내가 뜨지 않아요. 자세한 건 README '앱 최소 빌드' 참고
export const MIN_APP_BUILD = 132;
export const FEATURE_MIN_BUILD = {};
// 설정 > 앱 정보 '최신 버전이에요 / 새 버전이 있어요' 기준 (12/8). TestFlight에 새 빌드를 올리면 같이 올려요
export const LATEST_APP_BUILD = 132;

// 멤버십 (12/8 민정님 결정). 결제 화면은 아직 없어요. 만들 때 이 값을 써요 (App Store Connect · ios/App/App/Lumenib.storekit과 같게)
// 무료 노트 제한 (11/26 정책 · 12/8 민정님: 만들어 두고 출시 때 켜기). true면 모든 사람에게 켜져요.
// 꺼져 있어도 베타 주소에서는 설정 맨 아래 '베타 점검'에서 이 기기만 켜 볼 수 있어요.
export const FREE_LIMIT_ENABLED = false;
export const FREE_NOTES = 3;
// 앱 밖 웹 막기 (12/11 민정님: 출시는 iPad 앱만). true면 Safari·크롬 등 앱 밖에서 연 사이트(실제·베타 주소)는 'iPad 앱에서 쓸 수 있어요' 화면만.
// 약관·개인정보·문의 페이지(terms.html 등)는 그대로 열려요. 내 컴퓨터 점검 환경(localhost)도 열려요.
// 꺼져 있어도 베타 주소에서는 설정 맨 아래 '베타 점검'에서 이 브라우저만 켜 볼 수 있어요.
export const WEB_BLOCK_ENABLED = true; // 12/11 민정님: 지금 바로 켜기 (테스터는 모두 TestFlight)
// 출시 뒤 App Store 주소를 넣으면 막는 화면에 'App Store에서 받기' 단추가 생겨요
export const APP_STORE_URL = '';
// 테스터 무료 (12/9 민정님): 출시 기준일 전에 노트를 TESTER_MIN_NOTES개 이상 쓴 테스터는
// 무료 기간이 끝날 때까지 노트 제한 없이 써요. 날짜는 'YYYY-MM-DD'(한국 시간 0시). 출시일을 정하면 채워요.
// TESTER_FREE_UNTIL을 비워 두면 출시 기준일 + 1년이에요 (이 날 0시에 끝나요).
export const LAUNCH_DATE = '';
export const TESTER_FREE_UNTIL = '';
// 출시 전에 쓴 노트가 이만큼 이상인 테스터만 (12/9 민정님: 4개 이상 = 무료 한도를 넘는 사람만)
export const TESTER_MIN_NOTES = 4;

export const MEMBERSHIP = {
  monthly: { id: 'io.github.dongdongmjk.lumenib.membership.monthly', price: 3300, label: '월간' },
  yearly: { id: 'io.github.dongdongmjk.lumenib.membership.yearly', price: 25900, label: '연간', sub: '월간 결제 대비 약 35% 절약 · 연 1회 결제' },
};
