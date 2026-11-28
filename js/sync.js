// =====================================================================
//  동기화 (sync.js) — 조작 기기(아이패드)의 방 상태를 출력 화면(맥북 두 개)에 전달
//
//   · 조작 기기만 쓰고(writer), 출력 화면은 읽기만 한다(reader).
//   · 매 프레임 전체를 보내지 않는다:
//       - 변경분(diff): 바뀐 필드만, 조작 중에는 최대 poseHz, 조용하면 idleHz 로 검사
//       - 전체 스냅샷(full): 하트비트(기본 3초)·재접속·초기화 때 → 늦게 들어온 출력, 유실 복구
//       - 저장(persist): 변경 후 잠시 뒤 서버/로컬에 저장 → 새로고침·재접속 복원
//   · 전송 계층은 교체 가능: LocalTransport(같은 브라우저 탭끼리, 설정 불필요) / SupabaseTransport
//   · 출력 화면은 받은 상태를 '거울(mirror)'로 두고 매 프레임 부드럽게 따라간다(exFollow)
//   · 시간 기반 애니메이션은 메시지의 ts 로 맞춘 공유 시계(exT)를 쓴다
// =====================================================================
'use strict';

const EXS = {
  sid: '', seq: 0, tr: null,
  last: null,                 // 마지막으로 보낸 상태 (diff 기준)
  lastTick: 0, lastChangeAt: 0, lastFullAt: 0,
  needFull: true, forceHard: false,
  persistDue: 0, lastPersistAt: 0, pendingState: null,
  mir: null, mirSid: '', hard: false, mirTs: 0,        // 출력 화면: 거울
  px: null, py: null, conflictAt: 0, restored: false
};

const EXS_P_FIELDS = ['i', 'dup', 'state', 'home', 'img', 'framed', 'frameTime', 'x', 'y', 'sc', 'rot', 'offset', 'axis', 'offsetTarget', 'snapT', 'sx', 'sy', 'sc0', 'rot0'];
const EXS_T_LOCAL = new Set(['morph', 'envT']);          // 각 화면이 스스로 애니메이션하는 값
const EXS_P_CONT = ['x', 'y', 'sc', 'rot', 'offset'];
const EXS_T_CONT = ['x', 'y', 's', 'rot', 'w', 'h', 'a', 'i', 'wp'];
const EXS_POS = new Set(['x', 'y']);
const EXS_ROT = new Set(['rot']);

function exsCfg() { return (EX.cfg && EX.cfg.sync) || {}; }
function exsR3(v) { return typeof v === 'number' ? Math.round(v * 1000) / 1000 : v; }
function exsClone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

// ---------------------------------------------------------------------
//  직렬화 — 관찰 가능한 방 상태 전체 (포인터·애니메이션 보조값은 제외)
// ---------------------------------------------------------------------
function exsPlainT(o) {
  const out = {};
  for (const k of Object.keys(o)) {
    if (EXS_T_LOCAL.has(k)) continue;
    const v = o[k];
    if (typeof v === 'number') out[k] = exsR3(v);
    else if (v === undefined || typeof v === 'function') continue;
    else if (k === 'poly') out[k] = v;                       // 만들어진 뒤 바뀌지 않음 → 참조 비교
    else if (v && typeof v === 'object') out[k] = exsClone(v);
    else out[k] = v;
  }
  return out;
}

