// Our own anime people. Bodies are lofted rings with a skeleton, hair is made of single locks,
// and the face is drawn on a canvas, so every look can be changed freely. No model file is used.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uniform } from 'three/tsl';
import { random, setSeed } from './parts.js';
import { footShadow, human, lineColored } from './shade.js';

const PI = Math.PI, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mixN = (a, b, t) => a + (b - a) * t;
const curve = (table, y) => { for (let i = 1; i < table.length; i++) if (y <= table[i][0]) { const [a, p] = table[i - 1], [b, q] = table[i]; const t = clamp((y - a) / (b - a)), s = t * t * (3 - 2 * t); return p + (q - p) * (t * .55 + s * .45) } return table.at(-1)[1] };

// ---------- skeleton: arms hang down, so every ring is flat ----------
const BONES = [['hips', null, 0, .93, 0], ['spine', 'hips', 0, 1.06, 0], ['chest', 'spine', 0, 1.22, 0], ['neck', 'chest', 0, 1.415, -.006], ['head', 'neck', 0, 1.49, .004],
  ...[['L', 1], ['R', -1]].flatMap(([s, x]) => [['shoulder' + s, 'chest', x * .05, 1.375, 0], ['arm' + s, 'shoulder' + s, x * .172, 1.362, -.004], ['elbow' + s, 'arm' + s, x * .186, 1.108, -.006], ['hand' + s, 'elbow' + s, x * .192, .87, .004], ['leg' + s, 'hips', x * .088, .9, 0], ['knee' + s, 'leg' + s, x * .092, .495, .006], ['foot' + s, 'knee' + s, x * .094, .085, -.012]])];
const ID = Object.fromEntries(BONES.map(([n], i) => [n, i]));

class Body {
  constructor() { this.bins = {} }
  add(kind, g) { (this.bins[kind] ??= []).push(g) }
  /** rings: { c:[x,y,z], rx, rz, skin:[[bone, weight], ...], open } from bottom to top. */
  loft(kind, rings, color, { sides = 28, cap = false, fold = 0, edge = 0 } = {}) {
    const P = [], U = [], SI = [], SW = [], C = [], I = [], base = new THREE.Color(color), open = rings.some(r => r.open);
    rings.forEach((r, j) => { for (let i = 0; i <= sides; i++) {
      const gap = r.open ?? 0, a = open ? gap + (2 * PI - 2 * gap) * i / sides : i / sides * 2 * PI, crease = fold * (Math.sin(a * 3 + j * 1.1) * .5 + Math.sin(a * 7 - j * .8) * .3) * (r.fold ?? 1);
      const front = Math.cos(a), rz = front > 0 ? r.rz : r.rb ?? r.rz; P.push(r.c[0] + Math.sin(a) * (r.rx + crease), r.c[1] + (r.tilt ?? 0) * front, r.c[2] + front * (rz + crease)); U.push(i / sides, j / rings.length);
      const s = r.skin; SI.push(ID[s[0][0]], ID[s[1]?.[0] ?? s[0][0]], 0, 0); SW.push(s[0][1], s[1]?.[1] ?? 0, 0, 0); const k = r.shade ?? 1; C.push(base.r * k, base.g * k, base.b * k) } });
    const n = sides + 1; for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < sides; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; I.push(a, b, d, a, d, c) }
    if (cap) for (const j of cap === 'both' ? [0, rings.length - 1] : [cap === 'top' ? rings.length - 1 : 0]) { const r = rings[j], m = P.length / 3; P.push(...r.c); U.push(0, 0); SI.push(ID[r.skin[0][0]], 0, 0, 0); SW.push(1, 0, 0, 0); C.push(base.r, base.g, base.b); for (let i = 0; i < sides; i++) j ? I.push(j * n + i, j * n + i + 1, m) : I.push(i + 1, i, m) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); g.setIndex(I); g.computeVertexNormals();
    if (!open) { const N = g.attributes.normal; for (let j = 0; j < rings.length; j++) { const a = j * n, b = a + sides, v = new THREE.Vector3().fromBufferAttribute(N, a).add(new THREE.Vector3().fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z) } }
    this.add(kind, g); return g;
  }
  /** Any normal geometry that follows one bone. */
  stick(kind, geometry, bone, color, matrix) {
    const g = geometry.clone(); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); if (matrix) g.applyMatrix4(matrix); const n = g.attributes.position.count, c = new THREE.Color(color), C = new Float32Array(n * 3), SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { C.set([c.r, c.g, c.b], i * 3); SI[i * 4] = ID[bone]; SW[i * 4] = 1 } g.clearGroups(); for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); this.add(kind, g); return g;
  }
}
const place = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));

// ---------- head ----------
const HEAD = [0, 1.592, .012], TALL = .124;
const WIDE = [[-1, .012], [-.94, .025], [-.82, .041], [-.62, .058], [-.4, .0705], [-.1, .078], [.2, .0805], [.5, .0755], [.75, .061], [.92, .036], [1, .002]];
const FRONT = [[-1, .064], [-.94, .0755], [-.82, .0805], [-.62, .0815], [-.4, .083], [-.1, .0835], [.2, .087], [.5, .083], [.75, .067], [.92, .04], [1, .002]];
const BACK = [[-1, -.045], [-.94, -.03], [-.82, .005], [-.62, .045], [-.4, .073], [-.1, .092], [.2, .099], [.5, .092], [.75, .073], [.92, .043], [1, .002]];
function headShape(man) {
  const rows = 34, cols = 44, P = [], N = [], U = [], I = [], v = new THREE.Vector3();
  for (let j = 0; j <= rows; j++) { const y = -Math.cos(j / rows * PI), w = curve(WIDE, y) * (man && y < 0 ? 1.07 : 1), f = curve(FRONT, y), b = curve(BACK, y);
    for (let i = 0; i <= cols; i++) { const a = i / cols * 2 * PI - PI, s = Math.sin(a), c = Math.cos(a), x = w * Math.sign(s) * Math.abs(s) ** .93; let z = c > 0 ? f * c ** .9 : b * c;
      if (c > 0) { const nose = Math.exp(-((x / .0085) ** 2)) * (Math.exp(-(((y + .4) / .11) ** 2)) * .0125 + Math.exp(-(((y + .2) / .17) ** 2)) * .0045); z += nose; z -= Math.exp(-(((Math.abs(x) - .033) / .017) ** 2) - ((y + .1) / .15) ** 2) * .0035; z += Math.exp(-((x / .014) ** 2) - ((y + .635) / .06) ** 2) * .0022 }
      P.push(HEAD[0] + x, HEAD[1] + y * TALL, HEAD[2] + z); v.set(x / .08, y * 1.05 + .12, z / .088).normalize(); N.push(v.x, v.y, v.z); U.push(c > -.1 ? clamp(x / .2 + .5, .004, .996) : s > 0 ? .996 : .004, clamp(y / 2 + .5, .004, .996)) } }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const n = cols + 1, a = j * n + i, b = a + 1, c = a + n, d = c + 1; I.push(a, b, d, a, d, c) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}

