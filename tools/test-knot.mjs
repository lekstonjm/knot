// Tests du moteur : node tools/test-knot.mjs
import { sampleUniform, analyse } from './curves.mjs';
import { isUnknot, solve, kauffmanBracket } from '../src/knot.js';
import assert from 'node:assert/strict';

const trefoil = (t) => [Math.sin(t) + 2 * Math.sin(2 * t), Math.cos(t) - 2 * Math.cos(2 * t), -Math.sin(3 * t)];
const fig8 = (t) => [(2 + Math.cos(2 * t)) * Math.cos(3 * t), (2 + Math.cos(2 * t)) * Math.sin(3 * t), Math.sin(4 * t)];
const torus = (p, q) => (t) => [(2 + Math.cos(q * t)) * Math.cos(p * t), (2 + Math.cos(q * t)) * Math.sin(p * t), -Math.sin(q * t)];
const kink = (t) => [Math.cos(t) + 0.9 * Math.cos(2 * t), Math.sin(t) + 0.9 * Math.sin(2 * t), Math.sin(t)];

const show = (name, f, expectN, expectPar) => {
  const a = analyse(sampleUniform(f), { minSin: 0, minCrossDist: 0, minArcGap: 0, minStrandDist: 0 });
  const br = [...kauffmanBracket(a.diagram, a.over)].sort((x, y) => x[0] - y[0]);
  const s = solve(a.diagram, a.over);
  console.log(name, 'n=', a.diagram.n, 'par=', s.par, 'bracket=', br.map(([e, v]) => `${v}A^${e}`).join(' '));
  assert.equal(a.diagram.n, expectN); assert.equal(s.par, expectPar);
};
show('trèfle', trefoil, 3, 1);
show('huit', fig8, 4, 1);
show('T(2,5)', torus(2, 5), 5, 2);
show('T(2,7)', torus(2, 7), 7, 3);
show('T(3,4)', torus(3, 4), 8, 3);
show('boucle', kink, 1, 0);
console.log('OK');

// Chaque niveau stocké doit se recalculer à l'identique dans le jeu
import { readFileSync } from 'node:fs';
import { findCrossings, buildDiagram } from '../src/knot.js';
const levels = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url)));
for (const L of levels) {
  const d = buildDiagram(findCrossings(L.points));
  assert.equal(d.n, L.n, `niveau ${L.id} : croisements`);
  assert.equal(d.n, L.over.length);
  assert.equal(isUnknot(d, L.over), false, `niveau ${L.id} : déjà dénoué`);
  const s = solve(d, L.over, L.par);
  assert.ok(s && s.par === L.par, `niveau ${L.id} : par`);
}
console.log(levels.length, 'niveaux vérifiés');
