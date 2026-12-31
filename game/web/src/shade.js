// How things look on the screen. Light is not calculated while you play: it comes from a light
// picture that `bake.js` made before. So one pixel needs only a few texture reads.
import * as THREE from 'three';
import { acesFilmicToneMapping, attribute, cameraPosition, cameraViewMatrix, cubeTexture, dot, float, length, max, min, mix, normalMap, normalWorld, normalize, positionWorld, pow, reflect, saturate, select, smoothstep, sRGBTransferOETF, screenUV, texture, time, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';

const blank = srgb => { const t = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255]), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t };
const emptyCube = new THREE.CubeRenderTarget(4, { type: THREE.HalfFloatType }).texture;
/** The light picture keeps the square root of the light, up to this value. */
export const RANGE = 12;
export const exposure = uniform(1), raw = uniform(0), townSky = uniform(new THREE.Color()), townSun = uniform(new THREE.Color()), townLit = uniform(0), sunWay = uniform(new THREE.Vector3(0, 1, 0)), haze = uniform(new THREE.Color('#cfe3ee'));
/** The film: from real light to screen colors. `raw` = 1 keeps real light for reflections and for "high". */
export const develop = c => sRGBTransferOETF(acesFilmicToneMapping(c, exposure)), film = c => mix(develop(c), c, raw);
const paint = (name, order, color, more = {}) => { const m = new THREE.NodeMaterial(); m.name = name; m.userData.order = order; m.fragmentNode = color; m.fog = false; Object.assign(m, more); return m };

// ---------- spaces ----------
// All rooms use the same materials. What is different in every room (its light picture, its reflection and
// its size) is in `mesh.userData.space`, and the graphics card gets it together with the mesh.
const from = key => ({ object }) => (object.userData.space ?? empty)[key], cubeOf = node => { node.update = ({ object }) => { node.value = (object.userData.space ?? empty).cube }; node.updateType = 'object'; return node };
export const makeSpace = ({ min, max, eye }) => ({ min: new THREE.Vector3(...min), max: new THREE.Vector3(...max), eye: new THREE.Vector3(...eye), light: blank(), cube: emptyCube, target: new THREE.CubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) });
const empty = { min: new THREE.Vector3(-5, 0, -5), max: new THREE.Vector3(5, 3, 5), eye: new THREE.Vector3(0, 1.5, 0), light: blank(), cube: emptyCube };
const lightMap = texture(blank(), uv(1)).onObjectUpdate(from('light')), low = uniform(new THREE.Vector3()).onObjectUpdate(from('min')), high = uniform(new THREE.Vector3()).onObjectUpdate(from('max')), middle = uniform(new THREE.Vector3()).onObjectUpdate(from('eye'));
/** One small picture around the middle of each room. Shiny things use it as a mirror. */
export function takeReflections(renderer, scene, spaces) {
  for (const s of spaces) s.cube = emptyCube; raw.value = 1;
  for (const s of spaces) { const c = new THREE.CubeCamera(.05, 1500, s.target); c.position.copy(s.eye); c.update(renderer, scene) }
  raw.value = 0; for (const s of spaces) s.cube = s.target.texture;
}
/** The picture is taken from one place, so the way is corrected with the size of the room. */
const mirror = (way, blur) => { const far = max(high.sub(positionWorld).div(way), low.sub(positionWorld).div(way)); return cubeOf(cubeTexture(emptyCube, positionWorld.add(way.mul(max(.05, min(far.x, min(far.y, far.z))))).sub(middle)).level(blur)).rgb };