/** The face: 1024 px are 20 cm wide and 24.8 cm high. `mood` changes brows, eyes and mouth. */
export function makeFace(look) {
  const S = 1024, canvas = document.createElement('canvas'); canvas.width = canvas.height = S / 2; const p = canvas.getContext('2d'), map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const X = m => (m / .2 + .5) * S, Y = y => (.5 - y / 2) * S, man = look.man, eyeX = .0335, eyeY = -.115; let old = '', since = 0;
  const soft = (x, y, r, color, sx = 1, sy = 1) => { p.save(); p.translate(x, y); p.scale(sx, sy); const g = p.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)')); p.fillStyle = g; p.fillRect(-r, -r, 2 * r, 2 * r); p.restore() };
  function eye(side, f) {
    p.save(); p.translate(X(side * eyeX), Y(eyeY)); p.scale(side, 1); const W = man ? 84 : 91, H = (man ? 49 : 61), open = f.open, up = H * open, low = H * .56 * (.55 + .45 * open) * (1 - f.smile * .35), tilt = man ? -3 : -8;
    const lid = () => { p.moveTo(-W * .93, 12); p.bezierCurveTo(-W * .72, -up * .92, -W * .1, -up * 1.2, W * .42, -up * .86 + tilt * .5); p.bezierCurveTo(W * .7, -up * .62 + tilt, W * .93, -up * .2 + tilt, W, 2 + tilt) }, floor = () => { p.bezierCurveTo(W * .82, low * .82, W * .35, low * 1.18, -W * .12, low * 1.02); p.bezierCurveTo(-W * .5, low * .92, -W * .8, low * .5, -W * .93, 12) };
    if (open > .1) {
      p.save(); p.beginPath(); lid(); floor(); p.closePath(); p.fillStyle = '#fbf9f8'; p.fill(); p.clip(); const gx = f.gaze[0] * 26 * side - 3, gy = f.gaze[1] * 16 - 2, rx = man ? 37 : 42, ry = man ? 43 : 51, g = p.createLinearGradient(0, gy - ry, 0, gy + ry), [dark, mid, bright] = look.eyes;
      g.addColorStop(0, dark); g.addColorStop(.45, mid); g.addColorStop(1, bright); p.fillStyle = g; p.beginPath(); p.ellipse(gx, gy, rx, ry, 0, 0, 7); p.fill(); p.lineWidth = 6; p.strokeStyle = dark; p.stroke();
      p.save(); p.clip(); p.globalAlpha = .33; p.strokeStyle = bright; p.lineWidth = 2; for (let i = 0; i < 34; i++) { const a = i / 34 * 6.283; p.beginPath(); p.moveTo(gx + Math.cos(a) * rx * .45, gy + Math.sin(a) * ry * .45); p.lineTo(gx + Math.cos(a) * rx * .92, gy + Math.sin(a) * ry * .92); p.stroke() } p.globalAlpha = 1; soft(gx, gy + ry * .62, rx * .8, 'rgba(255,255,255,.34)', 1, .6); p.restore();
      p.fillStyle = '#16101a'; p.beginPath(); p.ellipse(gx, gy, rx * .43, ry * .46, 0, 0, 7); p.fill(); p.fillStyle = '#fff'; p.beginPath(); p.ellipse(gx - rx * .3 * side - 2, gy - ry * .4, rx * .27, ry * .25, -.3, 0, 7); p.fill(); p.beginPath(); p.arc(gx + rx * .36 * side, gy + ry * .4, rx * .12, 0, 7); p.fill();
      const s = p.createLinearGradient(0, -up * 1.1, 0, -up * .15); s.addColorStop(0, 'rgba(70,45,75,.6)'); s.addColorStop(1, 'rgba(70,45,75,0)'); p.fillStyle = s; p.fillRect(-W, -H * 1.4, 2 * W, H * 1.5); p.restore();
    }
    p.lineCap = p.lineJoin = 'round'; p.strokeStyle = p.fillStyle = look.lash; const thick = man ? 9 : 13; p.beginPath(); lid(); if (open > .1) { p.lineTo(W * 1.13, -7 + tilt - (man ? 0 : 7)); p.bezierCurveTo(W * .92, -up * .5 + tilt - thick, W * .7, -up * .82 + tilt - thick, W * .42, -up * .92 + tilt * .5 - thick); p.bezierCurveTo(-W * .1, -up * 1.22 - thick * .9, -W * .72, -up * .96 - thick * .4, -W * .96, 13); p.fill(); p.lineWidth = 3; p.stroke() } else { p.beginPath(); p.moveTo(-W * .93, 4); p.quadraticCurveTo(0, f.smile > .5 ? -26 : 34, W, 2 + tilt); p.lineWidth = thick * .8; p.stroke() }
    if (!man && open > .1) for (const [x, y, dx, dy] of [[.98, -.02, 17, -13], [.88, -.4, 15, -17]]) { p.beginPath(); p.moveTo(W * x, up * y + tilt); p.quadraticCurveTo(W * x + dx * .7, up * y + tilt - 1, W * x + dx, up * y + tilt + dy); p.lineWidth = 5; p.stroke() }
    p.strokeStyle = 'rgba(120,66,58,.62)'; p.lineWidth = 3.2; p.beginPath(); p.moveTo(-W * .62, -H * .98 - 14 + (1 - open) * 10); p.bezierCurveTo(-W * .2, -H * 1.36 - 12, W * .4, -H * 1.18 - 14, W * .92, -H * .46 - 12); p.stroke(); if (open > .1) { p.strokeStyle = 'rgba(110,58,54,.7)'; p.lineWidth = man ? 2.4 : 3; p.beginPath(); p.moveTo(-W * .3, low * 1.02); p.quadraticCurveTo(W * .4, low * 1.2, W * .92, low * .42); p.stroke() }
    p.fillStyle = look.brow; const by = -H - (man ? 47 : 55) - f.brow * 16, tip = f.worry * 15; p.beginPath(); p.moveTo(-W * .72, by + 8 - tip); p.bezierCurveTo(-W * .2, by - 11 - tip * .5, W * .4, by - 15, W * 1.04, by + 12 + tip * .4); p.bezierCurveTo(W * .4, by - 3, -W * .1, by + 4 - tip * .5, -W * .7, by + (man ? 24 : 19) - tip); p.closePath(); p.fill(); p.restore();
  }
  function draw(f) {
    p.setTransform(.5, 0, 0, .5, 0, 0); p.fillStyle = look.skin; p.fillRect(0, 0, S, S); const shade = look.shade;
    for (const s of [-1, 1]) { soft(X(s * .046), Y(-.4), 88, `rgba(${look.blush},${.3 + f.smile * .14})`, 1, .6); soft(X(s * eyeX), Y(-.02), 105, `rgba(${shade},.2)`, 1, .55) }
    soft(X(0), Y(-1), 150, `rgba(${shade},.42)`, 1.5, .5); soft(X(.0075), Y(-.36), 25, `rgba(${shade},.55)`, .7, 1.3); soft(X(-.002), Y(-.375), 10, 'rgba(255,250,244,.75)'); p.strokeStyle = `rgba(${shade},.85)`; p.lineCap = 'round'; p.lineWidth = 3.4; p.beginPath(); p.moveTo(X(-.0042), Y(-.475)); p.quadraticCurveTo(X(0), Y(-.492), X(.0042), Y(-.475)); p.stroke();
    eye(-1, f); eye(1, f);
    const my = Y(-.645), w = (man ? 47 : 43) * (1 + f.smile * .2 - f.talk * .12), corner = -f.smile * 15 + f.worry * 9; p.save(); p.translate(X(0), my); soft(0, 34, 40, `rgba(${shade},.36)`, 1.2, .35);
    if (f.talk > .06) { const o = 9 + f.talk * 40; p.beginPath(); p.moveTo(-w * .82, corner); p.quadraticCurveTo(0, 6, w * .82, corner); p.quadraticCurveTo(w * .5, o * 1.12, 0, o * 1.15); p.quadraticCurveTo(-w * .5, o * 1.12, -w * .82, corner); p.fillStyle = '#7a2b34'; p.fill(); p.save(); p.clip(); p.fillStyle = '#fff'; p.fillRect(-w * .6, -10, w * 1.2, 15); p.fillStyle = '#e27f7f'; p.beginPath(); p.ellipse(0, o * 1.15, w * .5, o * .42, 0, 0, 7); p.fill(); p.restore(); p.lineWidth = 3.5; p.strokeStyle = '#6e3034'; p.stroke() }
    else { if (!man) { p.fillStyle = `rgba(${look.lips},.55)`; p.beginPath(); p.moveTo(-w * .7, corner + 1); p.quadraticCurveTo(-w * .2, -10, 0, -5); p.quadraticCurveTo(w * .2, -10, w * .7, corner + 1); p.quadraticCurveTo(0, 28, -w * .7, corner + 1); p.fill() } p.strokeStyle = '#83403c'; p.lineWidth = 4.4; p.beginPath(); p.moveTo(-w, corner); p.quadraticCurveTo(0, 9 + f.smile * 9, w, corner); p.stroke(); p.lineWidth = 6; for (const s of [-1, 1]) { p.beginPath(); p.moveTo(s * w * .96, corner); p.lineTo(s * w, corner); p.stroke() } }
    p.restore(); map.needsUpdate = true;
  }
  return { map, set(f) { const key = [f.open.toFixed(1), f.smile.toFixed(1), Math.round(f.talk * 4), f.worry.toFixed(1), f.brow.toFixed(1), f.gaze[0].toFixed(1), f.gaze[1].toFixed(1)].join(); const now = performance.now(); if (key !== old && now - since > 55) { old = key; since = now; draw(f) } } };
}