function exSerialize() {
  const P = {}, po = [];
  for (const p of panels) {
    const o = {};
    for (const k of EXS_P_FIELDS) {
      const v = p[k];
      o[k] = typeof v === 'number' ? exsR3(v) : (v && typeof v === 'object' ? exsClone(v) : v);
    }
    P[p.uid] = o; po.push(p.uid);
  }
  const T = {}, to = [];
  for (const o of rmThings) { T[o.id] = exsPlainT(o); to.push(o.id); }

  let held = null;
  if (drag && drag.p) held = drag.p.uid;
  else if (drag && drag.o && drag.o.kind === 'piece') held = drag.o.p.uid;

  const ptrOn = EX.ptr.active && EX.ptr.inside && typeof mouseX === 'number';
  const g = {
    doorT: exsR3(doorT), doorTarget, level, holeDir: holeDir.slice(),
    rmSun, rmCloud, rmMoon, rmDark: exsR3(rmDark), rmNextId, rmWinSeq, rmPortalSeq,
    hi: hasInteracted ? 1 : 0, nu: EX.nextUid, ep: EX.epoch,
    lift: rmLift ? exsClone(rmLift) : null,
    gal: gallery ? { p: gallery.p ? gallery.p.uid : null, views: exsClone(gallery.views), level: gallery.level, circle: exsClone(gallery.circle), from: exsClone(gallery.from), to: exsClone(gallery.to), prog: exsR3(gallery.prog) } : null,
    des: descend ? { T: exsClone(descend.T), sEnd: exsR3(descend.sEnd), prog: exsR3(descend.prog) } : null,
    held,
    la: Math.round((Date.now() - (millis() - rmLastActive)) / 200) * 200,   // 마지막 조작의 (조작 기기 시계) 시각
    ptr: ptrOn ? [Math.round(mouseX), Math.round(mouseY)] : null,
    ct: EX.ctl.calib ? 1 : 0
  };
  return { g, P, po, so: stack.map(p => p.uid), T, to };
}

// ---------------------------------------------------------------------
//  diff / merge
// ---------------------------------------------------------------------
function exsSame(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) && a.length > 40) return false;      // 큰 배열(poly)은 참조가 같을 때만 같음
  return JSON.stringify(a) === JSON.stringify(b);
}
function exsFieldDiff(a, b) {
  let d = null;
  for (const k in b) if (!(k in a) || !exsSame(a[k], b[k])) { (d || (d = {}))[k] = b[k]; }
  return d;
}

function exDiff(a, b) {
  const d = {};
  let any = false;
  const dg = exsFieldDiff(a.g, b.g);
  if (dg) { d.g = dg; any = true; }
  for (const [K, R] of [['P', 'rP'], ['T', 'rT']]) {
    const add = {}, rem = [];
    for (const id in b[K]) {
      const prev = a[K][id];
      if (!prev) { add[id] = b[K][id]; any = true; }
      else { const f = exsFieldDiff(prev, b[K][id]); if (f) { add[id] = f; any = true; } }
    }
    for (const id in a[K]) if (!(id in b[K])) { rem.push(+id); any = true; }
    if (Object.keys(add).length) d[K] = add;
    if (rem.length) d[R] = rem;
  }
  for (const k of ['po', 'so', 'to']) if (!exsSame(a[k], b[k])) { d[k] = b[k]; any = true; }
  return any ? d : null;
}

function exsMerge(m, d) {
  if (d.g) for (const k in d.g) m.g[k] = d.g[k];
  for (const [K, R, need] of [['P', 'rP', 'i'], ['T', 'rT', 'type']]) {
    if (d[K]) for (const id in d[K]) {
      const cur = m[K][id], nu = d[K][id];
      if (!cur && nu[need] === undefined) { EX.net.gaps++; continue; }       // 새 오브젝트의 '생성' 메시지를 놓쳤음 → 다음 전체 스냅샷을 기다림
      const t = cur || (m[K][id] = {});
      for (const k in nu) t[k] = nu[k];
    }
    if (d[R]) for (const id of d[R]) delete m[K][id];
  }
  for (const k of ['po', 'so', 'to']) if (d[k]) m[k] = d[k];
}

// ---------------------------------------------------------------------
//  출력 화면: 거울을 따라가기
// ---------------------------------------------------------------------
function exsFollowNum(obj, key, target, k, hard, kind) {
  if (typeof target !== 'number') return;
  const v = obj[key];
  if (hard || typeof v !== 'number' || (EXS_POS.has(key) && Math.abs(target - v) > 600)) { obj[key] = target; return; }
  let dlt = target - v;
  if (kind === 'rot') dlt = Math.atan2(Math.sin(dlt), Math.cos(dlt));        // 가장 짧은 각도로
  obj[key] = Math.abs(dlt) < 0.002 ? (kind === 'rot' ? v + dlt : target) : v + dlt * k;
}

