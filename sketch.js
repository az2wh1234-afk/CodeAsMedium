// =====================================================================
//  「문인 줄 알았는데」
//  p5.js 인터랙티브 스케치 — 외부 라이브러리·이미지 없음
//  흑백/회색만 사용. 창을 여는 행동이 이미지 조각을 구성하는 행동으로 이어진다.
// =====================================================================

// ---------------------------------------------------------------------
//  주요 조정 변수
// ---------------------------------------------------------------------
const BG = 248;                    // 배경 밝기
const FRAME_HEIGHT_RATIO = 0.7;    // 화면 높이 대비 큰 직사각형 높이
const FRAME_ASPECT = 0.56;         // 큰 직사각형 가로/세로 비 (문과 창 사이의 애매한 비율)
const AXIS_THRESHOLD = 5;          // 이 거리(px)만큼 움직이면 이동 축(가로/세로)이 결정됨
const DETACH_EXTRA = 0.45;         // 완전히 열린 뒤 추가로 끌어야 분리되는 거리 (판 크기 대비)
const RUBBER = 0.5;                // 완전 열림을 넘어선 구간에서 판이 따라오는 비율 (저항감)
const SNAP_RATIO = 0.3;            // 빈 창 자리 근처 판정 거리 (판의 짧은 변 대비)
const SNAP_DURATION = 0.35;        // 다시 붙는 애니메이션 시간(초)
const THROW_MIN_SPEED = 300;       // 이 속도(px/초) 이상으로 놓으면 판이 미끄러져 나감
const THROW_FRICTION = 5;          // 미끄러지는 판의 감속 정도 (클수록 빨리 멈춤)
const DOUBLE_CLICK_MS = 350;       // 분리된 판: 클릭 → 액자, 더블클릭 → 맨 뒤로
const SHAKE_SPEED = 500;           // 흔들기로 인정하는 좌우 속도(px/초)
const SHAKE_COUNT = 4;             // 이 횟수만큼 방향을 바꾸면 조각 속 장면이 바뀜
const SHAKE_WINDOW = 700;          // 흔들기 판정 시간 창(ms)
const DOOR_DURATION = 1.4;         // 전체 문이 클릭으로 열리고 닫히는 시간(초)
const DOOR_DRAG_RANGE = 0.9;       // 여백을 끌어 문을 열 때 필요한 거리 (프레임 폭 대비)
const DOOR_MAX_ANGLE = 78;         // 문이 열리는 최대 각도(도)
const PERSP = 0.2;                 // 문이 열릴 때 바깥쪽 모서리가 커지는 원근 정도
const PARALLAX = 0.06;             // 창 구멍 속 풍경이 시선(마우스)을 따라 밀리는 정도
let CLICK_TOLERANCE = 6;             // 이 거리 이하로 움직였을 때만 '클릭'으로 판정
const RAIN_SPEED = 260;            // 빗줄기 속도(px/초)
const ZOOM_DURATION = 1.1;         // 액자로 화면이 다가가고 물러나는 시간(초)
const ZOOM_FILL = 0.8;             // 액자를 볼 때 화면에서 차지하는 비율
const CIRCLE_FILL = 0.72;          // 액자 속 동그라미로 다가갔을 때 화면에서 차지하는 비율
const CIRCLE_TONE = 40;            // 배경이 사라진 뒤 홀로 남은 원의 밝기

// 산 장면 속 동그라미 (해·달) — 풍경 이미지 폭 기준 비율 위치·반지름과 밝기
//  2번(안개)에는 동그라미가 없음
const CIRCLES = [
  { x: 0.66, y: 0.3, r: 0.1, col: 246 },
  { x: 0.3, y: 0.26, r: 0.05, col: 220 },
  null,
  { x: 0.5, y: 0.5, r: 0.08, col: 246 }
];
const DESCEND_DURATION = 1.8;      // 복도 끝의 문으로 걸어 들어가는 시간(초)
const FRAME_BAND = 0.06;           // 액자 테두리 두께 (판의 짧은 변 대비)
const FRAME_MAT = 0.08;            // 액자 안쪽 여백(매트) 두께 (판의 짧은 변 대비)

// 창을 여는 방향 → 창 너머 장면 번호 (0: 오른쪽, 1: 왼쪽, 2: 아래, 3: 위)
//  위 창(산):   0 낮의 산 / 1 밤의 산 / 2 안개 / 3 수평선
//  아래 창(도시): 0 비 오는 도시 / 1 밤의 도시 / 2 눈 오는 도시 / 3 뒤집힌 도시
const WEATHER = [
  [null, null, null, null],
  ['rain', 'rain', 'snow', 'rain']
];

// ---------------------------------------------------------------------
//  전역 상태
// ---------------------------------------------------------------------
let L = {};               // 레이아웃 (프레임 위치·크기, 구멍 크기 등)
let holes = [];           // 각 창 구멍의 프레임 로컬 좌표 (0: 위·산, 1: 아래·도시)
let panels = [];          // 작은 판 두 개
let stack = [];           // 분리된 판의 겹침 순서 (뒤쪽 → 앞쪽)
let landG = [];           // 풍경 이미지 버퍼 landG[창 번호][방향 번호]
let holeDir = [0, 0];     // 각 창 구멍이 지금 보여 주는 장면 (마지막으로 연 방향)
let leafG = null;         // 문이 회전할 때 문 판을 그려 둘 버퍼
let rainSeeds = [];       // 빗줄기 위치용 고정 난수
let drag = null;          // 현재 잡고 있는 대상
let hover = null;         // 현재 포인터 아래의 대상
let lastTap = null;       // 더블클릭 판정용
let par = { x: 0, y: 0 }; // 창 속 풍경의 시차 이동량
let doorT = 0;            // 문 열림 정도 (0: 닫힘, 1: 열림)
let doorTarget = 0;       // 문 목표 상태
let cam = { s: 1, cx: 0, cy: 0 }; // 화면 카메라 (확대 배율, 바라보는 중심)
let gallery = null;       // 액자 보기(줌인) 상태
let descend = null;       // 복도 끝 문으로 들어가는 중
let fade = 0;             // 다음 방으로 넘어갈 때의 화면 덮개
let level = 0;            // 지금 몇 번째 문 앞에 있는지
let hasInteracted = false;// 새로고침 아이콘 표시 여부
let iconAlpha = 0;        // 새로고침 아이콘 페이드
// ★ 추가: 방 만들기 확장의 상태 (rm = room)
const RM_DARK = 0.62;      // 태양이 풍경을 떠난 뒤 방의 어두운 정도
const RM_MAX = 60;         // 복제 개수 상한
let rmThings = [];         // 방 안의 램프·쿠션
let rmNextId = 1;
let rmSun = 'home';        // 풍경 속 태양: 'home' | 'lifted' | 'lamp'
let rmCloud = 'home';      // 풍경 속 구름: 'home' | 'lifted' | 'lamp'
let rmLift = null;         // 풍경에서 막 들어 올린 태양/구름
let rmDark = 0;            // 방의 어두운 정도 (0 ~ RM_DARK)
let rmLightG = null;       // 조명 레이어
let rmSavePending = false; // PNG 저장 요청
let rmLastTap = null;      // 램프·쿠션 더블클릭(복제) 판정용
let landNoSun = null;      // 태양이 떠난 뒤의 낮의 산 풍경
let rmMoon = 'home';       // ★ 풍경 속 달: 'home' | 'lifted' | 'lamp'(거울이 됨)
let landNoMoon = null;     // ★ 달이 떠난 뒤의 밤의 산 풍경
let rmRidge = [null, null, null, null]; // ★ 산 능선 높이 기록 [풍경][먼 산/가까운 산]
let rmWinSeq = 0;          // ★ 새 창이 보여 줄 풍경을 돌아가며 고르는 번호
let rmCornerMode = 0;      // ★ 코너 미리보기: 0 끔 / 1 두 벽(평면) / 2 모서리(원근)
let rmPortalSeq = 0;       // ★ 새 개구부가 보여 줄 환경을 돌아가며 고르는 번호
let rmLastActive = 0;      // ★ 마지막 조작 시각 (조용한 힌트용)
let rmTouch = false;       // ★ 손가락/펜으로 조작 중 (아이패드): 핸들·탭 영역을 키움
const RM_MAX_DENSITY = 2;  // ★ 아이패드가 버거워하면 1.5 로 낮추세요 (선은 조금 부드러워짐)
let rmWallCv = null;       // ★ 벽지용 오프스크린 캔버스
let rmSnapCv = null;       // ★ 원근 미리보기용 오프스크린 캔버스
const RESET_R = 20;       // 새로고침 아이콘 클릭 반경

// =====================================================================
//  Panel 클래스 — 작은 판 하나의 상태와 동작
// =====================================================================
class Panel {
  constructor(i, uid) {
    this.i = i;        // 판 고유 번호
    this.uid = (uid !== undefined) ? uid : EX.nextUid++;   // ★ 동기화용 고유 식별자 (복제본마다 다름)
    this.dup = false;   // ★ 복제된 조각 (창에 끼워지지 않음)
    this.reset();
  }

  reset() {
    this.state = 'attached'; // 'attached' | 'free' | 'snapping'
    this.home = this.i;      // 지금 끼워져 있는(또는 끼워질) 창 구멍 번호
    this.img = { h: this.i, v: 0 }; // 분리됐을 때 표면에 보이는 장면 {창, 방향}
    this.framed = false;     // 액자 상태
    this.frameT = 0;         // 액자로 변하는 진행도
    this.frameTime = 0;      // 액자가 된 순간의 시간 (이 순간에서 그림이 멈춤)
    this.px = 0; this.py = 0;// 분리된 조각 속 풍경의 시차 이동량
    this.flash = 0;          // 흔들어 장면이 바뀔 때의 짧은 번쩍임
    this.offset = 0;         // 틀에 붙어 있을 때 축 방향 이동량
    this.axis = null;        // 'x' | 'y' | null
    this.offsetTarget = null;// 놓았을 때 되돌아갈 목표 (탄성 구간용)
    this.x = 0; this.y = 0;  // 분리 상태의 화면 좌표 (좌상단)
    this.vx = 0; this.vy = 0;// 던졌을 때의 속도
    this.thrown = false;
    this.sc = 1; this.sc0 = 1; // ★ 분리된 조각의 크기 배율
    this.rot = 0; this.rot0 = 0; // ★ 분리된 조각의 회전
    this.snapT = 0;          // 다시 붙는 애니메이션 진행도
    this.sx = 0; this.sy = 0;// 다시 붙기 시작 위치
  }

  pw() { return L.hw * this.sc; }   // ★ 조각의 현재 너비
  ph() { return L.hh * this.sc; }   // ★ 조각의 현재 높이

  holeScreen(h = this.home) {
    return { x: L.fx + holes[h].x, y: L.fy + holes[h].y };
  }

  axisLen() {
    return this.axis === 'x' ? L.hw : L.hh;
  }

  // 붙어 있는 판의 현재 화면 사각형 (시각과 클릭 영역이 같음)
  attachedRect() {
    const h = this.holeScreen();
    return {
      x: h.x + (this.axis === 'x' ? this.offset : 0),
      y: h.y + (this.axis === 'y' ? this.offset : 0),
      w: L.hw, h: L.hh
    };
  }

  update(dt) {
    // 액자 ↔ 창 전환
    this.frameT += ((this.framed ? 1 : 0) - this.frameT) * (1 - Math.exp(-dt * 8));
    if (Math.abs(this.frameT - (this.framed ? 1 : 0)) < 0.002) this.frameT = this.framed ? 1 : 0;

    // 분리된 조각에 포인터를 올리면 조각이 다시 작은 창처럼 — 속 풍경이 포인터 반대로 밀림
    let tx = 0, ty = 0;
    if (this.state === 'free' && hover && hover.p === this && !this.framed) {
      const m = L.hw * PARALLAX;
      tx = -constrain((mouseX - (this.x + this.pw() / 2)) / (this.pw() / 2), -1, 1) * m;
      ty = -constrain((mouseY - (this.y + this.ph() / 2)) / (this.ph() / 2), -1, 1) * m;
    }
    const pk = 1 - Math.exp(-dt * 6);
    this.px += (tx - this.px) * pk;
    this.py += (ty - this.py) * pk;
    this.flash = Math.max(0, this.flash - dt * 3);
    if (EX.isDisplay) return;   // ★ 출력 화면: 위치·상태는 조작 기기에서 받은 값을 따라감 (물리·스냅은 조작 기기만 계산)

    // 탄성 구간에서 놓았을 때 완전 열림 위치로 부드럽게 돌아감
    if (this.state === 'attached' && this.offsetTarget !== null) {
      this.offset += (this.offsetTarget - this.offset) * (1 - Math.exp(-dt * 14));
      if (Math.abs(this.offsetTarget - this.offset) < 0.3) {
        this.offset = this.offsetTarget;
        this.offsetTarget = null;
      }
    }

    // 던져진 판: 미끄러지다 서서히 멈춤, 화면 가장자리에서 살짝 튕김
    const held = drag && drag.p === this;
    if (this.state === 'free' && !held && this.thrown) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const k = Math.exp(-dt * THROW_FRICTION);
      this.vx *= k; this.vy *= k;
      const minX = -this.pw() + 30, maxX = width - 30, minY = -this.ph() + 30, maxY = height - 30;
      if (this.x < minX) { this.x = minX; this.vx *= -0.4; }
      if (this.x > maxX) { this.x = maxX; this.vx *= -0.4; }
      if (this.y < minY) { this.y = minY; this.vy *= -0.4; }
      if (this.y > maxY) { this.y = maxY; this.vy *= -0.4; }
      if (Math.hypot(this.vx, this.vy) < 8) {
        this.thrown = false;
        trySnap(this); // 멈춘 자리가 빈 창 근처면 끼워짐
      }
    }

