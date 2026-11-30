// Échantillonnage et contrôle qualité des courbes utilisées par le générateur.
import { findCrossings, buildDiagram } from '../src/knot.js';

export const N_POINTS = 256;

/** Échantillonne f(t), t∈[0,2π), puis rééchantillonne à pas constant (longueur projetée). */
export function sampleUniform(f, n = N_POINTS, dense = 4096) {
  const raw = [];
  for (let i = 0; i < dense; i++) raw.push(f((2 * Math.PI * i) / dense));
  const cum = [0];
  for (let i = 1; i <= dense; i++) {
    const a = raw[i - 1], b = raw[i % dense];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const L = cum[dense];
  const out = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const s = (L * k) / n;
    while (cum[j + 1] < s) j++;
    const t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    const a = raw[j], b = raw[(j + 1) % dense];
    out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]);
  }
  // Normalisation : centré, rayon max 1
  let cx = 0, cy = 0;
  for (const p of out) { cx += p[0]; cy += p[1]; }
  cx /= n; cy /= n;
  let r = 0, zs = 0;
  for (const p of out) { r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cy)); }
  for (const p of out) zs = Math.max(zs, Math.abs(p[2]));
  return out.map((p) => [(p[0] - cx) / r, (p[1] - cy) / r, p[2] / (zs || 1)]);
}

const zAt = (pts, pos) => {
  const n = pts.length, i = Math.floor(pos), t = pos - i;
  return pts[i][2] * (1 - t) + pts[(i + 1) % n][2] * t;
};

/**
 * Analyse une courbe échantillonnée. Retourne null si le diagramme est peu lisible
 * (croisements trop proches, trop rasants, brins qui se frôlent…).
 */
export function analyse(pts, opts = {}) {
  const { minSin = 0.45, minCrossDist = 0.2, minArcGap = 9, minStrandDist = 0.075 } = opts;
  const n = pts.length;
  const p2 = pts.map((p) => [p[0], p[1]]);
  const crossings = findCrossings(p2);
  for (const c of crossings) if (c.sin < minSin) return null;
  for (let a = 0; a < crossings.length; a++)
    for (let b = a + 1; b < crossings.length; b++) {
      const A = crossings[a].p, B = crossings[b].p;
      if (Math.hypot(A[0] - B[0], A[1] - B[1]) < minCrossDist) return null;
    }
  // Écart minimal le long de la courbe entre passages successifs (place pour les bosses)
  const allPos = crossings.flatMap((c) => c.pos).sort((x, y) => x - y);
  for (let k = 0; k < allPos.length; k++) {
    const gap = (allPos[(k + 1) % allPos.length] - allPos[k] + n) % n;
    if (allPos.length > 1 && gap < minArcGap) return null;
  }
  // Brins qui se frôlent sans se croiser
  const near = new Uint8Array(n);
  for (const q of allPos) for (let d = -6; d <= 6; d++) near[(Math.round(q) + d + n) % n] = 1;
  for (let i = 0; i < n; i++) {
    if (near[i]) continue;
    for (let j = i + 12; j < n; j++) {
      if (n - (j - i) < 12) continue;
      if (near[j]) continue;
      if (Math.hypot(p2[i][0] - p2[j][0], p2[i][1] - p2[j][1]) < minStrandDist) return null;
    }
  }
  const over = crossings.map((c) => (zAt(pts, c.pos[0]) > zAt(pts, c.pos[1]) ? 0 : 1));
  return { points: p2, crossings, over, diagram: buildDiagram(crossings) };
}
