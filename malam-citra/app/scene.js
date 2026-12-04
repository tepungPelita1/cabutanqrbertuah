// Three.js beach stage for the Malam Citra backdrop: the banner's sun, clouds, palms,
// fairy bulbs (no wire), rolling sea, fish, lifebuoy and starfish, as layered 3D planes.
import * as THREE from './vendor/three.module.min.js';

const C = { paper: 0xfbe8cc, cream: 0xfff6e6, red: 0xd71f30, orange: 0xf08a24, sun: 0xf6a623, sun2: 0xffc94d,
  sea1: 0xa9dfe2, sea2: 0x4fa8c2, sea3: 0x2a6fa3, leaf: 0x2f8a5a, leafD: 0x1d6b42, leafL: 0x5fb67e, shell: 0xf4a08a };
const CAM_Z = 20, FOV = 30;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const flat = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, ...extra });
function leafShape() {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(80, 30, 190, 20, 300, -30); s.bezierCurveTo(190, -10, 90, -20, 0, 0); return s;
}

export function startScene(canvas, { reducedMotion = false } = {}) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false }); }
  catch (e) { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  // Draw an SVG-style picture onto a canvas at 8x its viewBox and use it as a crisp, mip-mapped plane.
  function sprite([vx, vy, vw, vh], worldW, paint) {
    const k = 8, c = document.createElement('canvas'); c.width = Math.round(vw * k); c.height = Math.round(vh * k);
    const g = c.getContext('2d'); g.scale(k, k); g.translate(-vx, -vy); paint(g);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldW * vh / vw), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    return m;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(C.paper);
  const cam = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 100); cam.position.set(0, 0, CAM_Z);
  const visH = z => 2 * (CAM_Z - z) * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  let aspect = 16 / 9;
  const at = (obj, fx, fy, z) => { const h = visH(z), w = h * aspect; obj.position.set(fx * w, fy * h, z); return obj; };
  const placers = []; const place = (obj, fx, fy, z) => { placers.push(() => { at(obj, fx, fy, z); obj.userData.base = obj.position.clone(); }); return obj; };
  const anim = [];

  // backdrop: cream grid paper with a peach glow top-right
  const bgTex = canvasTex(1024, 576, (g, w, h) => {
    const lin = g.createLinearGradient(0, 0, 0, h); lin.addColorStop(0, '#f9dcc0'); lin.addColorStop(0.4, '#fbe8cc'); lin.addColorStop(1, '#fbe3c4'); g.fillStyle = lin; g.fillRect(0, 0, w, h);
    const rad = g.createRadialGradient(w * 0.92, h * 0.08, 10, w * 0.92, h * 0.08, w * 0.45); rad.addColorStop(0, 'rgba(244,150,140,.55)'); rad.addColorStop(1, 'rgba(244,150,140,0)'); g.fillStyle = rad; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(214,160,110,.18)'; g.lineWidth = 1; for (let x = 0; x < w; x += 24) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke(); } for (let y = 0; y < h; y += 24) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: bgTex }));
  scene.add(bg); placers.push(() => { const h = visH(-8) * 1.15; bg.scale.set(h * aspect, h, 1); bg.position.set(0, 0, -8); });

  // sun with rotating rays and cream stripes
  const sun = new THREE.Group(), rays = new THREE.Group();
  for (let i = 0; i < 18; i++) {
    const tri = new THREE.Shape(); tri.moveTo(-0.14, 1.5); tri.lineTo(0, 2.15); tri.lineTo(0.14, 1.5);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(tri), flat(i % 2 ? C.sun : C.sun2)); m.rotation.z = i / 18 * Math.PI * 2; rays.add(m);
  }
  const sunTex = canvasTex(256, 256, (g, w) => { const r = g.createRadialGradient(w * 0.4, w * 0.35, 4, w / 2, w / 2, w / 2); r.addColorStop(0, '#ffe08a'); r.addColorStop(1, '#f29a1f'); g.fillStyle = r; g.beginPath(); g.arc(w / 2, w / 2, w / 2, 0, 7); g.fill(); });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.3, 64), new THREE.MeshBasicMaterial({ map: sunTex }));
  sun.add(rays, disc);
  [[0.66, 0.12], [0.92, 0.12], [1.3, 0.42]].forEach(([y, hh]) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(3, hh), flat(C.paper)); s.position.set(0, -y, 0.01); sun.add(s); });
  scene.add(place(sun, -0.39, 0.29, -4)); sun.scale.setScalar(1.25);
  anim.push(t => { rays.rotation.z = -t * 0.1; });

  // clouds
  [[-0.24, 0.42, -3, 1], [0.24, 0.33, -3.5, 1.3]].forEach(([fx, fy, z, s], i) => {
    const cl = sprite([-6, -12, 162, 58], 2.1 * s, g => {
      const p = new Path2D('M0 40a30 30 0 0130-30 40 40 0 0175-5 30 30 0 0145 35z');
      g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = '#e6cdb3'; g.fillStyle = '#fff'; g.fill(p); g.stroke(p);
    });
    scene.add(place(cl, fx, fy, z));
    anim.push(t => { cl.position.x = cl.userData.base.x + Math.sin(t * 0.12 + i * 2) * 0.5; });
  });

  // palm leaves, swaying
  function palm(fx, fy, z, flip, angles) {
    const grp = new THREE.Group(), sway = new THREE.Group(); grp.add(sway);
    angles.forEach(([deg, sc]) => {
      const l = new THREE.Group(); const body = new THREE.Mesh(new THREE.ShapeGeometry(leafShape(), 24), flat(C.leaf)); l.add(body);
      for (let k = 1; k <= 6; k++) { const v = new THREE.Mesh(new THREE.PlaneGeometry(4, 32), flat(C.leafL)); v.position.set(k * 40, 6 - k * 3, 0.01); v.rotation.z = 0.2; l.add(v); }
      const rib = new THREE.Mesh(new THREE.PlaneGeometry(300, 4), flat(C.leafD)); rib.position.set(150, -12, 0.02); rib.rotation.z = -0.1; l.add(rib);
      l.scale.setScalar(0.011 * sc); l.rotation.z = THREE.MathUtils.degToRad(deg); sway.add(l);
    });
    if (flip) grp.scale.x = -1;
    scene.add(place(grp, fx, fy, z)); const ph = Math.random() * 6;
    anim.push(t => { sway.rotation.z = Math.sin(t * 0.6 + ph) * 0.06; });
  }
  palm(-0.5, -0.12, -2, false, [[25, 1], [5, 0.9], [-15, 0.8]]);
  palm(0.5, 0.46, -2, true, [[-10, 1], [-30, 0.85], [-50, 0.75]]);

  // fairy bulbs along a curve, blinking (no wire)
  const BC = [0xffd36b, C.red, C.sea2, C.cream, C.orange], bulbs = [];
  for (let i = 0; i < 24; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), flat(BC[i % 5]));
    const fx = -0.5 + i / 23, fy = 0.455 - Math.abs(Math.sin((fx + 0.5) * Math.PI * 3.6)) * 0.06;
    scene.add(place(m, fx, fy, -1)); bulbs.push(m);
  }
  anim.push(t => bulbs.forEach((b, i) => { const s = 0.75 + 0.35 * (0.5 + 0.5 * Math.sin(t * 3.9 - (i % 5) * 1.25)); b.scale.setScalar(s); }));

  // twinkling sparkles
  const spkTex = canvasTex(64, 64, (g) => { g.fillStyle = '#f6c94e'; g.beginPath(); g.moveTo(32, 2); g.quadraticCurveTo(32, 32, 62, 32); g.quadraticCurveTo(32, 32, 32, 62); g.quadraticCurveTo(32, 32, 2, 32); g.quadraticCurveTo(32, 32, 32, 2); g.fill(); });
  const sparks = [];
  [[0.27, 0.2], [0.31, 0.13], [-0.31, -0.12], [0.06, 0.4], [-0.08, 0.38], [0.42, 0.05], [-0.2, 0.05]].forEach(([fx, fy], i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: spkTex, transparent: true, depthWrite: false }));
    scene.add(place(m, fx, fy, -1.5)); sparks.push([m, i * 1.7]);
  });
  anim.push(t => sparks.forEach(([m, p]) => { const a = 0.3 + 0.7 * Math.abs(Math.sin(t * 1.2 + p)); m.material.opacity = a; m.scale.setScalar(0.6 + 0.4 * a); m.rotation.z = t * 0.3 + p; }));

  // sea: three rolling strips + dashed foam line
  const waves = [];
  function wave(color, topFy, amp, len, speed, z, segs = 160) {
    const geo = new THREE.PlaneGeometry(1, 1, segs, 1), m = new THREE.Mesh(geo, flat(color)); scene.add(m);
    const w = { m, geo, topFy, amp, len, speed, z, segs, W: 0, top: 0 };
    placers.push(() => { const h = visH(z); w.W = h * aspect * 1.1; w.top = topFy * h; const bottom = -0.5 * h - 0.5; const p = geo.attributes.position;
      for (let i = 0; i <= segs; i++) { p.setX(i, -w.W / 2 + i / segs * w.W); p.setX(i + segs + 1, -w.W / 2 + i / segs * w.W); p.setY(i + segs + 1, bottom); } p.needsUpdate = true; m.position.z = z; });
    waves.push(w); return w;
  }
  const yAt = (w, x, t) => w.top + w.amp * Math.sin(x / w.len * Math.PI * 2 + t * w.speed);
  wave(C.sea1, -0.3, 0.17, 3.2, 0.9, 0.2);
  const midW = wave(C.sea2, -0.35, 0.16, 3.8, -1.1, 0.4);
  wave(C.sea3, -0.42, 0.14, 4.6, 1.4, 0.8);
  const dashes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.05), flat(C.cream), 90); dashes.position.z = 0.41; scene.add(dashes);
  const dm = new THREE.Object3D();
  function updateSea(t) {
    for (const w of waves) { const p = w.geo.attributes.position; for (let i = 0; i <= w.segs; i++) p.setY(i, yAt(w, p.getX(i), t)); p.needsUpdate = true; }
    for (let i = 0; i < 90; i++) { const x = -midW.W / 2 + i / 89 * midW.W, y = yAt(midW, x, t) - 0.28, dy = yAt(midW, x + 0.05, t) - yAt(midW, x - 0.05, t);
      dm.position.set(x, y, 0); dm.rotation.z = Math.atan2(dy, 0.1); dm.updateMatrix(); dashes.setMatrixAt(i, dm.matrix); }
    dashes.instanceMatrix.needsUpdate = true;
  }

  // swimmers and floaters: drawn as high-res sprites from the design's own SVG paths, so edges stay crisp
  const swimmers = [];
  const RED = '#d71f30', ORANGE = '#f08a24', CREAM = '#fff6e6';
  function fish(color, fy, z, size, speed, start) {
    const f = sprite([-42, -36, 154, 72], 1.8 * size, g => {
      g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = CREAM; g.fillStyle = color;
      for (const d of ['M-4 0l-30-22v44z', 'M0 0c30-28 80-26 100 0-20 26-70 28-100 0z']) { const p = new Path2D(d); g.stroke(p); g.fill(p); }
      g.fillStyle = '#fff'; g.beginPath(); g.arc(70, -4, 9, 0, 7); g.fill();
      g.fillStyle = '#3a1a12'; g.beginPath(); g.arc(72, -4, 4, 0, 7); g.fill();
    });
    scene.add(f); swimmers.push({ f, fy, z, speed, start, x: start, ph: Math.random() * 6 });
  }
  fish(RED, -0.38, 0.6, 1, 0.35, -0.2);
  fish(ORANGE, -0.44, 0.9, 0.7, 0.5, 0.15);
  fish(RED, -0.36, 0.6, 0.8, 0.28, 0.4);
  const buoy = sprite([-70, -70, 140, 140], 1.75, g => {
    g.lineWidth = 32; g.strokeStyle = CREAM; g.beginPath(); g.arc(0, 0, 52, 0, 7); g.stroke();
    g.lineWidth = 26; g.strokeStyle = '#fff'; g.beginPath(); g.arc(0, 0, 52, 0, 7); g.stroke();
    g.strokeStyle = RED; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(0, 0, 52, k * Math.PI / 2, k * Math.PI / 2 + Math.PI / 4); g.stroke(); }
  });
  scene.add(place(buoy, 0.24, -0.39, 0.6));
  const star = sprite([1462, 754, 138, 128], 1.9, g => {
    const p = new Path2D('M1530 760l18 42 46 2-36 28 14 44-42-26-40 26 14-44-36-28 46-2z');
    g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = CREAM; g.fillStyle = ORANGE; g.stroke(p); g.fill(p);
    g.fillStyle = 'rgba(255,246,230,.7)'; [[1530, 790], [1515, 815], [1545, 815], [1530, 835], [1505, 840], [1555, 840]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); });
  });
  scene.add(place(star, 0.46, -0.4, 0.9));
  const shell = sprite([54, 794, 132, 72], 1.6, g => {
    const p = new Path2D('M60 860a60 60 0 01120 0z');
    g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = CREAM; g.fillStyle = '#f4a08a'; g.stroke(p); g.fill(p);
    g.lineWidth = 3; g.strokeStyle = 'rgba(255,246,230,.85)'; for (let k = 1; k < 6; k++) { const a = Math.PI + k * Math.PI / 6; g.beginPath(); g.moveTo(120, 860); g.lineTo(120 + Math.cos(a) * 54, 860 + Math.sin(a) * 54); g.stroke(); }
  });
  scene.add(place(shell, -0.44, -0.45, 0.9));
  anim.push(t => {
    buoy.rotation.z = Math.sin(t * 0.8) * 0.15; buoy.position.y = buoy.userData.base.y + Math.sin(t * 1.6) * 0.1;
    star.rotation.z = Math.sin(t * 0.5) * 0.08;
    for (const s of swimmers) { const h = visH(s.z), w = h * aspect; s.x = ((s.start + 0.6 + s.speed * 0.036 * t) % 1.2) - 0.6;
      s.f.position.set(s.x * w, s.fy * h + Math.sin(t * 2 + s.ph) * 0.12, s.z); s.f.rotation.z = Math.sin(t * 2 + s.ph) * 0.12; }
  });

  // layout, loop, controls
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    aspect = w / h; cam.aspect = aspect; cam.updateProjectionMatrix(); renderer.setSize(w, h, false);
    placers.forEach(f => f());
  }
  // setSize() clears the drawing buffer, so a reduced-motion (single frame) scene must redraw on every resize.
  const ro = new ResizeObserver(() => { resize(); if (reducedMotion) draw(); }); ro.observe(canvas); resize();
  let paused = false, t = 0, last = performance.now();
  function draw() { anim.forEach(f => f(t)); updateSea(t); cam.position.x = Math.sin(t * 0.13) * 0.35; cam.position.y = Math.sin(t * 0.09) * 0.15; cam.lookAt(0, 0, 0); renderer.render(scene, cam); }
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!paused && !document.hidden) { t += dt; draw(); }
    requestAnimationFrame(loop);
  }
  if (reducedMotion) { t = 2; draw(); }
  else requestAnimationFrame(loop);

  return { focus(on) { paused = !!on; if (!on) last = performance.now(); } };
}
