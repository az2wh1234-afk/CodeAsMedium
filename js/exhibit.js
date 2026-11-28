// =====================================================================
//  전시 계층 (exhibit.js) — sketch.js 보다 먼저 불러옵니다.
//   · 모드(URL 파라미터) 해석, 가상 장면 크기·분할선, 출력 화면 자르기(CSS)
//   · 터치/마우스 좌표 → 가상 장면 좌표 변환 (여백 제외)
//   · 공유 시계, 품질 프리셋, FPS·구간별 시간 측정
//   · 관리자 패널(숨김), 보정 화면, 전체 화면, 터치 중단 시 잡기 해제
//  원본 스케치는 이 파일이 만든 EX 객체와 몇 개의 훅(ex*)만 사용합니다.
// =====================================================================
'use strict';

const EX = (function () {
  const C = window.EXHIBIT_CONFIG || {};
  const qs = new URLSearchParams(location.search);
  const pick = (v, list, d) => (list.indexOf(v) >= 0 ? v : d);
  const num = (v, d, lo, hi) => { const n = parseFloat(v); return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const clean = s => String(s || '').replace(/[^\w\-]/g, '').slice(0, 40);

  const mode = pick(qs.get('mode'), ['standalone', 'controller', 'display', 'calibrate'], 'standalone');
  const side = (mode === 'display' || mode === 'calibrate') ? pick(qs.get('side'), ['left', 'right', 'both'], mode === 'calibrate' ? 'both' : 'left') : 'both';   // 조작·독립 실행은 항상 전체
  const sceneQ = qs.get('scene');
  const fluid = mode === 'standalone' && sceneQ !== 'fixed' && sceneQ !== '1';   // 독립 실행은 원래처럼 창 크기에 맞춤

  const PRESETS = {
    low:      { name: 'low',      dens: 1,   lightScale: 0.35, mirrorEvery: 6, mirrorMax: 160, wallScale: 0.5,  wallHz: 8,  shadowLamps: 2,  fxLamps: 2,  rain: 0.5, overlapEnts: 12,  fps: 30 },
    balanced: { name: 'balanced', dens: 1.5, lightScale: 0.5,  mirrorEvery: 3, mirrorMax: 256, wallScale: 0.85, wallHz: 20, shadowLamps: 4,  fxLamps: 4,  rain: 0.8, overlapEnts: 24,  fps: 60 },
    high:     { name: 'high',     dens: 2,   lightScale: 1,    mirrorEvery: 1, mirrorMax: 512, wallScale: 1,    wallHz: 60, shadowLamps: 12, fxLamps: 12, rain: 1,   overlapEnts: 120, fps: 60 }
  };
  const qname = pick(qs.get('q'), ['low', 'balanced', 'high'], (C.quality && C.quality[mode === 'calibrate' ? 'display' : mode]) || 'balanced');
  const adC = C.autoDegrade || {};
  const autoDeg = qs.get('auto') === '1' ? true : qs.get('auto') === '0' ? false : !!adC[mode === 'calibrate' ? 'display' : mode];

  const sc = C.scene || { width: 2400, height: 750 };
  const E = {
    mode, side, fluid,
    // 출력 화면(또는 쓰기 권한이 없는 조작 화면)은 '따라가기' 모드: 입력 무시, 조작 기기의 상태를 그대로 표시
    get isDisplay() { return this.mode === 'display' || (this.mode === 'controller' && this.net.role === 'reader'); },
    get readOnly() { return this.mode === 'display' || this.mode === 'calibrate' || (this.mode === 'controller' && this.net.role === 'reader'); },
    isController: mode === 'controller',
    syncOn: mode === 'controller' || mode === 'display',
    room: clean(qs.get('room') || C.room || 'exhibition') || 'exhibition',
    W: num(qs.get('sw'), sc.width, 400, 8000),
    H: num(qs.get('sh'), sc.height, 200, 4000),
    split: num(qs.get('split'), C.split == null ? 0.5 : C.split, 0.2, 0.8),
    fit: pick(qs.get('fit'), ['contain', 'fill', 'cover'], 'contain'),
    adminURL: qs.get('admin') === '1',
    fpsURL: qs.get('fps') === '1',
    calibURL: qs.get('calib') === '1' || mode === 'calibrate',
    calib: false,                 // 보정 화면 표시 (URL 또는 관리자가 켬)
    ctl: { calib: false },        // 관리자가 모든 출력에 보내는 제어값
    cfg: C,
    PRESETS, Q: PRESETS[qname], qname, autoDeg,
    showReset: mode === 'standalone',   // 새로고침 아이콘은 독립 실행에서만 (전시에서는 관리자 패널)
    ghost: null,                  // 출력 화면: 조작자가 잡고 있는 판 (들린 그림자 표현용)
    nextUid: 2,                   // 판 고유 번호 (원본 두 판은 0, 1)
    epoch: Date.now(),            // 공유 시계의 0초 (조작 기기가 정하고 스냅샷으로 전파)
    clock: { off: 0, target: 0, samples: [], synced: false },
    ptr: { cx: -1, cy: -1, down: false, inside: false, active: false, t: 0, id: null, type: 'mouse' },
    view: null, viewEl: null, canvasEl: null, curDensity: 1, pendingDensity: 0,
    net: { transport: 'none', status: 'idle', authorized: null, writer: false, lastMsgAt: 0, sent: 0, recv: 0, gaps: 0,
           errors: [], sid: '', seq: 0, conflict: false, role: '', rev: 0, lastPersistAt: 0, offsetMs: 0, user: '' },
    actions: {},                  // sync.js 가 채움: login, logout, pushFull, reset
    perf: { on: false, last: 0, ring: [], mark: 0, acc: {}, secs: {}, frames: 0, lowSince: 0, graceUntil: 0, drawMs: 0 }
  };
  return E;
})();

// ---------------------------------------------------------------------
//  공유 시계 — 모든 시간 기반 애니메이션(구름·비·물결·액자 멈춤 시각)이 이걸 씁니다
// ---------------------------------------------------------------------
function exT() { return (Date.now() + EX.clock.off - EX.epoch) / 1000; }

// 조작 기기가 보낸 메시지의 시각(ts)으로 시계를 맞춤.
//  전송 지연은 항상 +이므로 (ts - 받은 시각)의 '최댓값'이 실제 차이에 가장 가깝다. 값이 튀지 않게 천천히 따라감.
EX.clockSample = function (ts) {
  const now = Date.now(), c = EX.clock;
  c.samples.push([now, ts - now]);
  while (c.samples.length > 60 || (c.samples.length && now - c.samples[0][0] > 20000)) c.samples.shift();
  let best = -1e12;
  for (const s of c.samples) if (s[1] > best) best = s[1];
  c.target = best;
  if (!c.synced) { c.off = best; c.synced = true; }
  EX.net.offsetMs = Math.round(c.off);
};
EX.clockSlew = function () {            // 프레임마다 한 번: 오차를 프레임당 2ms 이내로만 보정 (눈에 띄는 되감김 방지)
  const c = EX.clock, d = c.target - c.off;
  if (Math.abs(d) > 1500) c.off = c.target;
  else c.off += Math.max(-2, Math.min(2, d));
};

// ---------------------------------------------------------------------
//  화면 배치 — 가상 장면을 창 안에 놓는 방법
//   standalone(유동): 창 전체 = 장면 (원래 방식)
//   controller/standalone(fixed): 장면 전체를 비율 유지로 맞춤 (여백 생김)
//   display: 장면의 왼쪽/오른쪽 절반만 보이게 자름
// ---------------------------------------------------------------------
EX.splitX = function () { return EX.fluid ? Math.round(EX.W * EX.split) : EX.W * EX.split; };

EX.region = function () {                 // 보이는 장면 구간 [x0, x1]
  const sx = EX.W * EX.split;
  if (EX.mode === 'display' || (EX.mode === 'calibrate' && EX.side !== 'both')) {
    return EX.side === 'right' ? [sx, EX.W] : [0, sx];
  }
  return [0, EX.W];
};

EX.relayout = function () {
  const el = EX.viewEl;
  if (!el) return;
  const aw = window.innerWidth, ah = window.innerHeight;
  if (EX.fluid) {
    el.className = 'fluid';
    el.style.cssText = '';
    EX.view = { x0: 0, x1: aw, rw: aw, sx: 1, sy: 1, vx: 0, vy: 0, vw: aw, vh: ah };
    document.body.style.background = '';
  } else {
    const r = EX.region(), x0 = r[0], x1 = r[1], rw = x1 - x0, rh = EX.H;
    let sx, sy;
    if (EX.fit === 'fill') { sx = aw / rw; sy = ah / rh; }
    else if (EX.fit === 'cover') { sx = sy = Math.max(aw / rw, ah / rh); }
    else { sx = sy = Math.min(aw / rw, ah / rh); }
    const vw = rw * sx, vh = rh * sy, vx = (aw - vw) / 2, vy = (ah - vh) / 2;
    EX.view = { x0, x1, rw, sx, sy, vx, vy, vw, vh };
    el.className = 'scene';
    el.style.setProperty('--vx', vx + 'px'); el.style.setProperty('--vy', vy + 'px');
    el.style.setProperty('--vw', vw + 'px'); el.style.setProperty('--vh', vh + 'px');
    el.style.setProperty('--cw', (EX.W * sx) + 'px'); el.style.setProperty('--ch', (EX.H * sy) + 'px');
    el.style.setProperty('--cx', (-x0 * sx) + 'px');
    document.body.style.background = (EX.mode === 'display' || EX.mode === 'calibrate') ? '#000' : '#2b2b2b';
  }
  // 화면에 비해 과하게 큰 백킹 스토어는 낭비 → 필요한 밀도를 다시 계산
  const d = EX.densityFor();
  if (Math.abs(d - EX.curDensity) >= 0.25) EX.pendingDensity = d;
  EX.drawCalib();
};

EX.densityFor = function () {
  const dpr = window.devicePixelRatio || 1;
  let d;
  if (EX.fluid) d = Math.min(dpr, EX.Q.dens, 2);
  else {
    const v = EX.view || { sx: 1, sy: 1 };
    d = Math.min(EX.Q.dens, Math.max(0.5, Math.max(v.sx, v.sy) * dpr));
  }
  d = Math.min(d, Math.sqrt(12e6 / (EX.W * EX.H)));          // iOS 캔버스 한계(약 16.7M 픽셀) 아래로
  return Math.max(0.5, Math.round(d * 4) / 4);
};

// 클라이언트 좌표 → 가상 장면 좌표 (여백은 inside=false)
EX.toScene = function (cx, cy) {
  const el = EX.viewEl, v = EX.view;
  if (!el || !v) return { x: cx, y: cy, inside: true };
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return { x: 0, y: 0, inside: false };
  const x = v.x0 + (cx - r.left) * (v.rw / r.width);
  const y = (cy - r.top) * (EX.H / r.height);
  return { x, y, inside: cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom };
};

// ---------------------------------------------------------------------
//  입력 좌표 추적 (p5 의 mouseX 대신 실제 장면 영역 기준으로 직접 계산)
// ---------------------------------------------------------------------
EX.ui = function (e) { return !!(e.target && e.target.closest && e.target.closest('.ex-ui')); };

(function () {
  const P = EX.ptr;
  const upd = e => {
    if (EX.ui(e)) return false;
    if (e.isPrimary === false) return false;
    P.cx = e.clientX; P.cy = e.clientY; P.type = e.pointerType || 'mouse'; P.t = performance.now();
    const s = EX.toScene(P.cx, P.cy);
    P.inside = s.inside;
    return true;
  };
  window.addEventListener('pointerdown', e => { if (upd(e)) { P.down = true; P.active = true; P.id = e.pointerId; } }, true);
  window.addEventListener('pointermove', e => { if (upd(e)) P.active = true; }, true);
  const up = e => {
    if (e.isPrimary === false && P.id !== e.pointerId) return;
    P.down = false;
    if (e.pointerType && e.pointerType !== 'mouse') P.active = false;   // 손가락을 떼면 포인터 없음 (출력 화면의 시차도 가운데로)
    // p5 가 놓음 이벤트를 놓쳤더라도(터치 중단 등) 잡기 상태가 남지 않게
    setTimeout(() => EX.releaseIfStuck(), 40);
  };
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', e => { up(e); EX.releaseAll('pointercancel'); }, true);
  window.addEventListener('touchcancel', () => { P.down = false; P.active = false; EX.releaseAll('touchcancel'); }, true);
})();

// 터치 중단·브라우저 전환·창 포커스 상실 → 잡고 있던 것을 놓음 (고착 방지)
EX.releaseAll = function (why) {
  try { if (typeof drag !== 'undefined' && drag) handleRelease(true); } catch (e) { /* 무시 */ }
};
EX.releaseIfStuck = function () {
  try {
    if (typeof drag !== 'undefined' && drag && !EX.ptr.down && (typeof touches === 'undefined' || touches.length === 0)) handleRelease(true);
  } catch (e) { /* 무시 */ }
};
document.addEventListener('visibilitychange', () => { if (document.hidden) EX.releaseAll('hidden'); });
window.addEventListener('pagehide', () => EX.releaseAll('pagehide'));
window.addEventListener('blur', () => EX.releaseAll('blur'));

// ---------------------------------------------------------------------
//  원본 스케치용 훅
// ---------------------------------------------------------------------
// p5 setup()에서 호출: 가상 장면 크기의 캔버스를 #view 안에 만듦
EX.createCanvas = function () {
  if (EX.fluid) { EX.W = windowWidth; EX.H = windowHeight; }
  EX.viewEl = EX.viewEl || document.getElementById('view');
  EX.relayout();
  const d = EX.densityFor();
  EX.curDensity = d; EX.pendingDensity = 0;
  pixelDensity(d);
  const c = createCanvas(EX.W, EX.H);
  if (EX.viewEl) c.parent(EX.viewEl);
  c.elt.style.display = 'block';
  c.elt.style.touchAction = 'none';
  EX.canvasEl = c.elt;
  try { frameRate(EX.Q.fps); } catch (e) { /* 무시 */ }
  EX.relayout();
  return c;
};

// 마우스 좌표를 장면 좌표로 (원근 미리보기 보정을 하던 rmRemapMouse 앞에서 호출)
EX.remapMouse = function () {
  if (EX.fluid) return false;
  if (EX.isDisplay) return true;                 // 출력 화면: sync.js 가 포인터를 직접 넣음
  const s = EX.toScene(EX.ptr.cx, EX.ptr.cy);
  window.mouseX = s.x; window.mouseY = s.y;
  EX.ptr.inside = s.inside;
  return true;
};
// 입력을 받아도 되는가? (출력 화면은 절대 안 됨, 여백에서 시작한 누름은 무시)
EX.canAct = function () {
  if (EX.readOnly) return false;
  if (EX.net.role === 'reader' && EX.isController) return false;   // 쓰기 권한 없는 조작 화면
  if (!EX.fluid && !EX.ptr.inside && !(typeof drag !== 'undefined' && drag)) return false;
  return true;
};

// 프레임 시작/끝 — FPS와 구간별 시간
EX.frameBegin = function () {
  const P = EX.perf, n = performance.now();
  if (P.last) { P.ring.push(n - P.last); if (P.ring.length > 120) P.ring.shift(); }
  P.last = n; P.mark = n; P.acc = {};
  EX.clockSlew();
  if (EX.pendingDensity) {                       // 품질 변경·화면 회전으로 밀도가 바뀐 경우 (프레임 사이에서만)
    const d = EX.pendingDensity; EX.pendingDensity = 0;
    EX.curDensity = d;
    if (typeof pixelDensity === 'function') { pixelDensity(d); EX.relayoutCss(); if (typeof buildGraphics === 'function') buildGraphics(); }
    P.graceUntil = n + 5000; P.lowSince = 0;
  }
};
EX.relayoutCss = function () { if (EX.viewEl) EX.relayout(); };
EX.mark = function (name) {
  const P = EX.perf;
  if (!P.on) return;
  const n = performance.now();
  P.acc[name] = (P.acc[name] || 0) + (n - P.mark);
  P.mark = n;
};
EX.frameEnd = function () {
  const P = EX.perf, n = performance.now();
  P.drawMs += (n - P.last - P.drawMs) * 0.1;
  if (P.on) for (const k in P.acc) P.secs[k] = (P.secs[k] === undefined ? P.acc[k] : P.secs[k] * 0.9 + P.acc[k] * 0.1);
  P.frames++;
  if (EX.autoDeg && EX.qname !== 'low' && P.ring.length >= 60 && n > P.graceUntil) {   // 자동 품질 하향 (한 단계씩, 올리지는 않음)
    if (EX.fps() < 36) {
      if (!P.lowSince) P.lowSince = n;
      else if (n - P.lowSince > 4000) { EX.setQuality(EX.qname === 'high' ? 'balanced' : 'low', 'auto'); }
    } else P.lowSince = 0;
  }
};
EX.fps = function () {
  const r = EX.perf.ring;
  if (!r.length) return 0;
  let s = 0; for (const v of r) s += v;
  return 1000 / (s / r.length);
};
EX.fpsMin = function () {
  const r = EX.perf.ring;
  if (!r.length) return 0;
  let m = 0; for (const v of r) if (v > m) m = v;
  return 1000 / m;
};

EX.setQuality = function (name, why) {
  if (!EX.PRESETS[name]) return;
  EX.qname = name; EX.Q = EX.PRESETS[name];
  EX.perf.lowSince = 0; EX.perf.graceUntil = performance.now() + 5000; EX.perf.ring.length = 0;
  if (typeof frameRate === 'function') { try { frameRate(EX.Q.fps); } catch (e) { /* 무시 */ } }
  const d = EX.densityFor();
  if (Math.abs(d - EX.curDensity) >= 0.2) EX.pendingDensity = d;
  if (typeof rmQualityChanged === 'function') rmQualityChanged();
  if (why === 'auto') EX.logErr('프레임이 낮아 품질을 ' + name + ' 로 낮춤');
};

EX.logErr = function (msg) {
  const e = EX.net.errors;
  e.push((new Date()).toLocaleTimeString() + '  ' + msg);
  while (e.length > 8) e.shift();
};


// ---------------------------------------------------------------------
//  연결 설정 검사 / 진단 (키 전체는 어디에도 출력하지 않음: 존재·길이·종류·역할만)
// ---------------------------------------------------------------------
EX.build = '20261128-3';      // index.html 의 ?v= 값과 같아야 함 (다르면 브라우저가 옛 파일을 실행 중)

EX.sbKeyInfo = function (k) {
  k = String(k == null ? '' : k);
  const o = { present: k.length > 0, len: k.length, ws: /\s/.test(k), nonAscii: /[^\x21-\x7e]/.test(k), kind: k ? 'unknown' : 'none', role: '', ref: '' };
  if (/^sb_publishable_/.test(k)) o.kind = 'publishable';
  else if (/^sb_secret_/.test(k)) o.kind = 'SECRET';
  else if (/^eyJ/.test(k) && k.split('.').length === 3) {
    o.kind = 'jwt';
    try {
      let b = k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      b += '='.repeat((4 - b.length % 4) % 4);
      const j = JSON.parse(atob(b));
      o.role = String(j.role || ''); o.ref = String(j.ref || '');
    } catch (e) { o.kind = 'jwt-unreadable'; }
  }
  return o;
};

// supabase 설정을 정리하고(공백·따옴표·/rest/v1 제거) 문제 목록을 돌려줌. 문제가 없으면 problems 가 비어 있음.
EX.sbCheck = function (S) {
  S = S || {};
  const rawUrl = S.url == null ? '' : String(S.url), rawKey = S.anonKey == null ? '' : String(S.anonKey);
  let url = rawUrl.trim().replace(/^['"“”‘’]+|['"“”‘’]+$/g, '').replace(/\/+$/, '').replace(/\/(rest|auth|realtime|storage)\/v1.*$/, '');
  const key = rawKey.replace(/\s+/g, '').replace(/^['"“”‘’]+|['"“”‘’]+$/g, '');
  const ki = EX.sbKeyInfo(key);
  const problems = [];
  let host = '', ref = '';
  if (!url) problems.push('URL 이 비어 있음 (supabase.url)');
  else {
    try {
      const u = new URL(url); host = u.hostname;
      if (u.protocol !== 'https:') problems.push('URL 이 https:// 로 시작하지 않음');
      const m = host.match(/^([a-z0-9]+)\.supabase\.(co|in)$/); ref = m ? m[1] : '';
      if (!m) problems.push('URL 호스트가 *.supabase.co 형태가 아님: ' + host);
    } catch (e) { problems.push('URL 형식이 올바르지 않음 (https://xxxx.supabase.co)'); }
  }
  if (!key) problems.push('anon 키가 비어 있음 (supabase.anonKey)');
  else {
    if (ki.kind === 'SECRET' || ki.role === 'service_role') problems.push('service_role/secret 키가 들어 있음 — 프런트엔드에 쓰면 안 되어 사용을 거부함. anon(publishable) 키로 바꾸고, 이미 공개 저장소에 올렸다면 그 키를 폐기(재발급)하세요');
    if (ki.nonAscii) problems.push('키에 보이지 않는 문자/한글/특수 따옴표가 섞여 있음');
    if (ki.kind === 'unknown' || ki.kind === 'jwt-unreadable') problems.push('키 모양이 Supabase 키가 아님 (eyJ… 로 시작하는 anon public 또는 sb_publishable_…)');
    if (ki.kind === 'jwt' && ki.role && ki.role !== 'anon') problems.push('키의 role 이 anon 이 아님: ' + ki.role);
    if (ki.kind === 'jwt' && ki.ref && ref && ki.ref !== ref) problems.push('키가 다른 프로젝트의 것임 (키의 프로젝트 ≠ URL 의 프로젝트)');
  }
  return { url, key, host, keyInfo: ki, problems, cleaned: (url !== rawUrl) || (key !== rawKey) };
};

// 진단 보고서 (비밀 값 없음). 관리자 패널의 '진단' 버튼 또는 콘솔에서 EXdiag()
EX.diag = async function () {
  const R = { build: EX.build, when: new Date().toISOString(), page: location.pathname + (location.search ? '?…' : ''), lines: [] };
  const L = R.lines, add = (ok, text) => L.push((ok === true ? '✔ ' : ok === false ? '✘ ' : '· ') + text);
  const D = window.__EXD || { errs: [] };
  const cfg = window.EXHIBIT_CONFIG;
  // 1) 스크립트 태그와 빌드
  const tags = Array.prototype.map.call(document.scripts, t => t.getAttribute('src') || '').filter(Boolean);
  const cfgTag = tags.find(t => /js\/config\.js/.test(t)), exTag = tags.find(t => /js\/exhibit\.js/.test(t));
  add(null, '실행 중인 빌드 ' + EX.build + ' / index.html 이 요청한 exhibit.js: ' + (exTag || '없음'));
  const qv = exTag && (exTag.match(/[?&]v=([^&]+)/) || [])[1];
  if (qv && qv !== EX.build) add(false, 'index.html 의 ?v=' + qv + ' 와 실행 중인 exhibit.js 빌드(' + EX.build + ')가 다름 → 브라우저가 옛 JS 를 실행 중 (강력 새로고침/시크릿 창)');
  add(null, 'config.js 요청 경로: ' + (cfgTag || (D.cfgSrc || '기록 없음')));
  // 2) 로딩/실행 오류
  if (D.errs && D.errs.length) D.errs.slice(0, 6).forEach(e => add(false, e.kind === 'load' ? '파일 로드 실패: ' + e.file : '스크립트 오류: ' + e.msg + ' (' + e.file + ':' + e.line + ':' + e.col + ')'));
  else add(true, '스크립트 로드/실행 오류 없음');
  // 3) 설정 객체
  if (!cfg) add(false, 'window.EXHIBIT_CONFIG 가 없음 → config.js 가 로드되지 않았거나 실행 중 문법 오류로 중단됨');
  else {
    add(true, '설정 객체 있음. 최상위 키: ' + Object.keys(cfg).join(', '));
    add(null, '설정 파일 버전: ' + (cfg.version || '(version 항목 없음 → 옛 config.js 이거나 version 줄이 지워짐)') + ' / 끝까지 실행됨: ' + (D.cfgEnd ? '예' : '아니오'));
    const S = cfg.supabase;
    if (!S) add(false, 'config.supabase 항목이 없음 (키 이름이 supabase 인지 확인)');
    else {
      add(null, 'supabase 하위 키: ' + Object.keys(S).join(', '));
      const chk = EX.sbCheck(S), ki = chk.keyInfo;
      add(null, 'url 존재: ' + (S.url ? '예, 호스트 ' + chk.host : '아니오'));
      add(null, 'anonKey 존재: ' + (ki.present ? '예, 길이 ' + ki.len + ', 종류 ' + ki.kind + (ki.role ? ', role ' + ki.role : '') + (ki.ws ? ', 공백 포함' : '') : '아니오'));
      if (chk.cleaned) add(null, '값 앞뒤의 공백/따옴표/경로는 자동으로 정리해서 사용');
      chk.problems.forEach(p => add(false, p));
      if (!chk.problems.length) add(true, '설정 값 형식 정상');
    }
  }
  // 4) 서버가 실제로 내려주는 config.js (캐시 무시) — 값은 출력하지 않고 형태만 검사
  try {
    const src = (cfgTag || 'js/config.js').split('?')[0];
    const r = await fetch(src + '?nc=' + Date.now(), { cache: 'no-store' });
    add(r.ok, '서버의 config.js 응답 ' + r.status + (r.ok ? '' : ' → 경로/배포 확인'));
    if (r.ok) {
      const txt = await r.text();
      let syn = null; try { new Function(txt); } catch (e) { syn = e.message; }
      add(syn === null, syn === null ? '서버의 config.js 문법 정상' : '서버의 config.js 문법 오류: ' + syn + ' → 따옴표·쉼표·중괄호 확인');
      const emptyU = /\burl\s*:\s*(['"])\s*\1/.test(txt), emptyK = /\banonKey\s*:\s*(['"])\s*\1/.test(txt);
      if (syn === null) add(!(emptyU || emptyK), '서버의 config.js 에 url/anonKey 값 ' + ((emptyU || emptyK) ? '이 비어 있음 (커밋/배포 확인)' : '이 채워져 있음'));
      add(null, '서버 파일 크기 ' + txt.length + 'B, version 줄 ' + (/version\s*:/.test(txt) ? '있음' : '없음') + ', 끝 표시 ' + (/__EXD\.cfgEnd/.test(txt) ? '있음' : '없음'));
      if (cfg && syn === null) {
        const sUrl = (txt.match(/\burl\s*:\s*['"]([^'"]*)['"]/) || [])[1] || '';
        const runUrl = (cfg.supabase && cfg.supabase.url) || '';
        if (sUrl && !runUrl) add(false, '서버 파일에는 url 이 있는데 페이지가 실행한 설정에는 없음 → 브라우저 캐시');
      }
    }
  } catch (e) { add(false, '서버 config.js 를 가져오지 못함: ' + (e && e.message)); }
  // 5) 연결 선택 결과
  const n = EX.net, want = new URLSearchParams(location.search).get('transport') || (cfg && cfg.transport) || 'auto';
  add(null, '요청한 전송 ' + want + ' → 사용 중 ' + n.transport + ' / 상태 ' + n.status + ' / 역할 ' + (n.role || '-'));
  add(null, 'supabase-js 로드됨: ' + (window.supabase && window.supabase.createClient ? '예' : '아니오 (연결을 시작하기 전이면 정상)'));
  // 결론
  const bad = L.find(x => x.charAt(0) === '✘');
  R.verdict = bad ? '문제: ' + bad.slice(2) : '설정 로딩은 정상으로 보임';
  R.text = L.join('\n') + '\n→ ' + R.verdict;
  return R;
};
window.EXdiag = function () { return EX.diag().then(r => { console.log(r.text); return r.text; }); };

// ---------------------------------------------------------------------
//  보정 화면 — 중앙선·격자·출력 방향 (관객용 화면에서는 보이지 않음)
// ---------------------------------------------------------------------
EX.setCalib = function (on, fromNet) {
  EX.calib = !!on;
  // 조작 기기에서 켠 보정 화면은 모든 출력에 전파됨 (sync.js 가 ctl.calib 를 스냅샷에 실음)
  if (!fromNet) EX.ctl.calib = !!on;
  EX.drawCalib();
};

EX.drawCalib = function () {
  const show = EX.calib || EX.calibURL || EX.ctl.calib;
  let cv = document.getElementById('ex-calib');
  if (!show) { if (cv) cv.style.display = 'none'; return; }
  if (!EX.viewEl || !EX.view) return;
  if (!cv) {
    cv = document.createElement('canvas'); cv.id = 'ex-calib';
    EX.viewEl.appendChild(cv);
  }
  cv.style.display = 'block';
  const v = EX.view, dpr = window.devicePixelRatio || 1;
  // 캔버스 = 보이는 구간(view) 전체. 장면 좌표 → 이 캔버스 좌표: (x - x0) * sx , y * sy
  const cw = Math.round(v.vw), ch = Math.round(v.vh);
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, cw, ch);
  const full = EX.mode === 'calibrate';
  g.fillStyle = full ? '#000' : 'rgba(0,0,0,0.35)';
  g.fillRect(0, 0, cw, ch);
  const X = x => (x - v.x0) * v.sx, Y = y => y * v.sy;
  const splitX = EX.W * EX.split;

  // 격자: 100 단위 가는 선, 500 단위 굵은 선 + 숫자
  g.font = '11px ui-monospace, Menlo, monospace';
  for (let x = Math.ceil(v.x0 / 100) * 100; x <= v.x1 + 0.1; x += 100) {
    const big = x % 500 === 0;
    g.strokeStyle = big ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.2)';
    g.lineWidth = big ? 1.5 : 1;
    g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), ch); g.stroke();
    if (big) { g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillText(String(x), X(x) + 4, ch - 6); }
  }
  for (let y = 0; y <= EX.H + 0.1; y += 100) {
    const big = y % 500 === 0;
    g.strokeStyle = big ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.2)';
    g.lineWidth = big ? 1.5 : 1;
    g.beginPath(); g.moveTo(0, Y(y)); g.lineTo(cw, Y(y)); g.stroke();
    if (big) { g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillText(String(y), 4, Y(y) - 4); }
  }
  // 가로 기준선 1/4, 1/2, 3/4 — 두 벽에서 높이가 이어지는지 확인
  g.strokeStyle = 'rgba(120,200,255,0.9)'; g.lineWidth = 2; g.setLineDash([14, 8]);
  for (const f of [0.25, 0.5, 0.75]) { g.beginPath(); g.moveTo(0, Y(EX.H * f)); g.lineTo(cw, Y(EX.H * f)); g.stroke(); }
  g.setLineDash([]);
  // 화면 가장자리 (프로젝터 과주사·잘림 확인)
  g.strokeStyle = '#ff3b30'; g.lineWidth = 4; g.strokeRect(2, 2, cw - 4, ch - 4);
  // 대각선과 중심원
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(cw, ch); g.moveTo(cw, 0); g.lineTo(0, ch); g.stroke();
  g.beginPath(); g.arc(cw / 2, ch / 2, Math.min(cw, ch) * 0.3, 0, Math.PI * 2); g.stroke();

  // 중앙선(= 실제 벽 코너)
  const cx = X(splitX);
  const onScreen = cx >= -2 && cx <= cw + 2;
  if (onScreen) {
    g.fillStyle = 'rgba(255,214,0,0.22)';
    g.fillRect(cx - 14, 0, 28, ch);
    g.strokeStyle = '#ffd400'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, ch); g.stroke();
    g.fillStyle = '#ffd400'; g.font = 'bold 15px system-ui, sans-serif';
    g.save(); g.translate(Math.max(14, Math.min(cw - 14, cx + (EX.side === 'left' ? -22 : 22))), ch / 2);
    g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText('CORNER · 중앙선 · x=' + Math.round(splitX), 0, 0); g.restore();
  }

  // 출력 방향·정보
  const label = EX.side === 'left' ? 'LEFT  (왼쪽 벽)' : EX.side === 'right' ? 'RIGHT  (오른쪽 벽)' : 'ROOM (전체)';
  g.textAlign = 'center'; g.fillStyle = '#fff';
  g.font = 'bold ' + Math.max(24, Math.min(cw, ch) * 0.1) + 'px system-ui, sans-serif';
  g.fillText(label, cw / 2, ch * 0.4);
  // 코너 쪽으로 향하는 화살표
  if (EX.side !== 'both') {
    const dir = EX.side === 'left' ? 1 : -1, ay = ch * 0.5, L2 = Math.min(cw * 0.3, 260);
    g.strokeStyle = '#ffd400'; g.fillStyle = '#ffd400'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(cw / 2 - dir * L2 / 2, ay); g.lineTo(cw / 2 + dir * L2 / 2, ay); g.stroke();
    g.beginPath(); g.moveTo(cw / 2 + dir * L2 / 2 + dir * 22, ay); g.lineTo(cw / 2 + dir * L2 / 2, ay - 16); g.lineTo(cw / 2 + dir * L2 / 2, ay + 16); g.closePath(); g.fill();
    g.font = '14px system-ui, sans-serif'; g.fillText('코너 방향', cw / 2, ay + 38);
  }
  // 위쪽 표시 + 숫자 정보
  g.fillStyle = '#fff'; g.font = 'bold 18px system-ui, sans-serif'; g.fillText('▲ UP', cw / 2, 30);
  g.font = '13px ui-monospace, Menlo, monospace';
  const lines = [
    'window ' + window.innerWidth + '×' + window.innerHeight + '  dpr ' + (window.devicePixelRatio || 1),
    'scene ' + EX.W + '×' + EX.H + '  split ' + EX.split + '  fit ' + EX.fit,
    'x ' + Math.round(v.x0) + ' … ' + Math.round(v.x1) + '   (scale ' + v.sx.toFixed(3) + ')',
    'room ' + EX.room + '  mode ' + EX.mode + '  q ' + EX.qname
  ];
  lines.forEach((s, i) => g.fillText(s, cw / 2, ch * 0.62 + i * 18));
  g.textAlign = 'start';
  // 네 모서리 표식
  g.fillStyle = '#ff3b30'; const m = 22;
  for (const [x, y] of [[0, 0], [cw - m, 0], [0, ch - m], [cw - m, ch - m]]) g.fillRect(x, y, m, m);
};

// ---------------------------------------------------------------------
//  전체 화면 (반드시 사용자의 클릭/탭으로)
// ---------------------------------------------------------------------
EX.fullscreenOn = function () { return !!(document.fullscreenElement || document.webkitFullscreenElement || window.navigator.standalone); };
EX.toggleFullscreen = function () {
  const el = document.documentElement;
  try {
    if (EX.fullscreenOn() && (document.fullscreenElement || document.webkitFullscreenElement)) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      const f = el.requestFullscreen || el.webkitRequestFullscreen;
      if (f) { const p = f.call(el); if (p && p.catch) p.catch(err => EX.logErr('전체 화면 실패: ' + err.message)); }
      else EX.logErr('이 브라우저는 전체 화면 API가 없음 → 공유 > 홈 화면에 추가 사용');
    }
  } catch (e) { EX.logErr('전체 화면 실패: ' + e.message); }
};

