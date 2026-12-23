import * as THREE from 'three'

/**
 * 查詢某個方向上地面的實際半徑。
 * 切面比人還大，用 surface() 的平滑公式會讓腳浮起或陷進地裡，這裡直接和三角面求交。
 */
export interface Ground {
  /** 地面到星球中心的距離 */
  radius(dir: THREE.Vector3): number
  /** 該處切面的法線 */
  normal(dir: THREE.Vector3, out: THREE.Vector3): THREE.Vector3
}

const CELLS = 18 // 立方體每一面切成幾格

export function createGround(land: THREE.Mesh): Ground {
  const p = land.geometry.attributes.position.array as Float32Array
  const count = p.length / 9
  const mids = new Float32Array(count * 3)
  const reach = new Float32Array(count)
  const v = new THREE.Vector3(), m = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    const o = i * 9
    m.set(p[o] + p[o + 3] + p[o + 6], p[o + 1] + p[o + 4] + p[o + 7], p[o + 2] + p[o + 5] + p[o + 8]).normalize()
    m.toArray(mids, i * 3)
    let a = 0
    for (let k = 0; k < 3; k++) a = Math.max(a, m.angleTo(v.fromArray(p, o + k * 3)))
    reach[i] = a
  }
  const cache = new Map<number, Int32Array>()

  const cellOf = (d: THREE.Vector3) => {
    const x = Math.abs(d.x), y = Math.abs(d.y), z = Math.abs(d.z)
    let f: number, s: number, t: number
    if (x >= y && x >= z) { f = d.x > 0 ? 0 : 1; s = d.y / x; t = d.z / x }
    else if (y >= z) { f = d.y > 0 ? 2 : 3; s = d.x / y; t = d.z / y }
    else { f = d.z > 0 ? 4 : 5; s = d.x / z; t = d.y / z }
    const i = Math.min(CELLS - 1, ((s + 1) / 2 * CELLS) | 0), j = Math.min(CELLS - 1, ((t + 1) / 2 * CELLS) | 0)
    return (f * CELLS + i) * CELLS + j
  }
  // 用到哪一格才算哪一格，啟動時不花時間
  const near = (d: THREE.Vector3) => {
    const key = cellOf(d)
    let list = cache.get(key)
    if (!list) {
      const wide = 2.6 / CELLS // 一格的最大張角，含保險
      const found: number[] = []
      for (let i = 0; i < count; i++) {
        const c = mids[i * 3] * d.x + mids[i * 3 + 1] * d.y + mids[i * 3 + 2] * d.z
        if (c > Math.cos(Math.min(3, reach[i] + wide))) found.push(i)
      }
      cache.set(key, (list = Int32Array.from(found)))
    }
    return list
  }

  let hit = 0
  const cast = (d: THREE.Vector3) => {
    const list = near(d)
    let best = -Infinity, bestR = 3
    for (let n = 0; n < list.length; n++) {
      const o = list[n] * 9
      const ax = p[o], ay = p[o + 1], az = p[o + 2], bx = p[o + 3], by = p[o + 4], bz = p[o + 5], cx = p[o + 6], cy = p[o + 7], cz = p[o + 8]
      // 方向是否落在三角形與球心圍成的錐體內
      const s1 = d.x * (ay * bz - az * by) + d.y * (az * bx - ax * bz) + d.z * (ax * by - ay * bx)
      const s2 = d.x * (by * cz - bz * cy) + d.y * (bz * cx - bx * cz) + d.z * (bx * cy - by * cx)
      const s3 = d.x * (cy * az - cz * ay) + d.y * (cz * ax - cx * az) + d.z * (cx * ay - cy * ax)
      const inside = Math.min(s1, s2, s3)
      if (inside <= best) continue
      const ux = bx - ax, uy = by - ay, uz = bz - az, wx = cx - ax, wy = cy - ay, wz = cz - az
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx
      best = inside
      bestR = (nx * ax + ny * ay + nz * az) / (nx * d.x + ny * d.y + nz * d.z)
      hit = o
      if (inside >= 0) break
    }
    return bestR
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  return {
    radius: cast,
    normal(d, out) {
      cast(d)
      a.fromArray(p, hit); b.fromArray(p, hit + 3); c.fromArray(p, hit + 6)
      return out.subVectors(b, a).cross(c.sub(a)).normalize()
    },
  }
}
