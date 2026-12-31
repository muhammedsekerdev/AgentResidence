// An office that fits the words of the Patron. Claude Code draws a plan for it: colors, pictures for the wall and things
// made of simple parts. The plan is only data. We check every number and every picture before we use it.
import * as THREE from 'three';
import { ball, ring, round, tube } from './parts.js';
import { lang, languages } from './words.js';

const SHAPES = ['box', 'cyl', 'cone', 'ball', 'ring'], LOOKS = { wood: 'oak', dark: 'walnut', metal: 'steel', gold: 'brass', fabric: 'fabric', leather: 'leather', paint: 'satin', matte: 'matte', shiny: 'pearl', leaf: 'leaf', light: 'lampWarm' };
export const system = `You design one office room in a game. The style is a real, elegant office with a little anime. You get the name and the description of a project. Design the office so that everybody sees at once what the project is about. Answer with one JSON object and nothing else.

{
 "idea": "one short sentence for the owner about the idea, in LANGUAGE",
 "accent": "#rrggbb", "wall": "#rrggbb" (a light color), "rug": "#rrggbb",
 "floor": "oak" | "walnut" | "carpet",
 "desks": "island" (two pairs face to face) | "flank" (left and right, a big thing in the middle) | "pairs" (two rows on the left),
 "roof": "slats" | "ring" | "discs",
 "pictures": [4 SVG strings],
 "big": [3 things], "small": [4 things]
}

Pictures: posters for the wall about the topic, flat and beautiful, rich in shapes, few or no words. Each is <svg viewBox="0 0 500 700">, fills all of it, under 1800 characters, only rect, circle, ellipse, path, polygon, line, polyline, g, text, linearGradient, radialGradient, stop and defs. Attributes in single quotes. No style element, no links, no filter, no image.

A thing: {"name": "...", "parts": [{"s": shape, "at": [x, y, z], "size": [w, h, d], "turn": [x, y, z], "c": "#rrggbb", "m": look}]}
Shapes: box, cyl (stands on y), cone (point up), ball, ring (lies in the xy plane, looks to z). "at" is the middle of the part in metres, y = 0 is the floor, z goes to the viewer. "size" is the full size before turning. "turn" is in degrees and may be left out. Looks: ${Object.keys(LOOKS).join(', ')}. "light" really glows, use it for at most two small parts of a thing.
Big things stand on the floor: at most 1.9 wide, 2.2 high and 1.4 deep, 10 to 24 parts. Make them objects that belong to the topic and that you know at once from their shape: for a pet shop a cat tree, for a bakery an oven with loaves. Real sizes, parts that touch each other, nothing in the air. One of them may be a place to sit. In "flank" the second one stands in the middle of the room and is seen from all sides.
Small things stand on a low shelf: at most .5 wide, .34 high and .3 deep, 3 to 9 parts, y = 0 is the top of the shelf.`.replace('LANGUAGE', languages[lang] ?? 'Turkish');

