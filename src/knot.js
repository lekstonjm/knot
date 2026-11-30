// Mathématiques des nœuds — module pur, partagé entre le jeu et le générateur de niveaux.
//
// Une courbe fermée est une liste de points [x, y] (projection plane du nœud).
// Ses auto-intersections sont les croisements du diagramme. Chaque croisement
// a deux passages (brin 0 et brin 1) ; `over[c]` dit quel brin passe dessus.
//
// Test « dénoué » : le crochet de Kauffman <D> d'un diagramme de nœud est un
// monôme si et seulement si son polynôme de Jones est un monôme, ce qui pour un
// nœud (V(1)=1, V'(1)=0) signifie V = 1. Aucun nœud non trivial de moins de 24
// croisements n'a un polynôme de Jones trivial, donc pour nos diagrammes
// (≤ 14 croisements) : <D> monôme ⇔ nœud trivial.

const EPS = 1e-12;

/** Points d'intersection entre segments non adjacents de la courbe fermée. */
export function findCrossings(pts) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % n];
    const minX1 = Math.min(ax, bx), maxX1 = Math.max(ax, bx);
    const minY1 = Math.min(ay, by), maxY1 = Math.max(ay, by);
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // segments adjacents (bouclage)
      const [cx, cy] = pts[j];
      const [dx, dy] = pts[(j + 1) % n];
      if (Math.max(cx, dx) < minX1 || Math.min(cx, dx) > maxX1) continue;
      if (Math.max(cy, dy) < minY1 || Math.min(cy, dy) > maxY1) continue;
      const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
      const den = rx * sy - ry * sx;
      if (Math.abs(den) < EPS) continue;
      const qx = cx - ax, qy = cy - ay;
      const t = (qx * sy - qy * sx) / den;
      const u = (qx * ry - qy * rx) / den;
      if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
      const len1 = Math.hypot(rx, ry), len2 = Math.hypot(sx, sy);
      out.push({
        pos: [i + t, j + u],              // position le long de la courbe (en indices de points)
        p: [ax + t * rx, ay + t * ry],    // point du plan
        dir: [[rx / len1, ry / len1], [sx / len2, sy / len2]],
        sin: Math.abs(den) / (len1 * len2), // sinus de l'angle de croisement
      });
    }
  }
  return out;
}

/**
 * Prépare la structure combinatoire : arêtes entre passages successifs.
 * Retourne pour chaque croisement les arêtes entrante/sortante de chaque brin.
 */
export function buildDiagram(crossings) {
  const passages = [];
  crossings.forEach((c, ci) => {
    passages.push({ c: ci, s: 0, pos: c.pos[0] });
    passages.push({ c: ci, s: 1, pos: c.pos[1] });
  });
  passages.sort((a, b) => a.pos - b.pos);
  const m = passages.length;
  const strands = crossings.map(() => [null, null]);
  passages.forEach((p, k) => {
    strands[p.c][p.s] = { in: (k - 1 + m) % m, out: k };
  });
  const cross = crossings.map((c) => c.dir[0][0] * c.dir[1][1] - c.dir[0][1] * c.dir[1][0]);
  return { n: crossings.length, edges: m, strands, cross, passages };
}

/** Crochet de Kauffman en tant que polynôme de Laurent en A : Map exposant → coefficient. */
export function kauffmanBracket(diagram, over) {
  const { n, edges, strands, cross } = diagram;
  const result = new Map();
  if (n === 0) { result.set(0, 1); return result; }

  // Pour chaque croisement, les quatre extrémités a,b,c,d (a,c : brin dessous).
  const ends = [];
  for (let ci = 0; ci < n; ci++) {
    const o = over[ci], u = 1 - o;
    const U = strands[ci][u], O = strands[ci][o];
    // Orientation : sens trigonométrique depuis l'extrémité entrante du brin dessous.
    const s = u === 0 ? cross[ci] : -cross[ci]; // cross(dir_u, dir_o)
    const a = U.in, c = U.out;
    const b = s > 0 ? O.in : O.out;
    const d = s > 0 ? O.out : O.in;
    ends.push([a, b, c, d]);
  }

  // d^k où d = -A^2 - A^-2, polynômes stockés comme Map
  const dPow = [new Map([[0, 1]])];
  for (let k = 1; k <= n; k++) {
    const prev = dPow[k - 1], next = new Map();
    for (const [e, v] of prev) {
      next.set(e + 2, (next.get(e + 2) || 0) - v);
      next.set(e - 2, (next.get(e - 2) || 0) - v);
    }
    dPow.push(next);
  }

  const parent = new Int32Array(edges);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  // Accumulation : nombre d'états par (exposant de A, nombre de boucles)
  const counts = new Map();
  const total = 1 << n;
  for (let state = 0; state < total; state++) {
    for (let i = 0; i < edges; i++) parent[i] = i;
    let comps = edges, aCount = 0;
    for (let ci = 0; ci < n; ci++) {
      const [a, b, c, d] = ends[ci];
      let x, y, z, w;
      if ((state >> ci) & 1) { x = a; y = d; z = b; w = c; } // lissage B
      else { x = a; y = b; z = c; w = d; aCount++; }        // lissage A
      let r1 = find(x), r2 = find(y); if (r1 !== r2) { parent[r1] = r2; comps--; }
      r1 = find(z); r2 = find(w); if (r1 !== r2) { parent[r1] = r2; comps--; }
    }
    const key = (2 * aCount - n) * 64 + comps;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  for (const [key, cnt] of counts) {
    const comps = ((key % 64) + 64) % 64;
    const aExp = (key - comps) / 64;
    for (const [e, v] of dPow[comps - 1]) {
      const k = e + aExp;
      result.set(k, (result.get(k) || 0) + v * cnt);
    }
  }
  for (const [k, v] of result) if (v === 0) result.delete(k);
  return result;
}

/** Vrai si le diagramme (avec ces choix dessus/dessous) représente le nœud trivial. */
export function isUnknot(diagram, over) {
  return kauffmanBracket(diagram, over).size === 1;
}

/**
 * Nombre minimal d'inversions de croisements pour dénouer ce diagramme,
 * et une solution. Recherche par taille croissante de sous-ensembles.
 */
export function solve(diagram, over, maxK = 6) {
  const n = diagram.n;
  const cur = over.slice();
  for (let k = 0; k <= Math.min(maxK, n); k++) {
    const idx = [];
    const rec = (start) => {
      if (idx.length === k) return isUnknot(diagram, cur) ? idx.slice() : null;
      for (let i = start; i < n; i++) {
        idx.push(i); cur[i] = 1 - cur[i];
        const r = rec(i + 1);
        cur[i] = 1 - cur[i]; idx.pop();
        if (r) return r;
      }
      return null;
    };
    const r = rec(0);
    if (r) return { par: k, solution: r };
  }
  return null;
}