function exFollow(dt, opts) {
  const m = EXS.mir;
  if (!m || !m.g) return;
  opts = opts || {};
  const hard = EXS.hard; EXS.hard = false;
  const k = 1 - Math.exp(-Math.max(0.001, dt) * 16);
  const g = m.g;

  // 시간·시계
  if (typeof g.ep === 'number') EX.epoch = g.ep;
  if (typeof g.nu === 'number') EX.nextUid = Math.max(EX.nextUid, g.nu);

  // ── 판 ──
  const byUid = new Map();
  for (const p of panels) byUid.set(p.uid, p);
  const nextPanels = [];
  for (const us of m.po || []) {
    const pm = m.P[us]; if (!pm) continue;
    const uid = +us;
    let p = byUid.get(uid);
    const created = !p;
    if (created) { p = new Panel(pm.i, uid); }
    const h = hard || created;
    if (!created && pm.img && p.img && (p.img.v !== pm.img.v || p.img.h !== pm.img.h) && !h) p.flash = 1;   // 흔들어 장면이 바뀜
    p.dup = !!pm.dup; p.state = pm.state; p.home = pm.home;
    p.img = pm.img ? { h: pm.img.h, v: pm.img.v } : p.img;
    if (p.framed !== pm.framed) { p.framed = !!pm.framed; if (h) p.frameT = p.framed ? 1 : 0; }
    p.frameTime = pm.frameTime; p.axis = pm.axis; p.offsetTarget = pm.offsetTarget;
    p.snapT = pm.snapT; p.sx = pm.sx; p.sy = pm.sy; p.sc0 = pm.sc0; p.rot0 = pm.rot0;
    for (const f of EXS_P_CONT) exsFollowNum(p, f, pm[f], k, h, EXS_ROT.has(f) ? 'rot' : 0);
    nextPanels.push(p);
  }
  if (nextPanels.length) panels = nextPanels;
  const pBy = new Map(panels.map(p => [p.uid, p]));
  stack = (m.so || []).map(u => pBy.get(+u)).filter(Boolean);

  // ── 오브젝트 ──
  const tBy = new Map(rmThings.map(o => [o.id, o]));
  const nextThings = [];
  for (const ids of m.to || []) {
    const tm = m.T[ids]; if (!tm) continue;
    const id = +ids;
    let o = tBy.get(id);
    const created = !o;
    const h = hard || created;
    if (created) { o = { morph: hard ? 1 : 0 }; if (tm.type === 'portal') o.envT = 1; }
    const envBefore = o.env;
    for (const key in tm) {
      if (EXS_T_CONT.indexOf(key) >= 0) exsFollowNum(o, key, tm[key], k, h, key === 'rot' ? 'rot' : 0);
      else o[key] = tm[key];
    }
    if (!created && o.type === 'portal' && envBefore !== undefined && o.env !== envBefore) o.envT = 0;   // 환경이 바뀔 때의 부드러운 전환
    nextThings.push(o);
  }
  rmThings = nextThings;

  // ── 전역 ──
  doorTarget = g.doorTarget;
  if (hard) doorT = g.doorT; else { const dd = g.doorT - doorT; doorT = Math.abs(dd) < 0.001 ? g.doorT : doorT + dd * k; }
  level = g.level; holeDir = g.holeDir.slice();
  rmSun = g.rmSun; rmCloud = g.rmCloud; rmMoon = g.rmMoon;
  rmNextId = g.rmNextId; rmWinSeq = g.rmWinSeq; rmPortalSeq = g.rmPortalSeq;
  hasInteracted = !!g.hi;
  if (hard) rmDark = g.rmDark;

  if (g.lift) {
    if (!rmLift || hard) rmLift = exsClone(g.lift);
    else {
      for (const key in g.lift) if (key !== 'x' && key !== 'y') rmLift[key] = g.lift[key];
      exsFollowNum(rmLift, 'x', g.lift.x, k, false); exsFollowNum(rmLift, 'y', g.lift.y, k, false);
    }
  } else rmLift = null;

  if (opts.noCamera) return;
  const gm = g.gal;
  if (gm && pBy.get(gm.p)) {
    const same = gallery && gallery.level === gm.level && JSON.stringify(gallery.to) === JSON.stringify(gm.to);
    gallery = { p: pBy.get(gm.p), views: gm.views, level: gm.level, circle: gm.circle, from: gm.from, to: gm.to,
      prog: (same && Math.abs(gallery.prog - gm.prog) < 0.1) ? gallery.prog : gm.prog, since: millis() };
  } else gallery = null;
  const dm = g.des;
  if (dm) {
    descend = { T: dm.T, sEnd: dm.sEnd, prog: (descend && Math.abs(descend.prog - dm.prog) < 0.1) ? descend.prog : dm.prog };
  } else descend = null;

  // 잡혀 있는 판은 살짝 떠 보이게
  EX.ghost = (g.held !== null && g.held !== undefined && Date.now() - EX.net.lastMsgAt < 3000) ? (pBy.get(g.held) || null) : null;
  // 마지막 조작 이후 시간 (조용한 힌트용)
  rmLastActive = millis() - Math.max(0, Date.now() + EX.clock.off - g.la);
  // 조작자의 손가락 위치 → 창 속 풍경의 시차
  const tx = g.ptr ? g.ptr[0] : width / 2, ty = g.ptr ? g.ptr[1] : height / 2;
  if (EXS.px === null || hard) { EXS.px = tx; EXS.py = ty; } else { EXS.px += (tx - EXS.px) * k; EXS.py += (ty - EXS.py) * k; }
  window.mouseX = EXS.px; window.mouseY = EXS.py;
  if (!EX.calibURL && (!!g.ct) !== EX.calib && EX.mode !== 'controller') EX.setCalib(!!g.ct, true);
}

