import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { findCrossings, buildDiagram, isUnknot } from './knot.js';

// ---------- Paramètres visuels ----------
const ROPE_R = 0.034;      // rayon de la corde
const LIFT = 0.09;         // hauteur des passages dessus/dessous
const BUMP_W = 3.6;        // largeur des bosses (en points de courbe)
const FLIP_MS = 320;
const WIN_MS = 1700;
const STORE_KEY = 'denoue.best.v1';

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const ui = {
  hud: $('hud'), name: $('level-name'), moves: $('moves'), par: $('par'), hint: $('hint'),
  menu: $('menu'), grid: $('level-grid'), win: $('win'), winTitle: $('win-title'),
  winStars: $('win-stars'), winText: $('win-text'),
};

// ---------- Sauvegarde ----------
let best = {};
try { best = JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch { best = {}; }
const saveBest = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(best)); } catch { /* privé */ } };
const starsFor = (moves, par) => (moves <= par ? 3 : moves === par + 1 ? 2 : 1);

// ---------- Three.js ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x14161f);
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.enableDamping = true;
controls.minDistance = 2.2;
controls.maxDistance = 9;
controls.rotateSpeed = 0.6;

scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x30263a, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(1.5, 2.5, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 10 });
sun.shadow.radius = 4;
scene.add(sun);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.35 }));
ground.position.z = -0.28;
ground.receiveShadow = true;
scene.add(ground);

const ropeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 });
const rope = new THREE.Mesh(new THREE.BufferGeometry(), ropeMat);
rope.castShadow = true;
scene.add(rope);

const markerGeo = new THREE.TorusGeometry(0.085, 0.008, 8, 40);
const markers = new THREE.Group();
scene.add(markers);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
function frameCamera() {
  // Distance pour que le disque de rayon ~1.15 tienne dans l'écran (avec marge pour le HUD)
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const fit = 1.18 / Math.tan(fov / 2);
  const dist = fit / Math.min(1, camera.aspect);
  camera.position.set(0, -dist * 0.32, dist * 0.95);
  controls.target.set(0, 0, 0);
  camera.up.set(0, 1, 0);
  controls.update();
}
window.addEventListener('resize', () => { resize(); });
resize();

// ---------- État du jeu ----------
let levels = [];
let game = null; // niveau courant

function loadLevel(index) {
  const L = levels[index];
  const pts = L.points;
  const crossings = findCrossings(pts);
  const diagram = buildDiagram(crossings);
  if (diagram.n !== L.over.length) console.warn('Croisements incohérents pour le niveau', L.id);
  const over = L.over.slice(0, diagram.n);
  // Hauteur courante / cible de chaque passage
  const heights = crossings.map((_, c) => [over[c] === 0 ? LIFT : -LIFT, over[c] === 1 ? LIFT : -LIFT]);
  const hue = (index * 0.137 + 0.03) % 1;
  game = {
    index, level: L, pts, crossings, diagram, over, heights,
    target: heights.map((h) => h.slice()), anim: null, moves: 0, done: false,
    colorA: new THREE.Color().setHSL(hue, 0.75, 0.6),
    colorB: new THREE.Color().setHSL((hue + 0.12) % 1, 0.7, 0.42),
    morph: 0, circle: makeCircle(pts),
  };
  buildMarkers();
  rebuildRope();
  frameCamera();
  ui.name.textContent = `Niveau ${L.id}${L.name ? ' — ' + L.name : ''}`;
  ui.par.textContent = L.par;
  updateHud();
  ui.win.hidden = true;
  ui.menu.hidden = true;
  ui.hud.hidden = false;
  showHint(L.id === 1 ? 'Touchez un croisement pour l’inverser. Faites glisser pour tourner la vue.' :
    L.id === 2 ? 'Le nombre indiqué est le minimum de coups nécessaires.' : '');
}

function makeCircle(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const dir = area >= 0 ? 1 : -1;
  const a0 = Math.atan2(pts[0][1], pts[0][0]);
  return pts.map((_, i) => {
    const a = a0 + (dir * 2 * Math.PI * i) / pts.length;
    return [0.85 * Math.cos(a), 0.85 * Math.sin(a)];
  });
}