// ---------------------------------------------------------------------
//  관리자 패널 (숨김: 왼쪽 위 모서리 연타 또는 &admin=1)
// ---------------------------------------------------------------------
EX.buildUI = function () {
  const fsBtn = document.createElement('button');
  fsBtn.id = 'ex-fs'; fsBtn.className = 'ex-ui'; fsBtn.type = 'button'; fsBtn.textContent = '⛶';
  fsBtn.title = '전체 화면'; fsBtn.setAttribute('aria-label', '전체 화면');
  fsBtn.addEventListener('click', e => { e.stopPropagation(); EX.toggleFullscreen(); });
  document.body.appendChild(fsBtn);
  const dot = document.createElement('div'); dot.id = 'ex-dot'; dot.className = 'ex-ui'; document.body.appendChild(dot);

  const p = document.createElement('div');
  p.id = 'ex-admin'; p.className = 'ex-ui'; p.hidden = true;
  p.innerHTML =
    '<div class="exa-h"><b>관리자</b><span id="exa-mode"></span><button type="button" id="exa-x" aria-label="닫기">×</button></div>' +
    '<pre id="exa-st"></pre>' +
    '<div class="exa-row"><label>품질 <select id="exa-q"><option>low</option><option>balanced</option><option>high</option></select></label>' +
    '<label><input type="checkbox" id="exa-prof"> 구간 시간</label></div>' +
    '<div class="exa-row"><button type="button" id="exa-calib">보정 화면</button><button type="button" id="exa-fs">전체 화면</button>' +
    '<button type="button" id="exa-push">상태 다시 보내기</button></div>' +
    '<div class="exa-row" id="exa-login" hidden><input id="exa-em" type="email" placeholder="관리자 이메일" autocomplete="username">' +
    '<input id="exa-pw" type="password" placeholder="비밀번호" autocomplete="current-password"><button type="button" id="exa-in">로그인</button></div>' +
    '<div class="exa-row"><button type="button" id="exa-out" hidden>로그아웃</button>' +
    '<button type="button" id="exa-reset" class="exa-danger" hidden>전체 초기화 (2초 길게 누름)</button></div>' +
    '<div class="exa-row"><button type="button" id="exa-diag">연결 진단</button></div>' +
    '<pre id="exa-dg" hidden></pre>' +
    '<pre id="exa-err"></pre>';
  document.body.appendChild(p);

  const $ = id => document.getElementById(id);
  for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'touchmove', 'wheel', 'click']) p.addEventListener(ev, e => e.stopPropagation(), { passive: ev !== 'touchmove' && ev !== 'wheel' });
  $('exa-x').onclick = () => EX.adminShow(false);
  $('exa-q').onchange = e => EX.setQuality(e.target.value);
  $('exa-prof').onchange = e => { EX.perf.on = e.target.checked; EX.perf.secs = {}; };
  $('exa-calib').onclick = () => EX.setCalib(!(EX.calib || EX.ctl.calib));
  $('exa-fs').onclick = () => EX.toggleFullscreen();
  $('exa-push').onclick = () => EX.actions.pushFull && EX.actions.pushFull();
  $('exa-in').onclick = () => EX.actions.login && EX.actions.login($('exa-em').value.trim(), $('exa-pw').value);
  $('exa-out').onclick = () => EX.actions.logout && EX.actions.logout();
  $('exa-diag').onclick = () => { const o = $('exa-dg'); o.hidden = false; o.textContent = '진단 중…'; EX.diag().then(r => { o.textContent = r.text; }, e => { o.textContent = '진단 실패: ' + (e && e.message); }); };
  // 전체 초기화: 2초 길게 눌러야 실행 (실수 방지)
  let holdT = 0, holdRaf = 0;
  const rb = $('exa-reset'), rbText = rb.textContent;
  const stopHold = () => { holdT = 0; cancelAnimationFrame(holdRaf); rb.style.setProperty('--hold', '0'); rb.textContent = rbText; };
  const hold = () => {
    const k = Math.min(1, (performance.now() - holdT) / 2000);
    rb.style.setProperty('--hold', String(k));
    if (k >= 1) { stopHold(); if (EX.actions.reset) EX.actions.reset(); rb.textContent = '초기화됨'; setTimeout(() => { rb.textContent = rbText; }, 1500); return; }
    holdRaf = requestAnimationFrame(hold);
  };
  rb.addEventListener('pointerdown', () => { holdT = performance.now(); holdRaf = requestAnimationFrame(hold); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) rb.addEventListener(ev, stopHold);

  $('exa-mode').textContent = EX.mode + (EX.side && EX.mode !== 'standalone' && EX.mode !== 'controller' ? ' · ' + EX.side : '') + ' · ' + EX.room;

  // 숨은 진입: 왼쪽 위 모서리 연타
  let taps = [];
  window.addEventListener('pointerdown', e => {
    if (EX.ui(e) || e.clientX > 90 || e.clientY > 90) { return; }
    const n = performance.now();
    taps = taps.filter(t => n - t < 2200); taps.push(n);
    if (taps.length >= ((EX.cfg.admin && EX.cfg.admin.taps) || 5)) { taps = []; EX.adminShow(p.hidden); }
  }, true);
  window.addEventListener('keydown', e => {
    if (e.key === 'F2' || (e.shiftKey && e.key === 'A')) EX.adminShow(p.hidden);
    if (!p.hidden && (e.key === 'g' || e.key === 'G')) EX.setCalib(!(EX.calib || EX.ctl.calib));
  });

  // 전체 화면 버튼: 시작 후 잠깐만 보임, 마우스를 움직이면 다시 보임
  let fsT = 0;
  const showFs = () => { if (EX.fullscreenOn()) { fsBtn.classList.remove('on'); return; } fsBtn.classList.add('on'); clearTimeout(fsT); fsT = setTimeout(() => fsBtn.classList.remove('on'), 4000); };
  showFs();
  window.addEventListener('mousemove', e => { if (e.clientX > window.innerWidth - 120 && e.clientY < 120) showFs(); }, true);
  window.addEventListener('dblclick', e => { if (EX.isDisplay && !EX.ui(e)) EX.toggleFullscreen(); });   // 출력 화면: 더블클릭 = 전체 화면 (방은 바뀌지 않음)
  document.addEventListener('fullscreenchange', showFs);

  // 상태 갱신 (초당 2회)
  setInterval(EX.adminRefresh, 500);
  if (EX.adminURL) EX.adminShow(true);
};

