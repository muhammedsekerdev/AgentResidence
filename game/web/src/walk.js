// Walking: things you cannot walk through, your own steps and jumps, and the way other people find.
let solids = [], NX = 0, NZ = 0, X0 = 0, Z0 = 0, blocked = new Uint8Array(0); const STEP = .2;
export const allSolids = () => solids;
/** Every floor has its own ground. Only one of them is in use at a time. */
export const ground = () => ({ solids, NX, NZ, X0, Z0, blocked, locks }), useGround = g => { ({ solids, NX, NZ, X0, Z0, blocked, locks } = g) };
/** How far is the next place where somebody can stand? */
export const freeNear = at => { const c = cell(at); if (c < 0) return 9; const p = point(c); return Math.hypot(p.x - at.x, p.z - at.z) };
/** Closed only for you, for example the door of your room while the first office is made. */
let locks = []; export const lockFor = list => { locks = list };
/** list: [x from, x to, z from, z to]. area: the same for the whole floor. start: a place where everybody can go. */
export function setSolids(list, [x0, x1, z0, z1], start) {
  solids = list; X0 = x0; Z0 = z0; NX = Math.ceil((x1 - x0) / STEP) + 1; NZ = Math.ceil((z1 - z0) / STEP) + 1; blocked = new Uint8Array(NX * NZ); const R = .2;
  for (const [a, b, c, d] of list) for (let j = Math.max(0, Math.ceil((c - R - Z0) / STEP)); j < NZ && Z0 + j * STEP < d + R; j++) for (let i = Math.max(0, Math.ceil((a - R - X0) / STEP)); i < NX && X0 + i * STEP < b + R; i++) blocked[j * NX + i] = 1;
  const seen = new Uint8Array(NX * NZ), open = [cell(start)]; seen[open[0]] = 1; // places that nobody can reach are closed too
  while (open.length) { const c = open.pop(); for (const n of [c - 1, c + 1, c - NX, c + NX]) if (n >= 0 && n < NX * NZ && Math.abs(n % NX - c % NX) < 2 && !blocked[n] && !seen[n]) { seen[n] = 1; open.push(n) } } for (let i = 0; i < blocked.length; i++) if (!seen[i]) blocked[i] = 1;
}
/** Pushes a round person out of every solid thing. Returns true when something was in the way. */
export function push(at, r = .24) { let hit = false; for (let turn = 0; turn < 2; turn++) for (const list of [solids, locks]) for (const [a, b, c, d] of list) { if (at.x < a - r || at.x > b + r || at.z < c - r || at.z > d + r) continue; const x = Math.min(b, Math.max(a, at.x)), z = Math.min(d, Math.max(c, at.z)), dx = at.x - x, dz = at.z - z, far = Math.hypot(dx, dz); if (far >= r) continue; hit = true; if (far > 1e-5) { at.x = x + dx / far * r; at.z = z + dz / far * r } else { const out = [[at.x - a, () => at.x = a - r], [b - at.x, () => at.x = b + r], [at.z - c, () => at.z = c - r], [d - at.z, () => at.z = d + r]].sort((p, q) => p[0] - q[0]); out[0][1]() } } return hit }

const cell = ({ x, z }) => { const ci = Math.round((x - X0) / STEP), cj = Math.round((z - Z0) / STEP); let best = -1, far = 1e9; for (let j = Math.max(0, cj - 8); j <= Math.min(NZ - 1, cj + 8); j++) for (let i = Math.max(0, ci - 8); i <= Math.min(NX - 1, ci + 8); i++) if (!blocked[j * NX + i]) { const d = (i - ci) ** 2 + (j - cj) ** 2; if (d < far) { far = d; best = j * NX + i } } return best };
const point = c => ({ x: X0 + c % NX * STEP, z: Z0 + Math.floor(c / NX) * STEP });
const clear = (a, b) => { const lx = Math.min(a.x, b.x) - .19, hx = Math.max(a.x, b.x) + .19, lz = Math.min(a.z, b.z) - .19, hz = Math.max(a.z, b.z) + .19, near = solids.filter(([p, q, r, s]) => p < hx && q > lx && r < hz && s > lz); if (!near.length) return true; const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .08); for (let i = 1; i < n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n; if (near.some(([p, q, r, s]) => x > p - .19 && x < q + .19 && z > r - .19 && z < s + .19)) return false } return true };
/** The shortest way between two places, with the corners made straight. */
export function findWay(from, to) {
  const start = cell(from), goal = cell(to); if (start < 0 || goal < 0) return []; const cost = new Float32Array(NX * NZ).fill(1e9), back = new Int32Array(NX * NZ).fill(-1), gi = goal % NX, gj = Math.floor(goal / NX), rest = c => Math.hypot(c % NX - gi, Math.floor(c / NX) - gj) * STEP, heap = [[rest(start), start]]; cost[start] = 0;
  const add = item => { let i = heap.push(item) - 1; while (i) { const up = (i - 1) >> 1; if (heap[up][0] <= heap[i][0]) break; [heap[up], heap[i]] = [heap[i], heap[up]]; i = up } }, take = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; for (let i = 0; ;) { let m = i; for (const q of [2 * i + 1, 2 * i + 2]) if (q < heap.length && heap[q][0] < heap[m][0]) m = q; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m } } return top };
  while (heap.length) { const [k0, c] = take(); if (c === goal) break; if (k0 > cost[c] + rest(c) + 1e-3) continue; const ci = c % NX, cj = Math.floor(c / NX);
    for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) { const i = ci + di, j = cj + dj, n = j * NX + i; if ((!di && !dj) || i < 0 || j < 0 || i >= NX || j >= NZ || blocked[n] || (di && dj && (blocked[cj * NX + i] || blocked[j * NX + ci]))) continue; const k = cost[c] + STEP * Math.hypot(di, dj); if (k < cost[n] - 1e-4) { cost[n] = k; back[n] = c; add([k + rest(n), n]) } } }
  const way = []; for (let c = goal; c >= 0; c = back[c]) way.unshift(point(c)); if (way.length > 1 && cost[goal] > 1e8) return []; const short = [way[0]]; for (let i = 0; i < way.length - 1;) { let j = way.length - 1; while (j > i + 1 && !clear(way[i], way[j])) j--; short.push(way[j]); i = j } return short;
}