// 저장된/받은 전체 상태를 즉시 적용 (조작 기기의 새로고침 복원에도 사용)
function exApplyState(state, forController) {
  if (!state || !state.g) return;
  const st = exsClone(state);
  if (forController) {                                   // 복원 시 진행 중이던 동작은 버림
    st.g.gal = null; st.g.des = null; st.g.lift = null; st.g.held = null;
    if (st.g.rmSun === 'lifted') st.g.rmSun = 'home';
    if (st.g.rmCloud === 'lifted') st.g.rmCloud = 'home';
    if (st.g.rmMoon === 'lifted') st.g.rmMoon = 'home';
    if (typeof st.g.ep === 'number' && Math.abs(Date.now() - st.g.ep) < 30 * 86400000) EX.epoch = st.g.ep;
  }
  EXS.mir = st; EXS.hard = true;
  exFollow(0.016, { noCamera: forController });
  if (forController) {
    EXS.mir = null; drag = null; hover = null; lastTap = null;
    if (typeof camIdentity === 'function') camIdentity();
  }
}

// ---------------------------------------------------------------------
//  수신
// ---------------------------------------------------------------------
function exOnMessage(msg) {
  if (!msg || !msg.t) return;
  const net = EX.net;
  net.recv++; net.lastMsgAt = Date.now();
  if (typeof msg.ts === 'number' && !EX.isController) EX.clockSample(msg.ts);

  if (EX.mode === 'controller' && net.role !== 'reader') {
    if (msg.t === 'hello') EXS.needFull = true;
    else if ((msg.t === 'full' || msg.t === 'diff') && msg.sid && msg.sid !== EXS.sid) { net.conflict = true; EXS.conflictAt = performance.now(); }
    return;
  }
  // 출력 화면 / 읽기 전용 조작 화면
  if (msg.t === 'full') {
    const first = !EXS.mir || EXS.mirSid !== msg.sid;
    EXS.mir = msg.state; EXS.mirSid = msg.sid; EXS.mirTs = msg.ts || Date.now();
    net.seq = EXS.seq = msg.seq;
    if (first || msg.hard) EXS.hard = true;
  } else if (msg.t === 'diff') {
    if (!EXS.mir || msg.sid !== EXS.mirSid) return;      // 전체 스냅샷을 아직 못 받음 → 하트비트를 기다림
    if (msg.seq <= EXS.seq) return;
    if (msg.seq !== EXS.seq + 1) net.gaps++;
    net.seq = EXS.seq = msg.seq;
    EXS.mirTs = msg.ts || Date.now();
    exsMerge(EXS.mir, msg.d);
  }
}

