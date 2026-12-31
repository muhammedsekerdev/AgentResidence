// A hand goes to an exact place: the angles of the shoulder, the elbow and the wrist are calculated from the place of the hand.
import * as THREE from 'three';

const v = () => new THREE.Vector3(), S = v(), E = v(), D = v(), X = v(), Y = v(), Z = v(), U = v(), W = v(), size = v(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Quaternion(), F = new THREE.Quaternion();
const basis = (x, down) => { Y.copy(down).negate(); Z.crossVectors(x, Y); return Q.setFromRotationMatrix(M.makeBasis(x, Y, Z)) };
/** Turns a bone to a direction in the world, but only `k` of the way. `rest` is where the next joint is in this bone. */
function turn(bone, x, way, rest, k) {
  basis(x, way); if (rest) Q.premultiply(F.setFromUnitVectors(U.copy(rest).normalize().applyQuaternion(Q), way)); bone.parent.getWorldQuaternion(P); bone.quaternion.slerp(P.invert().multiply(Q), k); bone.updateMatrixWorld(true);
}
/**
 * side: 'L' or 'R'. wrist: the place in the world. pole: where the elbow points. k: 0 is the normal pose, 1 is exactly there.
 * fingers and palm (both can be left out): where the fingers go, and where the inner side of the hand looks. longer: so much longer can the arm be.
 */
export function reach(p, side, { wrist, pole, k = 1, fingers, palm, longer = 1 }) {
  const arm = p.bones['arm' + side], elbow = p.bones['elbow' + side], hand = p.bones['hand' + side]; arm.scale.setScalar(1); p.group.updateMatrixWorld(true); if (k <= 0) return; arm.getWorldPosition(S); arm.getWorldScale(size); const a = elbow.position.length() * size.x, b = hand.position.length() * size.x; D.copy(wrist).sub(S); let far = D.length(); D.normalize();
  const grow = Math.min(longer, Math.max(1, far / (a + b) * 1.002)), A = a * grow, B = b * grow; arm.scale.setScalar(1 + (grow - 1) * k); far = Math.min(far, (A + B) * .9995); const along = (A * A - B * B + far * far) / (2 * far), out = Math.sqrt(Math.max(0, A * A - along * along)); W.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); X.crossVectors(D, W).normalize(); E.copy(S).addScaledVector(D, along).addScaledVector(W, out);
  turn(arm, X, Z1.copy(E).sub(S).normalize(), elbow.position, k); arm.getWorldPosition(S); elbow.getWorldPosition(E); turn(elbow, X, Z1.copy(wrist).sub(E).normalize(), hand.position, k);
  if (fingers) { X.copy(palm).multiplyScalar(side === 'R' ? 1 : -1); X.addScaledVector(fingers, -X.dot(fingers)).normalize(); turn(hand, X, Z1.copy(fingers), null, k) }
}
const Z1 = v();
/** The middle of the inner side of the hand. */
export const palmOf = (p, side) => p.bones['hand' + side].localToWorld(v().set(side === 'R' ? .016 : -.016, -.045, .002));