EX.adminShow = function (on) {
  const p = document.getElementById('ex-admin');
  if (!p) return;
  p.hidden = !on;
  if (on) EX.adminRefresh();
};

EX.adminRefresh = function () {
  const n = EX.net, P = EX.perf;
  const dot = document.getElementById('ex-dot');
  if (dot && EX.syncOn) {                       // 관객 화면에는 문제가 있을 때만 아주 작은 점
    const bad = n.transport === 'config-error' || (n.status !== 'open' && performance.now() > 10000);
    dot.className = 'ex-ui' + (bad ? ' bad' : '');
  }
  const p = document.getElementById('ex-admin');
  if (!p || p.hidden) {
    if (P.on && !p) P.on = false;
    return;
  }
  const $ = id => document.getElementById(id);
  const age = n.lastMsgAt ? Math.round((Date.now() - n.lastMsgAt) / 100) / 10 + 's' : '-';
  const v = EX.view || {};
  const cv = EX.canvasEl;
  let s = '';
  s += 'FPS ' + EX.fps().toFixed(0) + '  (최저 ' + EX.fpsMin().toFixed(0) + ')   프레임 ' + P.drawMs.toFixed(1) + 'ms\n';
  s += '품질 ' + EX.qname + (EX.autoDeg ? ' (자동 하향)' : '') + '   밀도 ' + EX.curDensity + '   캔버스 ' + (cv ? cv.width + '×' + cv.height : '-') + '\n';
  s += '오브젝트 ' + (typeof rmThings !== 'undefined' ? rmThings.length : 0) + '   조각 ' + (typeof panels !== 'undefined' ? panels.length : 0) + '\n';
  if (P.on) {
    s += '── 구간 (ms) ──\n';
    const ks = Object.keys(P.secs).sort((a, b) => P.secs[b] - P.secs[a]);
    for (const k of ks) s += k.padEnd(12) + P.secs[k].toFixed(2) + '\n';
  }
  if (EX.syncOn) {
    s += '── 연결 ──\n';
    if (n.transport === 'config-error') s += '✘✘ 연결 설정 오류 — 동기화 안 됨 (아래 \'연결 진단\' 참고)\n';
    s += '전송 ' + n.transport + '   상태 ' + n.status + '   역할 ' + (n.role || '-') + '\n';
    s += '쓰기 권한 ' + (n.transport === 'config-error' ? '없음 (설정 오류)' : n.authorized === null ? '확인 전' : n.authorized ? '있음' : '없음') + (n.transport === 'local' ? ' (local: 이 브라우저 안에서만)' : '') + (n.user && n.transport !== 'local' ? ' (' + n.user + ')' : '') + '\n';
    s += '마지막 수신 ' + age + '   송신 ' + n.sent + '   수신 ' + n.recv + '   누락 ' + n.gaps + '\n';
    s += '시계 보정 ' + n.offsetMs + 'ms   seq ' + n.seq + '   rev ' + n.rev + '\n';
    if (n.conflict) s += '⚠ 다른 조작 기기가 같은 방에 쓰는 중\n';
  }
  s += '장면 ' + EX.W + '×' + EX.H + '  분할 ' + EX.split + '  fit ' + EX.fit + '\n';
  $('exa-st').textContent = s;
  $('exa-err').textContent = n.errors.length ? n.errors.join('\n') : '오류 없음';
  $('exa-q').value = EX.qname;
  $('exa-prof').checked = P.on;
  const sup = n.transport === 'supabase';
  $('exa-login').hidden = !(sup && EX.isController && n.authorized !== true);
  $('exa-out').hidden = !(sup && n.user);
  $('exa-reset').hidden = !(EX.isController || EX.mode === 'standalone');
  $('exa-push').hidden = !EX.isController;
  $('exa-calib').textContent = (EX.calib || EX.ctl.calib) ? '보정 화면 끄기' : '보정 화면';
  document.title = (n.status === 'open' || !EX.syncOn ? '' : '○ ') + '문인 줄 알았는데';
  if (EX.fpsURL !== P.fpsHud) P.fpsHud = EX.fpsURL;
};

// 작은 FPS 표시 (&fps=1) — 관리자 전용
EX.fpsHud = function () {
  if (!EX.fpsURL) return;
  let h = document.getElementById('ex-fpshud');
  if (!h) { h = document.createElement('div'); h.id = 'ex-fpshud'; h.className = 'ex-ui'; document.body.appendChild(h); setInterval(() => { h.textContent = EX.fps().toFixed(0) + ' fps · ' + EX.qname + ' · d' + EX.curDensity; }, 500); }
};

window.addEventListener('DOMContentLoaded', () => {
  EX.viewEl = document.getElementById('view');
  EX.buildUI();
  EX.fpsHud();
  if (EX.calibURL) EX.calib = true;
  if (EX.mode === 'standalone' || EX.mode === 'controller') document.body.classList.add('interactive');
  if (EX.isDisplay || EX.mode === 'calibrate') document.body.classList.add('output');
  window.addEventListener('orientationchange', () => setTimeout(EX.relayout, 250));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => EX.relayout());
  EX.relayout();
});
