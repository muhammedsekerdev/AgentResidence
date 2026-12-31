// Three levels. The light is ready before you play, so all levels show the same room.
// "million" is the most pixels to draw, so a big screen does not make the game slow.
// "low" and "medium" draw straight to the window. "high" draws more pixels and lets lamps glow.
import * as THREE from 'three';
import { luminance, mix, pass, screenUV, smoothstep, vec3, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { develop, raw } from './shade.js';

export const levels = { low: { million: 1 }, medium: { million: 2.1 }, high: { million: 4.1, glow: true } };

export function makePicture(renderer, scene, camera, level) {
  if (!level.glow) return { draw() { renderer.render(scene, camera) }, dispose() {} };
  const pipeline = new THREE.RenderPipeline(renderer), room = pass(scene, camera, { samples: 4 }), color = room.add(bloom(room, .16, .5, 1.1));
  const edge = smoothstep(.45, .95, screenUV.sub(.5).length()).mul(.3).oneMinus(), shown = develop(color.rgb.mul(edge)); pipeline.outputNode = vec4(mix(vec3(luminance(shown)), shown, 1.06), 1);
  return { draw() { raw.value = 1; pipeline.render(); raw.value = 0 }, dispose() { pipeline.dispose(); room.dispose() } };
}