function exOnStatus(status, err) {
  const net = EX.net;
  const was = net.status;
  net.status = status;
  if (status === 'error' || status === 'closed') {
    if (err) EX.logErr(net.transport + ': ' + err);
    if (EX.isController) { EX.releaseAll('disconnect'); EXS.needFull = true; }    // 연결이 끊기면 잡고 있던 것을 놓음 (고착 방지)
  }
  if (status === 'open' && was !== 'open') {
    if (EX.isController) EXS.needFull = true;
    else exLoadPersisted(false);
  }
}

function exOnAuth(authorized, user) {
  const net = EX.net;
  net.authorized = authorized; net.user = user || '';
  if (EX.mode === 'controller') {
    const was = net.role;
    net.role = authorized ? 'writer' : 'reader';
    if (net.role === 'writer' && was !== 'writer') { EXS.last = null; EXS.needFull = true; EXS.sid = exsRand(); net.sid = EXS.sid; EXS.seq = 0; if (EXS.mir) EXS.mir = null; EXS.restored = true; }
    if (net.role === 'reader') exLoadPersisted(false);
  }
}

function exLoadPersisted(isStart) {
  const tr = EXS.tr;
  if (!tr) return Promise.resolve();
  return tr.load().then(rec => {
    if (!rec || !rec.state) return;
    const age = Date.now() - (rec.ts || 0);
    if (EX.isController && EX.net.role !== 'reader') {
      if (!isStart || EXS.restored) return;
      EXS.restored = true;
      if (age > (exsCfg().restoreMaxAgeMs || 43200000)) { EX.logErr('저장된 방 상태가 너무 오래되어 새로 시작'); return; }
      exApplyState(rec.state, true);
      EX.logErr('저장된 방 상태를 복원함');
      EXS.needFull = true;
      return;
    }
    // 출력 화면: 실시간 메시지가 더 최신이면 무시
    if (EXS.mir && EXS.mirTs >= (rec.ts || 0)) return;
    EXS.mir = rec.state; EXS.mirSid = rec.sid || EXS.mirSid; EXS.mirTs = rec.ts || Date.now();
    EXS.seq = rec.seq || 0;
    EXS.hard = true;
  }).catch(e => EX.logErr('저장 상태 읽기 실패: ' + (e && e.message || e)));
}

// ---------------------------------------------------------------------
//  송신 (조작 기기)
// ---------------------------------------------------------------------
function exsRand() { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }

function exsCanSend() {
  const tr = EXS.tr, net = EX.net;
  return !!(tr && net.status === 'open' && net.role !== 'reader' && tr.canSend());
}

function exsSend(msg) {
  const net = EX.net;
  msg.sid = EXS.sid; msg.ts = Date.now();
  msg.seq = ++EXS.seq; net.seq = EXS.seq;
  net.sent++;
  const r = EXS.tr.send(msg);
  if (r && r.catch) r.catch(e => { EX.logErr('전송 실패: ' + (e && e.message || e)); EXS.needFull = true; });
}

function exsSendFull(cur, hard) {
  exsSend({ t: 'full', state: cur, hard: !!hard });
  EXS.last = cur; EXS.lastFullAt = performance.now(); EXS.needFull = false;
}

function exsPersist(cur, force) {
  const tr = EXS.tr; if (!tr || !tr.canPersist()) return;
  const now = performance.now();
  if (!force && now - EXS.lastPersistAt < 1000) return;
  EXS.lastPersistAt = now;
  EX.net.rev++; EX.net.lastPersistAt = Date.now();
  const rec = { sid: EXS.sid, seq: EXS.seq, ts: Date.now(), state: cur };
  const r = tr.persist(rec, EX.net.rev);
  if (r && r.catch) r.catch(e => EX.logErr('저장 실패: ' + (e && e.message || e)));
}