// ---------- hair ----------
function lock(points, wide, thick, color, { tip = .04, lift = 1 } = {}) {
  const path = new THREE.CatmullRomCurve3(points.map(q => new THREE.Vector3(...q)), false, 'centripetal'), n = 8, m = 4, P = [], C = [], I = [], center = new THREE.Vector3(...HEAD), T = new THREE.Vector3(), base = new THREE.Color(color), hsl = base.getHSL({});
  for (let j = 0; j <= n; j++) { const t = j / n, c = path.getPoint(t); path.getTangent(t, T); const out = c.clone().sub(center); out.y *= .25; out.normalize(); const side = new THREE.Vector3().crossVectors(T, out).normalize(), up = new THREE.Vector3().crossVectors(side, T).normalize(), taper = Math.max(tip, (t < .35 ? .72 + .8 * t : 1) * (1 - Math.max(0, (t - .42) / .58) ** 1.7));
    const shine = Math.exp(-(((t - .36) / .13) ** 2)) * .13 * lift, tone = new THREE.Color().setHSL(hsl.h, hsl.s * (1 - shine), clamp(hsl.l * (.72 + t * .42) + shine)); for (let i = 0; i <= m; i++) { const a = i / m * 2 * PI, k = Math.cos(a) * wide * taper, h = Math.sin(a) * thick * taper; P.push(c.x + side.x * k + up.x * h, c.y + side.y * k + up.y * h, c.z + side.z * k + up.z * h); C.push(tone.r, tone.g, tone.b) } }
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const q = m + 1, a = j * q + i, b = a + 1, c = a + q, d = c + 1; I.push(a, d, b, a, c, d) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
/** A point just above the skin of the head. a: 0 is the front, y: -1 chin, 1 top. */
const scalp = (a, y, far = 1.05) => { const s = Math.sin(a), c = Math.cos(a), w = curve(WIDE, Math.max(y, -.1)), d = c > 0 ? curve(FRONT, y) : curve(BACK, Math.max(y, -.25)); return [HEAD[0] + s * w * far, HEAD[1] + y * TALL * (y > .5 ? 1.03 : 1), HEAD[2] + c * d * far] };
function hair(body, look) {
  setSeed(look.seed ?? 5); const color = look.hair, add = (...a) => body.stick('hair', lock(...a), 'head', color), jit = v => random(-v, v);
  { const g = new THREE.SphereGeometry(1, 28, 14, 0, 2 * PI, 0, PI * .62), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), front = Math.max(0, z), yy = Math.max(y, z > .1 ? .3 + z * .16 : z > -.2 ? .1 : -.4), a = Math.atan2(x, z), q = scalp(a, clamp(yy, -.4, .995), 1.055), top = 1 - clamp((yy - .85) / .15) ; p.setXYZ(i, mixN(q[0], q[0], front), q[1] + .004, q[2]) } g.computeVertexNormals(); const c = new THREE.Color(color).multiplyScalar(.6), C = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) C.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); body.stick('hair', g, 'head', color) }
  const part = look.man ? .35 : -.32, crown = [HEAD[0] + part * .04, HEAD[1] + TALL * 1.055, HEAD[2] - .012];
  const fall = (a, y0, end, wide, thick, out = 1.1) => { const mid = scalp(a * .97, mixN(1, y0, .55), 1.12), low = scalp(a, y0, out); add([crown.map((v, i) => v + (mid[i] - v) * .06), mid, low, end], wide, thick, color) };
  // fringe
  const fringe = look.man ? [[-.98, -.02], [-.72, .1], [-.46, .16], [-.2, .2], [.06, .17], [.3, .12], [.56, .1], [.82, .02], [1.06, -.05]] : [[-1.12, -.42], [-.9, -.12], [-.66, .08], [-.44, .19], [.02, .26], [.3, .17], [.56, .06], [.82, -.1], [1.08, -.4]];
  for (const [a, y] of fringe) { const dir = Math.sign(a - part) || 1, e = scalp(a + dir * .15, y, 1.13 + jit(.02)); fall(a * .86 + part * .14, .56, e, look.man ? .019 : .0205, .0068, 1.13) } for (const [a, y] of fringe) if (random() < .75) { const e = scalp(a + jit(.12), y + .1, 1.17); fall(a * .9 + .07, .6, e, .009, .005, 1.155) }
  if (look.style === 'short') {
    for (let r = 0; r < 4; r++) for (let i = 0; i < 17; i++) { const a = 1.05 + (2 * PI - 2.1) * (i + (r % 2) * .5) / 16.5, y = .72 - r * .27, back = Math.cos(a) < 0, end = scalp(a + jit(.1), Math.max(y - .52, back ? -.62 : -.28), 1.09 + jit(.03)), s = scalp(a, y + .16, 1.07), m = scalp(a, y - .16, 1.135); add([s, m, end], .0165, .0068, color) }
    for (let i = 0; i < 15; i++) { const a = random(0, 6.28), s = scalp(a, .93, 1.03), m = scalp(a + .2, .84, 1.17), e = scalp(a + .42, .52, 1.17); add([s, [m[0], m[1] + .012, m[2]], e], .017, .0075, color) }
  } else {
    for (let i = 0; i < 24; i++) { const a = 1.0 + (2 * PI - 2.0) * i / 23, long = look.style === 'bob' ? .02 : 0; const e = look.style === 'bun' ? [jit(.012), HEAD[1] - .055 + jit(.02), HEAD[2] - .1] : [Math.sin(a) * (.098 + jit(.007)), HEAD[1] - .148 + long + jit(.012), HEAD[2] - .012 + Math.cos(a) * .092]; fall(a, .1, e, .021, .0075, 1.13) }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const a = s * (1.0 + i * .15), b = scalp(a, .35, 1.12), m = scalp(a, -.25, 1.17); add([b, m, [s * (.081 - i * .003), HEAD[1] - .115 - i * .012, HEAD[2] + .042 - i * .018], [s * (.07 + i * .006), HEAD[1] - (look.style === 'long' ? .2 : .165) - i * .01, HEAD[2] + .046 - i * .02]], .0125, .006, color) }
    if (look.style === 'long') for (let r = 0; r < 2; r++) for (let i = 0; i < 15; i++) { const u = i / 14 * 2 - 1, a = PI + u * 1.32, b = scalp(a, .1 - r * .1, 1.1 + r * .03), w = .098 - r * .012; add([b, [Math.sin(a) * .097, HEAD[1] - .1, HEAD[2] + Math.cos(a) * .1], [u * w * 1.12, HEAD[1] - .21, HEAD[2] - .102 + Math.abs(u) * .03], [u * w + jit(.012), HEAD[1] - .325 + jit(.025) + Math.abs(u) * .035, HEAD[2] - .112 + jit(.01)]], .0225, .0085, color, { lift: .7 }) }
    if (look.style === 'bun') { for (let i = 0; i < 18; i++) { const a = i / 18 * 2 * PI, r = .036, c = [0, HEAD[1] + .012, HEAD[2] - .128]; add([[c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + .012], [c[0] + Math.cos(a + .7) * r * 1.02, c[1] + Math.sin(a + .7) * r * 1.02, c[2] - .024], [c[0] + Math.cos(a + 1.5) * r * .45, c[1] + Math.sin(a + 1.5) * r * .45, c[2] - .036]], .0125, .008, color) } }
  }
  const ear = new THREE.SphereGeometry(1, 14, 10); for (const s of [-1, 1]) body.stick('skin', ear, 'head', look.skin, place(s * .0815, HEAD[1] - .02, HEAD[2] - .008, 0, s * .35, s * .12, [.0085, .029, .017]));
}

