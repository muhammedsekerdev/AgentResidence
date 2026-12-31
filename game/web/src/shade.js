// How things look on the screen. Light is not calculated while you play: it comes from a light
// picture that `bake.js` made before. So one pixel needs only a few texture reads.
import * as THREE from 'three';
import { Fn, If, acesFilmicToneMapping, attribute, cameraPosition, cameraViewMatrix, cubeTexture, dot, float, length, max, min, mix, normalMap, normalWorld, normalize, positionWorld, pow, reflect, saturate, select, smoothstep, sRGBTransferOETF, texture, time, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';

const blank = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255]), 1, 1); blank.needsUpdate = true;
const emptyCube = new THREE.CubeRenderTarget(4, { type: THREE.HalfFloatType }).texture;
/** The light picture keeps the square root of the light, up to this value. */
export const RANGE = 12;
export const exposure = uniform(1), raw = uniform(0), lightMap = texture(blank, uv(1)), night = uniform(0), sunWay = uniform(new THREE.Vector3(0, 1, 0)), haze = uniform(new THREE.Color('#cfe3ee'));
/** The film: from real light to screen colors. `raw` = 1 keeps real light for reflections and for "high". */
export const develop = c => sRGBTransferOETF(acesFilmicToneMapping(c, exposure)), film = c => mix(develop(c), c, raw);
const paint = (name, order, color, more = {}) => { const m = new THREE.NodeMaterial(); m.name = name; m.userData.order = order; m.fragmentNode = color; m.fog = false; Object.assign(m, more); return m };

// ---------- reflections: one small picture of each room, corrected for the size of the room ----------
const boxes = [{ min: [-5.45, 0, -7.95], max: [5.45, 3.1, 0], eye: [.6, 1.4, -3.6] }, { min: [-3.75, 0, 0], max: [3.75, 3.1, 5.65], eye: [0, 1.5, 1.5] }].map(b => ({ ...b, node: cubeTexture(emptyCube), target: new THREE.CubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) }));
export function takeReflections(renderer, scene) {
  for (const b of boxes) b.node.value = emptyCube; raw.value = 1;
  for (const b of boxes) { const c = new THREE.CubeCamera(.05, 1500, b.target); c.position.set(...b.eye); c.update(renderer, scene) }
  raw.value = 0; for (const b of boxes) b.node.value = b.target.texture;
}
const mirror = (way, blur) => {
  const see = b => { const far = max(vec3(...b.max).sub(positionWorld).div(way), vec3(...b.min).sub(positionWorld).div(way)); return b.node.sample(positionWorld.add(way.mul(min(far.x, min(far.y, far.z)))).sub(vec3(...b.eye))).level(blur).rgb };
  return Fn(() => { const seen = vec3(0).toVar(); If(positionWorld.z.greaterThan(0), () => { seen.assign(see(boxes[1])) }).Else(() => { seen.assign(see(boxes[0])) }); return seen })();
};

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
export function flat(map, { clear = false } = {}) { const light = uniform(new THREE.Color(1, 1, 1)), t = texture(map), m = paint('picture', 3, vec4(film(t.rgb.mul(light)), t.a), clear ? { transparent: true, depthWrite: false } : {}); m.userData.light = light; return m }
/** A computer screen. The code moves in the shader, so no picture is sent again. */
export function screen(frame, sheet, speed, area, long) {
  const power = uniform(1), p = uv(), [x, y, w, h] = area, inside = p.x.greaterThan(x).and(p.x.lessThan(x + w)).and(p.y.greaterThan(y)).and(p.y.lessThan(y + h)), code = texture(sheet, vec2(p.x.sub(x).div(w), p.y.sub(y).div(h).sub(1).mul(long).sub(time.mul(speed).mul(8).floor().div(8)))), back = texture(frame).rgb;
  const m = paint('screen', 2, vec4(film(mix(back, code.rgb.div(max(code.a, .01)), code.a.mul(select(inside, 1, 0))).mul(power)), 1)); m.userData.power = power; return m;
}
/** A page to read: its colors are not changed by the film, except on "high", where they go through it later. */
export const screenPage = map => { const c = texture(map).rgb; return paint('page', 2, vec4(mix(sRGBTransferOETF(c), c.mul(.9), raw), 1)) };
export function town(map, lights) {
  const far = length(positionWorld.sub(cameraPosition)), side = saturate(dot(normalWorld, sunWay)), sunny = mix(vec3(.62, .7, .8).add(vec3(1.1, .98, .82).mul(side)), vec3(.22, .19, .3).add(vec3(.95, .42, .26).mul(side)), night);
  const day = texture(map).rgb.mul(attribute('color', 'vec3')).mul(sunny).mul(.62), lit = texture(lights).rgb.mul(night).mul(1.3); return paint('town', 11, vec4(film(mix(day.add(lit), haze, smoothstep(20, 620, far).mul(.92))), 1));
}
export function sky(map) { const node = texture(map), power = uniform(1), m = paint('sky', 12, vec4(film(node.rgb.mul(power)), 1), { side: THREE.BackSide, depthWrite: false }); m.userData = { ...m.userData, node, power }; return m }

// ---------- people: soft light from the room and one clear anime shadow edge ----------
export function human(light, map) {
  const color = map ? texture(map).rgb : attribute('color', 'vec3'), n = normalWorld, up = n.y.mul(.5).add(.5), look = normalize(cameraPosition.sub(positionWorld));
  const side = smoothstep(-.04, .16, dot(n, light.way)), rim = pow(float(1).sub(saturate(dot(n, look))), 3).mul(saturate(dot(n, light.way).add(.35))).mul(map ? 0 : .35);
  return paint('person', -2, vec4(film(color.mul(mix(light.low, light.high, up).add(light.key.mul(side)).add(light.key.mul(rim)))), 1), { side: map ? THREE.FrontSide : THREE.DoubleSide });
}
export const line = color => paint('line', -1, vec4(film(vec3(uniform(new THREE.Color(color)))), 1), { side: THREE.BackSide });
export const lineColored = () => paint('line', -1, vec4(film(attribute('color', 'vec3').mul(.16)), 1), { side: THREE.BackSide });
export const footShadow = () => { const r = length(uv().sub(.5)).mul(2); return paint('shadow', 9, vec4(0, 0, 0, smoothstep(1, .1, r).mul(.5)), { transparent: true, depthWrite: false }) };