// draw() 끝에서 매 프레임 호출 (필요할 때만 실제로 보냄)
function exSyncTick() {
  if (!EX.isController || !EXS.tr || EX.net.role === 'reader') return;
  const C = exsCfg(), now = performance.now();
  if (EX.net.conflict && now - EXS.conflictAt > 6000) EX.net.conflict = false;
  const busy = !!drag || now - EXS.lastChangeAt < 1500;
  const hz = busy ? (C.poseHz || 20) : (C.idleHz || 4);
  if (now - EXS.lastTick < 1000 / hz) return;
  EXS.lastTick = now;

  const cur = exSerialize();
  if (!exsCanSend()) {                                    // 연결이 없을 때는 로컬에만 저장해 두고, 연결되면 전체를 다시 보냄
    EXS.needFull = true;
    if (EXS.last && exDiff(EXS.last, cur)) { EXS.pendingState = cur; EXS.persistDue = now + (C.persistDebounceMs || 1500); EXS.last = cur; }
    if (EXS.pendingState && now > EXS.persistDue && EXS.tr.canPersist()) { exsPersist(cur); EXS.pendingState = null; }
    return;
  }
  if (EXS.needFull || !EXS.last) { exsSendFull(cur, EXS.forceHard); EXS.forceHard = false; exsPersist(cur, true); EXS.lastChangeAt = now; return; }
  const d = exDiff(EXS.last, cur);
  if (d) {
    EXS.lastChangeAt = now;
    exsSend({ t: 'diff', d });
    EXS.last = cur;
    EXS.persistDue = now + (C.persistDebounceMs || 1500); EXS.pendingState = cur;
  }
  if (now - EXS.lastFullAt > (C.snapshotEveryMs || 3000)) { exsSendFull(cur, false); }
  if (EXS.pendingState && now > EXS.persistDue) { exsPersist(EXS.pendingState); EXS.pendingState = null; }
}

// ---------------------------------------------------------------------
//  전송 계층 1: 로컬 (같은 브라우저·같은 주소의 탭끼리. 설정 불필요 — 개발·리허설용)
// ---------------------------------------------------------------------
function ExLocalTransport(room) {
  const key = 'dwr:' + room;
  let bc = null;
  return {
    name: 'local',
    start(onMsg, onStatus, onAuth) {
      try {
        bc = new BroadcastChannel(key);
        bc.onmessage = e => onMsg(e.data);
      } catch (e) {
        window.addEventListener('storage', ev => {
          if (ev.key === key + ':msg' && ev.newValue) { try { onMsg(JSON.parse(ev.newValue)); } catch (_) { /* 무시 */ } }
        });
      }
      onStatus('open');
      onAuth(true, 'local');
    },
    canSend() { return true; },
    canPersist() { return true; },
    send(msg) {
      if (bc) bc.postMessage(msg);
      else { try { localStorage.setItem(key + ':msg', JSON.stringify(Object.assign({ n: Math.random() }, msg))); } catch (e) { /* 무시 */ } }
    },
    persist(rec) { try { localStorage.setItem(key + ':state', JSON.stringify(rec)); } catch (e) { /* 용량 초과 등 */ } },
    load() { try { const s = localStorage.getItem(key + ':state'); return Promise.resolve(s ? JSON.parse(s) : null); } catch (e) { return Promise.resolve(null); } },
    login() { return Promise.resolve(); }, logout() { return Promise.resolve(); }
  };
}

// 설정이 잘못되었을 때: 연결하지 않고 오류 상태로 둠 (local 로 위장하지 않음)
function ExErrorTransport(msg) {
  return {
    name: 'config-error',
    start(onMsg, onStatus, onAuth) { onStatus('error', msg); onAuth(false, ''); },
    canSend() { return false; }, canPersist() { return false; },
    send() { return Promise.resolve(); }, persist() { return Promise.resolve(); },
    load() { return Promise.resolve(null); },
    login() { return Promise.reject(new Error(msg)); }, logout() { return Promise.resolve(); }
  };
}