// ---------- body and clothes ----------
function dress(body, look) {
  const man = look.man, k = man ? 1.07 : 1, TW = man ? [[.8, .158], [.9, .16], [1.0, .15], [1.08, .146], [1.18, .158], [1.27, .167], [1.32, .168], [1.36, .155], [1.388, .122], [1.415, .075], [1.44, .054]] : [[.8, .168], [.88, .168], [.97, .148], [1.06, .125], [1.14, .13], [1.24, .143], [1.305, .147], [1.345, .134], [1.378, .102], [1.408, .062], [1.435, .046]];
  const TF = man ? [[.8, .098], [.94, .104], [1.06, .104], [1.2, .118], [1.29, .118], [1.36, .088], [1.41, .056], [1.44, .05]] : [[.8, .104], [.94, .1], [1.05, .09], [1.15, .1], [1.235, .117], [1.3, .1], [1.37, .069], [1.41, .048], [1.435, .044]], TB = [[.8, .114], [.9, .118], [1.03, .088], [1.18, .1], [1.3, .102], [1.37, .074], [1.41, .054], [1.44, .047]];
  const torsoSkin = y => y < 1.0 ? [['hips', 1]] : y < 1.12 ? [['hips', 1 - (y - 1) / .12], ['spine', (y - 1) / .12]] : y < 1.24 ? [['spine', 1 - (y - 1.12) / .12], ['chest', (y - 1.12) / .12]] : y < 1.4 ? [['chest', 1]] : [['chest', .5], ['neck', .5]];
  const torso = (from, to, grow, n, more = () => ({})) => Array.from({ length: n + 1 }, (_, i) => { const y = mixN(from, to, i / n); return { c: [0, y, 0], rx: curve(TW, y) + grow, rz: curve(TF, y) + grow, rb: curve(TB, y) + grow, skin: torsoSkin(y), ...more(y, i / n) } });
  const arm = (s, X, [r0, r1, r2], grow) => { const rings = [], N = 15; for (let i = 0; i <= N; i++) { const t = i / N, y = mixN(.885, 1.385, t), up = clamp((y - 1.06) / .1), sh = clamp((y - 1.27) / .115), r = (y > 1.108 ? mixN(r1, r0, clamp((y - 1.108) / .2)) : mixN(r2, r1, clamp((y - .885) / .223))) + grow, close = y > 1.285 ? Math.sqrt(Math.max(.006, 1 - ((y - 1.285) / .1005) ** 2)) : 1, bend = Math.exp(-(((y - 1.108) / .045) ** 2)); rings.push({ c: [s * mixN(.192, X - sh * sh * .03, clamp((y - .87) / .49)), y, mixN(.004, -.004, t)], rx: r * close, rz: r * 1.06 * close, fold: .35 + bend * 1.7, skin: y < 1.06 ? [['elbow' + 'RL'[+(s > 0)], 1]] : y < 1.16 ? [['elbow' + 'RL'[+(s > 0)], 1 - up], ['arm' + 'RL'[+(s > 0)], up]] : y > 1.32 ? [['arm' + 'RL'[+(s > 0)], 1 - sh * .45], ['chest', sh * .45]] : [['arm' + 'RL'[+(s > 0)], 1]] }) } return rings };
  const o = look.outfit, armX = man ? .182 : .164;
  // neck, shirt
  body.loft('skin', [[1.36, .05], [1.4, .046], [1.44, .0425], [1.49, .042], [1.535, .046]].map(([y, r], i) => ({ c: [0, y, -.004 + i * .002], rx: r * k, rz: r * k, skin: i < 2 ? [['chest', .5], ['neck', .5]] : i < 4 ? [['neck', 1]] : [['neck', .5], ['head', .5]] })), look.skin, { sides: 24 });
  body.loft('cloth', torso(.96, 1.415, .002, 14, y => ({ fold: y < 1.05 ? 1.2 : .4 })), o.shirt, { fold: .0022, sides: 26 });
  // trousers, belt, shoes
  body.loft('cloth', torso(.8, 1.0, .005, 6).map(v => { const t = clamp((v.c[1] - .8) / .1); return { ...v, rz: v.rz * mixN(.5, 1, t), rb: v.rb * mixN(.5, 1, t), rx: v.rx * mixN(.85, 1, t) } }), o.trousers, { sides: 26, cap: 'bottom' }); body.loft('cloth', torso(.985, 1.012, .009, 1), o.belt ?? '#2a211e', { sides: 26 }); body.stick('metal', new THREE.BoxGeometry(.034, .024, .006), 'hips', '#d9b36a', place(0, .998, curve(TF, 1) + .012));
  for (const s of [-1, 1]) { const n = s > 0 ? 'L' : 'R', rings = []; for (let i = 0; i <= 17; i++) { const y = mixN(.085, .9, i / 17), t = clamp((y - .44) / .11), hip = clamp((y - .8) / .1), cut = man ? 1.05 : 1, r = y > .495 ? mixN(.056, .086, clamp((y - .495) / .36) ** .9) : mixN(look.leg ?? .05, .056, clamp((y - .085) / .41)), bend = Math.exp(-(((y - .5) / .05) ** 2)) + Math.exp(-(((y - .11) / .03) ** 2)) * 1.2; rings.push({ c: [s * mixN(.094, .083, i / 17), y, mixN(-.004, .002, i / 17)], rx: r * cut * (1 - hip * .1), rz: r * cut * 1.08 * (1 - hip * .15), fold: .3 + bend * 1.6, skin: y < .44 ? [['knee' + n, 1]] : y < .55 ? [['knee' + n, 1 - t], ['leg' + n, t]] : [['leg' + n, 1 - hip * .5], ['hips', hip * .5]] }) } body.loft('cloth', rings, o.trousers, { fold: .0026, sides: 16 });
    const shoe = new THREE.SphereGeometry(1, 14, 10), p = shoe.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * .046 * (1 + z * .1), Math.max(-.42, y) * .066 * (z > 0 ? 1 - z * .42 : 1), z * .128) } shoe.computeVertexNormals(); body.stick('cloth', shoe, 'foot' + n, o.shoes, place(s * .095, .046, .042)); const sole = new THREE.CylinderGeometry(1, 1, 1, 14); body.stick('cloth', sole, 'foot' + n, o.sole ?? '#1c1816', place(s * .095, .011, .042, 0, 0, 0, [.047, .02, .131])) }
  // sleeves, jacket or jumper
  for (const s of [-1, 1]) body.loft('cloth', arm(s, armX, man ? [.052, .043, .036] : [.043, .036, .031], .006), o.jacket ?? o.shirt, { fold: .003, sides: 14, cap: 'bottom' });
  if (o.kind === 'blazer') {
    const gap = y => y > 1.1 ? .07 + (y - 1.1) * 1.3 : y < 1.0 ? .05 + (1.0 - y) * 1.9 : .05, flare = v => { const g = clamp((1.02 - v.c[1]) / .16) * .017; return { ...v, rx: v.rx + g, rz: v.rz + g, rb: v.rb + g } }, rings = torso(.795, 1.4, .014, 20, y => ({ open: gap(y), fold: .5 })).map(flare); body.loft('cloth', rings, o.jacket, { fold: .002, sides: 30 });
    for (const s of [-1, 1]) { const P = [], C = [], I = [], c = new THREE.Color(o.jacket).multiplyScalar(1.22), M = 16; for (let j = 0; j <= M; j++) { const t = j / M, y = mixN(1.09, 1.41, t), a = gap(y), w = Math.sin(Math.min(1, t * 1.25) * PI * .62) * .046 * (t > .72 && t < .8 ? .62 : 1), rx = curve(TW, y) + .019, rz = curve(TF, y) + .021; for (const q of [0, 1]) { const b = a + q * w / rx; P.push(s * Math.sin(b) * rx, y - q * .006, Math.cos(b) * rz + (q ? .0005 : .004)); C.push(c.r, c.g, c.b) } if (j) { const n = j * 2; s > 0 ? I.push(n - 2, n - 1, n + 1, n - 2, n + 1, n) : I.push(n - 2, n + 1, n - 1, n - 2, n, n + 1) } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); body.stick('cloth2', g, 'chest', o.jacket) }
    for (const y of [1.065, 1.0]) body.stick('metal', new THREE.CylinderGeometry(.0085, .0085, .005, 14), 'spine', '#d9b36a', place(.02, y, curve(TF, y) + .019, PI / 2)); body.stick('cloth2', new THREE.BoxGeometry(.07, .008, .004), 'chest', o.jacket, place(.075, 1.262, .098, 0, .55, .06)); body.stick('metal', new THREE.TorusGeometry(.052, .0012, 3, 24), 'neck', '#e2bf73', place(0, 1.405, .018, PI / 2 + .55)); body.stick('metal', new THREE.SphereGeometry(.0045, 10, 8), 'chest', '#e2bf73', place(0, 1.376, .066));
  } else { const wide = v => { const g = clamp((1.02 - v.c[1]) / .1) * .014; return { ...v, rx: v.rx + g, rz: v.rz + g, rb: v.rb + g } }; body.loft('cloth', torso(.91, 1.4, .017, 19, y => ({ fold: y < 1.02 ? 1.3 : .7 })).map(wide), o.jacket, { fold: .003, sides: 30 }); body.loft('cloth', torso(.872, .925, .021, 2, () => ({ fold: .2, shade: .84 })).map(wide), o.jacket, { sides: 30 }); body.loft('cloth', [[1.385, .076], [1.402, .067], [1.418, .06], [1.424, .056]].map(([y, r]) => ({ c: [0, y, .002], rx: r * k, rz: r * k, tilt: -.014, shade: .84, skin: [['chest', .6], ['neck', .4]] })), o.jacket, { sides: 20 });
    for (const s of [-1, 1]) body.stick('cloth2', new THREE.BoxGeometry(.0035, .33, .001), 'chest', '#e8b53c', place(s * .036, 1.245, curve(TF, 1.25) + .021, .04, 0, s * .1)); body.stick('cloth2', new THREE.BoxGeometry(.058, .082, .003), 'spine', '#fbf8f2', place(0, 1.055, curve(TF, 1.06) + .03)); body.stick('cloth2', new THREE.BoxGeometry(.024, .028, .001), 'spine', '#d9a48a', place(-.012, 1.062, curve(TF, 1.06) + .033)) }
  // collar and cuffs
  for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(.062, .034, 6, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / .062 + .5, d = p.getY(i) > 0 ? 0 : 1, a = .16 + u * 1.5, r = .052 * k + d * .011; p.setXYZ(i, s * Math.sin(a) * r, 1.434 - d * (.034 - u * .012) + Math.cos(a) * -.012, Math.cos(a) * r + .002) } if (s < 0) g.index.array.reverse(); g.computeVertexNormals(); body.stick('cloth2', g, 'neck', o.shirt); body.loft('cloth', [.872, .893].map(y => ({ c: [s * .192, y, .003], rx: man ? .038 : .0335, rz: man ? .039 : .0345, skin: [[s > 0 ? 'elbowL' : 'elbowR', 1]] })), o.shirt, { sides: 18 }) }
  // hands with five fingers
  for (const s of [-1, 1]) { const n = s > 0 ? 'handL' : 'handR', q = man ? 1.12 : 1, x = s * .192, tube = (pts, r) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(v => new THREE.Vector3(...v))), 5, r, 5); body.stick('skin', g, n, look.skin); body.stick('skin', new THREE.SphereGeometry(r, 5, 4), n, look.skin, place(...pts.at(-1))) };
    const palm = new THREE.SphereGeometry(1, 10, 8); body.stick('skin', palm, n, look.skin, place(x, .832, .006, 0, 0, 0, [.0165 * q, .048 * q, .035 * q])); body.stick('skin', new THREE.CylinderGeometry(.02 * q, .021 * q, .05, 14), n, look.skin, place(x, .872, .004, 0, 0, 0, [.86, 1, 1.05]));
    [[.031, .058, .0064], [.0125, .068, .0068], [-.006, .064, .0065], [-.0235, .05, .0057]].forEach(([z, l, r]) => tube([[x, .805, .006 + z * .86], [x - s * .003, .796 - l * .42, .006 + z], [x - s * .012, .798 - l * .8, .006 + z * 1.02], [x - s * .024, .8 - l, .006 + z]], r * q)); tube([[x - s * .004, .848, .03], [x - s * .013, .826, .05], [x - s * .017, .8, .058], [x - s * .019, .783, .058]], .0072 * q) }
}

