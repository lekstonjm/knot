// Génère src/levels.json : node tools/generate-levels.mjs
// Chaque niveau = une courbe fermée plane + le choix dessus/dessous initial
// + le nombre minimal d'inversions (par), calculé exhaustivement.
import { writeFileSync } from 'node:fs';
import { sampleUniform, analyse } from './curves.mjs';
import { braidCurve } from './braid.mjs';
import { findCrossings, buildDiagram, solve } from '../src/knot.js';

let seed = 20261130;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());

const classics = [
  ['Trèfle', (t) => [Math.sin(t) + 2 * Math.sin(2 * t), Math.cos(t) - 2 * Math.cos(2 * t), -Math.sin(3 * t)]],
  ['Huit', (t) => [(2 + Math.cos(2 * t)) * Math.cos(3 * t), (2 + Math.cos(2 * t)) * Math.sin(3 * t), Math.sin(4 * t)]],
  ['Cinquefoil', (t) => [(2 + Math.cos(5 * t)) * Math.cos(2 * t), (2 + Math.cos(5 * t)) * Math.sin(2 * t), -Math.sin(5 * t)]],
  ['Septfoil', (t) => [(2.2 + Math.cos(7 * t)) * Math.cos(2 * t), (2.2 + Math.cos(7 * t)) * Math.sin(2 * t), -Math.sin(7 * t)]],
  ['Tore (3,4)', (t) => [(2 + Math.cos(4 * t)) * Math.cos(3 * t), (2 + Math.cos(4 * t)) * Math.sin(3 * t), -Math.sin(4 * t)]],
];

function fourier() {
  const H = 3 + Math.floor(rand() * 3), c = [];
  for (let k = 1; k <= H; k++) { const s = 1 / k ** 1.1; c.push([0, 1, 2].map(() => [gauss() * s, gauss() * s])); }
  return (t) => [0, 1, 2].map((d) => c.reduce((a, ck, k) => a + ck[d][0] * Math.cos((k + 1) * t) + ck[d][1] * Math.sin((k + 1) * t), 0));
}

// Tresse aléatoire, signes biaisés pour obtenir des nœuds plus « serrés », puis légère déformation
function randomBraid() {
  const b = 2 + Math.floor(rand() * 3);
  const L = 4 + Math.floor(rand() * 10);
  const pNeg = rand() * 0.35;
  const word = [];
  for (let k = 0; k < L; k++) word.push((1 + Math.floor(rand() * (b - 1))) * (rand() < pNeg ? -1 : 1));
  const f = braidCurve(b, word, { gap: 0.42 + rand() * 0.2 });
  if (!f) return null;
  const ax = 0.25 * rand(), ay = 0.25 * rand(), ph = rand() * 6.28, sx = 1 + 0.35 * rand();
  return (t) => {
    const [x, y, z] = f(t);
    return [sx * x + ax * Math.sin(1.1 * y + ph), y + ay * Math.sin(0.9 * x - ph), z];
  };
}

const r4 = (x) => Math.round(x * 1e4) / 1e4;
const nPoints = (n) => 200 + 20 * n;
const buckets = new Map();
const PER_BUCKET = 4;
const solvedPerN = new Map();
const MAX_SOLVED_PER_N = 40;

function consider(name, f, strict = true, classic = false) {
  if (!f) return;
  const opts = strict ? undefined : { minSin: 0.2, minCrossDist: 0.1, minArcGap: 6, minStrandDist: 0.05 };
  // Nombre de croisements inconnu à l'avance : un premier passage à 256 points
  const probe = findCrossings(sampleUniform(f, 256).map((p) => [p[0], p[1]])).length;
  if (probe < 3 || probe > 13) return;
  const a = analyse(sampleUniform(f, nPoints(probe)), opts);
  if (!a || a.diagram.n < 3 || a.diagram.n > 13) return;
  const nn = a.diagram.n;
  if (!classic && (solvedPerN.get(nn) || 0) >= MAX_SOLVED_PER_N) return;
  solvedPerN.set(nn, (solvedPerN.get(nn) || 0) + 1);
  // Coordonnées arrondies (celles stockées) : on recalcule tout à partir d'elles
  const points = a.points.map(([x, y]) => [r4(x), r4(y)]);
  const cr = findCrossings(points);
  if (cr.length !== a.diagram.n) return;
  const s = solve(buildDiagram(cr), a.over, 5);
  if (!s || s.par === 0) return;
  const k = `${s.par}-${cr.length}`;
  if (!buckets.has(k)) buckets.set(k, []);
  const list = buckets.get(k);
  if (list.length >= PER_BUCKET && !classic) return;
  list.push({ name, classic, par: s.par, n: cr.length, over: a.over, points });
}

for (const [name, f] of classics) consider(name, f, false, true);
for (let i = 0; i < 4000; i++) consider('', fourier());
for (let i = 0; i < 6000; i++) {
  consider('', randomBraid());
  if (i % 1000 === 999) console.log('…', i + 1, JSON.stringify(Object.fromEntries(solvedPerN)));
}

console.log([...buckets].map(([k, v]) => `${k}:${v.length}`).sort().join(' '));

// Progression : environ 36 niveaux, de plus en plus difficiles
const plan = [
  [1, 3], [1, 4], [1, 4], [1, 5], [1, 5], [1, 6], [2, 5], [1, 7], [2, 6], [1, 8],
  [2, 7], [2, 7], [1, 9], [2, 8], [2, 8], [3, 7], [2, 9], [1, 10], [3, 8], [2, 10],
  [3, 9], [2, 11], [3, 9], [3, 10], [1, 12], [2, 12], [3, 11], [4, 9], [3, 12], [4, 10],
  [2, 13], [4, 11], [3, 13], [4, 12], [5, 11], [4, 13], [5, 13],
];
const used = new Set();
const levels = [];
for (const [par, n] of plan) {
  const pool = (buckets.get(`${par}-${n}`) || []).filter((c) => !used.has(c));
  const pick = pool.find((c) => c.classic) || pool[0];
  if (pick) { used.add(pick); levels.push(pick); }
}
for (const list of buckets.values()) for (const c of list) if (c.classic && !used.has(c)) { used.add(c); levels.push(c); }
levels.sort((a, b) => (a.par * 3 + a.n * 0.9) - (b.par * 3 + b.n * 0.9));
const out = levels.map((l, i) => ({ id: i + 1, name: l.name, par: l.par, n: l.n, over: l.over, points: l.points }));
writeFileSync(new URL('../src/levels.json', import.meta.url), JSON.stringify(out));
console.log(out.length, 'niveaux :', out.map((l) => `${l.id}:${l.par}/${l.n}${l.name ? ' ' + l.name : ''}`).join('  '));