// ---------------------------------------------------------------------
//  전송 계층 2: Supabase Realtime (private Broadcast + room_state 테이블)
//   · 읽기: 누구나 (방 이름만 알면)   · 쓰기: room_admins 에 등록된 로그인 사용자만 (RLS)
//   · supabase/schema.sql 참고
// ---------------------------------------------------------------------
function ExSupabaseTransport(cfg, room) {
  let sb = null, ch = null, onMsg = null, onStat = null, onAuthCb = null;
  let retry = 0, timer = 0, authorized = null, user = '', connecting = false, dead = false;

  const loadLib = () => new Promise((res, rej) => {
    if (window.supabase && window.supabase.createClient) return res();
    const add = (src, next) => {
      const s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = () => (window.supabase && window.supabase.createClient) ? res() : (next ? next() : rej(new Error('supabase-js 객체 없음')));
      s.onerror = () => (next ? next() : rej(new Error('supabase-js 로드 실패: ' + src)));
      document.head.appendChild(s);
    };
    add(cfg.libUrl, cfg.libFallback ? () => add(cfg.libFallback, null) : null);
  });

  async function refreshAuth() {
    try {
      const r = await sb.auth.getSession();
      const sess = r && r.data && r.data.session;
      user = sess && sess.user ? (sess.user.email || sess.user.id) : '';
      if (!sess) { authorized = false; return; }
      const q = await sb.from('room_admins').select('user_id').eq('user_id', sess.user.id).maybeSingle();
      authorized = !!(q && q.data);
      if (q && q.error) EX.logErr('관리자 확인 실패: ' + q.error.message);
    } catch (e) { authorized = false; EX.logErr('인증 확인 실패: ' + (e && e.message || e)); }
  }

  async function connect() {
    if (dead || connecting) return;
    connecting = true;
    onStat('connecting');
    try {
      if (ch) { const old = ch; ch = null; try { await sb.removeChannel(old); } catch (e) { /* 무시 */ } }
      const c = sb.channel('room:' + room, { config: { private: true, broadcast: { self: false, ack: false } } });
      c.on('broadcast', { event: 'm' }, p => { if (p && p.payload) onMsg(p.payload); });
      ch = c;
      c.subscribe((status, err) => {
        if (c !== ch) return;
        if (status === 'SUBSCRIBED') { retry = 0; onStat('open'); }
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { onStat('error', (err && err.message) || status); schedule(); }
        else if (status === 'CLOSED') { onStat('closed'); schedule(); }
      });
    } catch (e) { onStat('error', e && e.message || String(e)); schedule(); }
    connecting = false;
  }
  function schedule() {
    clearTimeout(timer);
    if (dead) return;
    timer = setTimeout(connect, Math.min(15000, 1000 * Math.pow(2, retry++)));
  }

  return {
    name: 'supabase',
    async start(onMessage, onStatus, onAuth) {
      onMsg = onMessage; onStat = onStatus; onAuthCb = onAuth;
      onStat('connecting');
      try {
        await loadLib();
        sb = window.supabase.createClient(cfg.url, cfg.anonKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
          realtime: { params: { eventsPerSecond: 40 } }
        });
      } catch (e) { onStat('error', e.message); return; }
      await refreshAuth();
      onAuthCb(authorized, user);
      sb.auth.onAuthStateChange((ev, sess) => {
        setTimeout(async () => {                       // 콜백 안에서 바로 supabase 를 부르면 교착될 수 있어 한 박자 늦춤
          await refreshAuth();
          onAuthCb(authorized, user);
          if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') connect();
          else if (ev === 'TOKEN_REFRESHED' && sess) { try { sb.realtime.setAuth(sess.access_token); } catch (e) { /* 무시 */ } }
        }, 0);
      });
      window.addEventListener('online', () => { retry = 0; connect(); });
      document.addEventListener('visibilitychange', () => { if (!document.hidden && !ch) connect(); });
      connect();
    },
    canSend() { return !!(ch && authorized); },
    canPersist() { return !!(sb && authorized); },
    send(msg) {
      if (!ch) return Promise.reject(new Error('채널 없음'));
      return ch.send({ type: 'broadcast', event: 'm', payload: msg }).then(r => { if (r !== 'ok') throw new Error('broadcast ' + r); });
    },
    persist(rec, rev) {
      return sb.from('room_state').upsert({ room, state: rec, rev, updated_at: new Date().toISOString() }).then(r => { if (r.error) throw new Error(r.error.message); });
    },
    load() {
      if (!sb) return Promise.resolve(null);
      return sb.from('room_state').select('state,updated_at').eq('room', room).maybeSingle().then(r => {
        if (r.error) throw new Error(r.error.message);
        return r.data ? r.data.state : null;
      });
    },
    async login(email, pw) {
      if (!sb) throw new Error('아직 연결 전');
      const r = await sb.auth.signInWithPassword({ email, password: pw });
      if (r.error) throw new Error(r.error.message);
    },
    async logout() { if (sb) await sb.auth.signOut(); }
  };
}

