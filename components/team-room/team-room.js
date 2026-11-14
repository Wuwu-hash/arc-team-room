// Arc · Team room (3D)
// The onboarding scene: a room that rebuilds as the team size changes, with the firm name
// drawn live on the name stand. Framework-free; React users can use TeamRoom.jsx instead.
//
//   import { createTeamRoom } from './team-room.js';
//   const room = createTeamRoom(el, { modelsUrl: '/models/arc-room/' });
//   room.setFirmName('Harrington & Co');   // call on every keystroke
//   room.setTier(1);                       // 0 Just me · 1 2–4 · 2 5–10 · 3 11+
//   room.setSeated(1);                     // people sitting (1 = just you; step 04 raises this)
//   room.setLogo(url);                     // firm logo on the stand (null = initials)
//   room.destroy();                        // on unmount
//
// Drag (or arrow keys when focused) to turn the room. It settles back to the default view
// a few seconds after you let go. Pass { interactive: false } to turn that off.
//
// Needs: three@0.160.x (npm i three@0.160.0) and the .glb files served from modelsUrl.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export const TIERS = ['Just me', '2–4', '5–10', '11+'];

export function createTeamRoom(container, opts = {}) {
  const o = {
    modelsUrl: '/models/arc-room/',
    firmName: '',
    tier: 1,
    seated: 1,
    background: null,            // null = transparent, so it sits on whatever panel is behind it
    fontFamily: 'Geist, system-ui, sans-serif',
    accent: '#5983f6',
    interactive: true,
    logo: null,                  // image URL for the stand's badge; null draws the firm's initials
    sign: true,                  // false hides the name stand (step 01, before there's a firm)
    zoom: 1,                     // >1 fills more of the frame (a small card); 1 leaves the usual margin
    shift: 0,                    // moves the room down the frame, as a share of its height (0.1 = a tenth)
    onReady: () => {},
    ...opts,
  };
  const base = o.modelsUrl.endsWith('/') ? o.modelsUrl : o.modelsUrl + '/';
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let disposed = false, raf = 0, ready = false;
  let pending = { firmName: o.firmName, tier: o.tier, seated: o.seated, logo: o.logo, sign: o.sign !== false };

  // ---------- renderer, camera, light
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  canvas.setAttribute('role', 'img');
  container.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: o.background == null });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (o.background == null) renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  if (o.background != null) scene.background = new THREE.Color(o.background);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const target = new THREE.Vector3(0, 0.35, 0);
  const dir0 = new THREE.Vector3(1, 0.95, 1.25).normalize();
  const YAW0 = Math.atan2(dir0.x, dir0.z), PITCH0 = Math.asin(dir0.y);
  function placeCamera(yaw, pitch) {
    camera.position.set(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)).multiplyScalar(30).add(target);
    camera.lookAt(target);
  }
  placeCamera(YAW0, PITCH0);

  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x1a1a1a, 1.15));
  const sun = new THREE.DirectionalLight(0xffffff, 2.0);
  sun.position.set(-4, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; scene.add(sun);
  const rim = new THREE.DirectionalLight(0x7f9cff, 0.7); rim.position.set(5, 4, -6); scene.add(rim);

  // ---------- springs (all motion is spring-driven, so it can be interrupted mid-way)
  class Spring { constructor(v, k = 120, c = 22) { this.v = v; this.t = v; this.vel = 0; this.k = k; this.c = c; }
    step(dt) { if (reduce) { this.v = this.t; this.vel = 0; return; } const a = this.k * (this.t - this.v) - this.c * this.vel; this.vel += a * dt; this.v += this.vel * dt; } }

  // ---------- tiers
  const TABLE = [{ w: 1.4, d: 0.69, h: 0 }, { w: 1.7, d: 1.7, h: 0.76 }, { w: 3.5, d: 1.55, h: 0.76 }, { w: 4.8, d: 1.67, h: 0.78 }];
  const FLOOR = [{ w: 3.2, d: 2.8 }, { w: 3.9, d: 3.9 }, { w: 5.9, d: 3.9 }, { w: 7.4, d: 4.6 }];
  const VIEW = [3.7, 4.2, 5.6, 6.9];
  const PERSON_H = 1.25, CHAIR_H = 0.95, MAX = 16;
  function layout(t) {
    const P = [], face = (x, z) => Math.atan2(-x, -z), T = TABLE[t];
    if (t === 0) P.push([0, -0.72, 0]);
    if (t === 1) [45, 135, 225, 315].forEach(a => { const ra = a * Math.PI / 180, x = Math.cos(ra) * 1.15, z = Math.sin(ra) * 1.15; P.push([x, z, face(x, z)]); });
    if (t === 2) { const z = T.d / 2 + 0.36; [-1.25, -0.42, 0.42, 1.25].forEach(x => { P.push([x, z, Math.PI]); P.push([x, -z, 0]); }); P.push([T.w / 2 + 0.32, 0, -Math.PI / 2]); P.push([-T.w / 2 - 0.32, 0, Math.PI / 2]); }
    if (t === 3) { const z = T.d / 2 + 0.36; [-2, -1.2, -0.4, 0.4, 1.2, 2].forEach(x => { P.push([x, z, Math.PI]); P.push([x, -z, 0]); }); [-0.4, 0.4].forEach(zz => { P.push([T.w / 2 + 0.32, zz, -Math.PI / 2]); P.push([-T.w / 2 - 0.32, zz, Math.PI / 2]); }); }
    return P;
  }

  // ---------- name stand texture
  const signCanvas = document.createElement('canvas'); signCanvas.width = 1024; signCanvas.height = 256;
  const signTex = new THREE.CanvasTexture(signCanvas); signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = 4;
  const roundRect = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  // the uploaded logo, once decoded; drawSign falls back to initials while it's null
  let logoImg = null;
  function loadLogo(url) {
    if (!url) { logoImg = null; if (ready) drawSign(pending.firmName); return; }
    const img = new Image();
    img.onload = () => { if (disposed || pending.logo !== url) return; logoImg = img; if (ready) drawSign(pending.firmName); };
    img.src = url;
  }
  loadLogo(pending.logo);
  function drawSign(name) {
    const W = signCanvas.width, H = signCanvas.height, g = signCanvas.getContext('2d'); g.clearRect(0, 0, W, H);
    const clean = (name || '').trim();
    const initials = (clean.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).slice(0, 2).map(w => [...w][0]).join('') || '·').toUpperCase();
    const b = Math.round(H * 0.42), bx = Math.round(W * 0.06), by = Math.round((H - b) / 2);
    if (logoImg) {   // logo badge: white tile, image cover-fitted and clipped to the rounded square
      g.save(); roundRect(g, bx, by, b, b, b * 0.24); g.clip(); g.fillStyle = '#fff'; g.fillRect(bx, by, b, b);
      const k = Math.max(b / logoImg.naturalWidth, b / logoImg.naturalHeight), iw = logoImg.naturalWidth * k, ih = logoImg.naturalHeight * k;
      g.drawImage(logoImg, bx + (b - iw) / 2, by + (b - ih) / 2, iw, ih); g.restore();
    } else {
      g.fillStyle = o.accent; roundRect(g, bx, by, b, b, b * 0.24); g.fill();
      g.fillStyle = '#fff'; g.font = `600 ${Math.round(b * 0.44)}px ${o.fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(initials, bx + b / 2, H / 2 + 2);
    }
    g.textBaseline = 'middle';
    const tx = bx + b + Math.round(W * 0.045), maxW = W - tx - Math.round(W * 0.05); let fsz = Math.round(H * 0.3);
    let t = clean || 'Your firm'; g.textAlign = 'left'; g.fillStyle = clean ? '#f2f2f2' : '#7f7f7f';
    g.font = `500 ${fsz}px ${o.fontFamily}`; while (g.measureText(t).width > maxW && fsz > H * 0.12) { fsz -= 2; g.font = `500 ${fsz}px ${o.fontFamily}`; }
    while (g.measureText(t).width > maxW && t.length > 1) t = t.slice(0, -2) + '…';
    g.fillText(t, tx, H / 2 + 2); signTex.needsUpdate = true;
  }

  // ---------- load models
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const NAMES = ['single-table', 'round-table', 'long-table', 'boardroom-table', 'platform', 'name-stand', 'plant', 'chair',
    'person-blue', 'person-coral', 'person-cobalt', 'person-yellow', 'person-purple', 'person-navy'];
  const V = () => new THREE.Vector3();
  function norm(root, rotY = 0) {
    root.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
    const p = new THREE.Group(); root.rotation.y = rotY; p.add(root); p.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(p), s = b.getSize(V()), c = b.getCenter(V());
    root.position.set(-c.x, -b.min.y, -c.z);
    const g = new THREE.Group(); g.add(p); g.userData.size = s; return g;
  }
  function backAngle(root) {
    root.updateMatrixWorld(true); const v = V(); let x = 0, z = 0, n = 0, maxY = -1e9;
    const each = fn => root.traverse(m => { if (m.isMesh) { const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i += 7) { v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); fn(v); } } });
    each(p => { maxY = Math.max(maxY, p.y); }); each(p => { if (p.y > maxY * 0.8) { x += p.x; z += p.z; n++; } });
    return Math.atan2(x / n, z / n);
  }

  let tables, floor, plant, sign, seats, tw, tier = pending.tier, timers = [];
  Promise.all(NAMES.map(n => loader.loadAsync(base + n + '.glb').then(g => [n, g.scene]))).then(list => {
    if (disposed) return;
    const R = Object.fromEntries(list);

    tables = ['single-table', 'round-table', 'long-table', 'boardroom-table'].map((n, t) => {
      const g = norm(R[n]), s = g.userData.size, k = TABLE[t].w / s.x, ky = TABLE[t].h ? TABLE[t].h / s.y : k;
      g.userData.k = [k, ky, k]; g.userData.vis = new Spring(0, 150, 20); g.visible = false; scene.add(g); return g;
    });
    floor = norm(R['platform'], Math.PI / 2); floor.position.y = -0.16; scene.add(floor);
    floor.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.setRGB(2.4, 2.45, 2.7); m.material.roughness = 0.9; } });
    plant = norm(R['plant']); plant.scale.setScalar(0.95 / plant.userData.size.y); scene.add(plant);

    // name stand: find its screen by raycasting from the front, lay the live label on it
    sign = norm(R['name-stand']); const SIGN_W = 1.05; sign.scale.setScalar(SIGN_W / sign.userData.size.x); scene.add(sign);
    {
      sign.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(sign.matrixWorld).invert();
      const b = new THREE.Box3().setFromObject(sign), rc = new THREE.Raycaster(), hits = [];
      for (let i = 0; i <= 60; i++) { const y = b.min.y + (b.max.y - b.min.y) * i / 60; rc.set(new THREE.Vector3(b.min.x + (b.max.x - b.min.x) * 0.3, y, b.max.z + 5), new THREE.Vector3(0, 0, -1));
        const h = rc.intersectObject(sign, true)[0]; if (h && h.face) { const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.z > 0.75) hits.push({ y, p: h.point, n }); } }
      hits.sort((a, c) => c.y - a.y); const panel = []; for (const h of hits) { if (panel.length && Math.abs(h.p.z - panel[panel.length - 1].p.z) > 0.04) break; panel.push(h); }
      const yTop = panel[0].y, yBot = panel[panel.length - 1].y, mid = panel[Math.floor(panel.length / 2)];
      const midY = (yTop + yBot) / 2, xL = b.min.x, xR = b.max.x, pw = (xR - xL) * 0.86, ph = (yTop - yBot) * 0.82;
      signCanvas.height = Math.round(1024 * ph / pw);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: signTex, transparent: true, toneMapped: false }));
      const hitAt = x => { rc.set(new THREE.Vector3(x, midY, b.max.z + 5), new THREE.Vector3(0, 0, -1)); const h = rc.intersectObject(sign, true)[0]; return h ? h.point : null; };
      const W0 = xR - xL, pA = hitAt(xL + W0 * 0.2) || mid.p, pB = hitAt(xR - W0 * 0.2) || mid.p;
      const tx = V().subVectors(pB, pA); if (tx.lengthSq() < 1e-6) tx.set(1, 0, 0); tx.normalize();
      const nz = mid.n.clone().addScaledVector(tx, -mid.n.dot(tx)).normalize(), up = V().crossVectors(nz, tx);
      plane.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tx, up, nz));
      plane.position.addVectors(pA, pB).multiplyScalar(0.5).addScaledVector(nz, 0.006);
      plane.applyMatrix4(inv); sign.add(plane);
    }
    sign.visible = pending.sign;

    // seats: each holds a seated person (all face +z already) and an empty chair; setSeated() picks which shows
    const people = NAMES.filter(n => n.startsWith('person')).map(n => { const g = new THREE.Group(), m = norm(R[n]); g.add(m); g.scale.setScalar(PERSON_H / m.userData.size.y); return g; });
    const chair = (() => { const c = norm(R['chair']); c.scale.setScalar(CHAIR_H / c.userData.size.y); const t = new THREE.Group(); t.add(c); t.rotation.y = Math.PI - backAngle(c); return t; })();
    seats = Array.from({ length: MAX }, (_, i) => {
      const g = new THREE.Group(), person = people[i % people.length].clone(), empty = chair.clone();
      g.add(person, empty); g.visible = false; scene.add(g);
      return { g, person, empty, x: new Spring(0), z: new Spring(0), rot: new Spring(0), s: new Spring(0, 220, 16), on: false, sit: new Spring(i < pending.seated ? 1 : 0, 180, 20) };
    });
    tw = { fw: new Spring(FLOOR[1].w, 70, 17), fd: new Spring(FLOOR[1].d, 70, 17), view: new Spring(VIEW[1], 60, 16) };

    drawSign(pending.firmName);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => !disposed && drawSign(pending.firmName));
    goTo(pending.tier, true);
    ready = true; o.onReady(); loop();
  }).catch(err => { console.error('[team-room] could not load models from', base, err); });

  // ---------- transitions
  const later = (ms, fn) => timers.push(setTimeout(fn, reduce ? 0 : ms));
  function setTable(t) { tables.forEach((g, i) => g.userData.vis.t = i === t ? 1 : 0); tw.fw.t = FLOOR[t].w; tw.fd.t = FLOOR[t].d; tw.view.t = VIEW[t]; }
  function nearAngle(cur, t) { let d = t - cur; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return cur + d; }
  function placeSeats(P) { P.forEach((p, i) => { const s = seats[i]; s.x.t = p[0]; s.z.t = p[1]; s.rot.t = nearAngle(s.rot.v, p[2]); }); }
  function goTo(t, instant = false) {
    timers.forEach(clearTimeout); timers = [];
    const P = layout(t), n = P.length, prev = seats.filter(s => s.on).length;
    if (instant) {
      setTable(t); Object.values(tw).forEach(s => { s.v = s.t; }); tables.forEach(g => { const v = g.userData.vis; v.v = v.t; });
      seats.forEach((s, i) => { s.on = i < n; s.s.v = s.s.t = s.on ? 1 : 0; if (s.on) { s.x.v = s.x.t = P[i][0]; s.z.v = s.z.t = P[i][1]; s.rot.v = s.rot.t = P[i][2]; } });
      tier = t; return;
    }
    if (n >= prev) {   // grow: table and floor first, then chairs pull up one by one
      setTable(t); later(120, () => placeSeats(P));
      for (let i = prev; i < n; i++) { const s = seats[i]; s.x.v = s.x.t = P[i][0]; s.z.v = s.z.t = P[i][1]; s.rot.v = s.rot.t = P[i][2]; }
      for (let i = prev; i < n; i++) later(380 + (i - prev) * 85, () => { seats[i].on = true; seats[i].s.t = 1; });
    } else {           // shrink: chairs leave first, then the table
      for (let i = prev - 1, k = 0; i >= n; i--, k++) later(k * 55, () => { seats[i].s.t = 0; seats[i].on = false; });
      later((prev - n) * 55 + 180, () => { setTable(t); placeSeats(P); });
    }
    tier = t;
  }

  // ---------- frame loop
  const clock = new THREE.Clock();
  function loop() {
    if (disposed) return;
    const dt = Math.min(clock.getDelta(), 1 / 30);
    Object.values(tw).forEach(s => s.step(dt));
    const fs = floor.userData.size; floor.scale.set(tw.fw.v / fs.x, 0.16 / fs.y, tw.fd.v / fs.z);
    tables.forEach(g => { const v = g.userData.vis; v.step(dt); const a = Math.max(0.0001, Math.min(1.05, v.v)), k = g.userData.k; g.visible = a > 0.01; g.scale.set(k[0] * a, k[1] * a, k[2] * a); });
    plant.position.set(-tw.fw.v / 2 + 0.45, 0, -tw.fd.v / 2 + 0.45);
    sign.position.set(-tw.fw.v / 2 + 0.75, 0, tw.fd.v / 2 - 0.4); sign.rotation.y = 0.67;
    seats.forEach(s => {
      s.x.step(dt); s.z.step(dt); s.rot.step(dt); s.s.step(dt); s.sit.step(dt);
      const sc = Math.max(0.0001, s.s.v); s.g.scale.setScalar(sc); s.g.visible = sc > 0.01;
      s.g.position.set(s.x.v, (1 - Math.min(1, sc)) * 0.25, s.z.v); s.g.rotation.y = s.rot.v;
      // person drops into the chair; the empty chair shrinks away underneath
      const k = Math.min(1, Math.max(0, s.sit.v));
      s.person.visible = k > 0.02; s.person.position.y = (1 - k) * 0.35; s.person.scale.setScalar(s.person.userData.k0 ??= s.person.scale.x); s.person.scale.multiplyScalar(Math.max(0.001, k));
      s.empty.visible = k < 0.98; s.empty.scale.setScalar((s.empty.userData.k0 ??= s.empty.scale.x) * Math.max(0.001, 1 - k));
    });
    view.yaw.step(dt); view.pitch.step(dt); placeCamera(view.yaw.v, view.pitch.v);
    // fit the room in any panel shape: tall panels get a wider view so nothing is cut off
    const A = (container.clientWidth || 4) / (container.clientHeight || 3), H = Math.max(tw.view.v, tw.view.v * (4 / 3) / A) / (o.zoom || 1);
    const d = H * (o.shift || 0); camera.top = H / 2 + d; camera.bottom = -H / 2 + d; camera.left = -H * A / 2; camera.right = H * A / 2; camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  }

  // ---------- drag to turn (turntable: full spin sideways, a little tilt, no zoom or pan)
  const view = { yaw: new Spring(YAW0, 90, 19), pitch: new Spring(PITCH0, 90, 19) };
  let drag = null, idle = 0;
  const PITCH_MIN = PITCH0 - 0.32, PITCH_MAX = Math.min(PITCH0 + 0.28, 1.35);
  const settleLater = () => { clearTimeout(idle); idle = setTimeout(() => {
    // back to the default view by the shortest way round
    const turns = Math.round((view.yaw.t - YAW0) / (2 * Math.PI)); view.yaw.t = YAW0 + turns * 2 * Math.PI; view.pitch.t = PITCH0; }, 2800); };
  const onDown = e => { if (!o.interactive || e.button > 0) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }; clearTimeout(idle); };
  const onMove = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved) { if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return; if (e.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx)) { drag = null; return; } // vertical swipe = page scroll
      drag.moved = true; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; }
    view.yaw.t -= dx * 0.009; view.pitch.t = Math.max(PITCH_MIN, Math.min(PITCH_MAX, view.pitch.t + dy * 0.004));
    drag.x = e.clientX; drag.y = e.clientY;
  };
  const onUp = e => { if (!drag || e.pointerId !== drag.id) return; drag = null; canvas.style.cursor = o.interactive ? 'grab' : ''; settleLater(); };
  const onKey = e => {
    if (!o.interactive) return;
    const step = { ArrowLeft: [0.35, 0], ArrowRight: [-0.35, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key]; if (!step) return;
    e.preventDefault(); view.yaw.t += step[0]; view.pitch.t = Math.max(PITCH_MIN, Math.min(PITCH_MAX, view.pitch.t + step[1])); settleLater();
  };
  if (o.interactive) { canvas.style.cursor = 'grab'; canvas.style.touchAction = 'pan-y'; canvas.tabIndex = 0; }
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp); canvas.addEventListener('keydown', onKey);

  const resize = () => renderer.setSize(container.clientWidth, container.clientHeight, false);
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  canvas.setAttribute('aria-label', o.interactive ? 'Your office, sized for your team. Drag or use the arrow keys to look around.' : 'Your office, sized for your team');

  // ---------- public API
  return {
    setFirmName(name) { pending.firmName = name ?? ''; if (ready) drawSign(pending.firmName); },
    setTier(t) { t = Math.max(0, Math.min(3, t | 0)); pending.tier = t; if (ready && t !== tier) goTo(t); },
    setLogo(url) { pending.logo = url || null; loadLogo(pending.logo); },
    setSign(show) { pending.sign = show !== false; if (ready) sign.visible = pending.sign; },
    setZoom(z) { o.zoom = z || 1; },
    setShift(v) { o.shift = v || 0; },
    setSeated(n) { pending.seated = n | 0; if (ready) seats.forEach((s, i) => { s.sit.t = i < pending.seated ? 1 : 0; }); },
    get ready() { return ready; },
    destroy() {
      disposed = true; cancelAnimationFrame(raf); timers.forEach(clearTimeout); clearTimeout(idle); ro.disconnect();
      scene.traverse(m => { if (m.isMesh) { m.geometry?.dispose(); [].concat(m.material).forEach(mt => { mt?.map?.dispose(); mt?.dispose(); }); } });
      signTex.dispose(); renderer.dispose(); canvas.remove();
    },
  };
}