/** Everything that does not move: color x light picture + a little reflection. */
export function still(name, { map, bumps, metres = 1, shine = 1, order = 0, both = false } = {}) {
  const at = uv().div(metres), kind = attribute('kind', 'vec2'), rough = kind.x, metal = kind.y; let color = attribute('color', 'vec3'), n = normalWorld;
  if (map) color = color.mul(texture(map, at).rgb);
  if (bumps) { const b = texture(bumps, at); color = color.mul(b.x.add(b.y).sub(1).mul(.55).add(1)); if (shine > 0) n = normalMap(b, vec2(.5, .5)).transformDirection(cameraViewMatrix) }
  const l = lightMap.rgb, baked = l.mul(l).mul(RANGE), light = both ? baked.mul(.85).add(dot(baked, vec3(.33)).mul(.1)).add(.16) : baked; if (!(shine > 0)) return paint(name, order, vec4(film(color.mul(light)), 1), both ? { side: THREE.DoubleSide } : {});
  const look = normalize(positionWorld.sub(cameraPosition)), edge = pow(float(1).sub(saturate(dot(n, look).negate())), 5), seen = mirror(reflect(look, n), rough.mul(6.5)), open = saturate(dot(light, vec3(.33)).mul(3).add(.12));
  const glossy = edge.mul(float(1).sub(rough).pow2()).add(.04).mul(shine), plain = mix(color.mul(light), seen.mul(open), glossy), metallic = seen.mul(color).mul(open.mul(.7).add(.3)).add(color.mul(light).mul(.35));
  return paint(name, order, vec4(film(mix(plain, metallic, metal)), 1), both ? { side: THREE.DoubleSide } : {});
}
export const glowing = (name, color) => { const power = uniform(1); const m = paint(name, 1, vec4(film(uniform(new THREE.Color(color)).mul(power)), 1)); m.userData.power = power; return m };
export function glass() {
  const look = normalize(positionWorld.sub(cameraPosition)), n = select(dot(normalWorld, look).greaterThan(0), normalWorld.negate(), normalWorld), edge = pow(float(1).sub(saturate(dot(n, look).negate())), 4);
  return paint('glass', 20, vec4(film(mirror(reflect(look, n), float(0)).mul(.9).add(.02)), edge.mul(.55).add(.07)), { transparent: true, depthWrite: false, side: THREE.DoubleSide });
}
/** A flat picture on a wall. Its light is one number for each time of the day. */
const picture = clear => { const light = uniform(new THREE.Color(1, 1, 1)).onObjectUpdate(({ object }) => object.userData.light), t = texture(blank(true)).onObjectUpdate(({ object }) => object.userData.map); return paint('picture', 3, vec4(film(t.rgb.mul(light)), t.a), clear ? { transparent: true, depthWrite: false } : {}) };
const pictures = {}; export const flat = clear => pictures[!!clear] ??= picture(clear);
/** A computer screen. The code moves in the shader, so no picture is sent again. */
export function screen(frame, sheet, speed, area, long) {
  const power = uniform(1), p = uv(), [x, y, w, h] = area, inside = p.x.greaterThan(x).and(p.x.lessThan(x + w)).and(p.y.greaterThan(y)).and(p.y.lessThan(y + h)), code = texture(sheet, vec2(p.x.sub(x).div(w), p.y.sub(y).div(h).sub(1).mul(long).sub(time.mul(speed).mul(8).floor().div(8)))), back = texture(frame).rgb;
  const m = paint('screen', 2, vec4(film(mix(back, code.rgb.div(max(code.a, .01)), code.a.mul(select(inside, 1, 0))).mul(power)), 1)); m.userData.power = power; return m;
}
/** A page to read: its colors are not changed by the film, except on "high", where they go through it later. */
let page; export const screenPage = () => page ??= (() => { const c = texture(blank(true)).onObjectUpdate(({ object }) => object.userData.map).rgb; return paint('page', 2, vec4(mix(sRGBTransferOETF(c), c.mul(.9), raw), 1)) })();
export function town(map, lights) {
  const far = length(positionWorld.sub(cameraPosition)), side = saturate(dot(normalWorld, sunWay)), sunny = vec3(townSky).add(vec3(townSun).mul(side));
  const day = texture(map).rgb.mul(attribute('color', 'vec3')).mul(sunny).mul(.62), lit = texture(lights).rgb.mul(townLit); return paint('town', 11, vec4(film(mix(day.add(lit), haze, smoothstep(20, 620, far).mul(.92))), 1), { userData: { order: 11, pictures: [map, lights] } });
}
/** Always give two different pictures: when both are the same, three.js makes one texture of them and the second is never seen. */
export function sky(map, other) { const node = texture(map), next = texture(other), part = uniform(0), power = uniform(1), m = paint('sky', 12, vec4(film(mix(node.rgb.sqrt(), next.rgb.sqrt(), part).pow(2).mul(power)), 1), { side: THREE.BackSide, depthWrite: false }); m.userData = { ...m.userData, node, next, part, power }; return m }