// ---------- your own steps, with jumps like in old shooter games ----------
const GRAVITY = 9.2, JUMP = 3.1, TOP = 7.5, LOW = 9.5; // metres and seconds. The most speed: standing, and crouched
const PUSH = 85, SIDE = .95, BEND = 3; // in the air: how quickly you turn, how much a push to the side gives, and how fast the way follows your eyes
/** body: { at, vx, vz, y, vy, turn }. wish: { f, r, fast, jump, low }, f and r from -1 to 1. A crouched jump is flatter and faster. */
export function move(body, wish, dt) {
  const s = Math.sin(body.turn), c = Math.cos(body.turn), l = Math.hypot(wish.f, wish.r), x = l ? (-s * wish.f + c * wish.r) / l : 0, z = l ? (-c * wish.f - s * wish.r) / l : 0; let ground = body.y <= 0 && body.vy <= 0, landed = false; const most = wish.low ? LOW : TOP;
  if (ground && wish.jump) { body.vy = wish.low ? JUMP * .9 : JUMP; ground = false; const speed = Math.hypot(body.vx, body.vz), base = wish.fast || wish.low ? 3.4 : 2.4; if (l && speed < base) { body.vx = x * base; body.vz = z * base } else if (speed > .5) { const k = Math.min(most, wish.low ? speed * 1.17 + .15 : speed * 1.1 + .08) / speed; body.vx *= k; body.vz *= k } body.hops = (body.hops ?? 0) + 1 }
  if (ground) { body.hops = 0; const top = l ? wish.low ? 1.1 : wish.fast ? 3.4 : 1.9 : 0, k = 1 - Math.exp(-dt * 13); body.vx += (x * top - body.vx) * k; body.vz += (z * top - body.vz) * k }
  else if (l) { // in the air only a small push to the side counts, so turning with A or D makes you faster
    const before = Math.hypot(body.vx, body.vz), now = body.vx * x + body.vz * z, more = Math.min(Math.max(0, SIDE - now), PUSH * dt); body.vx += x * more; body.vz += z * more;
    if (wish.f > 0 && now > 0 && before > .5) { const d = Math.atan2(body.vx * z - body.vz * x, body.vx * x + body.vz * z), a = Math.max(-BEND * dt, Math.min(BEND * dt, d)), ca = Math.cos(a), sa = Math.sin(a), vx = body.vx; body.vx = vx * ca - body.vz * sa; body.vz = vx * sa + body.vz * ca }
    const speed = Math.hypot(body.vx, body.vz), end = Math.max(most, Math.min(before, LOW)); if (speed > end) { body.vx *= end / speed; body.vz *= end / speed }
  }
  if (!ground) { body.vy -= GRAVITY * dt; body.y += body.vy * dt; if (body.y <= 0) { body.y = 0; body.vy = 0; landed = true } }
  const speed = Math.hypot(body.vx, body.vz), parts = Math.max(1, Math.ceil(speed * dt / .08)); for (let i = 0; i < parts; i++) { const ox = body.at.x, oz = body.at.z; body.at.x += body.vx * dt / parts; body.at.z += body.vz * dt / parts; if (push(body.at)) { const t = dt / parts; body.vx = (body.at.x - ox) / t; body.vz = (body.at.z - oz) / t; const n = Math.hypot(body.vx, body.vz); if (n > speed && n) { body.vx *= speed / n; body.vz *= speed / n } } }
  return { ground, landed, speed: Math.hypot(body.vx, body.vz) };
}
