import * as THREE from 'three'
import { patch, mat, smooth } from './terrain'

const col = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3()
/** 一串三角形的頂點座標，9 個數字一個面 */
export type Soup = Float32Array
const soup = (g: THREE.BufferGeometry): Soup => {
  const p = g.attributes.position, idx = g.index, n = idx ? idx.count : p.count, o = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const k = idx ? idx.getX(i) : i
    o[i * 3] = p.getX(k); o[i * 3 + 1] = p.getY(k); o[i * 3 + 2] = p.getZ(k)
  }
  return o
}

/** 會發光的部位各有編號，亮度放在共用的陣列；20、21 號是兩面旗子的飄動 */
export const LIT = 12
export const lit = { value: new Float32Array(LIT) }
/** 旗子：x 是波的相位，y 是風力 */
export const wind = { value: [new THREE.Vector2(), new THREE.Vector2()] }

/**
 * 蓋模型用的小工具：顏色、靠近地面的陰影、會不會發光都畫進頂點，最後合成一個網格。
 * 一棟房子不管多少零件都只要畫一次。
 */
export class Kit {
  /** 每個頂點 11 個數字：位置、法線、顏色、發光 */
  private data = new Float32Array(11 * 768)
  private size = 0
  /** 每個零件從第幾個頂點開始，檢查有沒有浮空時用 */
  private starts: number[] = []
  /** 地面高度，靠近它的地方會壓暗 */
  floor: number
  private ao: number
  /** ao 是牆腳壓暗的程度 */
  constructor(floor = 0, ao = 0.28) { this.floor = floor; this.ao = ao }
  /** glow 是發光編號（從 1 開始），gain 是這個零件的強弱 */
  add(shape: Soup | THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, glow = 0, gain?: (x: number, y: number) => number) {
    const p = shape instanceof Float32Array ? shape : soup(shape), need = this.size + (p.length / 3) * 11
    if (need > this.data.length) {
      const more = new Float32Array(Math.max(need, this.data.length * 2))
      more.set(this.data)
      this.data = more
    }
    const m = m4.compose(at.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one).elements, o = this.data
    col.set(color)
    let w = this.size
    this.starts.push(w / 11)
    for (let i = 0; i < p.length; i += 9) {
      const from = w
      for (let k = 0; k < 9; k += 3) {
        const a = p[i + k], b = p[i + k + 1], c = p[i + k + 2]
        o[w] = m[0] * a + m[4] * b + m[8] * c + m[12]
        o[w + 1] = m[1] * a + m[5] * b + m[9] * c + m[13]
        o[w + 2] = m[2] * a + m[6] * b + m[10] * c + m[14]
        w += 11
      }
      const ux = o[from + 11] - o[from], uy = o[from + 12] - o[from + 1], uz = o[from + 13] - o[from + 2]
      const vx = o[from + 22] - o[from], vy = o[from + 23] - o[from + 1], vz = o[from + 24] - o[from + 2]
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      const area = Math.sqrt(nx * nx + ny * ny + nz * nz)
      if (area < 1e-9) { w = from; continue } // 錐頂、球極的退化三角形
      nx /= area; ny /= area; nz /= area
      const under = ny < -0.5 ? 0.74 : 1 // 屋簷、平台的底面
      for (let v = from; v < w; v += 11) {
        const k = (1 - this.ao + this.ao * smooth(this.floor - 0.03, this.floor + 0.11, o[v + 1])) * under
        o[v + 3] = nx; o[v + 4] = ny; o[v + 5] = nz
        o[v + 6] = col.r * k; o[v + 7] = col.g * k; o[v + 8] = col.b * k ** 0.85
        o[v + 9] = glow; o[v + 10] = gain ? gain(o[v], o[v + 1]) : 1
      }
    }
    this.size = w
    return this
  }
  build(material: THREE.Material, parent: THREE.Object3D, name = '', shadow = true) {
    const g = new THREE.BufferGeometry(), all = new THREE.InterleavedBuffer(this.data.slice(0, this.size), 11)
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(all, 3, 0))
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(all, 3, 3))
    g.setAttribute('color', new THREE.InterleavedBufferAttribute(all, 3, 6))
    g.setAttribute('aLit', new THREE.InterleavedBufferAttribute(all, 2, 9))
    g.userData.starts = this.starts
    const o = new THREE.Mesh(g, material)
    o.name = name
    o.castShadow = shadow
    o.receiveShadow = true
    parent.add(o)
    return o
  }
}
/** 地標共用的材質：窗戶、燈、旗子都在同一個著色器裡，不必拆成好幾次繪製 */
export const paintMat = (extra: THREE.MeshStandardMaterialParameters = {}) =>
  patch(mat('#ffffff', { vertexColors: true, ...extra }), 'landmark', (s) => {
    s.uniforms.uLit = lit
    s.uniforms.uWind = wind
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 aLit; uniform float uLit[${LIT}]; uniform vec2 uWind[2]; varying float vLit;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        int which = int(aLit.x + .5);
        vLit = 0.;
        if (which > 19) { // 旗面：離旗杆越遠擺得越開
          vec2 w = uWind[which - 20];
          transformed.x *= 1. - w.y * .06;
          transformed.y -= position.x * .16 * (1. - w.y);
          transformed.z += sin(position.x * 26. - w.x) * position.x * (.16 + w.y * .3);
        } else if (which > 0) vLit = uLit[which] * aLit.y;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLit;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1., .515, .107) * vLit;')
  })