function ropePoints() {
  const { pts, crossings, heights, morph, circle } = game;
  const n = pts.length;
  const out = [];
  const e = morph * morph * (3 - 2 * morph);
  for (let k = 0; k < n; k++) {
    let z = 0;
    crossings.forEach((c, ci) => {
      for (let s = 0; s < 2; s++) {
        let d = Math.abs(k - c.pos[s]);
        d = Math.min(d, n - d);
        if (d < BUMP_W * 3) z += heights[ci][s] * Math.exp(-((d / BUMP_W) ** 2));
      }
    });
    const x = pts[k][0] * (1 - e) + circle[k][0] * e;
    const y = pts[k][1] * (1 - e) + circle[k][1] * e;
    out.push(new THREE.Vector3(x, y, z * (1 - e)));
  }
  return out;
}

function rebuildRope() {
  const curve = new THREE.CatmullRomCurve3(ropePoints(), true, 'centripetal');
  const segs = game.pts.length * 3, radial = 12;
  const geo = new THREE.TubeGeometry(curve, segs, ROPE_R, radial, true);
  const pos = geo.attributes.position.array;
  const colors = new Float32Array(geo.attributes.position.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const t = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / segs);
    c.copy(game.colorA).lerp(game.colorB, t);
    for (let j = 0; j <= radial; j++) {
      const v = (i * (radial + 1) + j) * 3;
      // Plus sombre quand la corde passe dessous : lecture immédiate des croisements
      const depth = Math.min(1, Math.max(0, (pos[v + 2] + LIFT) / (2 * LIFT)));
      const k = 0.45 + 0.55 * depth;
      colors[v] = c.r * k; colors[v + 1] = c.g * k; colors[v + 2] = c.b * k;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  rope.geometry.dispose();
  rope.geometry = geo;
}

function buildMarkers() {
  markers.clear();
  game.crossings.forEach((c) => {
    const m = new THREE.Mesh(markerGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12 }));
    m.position.set(c.p[0], c.p[1], 0);
    markers.add(m);
  });
}

function updateHud() {
  ui.moves.textContent = game.moves;
  ui.moves.classList.toggle('over', game.moves > game.level.par);
  if (game.moves > game.level.par && !game.done) showHint('Au-delà de l’objectif… ⟲ pour recommencer.');
}

let hintTimer = 0;
function showHint(text) {
  clearTimeout(hintTimer);
  ui.hint.hidden = !text;
  ui.hint.textContent = text;
  if (text) hintTimer = setTimeout(() => { ui.hint.hidden = true; }, 6000);
}

// ---------- Interaction ----------
function flip(ci) {
  if (!game || game.done) return;
  game.over[ci] = 1 - game.over[ci];
  game.target[ci] = [game.over[ci] === 0 ? LIFT : -LIFT, game.over[ci] === 1 ? LIFT : -LIFT];
  game.anim = { from: game.heights.map((h) => h.slice()), t0: performance.now(), dur: FLIP_MS };
  game.moves++;
  updateHud();
  if (navigator.vibrate) navigator.vibrate(12);
  if (isUnknot(game.diagram, game.over)) {
    game.done = true;
    setTimeout(() => { game.winT0 = performance.now(); }, FLIP_MS + 120);
  }
}

const tmp = new THREE.Vector3();
function crossingAt(clientX, clientY) {
  if (!game) return -1;
  const rect = canvas.getBoundingClientRect();
  let bestI = -1, bestD = Math.max(26, Math.min(rect.width, rect.height) * 0.045);
  game.crossings.forEach((c, i) => {
    tmp.set(c.p[0], c.p[1], 0).project(camera);
    const sx = rect.left + (tmp.x * 0.5 + 0.5) * rect.width;
    const sy = rect.top + (-tmp.y * 0.5 + 0.5) * rect.height;
    const d = Math.hypot(sx - clientX, sy - clientY);
    if (d < bestD) { bestD = d; bestI = i; }
  });
  return bestI;
}

