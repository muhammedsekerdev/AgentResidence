// Walking: things you cannot walk through, your own steps, and the way other people find to you.
export const solids = [ // x from, x to, z from, z to
  [-6, -5.3, -8.3, .1], [-6, 6, -8.4, -7.78], [5.36, 6, -8.3, .1], [5.05, 6, -5.2, -2], [-6, -.74, -.07, .07], [.74, 6, -.07, .13], [-6, -3.62, 0, 6], [3.4, 6, 0, 6], [-6, 6, 5.5, 6.2], [-1.65, 1.65, 5.12, 6],
  [-3.42, -1.8, -4.97, -1.53], [-4, -3.42, -2.65, -2.05], [-1.78, -1.18, -2.5, -1.9], [-4.06, -3.42, -4.55, -3.95], [-1.72, -1.12, -4.5, -3.9], [2.2, 4.18, -3.95, -2.92], [3.02, 3.62, -4.4, -3.8],
  [-1.52, .82, -6.8, -6.4], [2.85, 5.3, -7.8, -6.95], [3.33, 3.67, -6.42, -6.08], [4.18, 4.52, -6.37, -6.03], [-4.3, -2.3, -7.45, -6.42], [-3.28, -2.52, -6.22, -5.48], [-5.2, -4.55, -7.7, -7.05], [-4.9, -4.6, -6.05, -5.75], [-5.3, -4.75, -.9, -.4], [4.8, 5.3, -5.75, -5.25], [1.35, 1.75, -.62, -.2],
  [-1.2, 1.2, 2.6, 3.68], [-.36, .36, 3.95, 4.6], [-3.35, -2.25, .62, 2.5], [-2.1, -1.4, .8, 1.5], [-3.5, -2.92, .2, .8], [-3.5, -2.92, 4.6, 5.2], [3.05, 3.5, .3, .8], [-3.4, -3.1, 2.8, 3.1],
];
/** Pushes a round person out of every solid thing. */
export function push(at, r = .24) { for (let turn = 0; turn < 2; turn++) for (const [a, b, c, d] of solids) { const x = Math.min(b, Math.max(a, at.x)), z = Math.min(d, Math.max(c, at.z)), dx = at.x - x, dz = at.z - z, far = Math.hypot(dx, dz); if (far >= r) continue; if (far > 1e-5) { at.x = x + dx / far * r; at.z = z + dz / far * r } else { const out = [[at.x - a, () => at.x = a - r], [b - at.x, () => at.x = b + r], [at.z - c, () => at.z = c - r], [d - at.z, () => at.z = d + r]].sort((p, q) => p[0] - q[0]); out[0][1]() } } }

const STEP = .2, X0 = -5.4, Z0 = -7.9, NX = 55, NZ = 68, blocked = new Uint8Array(NX * NZ);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = X0 + i * STEP, z = Z0 + j * STEP; if (solids.some(([a, b, c, d]) => x > a - .2 && x < b + .2 && z > c - .2 && z < d + .2)) blocked[j * NX + i] = 1 }
{ // small gaps between furniture that nobody can reach are closed too
  const seen = new Uint8Array(NX * NZ), open = [Math.round((.6 - Z0) / STEP) * NX + Math.round(-X0 / STEP)]; seen[open[0]] = 1;
  while (open.length) { const c = open.pop(); for (const n of [c - 1, c + 1, c - NX, c + NX]) if (n >= 0 && n < NX * NZ && Math.abs(n % NX - c % NX) < 2 && !blocked[n] && !seen[n]) { seen[n] = 1; open.push(n) } } for (let i = 0; i < blocked.length; i++) if (!seen[i]) blocked[i] = 1;
}
const cell = ({ x, z }) => { const ci = Math.round((x - X0) / STEP), cj = Math.round((z - Z0) / STEP); let best = -1, far = 1e9; for (let j = Math.max(0, cj - 8); j <= Math.min(NZ - 1, cj + 8); j++) for (let i = Math.max(0, ci - 8); i <= Math.min(NX - 1, ci + 8); i++) if (!blocked[j * NX + i]) { const d = (i - ci) ** 2 + (j - cj) ** 2; if (d < far) { far = d; best = j * NX + i } } return best };
const point = c => ({ x: X0 + c % NX * STEP, z: Z0 + Math.floor(c / NX) * STEP });
const clear = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .08); for (let i = 1; i < n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n; if (solids.some(([p, q, r, s]) => x > p - .19 && x < q + .19 && z > r - .19 && z < s + .19)) return false } return true };
/** The shortest way between two places, with the corners made straight. */
export function findWay(from, to) {
  const start = cell(from), goal = cell(to), cost = new Float32Array(NX * NZ).fill(1e9), back = new Int32Array(NX * NZ).fill(-1), open = [start]; if (start < 0 || goal < 0) return []; const g = point(goal), rest = c => { const p = point(c); return Math.hypot(p.x - g.x, p.z - g.z) }; cost[start] = 0;
  while (open.length) { let b = 0; for (let i = 1; i < open.length; i++) if (cost[open[i]] + rest(open[i]) < cost[open[b]] + rest(open[b])) b = i; const c = open.splice(b, 1)[0]; if (c === goal) break; const ci = c % NX, cj = Math.floor(c / NX);
    for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) { const i = ci + di, j = cj + dj, n = j * NX + i; if ((!di && !dj) || i < 0 || j < 0 || i >= NX || j >= NZ || blocked[n] || (di && dj && (blocked[cj * NX + i] || blocked[j * NX + ci]))) continue; const k = cost[c] + STEP * Math.hypot(di, dj); if (k < cost[n] - 1e-4) { if (cost[n] === 1e9) open.push(n); cost[n] = k; back[n] = c } } }
  const way = []; for (let c = goal; c >= 0; c = back[c]) way.unshift(point(c)); const short = [way[0]]; for (let i = 0; i < way.length - 1;) { let j = way.length - 1; while (j > i + 1 && !clear(way[i], way[j])) j--; short.push(way[j]); i = j } return short;
}
