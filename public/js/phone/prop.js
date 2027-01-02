// 다른 사원(과 3인칭의 나)이 들고 있는 사내폰·카메라·셀카봉을 3D 로 그린다.
// 상태 값: 'p' 사내폰 보기 | 'c' 뒷카메라 | 's' 셀카봉 | 'r' 뒷카메라 녹화 | 'v' 셀카봉 녹화 | null 안 듦
import * as THREE from 'three';

const VALID = new Set(['p', 'c', 's', 'r', 'v']);

// 모든 사원이 공유하는 기하와 재질 (메모리·드로우 부담 최소화)
let shared = null;
function assets() {
  if (shared) return shared;
  const cyl = (r1, r2, len, seg = 8) => { const g = new THREE.CylinderGeometry(r1, r2, len, seg); g.rotateX(Math.PI / 2); return g; };
  shared = {
    geo: {
      body: new THREE.BoxGeometry(0.095, 0.178, 0.015),
      screen: new THREE.PlaneGeometry(0.083, 0.158),
      island: new THREE.BoxGeometry(0.036, 0.044, 0.008),
      lens: cyl(0.008, 0.008, 0.006, 8),
      rec: new THREE.SphereGeometry(0.013, 8, 8),
      flash: new THREE.SphereGeometry(0.09, 10, 8),
      grip: cyl(0.017, 0.019, 0.16, 8),
      collar: cyl(0.0205, 0.0205, 0.014, 8),
      shaft1: cyl(0.0095, 0.011, 1, 8),
      shaft2: cyl(0.0065, 0.008, 1, 8),
      clamp: new THREE.BoxGeometry(0.046, 0.024, 0.034),
    },
    mat: {
      body: new THREE.MeshLambertMaterial({ color: '#1b1d24', emissive: '#0a0b0e' }),
      island: new THREE.MeshLambertMaterial({ color: '#111217' }),
      lens: new THREE.MeshLambertMaterial({ color: '#cfd6e4', emissive: '#2a303d' }),
      screenPhone: new THREE.MeshBasicMaterial({ color: '#dceeff' }),
      screenCam: new THREE.MeshBasicMaterial({ color: '#9ee2ff' }),
      screenRec: new THREE.MeshBasicMaterial({ color: '#ffd0d0' }),
      rec: new THREE.MeshBasicMaterial({ color: '#ff2b2b' }),
      flash: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }),
      grip: new THREE.MeshLambertMaterial({ color: '#1c1e24', emissive: '#0c0d10' }),
      rod1: new THREE.MeshLambertMaterial({ color: '#9ea5b3', emissive: '#1e2129' }),
      rod2: new THREE.MeshLambertMaterial({ color: '#dce1ea', emissive: '#2a2e38' }),
    },
  };
  return shared;
}

function makeRig() {
  const { geo, mat } = assets();
  const root = new THREE.Group(); root.visible = false;

  // 스마트폰 (+Z: 화면, -Z: 뒷면 카메라)
  const phone = new THREE.Group();
  const body = new THREE.Mesh(geo.body, mat.body);
  const screen = new THREE.Mesh(geo.screen, mat.screenPhone); screen.position.z = 0.0085;
  const island = new THREE.Mesh(geo.island, mat.island); island.position.set(0.022, 0.052, -0.009);
  const lens1 = new THREE.Mesh(geo.lens, mat.lens); lens1.position.set(0.022, 0.062, -0.013);
  const lens2 = new THREE.Mesh(geo.lens, mat.lens); lens2.position.set(0.022, 0.042, -0.013);
  const recFront = new THREE.Mesh(geo.rec, mat.rec); recFront.position.set(-0.028, 0.064, 0.013); recFront.visible = false;
  const recBack = new THREE.Mesh(geo.rec, mat.rec); recBack.position.set(-0.028, 0.064, -0.013); recBack.visible = false;
  const flash = new THREE.Mesh(geo.flash, mat.flash.clone()); flash.visible = false;
  for (const m of [body, screen, island, lens1, lens2, recFront, recBack, flash]) { m.frustumCulled = false; phone.add(m); }

  // 3D 셀카봉 (+Z 축으로 0 → d 뻗는다)
  const stick = new THREE.Group(); stick.visible = false;
  const grip = new THREE.Mesh(geo.grip, mat.grip); grip.position.z = 0.08;
  const collar = new THREE.Mesh(geo.collar, mat.rod2); collar.position.z = 0.165;
  const shaft1 = new THREE.Mesh(geo.shaft1, mat.rod1);
  const shaft2 = new THREE.Mesh(geo.shaft2, mat.rod2);
  const clamp = new THREE.Mesh(geo.clamp, mat.grip);
  for (const m of [grip, collar, shaft1, shaft2, clamp]) { m.frustumCulled = false; stick.add(m); }

  root.add(phone, stick);
  return { root, phone, screen, recFront, recBack, flash, stick, shaft1, shaft2, clamp, t: 0, flashT: 0 };
}

