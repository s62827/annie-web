// 走路的碰撞：直接從房間的造型算出來，不必替每件家具手寫圓圈，也就不會有漏掉而穿模的東西
import type * as THREE from 'three'

/** 旅人的半徑。實際量過：走路時手往前伸 0.038，側面 0.037 */
export const BODY = 0.038
const U = 0.006, NX = 228, NZ = 216, X0 = (-NX * U) / 2, Z0 = -0.68
/** 腳踝到頭頂之間的東西才算擋路，地毯和吊燈不算 */
const LOW = 0.022, HIGH = 0.13

/** 到最近一個「true」格子的距離（單位：格）。Felzenszwalb 的兩趟距離轉換 */
function distance(on: Uint8Array) {
  const N = Math.max(NX, NZ), d = new Float32Array(NX * NZ), f = new Float32Array(N), v = new Int16Array(N), z = new Float32Array(N + 1)
  for (let i = 0; i < d.length; i++) d[i] = on[i] ? 0 : 1e6
  const pass = (n: number, start: number, step: number) => {
    for (let q = 0; q < n; q++) f[q] = d[start + q * step]
    let k = 0
    v[0] = 0; z[0] = -1e9; z[1] = 1e9
    for (let q = 1; q < n; q++) {
      let s: number
      while ((s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * (q - v[k]))) <= z[k]) k--
      v[++k] = q; z[k] = s; z[k + 1] = 1e9
    }
    k = 0
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const e = q - v[k]; d[start + q * step] = e * e + f[v[k]] }
  }
  for (let x = 0; x < NX; x++) pass(NZ, x, NX)
  for (let y = 0; y < NZ; y++) pass(NX, y * NX, 1)
  for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(d[i])
  return d
}

export type Walk = {
  keepIn(p: { x: number; z: number }): void
  /** 走得到的格子數，檢查用 */
  cells: number
  open(x: number, z: number): boolean
}

export function walkable(
  items: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }[],
  inside: (x: number, z: number) => boolean, circles: { x: number; z: number; r: number }[], entry: { x: number; z: number },
): Walk {
  const solid = new Uint8Array(NX * NZ)
  for (const { geometry, matrix } of items) {
    const p = geometry.attributes.position.array as Float32Array, e = matrix.elements
    const w = new Float32Array(9)
    for (let i = 0; i < p.length; i += 9) {
      for (let k = 0; k < 9; k += 3) {
        const x = p[i + k], y = p[i + k + 1], z = p[i + k + 2]
        w[k] = (e[0] * x + e[4] * y + e[8] * z + e[12] - X0) / U
        w[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
        w[k + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14] - Z0) / U
      }
      if (Math.max(w[1], w[4], w[7]) < LOW || Math.min(w[1], w[4], w[7]) > HIGH) continue
      const ax = w[3] - w[0], ay = w[4] - w[1], az = w[5] - w[2], bx = w[6] - w[0], by = w[7] - w[1], bz = w[8] - w[2]
      const n = Math.ceil(Math.max(Math.hypot(ax, ay / U, az), Math.hypot(bx, by / U, bz), Math.hypot(ax - bx, (ay - by) / U, az - bz)) * 1.25)
      for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) {
        const u = a / n, v = b / n, y = w[1] + ay * u + by * v
        if (y < LOW || y > HIGH) continue
        const X = (w[0] + ax * u + bx * v) | 0, Z = (w[2] + az * u + bz * v) | 0
        if (X >= 0 && Z >= 0 && X < NX && Z < NZ) solid[Z * NX + X] = 1
      }
    }
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = X0 + (i + 0.5) * U, z = Z0 + (j + 0.5) * U
    if (!inside(x, z) || i < 2 || j < 2 || i > NX - 3 || j > NZ - 3) { solid[j * NX + i] = 1; continue }
    for (const c of circles) if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) { solid[j * NX + i] = 1; break }
  }
  // 從門口開始淹，淹不到的地方（櫃子裡、牆後面）一律當成實心
  const gap = distance(solid), room = (BODY + 0.006) / U, reach = new Uint8Array(NX * NZ), stack: number[] = []
  const cell = (x: number, z: number) => Math.min(NZ - 1, Math.max(0, ((z - Z0) / U) | 0)) * NX + Math.min(NX - 1, Math.max(0, ((x - X0) / U) | 0))
  let start = -1
  for (let r = 0; r < 24 && start < 0; r++) for (let a = 0; a < 16 && start < 0; a++) {
    const c = cell(entry.x + Math.sin(a * 0.3927) * r * U, entry.z + Math.cos(a * 0.3927) * r * U)
    if (gap[c] >= room) start = c
  }
  if (start >= 0) { stack.push(start); reach[start] = 1 }
  let cells = 0
  while (stack.length) {
    const c = stack.pop()!
    cells++
    for (const n of [c - 1, c + 1, c - NX, c + NX]) if (!reach[n] && gap[n] >= room) { reach[n] = 1; stack.push(n) }
  }
  if (!cells) return { keepIn() {}, cells: 0, open: () => false }
  const out = distance(reach), EDGE = 0.7
  const at = (x: number, z: number) => {
    const u = Math.min(NX - 2, Math.max(0, (x - X0) / U - 0.5)), v = Math.min(NZ - 2, Math.max(0, (z - Z0) / U - 0.5)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * NX + i
    return (out[k] * (1 - a) + out[k + 1] * a) * (1 - b) + (out[k + NX] * (1 - a) + out[k + NX + 1] * a) * b
  }
  return {
    cells,
    open: (x, z) => at(x, z) <= EDGE + 0.05,
    // 沿著距離場往外推，貼牆走會順順地滑過去
    keepIn(p) {
      for (let n = 0; n < 8; n++) {
        const d = at(p.x, p.z)
        if (d <= EDGE) return
        const gx = at(p.x + U, p.z) - at(p.x - U, p.z), gz = at(p.x, p.z + U) - at(p.x, p.z - U), l = Math.hypot(gx, gz)
        if (l < 1e-4) { p.x += (entry.x - p.x) * 0.2; p.z += (entry.z - p.z) * 0.2; continue }
        const s = ((d - EDGE) * U + 1e-5) / l
        p.x -= gx * s; p.z -= gz * s
      }
    },
  }
}
