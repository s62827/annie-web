// 頂點著色的雕塑台：所有造型直接寫進同一份幾何，整個房間只用一種材質，繪製次數才壓得下來
import * as THREE from 'three'

export type P = readonly [number, number, number]
/** 印刷品在圖集上的位置（像素，左上角為原點） */
export type Rect = readonly [x: number, y: number, w: number, h: number]
export const ATLAS = 1024

export type Opt = {
  rx?: number; ry?: number; rz?: number
  /** 0 霧面，1 黃銅或釉面 */
  gloss?: number
  /** 自發光倍率，不吃光影 */
  glow?: number
  /** 自發光跟著哪個頻道閃爍（見 Stage.uChan） */
  chan?: number
  /** 每塊的明度亂數 */
  vary?: number
  bevel?: number
  /** 大面最長邊，切細才烘得出角落的陰影 */
  seg?: number
}

export const C = {
  coral: '#f0745f', navy: '#2b5876', cream: '#fff8ef', gold: '#f6c25b', wood: '#c08a6a', purple: '#8f7ea8', mint: '#aadfb0',
  // 同色系的深淺
  rust: '#c9553f', deep: '#1d3f58', ink: '#1a2740', oak: '#a8714f', bark: '#7a4d3a', honey: '#dca06f', plaster: '#f7e6d2', brass: '#e3a83f',
  leaf: '#5fb08d', pine: '#2f7f74', rock: '#b79bb8', sand: '#f8e0b6', sky: '#86cbe6', sea: '#4fb0cf', stone: '#d9c3c0', slate: '#6c6a92', iron: '#4a5a72',
}

export const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const linear = new Map<string, THREE.Color>()
const paint = (hex: string) => {
  let c = linear.get(hex)
  if (!c) linear.set(hex, (c = new THREE.Color(hex)))
  return c
}
const balls = new Map<number, Float32Array>()
const ball = (detail: number) => {
  let b = balls.get(detail)
  if (!b) balls.set(detail, (b = new THREE.IcosahedronGeometry(1, detail).attributes.position.array as Float32Array))
  return b
}

const euler = new THREE.Euler(), quat = new THREE.Quaternion(), where = new THREE.Vector3(), size = new THREE.Vector3(), local = new THREE.Matrix4()
const TAU = Math.PI * 2
const WHITE = 12 / ATLAS

export class Sculpt {
  n = 0
  pos: Float32Array; nor: Float32Array; col: Float32Array; fx: Float32Array; uv: Float32Array
  private top = new THREE.Matrix4()
  private w = new THREE.Matrix4()
  private r = 1; private g = 1; private b = 1
  private gloss = 0; private glow = 0; private chan = 0
  rand: () => number
  constructor(seed = 1, cap = 1500) {
    this.rand = seeded(seed)
    this.pos = new Float32Array(3 * cap); this.nor = new Float32Array(3 * cap); this.col = new Float32Array(3 * cap); this.fx = new Float32Array(3 * cap); this.uv = new Float32Array(2 * cap)
  }

  /** 在子座標裡雕刻 */
  at(x: number, y: number, z: number, o: { rx?: number; ry?: number; rz?: number; s?: number }, fn: (s: this) => void) {
    const keep = this.top.clone()
    this.top.multiply(local.compose(where.set(x, y, z), quat.setFromEuler(euler.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), size.setScalar(o.s ?? 1)))
    fn(this)
    this.top.copy(keep)
    return this
  }

  tint(hex: string, o: Opt = {}) {
    const c = paint(hex), k = 1 + (this.rand() - 0.5) * 2 * (o.vary ?? 0.035)
    this.r = c.r * k; this.g = c.g * k; this.b = c.b * k
    this.gloss = o.gloss ?? 0; this.glow = o.glow ?? 0; this.chan = o.chan ?? 0
  }

  private set(hex: string, x: number, y: number, z: number, o: Opt) {
    this.tint(hex, o)
    this.w.copy(this.top)
    if (o.rx || o.ry || o.rz) this.w.multiply(local.compose(where.set(x, y, z), quat.setFromEuler(euler.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), size.setScalar(1)))
    else if (x || y || z) this.w.multiply(local.makeTranslation(x, y, z))
  }

  private room() {
    if (this.n + 3 <= this.pos.length / 3) return
    for (const k of ['pos', 'nor', 'col', 'fx', 'uv'] as const) {
      const next = new Float32Array(this[k].length * 2)
      next.set(this[k])
      this[k] = next
    }
  }