export function createPhoneProp(c) {
  const { G, net, me, people, hidden, audio, scene } = c;
  const rigs = new Map();
  const hand = new THREE.Vector3(), tip = new THREE.Vector3();
  const dead = (e) => hidden.has(e.id);

  function dropRig(e) {
    const q = rigs.get(e);
    if (!q) return;
    q.root.parent?.remove(q.root);
    q.flash.material.dispose();
    rigs.delete(e);
  }

  function rigOf(e) {
    let q = rigs.get(e);
    if (!q) {
      q = makeRig();
      scene?.add(q.root);
      rigs.set(e, q);
    } else if (scene && q.root.parent !== scene) {
      scene.add(q.root);
    }
    return q;
  }

  function set(v) {
    const next = VALID.has(v) ? v : null;
    if ((me.ph || null) === next) return;
    me.ph = next;
    if (!net.solo) net.send({ t: 'ph', v: next });
  }

  function snap() {
    if (!net.solo) net.send({ t: 'do', k: 'snap', n: 0 });
  }

  let sweepN = 0;
  function updateOne(e, dt, view, mat) {
    const v = e.ph, a = e.actor;
    // 본인의 뷰파인더(G.lens)가 켜져 있을 때는 뷰파인더 자체 1인칭 셀카봉을 쓰므로 3인칭 모델은 숨긴다
    const hideMe = e === me && (view === 1 || Boolean(G.lens));
    if (!v || !a || !a.root.visible || hideMe || (e !== me && (e.f !== me.f || dead(e)))) {
      const q = rigs.get(e);
      if (q) q.root.visible = false;
      return;
    }
    const q = rigOf(e);
    q.root.visible = true;
    q.t += dt;
    const isSelfie = v === 's' || v === 'v';
    const isRec = v === 'r' || v === 'v';
    const isCam = v !== 'p';

    q.screen.material = isRec ? mat.screenRec : isCam ? mat.screenCam : mat.screenPhone;
    const blink = isRec && Math.sin(q.t * 8) > -0.25;
    q.recFront.visible = blink;
    q.recBack.visible = blink;

    if (q.flashT > 0) {
      q.flashT = Math.max(0, q.flashT - dt * 5.5);
      q.flash.visible = q.flashT > 0;
      q.flash.position.set(0, 0.05, isSelfie ? 0.03 : -0.03);
      const s = 0.5 + q.flashT * 1.4;
      q.flash.scale.set(s, s, s);
      q.flash.material.opacity = q.flashT * 0.9;
    } else {
      q.flash.visible = false;
    }

    const h = e.heading ?? Math.PI;
    const sc = e.disguise ? 1 : (a.morphScale ?? 1);
    const propSc = Math.max(0.5, Math.min(1.4, 0.3 + 0.7 * sc));
    const fx = Math.sin(h), fz = Math.cos(h);
    const rx = -fz, rz = fx; // 캐릭터의 오른손 방향
    const sit = e.pose === 'sit' || e.s != null;
    const hop = (a.u?.uHop?.value || 0) * sc;
    const moveAmt = e.move ? (e.move === 2 ? 1.35 : 1) : 0;
    const bob = (moveAmt ? Math.sin(q.t * 7.5) * 0.024 * moveAmt : Math.sin(q.t * 2.1) * 0.006) * sc;
    const baseY = e.pos.y + (sit ? (sc <= 0.65 ? 0.36 * sc : 0.68 * sc) : 0.90 * sc) + hop;
    q.phone.scale.setScalar(propSc);

    if (isSelfie) {
      q.stick.visible = true;
      const swayX = (moveAmt ? Math.cos(q.t * 3.75) * 0.025 * moveAmt : Math.sin(q.t * 1.4) * 0.008) * sc;
      const handY = e.pos.y + (sit ? (sc <= 0.65 ? 0.24 * sc : 0.62 * sc) : 0.54 * sc) + hop;
      hand.set(e.pos.x + rx * 0.21 * sc + fx * 0.08 * sc, handY + bob * 0.25, e.pos.z + rz * 0.21 * sc + fz * 0.08 * sc);
      tip.set(e.pos.x + fx * (0.35 + 0.8 * sc) + rx * (0.20 * sc + swayX), baseY + 0.44 * sc + bob, e.pos.z + fz * (0.35 + 0.8 * sc) + rz * (0.20 * sc + swayX));
      const d = hand.distanceTo(tip);
      q.stick.position.copy(hand);
      q.stick.lookAt(tip);
      const start = 0.17, end = Math.max(start + 0.08, d - 0.02), mid = start + (end - start) * 0.48;
      const len1 = Math.max(0.04, mid - start), len2 = Math.max(0.04, end - mid + 0.02);
      q.shaft1.scale.set(1, 1, len1); q.shaft1.position.z = start + len1 / 2;
      q.shaft2.scale.set(1, 1, len2); q.shaft2.position.z = mid - 0.01 + len2 / 2;
      q.clamp.position.z = end;

      q.phone.position.copy(tip);
      q.phone.lookAt(e.pos.x, baseY + 0.22 * sc, e.pos.z);
    } else {
      q.stick.visible = false;
      if (isCam) {
        // 뒷카메라 촬영: 눈높이 앞으로 들어 올려 뒷면 렌즈가 정면을 향한다
        q.phone.position.set(e.pos.x + fx * 0.36 * sc + rx * 0.04 * sc, baseY + 0.18 * sc + bob * 0.5, e.pos.z + fz * 0.36 * sc + rz * 0.04 * sc);
        q.phone.lookAt(e.pos.x, baseY + 0.18 * sc, e.pos.z);
      } else {
        // 사내폰 보기: 가슴 앞에서 화면이 얼굴 쪽을 향하게 살짝 눕혀 든다
        q.phone.position.set(e.pos.x + fx * 0.27 * sc + rx * 0.05 * sc, baseY - 0.02 * sc + bob * 0.5, e.pos.z + fz * 0.27 * sc + rz * 0.05 * sc);
        q.phone.lookAt(e.pos.x, baseY + 0.42 * sc, e.pos.z);
      }
    }
  }

  function update(dt, view) {
    if (!me.ph && !rigs.size && !people.size) return;
    const { mat } = assets();
    updateOne(me, dt, view, mat);
    for (const e of people.values()) if (e.ph || rigs.has(e)) updateOne(e, dt, view, mat);
    if (rigs.size > 1 && ++sweepN >= 30) {
      sweepN = 0;
      for (const e of rigs.keys()) if (e !== me && people.get(e.id) !== e) dropRig(e);
    }
  }

  const later = (f) => (m) => setTimeout(f, 0, m);
  const put = (id, v) => { const e = people.get(id); if (e) e.ph = VALID.has(v) ? v : null; };
  net.on('ph', (m) => put(m.id, m.v));
  net.on('do', (m) => {
    if (m.k !== 'snap') return;
    const e = people.get(m.id);
    if (!e || dead(e) || e.f !== me.f) return;
    const q = rigs.get(e);
    if (q) q.flashT = 1;
    audio.play('camera_shutter', { x: e.pos.x, z: e.pos.z, gain: 0.45 });
  });
  net.on('floor', later((m) => put(m.id, m.ph)));
  net.on('join', later((m) => put(m.p.id, m.p.ph)));
  net.on('welcome', later((m) => {
    for (const p of m.people) put(p.id, p.ph);
    if (me.ph && !net.solo) net.send({ t: 'ph', v: me.ph });
  }));

  function reset() {
    me.ph = null;
    for (const e of [...rigs.keys()]) dropRig(e);
    for (const e of people.values()) e.ph = null;
  }

  return { set, snap, update, reset };
}
