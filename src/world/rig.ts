import * as THREE from 'three'
import type { Ground } from './ground'

/** 鏡頭姿態，都在星球本地座標 */
export type Pose = { pos: THREE.Vector3; q: THREE.Quaternion; fov: number }
export const newPose = (): Pose => ({ pos: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 30 })

const m = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Vector3()
const qa = new THREE.Quaternion(), foot = new THREE.Vector3()

export type Shot = { dist: number; height: number; ahead: number; fov: number }
export const shots = {
  walk: { dist: 0.98, height: 0.4, ahead: 0.24, fov: 40 },
  talk: { dist: 0.5, height: 0.2, ahead: 0.1, fov: 36 },
  sail: { dist: 1.45, height: 0.55, ahead: 0.35, fov: 42 },
} satisfies Record<string, Shot>

/** 站在人的後上方看出去。focus 有值時（對話中）改看兩人中間，鏡頭移到側面 */
export function behind(
  out: Pose, up: THREE.Vector3, look: THREE.Vector3, radius: number, shot: Shot, pitch: number, aspect: number,
  ground: Ground, focus?: THREE.Vector3 | null,
) {
  a.copy(up).multiplyScalar(radius)
  // 直式手機的視野窄，往後退並放寬
  const wide = aspect < 1 ? 1 + (1 - aspect) * 0.55 : 1
  const lift = shot.height * (0.45 + pitch * 1.1) * wide
  out.pos.copy(a).addScaledVector(up, lift).addScaledVector(look, -shot.dist * (1.08 - pitch * 0.16) * wide)
  t.copy(a).addScaledVector(up, 0.115).addScaledVector(look, shot.ahead)
  if (focus) {
    b.subVectors(focus, a)
    c.crossVectors(b, up).normalize()
    const gap = b.length()
    t.copy(a).addScaledVector(b, 0.5).addScaledVector(up, aspect < 1 ? 0.02 : 0.045)
    // 永遠從鏡頭目前所在的那一側切過去，不會跨過人物的軸線
    const s = c.dot(look) > 0 ? -1 : 1
    // 直式手機要再退遠一點，兩個人才都在畫面裡
    out.pos.copy(a).addScaledVector(b, 0.5).addScaledVector(c, s * (0.42 + gap * 0.75) * (aspect < 1 ? wide * 1.3 : 1)).addScaledVector(b, -0.55).addScaledVector(up, 0.2 * wide)
  }
  // 鏡頭不能鑽進山裡
  c.copy(out.pos).normalize()
  const floor = Math.max(ground.radius(c), 2.994) + 0.1
  if (out.pos.length() < floor) out.pos.copy(c).multiplyScalar(floor)
  // 鏡頭和人之間有山坡擋著時，把鏡頭抬高到剛好看得見
  let lift_ = 0
  foot.copy(up).multiplyScalar(radius + 0.03)
  for (let i = 0; i < 12; i++) {
    const k = i / 13
    // 看得到腳（或船身）才算沒被擋住，只看得到頭不夠
    c.lerpVectors(out.pos, foot, k)
    const high = c.length()
    lift_ = Math.max(lift_, (ground.radius(c.divideScalar(high)) + 0.075 * (1 - k * 0.6) - high) / (1 - k))
  }
  if (lift_ > 0) out.pos.addScaledVector(up, Math.min(lift_, 1.6))
  // 不管鏡頭被推到哪裡，人一定要在畫面裡：太靠下就把視線壓低一點
  if (!focus) {
    foot.copy(up).multiplyScalar(radius + 0.06)
    const off = b.subVectors(t, out.pos).angleTo(c.subVectors(foot, out.pos)), most = shot.fov * 0.0055
    if (off > most) t.lerp(foot, 1 - most / off)
  }
  m.lookAt(out.pos, t, up)
  out.q.setFromRotationMatrix(m)
  out.fov = shot.fov * (aspect < 1 ? 1.18 : 1)
}

/** 兩個姿態之間移動：沿著球面繞過去，不會穿過星球 */
export function blend(out: Pose, from: Pose, to: Pose, k: number) {
  const ra = from.pos.length(), rb = to.pos.length()
  a.copy(from.pos).divideScalar(ra)
  b.copy(to.pos).divideScalar(rb)
  qa.setFromUnitVectors(a, b)
  const part = new THREE.Quaternion().slerp(qa, k)
  out.pos.copy(a).applyQuaternion(part).multiplyScalar(Math.exp(Math.log(ra) + (Math.log(rb) - Math.log(ra)) * k))
  out.q.slerpQuaternions(from.q, to.q, k)
  out.fov = from.fov + (to.fov - from.fov) * k
}