  /** 一個三角形，逆時針為正面 */
  tri(a: P, b: P, c: P, ua = WHITE, va = 1 - WHITE, ub = ua, vb = va, uc = ua, vc = va) {
    this.room()
    const e = this.w.elements, p = this.pos, i = this.n * 3
    let k = i
    for (const v of [a, b, c]) {
      p[k++] = e[0] * v[0] + e[4] * v[1] + e[8] * v[2] + e[12]
      p[k++] = e[1] * v[0] + e[5] * v[1] + e[9] * v[2] + e[13]
      p[k++] = e[2] * v[0] + e[6] * v[1] + e[10] * v[2] + e[14]
    }
    const x1 = p[i + 3] - p[i], y1 = p[i + 4] - p[i + 1], z1 = p[i + 5] - p[i + 2], x2 = p[i + 6] - p[i], y2 = p[i + 7] - p[i + 1], z2 = p[i + 8] - p[i + 2]
    let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2
    const l = Math.hypot(nx, ny, nz)
    if (l < 1e-12) return
    nx /= l; ny /= l; nz /= l
    for (let j = i; j < i + 9; j += 3) {
      this.nor[j] = nx; this.nor[j + 1] = ny; this.nor[j + 2] = nz
      this.col[j] = this.r; this.col[j + 1] = this.g; this.col[j + 2] = this.b
      this.fx[j] = this.gloss; this.fx[j + 1] = this.glow; this.fx[j + 2] = this.chan
    }
    const u = this.n * 2
    this.uv[u] = ua; this.uv[u + 1] = va; this.uv[u + 2] = ub; this.uv[u + 3] = vb; this.uv[u + 4] = uc; this.uv[u + 5] = vc
    this.n += 3
  }