const number = (v, low, high, other) => Number.isFinite(+v) ? Math.min(high, Math.max(low, +v)) : other, color = (v, other) => /^#[0-9a-f]{6}$/i.test(v) ? v : other, one = (v, list) => list.includes(v) ? v : list[0];
/** A drawing without any way to load something or to run something. */
function drawing(text) {
  if (typeof text !== 'string' || text.length > 9000) return null; const t = text.trim(); if (!/^<svg[\s>][\s\S]*<\/svg>$/i.test(t) || /<\s*(script|foreignobject|image|use|style|a|iframe|animate\w*|set|filter)[\s>\/]|<!/i.test(t) || /href|\son\w+\s*=|url\(\s*['"]?(?!#)|&(?!#?\w+;)/i.test(t)) return null;
  return t.replace(/^<svg[^>]*>/i, `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="700" viewBox="0 0 500 700">`);
}
const part = p => { const at = [0, 1, 2].map(i => number(p?.at?.[i], -3, 3, 0)), size = [0, 1, 2].map(i => number(p?.size?.[i], .004, 3, .1)), turn = [0, 1, 2].map(i => number(p?.turn?.[i], -360, 360, 0)); return { s: one(p?.s, SHAPES), at, size, turn, c: color(p?.c, '#b9b2a6'), m: p?.m in LOOKS ? p.m : 'matte' } };
const things = (list, most, parts) => (Array.isArray(list) ? list : []).slice(0, most).map(t => ({ name: String(t?.name ?? '').slice(0, 40), parts: (Array.isArray(t?.parts) ? t.parts : []).slice(0, parts).map(part) })).filter(t => t.parts.length > 1);
/** The answer as a plan that is safe to use, or null. */
export function plan(text) {
  let d; try { d = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) } catch { return null } const accent = color(d.accent, null), big = things(d.big, 3, 26); if (!accent || !big.length) return null; const wall = new THREE.Color(color(d.wall, '#f1ece3')), h = wall.getHSL({}); wall.setHSL(h.h, Math.min(h.s, .5), Math.max(h.l, .72));
  return { idea: String(d.idea ?? '').replace(/\s+/g, ' ').slice(0, 160), accent, wall: '#' + wall.getHexString(), rug: color(d.rug, accent), floor: one(d.floor, ['oak', 'walnut', 'carpet']), desks: one(d.desks, ['island', 'flank', 'pairs']), roof: one(d.roof, ['slats', 'ring', 'discs']), pictures: (Array.isArray(d.pictures) ? d.pictures : []).map(drawing).filter(Boolean).slice(0, 4), big, small: things(d.small, 4, 10) };
}

// ---------- the pictures are made before the room is built ----------
const made = new Map();
export async function readPictures(design) { for (const t of design?.pictures ?? []) if (!made.has(t)) { const img = new Image(500, 700); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(t); made.set(t, await img.decode().then(() => img, () => null)) } }
/** One poster of the plan, or null when it could not be drawn. */
export const posterOf = (design, i) => { const list = design.pictures.map(t => made.get(t)).filter(Boolean), img = list[i % (list.length || 1)]; return img && (pen => { pen.fillStyle = '#f4efe6'; pen.fillRect(0, 0, 500, 700); pen.drawImage(img, 0, 0, 500, 700) }) };

/** Puts a thing on the floor (or on a shelf) at the origin of the kit. It never gets bigger than `limit`. Returns its size. */
export function build(k, thing, limit) {
  const box = new THREE.Box3(), P = new THREE.Vector3(), E = p => new THREE.Euler(...p.turn.map(v => v * Math.PI / 180), 'YXZ'); for (const p of thing.parts) { const m = new THREE.Matrix4().makeRotationFromEuler(E(p)).setPosition(...p.at); for (let i = 0; i < 8; i++) box.expandByPoint(P.set((i & 1 ? .5 : -.5) * p.size[0], (i & 2 ? .5 : -.5) * p.size[1], (i & 4 ? .5 : -.5) * p.size[2]).applyMatrix4(m)) }
  const size = box.getSize(new THREE.Vector3()), middle = box.getCenter(new THREE.Vector3()), s = Math.min(1, limit[0] / size.x, limit[1] / size.y, limit[2] / size.z); let lights = 0;
  for (const p of thing.parts) {
    const [w, h, d] = p.size.map(v => Math.max(.003, v * s)), at = [(p.at[0] - middle.x) * s, (p.at[1] - box.min.y) * s + .001, (p.at[2] - middle.z) * s], light = p.m === 'light' && Math.max(w, h, d) < .6 && ++lights < 3, more = { turn: p.turn.map(v => v * Math.PI / 180), color: p.c }, look = p.m === 'light' && !light ? 'pearl' : LOOKS[p.m], n = Math.max(w, d) < .08 ? 10 : Math.max(w, d) < .3 ? 16 : 26;
    const [geometry, scale] = { box: () => [round(...[w, h, d].map(v => +v.toFixed(4)), Math.min(.012, Math.min(w, h, d) * .2)), 1], cyl: () => [tube(.5, 1, .5, n), [w, h, d]], cone: () => [tube(.5, 1, .02, n), [w, h, d]], ball: () => [ball(.5, n), [w, h, d]], ring: () => [ring(.42, .08, Math.PI * 2, n + 6), [w, h, d / .16]] }[p.s](); k.add(look, geometry, at, { ...more, scale });
  }
  return { w: size.x * s, h: size.y * s, d: size.z * s };
}
