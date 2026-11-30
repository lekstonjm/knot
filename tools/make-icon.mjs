// Génère icons/icon.svg (un trèfle avec ses passages dessous) : node tools/make-icon.mjs
import { writeFileSync } from 'node:fs';
import { sampleUniform, analyse } from './curves.mjs';

const f = (t) => [Math.sin(t) + 2 * Math.sin(2 * t), Math.cos(t) - 2 * Math.cos(2 * t), -Math.sin(3 * t)];
const pts = sampleUniform(f, 240);
const a = analyse(pts, { minSin: 0, minCrossDist: 0, minArcGap: 0, minStrandDist: 0 });
const n = pts.length;
const under = a.crossings.map((c, i) => c.pos[1 - a.over[i]]);
const gap = 7;
const isGap = (k) => under.some((q) => { const d = Math.abs(k - q); return Math.min(d, n - d) < gap; });
const S = 175, C = 256;
const P = (k) => `${(C + pts[k % n][0] * S).toFixed(1)},${(C - pts[k % n][1] * S).toFixed(1)}`;
let start = 0; while (!isGap(start)) start++;
while (isGap(start)) start++;
const paths = []; let cur = [];
for (let i = 0; i <= n; i++) {
  const k = (start + i) % n;
  if (isGap(k)) { if (cur.length > 1) paths.push(cur); cur = []; } else cur.push(P(k));
}
if (cur.length > 1) paths.push(cur);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffcf7a"/><stop offset="1" stop-color="#ff7a3d"/></linearGradient></defs>
<rect width="512" height="512" rx="112" fill="#14161f"/>
<g fill="none" stroke="url(#g)" stroke-width="30" stroke-linecap="round" stroke-linejoin="round">
${paths.map((p) => `<polyline points="${p.join(' ')}"/>`).join('\n')}
</g></svg>
`;
writeFileSync(new URL('../icons/icon.svg', import.meta.url), svg);
console.log('paths', paths.length);
