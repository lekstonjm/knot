// Courbe 3D fermée = clôture d'une tresse à b brins décrite par un mot de générateurs.
// word : liste d'entiers non nuls ±i (1 ≤ i < b) ; +i : le brin qui monte de i à i+1 passe dessus.
// Retourne null si la clôture n'est pas un nœud (plusieurs composantes).
export function braidCurve(b, word, { r0 = 0.6, gap = 0.5, win = 0.96 } = {}) {
  const L = word.length;
  // Permutation de la tresse : suivre la position 0
  const step = (p, g) => { const i = Math.abs(g) - 1; return p === i ? i + 1 : p === i + 1 ? i : p; };
  let p = 0, turns = 0;
  do { for (const g of word) p = step(p, g); turns++; } while (p !== 0 && turns <= b);
  if (turns !== b) return null;
  const sector = (2 * Math.PI) / L;
  const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * x));
  return (t) => {
    const Theta = t * b; // angle total parcouru
    const turn = Math.floor(Theta / (2 * Math.PI));
    let th = Theta - turn * 2 * Math.PI;
    // position au début de ce tour
    let pos = 0;
    for (let k = 0; k < turn; k++) for (const g of word) pos = step(pos, g);
    const k = Math.min(L - 1, Math.floor(th / sector));
    for (let j = 0; j < k; j++) pos = step(pos, word[j]);
    const g = word[k];
    const next = step(pos, g);
    const local = (th - k * sector) / sector; // 0..1 dans le secteur
    const u = smooth((local - 0.5 + win / 2) / win);
    const r = r0 + gap * (pos + (next - pos) * u);
    let z = 0;
    if (next !== pos) {
      const up = next > pos;              // le brin monte de i à i+1
      const overSign = (g > 0) === up ? 1 : -1;
      z = overSign * Math.sin(Math.PI * u);
    }
    return [r * Math.cos(th), r * Math.sin(th), z];
  };
}