const CUBE = [
  1, -1, 1, 1, -1, -1, 1, 1, -1, 1, -1, 1, 1, 1, -1, 1, 1, 1, -1, -1, -1, -1, -1, 1, -1, 1, 1, -1, -1, -1, -1, 1, 1, -1, 1, -1,
  -1, 1, 1, 1, 1, 1, 1, 1, -1, -1, 1, 1, 1, 1, -1, -1, 1, -1, -1, -1, -1, 1, -1, -1, 1, -1, 1, -1, -1, -1, 1, -1, 1, -1, -1, 1,
  -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, -1, 1, 1, 1, 1, -1, 1, 1, 1, -1, -1, -1, -1, -1, -1, 1, -1, 1, -1, -1, -1, 1, -1, 1, 1, -1,
]
export const box = (x: number, y: number, z: number): Soup => {
  const o = new Float32Array(CUBE)
  for (let i = 0; i < o.length; i += 3) { o[i] *= x / 2; o[i + 1] *= y / 2; o[i + 2] *= z / 2 }
  return o
}
export const cyl = (top: number, bottom: number, h: number, n = 10, turn = 0): Soup => {
  const o = new Float32Array(n * 36), y = h / 2
  for (let i = 0, w = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2, b = turn + ((i + 1) / n) * Math.PI * 2
    const s = Math.sin(a), c = Math.cos(a), t = Math.sin(b), d = Math.cos(b)
    for (const v of [
      s * top, y, c * top, s * bottom, -y, c * bottom, t * top, y, d * top, s * bottom, -y, c * bottom, t * bottom, -y, d * bottom, t * top, y, d * top,
      s * top, y, c * top, t * top, y, d * top, 0, y, 0, t * bottom, -y, d * bottom, s * bottom, -y, c * bottom, 0, -y, 0,
    ]) o[w++] = v
  }
  return o
}
export const cone = (r: number, h: number, n = 8, turn = 0) => cyl(0, r, h, n, turn)
const balls = [0, 1].map((d) => soup(new THREE.IcosahedronGeometry(1, d)))
export const ball = (r: number, d: 0 | 1 = 1): Soup => balls[d].map((v) => v * r)
export const ring = (r: number, tube: number, n = 20, arc = Math.PI * 2) => new THREE.TorusGeometry(r, tube, 5, n, arc)
/** 直接給三角形頂點 */
export const tris = (pts: number[]): Soup => Float32Array.from(pts)
/** 三角形山牆，底邊沿 z，厚度沿 x */
export const gable = (w: number, d: number, h: number) => {
  const x = w / 2, z = d / 2
  return tris([
    x, 0, z, x, 0, -z, x, h, 0, -x, 0, -z, -x, 0, z, -x, h, 0,
    -x, 0, z, x, 0, z, x, h, 0, -x, 0, z, x, h, 0, -x, h, 0,
    x, 0, -z, -x, 0, -z, -x, h, 0, x, 0, -z, -x, h, 0, x, h, 0,
  ])
}
/** 兩面斜屋頂，每面三排瓦，屋脊沿 x */
export function roof(k: Kit, color: string, edge: string, w: number, d: number, h: number, x: number, y: number, z: number, over = 0.05) {
  const a = Math.atan2(h, d / 2), run = d / 2 + over, len = run / Math.cos(a)
  for (const s of [1, -1])
    for (let i = 0; i < 3; i++) {
      const t = (len / 3) * (i + 0.5), l = len / 3 + 0.014
      k.add(box(w + over * 1.6 - i * 0.004, 0.016, l), color, x, y + h - Math.sin(a) * t + 0.012 - i * 0.003, z + s * Math.cos(a) * t, s * (a + 0.05))
    }
  k.add(box(w + over * 1.8, 0.022, 0.03), edge, x, y + h + 0.018, z)
}
/** 玻璃白天的顏色 */
export const GLASS = '#cfe3e6'
/** 窗框、十字窗櫺、窗台。glow 是玻璃的發光編號 */
export function windowAt(k: Kit, glow: number, frame: string, x: number, y: number, z: number, w: number, h: number, ry = 0) {
  const put = (g: Soup, color: string, dx: number, dy: number, dz: number, id = 0) =>
    k.add(g, color, x + Math.cos(ry) * dx + Math.sin(ry) * dz, y + dy, z - Math.sin(ry) * dx + Math.cos(ry) * dz, 0, ry, 0, id)
  const t = 0.011
  put(box(w, h, 0.012), GLASS, 0, 0, 0, glow)
  for (const s of [1, -1]) {
    put(box(t, h + t * 2, 0.026), frame, s * (w / 2 + t / 2), 0, 0.002)
    put(box(w, t, 0.026), frame, 0, s * (h / 2 + t / 2), 0.002)
  }
  put(box(0.006, h, 0.018), frame, 0, 0, 0.002)
  put(box(w, 0.006, 0.018), frame, 0, h * 0.08, 0.002)
  put(box(w + 0.036, 0.01, 0.036), frame, 0, -h / 2 - t - 0.004, 0.006)
}
