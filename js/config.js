// =====================================================================
//  전시 설정 — 이 파일만 고치면 됩니다.
//  (URL 파라미터가 있으면 URL이 우선합니다: ?sw=2400&sh=750&split=0.5 …)
// =====================================================================
window.EXHIBIT_CONFIG = {

  // ── 전체 가상 장면 ────────────────────────────────────────────────
  // 모든 오브젝트의 좌표는 이 "가상 장면" 안의 좌표입니다. 화면 크기와 무관합니다.
  // 현재 스크린샷 비율을 가로로 두 배 한 값이 아니라, 아래 숫자를 직접 정하세요.
  //   예) 벽 한 면이 16:10 인 프로젝터 두 대 → 2400 x 750 (= 2 x 1200x750)
  //       벽 한 면이 16:9 인 경우             → 3200 x 900
  scene: { width: 2400, height: 750 },

  // 실제 벽 모서리(분할선)의 위치. 0.5 = 정중앙. 0.2 ~ 0.8
  // 왼쪽 출력 = 장면의 [0, split], 오른쪽 출력 = [split, 1]
  split: 0.5,

  // 방 이름(채널 이름). 같은 이름끼리만 서로 연결됩니다. (비밀번호가 아님 — 쓰기 권한은 아래 인증이 결정)
  room: 'exhibition',

  // ── 동기화 서비스 (Supabase) ──────────────────────────────────────
  // 비워 두면 같은 브라우저 안의 탭끼리만 동기화되는 '로컬 모드'로 동작합니다. (README 3장 참고)
  // anonKey 는 공개용 키라서 프런트엔드에 들어가도 되지만, service_role 키는 절대 넣지 마세요.
  supabase: {
    url: 'https://xbwoeyboxodigufqfejx.supabase.co/rest/v1/',        // 예) 'https://abcdxyz.supabase.co'
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhid29leWJveG9kaWd1ZnFmZWp4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4OTM5MjEsImV4cCI6MjExMTQ2OTkyMX0.ch6OpIl9R-UQYbrNHkxMRX-PL8unUP1dDJmXFZi1uzY
',    // 예) 'eyJhbGciOi...' (Project Settings → API → anon public)
    libUrl: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',
    libFallback: 'libraries/supabase.min.js'
  },
  transport: 'auto',          // 'auto' | 'local' | 'supabase'

  // ── 품질 ──────────────────────────────────────────────────────────
  // 'low' | 'balanced' | 'high'  (모드별 기본값. ?q=low 처럼 URL로 바꿀 수 있음)
  quality: { standalone: 'balanced', controller: 'balanced', display: 'high' },
  // 프레임이 오래 낮으면 한 단계씩 자동으로 낮춤 (프로젝터 출력은 모양이 바뀌지 않도록 기본 꺼짐)
  autoDegrade: { standalone: true, controller: true, display: false },

  // ── 동기화 빈도 ───────────────────────────────────────────────────
  sync: {
    poseHz: 20,               // 조작 중 변경분 전송 빈도 (최대)
    idleHz: 4,                // 조용할 때 변화 검사 빈도
    snapshotEveryMs: 3000,    // 전체 상태 하트비트 (늦게 접속·유실 복구용)
    persistDebounceMs: 1500,  // 서버 저장(새로고침 복구용) 지연
    staleMs: 8000,            // 이 시간 동안 소식이 없으면 출력 화면이 서버 저장본을 다시 읽음
    restoreMaxAgeMs: 12 * 3600 * 1000   // 이보다 오래된 저장 상태는 새로 시작
  },

  // 관리자 패널 숨은 진입: 화면 왼쪽 위 모서리를 이 횟수만큼 빠르게 누름 (또는 URL에 &admin=1)
  admin: { taps: 5 }
};