let down = null, hover = -1;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  if (moved < 8 && performance.now() - down.t < 600) {
    const ci = crossingAt(e.clientX, e.clientY);
    if (ci >= 0) flip(ci);
  }
  down = null;
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') hover = crossingAt(e.clientX, e.clientY);
  canvas.style.cursor = hover >= 0 ? 'pointer' : 'grab';
});

$('btn-reset').addEventListener('click', () => loadLevel(game.index));
$('btn-menu').addEventListener('click', openMenu);
$('btn-retry').addEventListener('click', () => loadLevel(game.index));
$('btn-next').addEventListener('click', () => {
  if (game.index + 1 < levels.length) loadLevel(game.index + 1); else openMenu();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'r' || e.key === 'R') loadLevel(game.index);
  if (e.key === 'Escape') openMenu();
});

// ---------- Menus ----------
function isUnlocked(i) { return i === 0 || best[levels[i - 1].id] != null || best[levels[i].id] != null; }

function openMenu() {
  ui.grid.innerHTML = '';
  levels.forEach((L, i) => {
    const b = document.createElement('button');
    const rec = best[L.id];
    const st = rec != null ? starsFor(rec, L.par) : 0;
    b.innerHTML = `<span class="num">${L.id}</span><span class="mini">${'★'.repeat(st)}</span>`;
    b.title = `${L.n} croisements · objectif ${L.par}`;
    if (!isUnlocked(i)) { b.disabled = true; b.classList.add('locked'); }
    b.addEventListener('click', () => loadLevel(i));
    ui.grid.appendChild(b);
  });
  ui.menu.hidden = false;
  ui.win.hidden = true;
  ui.hud.hidden = true;
  ui.hint.hidden = true;
}

function showWin() {
  const { level, moves } = game;
  const st = starsFor(moves, level.par);
  if (best[level.id] == null || moves < best[level.id]) { best[level.id] = moves; saveBest(); }
  ui.winTitle.textContent = st === 3 ? 'Parfait !' : 'Dénoué !';
  ui.winStars.innerHTML = [0, 1, 2].map((i) => `<span class="${i < st ? '' : 'off'}">★</span>`).join('');
  ui.winText.textContent = st === 3
    ? `En ${moves} coup${moves > 1 ? 's' : ''} — le minimum possible.`
    : `En ${moves} coups. C’est faisable en ${level.par}.`;
  $('btn-next').textContent = game.index + 1 < levels.length ? 'Suivant →' : 'Menu';
  ui.win.hidden = false;
  ui.hint.hidden = true;
}

// ---------- Boucle ----------
function tick(now) {
  requestAnimationFrame(tick);
  if (game) {
    let dirty = false;
    if (game.anim) {
      const t = Math.min(1, (now - game.anim.t0) / game.anim.dur);
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      game.heights = game.anim.from.map((h, i) => [
        h[0] + (game.target[i][0] - h[0]) * e, h[1] + (game.target[i][1] - h[1]) * e]);
      if (t >= 1) game.anim = null;
      dirty = true;
    }
    if (game.winT0 && game.morph < 1) {
      game.morph = Math.min(1, (now - game.winT0) / WIN_MS);
      markers.visible = false;
      dirty = true;
      if (game.morph >= 1) showWin();
    } else if (!game.winT0) {
      markers.visible = true;
    }
    if (dirty) rebuildRope();
    markers.children.forEach((m, i) => {
      m.material.opacity = i === hover ? 0.6 : 0.12;
      m.lookAt(camera.position);
    });
  }
  controls.update();
  renderer.render(scene, camera);
}

// ---------- Démarrage ----------
fetch('src/levels.json')
  .then((r) => r.json())
  .then((data) => {
    levels = data;
    loadLevel(0);
    openMenu();
    requestAnimationFrame(tick);
  });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// Aide au test automatisé : positions écran des croisements
window.__debugCrossings = () => game && game.crossings.map((c) => {
  const r = canvas.getBoundingClientRect();
  tmp.set(c.p[0], c.p[1], 0).project(camera);
  return [r.left + (tmp.x * 0.5 + 0.5) * r.width, r.top + (-tmp.y * 0.5 + 0.5) * r.height];
});