// ---------- looks ----------
export const looks = {
  selin: { style: 'long', seed: 5, hair: '#38211c', brow: '#3d2722', lash: '#2b1a1c', skin: '#f8d9c4', shade: '196,124,102', blush: '240,138,122', lips: '206,92,92', eyes: ['#2c1812', '#6e4128', '#c98d55'], outfit: { kind: 'blazer', shirt: '#f7f2ea', jacket: '#2f4a5e', trousers: '#262a35', shoes: '#231c1c' } },
  deniz: { man: true, style: 'short', seed: 21, hair: '#23252f', brow: '#262731', lash: '#1b1a22', skin: '#eec4a4', shade: '170,104,82', blush: '224,126,104', lips: '190,96,88', eyes: ['#121f2f', '#2d5872', '#7fb4c9'], leg: .056, outfit: { kind: 'jumper', shirt: '#eef1f4', jacket: '#b98a55', trousers: '#39404e', shoes: '#eceae4', sole: '#ffffff' } },
};


let shadowLook;
export function makePerson(look) {
  const body = new Body(), group = new THREE.Group(), bones = BONES.map(([name]) => { const b = new THREE.Bone(); b.name = name; return b }), B = Object.fromEntries(bones.map(b => [b.name, b]));
  BONES.forEach(([, parent, x, y, z], i) => { if (parent) { const p = BONES[ID[parent]]; bones[i].position.set(x - p[2], y - p[3], z - p[4]); B[parent].add(bones[i]) } else bones[i].position.set(x, y, z) }); group.add(B.hips); group.updateMatrixWorld(true); const headScale = look.man ? 1.13 : 1.1;
  dress(body, look); hair(body, look); const face = makeFace(look), headG = headShape(look.man); body.stick('face', headG, 'head', '#ffffff');
  const skeleton = new THREE.Skeleton(bones), light = { low: uniform(new THREE.Color(.3, .3, .3)), high: uniform(new THREE.Color(.5, .5, .5)), key: uniform(new THREE.Color(.5, .5, .5)), way: uniform(new THREE.Vector3(0, 1, 0)) };
  const skinned = (g, m) => { const mesh = new THREE.SkinnedMesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = m.userData.order; mesh.bind(skeleton, new THREE.Matrix4()); group.add(mesh); return mesh };
  // three draws for one person: body, face and the dark line around them
  const { face: faces, ...rest } = body.bins, thicker = (g, w) => { const e = g.clone(), p = e.attributes.position, n = e.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * w, p.getY(i) + n.getY(i) * w, p.getZ(i) + n.getZ(i) * w); return e };
  skinned(mergeGeometries(Object.values(rest).flat()), human(light)); skinned(mergeGeometries(faces), human(light, face.map));
  const skinTone = g => { const e = g.clone(), c = new THREE.Color(look.skin), a = e.attributes.color; for (let i = 0; i < a.count; i++) a.setXYZ(i, c.r, c.g * .8, c.b * .75); return e };
  const outline = skinned(mergeGeometries([...['skin', 'cloth', 'hair'].flatMap(kind => rest[kind].map(g => thicker(kind === 'skin' ? skinTone(g) : g, kind === 'hair' ? .0009 : .0013))), ...faces.map(g => thicker(skinTone(g), .0013))]), lineColored());
  const under = new THREE.Mesh(new THREE.PlaneGeometry(.78, .62), shadowLook ??= footShadow()); under.rotation.x = -PI / 2; under.position.y = .024; under.renderOrder = 9; group.add(under);
  B.head.scale.setScalar(headScale); const person = { group, light, under, outline, bones: B, face, look, mood: { smile: .3, worry: 0, brow: 0, talk: 0 }, pose: 'stand', time: random(0, 9), talking: false, now: {}, gaze: [0, 0], blink: 2 };
  person.update = (dt, eye) => animate(person, dt, eye); return person;
}