  quad(a: P, b: P, c: P, d: P, nu = 1, nv = 1, uv?: Rect) {
    if (nu === 1 && nv === 1 && !uv) { this.tri(a, b, c); this.tri(a, c, d); return }
    const mix = (u: number, v: number): P => {
      const p = (1 - u) * (1 - v), q = u * (1 - v), r = u * v, s = (1 - u) * v
      return [a[0] * p + b[0] * q + c[0] * r + d[0] * s, a[1] * p + b[1] * q + c[1] * r + d[1] * s, a[2] * p + b[2] * q + c[2] * r + d[2] * s]
    }
    const U = (u: number) => (uv ? (uv[0] + uv[2] * u) / ATLAS : WHITE), V = (v: number) => (uv ? 1 - (uv[1] + uv[3] * (1 - v)) / ATLAS : 1 - WHITE)
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const u0 = i / nu, u1 = (i + 1) / nu, v0 = j / nv, v1 = (j + 1) / nv
      const p = mix(u0, v0), q = mix(u1, v0), r = mix(u1, v1), s = mix(u0, v1)
      this.tri(p, q, r, U(u0), V(v0), U(u1), V(v0), U(u1), V(v1))
      this.tri(p, r, s, U(u0), V(v0), U(u1), V(v1), U(u0), V(v1))
    }
  }

  /** 削了邊的方塊，邊緣才接得到光 */
  box(w: number, h: number, d: number, hex: string, x = 0, y = 0, z = 0, o: Opt = {}) {
    this.set(hex, x, y, z, o)
    const H = [w / 2, h / 2, d / 2], thin = Math.min(w, h, d), b = o.bevel ?? (thin < 0.007 ? 0 : Math.min(0.0045, thin * 0.24)), s = o.seg ?? 0.1
    const at = (a: number, p: number, q: number, r: number): P => (a === 0 ? [p, q, r] : a === 1 ? [r, p, q] : [q, r, p])
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3, U = H[u] - b, V = H[v] - b, A = H[a]
      const nu = Math.max(1, Math.ceil((U * 2) / s)), nv = Math.max(1, Math.ceil((V * 2) / s))
      this.quad(at(a, A, -U, -V), at(a, A, U, -V), at(a, A, U, V), at(a, A, -U, V), nu, nv)
      this.quad(at(a, -A, U, -V), at(a, -A, -U, -V), at(a, -A, -U, V), at(a, -A, U, V), nu, nv)
      if (b < 1e-4) continue
      const L = A - b, n = Math.max(1, Math.ceil((L * 2) / s))
      for (const i of [-1, 1]) for (const j of [-1, 1]) {
        const p = at(a, -L, i * H[u], j * V), q = at(a, L, i * H[u], j * V), r = at(a, L, i * U, j * H[v]), t = at(a, -L, i * U, j * H[v])
        if (i * j < 0) this.quad(p, q, r, t, n)
        else this.quad(q, p, t, r, n)
      }
    }
    if (b < 1e-4) return this
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
      const A: P = [i * H[0], j * (H[1] - b), k * (H[2] - b)], B: P = [i * (H[0] - b), j * H[1], k * (H[2] - b)], D: P = [i * (H[0] - b), j * (H[1] - b), k * H[2]]
      if (i * j * k > 0) this.tri(A, B, D)
      else this.tri(A, D, B)
    }
    return this
  }

  /** 車床：輪廓由下往上，角度 0 朝 +z、往 +x 增加。colors 可以逐段給色 */
  lathe(profile: readonly (readonly [r: number, y: number])[], n: number, hex: string | readonly string[], x = 0, y = 0, z = 0, o: Opt & { from?: number; to?: number } = {}) {
    const one = typeof hex === 'string'
    this.set(one ? hex : hex[0], x, y, z, o)
    const a0 = o.from ?? 0, a1 = o.to ?? TAU
    for (let j = 0; j < profile.length - 1; j++) {
      if (!one && j) this.tint(hex[j % hex.length], o)
      const [r0, y0] = profile[j], [r1, y1] = profile[j + 1]
      for (let i = 0; i < n; i++) {
        const p = a0 + ((a1 - a0) * i) / n, q = a0 + ((a1 - a0) * (i + 1)) / n
        const sp = Math.sin(p), cp = Math.cos(p), sq = Math.sin(q), cq = Math.cos(q)
        const a: P = [r0 * sp, y0, r0 * cp], b: P = [r0 * sq, y0, r0 * cq], c: P = [r1 * sq, y1, r1 * cq], d: P = [r1 * sp, y1, r1 * cp]
        if (r0 > 1e-5) this.tri(a, b, c)
        if (r1 > 1e-5) this.tri(a, c, d)
      }
    }
    return this
  }

  cyl(rt: number, rb: number, h: number, n: number, hex: string, x = 0, y = 0, z = 0, o: Opt = {}) {
    const b = o.bevel ?? 0
    return this.lathe(
      b ? [[0, -h / 2], [rb - b, -h / 2], [rb, -h / 2 + b], [rt, h / 2 - b], [rt - b, h / 2], [0, h / 2]] : [[0, -h / 2], [rb, -h / 2], [rt, h / 2], [0, h / 2]],
      n, hex, x, y, z, o,
    )
  }

  ico(r: number, detail: number, hex: string, x = 0, y = 0, z = 0, o: Opt & { sx?: number; sy?: number; sz?: number } = {}) {
    this.set(hex, x, y, z, o)
    const b = ball(detail), X = r * (o.sx ?? 1), Y = r * (o.sy ?? 1), Z = r * (o.sz ?? 1)
    for (let i = 0; i < b.length; i += 9)
      this.tri([b[i] * X, b[i + 1] * Y, b[i + 2] * Z], [b[i + 3] * X, b[i + 4] * Y, b[i + 5] * Z], [b[i + 6] * X, b[i + 7] * Y, b[i + 8] * Z])
    return this
  }

  /** 甜甜圈，平躺在 xz 平面 */
  torus(R: number, r: number, n: number, m: number, hex: string | readonly string[], x = 0, y = 0, z = 0, o: Opt & { from?: number; to?: number } = {}) {
    const one = typeof hex === 'string'
    this.set(one ? hex : hex[0], x, y, z, o)
    const a0 = o.from ?? 0, a1 = o.to ?? TAU
    const at = (i: number, j: number): P => {
      const a = a0 + ((a1 - a0) * i) / n, b = (TAU * j) / m, k = R + r * Math.cos(b)
      return [k * Math.sin(a), r * Math.sin(b), k * Math.cos(a)]
    }
    for (let i = 0; i < n; i++) {
      if (!one) this.tint(hex[i % hex.length], o)
      for (let j = 0; j < m; j++) this.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1))
    }
    return this
  }

  /** 沿著折線的管子：繩子、把手、電線 */
  tube(pts: readonly P[], r: number, m: number, hex: string, o: Opt & { end?: number } = {}) {
    this.set(hex, 0, 0, 0, o)
    const rings: P[][] = []
    const t = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3()
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
      t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
      if (!i) u.set(Math.abs(t.y) < 0.9 ? 0 : 1, Math.abs(t.y) < 0.9 ? 1 : 0, 0)
      u.addScaledVector(t, -u.dot(t)).normalize()
      v.crossVectors(t, u)
      const k = r + ((o.end ?? r) - r) * (i / (pts.length - 1))
      rings.push(Array.from({ length: m }, (_, j) => {
        const c = Math.cos((TAU * j) / m) * k, s = Math.sin((TAU * j) / m) * k
        return [pts[i][0] + u.x * c + v.x * s, pts[i][1] + u.y * c + v.y * s, pts[i][2] + u.z * c + v.z * s] as P
      }))
    }
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < m; j++) {
      const k = (j + 1) % m
      this.quad(rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j])
    }
    const cap = (ring: P[], flip: boolean) => { for (let j = 1; j < m - 1; j++) flip ? this.tri(ring[0], ring[j + 1], ring[j]) : this.tri(ring[0], ring[j], ring[j + 1]) }
    cap(rings[0], true)
    cap(rings[rings.length - 1], false)
    return this
  }

  /** 貼上圖集的平面，朝 +z */
  print(w: number, h: number, uv: Rect, x = 0, y = 0, z = 0, o: Opt = {}) {
    this.set('#ffffff', x, y, z, { vary: 0, ...o })
    const a = w / 2, b = h / 2, s = o.seg ?? 0.05
    this.quad([-a, -b, 0], [a, -b, 0], [a, b, 0], [-a, b, 0], Math.max(1, Math.ceil(w / s)), Math.max(1, Math.ceil(h / s)), uv)
    return this
  }

  /** 任意四邊形面片，座標已在目前子座標 */
  face(hex: string, a: P, b: P, c: P, d: P, nu = 1, nv = 1, o: Opt & { uv?: Rect } = {}) {
    this.set(hex, 0, 0, 0, o)
    this.quad(a, b, c, d, nu, nv, o.uv)
    return this
  }

  /** 齒輪，軸朝 z。節圓半徑 r，模數 2r/n，兩個齒輪的節圓相切就咬得上 */
  gear(n: number, r: number, w: number, o: Opt & { rim: string | ((i: number) => string); spoke?: string; hub?: string; spokes?: number; inner?: number }) {
    const m = (2 * r) / n, rr = r - m * 1.05, rt = r + m * 0.85, ri = o.inner ?? rr - m * 1.5, p = TAU / n, z = w / 2
    const at = (R: number, a: number, k: number): P => [R * Math.cos(a), R * Math.sin(a), k]
    for (let i = 0; i < n; i++) {
      const a = i * p, L = a - 0.27 * p, l = a - 0.14 * p, h = a + 0.14 * p, R = a + 0.27 * p, N = a + 0.73 * p
      this.set(typeof o.rim === 'string' ? o.rim : o.rim(i), 0, 0, 0, o)
      for (const k of [z, -z]) {
        const f = (a: P, b: P, c: P, d: P) => (k > 0 ? this.quad(a, b, c, d) : this.quad(d, c, b, a))
        f(at(ri, L, k), at(rr, L, k), at(rr, R, k), at(ri, R, k))
        f(at(rr, L, k), at(rt, l, k), at(rt, h, k), at(rr, R, k))
        f(at(ri, R, k), at(rr, R, k), at(rr, N, k), at(ri, N, k))
      }
      const side = (R0: number, a0: number, R1: number, a1: number) => this.quad(at(R0, a0, z), at(R0, a0, -z), at(R1, a1, -z), at(R1, a1, z))
      side(rr, L, rt, l); side(rt, l, rt, h); side(rt, h, rr, R); side(rr, R, rr, N)
      this.quad(at(ri, N, z), at(ri, N, -z), at(ri, L, -z), at(ri, L, z))
    }
    const k = o.spokes ?? 4, hr = Math.max(0.012, r * 0.2)
    for (let i = 0; i < k; i++) {
      const a = (i / k) * TAU + p / 2, mid = (hr + ri) / 2
      this.box(ri - hr + 0.006, r * 0.13, w * 0.62, o.spoke ?? C.oak, Math.cos(a) * mid, Math.sin(a) * mid, 0, { rz: a, gloss: o.gloss })
    }
    this.lathe([[0, -w * 0.8], [hr, -w * 0.8], [hr, w * 0.7], [hr * 0.8, w * 0.95], [hr * 0.4, w * 0.95], [hr * 0.4, w * 1.35], [0, w * 1.35]], 10, o.hub ?? C.brass, 0, 0, 0, { rx: Math.PI / 2, gloss: 1 })
    return this
  }

  build() {
    const g = new THREE.BufferGeometry(), n = this.n
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 3), 3))
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, n * 3), 3))
    g.setAttribute('aFx', new THREE.BufferAttribute(this.fx.slice(0, n * 3), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2))
    return g
  }
}