/** Two light pictures become one. They keep square roots, so the mix is made with the real light. */
let blender; export function blendLight(renderer, a, b, part, target) {
  blender ??= (() => { const A = texture(a, uv()), B = texture(b, uv()), k = uniform(0), m = new THREE.NodeMaterial(); m.fragmentNode = vec4(mix(A.rgb.mul(A.rgb), B.rgb.mul(B.rgb), k).sqrt(), 1); m.depthTest = m.depthWrite = false; return { A, B, k, quad: new THREE.QuadMesh(m) } })();
  blender.A.value = a; blender.B.value = b; blender.k.value = part; const old = renderer.getRenderTarget(); renderer.setRenderTarget(target); blender.quad.render(renderer); renderer.setRenderTarget(old);
}

// ---------- people: soft light from the room and one clear anime shadow edge ----------
export function human(light, map) {
  const color = map ? texture(map).rgb : attribute('color', 'vec3'), n = normalWorld, up = n.y.mul(.5).add(.5), look = normalize(cameraPosition.sub(positionWorld));
  const side = smoothstep(-.04, .16, dot(n, light.way)), rim = pow(float(1).sub(saturate(dot(n, look))), 3).mul(saturate(dot(n, light.way).add(.35))).mul(map ? 0 : .35);
  return paint('person', -2, vec4(film(color.mul(mix(light.low, light.high, up).add(light.key.mul(side)).add(light.key.mul(rim)))), 1), { side: map ? THREE.FrontSide : THREE.DoubleSide });
}
export const line = color => paint('line', -1, vec4(film(vec3(uniform(new THREE.Color(color)))), 1), { side: THREE.BackSide });
export const lineColored = () => paint('line', -1, vec4(film(attribute('color', 'vec3').mul(.16)), 1), { side: THREE.BackSide });
/** The tall mirror shows a second picture of the room. `raw` is the same in both pictures. */
export const looking = map => paint('looking', 4, vec4(texture(map, vec2(screenUV.x.oneMinus(), screenUV.y)).rgb.mul(vec3(.96, .985, .98)), 1));
export const footShadow = () => { const r = length(uv().sub(.5)).mul(2); return paint('shadow', 9, vec4(0, 0, 0, smoothstep(1, .1, r).mul(.5)), { transparent: true, depthWrite: false }) };

/** Broken glass in the light of the town. `soft` says how clear a part is: the edges shine. */
export function shard() { const look = normalize(cameraPosition.sub(positionWorld)), glint = pow(saturate(dot(normalWorld, normalize(sunWay.add(look))).abs()), 20), light = vec3(townSky).mul(1.2).add(vec3(townSun).mul(.4)).add(.1); return paint('shard', 22, vec4(film(light.mul(glint.mul(2).add(1))), saturate(attribute('soft', 'float').add(glint.mul(.4)))), { transparent: true, depthWrite: false, side: THREE.DoubleSide }) }

// ---------- small loose things: a glass of tea, drops, wet places. One light for all of them ----------
export const handLight = uniform(new THREE.Vector3(.8, .8, .8));
export function simple(name, order, color, { alpha = 1, edge, solid, edges } = {}) {
  const c = vec3(uniform(new THREE.Color(color))), a = uniform(alpha), n = normalWorld, look = normalize(cameraPosition.sub(positionWorld)), rim = float(1).sub(saturate(dot(n, look).abs())), soft = n.y.mul(.18).add(.9);
  const m = paint(name, order, edge ? vec4(film(handLight.mul(pow(rim, 2).mul(1.1).add(.55))), pow(rim, 1.6).mul(.62).add(.09)) : vec4(film(c.mul(handLight).mul(soft)), edges ? a.mul(attribute('soft', 'float')) : a), solid ? {} : { transparent: true, depthWrite: false, side: THREE.DoubleSide }); m.userData.alpha = a; return m;
}