// ---------------------------------------------------------------------
//  시작 / 관리자 동작
// ---------------------------------------------------------------------
function exSyncStart() {
  if (!EX.syncOn) return;
  const net = EX.net, S = EX.cfg.supabase || {};
  EXS.sid = exsRand(); net.sid = EXS.sid;
  const want = (new URLSearchParams(location.search)).get('transport') || EX.cfg.transport || 'auto';
  // 'supabase' 를 명시했거나, 값이 일부라도 채워져 있으면 supabase 를 쓰려는 것으로 봄. 이때 설정이 잘못되면 local 로 몰래 바꾸지 않고 오류로 표시.
  const wantSb = want === 'supabase' || (want !== 'local' && !!(S.url || S.anonKey));
  const chk = EX.sbCheck(S);
  if (wantSb && chk.problems.length) {
    const msg = 'Supabase 설정 오류: ' + chk.problems[0];
    if (typeof console !== 'undefined') console.error('[exhibit] ' + msg + ' — 관리자 패널의 "연결 진단" 참고');
    EXS.tr = ExErrorTransport(msg);
  } else if (wantSb) {
    EXS.tr = ExSupabaseTransport(Object.assign({}, S, { url: chk.url, anonKey: chk.key }), EX.room);
  } else {
    EXS.tr = ExLocalTransport(EX.room);
  }
  net.transport = EXS.tr.name; net.status = 'connecting';
  net.role = EX.isController ? (EXS.tr.name === 'local' ? 'writer' : EXS.tr.name === 'config-error' ? 'reader' : '') : 'reader';

  EXS.tr.start(exOnMessage, exOnStatus, exOnAuth);
  // 저장된 방 상태 읽기 (출력: 늦게 접속해도 복원, 조작: 새로고침 후에도 방 유지)
  setTimeout(() => exLoadPersisted(true), 250);
  if (!EX.isController && EXS.tr.name === 'local') setTimeout(() => EXS.tr.send({ t: 'hello', sid: 'd' + EXS.sid, ts: Date.now() }), 400);

  // 소식이 오래 끊기면 저장본을 다시 읽음 (하트비트 유실 보호)
  setInterval(() => {
    if (EX.isController && net.role !== 'reader') return;
    const stale = (exsCfg().staleMs || 8000);
    if (Date.now() - net.lastMsgAt > stale && EXS.tr) exLoadPersisted(false);
  }, 5000);

  // 조작 기기: 숨겨지거나 닫힐 때 마지막 상태를 저장하고 놓기 상태 정리
  window.addEventListener('pagehide', () => { if (EX.isController && net.role !== 'reader' && EXS.tr && EXS.tr.canPersist()) { try { exsPersist(exSerialize(), true); } catch (e) { /* 무시 */ } } });

  EX.actions.login = async (email, pw) => {
    try { if (!email || !pw) throw new Error('이메일과 비밀번호를 입력'); await EXS.tr.login(email, pw); EX.logErr('로그인 요청 완료'); }
    catch (e) { EX.logErr('로그인 실패: ' + (e && e.message || e)); }
  };
  EX.actions.logout = async () => { try { await EXS.tr.logout(); } catch (e) { EX.logErr('로그아웃 실패: ' + e.message); } };
  EX.actions.pushFull = () => { EXS.needFull = true; EXS.forceHard = true; };
  EX.actions.reset = () => {
    if (!(EX.isController || EX.mode === 'standalone')) return;
    resetAll();
    EX.epoch = Date.now();
    EXS.needFull = true; EXS.forceHard = true; EXS.last = null;
    EX.logErr('전체 초기화 실행');
  };
}

// 독립 실행에서도 관리자 패널의 초기화 버튼이 동작하도록
window.addEventListener('DOMContentLoaded', () => {
  if (!EX.syncOn) {
    EX.actions.reset = () => { if (typeof resetAll === 'function') { resetAll(); EX.epoch = Date.now(); } };
  }
});