// ── 烘焙：把靜止的房間塞進體素格，從表面往外射線，
//    得到角落的陰影，也順便帶到旁邊物件的顏色（紅地毯會映紅牆角）
const CELL = 0.0135, GX = 100, GY = 104, GZ = 92, OX = -GX * CELL * 0.5, OY = -0.1, OZ = -0.66
// 每格一個位元組：0 是空的，其餘是 3-3-2 的顏色加一，整張表放得進快取
let grid: Uint8Array | null = null
const RAYS = 14, STEPS = 7, STRIDE = 1.45
const dirs = Float32Array.from(Array.from({ length: RAYS }, (_, i) => {
  const u = (i + 0.5) / RAYS, r = Math.sqrt(u), a = i * 2.399963
  return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)]
}).flat())
const out = new Float32Array(4)

/** 從一點沿法線半球看出去，out 是 [遮蔽, 反光 r, g, b] */
function gather(G: Uint8Array, px: number, py: number, pz: number, nx: number, ny: number, nz: number) {
  const flip = Math.abs(ny) < 0.9
  let ux = flip ? nz : 0, uy = flip ? 0 : -nz, uz = flip ? -nx : ny
  const ul = 1 / (Math.sqrt(ux * ux + uy * uy + uz * uz) || 1)
  ux *= ul; uy *= ul; uz *= ul
  const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux
  // 直接換成格子座標再走
  px = (px - OX) / CELL + nx * 1.25; py = (py - OY) / CELL + ny * 1.25; pz = (pz - OZ) / CELL + nz * 1.25
  let occ = 0, br = 0, bg = 0, bb = 0
  for (let r = 0; r < RAYS * 3; r += 3) {
    const a = dirs[r] * STRIDE, b = dirs[r + 1] * STRIDE, h = dirs[r + 2] * STRIDE
    const rx = ux * a + vx * b + nx * h, ry = uy * a + vy * b + ny * h, rz = uz * a + vz * b + nz * h
    let x = px, y = py, z = pz
    for (let q = 1; q <= STEPS; q++) {
      x += rx; y += ry; z += rz
      if (x < 0 || y < 0 || z < 0 || x >= GX || y >= GY || z >= GZ) break
      const hit = G[((y | 0) * GZ + (z | 0)) * GX + (x | 0)]
      if (hit === 0) continue
      const w = 1 - (q / STEPS) * 0.8, c = hit - 1
      occ += w
      br += w * (c >> 5) * 0.1428; bg += w * ((c >> 2) & 7) * 0.1428; bb += w * (c & 3) * 0.3333
      break
    }
  }
  out[0] = occ / RAYS; out[1] = br / RAYS; out[2] = bg / RAYS; out[3] = bb / RAYS
}