// ---------- movement: every pose is a list of joint angles, and the body moves softly to it ----------
function target(p) {
  const t = p.time, s = Math.sin, a = { y: 0, z: 0, hipsX: 0, hipsY: 0, spineX: .03, chestX: .02 + s(t * 1.7) * .012, chestY: 0, headX: 0, headY: 0, headZ: 0, legLX: 0, legRX: 0, legLZ: .015, legRZ: -.015, kneeL: .02, kneeR: .02, footL: 0, footR: 0, armLX: .04 + s(t * 1.7) * .01, armRX: .04 + s(t * 1.7 + .4) * .01, armLZ: .075, armRZ: -.075, armLY: 0, armRY: 0, elbowL: -.16, elbowR: -.16, handL: 0, handR: 0 };
  if (p.pose === 'walk' || p.pose === 'run') {
    const run = p.pose === 'run', f = p.step, w = run ? .92 : .5, L = s(f), R = -L; Object.assign(a, { legLX: -L * w - (run ? .18 : .04), legRX: -R * w - (run ? .18 : .04), kneeL: (run ? .5 : .14) + Math.max(0, s(f - 1.25 + PI)) * (run ? 1.35 : .85), kneeR: (run ? .5 : .14) + Math.max(0, s(f - 1.25)) * (run ? 1.35 : .85), footL: L * .22, footR: R * .22, armLX: L * (run ? .85 : .42), armRX: R * (run ? .85 : .42), elbowL: run ? -1.6 : -.32 - Math.max(0, -L) * .25, elbowR: run ? -1.6 : -.32 - Math.max(0, L) * .25, armLZ: run ? .14 : .09, armRZ: run ? -.14 : -.09, chestY: L * (run ? .2 : .1), hipsY: -L * (run ? .14 : .08), spineX: run ? .2 : .05, headX: run ? -.12 : -.02, y: (run ? Math.abs(s(f)) * .05 - .035 : Math.abs(Math.cos(f)) * .022 - .02) });
  } else if (p.pose === 'sit' || p.pose === 'type') {
    const type = p.pose === 'type', tap = type ? s(t * 17) * .035 : 0, tap2 = type ? s(t * 13 + 1) * .035 : 0; Object.assign(a, { y: -.425, z: -.02, legLX: -1.5, legRX: -1.5, legLZ: .07, legRZ: -.07, kneeL: 1.48, kneeR: 1.44, spineX: type ? .1 : -.06, headX: type ? .1 : .02, armLX: type ? -.62 : -.36, armRX: type ? -.62 : -.36, elbowL: type ? -1.02 + tap : -.95, elbowR: type ? -1.02 + tap2 : -.95, armLZ: .1, armRZ: -.1, armLY: -.24, armRY: .24, handL: type ? .1 : .2, handR: type ? .1 : .2, headY: type ? s(t * .45) * .14 : 0 });
  } else if (p.pose === 'ask') Object.assign(a, { armRX: -.78 + s(t * 2.2) * .04, elbowR: -1.35 + s(t * 2.9) * .07, armRY: .35, armRZ: -.12, handR: -.2, spineX: .07, headZ: .05, headX: .02 });
  else if (p.pose === 'explain') Object.assign(a, { armLX: -.4 + s(t * 1.9) * .13, elbowL: -1.35 + s(t * 2.6) * .18, armRX: -.34 + s(t * 1.7 + 1) * .1, elbowR: -1.28 + s(t * 2.2 + 2) * .16, armLY: -.12, armRY: .12, armLZ: .14, armRZ: -.14, headX: s(t * 2.4) * .035, headZ: s(t * 1.1) * .03 });
  return a;
}
const spot = new THREE.Vector3();
function animate(p, dt, eye) {
  p.time += dt; const goal = target(p), k = 1 - Math.exp(-dt * (p.pose === 'run' || p.pose === 'walk' ? 14 : 7)), n = p.now, B = p.bones; for (const key in goal) n[key] = n[key] === undefined ? goal[key] : n[key] + (goal[key] - n[key]) * k;
  let turn = 0, nod = 0, gx = 0, gy = 0; if (eye) { p.group.worldToLocal(spot.copy(eye)); spot.y -= 1.56 + n.y; const flat = Math.hypot(spot.x, spot.z), yaw = Math.atan2(spot.x, spot.z), pitch = -Math.atan2(spot.y, flat); if (Math.abs(yaw) < 1.5 && flat < 5) { turn = clamp(yaw, -.95, .95) * .72; nod = clamp(pitch, -.4, .4) * .6; gx = clamp((yaw - turn) * 2.4, -1, 1); gy = clamp((pitch - nod) * 3, -1, 1) } } if (!eye) { gx = Math.sin(p.time * .6) * .25; gy = p.pose === 'type' ? .35 : 0 }
  n.turn = (n.turn ?? 0) + (turn - (n.turn ?? 0)) * (1 - Math.exp(-dt * 5)); n.nod = (n.nod ?? 0) + (nod - (n.nod ?? 0)) * (1 - Math.exp(-dt * 5));
  B.hips.position.y = .93 + n.y; B.hips.position.z = n.z; B.hips.rotation.set(n.hipsX, n.hipsY, 0); B.spine.rotation.set(n.spineX, n.chestY * .5, 0); B.chest.rotation.set(n.chestX, n.chestY * .5 + n.turn * .12, 0); B.neck.rotation.set(n.headX * .4 + n.nod * .4, n.turn * .35 + n.headY * .4, 0); B.head.rotation.set(n.headX * .6 + n.nod * .6 - n.spineX * .5, n.turn * .53 + n.headY * .6, n.headZ);
  for (const s of ['L', 'R']) { B['leg' + s].rotation.set(n[`leg${s}X`], 0, n[`leg${s}Z`]); B['knee' + s].rotation.x = n['knee' + s]; B['foot' + s].rotation.x = n['foot' + s]; B['arm' + s].rotation.set(n[`arm${s}X`], n[`arm${s}Y`], n[`arm${s}Z`], 'YXZ'); B['elbow' + s].rotation.x = n['elbow' + s]; B['hand' + s].rotation.x = n['hand' + s] }
  p.blink -= dt; if (p.blink < -.16) p.blink = random(1.8, 5); const open = p.blink < 0 ? Math.abs(p.blink + .08) / .08 : 1, m = p.mood, speak = p.talking ? Math.max(0, .45 + .55 * Math.sin(p.time * 15) * Math.sin(p.time * 6.3)) : 0;
  p.face.set({ open: open * (m.eyes ?? 1), smile: m.smile, worry: m.worry, brow: m.brow, talk: speak, gaze: [Math.round(gx * 5) / 5, Math.round(gy * 5) / 5] });
}
