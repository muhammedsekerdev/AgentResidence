// The tall mirror in the Patron's room. It draws the room a second time, seen from behind the glass,
// but only while you can see the mirror. Only there you see your own body.
import * as THREE from 'three';
import { looking } from './shade.js';

export class Mirror {
  constructor({ at, turn, w, h }) {
    this.target = new THREE.RenderTarget(64, 64, { type: THREE.HalfFloatType, samples: 4 }); this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), looking(this.target.texture)); this.mesh.position.copy(at); this.mesh.rotation.y = turn; this.mesh.renderOrder = 4; this.mesh.updateMatrixWorld(true);
    this.at = at.clone(); this.way = new THREE.Vector3(0, 0, 1).transformDirection(this.mesh.matrixWorld); this.eye = new THREE.PerspectiveCamera(); this.box = new THREE.Box3().setFromObject(this.mesh); this.view = new THREE.Frustum(); this.on = false;
  }
  /** Can this camera see the glass? */
  seen(camera) { const far = V.copy(camera.position).sub(this.at); if (far.dot(this.way) < .05 || far.length() > 9) return false; M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); return this.view.setFromProjectionMatrix(M, camera.coordinateSystem).intersectsBox(this.box) }
  draw(renderer, scene, camera, show) {
    camera.updateMatrixWorld(); this.on = this.seen(camera); if (!this.on) return false; const { eye, at, way } = this, back = p => p.addScaledVector(way, -2 * V.copy(p).sub(at).dot(way)), size = renderer.getDrawingBufferSize(S); this.target.setSize(Math.round(size.x * .6), Math.round(size.y * .6));
    eye.position.copy(back(A.copy(camera.position))); const look = back(B.set(0, 0, -1).applyQuaternion(camera.quaternion).add(camera.position)), up = C.set(0, 1, 0).applyQuaternion(camera.quaternion); up.addScaledVector(way, -2 * up.dot(way)); eye.up.copy(up); eye.lookAt(look); eye.near = camera.near; eye.far = camera.far; eye.coordinateSystem = camera.coordinateSystem; eye.updateMatrixWorld(); eye.projectionMatrix.copy(camera.projectionMatrix);
    // everything behind the glass is cut away
    const cut = P.setFromNormalAndCoplanarPoint(way, at).applyMatrix4(eye.matrixWorldInverse), c = Q.set(cut.normal.x, cut.normal.y, cut.normal.z, cut.constant), e = eye.projectionMatrix.elements, q = R.set((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(1 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = camera.coordinateSystem === THREE.WebGPUCoordinateSystem ? c.z : c.z + 1; e[14] = c.w; eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    this.mesh.visible = false; show(true); renderer.setRenderTarget(this.target); renderer.render(scene, eye); renderer.setRenderTarget(null); show(false); this.mesh.visible = true; return true;
  }
}
const V = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Matrix4(), P = new THREE.Plane(), Q = new THREE.Vector4(), R = new THREE.Vector4(), S = new THREE.Vector2();