export function bake(items: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4; amount: number; solid: boolean }[], shade: string) {
  grid ??= new Uint8Array(GX * GY * GZ)
  grid.fill(0)
  const G = grid, dark = paint(shade)
  const world = items.map(({ geometry, matrix }) => {
    const src = geometry.attributes.position.array as Float32Array, o = new Float32Array(src.length), e = matrix.elements
    for (let i = 0; i < src.length; i += 3) {
      const x = src[i], y = src[i + 1], z = src[i + 2]
      o[i] = e[0] * x + e[4] * y + e[8] * z + e[12]
      o[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
      o[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
    }
    return o
  })
  for (let k = 0; k < items.length; k++) {
    if (!items[k].solid) continue
    const p = world[k], c = items[k].geometry.attributes.color.array as Float32Array
    for (let i = 0; i < p.length; i += 9) {
      const x = (p[i] - OX) / CELL, y = (p[i + 1] - OY) / CELL, z = (p[i + 2] - OZ) / CELL
      const ax = (p[i + 3] - p[i]) / CELL, ay = (p[i + 4] - p[i + 1]) / CELL, az = (p[i + 5] - p[i + 2]) / CELL, bx = (p[i + 6] - p[i]) / CELL, by = (p[i + 7] - p[i + 1]) / CELL, bz = (p[i + 8] - p[i + 2]) / CELL
      const code = 1 + Math.min(254, (Math.min(7, c[i] * 7.99) << 5) | (Math.min(7, c[i + 1] * 7.99) << 2) | Math.min(3, c[i + 2] * 3.99))
      const n = Math.ceil(Math.sqrt(Math.max(ax * ax + ay * ay + az * az, bx * bx + by * by + bz * bz, (ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2)) * 1.2)
      for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) {
        const u = a / n, v = b / n, X = x + ax * u + bx * v, Y = y + ay * u + by * v, Z = z + az * u + bz * v
        if (X >= 0 && Y >= 0 && Z >= 0 && X < GX && Y < GY && Z < GZ) G[((Y | 0) * GZ + (Z | 0)) * GX + (X | 0)] = code
      }
    }
  }
  const small = (CELL * 3.2) ** 2
  for (let k = 0; k < items.length; k++) {
    const { geometry, matrix, amount } = items[k]
    if (!amount) continue
    const p = world[k], c = geometry.attributes.color.array as Float32Array, f = geometry.attributes.aFx.array as Float32Array
    const nn = geometry.attributes.normal.array as Float32Array, e = matrix.elements, s = 1 / Math.hypot(e[0], e[1], e[2])
    const apply = (i: number, j = i) => {
      const occ = out[0], open = (1 - occ) * (1 - occ * 0.35), lift = occ * 0.3
      const r = 1 + (Math.min(1, open + out[1] * 0.42 + dark.r * lift) - 1) * amount, g = 1 + (Math.min(1, open + out[2] * 0.42 + dark.g * lift) - 1) * amount, b = 1 + (Math.min(1, open + out[3] * 0.42 + dark.b * lift) - 1) * amount
      c[i] *= r; c[i + 1] *= g; c[i + 2] *= b
      if (j !== i) { c[j] *= r; c[j + 1] *= g; c[j + 2] *= b }
    }
    for (let t = 0, step = 9; t < p.length; t += step) {
      // 四邊形由連續兩個三角形組成（a b c、a c d），共用的頂點只算一次
      const pair = t + 18 <= p.length && p[t] === p[t + 9] && p[t + 1] === p[t + 10] && p[t + 2] === p[t + 11] && p[t + 6] === p[t + 12] && p[t + 7] === p[t + 13] && p[t + 8] === p[t + 14] && Math.abs(nn[t] - nn[t + 9]) + Math.abs(nn[t + 1] - nn[t + 10]) + Math.abs(nn[t + 2] - nn[t + 11]) < 0.02
      step = pair ? 18 : 9
      if (f[t + 1] > 0) continue
      const nx = (e[0] * nn[t] + e[4] * nn[t + 1] + e[8] * nn[t + 2]) * s, ny = (e[1] * nn[t] + e[5] * nn[t + 1] + e[9] * nn[t + 2]) * s, nz = (e[2] * nn[t] + e[6] * nn[t + 1] + e[10] * nn[t + 2]) * s
      const mx = pair ? (p[t] + p[t + 6]) / 2 : (p[t] + p[t + 3] + p[t + 6]) / 3, my = pair ? (p[t + 1] + p[t + 7]) / 2 : (p[t + 1] + p[t + 4] + p[t + 7]) / 3, mz = pair ? (p[t + 2] + p[t + 8]) / 2 : (p[t + 2] + p[t + 5] + p[t + 8]) / 3
      const dx = p[t] - mx, dy = p[t + 1] - my, dz = p[t + 2] - mz, ex = p[t + 3] - mx, ey = p[t + 4] - my, ez = p[t + 5] - mz
      // 小面整片算一次就好
      if (Math.max(dx * dx + dy * dy + dz * dz, ex * ex + ey * ey + ez * ez) * 3 < small) {
        gather(G, mx, my, mz, nx, ny, nz)
        for (let i = t; i < t + step; i += 3) apply(i)
        continue
      }
      for (let q = 0; q < (pair ? 4 : 3); q++) {
        // 往面的中心縮一點，牆角的頂點才不會一開始就卡在牆裡
        const i = q < 3 ? t + q * 3 : t + 15, x = mx - p[i], y = my - p[i + 1], z = mz - p[i + 2], l = Math.sqrt(x * x + y * y + z * z) || 1, pull = Math.min(CELL * 1.3, l * 0.6) / l
        gather(G, p[i] + x * pull, p[i + 1] + y * pull, p[i + 2] + z * pull, nx, ny, nz)
        if (pair && q === 0) apply(t, t + 9)
        else if (pair && q === 2) apply(t + 6, t + 12)
        else apply(i)
      }
    }
  }
}