    // 다시 붙는 애니메이션
    if (this.state === 'snapping') {
      this.snapT = Math.min(1, this.snapT + dt / SNAP_DURATION);
      const e = easeOutCubic(this.snapT);
      const h = this.holeScreen();
      this.x = lerp(this.sx, h.x, e);
      this.y = lerp(this.sy, h.y, e);
      this.sc = lerp(this.sc0, 1, e);   // ★ 크기도 원래대로
      this.rot = lerp(this.rot0, 0, e); // ★ 기울기도 원래대로
      if (this.snapT >= 1) {
        this.state = 'attached';
        this.sc = 1;
        this.rot = 0;
        this.offset = 0;
        this.axis = null;
        stack = stack.filter(p => p !== this);
      }
    }
  }

  // 분리된(또는 붙는 중인) 판 그리기 — 프레임 클리핑 없이 메인 캔버스에
  drawFree(ctx, t) {
    const w = this.pw(), h = this.ph();
    const a = this.state === 'snapping' ? 1 - easeOutCubic(this.snapT) : 1;
    const lifted = (hover && hover.p === this) || (drag && drag.p === this) || EX.ghost === this;
    const rc = this.rot || 0;   // ★ 회전: 조각의 중심을 축으로
    if (rc) { ctx.save(); ctx.translate(this.x + w / 2, this.y + h / 2); ctx.rotate(rc); ctx.translate(-(this.x + w / 2), -(this.y + h / 2)); }
    ctx.save();
    // 겹침을 읽게 해 주는 옅은 그림자 (잡거나 올려 두면 조금 떠오름)
    const sh = lifted ? 8 : 4;
    ctx.fillStyle = `rgba(0,0,0,${(lifted ? 0.16 : 0.11) * a})`;
    ctx.fillRect(this.x + sh, this.y + sh * 1.2, w, h);
    ctx.restore();
    const tt = this.framed ? this.frameTime : t; // 액자일 때는 그림이 멈춤
    drawSurface(ctx, this.x, this.y, w, h, this.img, a, this.frameT, tt, false, this.px, this.py);
    if (this.flash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(255,255,255,${0.6 * this.flash})`;
      ctx.fillRect(this.x, this.y, w, h);
      ctx.restore();
    }
    if (rc) ctx.restore();
  }
}

// =====================================================================
//  p5 기본 함수
// =====================================================================
function setup() {
  EX.showReset = EX.mode === 'standalone' || EX.mode === 'controller';
  // 기본 페이지 여백과 스크롤 제거
  document.documentElement.style.margin = '0';
  document.documentElement.style.overflow = 'hidden';
  document.body.style.margin = '0';
  document.body.style.overflow = 'hidden';

  const c = EX.createCanvas();   // ★ 가상 장면 크기의 캔버스 (독립 실행은 창 크기), 밀도는 품질 설정에 따름

  // ★ 아이패드: 확대·스크롤·길게 누르기 메뉴 방지, 손가락/펜/마우스 전환 감지
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault());
  document.addEventListener('touchmove', e => {
    if (rmIsAdminUI(e)) return;
    e.preventDefault();
  }, { passive: false });
  document.addEventListener('selectstart', e => e.preventDefault());
  window.addEventListener('pointerdown', e => rmSetTouch(e.pointerType !== 'mouse'), true);
  window.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') rmSetTouch(false); }, true);

  randomSeed(21);
  for (let i = 0; i < 260; i++) rainSeeds.push([random(), random(), random()]);

  panels = [new Panel(0, 0), new Panel(1, 1)];
  computeLayout();
  buildGraphics();
  camIdentity();
  if (EX.mode === 'calibrate') noLoop();   // ★ 보정 화면은 장면을 그리지 않음
  if (typeof exSyncStart === 'function') exSyncStart();   // ★ 전시 동기화 시작 (독립 실행에서는 아무 일도 안 함)

  // 캔버스 밖에서 버튼을 놓고 돌아와도 잡기 상태가 남지 않도록
  window.addEventListener('mousemove', e => {
    if (drag && e.buttons === 0) handleRelease(true);
  });
  window.addEventListener('blur', () => {
    if (drag) handleRelease(true);
  });
  window.addEventListener('contextmenu', rmContextMenu); // ★ 오른쪽 클릭: 복제
}

function draw() {
  EX.frameBegin();
  const dt = Math.min(deltaTime, 50) / 1000; // 프레임 속도와 무관한 시간 간격(초)
  const t = exT();                           // ★ 모든 출력이 공유하는 시계

  rmRemapMouse();                                 // ★ 장면 좌표 변환 / 원근 미리보기에서는 보이는 그대로 조작되도록 마우스 보정
  if (EX.isDisplay && typeof exFollow === 'function') exFollow(dt);   // ★ 출력 화면: 조작 기기의 상태를 따라감
  update(dt);
  hover = (EX.readOnly || drag || gallery || descend) ? null : hitTest(mouseX, mouseY);
  EX.mark('입력·갱신');

  background(BG);
  const ctx = drawingContext;
  const angle = radians(DOOR_MAX_ANGLE) * easeInOutCubic(doorT);

  // 카메라 적용 (액자 보기·다음 문으로 들어갈 때만 1이 아님)
  push();
  translate(width / 2, height / 2);
  scale(cam.s);
  translate(-cam.cx, -cam.cy);

  rmDrawWalls(t);                         // ★ 벽지 층 (문보다 뒤)
  EX.mark('벽지');
  if (doorT > 0) drawCorridor(ctx, t);    // 1) 문 뒤의 복도와 그 끝의 또 다른 문
  drawJamb();                             // 2) 고정된 틀
  if (doorT === 0) drawLeaf(ctx, L.fx, L.fy, t); // 3) 움직이는 판
  else drawLeafRotated(angle, t);
  EX.mark('문·복도');
  rmDrawShadows();                               // ★ 램프가 만드는 투영 그림자
  EX.mark('그림자');
  rmDrawThings('back');                          // ★ 뒤쪽 층으로 보낸 커튼·산·거울
  for (const p of stack) rmDrawPiece(p, ctx, t); // 4) 분리된 판들 (코너 미리보기에서는 모서리에서 장면이 갈림)
  EX.mark('조각');
  rmDrawThings('cushion');                       // ★ 쿠션·산 조각·거울·커튼 (앞쪽 층)
  EX.mark('오브젝트·거울');
  rmDrawWaterfalls();                            // ★ 비 + 산 = 폭포
  EX.mark('폭포');
  rmDrawOverlaps();                              // ★ 겹침 효과
  EX.mark('겹침');
  rmDrawCornerFx();                              // ★ 모서리를 가로지르는 오브젝트의 주름
  pop();

  rmDrawLight();                                  // ★ 방의 어둠과 램프의 빛
  EX.mark('조명');

  push();                                         // ★ 램프는 어둠 위에서 빛남
  translate(width / 2, height / 2);
  scale(cam.s);
  translate(-cam.cx, -cam.cy);
  rmDrawLightFX();                                // ★ 빛의 산란·반짝임 (어둠 위에서 빛남)
  rmDrawThings('lamp');
  rmDrawLift();                                   // 풍경에서 막 들어 올린 태양/구름
  pop();
  rmDrawSeam();                                   // ★ 코너 미리보기(평면): 가운데 모서리 선
  EX.mark('빛무늬');

  // 동그라미로 다가갈 때: 다가갈수록 주변 풍경이 사라지고 원 하나만 남음
  if (gallery && gallery.circle) {
    const c = gallery.circle;
    const s1 = gallery.views[1].s, s2 = gallery.views[2].s;
    const iso = constrain(Math.log(cam.s / s1) / Math.log(s2 / s1), 0, 1);
    const e = easeInOutCubic(iso);
    push();
    noStroke();
    fill(BG, 255 * e);              // 배경 덮기
    rect(0, 0, width, height);
    fill(lerp(c.col, CIRCLE_TONE, e)); // 원은 흐려지지 않게 선명하게 다시 그림
    circle((c.x - cam.cx) * cam.s + width / 2, (c.y - cam.cy) * cam.s + height / 2, c.r * 2.04 * cam.s);
    pop();
  }

  // 다음 방으로 넘어갈 때 잠깐 화면을 덮음
  if (fade > 0) {
    push();
    noStroke();
    fill(BG, 255 * fade);
    rect(0, 0, width, height);
    pop();
  }
  if (rmSavePending) { rmSavePending = false; saveCanvas('room-composition', 'png'); } // ★ PNG 저장
  rmDrawHints(t);                         // ★ 조용한 힌트
  rmDrawHandles();                        // ★ 크기·빛 세기 핸들 (저장 이미지에는 찍히지 않음)
  rmCornerWarp();                         // ★ 코너 미리보기(원근): 완성된 장면을 두 벽으로 기울임
  if (!EX.readOnly) rmDrawSaveIcon();     // ★ 저장 아이콘 (출력 화면에서는 숨김)
  drawResetIcon(dt);                      // 5) 새로고침 아이콘 — 카메라와 무관하게 항상 마지막 (전시에서는 관리자 패널로 이동)

  if (!EX.readOnly) updateCursor();
  EX.mark('UI');
  EX.frameEnd();
  if (typeof exSyncTick === 'function') exSyncTick();   // ★ 동기화: 변경분 전송
}

function update(dt) {
  // 문 애니메이션 (끌어서 연 경우에는 목표와 현재 값이 같아 그대로 머묾)
  if (doorT < doorTarget) doorT = Math.min(doorTarget, doorT + dt / DOOR_DURATION);
  if (doorT > doorTarget) doorT = Math.max(doorTarget, doorT - dt / DOOR_DURATION);

  for (const p of panels) p.update(dt);

  // 분리된 조각을 한 번만 클릭했으면 (더블클릭이 아니었으면) 액자 전환
  if (!EX.readOnly && lastTap && millis() - lastTap.t > DOUBLE_CLICK_MS) {
    // 그사이 다른 판을 잡았거나 화면이 움직이는 중이면 취소
    if (!drag && !descend && !gallery && lastTap.p.state === 'free') toggleFrame(lastTap.p);
    lastTap = null;
  }

  updateCamera(dt);

  // 창 속 풍경의 시차: 포인터 반대쪽으로 천천히 밀림
  const m = L.hw * PARALLAX;
  const tx = -constrain((mouseX - width / 2) / (width / 2), -1, 1) * m;
  const ty = -constrain((mouseY - height / 2) / (height / 2), -1, 1) * m;
  const k = 1 - Math.exp(-dt * 3);
  par.x += (tx - par.x) * k;
  par.y += (ty - par.y) * k;

  rmUpdate(dt); // ★ 방 만들기 확장의 갱신

  // 안전장치: 버튼이 눌려 있지 않은데 잡기 상태가 남아 있으면 해제
  if (drag && !mouseIsPressed && touches.length === 0) handleRelease(true);
}

// =====================================================================
//  레이아웃과 그래픽 버퍼
// =====================================================================
function computeLayout() {
  let H = height * FRAME_HEIGHT_RATIO;
  let W = H * FRAME_ASPECT;
  const sx = width * EX.split;          // ★ 분할선(실제 벽 코너) 위치 — 설정 가능, 기본은 정중앙
  const rightW = width - sx;
  if (W > rightW * 0.88) { W = rightW * 0.88; H = W / FRAME_ASPECT; } // ★ 오른쪽 구간 안에 들어오도록 (분할이 가운데면 원래와 같음)

  L.fw = W; L.fh = H;
  L.fx = sx + rightW / 2 - W / 2; // ★ 분할선 오른쪽 구간의 중앙
  L.fy = (height - H) / 2;

  // 위아래 여백을 같게 두어 '바닥에 닿은 문'으로도, '벽의 창'으로도 읽히게
  const mx = W * 0.17, top = H * 0.11, gap = H * 0.08, bottom = H * 0.11;
  L.hw = W - 2 * mx;
  L.hh = (H - top - gap - bottom) / 2;
  holes = [
    { x: mx, y: top },
    { x: mx, y: top + L.hh + gap }
  ];

  L.P = Math.ceil(Math.max(L.hw, L.hh) * 1.4) + 10; // 회전 버퍼 여유 공간
}

function buildGraphics() {
  for (const row of landG) for (const g of row) g.remove();
  // 시차 이동을 위해 풍경을 구멍보다 조금 크게 만듦
  const m = 1 + PARALLAX * 2;
  const w = Math.max(2, Math.round(L.hw * m)), h = Math.max(2, Math.round(L.hh * m));
  landG = [
    [0, 1, 2, 3].map(v => makeMountain(w, h, v)),
    [0, 1, 2, 3].map(v => makeCity(w, h, v))
  ];

  // ★ 태양이 떠난 뒤의 낮의 산 풍경, 조명 레이어
  if (landNoSun) landNoSun.remove();
  landNoSun = makeMountain(w, h, 0, true);
  if (landNoMoon) landNoMoon.remove();
  landNoMoon = makeMountain(w, h, 1, true);
  rmMakeLightG();   // ★ 조명 레이어 (품질에 따라 해상도를 낮춰 재사용)

  if (leafG) leafG.remove();
  leafG = createGraphics(Math.ceil(L.fw + 2 * L.P), Math.ceil(L.fh + 2 * L.P));
}

function windowResized() {
  if (!EX.fluid) { EX.relayout(); return; }   // ★ 전시 모드: 가상 장면은 그대로 두고 화면 배치만 다시 계산 (공통 좌표는 변하지 않음)
  const ox = L.fx, oy = L.fy, os = L.fh;
  resizeCanvas(windowWidth, windowHeight);
  computeLayout();
  const k = L.fh / os;
  for (const p of panels) {
    p.x = L.fx + (p.x - ox) * k;
    p.y = L.fy + (p.y - oy) * k;
    p.sx = L.fx + (p.sx - ox) * k;
    p.sy = L.fy + (p.sy - oy) * k;
    p.offset *= k;
    if (p.offsetTarget !== null) p.offsetTarget *= k;
  }
  for (const o of rmThings) { o.x = L.fx + (o.x - ox) * k; o.y = L.fy + (o.y - oy) * k; } // ★
  rmLift = null;
  if (rmSun === 'lifted') rmSun = 'home';
  if (rmCloud === 'lifted') rmCloud = 'home';
  if (rmMoon === 'lifted') rmMoon = 'home';
  if (drag && ['lift', 'thing', 'resize', 'intensity', 'rmh'].includes(drag.type)) drag = null;
  if (drag && drag.type === 'free') { drag.gx *= k; drag.gy *= k; }
  if (drag && drag.type === 'attached') handleRelease(true);
  gallery = null;
  if (descend) { enterNextLevel(); fade = 1; }
  camIdentity();
  buildGraphics();
}

// ---------------------------------------------------------------------
//  풍경 이미지 생성
// ---------------------------------------------------------------------
// 흑백 산 풍경 — v: 0 낮 / 1 밤 / 2 안개 / 3 수평선
function makeMountain(w, h, v, noSun) {
  const g = createGraphics(w, h);
  g.noStroke();
  const sky = [[226, 238], [55, 82], [236, 244], [222, 236]][v];
  for (let y = 0; y < h; y += 2) {
    g.fill(lerp(sky[0], sky[1], y / h));
    g.rect(0, y, w, 2);
  }

  if (v === 3) {
    // 수평선: 낮게 뜬 원과 그 아래의 물
    g.fill(246);
    g.circle(w * 0.5, h * 0.5, w * 0.16);
    for (let y = h * 0.55; y < h; y += 2) {
      g.fill(lerp(196, 168, (y - h * 0.55) / (h * 0.45)));
      g.rect(0, y, w, 2);
    }
    g.fill(236, 120);
    g.rect(w * 0.47, h * 0.57, w * 0.06, h * 0.3);
    return g;
  }

  if (v === 0 && !noSun) { g.fill(246); g.circle(w * 0.66, h * 0.3, w * 0.2); }
  if (v === 1 && !noSun) { g.fill(220); g.circle(w * 0.3, h * 0.26, w * 0.1); } // ★ 달도 떠날 수 있음

  noiseSeed(11);
  const rmRidgeTmp = [[], []]; rmRidgeTmp.w = w; // ★ 능선 기록
  const cols = [[200, 172], [42, 28], [228, 219]][v];
  const layers = [
    { base: 0.62, amp: 0.26, f: 0.006 },
    { base: 0.8,  amp: 0.22, f: 0.009 }
  ];
  layers.forEach((ly, k) => {
    g.fill(cols[k]);
    g.beginShape();
    g.vertex(0, h);
    for (let x = 0; x <= w + 4; x += 4) {
      const yy = h * ly.base - noise(x * ly.f + k * 40) * h * ly.amp;
      g.vertex(x, yy);
      rmRidgeTmp[k].push(yy / h);
    }
    g.vertex(w, h);
    g.endShape(CLOSE);
  });
  rmRidge[v] = rmRidgeTmp;
  return g;
}

// 흑백 도시 풍경 — v: 0 비 / 1 밤 / 2 눈 / 3 뒤집힌 도시 (날씨는 매 프레임 따로)
function makeCity(w, h, v) {
  if (v === 3) {
    // 물웅덩이에 비친 듯 위아래가 뒤집힌 도시
    const src = makeCity(w, h, 0);
    const g = createGraphics(w, h);
    g.push();
    g.translate(0, h);
    g.scale(1, -1);
    g.image(src, 0, 0, w, h);
    g.pop();
    src.remove();
    return g;
  }
  const g = createGraphics(w, h);
  g.noStroke();
  randomSeed(5);
  const sky = [[150, 172], [36, 58], [214, 226]][v];
  for (let y = 0; y < h; y += 2) {
    g.fill(lerp(sky[0], sky[1], y / h));
    g.rect(0, y, w, 2);
  }
  const cols = [[128, 100], [24, 14], [186, 166]][v];
  const row = (col, minW, maxW, minH, maxH, lit) => {
    let x = -random(w * 0.05);
    while (x < w) {
      const bw = random(w * minW, w * maxW);
      const bh = random(h * minH, h * maxH);
      g.fill(col);
      g.rect(x, h - bh, bw + 1, bh);
      // 밤에만 드문드문 켜진 창
      if (lit) {
        const sz = Math.max(1.5, w * 0.012);
        for (let k = 0; k < 3; k++) {
          if (random() < 0.5) {
            g.fill(150);
            g.rect(x + random(bw * 0.15, bw * 0.8), h - bh + random(bh * 0.1, bh * 0.8), sz, sz);
          }
        }
      }
      x += bw;
    }
  };
  row(cols[0], 0.12, 0.26, 0.35, 0.62, v === 1);
  row(cols[1], 0.18, 0.34, 0.18, 0.4, v === 1);
  return g;
}

// 풍경을 사각형 안에만 그림 (클리핑 저장·복원). px, py는 시차 이동량
function drawLandscape(ctx, view, x, y, w, h, alpha, t, px, py) {
  const m = w * PARALLAX, mh = h * PARALLAX;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.globalAlpha = alpha;
  const day = view.h === 0 && view.v === 0;   // ★ 낮의 산: 태양과 구름이 있는 장면
  const night = view.h === 0 && view.v === 1; // ★ 달이 있는 장면
  let img = landG[view.h][view.v];
  if (day && rmSun !== 'home' && landNoSun) img = landNoSun;
  if (night && rmMoon !== 'home' && landNoMoon) img = landNoMoon;
  ctx.drawImage(img.elt, x - m + px, y - mh + py, w + 2 * m, h + 2 * mh);
  if (day && rmCloud === 'home') rmPaintCloud(ctx, x - m + px, y - mh + py, w + 2 * m, h + 2 * mh, t);

  const weather = WEATHER[view.h][view.v];
  if (weather === 'snow') {
    // 천천히 흔들리며 내리는 눈
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const n = Math.floor(Math.min(rainSeeds.length, Math.floor((w * h) / 900)) * EX.Q.rain);
    for (let i = 0; i < n; i++) {
      const [a, b, c] = rainSeeds[i];
      const sy = (b * h + t * 30 * (0.5 + c)) % h;
      const sx = a * w + Math.sin(t * 0.8 + i) * 5;
      const sz = 1.5 + c * 1.5;
      ctx.fillRect(x + sx, y + sy, sz, sz);
    }
  }
  if (weather === 'rain') {
    ctx.strokeStyle = 'rgba(235,235,235,0.32)';
    ctx.lineWidth = 1;
    const len = h * 0.06;
    const n = Math.floor(Math.min(rainSeeds.length, Math.floor((w * h) / 1500)) * EX.Q.rain);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const [a, b, c] = rainSeeds[i];
      const ry = ((b * (h + len) + t * RAIN_SPEED * (0.7 + c * 0.6)) % (h + len)) - len;
      const rx = a * (w + 20) - 10 - ry * 0.12;
      ctx.moveTo(x + rx, y + ry);
      ctx.lineTo(x + rx - len * 0.12, y + ry + len * (0.6 + c * 0.6));
    }
    ctx.stroke();
  }
  ctx.restore();
}

// =====================================================================
//  건축적 형태 그리기
// =====================================================================
// 고정된 틀 — 네 변 모두 같은 간격의 옅은 선 (문틀인지 창틀인지 정하지 않음)
function drawJamb() {
  push();
  noFill();
  stroke(140);
  strokeWeight(1);
  const g = Math.max(4, L.fw * 0.025);
  rect(L.fx - g, L.fy - g, L.fw + g * 2, L.fh + g * 2);
  pop();
}

// 작은 판의 표면: 단색 판 → (imgA) 이미지 조각, (fT) 액자
function drawSurface(ctx, x, y, w, h, view, imgA, fT, t, hot, px = 0, py = 0) {
  const s = Math.min(w, h);
  ctx.save();
  ctx.fillStyle = hot ? 'rgb(216,216,216)' : 'rgb(224,224,224)';
  ctx.fillRect(x, y, w, h);
  if (fT > 0.001) {
    // 액자 테두리와 안쪽 매트
    const band = s * FRAME_BAND;
    ctx.fillStyle = `rgba(52,52,52,${fT})`;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = `rgba(242,242,242,${fT})`;
    ctx.fillRect(x + band, y + band, w - band * 2, h - band * 2);
  }
  // 그림: 액자가 될수록 안쪽으로 들어감
  const ia = Math.max(imgA, fT);
  if (ia > 0.001) {
    const ins = fT * s * (FRAME_BAND + FRAME_MAT);
    drawLandscape(ctx, view, x + ins, y + ins, w - ins * 2, h - ins * 2, ia, t, px * (1 - fT), py * (1 - fT));
    if (fT > 0.001) {
      ctx.strokeStyle = `rgba(0,0,0,${0.25 * fT})`;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + ins, y + ins, w - ins * 2, h - ins * 2);
    }
  }
  ctx.strokeStyle = 'rgb(35,35,35)';
  ctx.lineWidth = 1.25;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

// 움직이는 판 — ctx 원점 기준 (ox, oy)에 프레임 좌상단을 둠
function drawLeaf(ctx, ox, oy, t) {
  ctx.save();
  ctx.fillStyle = 'rgb(244,244,244)';
  ctx.fillRect(ox, oy, L.fw, L.fh);

  // 창 구멍과 그 뒤의 풍경 (구멍 번호 = 풍경 번호)
  for (let hi = 0; hi < holes.length; hi++) {
    const hx = ox + holes[hi].x, hy = oy + holes[hi].y;
    drawLandscape(ctx, { h: hi, v: holeDir[hi] }, hx, hy, L.hw, L.hh, 1, t, par.x, par.y);
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(hx, hy, L.hw, L.hh);
  }

  ctx.strokeStyle = 'rgb(30,30,30)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ox, oy, L.fw, L.fh);

  // 아직 붙어 있는 작은 판 (단색 또는 액자) — 포인터가 올라가면 아주 조금 어두워짐
  for (const p of panels) {
    if (p.state !== 'attached') continue;
    const x = ox + holes[p.home].x + (p.axis === 'x' ? p.offset : 0);
    const y = oy + holes[p.home].y + (p.axis === 'y' ? p.offset : 0);
    const hot = (hover && hover.p === p) || (drag && drag.p === p) || EX.ghost === p;
    const tt = p.framed ? p.frameTime : t; // 액자일 때는 그림이 멈춤
    drawSurface(ctx, x, y, L.hw, L.hh, { h: p.home, v: holeDir[p.home] }, 0, p.frameT, tt, hot);
  }
  ctx.restore();
}

function mapLeaf(u, v, cosA, sinA) {
  const cy = L.fy + L.fh / 2;
  const s = 1 + (u / L.fw) * PERSP * sinA;
  return { x: L.fx + u * cosA, y: cy + (v - L.fh / 2) * s };
}

// 왼쪽 경첩을 축으로 회전한 판 — 세로 띠로 잘라 원근 변형
function drawLeafRotated(angle, t) {
  const P = L.P;
  const cosA = Math.cos(angle), sinA = Math.sin(angle);
  const bw = L.fw + 2 * P, bh = L.fh + 2 * P;

  leafG.clear();
  drawLeaf(leafG.drawingContext, P, P, t);

  const cy = L.fy + L.fh / 2;
  const N = 90;
  const sw = bw / N;
  for (let i = 0; i < N; i++) {
    const bu0 = i * sw;
    const u0 = bu0 - P;
    const s = 1 + ((u0 + sw / 2) / L.fw) * PERSP * sinA;
    const dx = L.fx + u0 * cosA;
    const dw = sw * cosA + 0.7;
    const dy = cy + (-P - L.fh / 2) * s;
    image(leafG, dx, dy, dw, bh * s, bu0, 0, sw, bh);
  }

  const a = mapLeaf(0, 0, cosA, sinA), b = mapLeaf(L.fw, 0, cosA, sinA);
  const c = mapLeaf(L.fw, L.fh, cosA, sinA), d = mapLeaf(0, L.fh, cosA, sinA);
  push();
  noStroke();
  fill(0, 80 * sinA);
  quad(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y);
  const th = 8 * sinA;
  fill(70);
  quad(b.x, b.y, b.x + th, b.y + th * 0.3, c.x + th, c.y - th * 0.3, c.x, c.y);
  pop();
}

// 판 뒤: 원근감 있는 어두운 복도, 끝의 밝은 방, 그 방에 선 또 하나의 문
function drawCorridor(ctx, t) {
  const { fx, fy, fw, fh } = L;
  const { e, d } = corridorGeom();
  ctx.save();
  ctx.beginPath();
  ctx.rect(fx, fy, fw, fh);
  ctx.clip();

  push();
  noStroke();
  const n = { x: fx, y: fy, w: fw, h: fh };
  fill(22); quad(n.x, n.y, n.x + n.w, n.y, e.x + e.w, e.y, e.x, e.y);
  fill(50); quad(n.x, n.y + n.h, n.x + n.w, n.y + n.h, e.x + e.w, e.y + e.h, e.x, e.y + e.h);
  fill(36); quad(n.x, n.y, e.x, e.y, e.x, e.y + e.h, n.x, n.y + n.h);
  fill(31); quad(n.x + n.w, n.y, e.x + e.w, e.y, e.x + e.w, e.y + e.h, n.x + n.w, n.y + n.h);
  pop();

  const cx = e.x + e.w / 2, cyy = e.y + e.h / 2;
  const grd = ctx.createRadialGradient(cx, cyy, 0, cx, cyy, fw * 0.9);
  grd.addColorStop(0, 'rgba(255,255,255,0.14)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(fx, fy, fw, fh);

  // 밝은 방 (배경과 같은 밝기 — 들어가면 그대로 다음 화면이 됨)
  ctx.fillStyle = `rgb(${BG},${BG},${BG})`;
  ctx.fillRect(e.x, e.y, e.w, e.h);

  // 또 하나의 문: 처음 화면과 같은 형태를 축소해 그림
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.scale(d.k, d.k);
  drawDoorFigure(ctx);
  ctx.restore();

  ctx.restore();
}

// 아무도 건드리지 않은 문 (원점 기준, 실제 프레임 크기)
function drawDoorFigure(ctx) {
  const g = Math.max(4, L.fw * 0.025);
  ctx.save();
  ctx.strokeStyle = 'rgb(140,140,140)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-g, -g, L.fw + g * 2, L.fh + g * 2);
  ctx.fillStyle = 'rgb(244,244,244)';
  ctx.fillRect(0, 0, L.fw, L.fh);
  for (const h of holes) {
    ctx.fillStyle = 'rgb(224,224,224)';
    ctx.fillRect(h.x, h.y, L.hw, L.hh);
    ctx.strokeStyle = 'rgb(35,35,35)';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(h.x, h.y, L.hw, L.hh);
  }
  ctx.strokeStyle = 'rgb(30,30,30)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0, 0, L.fw, L.fh);
  ctx.restore();
}

// =====================================================================
//  새로고침 아이콘 — 원호와 화살표
// =====================================================================
function resetPos() {
  return { x: width - 34, y: 34 };
}

function drawResetIcon(dt) {
  iconAlpha = hasInteracted ? Math.min(1, iconAlpha + dt * 3) : 0;
  if (iconAlpha <= 0 || !EX.showReset) return;   // ★ 전시에서는 새로고침 아이콘 없음 (관리자 패널의 길게 누르기로만 초기화)
  const { x, y } = resetPos();
  const r = 9;
  const a0 = -PI * 0.3, a1 = PI * 1.35;
  push();
  const c = color(70, 255 * iconAlpha);
  noFill();
  stroke(c);
  strokeWeight(1.6);
  arc(x, y, r * 2, r * 2, a0, a1);
  const ex = x + r * Math.cos(a1), ey = y + r * Math.sin(a1);
  const tx = -Math.sin(a1), ty = Math.cos(a1);
  const nx = Math.cos(a1), ny = Math.sin(a1);
  noStroke();
  fill(c);
  triangle(
    ex + tx * 4.5, ey + ty * 4.5,
    ex - tx * 1.5 + nx * 3.8, ey - ty * 1.5 + ny * 3.8,
    ex - tx * 1.5 - nx * 3.8, ey - ty * 1.5 - ny * 3.8
  );
  pop();
}

function resetAll() {
  rmClear(); // ★ 램프·쿠션·복제 조각 정리
  for (const p of panels) p.reset();
  stack = [];
  holeDir = [0, 0];
  level = 0;
  gallery = null; descend = null; fade = 0;
  camIdentity();
  doorT = 0;
  doorTarget = 0;
  drag = null;
  lastTap = null;
  hasInteracted = false;
  iconAlpha = 0;
}

// 창 ↔ 액자 (액자가 되는 순간의 장면에서 그림이 멈춤, 액자가 되면 화면이 다가감)
function toggleFrame(p) {
  p.framed = !p.framed;
  if (p.framed) {
    p.frameTime = exT();
    startGallery(p);
  }
}

// =====================================================================
//  카메라 — 액자 보기와 다음 문으로 들어가기
//  (카메라가 움직이는 동안에는 다른 조작을 막아 화면 좌표와 판 좌표가 어긋나지 않게 함)
// =====================================================================
function camIdentity() {
  cam.s = 1; cam.cx = width / 2; cam.cy = height / 2;
}

// 목표 지점 T가 화면 중앙으로 오면서 sEnd 배율까지 확대되는 카메라 (e: 0~1)
function camToward(T, sEnd, e) {
  const s = Math.exp(Math.log(sEnd) * e);
  const spx = lerp(T.x, width / 2, e), spy = lerp(T.y, height / 2, e);
  cam.s = s;
  cam.cx = T.x - (spx - width / 2) / s;
  cam.cy = T.y - (spy - height / 2) / s;
}

// 카메라 상태 a → b 사이 보간 (배율은 로그로, 중심은 확대 속도에 맞춰 이동)
function lerpCam(a, b, e) {
  const sc = Math.exp(lerp(Math.log(a.s), Math.log(b.s), e));
  let w = e;
  if (Math.abs(a.s - b.s) > 1e-6) w = (1 / a.s - 1 / sc) / (1 / a.s - 1 / b.s);
  return { s: sc, cx: lerp(a.cx, b.cx, w), cy: lerp(a.cy, b.cy, w) };
}

function galleryTween(to) {
  gallery.from = { s: cam.s, cx: cam.cx, cy: cam.cy };
  gallery.to = to;
  gallery.prog = 0;
  gallery.since = millis(); // 같은 클릭이 중복으로 들어와 바로 되돌아가는 것을 막기 위함
}

// 판의 화면 사각형과 지금 보이는 장면
function panelRect(p) {
  return p.state === 'attached' ? p.attachedRect() : { x: p.x, y: p.y, w: p.pw(), h: p.ph() };
}
function panelView(p) {
  return p.state === 'attached' ? { h: p.home, v: holeDir[p.home] } : p.img;
}

// 액자 속 동그라미의 화면(월드) 좌표 — drawSurface/drawLandscape와 같은 계산
function frameCircle(p) {
  const view = panelView(p);
  if (view.h !== 0) return null;
  if (view.v === 0 && rmSun !== 'home') return null; // ★ 태양은 이미 램프가 됨
  if (view.v === 1 && rmMoon !== 'home') return null; // ★ 달은 이미 거울이 됨
  const spec = CIRCLES[view.v];
  if (!spec) return null;
  const r = panelRect(p);
  const ins = Math.min(r.w, r.h) * (FRAME_BAND + FRAME_MAT);
  const ix = r.x + ins, iy = r.y + ins, iw = r.w - ins * 2, ih = r.h - ins * 2;
  const m = iw * PARALLAX, mh = ih * PARALLAX;
  const IW = iw + 2 * m, IH = ih + 2 * mh;
  return { x: ix - m + spec.x * IW, y: iy - mh + spec.y * IH, r: spec.r * IW, col: spec.col };
}

function startGallery(p) {
  p.rot = 0; // ★ 액자로 보기 전에 똑바로
  const r = panelRect(p);
  const frameView = {
    s: Math.min(width * ZOOM_FILL / r.w, height * ZOOM_FILL / r.h),
    cx: r.x + r.w / 2, cy: r.y + r.h / 2
  };
  gallery = {
    p,
    views: [{ s: 1, cx: width / 2, cy: height / 2 }, frameView],
    level: 1,          // 0: 원래 화면, 1: 액자, 2: 동그라미
    circle: null
  };
  galleryTween(frameView);
}

// 화면 좌표 → 월드 좌표
function toWorld(mx, my) {
  return { x: (mx - width / 2) / cam.s + cam.cx, y: (my - height / 2) / cam.s + cam.cy };
}

function galleryCircleHit(mx, my) {
  if (!gallery || gallery.level !== 1) return null;
  const c = frameCircle(gallery.p);
  if (!c) return null;
  const w = toWorld(mx, my);
  return dist(w.x, w.y, c.x, c.y) < c.r * 1.15 ? c : null;
}

// 액자를 보는 중의 클릭: 동그라미면 한 단계 더 들어가고, 아니면 한 단계 물러남
function galleryPress() {
  if (millis() - gallery.since < 300) return;
  const c = galleryCircleHit(mouseX, mouseY);
  if (c) {
    gallery.circle = c;
    gallery.views[2] = { s: Math.min(width, height) * CIRCLE_FILL / (2 * c.r), cx: c.x, cy: c.y };
    gallery.level = 2;
  } else {
    gallery.level--;
  }
  galleryTween(gallery.views[gallery.level]);
}

function corridorGeom() {
  const { fx, fy, fw, fh } = L;
  const vx = fx + fw * 0.5, vy = fy + fh * 0.48;
  const ew = fw * 0.24, eh = fh * 0.28;
  const e = { x: vx - ew / 2, y: vy - eh / 2, w: ew, h: eh };   // 복도 끝의 밝은 방
  const dh = eh * 0.7, k = dh / fh;
  const d = { x: vx - fw * k / 2, y: vy - dh / 2, w: fw * k, h: dh, k }; // 그 방에 선 또 하나의 문
  return { e, d };
}

function startDescend() {
  const { d } = corridorGeom();
  descend = { T: { x: d.x + d.w / 2, y: d.y + d.h / 2 }, sEnd: 1 / d.k, prog: 0 };
}

// 다음 문 앞에 섬: 새 방이므로 판과 문이 처음 상태로, 창 너머 장면은 한 단계 바뀜
function enterNextLevel() {
  level++;
  rmClear(); // ★ 새 방: 램프·쿠션·복제 조각 정리
  for (const p of panels) p.reset();
  stack = [];
  holeDir = [level % 4, level % 4];
  doorT = 0; doorTarget = 0;
  drag = null; lastTap = null;
  descend = null;
  camIdentity();
}

function updateCamera(dt) {
  if (descend) {
    descend.prog = Math.min(1, descend.prog + dt / DESCEND_DURATION);
    const e = easeInOutCubic(descend.prog);
    camToward(descend.T, descend.sEnd, e);
    fade = constrain((descend.prog - 0.75) / 0.25, 0, 1);
    if (descend.prog >= 1) { if (!EX.isDisplay) enterNextLevel(); fade = 1; }   // ★ 출력 화면은 새 방 상태를 받을 때까지 덮개 유지
    return;
  }
  fade = Math.max(0, fade - dt / 0.5);

  if (gallery) {
    gallery.prog = Math.min(1, gallery.prog + dt / ZOOM_DURATION);
    const c = lerpCam(gallery.from, gallery.to, easeInOutCubic(gallery.prog));
    cam.s = c.s; cam.cx = c.cx; cam.cy = c.cy;
    if (gallery.prog >= 1) {
      if (gallery.level === 0) { if (!EX.isDisplay) { gallery = null; camIdentity(); } }   // ★ 출력 화면은 조작 기기의 신호를 기다림
      else if (gallery.level === 1) gallery.circle = null;
    }
    return;
  }
  camIdentity();
}

// =====================================================================
//  끼워 넣기 — 비어 있는 창 자리 중 가장 가까운 곳으로 (자기 자리가 아니어도 됨)
// =====================================================================
function holeOccupied(h, except) {
  return panels.some(q => q !== except && q.home === h && q.state !== 'free');
}

function trySnap(p) {
  if (p.dup) return false; // ★ 복제된 조각은 창에 끼워지지 않음
  if (!doorClosed()) return false;
  let best = -1, bestD = SNAP_RATIO * Math.min(L.hw, L.hh);
  for (let h = 0; h < holes.length; h++) {
    if (holeOccupied(h, p)) continue;
    const s = p.holeScreen(h);
    const d = dist(p.x + p.pw() / 2, p.y + p.ph() / 2, s.x + L.hw / 2, s.y + L.hh / 2); // ★ 크기가 달라도 중심으로 판정
    if (d < bestD) { bestD = d; best = h; }
  }
  if (best < 0) return false;
  p.home = best;
  p.state = 'snapping';
  p.snapT = 0;
  p.sx = p.x; p.sy = p.y;
  p.sc0 = p.sc;
  p.rot0 = Math.atan2(Math.sin(p.rot || 0), Math.cos(p.rot || 0)); // ★
  p.vx = p.vy = 0;
  p.thrown = false;
  return true;
}

// =====================================================================
//  입력 처리
//  우선순위: 새로고침 → 위에 놓인 분리된 판 → 붙어 있는 판 → 큰 판 여백
// =====================================================================
function inRect(px, py, x, y, w, h) {
  return px >= x && px <= x + w && py >= y && py <= y + h;
}

function doorClosed() {
  return doorT === 0 && doorTarget === 0;
}

function hitTest(mx, my) {
  if (iconAlpha > 0) {
    const ip = rmIconPt(mx, my);                            // ★ 원근 미리보기에서도 아이콘은 화면 좌표 그대로
    const r = resetPos();
    if (EX.showReset && dist(ip.x, ip.y, r.x, r.y) < RESET_R) return { type: 'reset' };
    if (rmHasSaveable()) {                                  // ★ 저장 아이콘
      const sp = rmSavePos();
      if (dist(ip.x, ip.y, sp.x, sp.y) < RESET_R) return { type: 'save' };
    }
  }
  // ★ 램프·쿠션·분리된 조각의 핸들, 램프·쿠션 본체
  const near = rmObjectUnder(mx, my, rmTouch ? 32 : 16);
  if (near) {
    const hk = rmHandleAt(near, mx, my);
    if (hk) return { type: 'handle', kind: hk, o: near };
  }
  for (const wo of rmThings) {                              // ★ 벽 크기 하늘 카드의 핸들
    if (!rmCardIsWall(wo)) continue;
    const hk = rmHandleAt({ kind: 'thing', t: wo }, mx, my);
    if (hk) return { type: 'handle', kind: hk, o: { kind: 'thing', t: wo } };
  }
  const top = rmObjectUnder(mx, my, 0);
  if (top && top.kind === 'thing') return { type: 'thing', t: top.t };
  for (let k = stack.length - 1; k >= 0; k--) {
    const p = stack[k];
    if (rmPieceHit(p, mx, my, 0)) return { type: 'free', p }; // ★ 회전한 조각도
  }
  // ★ 열린 창 속 태양·구름
  if (rmSunHit(mx, my)) return { type: 'sun' };
  if (rmCloudHit(mx, my)) return { type: 'cloud' };
  if (rmMoonHit(mx, my)) return { type: 'moon' };
  const fh = rmFrameHit(mx, my);
  if (fh >= 0) return { type: 'frame', h: fh };
  if (rmRainHit(mx, my)) return { type: 'rain' };
  const mt = rmMountainHit(mx, my);
  if (mt) return { type: 'mountain', m: mt };
  if (rmSkyHit(mx, my)) return { type: 'sky' };           // ★ 빈 하늘
  // 완전히 열린 문 너머, 복도 끝의 또 다른 문
  if (doorT === 1 && doorTarget === 1) {
    const { d } = corridorGeom();
    if (inRect(mx, my, d.x, d.y, d.w, d.h)) return { type: 'deeper' };
  }
  if (doorClosed()) {
    for (let i = panels.length - 1; i >= 0; i--) {
      const p = panels[i];
      if (p.state !== 'attached') continue;
      const r = p.attachedRect();
      if (inRect(mx, my, r.x, r.y, r.w, r.h)) return { type: 'attached', p };
    }
  }
  if (inRect(mx, my, L.fx, L.fy, L.fw, L.fh)) {
    if (doorClosed()) {
      for (let h = 0; h < holes.length; h++) {
        if (inRect(mx, my, L.fx + holes[h].x, L.fy + holes[h].y, L.hw, L.hh)) return { type: 'hole' };
      }
    }
    return { type: 'door' };
  }
  const wc = rmWallCardAt(mx, my);                          // ★ 벽 크기 하늘 카드: 가장 낮은 우선순위
  if (wc) return { type: 'thing', t: wc };
  return null;
}

function handlePress() {
  if (drag) return; // 같은 누름이 두 번 들어와도 한 번만 처리

  // 새로고침은 언제나 최우선
  if (iconAlpha > 0) {
    const r = resetPos(), ip = rmIconPt(mouseX, mouseY);
    if (EX.showReset && dist(ip.x, ip.y, r.x, r.y) < RESET_R) {
      if (EX.actions.reset) EX.actions.reset();
      return;
    }
  }
  if (descend) return;                       // 들어가는 중에는 조작 없음
  if (gallery) { galleryPress(); return; }   // 액자를 보는 중

  const hit = hitTest(mouseX, mouseY);
  if (!hit) return;

  if (hit.type === 'reset') {
    if (EX.actions.reset) EX.actions.reset();
    return;
  }

  // ★ 방 만들기 확장
  if (hit.type === 'save') { rmSavePending = true; return; }
  if (hit.type === 'handle') { rmStartHandleDrag(hit); hasInteracted = true; return; }
  if (hit.type === 'thing') { rmStartThingDrag(hit.t); hasInteracted = true; return; }
  if (hit.type === 'sun' || hit.type === 'cloud' || hit.type === 'moon' || hit.type === 'rain' || hit.type === 'mountain' || hit.type === 'sky') { rmStartLift(hit.type, hit); hasInteracted = true; return; }
  if (hit.type === 'frame') { rmPullWindow(hit.h); return; }

  if (hit.type === 'deeper') {
    drag = { type: 'deeper', sx: mouseX, sy: mouseY, moved: false };
    hasInteracted = true;
    return;
  }

  if (hit.type === 'free') {
    const p = hit.p;
    p.state = 'free';
    p.thrown = false; p.vx = p.vy = 0; // 미끄러지던 판을 잡으면 멈춤
    stack = stack.filter(q => q !== p);
    stack.push(p);
    drag = freeDrag(p);
    hasInteracted = true;
    return;
  }

  if (hit.type === 'attached') {
    const p = hit.p;
    p.offsetTarget = null;
    if (Math.abs(p.offset) < 0.5) { p.offset = 0; p.axis = null; }
    drag = { type: 'attached', p, sx: mouseX, sy: mouseY, startOffset: p.offset, moved: false };
    hasInteracted = true;
    return;
  }

  if (hit.type === 'door') {
    drag = { type: 'door', sx: mouseX, sy: mouseY, startT: doorT, moved: false };
    hasInteracted = true;
  }
}

// 분리된 판 드래그 정보 (속도 측정 포함)
function freeDrag(p, moved = false) {
  return {
    type: 'free', p,
    gx: mouseX - p.x, gy: mouseY - p.y,
    sx: mouseX, sy: mouseY, moved,
    lx: mouseX, ly: mouseY, lt: millis(), vx: 0, vy: 0,
    shSign: 0, shTimes: []
  };
}

function handleDrag() {
  if (!drag) return;

  // ★ 방 만들기 확장 (위치·크기는 매 프레임 rmUpdate가 갱신)
  if (drag.type === 'lift' || drag.type === 'thing') {
    if (dist(mouseX, mouseY, drag.sx, drag.sy) > CLICK_TOLERANCE) drag.moved = true;
    return;
  }
  if (drag.type === 'resize' || drag.type === 'intensity' || drag.type === 'rmh') return;

  if (drag.type === 'free') {
    const d = drag, p = d.p;
    p.x = constrain(mouseX - d.gx, -p.pw() + 30, width - 30);
    p.y = constrain(mouseY - d.gy, -p.ph() + 30, height - 30);
    if (dist(mouseX, mouseY, d.sx, d.sy) > CLICK_TOLERANCE) d.moved = true;
    if (d.moved && lastTap && lastTap.p === p) lastTap = null; // 클릭 직후 끌면 액자 전환 취소
    // 놓을 때 던지기 위해 속도를 부드럽게 측정
    const now = millis(), s = (now - d.lt) / 1000;
    if (s > 0) {
      d.vx = lerp(d.vx, (mouseX - d.lx) / s, 0.4);
      d.vy = lerp(d.vy, (mouseY - d.ly) / s, 0.4);
      d.lx = mouseX; d.ly = mouseY; d.lt = now;
    }
    // 좌우로 빠르게 흔들면 조각 속 장면이 다음 장면으로 바뀜
    if (Math.abs(d.vx) > SHAKE_SPEED) {
      const sg = Math.sign(d.vx);
      if (sg !== d.shSign) {
        d.shSign = sg;
        d.shTimes = d.shTimes.filter(tm => now - tm < SHAKE_WINDOW);
        d.shTimes.push(now);
        if (d.shTimes.length >= SHAKE_COUNT) {
          p.img = { h: p.img.h, v: (p.img.v + 1) % 4 };
          if (p.framed) p.frameTime = now / 1000;
          p.flash = 1;
          d.shTimes = [];
        }
      }
    }
    return;
  }

  if (drag.type === 'attached') {
    const p = drag.p;
    const dx = mouseX - drag.sx, dy = mouseY - drag.sy;
    if (Math.hypot(dx, dy) > CLICK_TOLERANCE) drag.moved = true;

    if (p.axis === null) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < AXIS_THRESHOLD) return;
      p.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
    }

    const len = p.axisLen();
    const raw = drag.startOffset + (p.axis === 'x' ? dx : dy);
    const sgn = raw < 0 ? -1 : 1;

    if (Math.abs(raw) <= len) {
      p.offset = raw; // 창처럼 미끄러짐
    } else {
      const excess = Math.abs(raw) - len;
      if (excess > len * DETACH_EXTRA) {
        // 분리: 현재 위치를 유지하고 잡은 지점만 다시 계산 (위치가 튀지 않음)
        const r = p.attachedRect();
        p.state = 'free';
        p.img = { h: p.home, v: holeDir[p.home] }; // 떨어져 나온 창의 장면을 표면에 지님
        p.x = r.x; p.y = r.y;
        p.offset = 0; p.axis = null;
        stack = stack.filter(q => q !== p);
        stack.push(p);
        drag = freeDrag(p, true);
      } else {
        p.offset = sgn * (len + excess * RUBBER); // 저항감 있게 조금 더 나옴
      }
    }
    // 여는 방향에 따라 창 너머 장면이 바뀜 (판이 닫혀 있을 때 바뀌므로 보이지 않게 전환)
    if (p.state === 'attached' && Math.abs(p.offset) > 0.5) {
      holeDir[p.home] = p.axis === 'x' ? (p.offset > 0 ? 0 : 1) : (p.offset > 0 ? 2 : 3);
    }
    return;
  }

  if (drag.type === 'deeper') {
    const dd = dist(mouseX, mouseY, drag.sx, drag.sy);
    if (dd > CLICK_TOLERANCE) drag.moved = true;
    if (dd > CLICK_TOLERANCE * 2.5) rmPullDoor();   // ★ 충분히 끌면 문이 떨어져 나와 새 개구부가 됨
    return;
  }

  if (drag.type === 'door') {
    const d = drag;
    if (dist(mouseX, mouseY, d.sx, d.sy) > CLICK_TOLERANCE) d.moved = true;
    // 여백을 왼쪽으로 끌면 그만큼 열리고, 오른쪽으로 끌면 닫힘
    if (d.moved) {
      doorT = constrain(d.startT - (mouseX - d.sx) / (L.fw * DOOR_DRAG_RANGE), 0, 1);
      doorTarget = doorT;
    }
  }
}

function handleRelease(forced) {
  if (!drag) return;
  const d = drag;
  drag = null;

  // ★ 방 만들기 확장
  if (d.type === 'lift') { if (rmLift) rmLift.ret = true; return; } // 놓으면 풍경 속 제자리로
  if (d.type === 'thing') { rmReleaseThing(d, forced); return; }
  if (d.type === 'resize' || d.type === 'intensity' || d.type === 'rmh') return;

  if (d.type === 'attached') {
    const p = d.p;
    // 움직이지 않고 누르기만 했으면: 창 ↔ 액자
    if (!d.moved && !forced) toggleFrame(p);
    if (p.axis !== null) {
      const len = p.axisLen();
      if (Math.abs(p.offset) > len) p.offsetTarget = Math.sign(p.offset) * len;
      if (Math.abs(p.offset) < 0.5) { p.offset = 0; p.axis = null; }
    }
    return;
  }

  if (d.type === 'free') {
    const p = d.p;
    // 클릭만 했을 때: 더블클릭이면 맨 뒤로
    if (!d.moved && !forced) {
      const now = millis();
      if (lastTap && lastTap.p === p && now - lastTap.t < DOUBLE_CLICK_MS) {
        stack = stack.filter(q => q !== p);
        stack.unshift(p);
        lastTap = null;
      } else {
        lastTap = { p, t: now };
      }
      return;
    }
    // 빠르게 놓으면 미끄러져 나감 (멈춘 뒤 빈 창 근처면 끼워짐)
    const fresh = millis() - d.lt < 80; // 놓기 직전까지 움직이고 있었는지
    const speed = fresh ? Math.hypot(d.vx, d.vy) : 0;
    if (!forced && speed > THROW_MIN_SPEED) {
      const cap = Math.min(1, 2500 / speed);
      p.vx = d.vx * cap; p.vy = d.vy * cap;
      p.thrown = true;
      return;
    }
    trySnap(p); // 놓았을 때만 끼워 넣기 판정
    return;
  }

  if (d.type === 'deeper') {
    if (!forced && !d.moved) startDescend();
    return;
  }

  if (d.type === 'door') {
    // 여백에서 시작한 '클릭'일 때만 열고 닫음 (끌었을 때는 그 각도에 머묾)
    if (!forced && !d.moved) doorTarget = doorTarget > 0 ? 0 : 1;
  }
}

function updateCursor() {
  if (EX.readOnly) return;
  if (descend) { cursor('default'); return; }
  if (gallery) { cursor(galleryCircleHit(mouseX, mouseY) ? 'zoom-in' : 'zoom-out'); return; }
  if (drag) {
    if (drag.type === 'resize') { cursor('nwse-resize'); return; }  // ★
    if (drag.type === 'intensity') { cursor('ns-resize'); return; } // ★
    if (drag.type === 'rmh') { cursor((drag.kind === 'rotate' || drag.kind === 'wall') ? 'grabbing' : drag.kind === 'stretchW' ? 'ew-resize' : drag.kind === 'cresize' ? 'nwse-resize' : 'ns-resize'); return; }
    const click = (drag.type === 'door' || drag.type === 'deeper') && !drag.moved;
    cursor(click ? 'pointer' : 'grabbing');
    return;
  }
  if (!hover || hover.type === 'hole') cursor('default');
  else if (hover.type === 'free' || hover.type === 'attached' || hover.type === 'thing' || hover.type === 'sun' || hover.type === 'cloud' || hover.type === 'moon' || hover.type === 'rain' || hover.type === 'mountain' || hover.type === 'sky' || hover.type === 'frame') cursor('grab');
  else if (hover.type === 'handle') cursor({ intensity: 'ns-resize', alpha: 'ns-resize', stretchH: 'ns-resize', stretchW: 'ew-resize', rotate: 'grab', wall: 'grab', layer: 'pointer', del: 'pointer', dup: 'copy' }[hover.kind] || 'nwse-resize'); // ★
  else cursor('pointer');
}

// 마우스 (p5 1.x / 2.x 모두 동작하도록 이벤트의 button 값으로 왼쪽 버튼 판정)
function mousePressed(e) {
  if (rmIsAdminUI(e)) return;
  if (e && typeof e.button === 'number' && e.button !== 0) return;
  rmRemapMouse();
  if (!EX.canAct()) return;               // ★ 출력 화면·쓰기 권한 없음·장면 밖(여백) 누름은 무시
  rmLastActive = millis();
  handlePress();
}
function mouseDragged() { if (EX.readOnly) return; rmRemapMouse(); rmLastActive = millis(); handleDrag(); }
function mouseReleased() { if (EX.readOnly) return; rmRemapMouse(); handleRelease(false); }

// 터치 (브라우저 기본 스크롤·확대 방지)
function rmIsAdminUI(e) {
  return !!(e && e.target && e.target.closest && e.target.closest('.ex-ui'));
}

function touchStarted(e) {
  if (rmIsAdminUI(e)) return true;
  if (EX.readOnly) return false;
  rmSetTouch(true);
  if (drag && touches.length > 1) return false;
  rmRemapMouse();
  if (!EX.canAct()) return false;
  rmLastActive = millis();
  handlePress();
  return false;
}

function touchMoved(e) {
  if (rmIsAdminUI(e)) return true;
  if (EX.readOnly) return false;
  if (!drag && touches.length > 1) return false;
  rmRemapMouse();
  rmLastActive = millis();
  handleDrag();
  return false;
}

function touchEnded(e) {
  if (rmIsAdminUI(e)) return true;
  if (EX.readOnly) return false;
  if (touches.length > 0) return false;
  rmRemapMouse();
  handleRelease(false);
  return false;
}

// =====================================================================
//  보조 함수
// =====================================================================
function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }
function easeInOutCubic(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }


// =====================================================================
//  ★ 추가 기능 — 방 만들기: 발견에서 창작으로
//  위의 「문인 줄 알았는데」 코드는 그대로 두고, 아래를 덧붙였습니다.
//   - 낮의 산 풍경 속 태양을 문틀 밖으로 끌어내면 램프가 됨 (방이 어두워지고 빛이 방을 비춤)
//   - 풍경 속 구름을 끌어내면 쿠션이 됨
//   - 분리된 조각(액자)·램프·쿠션: 이동, 겹치기, 크기 조절, 복제
//   - 램프의 빛 세기 조절, PNG 저장
//  새로 추가한 이름은 모두 rm 접두어를 붙여 기존 코드·p5 내장 이름과 겹치지 않게 했습니다.
// =====================================================================

function rmUnit() { return L.fh * 0.13; }
function rmSmooth(x) { return x * x * (3 - 2 * x); }
function rmMix(a, b, t) {
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}

// ---------------------------------------------------------------------
//  풍경 속 태양과 구름의 위치 (drawLandscape와 같은 계산)
// ---------------------------------------------------------------------
function rmHoleImage() {
  const hx = L.fx + holes[0].x, hy = L.fy + holes[0].y;
  const m = L.hw * PARALLAX, mh = L.hh * PARALLAX;
  return { x: hx - m + par.x, y: hy - mh + par.y, w: L.hw + 2 * m, h: L.hh + 2 * mh };
}

function rmSunWorld() {
  const im = rmHoleImage(), c = CIRCLES[0];
  return { x: im.x + c.x * im.w, y: im.y + c.y * im.h, r: c.r * im.w };
}

function rmCloudSpec(t, im) {
  const w = 0.38 * im.w;
  return {
    x: im.x + (0.27 + 0.08 * Math.sin(t * 0.15)) * im.w,
    y: im.y + (0.14 + 0.012 * Math.sin(t * 0.4)) * im.h,
    w: w, h: w * 0.5
  };
}

function rmCloudWorld() { return rmCloudSpec(exT(), rmHoleImage()); }

// 구름 모양: 둥근 덩어리와 납작한 바닥을 하나의 경로로 (겹쳐도 한 번만 채워짐)
function rmCloudPath(ctx, cx, cy, w, h) {
  const ys = h / (0.39 * w);
  const puffs = [[-0.27, 0.03, 0.13], [-0.08, -0.07, 0.17], [0.13, -0.03, 0.15], [0.29, 0.04, 0.11]];
  ctx.beginPath();
  for (const p of puffs) {
    const px = cx + p[0] * w, py = cy + (p[1] + 0.045) * w * ys;
    const rx = p[2] * w, ry = p[2] * w * ys;
    ctx.moveTo(px + rx, py);
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
  }
  const bx = cx - 0.37 * w, by = cy + 0.045 * w * ys, bw = 0.77 * w, bh = 0.15 * w * ys;
  ctx.moveTo(bx, by);
  ctx.lineTo(bx + bw, by);
  ctx.lineTo(bx + bw, by + bh);
  ctx.lineTo(bx, by + bh);
  ctx.closePath();
}

// 풍경 이미지 위에 구름을 그림 (drawLandscape가 클리핑한 영역 안에서 호출됨)
function rmPaintCloud(ctx, ix, iy, IW, IH, t) {
  const c = rmCloudSpec(t, { x: ix, y: iy, w: IW, h: IH });
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(120,124,132,0.22)';       // 아래쪽 옅은 그림자
  rmCloudPath(ctx, c.x, c.y + IH * 0.022, c.w, c.h);
  ctx.fill();
  ctx.fillStyle = 'rgb(247,247,247)';
  rmCloudPath(ctx, c.x, c.y, c.w, c.h);
  ctx.fill();
  ctx.restore();
}

// 열린 창 구멍에서 판에 가려지지 않고 풍경이 보이는 곳인지
function rmHoleRevealed(h, mx, my) {
  if (!inRect(mx, my, L.fx + holes[h].x, L.fy + holes[h].y, L.hw, L.hh)) return false;
  for (const p of panels) {
    if (p.state === 'attached' && p.home === h) {
      const r = p.attachedRect();
      if (inRect(mx, my, r.x, r.y, r.w, r.h)) return false;
    }
  }
  return true;
}

function rmSunHit(mx, my) {
  if (!doorClosed() || rmSun !== 'home' || holeDir[0] !== 0) return false;
  if (!rmHoleRevealed(0, mx, my)) return false;
  const s = rmSunWorld();
  return dist(mx, my, s.x, s.y) <= s.r * 1.2;
}

function rmCloudHit(mx, my) {
  if (!doorClosed() || rmCloud !== 'home' || holeDir[0] !== 0) return false;
  if (!rmHoleRevealed(0, mx, my)) return false;
  const c = rmCloudWorld();
  const ex = (mx - c.x) / (c.w * 0.55), ey = (my - c.y) / (c.h * 0.7);
  return ex * ex + ey * ey <= 1;
}

// ---------------------------------------------------------------------
//  들어 올리기: 풍경에서 끌어내는 동안 약간 뒤처져 따라옴 → 문틀 밖으로 나오면 변환
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
//  램프와 쿠션
// ---------------------------------------------------------------------
function rmLampR(l) { return rmUnit() * l.s * (2.4 + 4.6 * l.i); }

function rmCushionDims(o) {
  const m = rmSmooth(o.morph);
  const fin = 1.7 * rmUnit() * o.s;
  const w = lerp(o.fromW > 0 ? o.fromW * o.s : fin * 0.55, fin, m);
  return { w, h: w * lerp(0.52, 0.64, m) };
}

// 램프 빛의 반대쪽으로 생기는 그림자의 방향과 길이
function rmShadow(o) {
  let sx = 0, sy = 0, W = 0;
  for (const l of rmThings) {
    if (l.type !== 'lamp') continue;
    const vx = o.x - l.x, vy = o.y - l.y;
    const d = Math.max(1, Math.hypot(vx, vy));
    const w = Math.exp(-d / rmLampR(l)) * (0.4 + 0.6 * l.i) * rmSmooth(l.morph);
    sx += vx / d * w; sy += vy / d * w; W += w;
  }
  const len = rmUnit() * o.s * 0.09;
  if (W < 0.02) return { dx: 0, dy: len * 0.5 };
  const mag = Math.hypot(sx, sy) || 1;
  const f = 0.5 + Math.min(1.5, W * 1.6);
  return { dx: sx / mag * len * f, dy: sy / mag * len * f + len * 0.2 };
}

function rmDrawCushion(o) {
  const ctx = drawingContext;
  const m = rmSmooth(o.morph);
  const d = rmCushionDims(o);
  const s2w = rmShadow(o), cr = Math.cos(o.rot || 0), sr = Math.sin(o.rot || 0);
  const s2 = { dx: s2w.dx * cr + s2w.dy * sr, dy: -s2w.dx * sr + s2w.dy * cr }; // 회전한 좌표계 안의 그림자 방향
  ctx.save();
  ctx.translate(o.x, o.y); ctx.rotate(o.rot || 0); ctx.translate(-o.x, -o.y); // ★ 회전
  ctx.lineJoin = 'round';
  // 그림자 (원본의 판 그림자와 같은 옅은 검정)
  ctx.fillStyle = 'rgba(0,0,0,0.11)';
  rmCloudPath(ctx, o.x + s2.dx, o.y + s2.dy, d.w, d.h);
  ctx.fill();
  // 몸통: 구름의 흰색에서 쿠션의 푸른 회색으로 서서히 바뀜
  ctx.strokeStyle = 'rgb(35,35,35)';
  ctx.lineWidth = 2.5;
  rmCloudPath(ctx, o.x, o.y, d.w, d.h);
  ctx.stroke();
  ctx.fillStyle = rmMix([247, 247, 247], [176, 196, 222], m);
  ctx.fill();
  if (m > 0.02) {
    // 박음질과 단추
    ctx.globalAlpha = m;
    ctx.strokeStyle = 'rgba(70,90,120,0.9)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.ellipse(o.x, o.y, d.w * 0.34, d.h * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(o.x, o.y, d.w * 0.035, 0, Math.PI * 2);
    ctx.fillStyle = 'rgb(118,138,170)';
    ctx.fill();
    ctx.strokeStyle = 'rgb(60,80,110)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(60,80,110,0.6)';
    ctx.lineWidth = 1;
    for (let a = 0; a < 4; a++) {
      const ang = Math.PI / 4 + a * Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(o.x + Math.cos(ang) * d.w * 0.05, o.y + Math.sin(ang) * d.h * 0.05);
      ctx.lineTo(o.x + Math.cos(ang) * d.w * 0.2, o.y + Math.sin(ang) * d.h * 0.17);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function rmDrawLamp(o) {
  const ctx = drawingContext;
  const k = rmUnit() * o.s, m = rmSmooth(o.morph), t = exT();
  ctx.save();

  // 발광 번짐
  const gr = k * (1.5 + 1.2 * o.i) * (0.3 + 0.7 * m);
  const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, gr);
  g.addColorStop(0, 'rgba(255,238,190,' + (0.75 * (0.4 + 0.6 * o.i)) + ')');
  g.addColorStop(1, 'rgba(255,238,190,0)');
  ctx.fillStyle = g;
  ctx.fillRect(o.x - gr, o.y - gr, gr * 2, gr * 2);

  // 코어: 태양이 그대로 남아 따뜻한 빛으로 변함
  const flick = 1 + 0.015 * Math.sin(t * 3 + o.id);
  ctx.beginPath();
  ctx.arc(o.x, o.y, 0.36 * k * flick, 0, Math.PI * 2);
  ctx.fillStyle = rmMix([246, 246, 246], [255, 222, 150], m);
  ctx.fill();
  ctx.strokeStyle = 'rgba(35,35,35,' + (0.6 + 0.4 * m) + ')';
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(o.x - 0.1 * k, o.y - 0.1 * k, 0.1 * k, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,248,225,' + m + ')';
  ctx.fill();

  // 갓과 줄: 위에서 내려와 태양을 감쌈 (회전하면 불빛 중심을 축으로 갓이 기울어짐)
  ctx.globalAlpha = m;
  ctx.translate(o.x, o.y); ctx.rotate(o.rot || 0); ctx.translate(-o.x, -o.y);
  const oy = o.y + (m - 1) * 0.8 * k;
  ctx.strokeStyle = 'rgb(35,35,35)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(o.x, oy - 0.85 * k);
  ctx.lineTo(o.x, oy - 1.45 * k);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(o.x, oy - 1.45 * k, 0.05 * k, 0, Math.PI * 2);
  ctx.fillStyle = 'rgb(35,35,35)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(o.x - 0.22 * k, oy - 0.85 * k);
  ctx.lineTo(o.x + 0.22 * k, oy - 0.85 * k);
  ctx.lineTo(o.x + 0.58 * k, oy - 0.17 * k);
  ctx.lineTo(o.x - 0.58 * k, oy - 0.17 * k);
  ctx.closePath();
  ctx.fillStyle = 'rgb(246,242,232)';
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(35,35,35,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(o.x - 0.07 * k, oy - 0.85 * k); ctx.lineTo(o.x - 0.19 * k, oy - 0.17 * k);
  ctx.moveTo(o.x + 0.07 * k, oy - 0.85 * k); ctx.lineTo(o.x + 0.19 * k, oy - 0.17 * k);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------
//  빛: 태양이 풍경을 떠나면 방이 어두워지고, 램프 주변만 따뜻하게 밝아짐
// ---------------------------------------------------------------------
function rmToScreen(x, y) {
  return { x: (x - cam.cx) * cam.s + width / 2, y: (y - cam.cy) * cam.s + height / 2 };
}

function rmDrawLight() {
  const lamps = rmThings.filter(o => o.type === 'lamp');

  if (rmDark > 0.01 && rmLightG) {
    const g = rmLightG, c = g.drawingContext, ls = g.width / width;
    // ★ 성능: 램프·카메라·어둠이 그대로면 어둠 레이어를 다시 그리지 않고 이전 결과를 그대로 붙임
    let key = Math.round(rmDark * 200) + '|' + Math.round(cam.s * 100) + '|' + Math.round(cam.cx) + '|' + Math.round(cam.cy);
    for (const l of lamps) key += '|' + l.id + ',' + Math.round(l.x) + ',' + Math.round(l.y) + ',' + Math.round(l.i * 100) + ',' + Math.round(l.morph * 100) + ',' + (l.s || 1).toFixed(2);
    if (key !== rmLightKey) {
      rmLightKey = key;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, g.width, g.height);
      c.setTransform(ls, 0, 0, ls, 0, 0);       // ★ 낮은 해상도로 그림 (빛은 부드러워서 차이가 거의 없음)
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = 'rgba(6,6,12,' + rmDark + ')';
      c.fillRect(0, 0, width, height);
      c.globalCompositeOperation = 'destination-out';
      for (const l of lamps) {
        const p = rmToScreen(l.x, l.y);
        const R = rmLampR(l) * cam.s * rmSmooth(l.morph);
        if (R < 1) continue;
        const a = (0.45 + 0.55 * l.i) * rmSmooth(l.morph);
        const gr = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
        gr.addColorStop(0, 'rgba(0,0,0,' + a + ')');
        gr.addColorStop(0.45, 'rgba(0,0,0,' + a * 0.55 + ')');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = gr;
        c.fillRect(p.x - R, p.y - R, R * 2, R * 2);
      }
      c.globalCompositeOperation = 'source-over';
    }
    image(g, 0, 0, width, height);
  }

  // 램프 주변에만 번지는 따뜻한 색 (선택적으로 나타나는 색)
  if (lamps.length > 0) {
    const ctx = drawingContext;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    for (const l of lamps) {
      const p = rmToScreen(l.x, l.y);
      const R = rmLampR(l) * cam.s * rmSmooth(l.morph);
      if (R < 1) continue;
      const a = 0.55 * (0.4 + 0.6 * l.i) * rmSmooth(l.morph);
      const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
      gr.addColorStop(0, 'rgba(255,214,150,' + a + ')');
      gr.addColorStop(1, 'rgba(255,214,150,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(p.x - R, p.y - R, R * 2, R * 2);
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------------
//  오브젝트 찾기와 핸들 (크기 조절 · 램프 빛 세기)
//  그리는 순서의 역순: 램프 → 쿠션 → 분리된 조각
// ---------------------------------------------------------------------
// 겹침 우선순위: 커튼의 레일 → 램프 → 앞쪽 오브젝트 → 분리된 조각 → 뒤쪽 오브젝트 → 커튼 몸통
// 겹침 우선순위: 커튼의 레일 → 앞쪽 램프 → 앞쪽 오브젝트 → 분리된 조각 → 뒤쪽 오브젝트 → 커튼 몸통
function rmObjectUnder(mx, my, pad) {
  for (let i = rmThings.length - 1; i >= 0; i--) {
    const o = rmThings[i];
    if (o.type !== 'curtain') continue;
    const r = rmCurtainRect(o), lc = rmToLocal(o, mx, my);
    if (Math.abs(lc.y) <= 7 + pad && Math.abs(lc.x) <= r.w / 2 + 6 + pad) return { kind: 'thing', t: o };
  }
  for (let i = rmThings.length - 1; i >= 0; i--) {
    const o = rmThings[i];
    if (o.type === 'lamp' && !o.back && rmThingHit(o, mx, my, pad)) return { kind: 'thing', t: o };
  }
  for (let i = rmThings.length - 1; i >= 0; i--) {
    const o = rmThings[i];
    if (o.type === 'lamp' || o.type === 'curtain' || o.back || rmCardIsWall(o)) continue;
    if (rmThingHit(o, mx, my, pad)) return { kind: 'thing', t: o };
  }
  for (let k = stack.length - 1; k >= 0; k--) {
    const p = stack[k];
    if (p.state !== 'free') continue;
    if (rmPieceHit(p, mx, my, pad)) return { kind: 'piece', p };
  }
  for (let i = rmThings.length - 1; i >= 0; i--) {
    const o = rmThings[i];
    if (o.type === 'curtain' || !o.back || rmCardIsWall(o)) continue;
    if (rmThingHit(o, mx, my, pad)) return { kind: 'thing', t: o };
  }
  for (let i = rmThings.length - 1; i >= 0; i--) {
    const o = rmThings[i];
    if (o.type === 'curtain' && rmThingHit(o, mx, my, pad)) return { kind: 'thing', t: o };
  }
  return null;
}

// 모든 오브젝트가 같은 핸들 배치를 가짐 (오브젝트의 회전을 따라 돌아감)
//   ✕ 삭제(왼쪽 위) · ◜ 회전(오른쪽 위) · ⟋ 크기(오른쪽 아래) · ▢▢ 앞뒤(왼쪽 아래) · ＋ 복제(왼쪽 가운데)
function rmHandlesRaw(o) {
  const b = rmBoxOf(o);
  const round = o.kind === 'thing' && o.t.type === 'mirror';
  const k = round ? 0.707 : 1, m = rmTouch ? 20 : 9;   // 삭제·회전·앞뒤 핸들은 몸통에서 조금 떨어져 있어 실수로 누르지 않음
  const P = (lx, ly) => rmCorner(b, lx, ly);
  const H = {
    resize: P(b.hw * k, b.hh * k),
    rotate: P(b.hw * k + m, -b.hh * k - m),
    del: P(-b.hw * k - m, -b.hh * k - m),
    layer: P(-b.hw * k - m, b.hh * k + m),
    dup: P(-b.hw - (rmTouch ? 26 : 13), 0)
  };
  if (o.kind === 'thing') {
    const t = o.t;
    if (t.type === 'lamp') H.intensity = P(b.hw + 4, -b.hh * 0.5);
    if (t.type === 'curtain' || t.type === 'sky') {
      H.stretchW = P(b.hw, 0);
      H.stretchH = P(0, b.hh);
      H.alpha = P(b.hw + 5, -b.hh * 0.5);
    }
  }
  return H;
}

function rmHandleAt(o, mx, my) {
  const H = rmHandles(o);
  let best = null, bd = rmTouch ? 20 : 9;                      // 가장 가까운 핸들
  for (const k in H) { const d = dist(mx, my, H[k].x, H[k].y); if (d <= bd) { bd = d; best = k; } }
  return best;
}

function rmBringToTop(o) {
  if (o.kind === 'thing') {
    rmThings = rmThings.filter(q => q !== o.t);
    rmThings.push(o.t);
  } else {
    stack = stack.filter(q => q !== o.p);
    stack.push(o.p);
  }
}

function rmStartThingDrag(t) {
  rmBringToTop({ kind: 'thing', t });
  drag = { type: 'thing', t, gx: mouseX - t.x, gy: mouseY - t.y, sx: mouseX, sy: mouseY, moved: false, decay: false };
}

function rmStartHandleDrag(hit) {
  const o = hit.o, k = hit.kind;
  if (k === 'del') { rmDeleteObj(o); return; }
  if (k === 'dup') { rmDupAndGrab(o); return; }
  if (k === 'layer') { rmCycleLayer(o); return; }               // 클릭: 앞 ↔ 뒤
  rmBringToTop(o);
  if (k === 'rotate') {
    const pv = rmPivot(o);
    drag = { type: 'rmh', kind: 'rotate', o, px: pv.x, py: pv.y, r0: rmRotOf(o), a0: Math.atan2(mouseY - pv.y, mouseX - pv.x) };
    return;
  }
  if (o.kind === 'piece') {
    const p = o.p, cx = p.x + p.pw() / 2, cy = p.y + p.ph() / 2;
    drag = { type: 'resize', o, s0: p.sc, cx, cy, d0: Math.max(10, dist(mouseX, mouseY, cx, cy)) };
    return;
  }
  const t = o.t;
  if (t.type === 'curtain' || t.type === 'sky') t.morph = 1;
  if (k === 'wall') { drag = { type: 'rmh', kind: 'wall', o, w0: t.wp || 0, d0: dist(mouseX, mouseY, rmBox(t).cx, rmBox(t).cy) }; return; }
  if (k === 'intensity') { drag = { type: 'intensity', o, i0: t.i, y0: mouseY }; return; }
  if (t.type === 'curtain' && k === 'resize') {
    drag = { type: 'rmh', kind: 'cresize', o, w0: t.w, h0: t.h, cx: t.x, cy: t.y, d0: Math.max(10, dist(mouseX, mouseY, t.x, t.y)) };
  } else if (k === 'stretchW' || k === 'stretchH') {
    drag = { type: 'rmh', kind: k, o };
  } else if (k === 'alpha') {
    drag = { type: 'rmh', kind: k, o, a0: t.a, y0: mouseY };
  } else {
    drag = { type: 'resize', o, s0: t.s, cx: t.x, cy: t.y, d0: Math.max(10, dist(mouseX, mouseY, t.x, t.y)) };
  }
}

function rmHoverTarget() {
  if (drag) {
    if (drag.type === 'thing') return { kind: 'thing', t: drag.t };
    if (drag.type === 'resize' || drag.type === 'intensity' || drag.type === 'rmh') return drag.o;
    return null;
  }
  if (!hover) return null;
  if (hover.type === 'thing') return { kind: 'thing', t: hover.t };
  if (hover.type === 'handle') return hover.o;
  if (hover.type === 'free' && hover.p.state === 'free') return { kind: 'piece', p: hover.p };
  return null;
}

function rmDrawHandle(ctx, kind, x, y) {
  if (!rmTouch) { rmDrawHandleRaw(ctx, kind, x, y); return; }
  ctx.save();                                       // ★ 손가락용: 핸들을 크게
  ctx.translate(x, y); ctx.scale(1.9, 1.9); ctx.translate(-x, -y);
  rmDrawHandleRaw(ctx, kind, x, y);
  ctx.restore();
}

function rmDrawHandleRaw(ctx, kind, x, y) {
  ctx.beginPath();
  ctx.arc(x, y, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = kind === 'intensity' ? 'rgb(255,232,170)' : 'rgb(248,248,248)';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  if (kind === 'resize') { ctx.moveTo(x - 2.5, y + 2.5); ctx.lineTo(x + 2.5, y - 2.5); }
  else if (kind === 'rotate') { ctx.arc(x, y, 2.4, -Math.PI * 0.9, Math.PI * 0.6); }
  else if (kind === 'stretchW') { ctx.moveTo(x - 3, y); ctx.lineTo(x + 3, y); }
  else if (kind === 'stretchH') { ctx.moveTo(x, y - 3); ctx.lineTo(x, y + 3); }
  else if (kind === 'layer') { ctx.rect(x - 3, y - 3, 3.5, 3.5); ctx.rect(x - 0.5, y - 0.5, 3.5, 3.5); }
  else if (kind === 'del') { ctx.moveTo(x - 2.3, y - 2.3); ctx.lineTo(x + 2.3, y + 2.3); ctx.moveTo(x + 2.3, y - 2.3); ctx.lineTo(x - 2.3, y + 2.3); }
  else if (kind === 'dup') { ctx.moveTo(x - 3, y); ctx.lineTo(x + 3, y); ctx.moveTo(x, y - 3); ctx.lineTo(x, y + 3); }
  else if (kind === 'wall') { ctx.moveTo(x - 3, y + 1.5); ctx.lineTo(x, y - 2); ctx.lineTo(x + 3, y + 1.5); ctx.moveTo(x - 3, y + 3.2); ctx.lineTo(x + 3, y + 3.2); }
  ctx.stroke();
  if (kind === 'alpha') {
    ctx.beginPath();
    ctx.arc(x, y, 2.8, -Math.PI / 2, Math.PI / 2);
    ctx.closePath();
    ctx.fillStyle = 'rgb(35,35,35)';
    ctx.fill();
  }
  if (kind === 'intensity') {
    ctx.lineWidth = 1;
    for (let a = 0; a < 8; a++) {
      const ang = a * Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(ang) * 8, y + Math.sin(ang) * 8);
      ctx.lineTo(x + Math.cos(ang) * 11, y + Math.sin(ang) * 11);
      ctx.stroke();
    }
    ctx.lineWidth = 1.25;
  }
}

function rmDrawHandles() {
  if (EX.readOnly) return;
  const ctx = drawingContext;
  // 빈 창틀에 포인터를 올리면 테두리가 살짝 짙어짐 (끌어낼 수 있다는 은은한 신호)
  if (!drag && hover && hover.type === 'frame') {
    ctx.save();
    ctx.strokeStyle = 'rgba(35,35,35,0.55)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(L.fx + holes[hover.h].x, L.fy + holes[hover.h].y, L.hw, L.hh);
    ctx.restore();
  }
  const o = rmHoverTarget();
  if (!o) return;
  const H = rmHandles(o), b = rmBoxOf(o);
  ctx.save();
  ctx.save();                                       // 오브젝트의 방향을 따르는 점선 상자
  ctx.translate(b.cx, b.cy);
  ctx.rotate(b.rot);
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = 'rgba(60,60,60,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-b.hw, -b.hh, b.hw * 2, b.hh * 2);
  ctx.restore();
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = 'rgb(35,35,35)';
  const hot = drag && drag.type === 'rmh' ? drag.kind : null;
  for (const k in H) rmDrawHandle(ctx, k, H[k].x, H[k].y);
  ctx.restore();
}

// ---------------------------------------------------------------------
//  매 프레임 갱신
// ---------------------------------------------------------------------
function rmUpdate(dt) {
  for (const o of rmThings) {
    if (o.morph < 1) o.morph = Math.min(1, o.morph + dt / 0.8);
    if (o.type === 'portal' && o.envT < 1) o.envT = Math.min(1, o.envT + dt / 0.6);
  }

  // 태양이 풍경을 떠나 있으면 방이 어두워짐 (빛이 창을 떠났다)
  const target = rmSun === 'home' ? 0 : RM_DARK;
  rmDark += (target - rmDark) * (1 - Math.exp(-dt * 2.2));

  if (rmLift && !EX.isDisplay) {
    if (rmLift.ret) {
      if (rmLift.what === 'rain' || rmLift.what === 'mountain' || rmLift.what === 'sky') {
        rmLift = null;                  // 비와 산은 계속 꺼낼 수 있는 재료: 놓으면 사라짐
      } else {
        // 놓았으면 풍경 속 제자리로 돌아감
        const tg = rmLift.what === 'sun' ? rmSunWorld() : rmLift.what === 'moon' ? rmMoonWorld() : rmCloudWorld();
        const k = 1 - Math.exp(-dt * 12);
        rmLift.x += (tg.x - rmLift.x) * k;
        rmLift.y += (tg.y - rmLift.y) * k;
        if (Math.hypot(tg.x - rmLift.x, tg.y - rmLift.y) < 2) {
          if (rmLift.what === 'sun') rmSun = 'home';
          else if (rmLift.what === 'moon') rmMoon = 'home';
          else rmCloud = 'home';
          rmLift = null;
        }
      }
    } else if (drag && drag.type === 'lift') {
      // 약간 뒤처지며 따라오는 저항감
      const k = 1 - Math.exp(-dt * 14);
      rmLift.x += (mouseX - rmLift.x) * k;
      rmLift.y += (mouseY - rmLift.y) * k;
      // 큰 문틀 밖으로 나오면 변환
      if (!inRect(mouseX, mouseY, L.fx - 6, L.fy - 6, L.fw + 12, L.fh + 12)) rmConvertLift();
    }
  }

  if (!drag || EX.readOnly) return;
  const U = rmUnit();
  if (drag.type === 'thing') {
    const d = drag;
    if (d.decay) {
      const f = Math.pow(0.86, dt * 60);
      d.gx *= f; d.gy *= f;
    }
    d.t.x = constrain(mouseX - d.gx, 10, width - 10);
    d.t.y = constrain(mouseY - d.gy, 10, height - 10);
  } else if (drag.type === 'resize') {
    const d = drag;
    const k = constrain(dist(mouseX, mouseY, d.cx, d.cy) / d.d0, 0.1, 10);
    if (d.o.kind === 'thing') {
      d.o.t.s = constrain(d.s0 * k, 0.35, 3.5);
    } else {
      const p = d.o.p;
      p.sc = constrain(d.s0 * k, 0.4, 3);
      p.x = d.cx - p.pw() / 2;
      p.y = d.cy - p.ph() / 2;
    }
  } else if (drag.type === 'intensity') {
    const d = drag;
    d.o.t.i = constrain(d.i0 + (d.y0 - mouseY) / (U * 2.2), 0.12, 1);
  } else if (drag.type === 'rmh') {
    const d = drag;
    if (d.kind === 'rotate') {
      rmSetRot(d.o, d.r0 + Math.atan2(mouseY - d.py, mouseX - d.px) - d.a0);
      return;
    }
    const t = d.o.t;
    if (d.kind === 'wall') {                              // ★ 번짐: 바깥으로 끌수록 벽 전체로 퍼짐
      const bx = rmBox(t);
      t.wp = constrain(d.w0 + (dist(mouseX, mouseY, bx.cx, bx.cy) - d.d0) / (Math.hypot(width, height) * 0.6), 0, 1);
      return;
    }
    const lc = rmToLocal(t, mouseX, mouseY), WM = rmWallMax();   // 회전한 커튼도 자기 축 기준으로 늘어남
    const sk = t.type === 'sky', sc = sk ? (t.s || 1) : 1;
    if (d.kind === 'stretchW') t.w = constrain(2 * Math.abs(lc.x) / (U * sc), 0.4, WM);
    else if (d.kind === 'stretchH') t.h = sk ? constrain(2 * Math.abs(lc.y) / (U * sc), 0.4, WM) : constrain(lc.y / U, 0.6, WM);
    else if (d.kind === 'alpha') t.a = constrain(d.a0 + (d.y0 - mouseY) / (U * 2), 0.12, 0.95);
    else if (d.kind === 'cresize') {
      const k = constrain(dist(mouseX, mouseY, d.cx, d.cy) / d.d0, 0.1, 10);
      t.w = constrain(d.w0 * k, 0.4, WM);
      t.h = constrain(d.h0 * k, 0.6, WM);
    }
  }
}

function rmReleaseThing(d, forced) {
  // 같은 램프·쿠션을 두 번 누르면 복제
  if (!d.moved && !forced) {
    if (d.t.type === 'portal') rmCycleEnv(d.t);         // ★ 새 개구부: 클릭하면 다른 환경이 보임
    const now = millis();
    if (rmLastTap && rmLastTap.t === d.t && now - rmLastTap.time < DOUBLE_CLICK_MS) {
      rmDuplicate({ kind: 'thing', t: d.t });
      rmLastTap = null;
    } else {
      rmLastTap = { t: d.t, time: now };
    }
  }
}

// ---------------------------------------------------------------------
//  복제 · 삭제 · 초기화
// ---------------------------------------------------------------------
function rmDuplicate(o) {
  const off = rmUnit() * 0.4;
  hasInteracted = true;
  if (o.kind === 'thing') {
    if (rmThings.length >= RM_MAX) return null;
    const c = Object.assign({}, o.t);
    c.id = rmNextId++;
    c.origin = null;        // 복제본은 원본이 아님
    c.morph = 1;
    c.x = constrain(o.t.x + off, 10, width - 10);
    c.y = constrain(o.t.y + off, 10, height - 10);
    rmThings.push(c);
    return { kind: 'thing', t: c };
  }
  if (panels.length >= RM_MAX) return null;
  const p = o.p;
  const q = new Panel(p.i);
  q.dup = true;            // 복제된 조각은 창에 끼워지지 않음
  q.state = 'free';
  q.img = { h: p.img.h, v: p.img.v };
  q.framed = p.framed;
  q.frameT = p.frameT;
  q.frameTime = p.frameTime;
  q.sc = p.sc;
  q.rot = p.rot || 0;
  q.x = p.x + off;
  q.y = p.y + off;
  panels.push(q);
  stack.push(q);
  return { kind: 'piece', p: q };
}

// 원본 램프·쿠션을 지우면 풍경 속 원래 자리로 돌아감
function rmDeleteThing(t) {
  rmThings = rmThings.filter(q => q !== t);
  if (t.origin === 'sun') rmSun = 'home';
  if (t.origin === 'cloud') rmCloud = 'home';
  if (t.origin === 'moon') rmMoon = 'home';
  if (drag && drag.type === 'thing' && drag.t === t) drag = null;
}

function rmClear() {
  rmThings = [];
  rmSun = 'home';
  rmCloud = 'home';
  rmMoon = 'home';
  rmLift = null;
  rmDark = 0;
  rmLastTap = null;
  panels = panels.filter(p => !p.dup);
}

function rmHasSaveable() { return rmThings.length > 0 || stack.length > 0; }
function rmSavePos() { return { x: width - 34 - 44, y: 34 }; }

// PNG 저장 아이콘 (새로고침 아이콘 옆, 아래 화살표와 받침)
function rmDrawSaveIcon() {
  if (iconAlpha <= 0 || !rmHasSaveable()) return;
  const { x, y } = rmSavePos();
  push();
  const c = color(70, 255 * iconAlpha);
  stroke(c);
  strokeWeight(1.6);
  noFill();
  line(x, y - 8, x, y + 2);
  line(x - 8, y + 8, x + 8, y + 8);
  line(x - 8, y + 5, x - 8, y + 8);
  line(x + 8, y + 5, x + 8, y + 8);
  noStroke();
  fill(c);
  triangle(x - 4.5, y - 0.5, x + 4.5, y - 0.5, x, y + 5.5);
  pop();
}

// ---------------------------------------------------------------------
//  추가 입력: 마우스 휠(크기), 오른쪽 클릭(복제), Delete(삭제)
// ---------------------------------------------------------------------
function mouseWheel(e) {
  if (EX.readOnly || !EX.canAct()) return;
  if (drag || gallery || descend) return;
  const o = rmObjectUnder(mouseX, mouseY, 0);
  if (!o) return;
  const dlt = (e && e.delta !== undefined) ? e.delta : (e ? e.deltaY : 0);
  const f = Math.exp(-dlt * 0.0015);
  if (typeof keyIsDown === 'function' && keyIsDown(16)) {          // Shift + 휠: 회전
    rmSetRot(o, rmRotOf(o) + dlt * 0.003);
    return false;
  }
  if (o.kind === 'thing') {
    const t = o.t;
    if (t.type === 'curtain') {
      t.morph = 1;
      t.w = constrain(t.w * f, 0.4, rmWallMax());
      t.h = constrain(t.h * f, 0.6, rmWallMax());
    } else {
      t.s = constrain(t.s * f, 0.35, 3.5);
    }
  } else {
    const p = o.p, cx = p.x + p.pw() / 2, cy = p.y + p.ph() / 2;
    p.sc = constrain(p.sc * f, 0.4, 3);
    p.x = cx - p.pw() / 2;
    p.y = cy - p.ph() / 2;
  }
  return false;
}

function rmContextMenu(e) {
  if (EX.readOnly) { e.preventDefault(); return; }
  if (drag || gallery || descend) return;
  const o = rmObjectUnder(mouseX, mouseY, 4);
  if (o) {
    e.preventDefault();
    rmDuplicate(o);
  }
}

// 마우스를 올린 오브젝트에: Q/E 회전 · D 복제 · [ ] 앞뒤 한 단계 · Delete 삭제
function keyPressed() {
  if (EX.readOnly) return;
  const o = rmHoverTarget();
  if (!o || drag) return;
  const k = (typeof key === 'string') ? key.toLowerCase() : '';
  if (k === 'q' || k === 'e') { rmSetRot(o, rmRotOf(o) + (k === 'q' ? -1 : 1) * Math.PI / 16); return false; }
  if (k === 'd') { rmDuplicate(o); return false; }
  if (k === '[' || k === ']') { rmStepLayer(o, k === ']' ? 1 : -1); return false; }
  if (keyCode !== DELETE && keyCode !== BACKSPACE) return;
  rmDeleteObj(o);
  return false;
}

// =====================================================================
//  ★ 추가 기능 2 — 더 많은 발견: 비 → 커튼, 산 → 조각 선반, 달 → 거울, 빈 창틀 → 새 창
//   발견 → 변환 → 실험 → 조합 → 개인적 창작
//   태양·구름·달은 하나뿐이라 풍경에서 떠나고(지우면 돌아감), 비·산·창틀은 계속 꺼낼 수 있는 재료
// =====================================================================

// ---------------------------------------------------------------------
//  풍경 속 달 / 산 능선 / 비 / 빈 창틀 찾기
// ---------------------------------------------------------------------
function rmMoonWorld() {
  const im = rmHoleImage(), c = CIRCLES[1];
  return { x: im.x + c.x * im.w, y: im.y + c.y * im.h, r: c.r * im.w };
}

function rmMoonHit(mx, my) {
  if (!doorClosed() || rmMoon !== 'home' || holeDir[0] !== 1) return false;
  if (!rmHoleRevealed(0, mx, my)) return false;
  const s = rmMoonWorld();
  return dist(mx, my, s.x, s.y) <= Math.max(s.r * 1.4, 10);
}

// 능선의 높이 비율 (풍경 이미지 높이 기준). v: 풍경 번호, k: 0 먼 산 / 1 가까운 산, fx: 가로 위치 0~1
function rmRidgeY(v, k, fx) {
  const R = rmRidge[v];
  if (!R || !R[k] || R[k].length < 2) return 1;
  const a = R[k];
  const pos = constrain(fx, 0, 1) * R.w / 4;
  const i = Math.min(a.length - 2, Math.floor(pos));
  return lerp(a[i], a[i + 1], pos - i);
}

// 열린 산 풍경에서 능선 아래(산 몸통)를 누르면 그 부분의 산을 꺼냄
function rmMountainHit(mx, my) {
  if (!doorClosed()) return null;
  const v = holeDir[0];
  if (v > 2 || !rmRidge[v]) return null;           // 수평선 장면에는 산이 없음
  if (!rmHoleRevealed(0, mx, my)) return null;
  const im = rmHoleImage();
  const fx = (mx - im.x) / im.w, yf = (my - im.y) / im.h;
  if (fx < 0 || fx > 1) return null;
  for (let k = 1; k >= 0; k--) {
    if (yf >= rmRidgeY(v, k, fx)) return { v, k, fx };
  }
  return null;
}

// 비 오는 도시 창 속 어디든
function rmRainHit(mx, my) {
  if (!doorClosed() || WEATHER[1][holeDir[1]] !== 'rain') return false;
  return rmHoleRevealed(1, mx, my);
}

// 판이 떨어져 나가 비어 있는 창틀(구멍의 테두리 띠): 어느 창인지, 없으면 -1
function rmFrameHit(mx, my) {
  if (!doorClosed()) return -1;
  for (let h = 0; h < holes.length; h++) {
    if (!rmHoleRevealed(h, mx, my)) continue;
    const hx = L.fx + holes[h].x, hy = L.fy + holes[h].y;
    const b = Math.min(L.hw, L.hh) * 0.1;
    if (!inRect(mx, my, hx + b, hy + b, L.hw - 2 * b, L.hh - 2 * b)) return h;
  }
  return -1;
}

// 산 능선을 잘라 조각을 만듦: 위쪽은 실제 능선, 아래쪽은 다른 산줄기의 높낮이를 따라 울퉁불퉁한 두께
function rmMakeMountain(m) {
  const U = rmUnit(), im = rmHoleImage(), R = rmRidge[m.v];
  const A = R[m.k], B = R[1 - m.k];
  const hwf = 0.22, c = constrain(m.fx, hwf, 1 - hwf);
  const i0 = Math.max(0, Math.floor((c - hwf) * R.w / 4));
  const i1 = Math.min(A.length - 1, Math.ceil((c + hwf) * R.w / 4));
  const top = [], t2 = [];
  let bmin = 9, bmax = -9;
  for (let i = i0; i <= i1; i++) {
    top.push([(i * 4 / R.w - c) * im.w / U, A[i] * im.h / U]);
    t2.push(B[i]);
    bmin = Math.min(bmin, B[i]); bmax = Math.max(bmax, B[i]);
  }
  const base = Math.max(0.5, 0.16 * (top[top.length - 1][0] - top[0][0])); // 얇아지지 않게 최소 두께
  const poly = top.map(p => [p[0], p[1]]);
  for (let j = top.length - 1; j >= 0; j--) {
    const tn = (t2[j] - bmin) / Math.max(1e-4, bmax - bmin);
    poly.push([top[j][0], top[j][1] + base * (0.35 + 0.9 * tn)]);
  }
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const bx = (x0 + x1) / 2, by = (y0 + y1) / 2;
  for (const p of poly) { p[0] -= bx; p[1] -= by; }
  const tone = [[200, 172], [42, 28], [228, 219]][m.v][m.k];
  return {
    poly, nTop: top.length, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2, tone, v: m.v,
    wx: im.x + c * im.w + bx * U, wy: im.y + by * U
  };
}

// 빈 창틀을 끌어내면 새 창이 생김: 다른 종류의 풍경을 보여 주는 분리된 조각(복제본)
function rmPullWindow(h) {
  if (panels.length >= RM_MAX) return;
  const q = new Panel(h);
  q.dup = true;                       // 새 창은 원래 창틀에 끼워지지 않고 방 안에 머묾
  q.state = 'free';
  q.img = { h: 1 - h, v: rmWinSeq++ % 4 };
  q.x = L.fx + holes[h].x;
  q.y = L.fy + holes[h].y;
  panels.push(q);
  stack.push(q);
  drag = freeDrag(q, true);
  hasInteracted = true;
}

// ---------------------------------------------------------------------
//  들어 올리기 (태양·구름·달·비·산)
// ---------------------------------------------------------------------
function rmStartLift(what, hit) {
  if (what === 'sun') {
    const s = rmSunWorld();
    rmLift = { what, x: s.x, y: s.y, r: s.r, ret: false };
    rmSun = 'lifted';
  } else if (what === 'cloud') {
    const c = rmCloudWorld();
    rmLift = { what, x: c.x, y: c.y, w: c.w, h: c.h, ret: false };
    rmCloud = 'lifted';
  } else if (what === 'moon') {
    const s = rmMoonWorld();
    rmLift = { what, x: s.x, y: s.y, r: s.r, ret: false };
    rmMoon = 'lifted';
  } else if (what === 'rain') {
    rmLift = { what, x: L.fx + holes[1].x + L.hw / 2, y: L.fy + holes[1].y + L.hh / 2, w: L.hw, h: L.hh, ret: false };
  } else if (what === 'sky') {
    rmLift = { what, x: mouseX, y: mouseY, w: L.hw * 0.5, h: L.hh * 0.38, v: holeDir[0], ret: false };
  } else if (what === 'mountain') {
    const sh = rmMakeMountain(hit.m);
    rmLift = { what, x: sh.wx, y: sh.wy, sh, ret: false };
  }
  drag = { type: 'lift', what, sx: mouseX, sy: mouseY, moved: false };
}

function rmConvertLift() {
  const what = rmLift.what;
  const U = rmUnit();
  const o = { id: rmNextId++, x: rmLift.x, y: rmLift.y, i: 0.75, morph: 0, origin: null, fromW: 0, rot: 0, back: false, s: 1 };
  if (what === 'sun') {
    o.type = 'lamp';
    o.origin = 'sun';
    o.s = rmLift.r / (0.36 * U);          // 태양의 크기 그대로 램프의 불빛이 됨
    rmSun = 'lamp';
  } else if (what === 'cloud') {
    o.type = 'cushion';
    o.origin = 'cloud';
    o.fromW = rmLift.w;                   // 구름의 크기에서 부풀어 쿠션이 됨
    rmCloud = 'lamp';
  } else if (what === 'moon') {
    o.type = 'mirror';
    o.origin = 'moon';
    o.fromR = rmLift.r;                   // 달의 크기에서 커져 거울이 됨
    rmMoon = 'lamp';
  } else if (what === 'rain') {
    o.type = 'curtain';
    o.a = 0.6;                            // 투명도
    o.fw = rmLift.w / U; o.fh = rmLift.h / U;     // 창 크기에서 시작해
    o.w = o.fw * 1.5; o.h = o.fh * 2.2;           // 커튼 크기로 펼쳐짐 (단위: rmUnit)
    o.y = rmLift.y - rmLift.h / 2;        // 위쪽 가운데가 기준 (레일에 걸린 커튼)
  } else if (what === 'sky') {
    o.type = 'sky';
    o.v = rmLift.v; o.a = 0.92;
    o.fw = rmLift.w / U; o.fh = rmLift.h / U;      // 창 속 하늘의 크기에서 시작해
    o.w = 3.6; o.h = 2.8;                            // 하늘 카드로 펼쳐짐
  } else {
    const sh = rmLift.sh;
    o.type = 'mountain';
    o.poly = sh.poly; o.nTop = sh.nTop; o.hw = sh.hw; o.hh = sh.hh; o.tone = sh.tone; o.mv = sh.v;
  }
  if (o.type === 'curtain' || o.type === 'mountain' || o.type === 'sky') o.wp = 0.12;   // ★ 벽으로 번질 수 있다는 은은한 번짐
  rmThings.push(o);
  drag = { type: 'thing', t: o, gx: mouseX - o.x, gy: mouseY - o.y, sx: mouseX, sy: mouseY, moved: true, decay: true };
  rmLift = null;
}

function rmDrawLift() {
  if (!rmLift) return;
  const ctx = drawingContext;
  ctx.save();
  ctx.strokeStyle = 'rgba(35,35,35,0.6)';
  ctx.lineWidth = 1.25;
  if (rmLift.what === 'sun' || rmLift.what === 'moon') {
    ctx.beginPath();
    ctx.arc(rmLift.x, rmLift.y, rmLift.r, 0, Math.PI * 2);
    ctx.fillStyle = rmLift.what === 'sun' ? 'rgb(246,246,246)' : 'rgb(222,222,222)';
    ctx.fill();
    ctx.stroke();
  } else if (rmLift.what === 'cloud') {
    rmCloudPath(ctx, rmLift.x, rmLift.y, rmLift.w, rmLift.h);
    ctx.stroke();
    ctx.fillStyle = 'rgb(247,247,247)';
    ctx.fill();
  } else if (rmLift.what === 'rain') {
    const x = rmLift.x - rmLift.w / 2, y = rmLift.y - rmLift.h / 2;
    ctx.fillStyle = 'rgba(150,165,185,0.14)';
    ctx.fillRect(x, y, rmLift.w, rmLift.h);
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(x, y, rmLift.w, rmLift.h);
    ctx.setLineDash([]);
    rmPaintRain(ctx, x, y, rmLift.w, rmLift.h, 0.5, 91, exT());
  } else if (rmLift.what === 'sky') {
    const x = rmLift.x - rmLift.w / 2, y = rmLift.y - rmLift.h / 2;
    ctx.save();
    rmPaintSky(ctx, rmLift.v, x, y, rmLift.w, rmLift.h, exT());
    ctx.restore();
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(x, y, rmLift.w, rmLift.h);
    ctx.setLineDash([]);
  } else if (rmLift.what === 'mountain') {
    const sh = rmLift.sh, U = rmUnit();
    ctx.beginPath();
    sh.poly.forEach((p, i) => { const px = rmLift.x + p[0] * U, py = rmLift.y + p[1] * U; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
    ctx.closePath();
    ctx.fillStyle = 'rgb(' + sh.tone + ',' + sh.tone + ',' + sh.tone + ')';
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------
//  새 오브젝트의 크기·경계·그리기
// ---------------------------------------------------------------------
function rmMirrorR(o) {
  const base = rmUnit() * o.s;
  return lerp(o.fromR || base * 0.2, base, rmSmooth(o.morph));
}

function rmCurtainRect(o) {
  const U = rmUnit(), m = rmSmooth(o.morph);
  const w = lerp(o.fw, o.w, m) * U, h = lerp(o.fh, o.h, m) * U;
  return { x: o.x - w / 2, y: o.y, w, h };
}

// 산 조각 모양을 월드 좌표의 점들로
function rmMtPts(o) {
  const g = rmUnit() * o.s * lerp(0.6, 1, rmSmooth(o.morph));
  const c = Math.cos(o.rot), s = Math.sin(o.rot);
  return o.poly.map(p => [o.x + (p[0] * c - p[1] * s) * g, o.y + (p[0] * s + p[1] * c) * g]);
}

function rmBounds(o) { return rmAabb(rmBox(o)); }

function rmPointInPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

function rmThingHit(o, mx, my, pad) {
  if (o.type === 'mirror') return dist(mx, my, o.x, o.y) <= rmMirrorR(o) + pad;
  const b = rmBox(o);
  if (o.type === 'mountain' && pad === 0) return rmInBox(b, mx, my, 0) && rmPointInPoly(rmMtPts(o), mx, my); // 산은 실제 모양으로만
  return rmInBox(b, mx, my, pad);
}

function rmDrawObject(o) {
  if (o.type === 'lamp') rmDrawLamp(o);
  else if (o.type === 'cushion') rmDrawCushion(o);
  else if (o.type === 'mountain') rmDrawMountain(o);
  else if (o.type === 'mirror') rmDrawMirror(o);
  else if (o.type === 'curtain') rmDrawCurtain(o);
  else if (o.type === 'portal') rmDrawPortal(o);   // ★
  else if (o.type === 'sky') rmDrawSky(o);         // ★
}

// 'back': 뒤쪽 층(분리된 조각보다 뒤) / 'cushion': 앞쪽 층의 램프 아닌 것들 / 'lamp': 램프
// 'back': 뒤쪽 층(분리된 조각보다 뒤) / 'cushion': 앞쪽 층 / 'lamp': 앞쪽 램프 (어둠 위에서 빛남)
function rmDrawThings(type) {
  for (const o of rmThings) {
    if (type === 'lamp') { if (o.type === 'lamp' && !o.back) rmDrawLamp(o); continue; }
    if (type === 'back') { if (o.back) rmDrawObject(o); continue; }
    if (o.type !== 'lamp' && !o.back) rmDrawObject(o);
  }
}

// ---------------------------------------------------------------------
//  비 → 커튼: 풍경 속 빗줄기와 같은 모습으로 내리는 반투명 커튼
// ---------------------------------------------------------------------
function rmRnd(i, seed) {
  const h = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function rmPaintRain(ctx, x, y, w, h, a, seed, t, col, lw) {
  const len = rmUnit() * 0.55;
  const n = Math.floor(Math.min(700, Math.floor(w * h / 1300)) * EX.Q.rain);   // ★ 품질: 빗줄기 수
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = col || ('rgba(52,62,80,' + (0.75 * a) + ')');
  ctx.lineWidth = lw || 1;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const ra = rmRnd(i, seed), rb = rmRnd(i + 1000, seed), rc = rmRnd(i + 2000, seed);
    const ry = ((rb * (h + len) + t * RAIN_SPEED * (0.7 + rc * 0.6)) % (h + len)) - len;
    const rx = ra * (w + 20) - 10 - ry * 0.12;
    ctx.moveTo(x + rx, y + ry);
    ctx.lineTo(x + rx - len * 0.12, y + ry + len * (0.6 + rc * 0.6));
  }
  ctx.stroke();
  ctx.restore();
}

function rmDrawCurtain(o) {
  const ctx = drawingContext, r = rmCurtainRect(o), t = exT();
  ctx.save();
  ctx.translate(o.x, o.y);                          // 레일(위쪽 가운데)을 축으로 회전
  ctx.rotate(o.rot || 0);
  ctx.translate(-o.x, -o.y);
  // 얇은 베일: 위는 짙고 아래로 갈수록 옅어짐
  const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  g.addColorStop(0, 'rgba(140,156,180,' + (0.2 * o.a) + ')');
  g.addColorStop(1, 'rgba(140,156,180,' + (0.06 * o.a) + ')');
  ctx.fillStyle = g;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  rmPaintRain(ctx, r.x, r.y, r.w, r.h, o.a, o.id, t);
  // 레일: 잡아서 옮기는 손잡이
  ctx.strokeStyle = 'rgb(35,35,35)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(r.x - 4, r.y);
  ctx.lineTo(r.x + r.w + 4, r.y);
  ctx.stroke();
  ctx.fillStyle = 'rgb(35,35,35)';
  for (const ex of [r.x - 4, r.x + r.w + 4]) {
    ctx.beginPath();
    ctx.arc(ex, r.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------
//  산 → 조각 선반: 능선 모양 그대로의 울퉁불퉁한 판
// ---------------------------------------------------------------------
function rmDrawMountain(o) {
  const ctx = drawingContext;
  const pts = rmMtPts(o), n = o.nTop, s2 = rmShadow(o);
  const tone = o.tone, lite = Math.round(lerp(tone, 255, 0.38));
  const path = (arr, dx, dy) => {
    ctx.beginPath();
    arr.forEach((p, i) => { if (i) ctx.lineTo(p[0] + dx, p[1] + dy); else ctx.moveTo(p[0] + dx, p[1] + dy); });
    ctx.closePath();
  };
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(0,0,0,0.11)';
  path(pts, s2.dx, s2.dy);
  ctx.fill();
  ctx.fillStyle = 'rgb(' + tone + ',' + tone + ',' + tone + ')';
  path(pts, 0, 0);
  ctx.fill();
  // 윗면: 능선을 따라 얇게 밝은 면 (올려놓는 표면처럼 읽힘)
  const face = [];
  for (let i = 0; i < n; i++) face.push(pts[i]);
  for (let i = n - 1; i >= 0; i--) {
    const bt = pts[pts.length - 1 - i];
    face.push([lerp(pts[i][0], bt[0], 0.2), lerp(pts[i][1], bt[1], 0.2)]);
  }
  ctx.fillStyle = 'rgb(' + lite + ',' + lite + ',' + lite + ')';
  path(face, 0, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgb(35,35,35)';
  ctx.lineWidth = 1.25;
  path(pts, 0, 0);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------
//  달 → 거울: 주변 장면을 뒤집고 넓게 압축해 비추는 둥근 거울 (간단한 실시간 반사)
// ---------------------------------------------------------------------
function rmDrawMirror(o) {
  const ctx = drawingContext, R = rmMirrorR(o), s2 = rmShadow(o);
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.11)';
  ctx.beginPath();
  ctx.arc(o.x + s2.dx, o.y + s2.dy, R, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(o.x, o.y, R, 0, Math.PI * 2);
  ctx.fillStyle = 'rgb(226,232,240)';
  ctx.fill();

  // 반사: 지금까지 그려진 화면에서 거울 주변을 복사해 좌우로 뒤집어 붙임
  const cv = ctx.canvas;
  if (cv && cv.width > 0 && R > 3 && o.morph > 0.15) {
    const dens = cv.width / width;
    const p = rmToScreen(o.x, o.y);
    const span = R * cam.s * 2.1;
    ctx.save();
    ctx.beginPath();
    ctx.arc(o.x, o.y, R - 0.5, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.rot || 0);          // ★ 반사 축이 회전
    ctx.scale(-1, 1);
    ctx.rotate(-(o.rot || 0));
    ctx.globalAlpha = 0.92;
    const src = rmMirrorSource(o, cv, (p.x - span) * dens, (p.y - span) * dens, span * 2 * dens);   // ★ 반사 이미지를 작은 캔버스에 캐시
    ctx.drawImage(src.cv, 0, 0, src.n, src.n, -R, -R, 2 * R, 2 * R);
    ctx.restore();
  }

  // 유리의 은은한 푸른빛과 빛 번짐
  const g = ctx.createLinearGradient(o.x - R, o.y - R, o.x + R, o.y + R);
  g.addColorStop(0, 'rgba(255,255,255,0.38)');
  g.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(150,175,210,0.28)');
  ctx.beginPath();
  ctx.arc(o.x, o.y, R, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgb(35,35,35)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(o.x, o.y, R - 3.5, Math.PI * 1.1 + (o.rot || 0), Math.PI * 1.45 + (o.rot || 0));
  ctx.stroke();
  // 걸이 고리: 거울의 방향을 보여 줌
  const ra = (o.rot || 0) - Math.PI / 2, rr = R * 0.09;
  ctx.strokeStyle = 'rgb(35,35,35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(o.x + Math.cos(ra) * (R + rr), o.y + Math.sin(ra) * (R + rr), rr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// =====================================================================
//  ★ 추가 기능 3 — 오브젝트끼리의 상호작용: 조합하면서 발견하기
//   정해진 조합법(레시피)은 없고, 몇 가지 일반 규칙이 위치·크기·겹침에 따라 다른 결과를 만듦
//    · 램프는 움직이는 광원: 모든 오브젝트가 램프 반대쪽으로 투영된 그림자를 드리움
//    · 빛이 구름(쿠션)을 지나면 산란되어 후광과 빛무늬가 생김 (거리·크기에 따라 색이 변함)
//    · 비(커튼)가 산(선반)과 겹치면 능선에서 떨어지는 폭포가 생김 (둘을 움직이면 따라옴)
//    · 어떤 것이든 겹치면 겹친 부분에 색 섞임·엑스레이 윤곽이 생기고, 창끼리는 풍경이 반전되어 섞임
// =====================================================================

// ---------------------------------------------------------------------
//  공통: 오브젝트 목록(그려지는 순서대로), 경계, 실루엣 경로
// ---------------------------------------------------------------------
function rmEntities() {
  const list = [];
  for (const o of rmThings) if (o.type !== 'lamp' && o.back && !rmCardIsWall(o)) list.push({ k: 't', t: o });
  for (const p of stack) if (p.state === 'free') list.push({ k: 'p', p });
  for (const o of rmThings) if (o.type !== 'lamp' && !o.back && !rmCardIsWall(o)) list.push({ k: 't', t: o });
  return list.slice(-30);   // 너무 많아도 부드럽게 돌아가도록 위쪽 30개까지만 상호작용
}

function rmEntBounds(e) {
  const a = rmAabb(rmEntBox(e));
  return { x0: a.cx - a.hw, y0: a.cy - a.hh, x1: a.cx + a.hw, y1: a.cy + a.hh };
}

// 실루엣 경로 (월드 좌표, beginPath 포함)
function rmEntPath(ctx, e) {
  if (e.k === 'p') {
    const b = rmEntBox(e), pts = [[-b.hw, -b.hh], [b.hw, -b.hh], [b.hw, b.hh], [-b.hw, b.hh]].map(p => rmCorner(b, p[0], p[1]));
    ctx.beginPath();
    pts.forEach((p, i) => { if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
    ctx.closePath();
    return;
  }
  const o = e.t;
  if (o.type === 'cushion') {
    const d = rmCushionDims(o);
    ctx.save();                                   // 회전한 채로 경로를 만들고, 경로는 변환된 채로 남음
    ctx.translate(o.x, o.y); ctx.rotate(o.rot || 0); ctx.translate(-o.x, -o.y);
    rmCloudPath(ctx, o.x, o.y, d.w, d.h);
    ctx.restore();
  } else if (o.type === 'mountain') {
    ctx.beginPath();
    rmMtPts(o).forEach((p, i) => { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
    ctx.closePath();
  } else if (o.type === 'mirror') {
    ctx.beginPath();
    ctx.arc(o.x, o.y, rmMirrorR(o), 0, Math.PI * 2);
  } else if (o.type === 'portal' || o.type === 'sky') {
    const b = rmBox(o);
    ctx.beginPath();
    [[-b.hw, -b.hh], [b.hw, -b.hh], [b.hw, b.hh], [-b.hw, b.hh]].forEach((p, i) => { const q = rmCorner(b, p[0], p[1]); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
    ctx.closePath();
  } else {
    ctx.beginPath();
    rmCurtainPts(o).forEach((p, i) => { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
    ctx.closePath();
  }
}

function rmLamps() { return rmThings.filter(o => o.type === 'lamp' && o.morph > 0.25); }

// ---------------------------------------------------------------------
//  A. 램프 → 그림자: 램프 반대쪽으로 길게 투영된 실루엣
//     가까울수록 길고 진하게, 램프의 세기·크기에 따라 달라짐
// ---------------------------------------------------------------------
function rmShadowSpec(l, e) {
  const b = rmEntBounds(e);
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  const sz = Math.max(b.x1 - b.x0, b.y1 - b.y0) / 2;
  const R = rmLampR(l) * rmSmooth(l.morph);
  const d = dist(cx, cy, l.x, l.y);
  const f = constrain(1 - d / R, 0, 1);
  if (f < 0.03) return null;
  const ux = d > 2 ? (cx - l.x) / d : 0, uy = d > 2 ? (cy - l.y) / d : 1;
  const len = sz * (0.25 + 1.2 * f);
  const weak = e.k === 't' && e.t.type === 'curtain' ? 0.35 : 1;   // 커튼은 옅은 그림자
  return {
    cx, cy, ang: Math.atan2(uy, ux),
    dx: ux * len, dy: uy * len,
    sx: 1 + 0.7 * f,
    alpha: 0.3 * f * (0.45 + 0.55 * l.i) * weak
  };
}

function rmDrawShadows() {
  const lamps = rmTopLamps(EX.Q.shadowLamps);   // ★ 품질: 그림자를 만드는 램프 수
  if (!lamps.length) return;
  const ents = rmEntities(), ctx = drawingContext;
  ctx.save();
  for (const l of lamps) {
    for (const e of ents) {
      const sp = rmShadowSpec(l, e);
      if (!sp) continue;
      ctx.save();
      ctx.translate(sp.cx + sp.dx, sp.cy + sp.dy);
      ctx.rotate(sp.ang);
      ctx.scale(sp.sx, 1);
      ctx.rotate(-sp.ang);
      ctx.translate(-sp.cx, -sp.cy);
      ctx.fillStyle = 'rgba(10,8,14,' + sp.alpha + ')';
      rmEntPath(ctx, e);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------
//  B. 램프 + 구름(쿠션) → 빛의 산란, 커튼 속 빗줄기의 반짝임, 거울의 번쩍임
// ---------------------------------------------------------------------
function rmLampLevel(l, x, y, reach) {
  const R = rmLampR(l) * rmSmooth(l.morph);
  const d = dist(x, y, l.x, l.y);
  return Math.pow(constrain(1 - Math.max(0, d - reach) / R, 0, 1), 1.5) * (0.4 + 0.6 * l.i);
}

function rmFxCloud(ctx, l, o, t) {
  const dm = rmCushionDims(o), R = rmLampR(l) * rmSmooth(l.morph);
  const d = dist(o.x, o.y, l.x, l.y);
  const lv = rmLampLevel(l, o.x, o.y, dm.w * 0.5) * rmSmooth(o.morph);
  if (lv < 0.03) return;
  const ux = d > 1 ? (o.x - l.x) / d : 0, uy = d > 1 ? (o.y - l.y) / d : 1;
  // 거리에 따라 색이 변함: 금빛 → 분홍 → 보랏빛
  let hue = 42 - 130 * constrain(d / R, 0, 1) + 10 * Math.sin(t * 0.8 + o.id);
  if (hue < 0) hue += 360;
  const hsla = (h, s, li, a) => 'hsla(' + Math.round(h) + ',' + s + '%,' + li + '%,' + a.toFixed(3) + ')';

  // 1) 구름 몸통이 빛을 머금음: 램프 쪽 가장자리에서 안으로 번짐
  ctx.save();
  rmCloudPath(ctx, o.x, o.y, dm.w, dm.h);
  ctx.clip();
  ctx.fillStyle = hsla(hue, 95, 88, 0.5 * lv);
  ctx.fillRect(o.x - dm.w, o.y - dm.h, dm.w * 2, dm.h * 2);
  const gx = o.x - ux * dm.w * 0.5, gy = o.y - uy * dm.h * 0.5;
  const g1 = ctx.createRadialGradient(gx, gy, 0, gx, gy, dm.w * 0.75);
  g1.addColorStop(0, hsla(hue, 100, 94, 0.85 * lv));
  g1.addColorStop(1, hsla(hue, 100, 94, 0));
  ctx.fillStyle = g1;
  ctx.fillRect(o.x - dm.w, o.y - dm.h, dm.w * 2, dm.h * 2);
  ctx.restore();

  // 2) 주변으로 번지는 후광 (구름이 클수록, 램프가 가까울수록 넓고 진함)
  const gr = dm.w * (0.75 + 0.5 * lv);
  const g2 = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, gr);
  g2.addColorStop(0, hsla(hue, 100, 72, 0.5 * lv));
  g2.addColorStop(1, hsla(hue, 100, 72, 0));
  ctx.save();
  ctx.fillStyle = g2;
  ctx.fillRect(o.x - gr, o.y - gr, gr * 2, gr * 2);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.5;
  ctx.fillRect(o.x - gr, o.y - gr, gr * 2, gr * 2);
  ctx.restore();

  // 3) 구름을 통과한 빛이 반대쪽으로 흩뿌리는 빛무늬
  const reach = Math.max(dm.w, dm.h) * 0.5;
  for (let k = 0; k < 7; k++) {
    const along = reach + dm.w * (0.15 + 0.26 * k);
    const lat = Math.sin(k * 2.3 + o.id) * dm.w * 0.3;
    const px = o.x + ux * along - uy * lat, py = o.y + uy * along + ux * lat;
    const rr = dm.w * 0.11 * (1.2 - 0.12 * k) * (0.7 + 0.6 * lv) * (1 + 0.1 * Math.sin(t * 2 + k));
    const a = 0.5 * lv * (1 - k / 7);
    const hk = (hue + k * 14) % 360;
    const g = ctx.createRadialGradient(px, py, 0, px, py, rr);
    g.addColorStop(0, hsla(hk, 100, 78, a));
    g.addColorStop(1, hsla(hk, 100, 78, 0));
    ctx.save();
    ctx.fillStyle = g;
    ctx.fillRect(px - rr, py - rr, rr * 2, rr * 2);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillRect(px - rr, py - rr, rr * 2, rr * 2);
    ctx.restore();
  }
}

// 커튼 속 빗방울이 램프 빛이 닿는 곳에서만 따뜻하게 반짝임
function rmFxRain(ctx, l, o, t) {
  const r = rmCurtainRect(o), R = rmLampR(l) * rmSmooth(l.morph);
  const lc = rmToLocal(o, l.x, l.y);                // 램프를 커튼의 축으로 옮겨 가장 가까운 점을 찾음
  const near = rmFromLocal(o, constrain(lc.x, -r.w / 2, r.w / 2), constrain(lc.y, 0, r.h));
  const lv = rmLampLevel(l, near.x, near.y, 0) * o.a * rmSmooth(o.morph);
  if (lv < 0.03) return;
  ctx.save();
  ctx.translate(o.x, o.y); ctx.rotate(o.rot || 0); ctx.translate(-o.x, -o.y);
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  ctx.translate(o.x, o.y); ctx.rotate(-(o.rot || 0)); ctx.translate(-o.x, -o.y);   // 클립은 남기고 좌표만 되돌림
  ctx.beginPath();
  ctx.arc(l.x, l.y, R * 0.95, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(o.x, o.y); ctx.rotate(o.rot || 0); ctx.translate(-o.x, -o.y);
  ctx.globalCompositeOperation = 'lighter';
  rmPaintRain(ctx, r.x, r.y, r.w, r.h, 1, o.id, t, 'rgba(255,226,160,' + Math.min(1, 1.2 * lv) + ')', 1.6);
  ctx.restore();
}

// 거울은 램프를 향한 쪽이 번쩍이고, 빛을 옆으로 꺾어 쏘아 보냄
function rmFxMirror(ctx, l, o, t) {
  const R = rmMirrorR(o), RL = rmLampR(l) * rmSmooth(l.morph);
  const d = dist(o.x, o.y, l.x, l.y);
  const lv = rmLampLevel(l, o.x, o.y, R) * rmSmooth(o.morph);
  if (lv < 0.04) return;
  const ux = d > 1 ? (o.x - l.x) / d : 0, uy = d > 1 ? (o.y - l.y) / d : 1;
  ctx.save();
  ctx.beginPath();
  ctx.arc(o.x, o.y, R, 0, Math.PI * 2);
  ctx.clip();
  const gx = o.x - ux * R * 0.45, gy = o.y - uy * R * 0.45;
  const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, R * 0.95);
  g.addColorStop(0, 'rgba(255,248,222,' + (0.9 * lv).toFixed(3) + ')');
  g.addColorStop(1, 'rgba(255,248,222,0)');
  ctx.fillStyle = g;
  ctx.fillRect(o.x - R, o.y - R, R * 2, R * 2);
  ctx.restore();
  // 꺾여 나가는 빛줄기: 램프와 거울의 위치가 바뀌면 방향이 바뀜
  const side = o.id % 2 ? 1 : -1;
  const vx = -uy * side, vy = ux * side, len = RL * 0.9 * lv + R;
  const wdt = R * 0.5;
  const bg = ctx.createLinearGradient(o.x, o.y, o.x + vx * len, o.y + vy * len);
  bg.addColorStop(0, 'rgba(255,240,200,' + (0.5 * lv).toFixed(3) + ')');
  bg.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(o.x - vy * wdt * 0.3, o.y + vx * wdt * 0.3);
  ctx.lineTo(o.x + vx * len - vy * wdt * 1.4, o.y + vy * len + vx * wdt * 1.4);
  ctx.lineTo(o.x + vx * len + vy * wdt * 1.4, o.y + vy * len - vx * wdt * 1.4);
  ctx.lineTo(o.x + vy * wdt * 0.3, o.y - vx * wdt * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function rmDrawLightFX() {
  const lamps = rmTopLamps(EX.Q.fxLamps);
  if (!lamps.length) return;
  const ctx = drawingContext, t = exT();
  ctx.save();
  for (const l of lamps) {
    for (const o of rmThings) {
      if (o.type === 'cushion') rmFxCloud(ctx, l, o, t);
      else if (o.type === 'curtain') rmFxRain(ctx, l, o, t);
      else if (o.type === 'mirror') rmFxMirror(ctx, l, o, t);
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------
//  C. 비(커튼) + 산(선반) → 폭포
//     커튼과 산 조각이 겹친 가로 구간마다, 능선에 닿은 비가 산의 면을 타고 흘러내림
// ---------------------------------------------------------------------
// 산 조각 윤곽(월드 점)이 세로선 x와 만나는 y 값들의 최소·최대
function rmPolyYs(pts, x) {
  let lo = 1e9, hi = -1e9;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[0] > x) !== (b[0] > x)) {
      const y = a[1] + (x - a[0]) / (b[0] - a[0]) * (b[1] - a[1]);
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
  }
  return lo > hi ? null : { top: lo, bot: hi };
}

// 커튼 c와 산 m이 만나는 폭포 줄기들
function rmWaterColumns(c, m) {
  const bc = rmBounds(c), bm = rmBounds(m);
  const x0 = Math.max(bc.cx - bc.hw, bm.cx - bm.hw), x1 = Math.min(bc.cx + bc.hw, bm.cx + bm.hw);
  if (x1 - x0 < 4) return [];
  const cp = rmCurtainPts(c), mp = rmMtPts(m), step = 7, cols = [];
  const n = Math.floor((x1 - x0) / step);
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * step + (rmRnd(i, c.id) - 0.5) * 2;
    const ys = rmPolyYs(mp, x), cy = rmPolyYs(cp, x);  // 산 윤곽과 (기울어진) 커튼 윤곽의 세로 구간
    if (!ys || !cy) continue;
    const y0 = Math.max(ys.top, cy.top), y1 = Math.min(ys.bot, cy.bot);
    if (y1 - y0 < 3) continue;
    cols.push({ i, x, top: ys.top, bot: ys.bot, y0, y1, splash: ys.top >= cy.top && ys.top <= cy.bot, drip: ys.bot < cy.bot });
  }
  return cols;
}

function rmDrawWaterfalls() {
  const cs = rmThings.filter(o => o.type === 'curtain'), ms = rmThings.filter(o => o.type === 'mountain');
  if (!cs.length || !ms.length) return;
  const ctx = drawingContext, t = exT();
  for (const c of cs) {
    for (const m of ms) {
      const cols = rmWaterColumns(c, m);
      if (!cols.length) continue;
      const a = c.a, w = rmSmooth(c.morph) * rmSmooth(m.morph);
      ctx.save();
      rmEntPath(ctx, { k: 't', t: m });
      ctx.clip();                                   // 물은 산의 면 위로만 흐름
      ctx.lineCap = 'round';
      for (const k of cols) {
        // 번지는 물길 → 흐르는 흰 줄기 → 푸른 가장자리
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(120,160,210,' + (0.22 * a * w).toFixed(3) + ')';
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(k.x, k.y0); ctx.lineTo(k.x, k.y1); ctx.stroke();
        ctx.setLineDash([11, 7]);
        ctx.lineDashOffset = -(t * 230 + k.i * 13);
        ctx.strokeStyle = 'rgba(240,248,255,' + (0.85 * a * w).toFixed(3) + ')';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(k.x, k.y0); ctx.lineTo(k.x, k.y1); ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(70,110,165,' + (0.4 * a * w).toFixed(3) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(k.x + 2.4, k.y0); ctx.lineTo(k.x + 2.4, k.y1); ctx.stroke();
      }
      ctx.restore();
      // 능선의 물보라와 산 아래로 떨어지는 물방울 (산 밖)
      ctx.save();
      ctx.lineWidth = 1;
      for (const k of cols) {
        if (k.splash && k.i % 2 === 0) {
          for (let s = 0; s < 3; s++) {
            const ph = (t * 3 + k.i * 0.4 + s / 3) % 1;
            ctx.strokeStyle = 'rgba(230,242,255,' + (0.6 * (1 - ph) * a * w).toFixed(3) + ')';
            ctx.beginPath();
            ctx.arc(k.x, k.top, 2 + ph * 7, Math.PI, Math.PI * 2);
            ctx.stroke();
          }
        }
        if (k.drip && k.i % 2 === 1) {
          const ph = (t * 1.6 + k.i * 0.37) % 1;
          ctx.fillStyle = 'rgba(190,215,245,' + (0.8 * (1 - ph) * a * w).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(k.x, k.bot + ph * rmUnit() * 0.5, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }
}

// ---------------------------------------------------------------------
//  D. 겹침 — 어떤 오브젝트든 겹치면 일반 규칙이 적용됨
//     · 겹친 부분의 색이 섞임 (색은 겹친 위치·크기에 따라 달라짐)
//     · 아래에 있는 것의 윤곽이 위의 것 속에서 점선으로 비쳐 보임
//     · 두 창이 겹치면 아래 창의 풍경이 반전되어 섞임 (difference)
// ---------------------------------------------------------------------
function rmOverlapInfo(a, b) {
  const ba = rmEntBounds(a), bb = rmEntBounds(b);
  const x0 = Math.max(ba.x0, bb.x0), y0 = Math.max(ba.y0, bb.y0);
  const x1 = Math.min(ba.x1, bb.x1), y1 = Math.min(ba.y1, bb.y1);
  if (x1 - x0 < 3 || y1 - y0 < 3) return null;
  const area = (x1 - x0) * (y1 - y0);
  const small = Math.min((ba.x1 - ba.x0) * (ba.y1 - ba.y0), (bb.x1 - bb.x0) * (bb.y1 - bb.y0));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return {
    x0, y0, x1, y1,
    hue: (cx / width * 320 + cy / height * 100 + 20) % 360,
    alpha: 0.22 + 0.3 * constrain(area / Math.max(1, small), 0, 1)
  };
}

function rmDrawOverlaps() {
  let ents = rmEntities();
  if (ents.length > EX.Q.overlapEnts) ents = ents.slice(-EX.Q.overlapEnts);   // ★ 품질: 겹침 검사 대상 수 (앞쪽 오브젝트 우선)
  if (ents.length < 2) return;
  const ctx = drawingContext, t = exT();
  for (let i = 0; i < ents.length; i++) {
    for (let j = i + 1; j < ents.length; j++) {
      const A = ents[i], B = ents[j];
      const ov = rmOverlapInfo(A, B);
      if (!ov) continue;
      ctx.save();
      rmEntPath(ctx, A); ctx.clip();
      rmEntPath(ctx, B); ctx.clip();
      if (A.k === 'p' && B.k === 'p') {
        ctx.globalCompositeOperation = 'difference';
        drawLandscape(ctx, A.p.img, A.p.x, A.p.y, A.p.pw(), A.p.ph(), 0.7, t, A.p.px, A.p.py);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = 'hsla(' + Math.round(ov.hue) + ',50%,68%,' + ov.alpha.toFixed(3) + ')';
      ctx.fillRect(ov.x0 - 1, ov.y0 - 1, ov.x1 - ov.x0 + 2, ov.y1 - ov.y0 + 2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = 'rgba(35,35,35,0.45)';
      ctx.lineWidth = 1;
      rmEntPath(ctx, A);
      ctx.stroke();
      ctx.restore();
    }
  }
}

// =====================================================================
//  ★ 추가 기능 4 — 모든 오브젝트에 같은 조작 규칙
//   이동(끌기) · 크기(모서리·휠) · 회전(모서리·Q/E·Shift+휠) · 앞뒤(▢▢·[ ]) · 복제(＋·D·더블클릭·오른쪽 클릭) · 삭제(✕·Delete)
//   램프·쿠션·산·거울·커튼·분리된 창 모두 같음. 핸들은 오브젝트에 마우스를 올렸을 때만 나타남.
//   어디에도 끼워지지 않음 (원본의 '창 판을 원래 창틀에 돌려놓기'만 예외)
// =====================================================================
function rmAabb(b) {
  const c = Math.abs(Math.cos(b.rot)), s = Math.abs(Math.sin(b.rot));
  return { cx: b.cx, cy: b.cy, hw: b.hw * c + b.hh * s, hh: b.hw * s + b.hh * c };
}

// 오브젝트 로컬 좌표 (lx, ly) → 월드 좌표
function rmCorner(b, lx, ly) {
  const c = Math.cos(b.rot), s = Math.sin(b.rot);
  return { x: b.cx + lx * c - ly * s, y: b.cy + lx * s + ly * c };
}

function rmInBox(b, mx, my, pad) {
  const dx = mx - b.cx, dy = my - b.cy, c = Math.cos(b.rot), s = Math.sin(b.rot);
  const lx = dx * c + dy * s, ly = -dx * s + dy * c;
  return Math.abs(lx) <= b.hw + pad && Math.abs(ly) <= b.hh + pad;
}

// 방향 있는 상자: 중심, 절반 크기, 회전각
function rmBox(o) {
  const U = rmUnit(), rot = o.rot || 0;
  if (o.type === 'lamp') { const k = U * o.s; return { cx: o.x, cy: o.y - 0.55 * k, hw: 0.62 * k, hh: 0.95 * k, rot: 0 }; }
  if (o.type === 'mirror') { const R = rmMirrorR(o); return { cx: o.x, cy: o.y, hw: R, hh: R, rot }; }
  if (o.type === 'portal') { const g = U * o.s * lerp(o.k0 || 0.5, 1, rmSmooth(o.morph)); return { cx: o.x, cy: o.y, hw: 2.0 * g, hh: 3.7 * g, rot }; }  // ★ 새 개구부
  if (o.type === 'sky') { const r = rmSkyRect(o); return { cx: o.x, cy: o.y, hw: r.w / 2, hh: r.h / 2, rot }; }                                            // ★ 하늘 조각
  if (o.type === 'curtain') {
    const r = rmCurtainRect(o), c = Math.cos(rot), s = Math.sin(rot);
    return { cx: o.x - s * r.h / 2, cy: o.y + c * r.h / 2, hw: r.w / 2, hh: r.h / 2, rot };
  }
  if (o.type === 'mountain') {
    const g = U * o.s * lerp(0.6, 1, rmSmooth(o.morph));
    return { cx: o.x, cy: o.y, hw: o.hw * g, hh: o.hh * g, rot };
  }
  const d = rmCushionDims(o);
  return { cx: o.x, cy: o.y, hw: d.w * 0.5, hh: d.h * 0.5, rot };
}

function rmPieceBox(p) { return { cx: p.x + p.pw() / 2, cy: p.y + p.ph() / 2, hw: p.pw() / 2, hh: p.ph() / 2, rot: p.rot || 0 }; }
function rmBoxOf(o) { return o.kind === 'thing' ? rmBox(o.t) : rmPieceBox(o.p); }
function rmEntBox(e) { return e.k === 'p' ? rmPieceBox(e.p) : rmBox(e.t); }
function rmPieceHit(p, mx, my, pad) { return rmInBox(rmPieceBox(p), mx, my, pad); }

function rmPivot(o) {
  if (o.kind === 'thing') return { x: o.t.x, y: o.t.y };      // 커튼은 레일, 램프는 불빛 중심
  const b = rmPieceBox(o.p);
  return { x: b.cx, y: b.cy };
}
function rmRotOf(o) { return (o.kind === 'thing' ? o.t.rot : o.p.rot) || 0; }
function rmSetRot(o, a) { if (o.kind === 'thing') o.t.rot = a; else o.p.rot = a; }

// 커튼 레일을 원점으로 한 좌표 ↔ 월드 좌표
function rmToLocal(t, mx, my) {
  const dx = mx - t.x, dy = my - t.y, rot = t.rot || 0, c = Math.cos(rot), s = Math.sin(rot);
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}
function rmFromLocal(t, lx, ly) {
  const rot = t.rot || 0, c = Math.cos(rot), s = Math.sin(rot);
  return { x: t.x + lx * c - ly * s, y: t.y + lx * s + ly * c };
}
function rmCurtainPts(o) {
  const r = rmCurtainRect(o);
  return [[-r.w / 2, 0], [r.w / 2, 0], [r.w / 2, r.h], [-r.w / 2, r.h]].map(p => { const q = rmFromLocal(o, p[0], p[1]); return [q.x, q.y]; });
}

// ---------------------------------------------------------------------
//  앞뒤 순서: 클릭하면 맨 앞으로 → (이미 맨 앞이면) 맨 뒤로 → 다시 맨 앞으로
//  뒤쪽 층의 오브젝트는 분리된 창 조각보다도 뒤에 놓임. [ ] 키는 한 단계씩.
// ---------------------------------------------------------------------
function rmCycleLayer(o) {
  if (o.kind === 'piece') {
    const p = o.p, top = stack[stack.length - 1] === p;
    stack = stack.filter(q => q !== p);
    if (top) stack.unshift(p); else stack.push(p);
    return;
  }
  const t = o.t;
  if (t.back) {
    t.back = false;
    rmThings = rmThings.filter(q => q !== t);
    rmThings.push(t);
  } else {
    const fronts = rmThings.filter(q => !q.back);
    const top = fronts[fronts.length - 1] === t;
    rmThings = rmThings.filter(q => q !== t);
    if (top) { t.back = true; rmThings.unshift(t); } else rmThings.push(t);
  }
}

function rmStepLayer(o, dir) {
  if (o.kind === 'piece') {
    const i = stack.indexOf(o.p), j = i + dir;
    if (i >= 0 && j >= 0 && j < stack.length) { const q = stack[j]; stack[j] = o.p; stack[i] = q; }
    return;
  }
  const t = o.t;
  let i = rmThings.indexOf(t);
  for (let j = i + dir; j >= 0 && j < rmThings.length; j += dir) {
    if (!!rmThings[j].back === !!t.back) { const q = rmThings[j]; rmThings[j] = t; rmThings[i] = q; return; }
  }
}

// ---------------------------------------------------------------------
//  삭제 · 복제하면서 바로 집기
// ---------------------------------------------------------------------
function rmDeleteObj(o) {
  if (o.kind === 'thing') rmDeleteThing(o.t);
  else rmDeletePiece(o.p);
}

// 복제본은 지우면 사라지고, 원본 창 판은 원래 창틀로 돌아감 (문이 닫혀 있고 자리가 비어 있을 때)
function rmDeletePiece(p) {
  if (p.dup) {
    panels = panels.filter(q => q !== p);
    stack = stack.filter(q => q !== p);
    if (drag && drag.p === p) drag = null;
    return;
  }
  if (!doorClosed() || holeOccupied(p.home, p)) return;
  p.state = 'snapping';
  p.snapT = 0;
  p.sx = p.x; p.sy = p.y;
  p.sc0 = p.sc;
  p.rot0 = Math.atan2(Math.sin(p.rot || 0), Math.cos(p.rot || 0));
  p.vx = p.vy = 0;
  p.thrown = false;
}

// ＋: 복제본을 만들어 바로 쥐고 끌고 감
function rmDupAndGrab(o) {
  const c = rmDuplicate(o);
  if (!c) return;
  if (c.kind === 'thing') {
    rmStartThingDrag(c.t);
    drag.moved = true;
  } else {
    stack = stack.filter(q => q !== c.p);
    stack.push(c.p);
    drag = freeDrag(c.p, true);
  }
}

// =====================================================================
//  ★ 추가 기능 5 — 환경의 변환
//   (A) 풍경 → 벽지: 하늘 조각 · 비 커튼 · 산 조각이 '번짐' 핸들로 벽 전체로 퍼짐
//   (B) 문 → 새 개구부: 복도 끝의 문을 끌어내 어느 벽에든 놓으면 다른 환경이 보이는 열린 문
//   (C) 모서리 프로젝션 미리보기: C 키 / 아이콘 — 두 벽면이 하나의 방으로 이어짐
//   (D) 설명 없이 발견: 커서·호버 움직임·고요한 힌트
//   만든 사람은 재료와 변환의 규칙을 정하고, 그걸로 무엇을 어떻게 놓을지는 참여자가 정합니다.
// =====================================================================

const RM_SKY = [[226, 238], [55, 82], [236, 244], [222, 236]];     // 하늘 색 (makeMountain과 같은 값)
// 새 개구부가 보여 주는 환경: 풍경 번호 {h, v}, 또는 검은 허공
const RM_ENVS = [{ h: 0, v: 2 }, { h: 1, v: 1 }, { h: 0, v: 3 }, { h: 1, v: 0 }, { h: 1, v: 2 }, { h: 1, v: 3 }, { void: true }];
const RM_CORNER_K = 0.8;                                           // 모서리 쪽 벽이 멀어 보이는 정도

function rmWallMax() { return Math.max(width, height) * 1.4 / rmUnit(); }

// ---------------------------------------------------------------------
//  하늘 조각: 열린 산 창의 하늘을 끌어내면 생기는 카드. 늘리면 벽 크기의 배경이 됨
// ---------------------------------------------------------------------
function rmSkyRect(o) {
  const U = rmUnit(), m = rmSmooth(o.morph), s = o.s || 1;
  return { w: lerp(o.fw, o.w, m) * U * s, h: lerp(o.fh, o.h, m) * U * s };
}

// 열린 산 창에서 능선 위쪽(하늘) — 태양·구름·달이 아닌 빈 하늘
function rmSkyHit(mx, my) {
  if (!doorClosed() || holeDir[0] > 3) return false;
  if (!rmHoleRevealed(0, mx, my)) return false;
  const im = rmHoleImage(), v = holeDir[0];
  const fx = (mx - im.x) / im.w, yf = (my - im.y) / im.h;
  if (fx < 0 || fx > 1 || yf < 0) return false;
  if (v === 3) return yf < 0.55;
  return yf < rmRidgeY(v, 0, fx);
}

function rmPaintSky(ctx, v, x, y, w, h, t) {
  const c = RM_SKY[v] || RM_SKY[0], U = rmUnit();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  const top = v === 1 ? c[0] : c[0] - 24;           // 낮의 하늘은 위가 조금 더 짙어 벽에서도 읽힘
  g.addColorStop(0, 'rgb(' + top + ',' + top + ',' + top + ')');
  g.addColorStop(1, 'rgb(' + c[1] + ',' + c[1] + ',' + c[1] + ')');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  if (v === 1) {                                  // 밤: 반짝이는 별
    const n = Math.min(160, Math.floor(w * h / 5000));
    for (let i = 0; i < n; i++) {
      const tw = 0.5 + 0.5 * Math.sin(t * 1.3 + i * 1.7);
      ctx.fillStyle = 'rgba(240,240,240,' + (0.25 + 0.5 * tw) + ')';
      ctx.fillRect(x + rmRnd(i, 7) * w, y + rmRnd(i, 13) * h, 1.6, 1.6);
    }
  } else if (v !== 3) {                           // 낮·안개: 천천히 흐르는 구름
    const n = constrain(Math.floor(w / (U * 5)), 1, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < n; i++) {
      const cw = U * (3 + 3 * rmRnd(i, 3)), span = w + cw * 2;
      const cx = x + ((rmRnd(i, 5) * span + t * 9 * (0.5 + rmRnd(i, 11))) % span) - cw;
      rmCloudPath(ctx, cx, y + h * (0.12 + 0.5 * rmRnd(i, 9)), cw, cw * 0.38);
      ctx.fill();
    }
  } else {                                        // 수평선: 낮게 깔린 빛
    ctx.fillStyle = 'rgba(246,246,246,0.7)';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h * 0.9, Math.min(w, h) * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function rmDrawSky(o) {
  if (rmCardIsWall(o)) return;                    // 벽 크기가 되면 벽지 층에서 그려짐
  const ctx = drawingContext, b = rmBox(o), s2 = rmShadow(o), t = exT();
  ctx.save();
  ctx.translate(b.cx, b.cy);
  ctx.rotate(b.rot);
  ctx.fillStyle = 'rgba(0,0,0,0.11)';
  ctx.fillRect(-b.hw + s2.dx, -b.hh + s2.dy, b.hw * 2, b.hh * 2);
  ctx.globalAlpha = o.a;
  rmPaintSky(ctx, o.v, -b.hw, -b.hh, b.hw * 2, b.hh * 2, t);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgb(35,35,35)';
  ctx.lineWidth = 1.25;
  ctx.strokeRect(-b.hw, -b.hh, b.hw * 2, b.hh * 2);
  ctx.restore();
}

// 하늘 카드가 화면 절반 이상을 덮으면 '벽'이 됨: 문보다 뒤에, 가장자리가 번지는 배경
function rmCardIsWall(o) {
  if (o.type !== 'sky' || o.morph < 1) return false;
  const a = rmAabb(rmBox(o));
  return (a.hw * 2) * (a.hh * 2) >= 0.5 * width * height;
}

// ---------------------------------------------------------------------
//  벽지: 번짐(wp) 만큼 오브젝트의 질감이 벽으로 퍼짐. 가장자리는 배경으로 번져 사라짐
// ---------------------------------------------------------------------
function rmWallRect(o) {
  const a = rmAabb(rmBox(o)), e = rmSmooth(constrain(o.wp || 0, 0, 1));
  const pad = rmUnit() * 0.6 * (1 - e);
  const x0 = lerp(a.cx - a.hw - pad, -30, e), x1 = lerp(a.cx + a.hw + pad, width + 30, e);
  const y0 = lerp(a.cy - a.hh - pad, -30, e), y1 = lerp(a.cy + a.hh + pad, height + 30, e);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function rmPaintRidges(ctx, o, R) {
  const tone = o.tone;
  const layers = [[Math.round(lerp(tone, 255, 0.45)), 0.62, 0.3, 1], [tone, 0.8, 0.26, 2]];
  for (const [c, base, amp, k] of layers) {
    ctx.fillStyle = 'rgb(' + c + ',' + c + ',' + c + ')';
    ctx.beginPath();
    ctx.moveTo(R.x, R.y + R.h);
    for (let x = 0; x <= R.w + 6; x += 6) {
      const s = Math.sin(x * 0.011 * k + o.id) * 0.5 + Math.sin(x * 0.027 + k * 3 + o.id * 1.7) * 0.3 + Math.sin(x * 0.0049 + k) * 0.4;
      const n = constrain(0.5 + s / 2.4, 0, 1);
      ctx.lineTo(R.x + x, R.y + R.h * (base - amp * n));
    }
    ctx.lineTo(R.x + R.w + 6, R.y + R.h);
    ctx.closePath();
    ctx.fill();
  }
}

function rmFeather(w, R, f, bb) {
  if (f < 1) return;
  bb = bb || { x: 0, y: 0, w: width, h: height };
  w.save();
  w.globalCompositeOperation = 'destination-in';
  const fx = Math.min(0.5, f / Math.max(1, R.w)), fy = Math.min(0.5, f / Math.max(1, R.h));
  let g = w.createLinearGradient(R.x, 0, R.x + R.w, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(fx, 'rgba(0,0,0,1)');
  g.addColorStop(1 - fx, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  w.fillStyle = g;
  w.fillRect(bb.x, bb.y, bb.w, bb.h);
  g = w.createLinearGradient(0, R.y, 0, R.y + R.h);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(fy, 'rgba(0,0,0,1)');
  g.addColorStop(1 - fy, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  w.fillStyle = g;
  w.fillRect(bb.x, bb.y, bb.w, bb.h);
  w.restore();
}

// 문·판보다 뒤에 깔리는 벽지 층 (카메라 안쪽, 복도보다 먼저)
function rmDrawWalls(t) {
  let list = [];
  for (const o of rmThings) {
    if (o.type !== 'sky' && o.type !== 'curtain' && o.type !== 'mountain') continue;
    if ((o.wp || 0) > 0.02 || rmCardIsWall(o)) list.push(o);
  }
  if (!list.length) return;
  if (list.length > 6) list = list.slice(-6);
  if (!rmWallCv) rmWallCv = document.createElement('canvas');
  const d = ((typeof pixelDensity === 'function' ? pixelDensity() : 1) || 1) * EX.Q.wallScale;   // ★ 벽지 버퍼 해상도 (품질)
  if (rmWallCv.width !== Math.round(width * d) || rmWallCv.height !== Math.round(height * d)) {
    rmWallCv.width = Math.round(width * d); rmWallCv.height = Math.round(height * d);
  }
  // ★ 성능: 벽지 겹들을 합친 결과(rmWallComp)를 캐시. 입력이 그대로이고 애니메이션 갱신 주기(wallHz)가 안 됐으면 한 번의 복사만 함
  if (!rmWallComp) rmWallComp = document.createElement('canvas');
  if (rmWallComp.width !== rmWallCv.width || rmWallComp.height !== rmWallCv.height) { rmWallComp.width = rmWallCv.width; rmWallComp.height = rmWallCv.height; rmWallKey = ''; }
  let key = d.toFixed(3);
  for (const o of list) key += '|' + [o.id, o.type, o.x, o.y, o.w, o.h, o.wp, o.a, o.rot, o.s, o.v].map(v => (typeof v === 'number' ? v.toFixed(1) : v)).join(',');
  const animated = list.some(o => o.type !== 'mountain');
  const nowMs = performance.now();
  const ctx = drawingContext;
  if (key === rmWallKey && !(animated && nowMs - rmWallAt >= 1000 / EX.Q.wallHz)) { ctx.drawImage(rmWallComp, 0, 0, width, height); return; }
  rmWallKey = key; rmWallAt = nowMs;
  const w = rmWallCv.getContext('2d'), cc = rmWallComp.getContext('2d');
  cc.setTransform(1, 0, 0, 1, 0, 0); cc.clearRect(0, 0, rmWallComp.width, rmWallComp.height);
  const layer = (paint, R, f, alpha) => {
    // ★ 성능: 벽지 한 겹이 차지하는 영역만 지우고·깃털 처리하고·복사 (예전에는 매번 화면 전체)
    const bx = Math.max(0, Math.floor(R.x - 2)), by = Math.max(0, Math.floor(R.y - 2));
    const bb = { x: bx, y: by, w: Math.min(width, Math.ceil(R.x + R.w + 2)) - bx, h: Math.min(height, Math.ceil(R.y + R.h + 2)) - by };
    if (bb.w <= 0 || bb.h <= 0) return;
    w.setTransform(d, 0, 0, d, 0, 0);
    w.clearRect(bb.x, bb.y, bb.w, bb.h);
    w.save();
    w.beginPath(); w.rect(R.x, R.y, R.w, R.h); w.clip();
    paint(w);
    w.restore();
    rmFeather(w, R, f, bb);
    cc.save();
    cc.setTransform(1, 0, 0, 1, 0, 0);
    cc.globalAlpha = constrain(alpha, 0, 1);
    cc.drawImage(rmWallCv, bb.x * d, bb.y * d, bb.w * d, bb.h * d, bb.x * d, bb.y * d, bb.w * d, bb.h * d);
    cc.restore();
  };
  for (const o of list) {
    const wp = o.wp || 0;
    if (wp > 0.02) {
      const R = rmWallRect(o), e = rmSmooth(constrain(wp, 0, 1));
      const f = 0.28 * Math.min(R.w, R.h) * (1 - e) + 1;
      const al = constrain(wp * 6, 0, 1) * (o.type === 'sky' ? o.a : 0.9);
      if (o.type === 'sky') layer(c => rmPaintSky(c, o.v, R.x, R.y, R.w, R.h, t), R, f, al);
      else if (o.type === 'curtain') layer(c => {
        c.fillStyle = 'rgba(140,156,180,' + (0.14 * o.a) + ')';
        c.fillRect(R.x, R.y, R.w, R.h);
        rmPaintRain(c, R.x, R.y, R.w, R.h, o.a, o.id, t);
      }, R, f, al);
      else layer(c => rmPaintRidges(c, o, R), R, f, al);
    }
    if (rmCardIsWall(o)) {                          // 벽 크기로 늘린 하늘 카드 자체
      const b = rmBox(o), A = rmAabb(b);
      const R = { x: A.cx - A.hw, y: A.cy - A.hh, w: A.hw * 2, h: A.hh * 2 };
      layer(c => {
        c.translate(b.cx, b.cy); c.rotate(b.rot);
        rmPaintSky(c, o.v, -b.hw, -b.hh, b.hw * 2, b.hh * 2, t);
      }, R, 0.06 * Math.min(R.w, R.h), o.a);
    }
  }
  ctx.drawImage(rmWallComp, 0, 0, width, height);
}

// 벽 크기가 된 하늘 카드는 가장 낮은 우선순위로만 잡힘 (문·창·다른 오브젝트가 먼저)
function rmWallCardAt(mx, my) {
  for (let i = rmThings.length - 1; i >= 0; i--) {
    const o = rmThings[i];
    if (rmCardIsWall(o) && rmInBox(rmBox(o), mx, my, 0)) return o;
  }
  return null;
}

// 모든 오브젝트의 핸들 + '번짐' 핸들 (하늘·커튼·산). 화면 밖으로 나간 핸들은 화면 안쪽 가장자리로 모임
function rmHandles(o) {
  const H = rmHandlesRaw(o);
  if (o.kind === 'thing' && (o.t.type === 'sky' || o.t.type === 'curtain' || o.t.type === 'mountain')) {
    const b = rmBoxOf(o);
    H.wall = rmCorner(b, 0, -b.hh - 13);
  }
  for (const k in H) {
    H[k] = { x: constrain(H[k].x, 8, width - 8), y: constrain(H[k].y, 8, height - 8) };
  }
  return H;
}

// ---------------------------------------------------------------------
//  문 → 새 개구부: 복도 끝의 문을 끌어내면 어느 벽에든 놓을 수 있는 열린 문이 됨
// ---------------------------------------------------------------------
function rmPullDoor() {
  if (rmThings.length >= RM_MAX) return;
  const { d } = corridorGeom();
  const U = rmUnit(), sF = 0.8;
  const o = {
    id: rmNextId++, type: 'portal', x: d.x + d.w / 2, y: d.y + d.h / 2, i: 0.75, morph: 0, origin: null, fromW: 0,
    rot: 0, back: false, s: sF, k0: constrain(d.h / (7.4 * U * sF), 0.1, 0.9),
    env: (level + rmPortalSeq++) % RM_ENVS.length, envPrev: 0, envT: 1
  };
  rmThings.push(o);
  drag = { type: 'thing', t: o, gx: mouseX - o.x, gy: mouseY - o.y, sx: mouseX, sy: mouseY, moved: true, decay: true };
  hasInteracted = true;
}

function rmCycleEnv(o) {
  o.envPrev = o.env;
  o.env = (o.env + 1) % RM_ENVS.length;
  o.envT = 0;
}

function rmPaintEnv(ctx, e, x, y, w, h, t, px, py) {
  if (e.void) {                                    // 검은 허공: 천천히 떠다니는 점
    ctx.fillStyle = 'rgb(14,14,14)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(235,235,235,0.55)';
    for (let i = 0; i < 36; i++) {
      const X = x + (((rmRnd(i, 3) * w + t * 5 * (0.4 + rmRnd(i, 4)) + px * (0.6 + rmRnd(i, 6))) % w) + w) % w;
      const Y = y + (((rmRnd(i, 5) * h - t * 4 * (0.4 + rmRnd(i, 8)) + py * (0.6 + rmRnd(i, 6))) % h) + h) % h;
      ctx.fillRect(X, Y, 1.6, 1.6);
    }
    return;
  }
  const img = landG[e.h] && landG[e.h][e.v];
  if (!img) return;
  const k = (img.elt && img.elt.width && img.width) ? img.elt.width / img.width : 1;
  const ew = (img.width || 1) * k, eh = (img.height || 1) * k;
  const da = w / h, ia = ew / eh;
  let sw, sh;
  if (da < ia) { sh = eh * 0.88; sw = sh * da; } else { sw = ew * 0.88; sh = sw / da; }
  const sx = constrain((ew - sw) / 2 - px / w * sw, 0, ew - sw), sy = constrain((eh - sh) / 2 - py / h * sh, 0, eh - sh);
  ctx.drawImage(img.elt, sx, sy, sw, sh, x, y, w, h);
  const wt = WEATHER[e.h][e.v];
  if (wt === 'rain') rmPaintRain(ctx, x, y, w, h, 1, 5, t, 'rgba(235,235,235,0.32)', 1);
  if (wt === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const n = Math.floor(Math.min(rainSeeds.length, Math.floor(w * h / 900)) * EX.Q.rain);
    for (let i = 0; i < n; i++) {
      const [a, b, c] = rainSeeds[i];
      ctx.fillRect(x + a * w + Math.sin(t * 0.8 + i) * 5, y + (b * h + t * 30 * (0.5 + c)) % h, 1.5 + c * 1.5, 1.5 + c * 1.5);
    }
  }
}

function rmDrawPortal(o) {
  const ctx = drawingContext, b = rmBox(o), t = exT(), s2 = rmShadow(o);
  const N = RM_ENVS.length;
  // 시선(마우스)과 반대로 안쪽 풍경이 밀림: 벽 너머의 깊이
  const px = -constrain((mouseX - b.cx) / (width / 2), -1, 1) * b.hw * 0.14;
  const py = -constrain((mouseY - b.cy) / (height / 2), -1, 1) * b.hh * 0.1;
  const paint = off => {
    ctx.save();
    ctx.translate(b.cx, b.cy);
    ctx.rotate(b.rot);
    ctx.beginPath();
    ctx.rect(-b.hw, -b.hh, b.hw * 2, b.hh * 2);
    ctx.clip();
    if (o.envT < 1) {                              // 환경이 바뀔 때의 부드러운 전환
      rmPaintEnv(ctx, RM_ENVS[(o.envPrev + off) % N], -b.hw, -b.hh, b.hw * 2, b.hh * 2, t, px, py);
      ctx.globalAlpha = rmSmooth(o.envT);
    }
    rmPaintEnv(ctx, RM_ENVS[(o.env + off) % N], -b.hw, -b.hh, b.hw * 2, b.hh * 2, t, px, py);
    ctx.restore();
  };
  ctx.save();
  ctx.translate(b.cx, b.cy);
  ctx.rotate(b.rot);
  ctx.fillStyle = 'rgba(0,0,0,0.11)';
  ctx.fillRect(-b.hw + s2.dx, -b.hh + s2.dy, b.hw * 2, b.hh * 2);
  ctx.restore();
  // 모서리를 가로지르면 두 벽이 서로 다른 환경을 보여 줌 (코너 미리보기 중에만)
  const cx = width / 2, a = rmAabb(b);
  if (rmCornerMode > 0 && !gallery && !descend && a.cx - a.hw < cx - 2 && a.cx + a.hw > cx + 2) {
    ctx.save(); ctx.beginPath(); ctx.rect(-10000, -10000, 10000 + cx, 20000); ctx.clip(); paint(0); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(cx, -10000, 20000, 20000); ctx.clip(); paint(1); ctx.restore();
  } else {
    paint(0);
  }
  ctx.save();
  ctx.translate(b.cx, b.cy);
  ctx.rotate(b.rot);
  // 안쪽의 그늘: 벽 두께가 느껴지도록 위·왼쪽이 어두움
  let g = ctx.createLinearGradient(0, -b.hh, 0, -b.hh + b.hh * 0.35);
  g.addColorStop(0, 'rgba(0,0,0,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-b.hw, -b.hh, b.hw * 2, b.hh * 0.35);
  g = ctx.createLinearGradient(-b.hw, 0, -b.hw + b.hw * 0.3, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.2)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-b.hw, -b.hh, b.hw * 0.3, b.hh * 2);
  ctx.strokeStyle = 'rgb(35,35,35)';
  ctx.lineWidth = 1.25;
  ctx.strokeRect(-b.hw, -b.hh, b.hw * 2, b.hh * 2);
  ctx.strokeStyle = 'rgba(35,35,35,0.3)';                  // 문틀 안쪽 선 (원래 문틀과 같은 어휘)
  const m = Math.max(3, b.hw * 0.06);
  ctx.strokeRect(-b.hw + m, -b.hh + m, b.hw * 2 - 2 * m, b.hh * 2 - 2 * m);
  ctx.restore();
}

// ---------------------------------------------------------------------
//  모서리 프로젝션 미리보기: 0 끔 · 1 두 벽(평면) · 2 모서리(원근)
//  하나의 연속된 방을 가운데 선(모서리)에서 두 벽으로 나눠 보여 줌. 경계는 어떤 제약도 아님.
// ---------------------------------------------------------------------
function rmCanRemap() {
  try {
    const v = window.mouseX;
    const probe = (typeof v === 'number' ? v : 0) + 0.5;
    window.mouseX = probe;
    const ok = window.mouseX === probe;
    window.mouseX = v;
    return ok && typeof winMouseX === 'number';
  } catch (e) { return false; }
}

function rmCycleCorner() {
  if (!EX.fluid) return;   // ★ 전시 출력에서는 가상 코너 원근 효과를 쓰지 않음 (실제 벽이 꺾여 있음)
  rmCornerMode = (rmCornerMode + 1) % 3;
  if (rmCornerMode === 2 && !rmCanRemap()) rmCornerMode = 0;   // 입력 보정이 안 되는 환경: 평면 미리보기까지만
  hasInteracted = true;
}

function rmWarpS(x) {
  const cx = width / 2;
  return 1 - (1 - RM_CORNER_K) * (1 - Math.min(1, Math.abs(x - cx) / cx));
}
function rmWarpActive() { return rmCornerMode === 2 && !gallery && !descend && cam.s === 1; }
function rmUnwarp(x, y) { return { x, y: height / 2 + (y - height / 2) / rmWarpS(x) }; }

// 원근 미리보기에서는 화면 속 마우스 위치를 방 좌표로 되돌려, 보이는 그대로 조작됨
function rmRemapMouse() {
  if (EX.remapMouse()) return;   // ★ 전시: 장면 영역 기준 좌표 변환
  if (!rmWarpActive() || typeof winMouseX !== 'number') return;
  const r = rmRawPt();
  const p = rmUnwarp(r.x, r.y);
  window.mouseX = p.x;
  window.mouseY = p.y;
}
// 아이콘은 워프 되지 않으므로 화면 좌표 그대로
function rmIconPt(mx, my) {
  if (rmWarpActive() && typeof winMouseX === 'number') return rmRawPt();
  return { x: mx, y: my };
}

function rmCornerPos() { return { x: width - 34 - 88, y: 34 }; }

function rmDrawCornerIcon() {
  if (iconAlpha <= 0) return;
  const { x, y } = rmCornerPos();
  push();
  const c = color(70, 255 * iconAlpha);
  stroke(c);
  strokeWeight(1.6);
  noFill();
  line(x, y - 9, x, y + 9);                         // 모서리
  line(x - 10, y - 6, x, y - 9); line(x - 10, y + 6, x, y + 9); line(x - 10, y - 6, x - 10, y + 6);
  line(x + 10, y - 6, x, y - 9); line(x + 10, y + 6, x, y + 9); line(x + 10, y - 6, x + 10, y + 6);
  if (rmCornerMode > 0) {
    noStroke();
    fill(70, 70 * iconAlpha);
    triangle(x - 10, y - 6, x, y - 9, x, y + 9);
    if (rmCornerMode === 1) triangle(x - 10, y - 6, x, y + 9, x - 10, y + 6);
  }
  pop();
}

// 평면 미리보기: 가운데 모서리 선과 양쪽 벽의 은은한 음영
function rmDrawSeam() {
  if (rmCornerMode !== 1 || gallery || descend || cam.s !== 1) return;
  const ctx = drawingContext, cx = width / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.02)';
  ctx.fillRect(0, 0, cx, height);
  let g = ctx.createLinearGradient(cx - 46, 0, cx, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - 46, 0, 46, height);
  g = ctx.createLinearGradient(cx, 0, cx + 46, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.04)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx, 0, 46, height);
  ctx.strokeStyle = 'rgba(35,35,35,0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, 0); ctx.lineTo(cx, height);
  ctx.stroke();
  ctx.restore();
}

// 모서리를 가로지르는 오브젝트: 모서리에서 꺾여 접힌 듯 보이는 주름과 음영 (옵션 효과)
function rmDrawCornerFx() {
  if (!rmCornerMode || gallery || descend) return;
  const cx = width / 2, ctx = drawingContext;
  for (const e of rmEntities()) {
    const a = rmEntBounds(e);
    if (a.x0 > cx - 1 || a.x1 < cx + 1) continue;
    ctx.save();
    rmEntPath(ctx, e);
    ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.07)';
    ctx.fillRect(a.x0 - 2, a.y0 - 2, cx - a.x0 + 2, a.y1 - a.y0 + 4);
    ctx.strokeStyle = 'rgba(20,20,20,0.5)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(cx, a.y0 - 2); ctx.lineTo(cx, a.y1 + 2);
    ctx.stroke();
    ctx.restore();
  }
}

// 창 조각이 모서리를 가로지르면 두 벽이 서로 다른 장면을 보여 줌 (코너 미리보기 중에만)
function rmDrawPiece(p, ctx, t) {
  if (rmCornerMode > 0 && p.state === 'free' && !p.framed && !gallery && !descend) {
    const a = rmAabb(rmPieceBox(p)), cx = width / 2;
    if (a.cx - a.hw < cx - 2 && a.cx + a.hw > cx + 2) {
      const img0 = p.img;
      ctx.save(); ctx.beginPath(); ctx.rect(cx, -10000, 20000, 20000); ctx.clip();
      p.img = { h: img0.h, v: (img0.v + 1) % 4 };
      p.drawFree(ctx, t);
      p.img = img0;
      ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(-10000, -10000, 10000 + cx, 20000); ctx.clip();
      p.drawFree(ctx, t);
      ctx.restore();
      return;
    }
  }
  p.drawFree(ctx, t);
}

// 원근 미리보기: 완성된 장면을 두 벽으로 나눠 가운데 모서리로 멀어지게 기울임 (PNG 저장은 평면 그대로)
function rmCornerWarp() {
  if (!rmWarpActive()) return;
  const ctx = drawingContext, cv = ctx.canvas;
  if (!cv || !cv.width) return;
  const d = cv.width / width, cx = width / 2, K = RM_CORNER_K;
  if (!rmSnapCv) rmSnapCv = document.createElement('canvas');
  if (rmSnapCv.width !== cv.width || rmSnapCv.height !== cv.height) { rmSnapCv.width = cv.width; rmSnapCv.height = cv.height; }
  const sc = rmSnapCv.getContext('2d');
  sc.setTransform(1, 0, 0, 1, 0, 0);
  sc.clearRect(0, 0, cv.width, cv.height);
  sc.drawImage(cv, 0, 0);
  ctx.save();
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.fillStyle = 'rgb(240,240,240)';
  ctx.fillRect(0, 0, width, height);
  const dy0 = height * (1 - K) / 2;
  ctx.fillStyle = 'rgb(231,231,231)';                      // 천장
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(width, 0); ctx.lineTo(cx, dy0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgb(222,222,222)';                      // 바닥
  ctx.beginPath(); ctx.moveTo(0, height); ctx.lineTo(width, height); ctx.lineTo(cx, height - dy0); ctx.closePath(); ctx.fill();
  const N = 90, sw = cx / N;
  for (let i = 0; i < N * 2; i++) {
    const x0 = i * sw, s = rmWarpS(x0 + sw / 2), dh = height * s;
    ctx.drawImage(rmSnapCv, x0 * d, 0, sw * d, cv.height, x0, (height - dh) / 2, sw + 0.6, dh);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.045)';                     // 왼쪽 벽이 조금 더 어두움
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(cx, dy0); ctx.lineTo(cx, height - dy0); ctx.lineTo(0, height); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(35,35,35,0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(cx, dy0); ctx.lineTo(width, 0);
  ctx.moveTo(0, height); ctx.lineTo(cx, height - dy0); ctx.lineTo(width, height);
  ctx.moveTo(cx, dy0); ctx.lineTo(cx, height - dy0);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------
//  설명 없이 발견하게 하는 은은한 단서: 호버 시 숨 쉬는 윤곽, 오래 가만히 있으면 아주 옅은 링
// ---------------------------------------------------------------------
function rmDrawHints(t) {
  if (drag || gallery || descend) return;
  const ctx = drawingContext, pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
  const ring = (x, y, r, a) => {
    ctx.strokeStyle = 'rgba(35,35,35,' + a + ')';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  };
  const holeBox = h => {
    ctx.setLineDash([4, 5]);
    ctx.lineDashOffset = -t * 10;
    ctx.strokeStyle = 'rgba(35,35,35,' + (0.2 + 0.2 * pulse) + ')';
    ctx.strokeRect(L.fx + holes[h].x + 5, L.fy + holes[h].y + 5, L.hw - 10, L.hh - 10);
    ctx.setLineDash([]);
  };
  ctx.save();
  ctx.lineWidth = 1.25;
  if (hover) {
    if (hover.type === 'sun') { const s = rmSunWorld(); ring(s.x, s.y, s.r * (1.1 + 0.1 * pulse), 0.2 + 0.25 * pulse); }
    else if (hover.type === 'moon') { const s = rmMoonWorld(); ring(s.x, s.y, s.r * (1.2 + 0.15 * pulse), 0.2 + 0.25 * pulse); }
    else if (hover.type === 'cloud') {
      const c = rmCloudWorld();
      ctx.strokeStyle = 'rgba(35,35,35,' + (0.2 + 0.25 * pulse) + ')';   // 구름 둘레에 숨 쉬는 타원
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.w * (0.58 + 0.03 * pulse), c.h * (0.8 + 0.05 * pulse), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    else if (hover.type === 'rain') holeBox(1);
    else if (hover.type === 'sky' || hover.type === 'mountain') holeBox(0);
    else if (hover.type === 'deeper') {                 // 복도 끝의 문: 살짝 끌려 나올 듯 흔들림
      const { d } = corridorGeom();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(235,235,235,' + (0.35 + 0.3 * pulse) + ')';
      ctx.strokeRect(d.x - 2 - 2 * pulse, d.y - 2 - 2 * pulse, d.w + 4 + 4 * pulse, d.h + 4 + 4 * pulse);
      ctx.setLineDash([]);
    }
  } else if (millis() - rmLastActive > 12000 && doorClosed()) {
    // 한참 아무것도 하지 않으면, 꺼낼 수 있는 것에 아주 천천히 숨 쉬는 링 (사용법을 말하지 않고 눈길만)
    const k = 0.5 + 0.5 * Math.sin(t * 1.6), fade = Math.min(1, (millis() - rmLastActive - 12000) / 3000);
    const s = rmSun === 'home' && holeDir[0] === 0 ? rmSunWorld() : (rmMoon === 'home' && holeDir[0] === 1 ? rmMoonWorld() : null);
    if (s && rmHoleRevealed(0, s.x, s.y)) ring(s.x, s.y, s.r * (1.15 + 0.2 * k), 0.3 * k * fade);
  }
  ctx.restore();
}


// =====================================================================
//  ★ 아이패드(터치·펜) 지원 — 기존 조작은 그대로, 손가락에 맞게 크기만 키움
//   호버가 없으므로 '마지막으로 만진 자리'가 호버처럼 남아 핸들이 계속 보임 (빈 곳을 탭하면 사라짐)
// =====================================================================
function rmSetTouch(on) {
  if (rmTouch === on) return;
  rmTouch = on;
  CLICK_TOLERANCE = on ? 14 : 6;                    // 손가락의 떨림을 클릭으로 인정
}

// 원근 미리보기에서 쓰는 '화면 속 실제 포인터 위치' (터치 중이면 손가락 위치)
function rmRawPt() {
  if (typeof touches !== 'undefined' && touches.length) {
    const t0 = touches[0];
    return { x: (t0.winX !== undefined ? t0.winX : t0.x), y: (t0.winY !== undefined ? t0.winY : t0.y) };
  }
  return { x: winMouseX, y: winMouseY };
}


// =====================================================================
//  ★ 전시 확장 — 성능 보조 함수 (품질 프리셋은 js/exhibit.js)
// =====================================================================
let rmLightKey = '';                    // 조명 레이어가 마지막으로 그려질 때의 입력 요약
const rmMirrorCache = new Map();        // 거울별 반사 이미지 캐시
let rmWallComp = null, rmWallKey = '', rmWallAt = 0;   // 벽지 합성 결과 캐시

function rmMakeLightG() {
  if (rmLightG) rmLightG.remove();
  const ls = EX.Q.lightScale;
  rmLightG = createGraphics(Math.max(2, Math.ceil(width * ls)), Math.max(2, Math.ceil(height * ls)));
  rmLightG.pixelDensity(1);
  rmLightKey = '';
}

// 가장 센 램프 n 개 (그림자·빛무늬 비용 제한)
function rmTopLamps(n) {
  const all = rmLamps();
  if (all.length <= n) return all;
  return all.slice().sort((a, b) => b.i - a.i).slice(0, n);
}

// 거울이 비추는 화면 조각을 작은 캔버스에 복사해 두고, 몇 프레임 동안 재사용 (메인 캔버스를 자기 자신에게 복사하는 비용을 줄임)
function rmMirrorSource(o, cv, sx, sy, sw) {
  const Q = EX.Q;
  let m = rmMirrorCache.get(o.id);
  if (!m) { m = { cv: document.createElement('canvas'), n: 0, f: -1e9 }; rmMirrorCache.set(o.id, m); }
  const n = Math.max(32, Math.min(Q.mirrorMax, Math.round(sw)));
  if (m.n !== n || EX.perf.frames - m.f >= Q.mirrorEvery) {
    if (m.cv.width !== n) { m.cv.width = n; m.cv.height = n; }
    const g = m.cv.getContext('2d');
    g.clearRect(0, 0, n, n);
    g.drawImage(cv, sx, sy, sw, sw, 0, 0, n, n);
    m.n = n; m.f = EX.perf.frames;
  }
  if (EX.perf.frames % 600 === 0) {          // 사라진 거울의 캐시 정리
    const ids = new Set(rmThings.map(q => q.id));
    for (const k of rmMirrorCache.keys()) if (!ids.has(k)) rmMirrorCache.delete(k);
  }
  return m;
}

// 품질이 바뀌면 캐시 버퍼를 새 설정으로 다시 만듦
function rmQualityChanged() {
  rmMirrorCache.clear();
  if (typeof createGraphics === 'function' && typeof width === 'number' && width > 0 && rmLightG) rmMakeLightG();
  if (rmWallCv) { rmWallCv.width = 0; rmWallCv.height = 0; }
  rmWallKey = '';
}

// Controller-only viewport: CSS camera, never included in shared room state.
(function () {
  if (EX.mode !== 'controller') return;
  const camera = { z: 1, x: 0.5, y: 0.5, gesture: null, blocked: false };
  let viewportBar = null;
  const originalLayout = EX.relayout;
  EX.relayout = function () {
    originalLayout();
    if (!EX.viewEl || !EX.view) return;
    if (viewportBar) viewportBar.style.display = camera.z > 1.01 ? 'flex' : 'none';
    const aw = innerWidth, ah = innerHeight;
    const base = Math.min(aw / EX.W, ah / EX.H);
    const scale = base * camera.z;
    const vw = EX.W * scale, vh = EX.H * scale;
    const clamp = (n,a,b) => Math.min(b,Math.max(a,n));
    const vx = vw <= aw ? (aw-vw)/2 : clamp(aw/2-camera.x*vw,aw-vw,0);
    const vy = vh <= ah ? (ah-vh)/2 : clamp(ah/2-camera.y*vh,ah-vh,0);
    camera.x = (aw/2-vx)/vw; camera.y = (ah/2-vy)/vh;
    Object.assign(EX.view,{x0:0,x1:EX.W,rw:EX.W,sx:scale,sy:scale,vx,vy,vw,vh});
    const el=EX.viewEl;
    for(const [k,v] of Object.entries({vx,vy,vw,vh,cw:vw,ch:vh,cx:0})) el.style.setProperty('--'+k,v+'px');
  };
  const point = t => ({x:t.clientX,y:t.clientY});
  const pair = ts => {
    const a=point(ts[0]),b=point(ts[1]);
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  };
  const stop=e=>{e.preventDefault();e.stopImmediatePropagation();};
  window.addEventListener('touchstart',e=>{
    if(EX.ui(e)) return;
    if(e.touches.length>=2){
      stop(e); EX.releaseAll('viewport'); EX.ptr.down=false; EX.ptr.active=false;
      camera.blocked=true;
      const p=pair(e.touches),v=EX.view;
      camera.gesture={...p,z:camera.z,worldX:(p.x-v.vx)/v.sx,worldY:(p.y-v.vy)/v.sy};
    } else if(camera.blocked) stop(e);
  },{capture:true,passive:false});
  window.addEventListener('touchmove',e=>{
    if(EX.ui(e))return;
    if(!camera.blocked)return;
    stop(e);
    if(!camera.gesture||e.touches.length<2)return;
    const p=pair(e.touches),g=camera.gesture;
    camera.z=Math.min(4,Math.max(1,g.z*p.d/g.d));
    const scale=Math.min(innerWidth/EX.W,innerHeight/EX.H)*camera.z;
    camera.x=(g.worldX+(innerWidth/2-p.x)/scale)/EX.W;
    camera.y=(g.worldY+(innerHeight/2-p.y)/scale)/EX.H;
    EX.relayout();
  },{capture:true,passive:false});
  const end=e=>{
    if(!camera.blocked)return;
    stop(e);
    if(e.touches.length===0){camera.blocked=false;camera.gesture=null;EX.ptr.down=false;EX.ptr.active=false;EX.releaseAll('viewport end');}
  };
  window.addEventListener('touchend',end,{capture:true,passive:false});
  window.addEventListener('touchcancel',end,{capture:true,passive:false});
  // Do not allow compatibility mouse events to manipulate objects during a gesture.
  const canAct=EX.canAct;
  EX.canAct=function(){return !camera.blocked && canAct.apply(EX,arguments);};
  const install=()=>{
    const bar=document.createElement('div');bar.className='ex-ui';
    bar.style.cssText='position:fixed;bottom:calc(12px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:2147483646;display:flex;gap:8px;';
    const button=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.style.cssText='font:14px sans-serif;color:#fff;background:rgba(30,30,30,.85);border:1px solid #777;border-radius:20px;padding:10px 16px;touch-action:manipulation;';b.onclick=fn;bar.appendChild(b);};
    button('View entire room',()=>{camera.z=1;camera.x=.5;camera.y=.5;EX.relayout();});
    viewportBar = bar;
    bar.style.display = 'none';
    document.body.appendChild(bar); EX.relayout();
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
})();
