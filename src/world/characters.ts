import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Look } from '../content/residents'
import { live, mat, patch, rng, smooth } from './terrain'

export type Pose = {
  /** 星球單位／秒 */
  speed: number
  talking?: boolean
  sitting?: boolean
  /** 坐在天燈的鞦韆上，雙手抓著繩子 */
  hanging?: boolean
  /** 想看的方向，相對於身體正面的弧度；不給就自己東張西望 */
  gaze?: number | null
  /** 減少動態效果：只留呼吸和眨眼 */
  calm?: boolean
}
export interface Character {
  root: THREE.Group
  update(dt: number, time: number, s: Pose): void
  wave(): void
  hop(): void
}
/** 旅人和貓：摸貓的動作 */
export interface Petter extends Character { /** 蹲下來摸；poke 是拿火鉗撥火 */ pet(on: boolean, poke?: boolean): void }

/** 摸貓時兩邊要對得上：旅人把手放在貓背上，貓跟著手弓起背。單位是星球座標 */
export const stroke = {
  /** 貓腳比旅人腳高多少 */
  lift: 0,
  /** 手在背上的位置，0 是肩膀，1 是尾巴根 */
  at: 0,
  /** 手有沒有貼著背 */
  press: 0,
  /** 貓背因為弓起來高了多少 */
  arch: 0,
}
/** 摸貓時旅人站在貓身側多遠 */
export const PET_GAP = 0.28 * 0.13

const CORAL = '#f0745f', NAVY = '#2b5876', CREAM = '#fff8ef', GOLD = '#f6c25b', WOOD = '#c08a6a', MINT = '#aadfb0'
const FILL = -0.13 // 皮膚的補光，背光時臉才看得清楚
const INK = '#2c2436', BOOT = '#6b4a44', GLASS = '#ffe3a0', STEEL = '#b9c6cf'
const SIZE = 0.13, CAT = 0.05
const TAU = Math.PI * 2

// ---------------------------------------------------------------- 材質

/** 所有角色共用一個材質：顏色、發光都寫在頂點上，一個角色只要一次繪製。glow 正值入夜變亮，負值是固定補光 */
const skin = patch(mat('#ffffff', { vertexColors: true }), 'folk', (s) => {
  s.uniforms.uNight = live.uNight
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;')
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vGlow; uniform float uNight;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vGlow < 0. ? -vGlow : vGlow * (0.3 + 1.5 * uNight));')
})

// ---------------------------------------------------------------- 形狀

/** 每一圈：高度、半寬、半深、中心 x、中心 z */
type Ring = [y: number, rx: number, rz?: number, cx?: number, cz?: number]

const soup = (v: number[]) => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  return g
}

/** 由下往上一圈一圈包起來。給 a0、a1 就只做其中一片，角度從正面算起 */
function loft(rings: Ring[], n = 9, a0 = 0, a1 = TAU) {
  const v: number[] = [], full = a1 - a0 > TAU - 0.01
  const at = ([y, rx, rz = rx, cx = 0, cz = 0]: Ring, i: number) => {
    const a = a0 + ((a1 - a0) * i) / n
    return [cx + Math.sin(a) * rx, y, cz + Math.cos(a) * rz]
  }
  for (let k = 0; k < rings.length - 1; k++)
    for (let i = 0; i < n; i++) {
      const a = at(rings[k], i), b = at(rings[k], i + 1), c = at(rings[k + 1], i + 1), d = at(rings[k + 1], i)
      v.push(...a, ...b, ...c, ...a, ...c, ...d)
    }
  if (full) {
    const lo = rings[0], hi = rings[rings.length - 1]
    for (let i = 0; i < n; i++) {
      v.push(lo[3] ?? 0, lo[0], lo[4] ?? 0, ...at(lo, i + 1), ...at(lo, i))
      v.push(hi[3] ?? 0, hi[0], hi[4] ?? 0, ...at(hi, i), ...at(hi, i + 1))
    }
  }
  return soup(v)
}
const ball = (x: number, y = x, z = x, detail = 1) => new THREE.IcosahedronGeometry(1, detail).scale(x, y, z)
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z)
const rod = (a: number, b: number, h: number, n = 6) => new THREE.CylinderGeometry(a, b, h, n)
const ring = (r: number, t: number, n = 10, m = 5, arc = TAU) => new THREE.TorusGeometry(r, t, m, n, arc)

/** 立體星星 */
function star(r: number, depth: number) {
  const v: number[] = []
  for (let i = 0; i < 10; i++) {
    const p = (k: number) => {
      const a = (k / 10) * TAU, q = k % 2 ? r * 0.48 : r
      return [Math.sin(a) * q, Math.cos(a) * q, 0]
    }
    v.push(0, 0, depth, ...p(i + 1), ...p(i), 0, 0, -depth, ...p(i), ...p(i + 1))
  }
  return soup(v)
}

/** 推動每個頂點 */
function warp(g: THREE.BufferGeometry, f: (v: THREE.Vector3) => void) {
  const p = g.attributes.position, v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    f(v.fromBufferAttribute(p, i))
    p.setXYZ(i, v.x, v.y, v.z)
  }
  return g
}

// ---------------------------------------------------------------- 骨架

/** 綁在哪根骨頭；或兩根之間依位置混合 [甲, 乙, 乙的比重] */
type Bind = string | ((x: number, y: number, z: number) => [string, string, number])

class Kit {
  bones: Record<string, THREE.Bone> = {}
  private names: string[] = []
  private rest: THREE.Vector3[] = []
  private parts: THREE.BufferGeometry[] = []
  private fine: THREE.BufferGeometry[] = []
  private rand: () => number
  constructor(seed: number) { this.rand = rng(seed) }

  /** 位置用角色座標，所有骨頭一開始都沒有旋轉 */
  bone(name: string, parent: string | null, x: number, y: number, z: number) {
    const b = new THREE.Bone()
    b.name = name
    const p = new THREE.Vector3(x, y, z)
    b.position.copy(p)
    if (parent) {
      b.position.sub(this.rest[this.names.indexOf(parent)])
      this.bones[parent].add(b)
    }
    this.names.push(name)
    this.rest.push(p)
    this.bones[name] = b
  }

  add(source: THREE.BufferGeometry, color: string, bind: Bind, glow = 0) {
    const g = source.index ? source.toNonIndexed() : source
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k)
    g.computeVertexNormals()
    const p = g.attributes.position, n = p.count
    const c = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4)
    const base = new THREE.Color(color), col = new THREE.Color(), grain = n > 800 ? 0.012 : 0.03
    for (let i = 0; i < n; i++) {
      // 每一面深淺略有不同，和星球的地面同一種手感
      if (i % 3 === 0) col.copy(base).offsetHSL(0, 0, (this.rand() - 0.5) * grain)
      col.toArray(c, i * 3)
      const [a, b, t] = typeof bind === 'string' ? [bind, bind, 0] : bind(p.getX(i), p.getY(i), p.getZ(i))
      si[i * 4] = this.names.indexOf(a)
      si[i * 4 + 1] = this.names.indexOf(b)
      sw[i * 4] = 1 - t
      sw[i * 4 + 1] = t
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n).fill(glow), 1))
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4))
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4))
    // 五官、鈕扣這種小東西不投影子
    g.computeBoundingBox()
    ;(g.boundingBox!.min.distanceTo(g.boundingBox!.max) < 0.1 ? this.fine : this.parts).push(g)
  }

  /** 合併成一個網格。area 是點擊範圍與視錐剔除用的盒子 */
  done(scale: number, area: THREE.Box3) {
    const solid = this.parts.reduce((n, g) => n + g.attributes.position.count, 0)
    const geo = mergeGeometries([...this.parts, ...this.fine])
    const mesh = new THREE.SkinnedMesh(geo, skin)
    // 骨頭不放進場景：只有角色真的動了才算矩陣、才上傳
    const rig = this.bones[this.names[0]]
    rig.updateMatrixWorld(true)
    const bones = new THREE.Skeleton(this.names.map((n) => this.bones[n]))
    mesh.bindMode = THREE.DetachedBindMode
    mesh.bind(bones, new THREE.Matrix4())
    const upload = bones.update
    let fresh = true
    bones.update = () => {
      if (!fresh) return
      fresh = false
      upload.call(bones)
    }
    const pose = () => {
      rig.updateMatrixWorld(true)
      fresh = true
    }
    mesh.castShadow = mesh.receiveShadow = true
    mesh.onBeforeShadow = () => geo.setDrawRange(0, solid)
    mesh.onAfterShadow = () => geo.setDrawRange(0, Infinity)
    mesh.scale.setScalar(scale)
    mesh.updateMatrix()
    mesh.matrixAutoUpdate = false
    mesh.boundingSphere = area.getBoundingSphere(new THREE.Sphere())
    mesh.boundingSphere.radius *= 1.25
    // 點擊只比對盒子：便宜，手指也比較好點
    const inv = new THREE.Matrix4(), ray = new THREE.Ray(), hit = new THREE.Vector3()
    mesh.raycast = (caster, hits) => {
      ray.copy(caster.ray).applyMatrix4(inv.copy(mesh.matrixWorld).invert())
      if (!ray.intersectBox(area, hit)) return
      const point = hit.clone().applyMatrix4(mesh.matrixWorld)
      const distance = caster.ray.origin.distanceTo(point)
      if (distance >= caster.near && distance <= caster.far) hits.push({ distance, point, object: mesh })
    }
    const root = new THREE.Group()
    root.add(mesh)
    return { root, pose, bones: this.bones }
  }
}

// ---------------------------------------------------------------- 人

/** 單位：身高（不含帽子）為 1，腳底在原點，面向 +z */
const HEAD = { y: 0.785, x: 0.235, h: 0.212, z: 0.212 }
const HIP = 0.27, KNEE = 0.15, ELBOW = 0.405, HAND = 0.285

type Arm = [x: number, z: number, foreX: number, foreZ: number]
type Build = {
  skin: string; hair: string
  /** 肩膀半寬 */
  wide: number
  sleeve: string; cuff: string; glove?: string; bare?: boolean
  legs: string; shoes: string
  /** 平常的手勢：右手拿東西，左手空著（揮手和比劃用） */
  right: Arm; left: Arm
  /** 道具直立時相對於身體的角度 */
  prop: [x: number, z: number]
  /** 搖擺的節奏與幅度，讓每個人的個性不同 */
  tempo: number; swing: number
  /** tail 骨頭要當圍巾還是旗子 */
  tail?: 'scarf' | 'flag'
  /** 嘴巴往前多少，有大鬍子時才不會被蓋住 */
  lip?: number
  /** 右手有拿東西，走路時就不大幅擺動 */
  holds?: boolean
}

/** 臉上某一點的位置與朝向，x、y 以頭心為原點 */
const spot = new THREE.Object3D()
function face(g: THREE.BufferGeometry, x: number, y: number, lift = 0, roll = 0) {
  const z = HEAD.z * Math.sqrt(Math.max(0, 1 - (x / HEAD.x) ** 2 - (y / HEAD.h) ** 2))
  const n = new THREE.Vector3(x / HEAD.x ** 2, y / HEAD.h ** 2, z / HEAD.z ** 2).normalize()
  spot.position.set(0, 0, 0)
  spot.lookAt(n)
  return g.rotateZ(roll).applyQuaternion(spot.quaternion).translate(x + n.x * lift, HEAD.y + y + n.y * lift, z + n.z * lift)
}

/** 臉頰比額頭寬一點 */
const jaw = (y: number) => 1 + 0.06 * smooth(0.35, -0.45, y)
/** 頭髮：一顆比頭大一點的球，臉的範圍往內收到皮膚底下，邊緣就有厚度 */
function hair(line: (x: number) => number, o: { side?: number; back?: number; puff?: number; long?: number; flare?: number } = {}) {
  const { side = 0.05, back = -0.62, puff = 1.09, long = 1, flare = 0 } = o
  return warp(new THREE.IcosahedronGeometry(1, 4), (v) => {
    const inFace = smooth(-0.15, 0.13, Math.min(v.z - side, line(v.x) - v.y))
    const under = smooth(0.1, -0.16, v.y - back)
    const r = THREE.MathUtils.lerp(puff, 0.88, Math.max(inFace, under))
    const low = Math.max(0, -v.y) * (1 - inFace)
    v.set(v.x * HEAD.x * jaw(v.y) * (1 + low * flare), v.y * HEAD.h * (1 + low * (long - 1)), v.z * HEAD.z - low * 0.02).multiplyScalar(r)
    v.y += HEAD.y
  })
}
/** 一撮一撮的髮尾，沿著後腦勺的下緣排一圈，a 從正後方算起 */
function locks(k: Kit, color: string, y: number, angles: number[], size = 1, out = 0.3) {
  const r = Math.sqrt(1 - (y / HEAD.h) ** 2)
  for (const a of angles)
    k.add(new THREE.ConeGeometry(0.072 * size, 0.15 * size, 5).scale(1, 1, 0.62).rotateX(Math.PI + out).rotateY(a + Math.PI)
      .translate(-Math.sin(a) * HEAD.x * r * 1.02, HEAD.y + y, -Math.cos(a) * HEAD.z * r * 1.02), color, 'head')
}
/** 鬍子：同樣的做法，只留下巴那一塊 */
function beard(top: (x: number) => number, long: number, puff = 1.1) {
  return warp(new THREE.IcosahedronGeometry(1, 4), (v) => {
    const on = smooth(-0.13, 0.15, Math.min(v.z + 0.16, top(v.x) - v.y))
    const low = Math.max(0, -v.y - 0.2) * on
    v.set(v.x * HEAD.x * jaw(v.y) * (1 - low * 0.35), v.y * HEAD.h * (1 + low * long), v.z * HEAD.z * (1 + low * 0.12)).multiplyScalar(THREE.MathUtils.lerp(0.86, puff, on))
    v.y += HEAD.y
  })
}

/** 共用的身體：頭、臉、手、腳。衣服由各自的造型函式加上去 */
function person(k: Kit, o: Build) {
  const w = o.wide, lip = o.lip ?? 0
  k.bone('hips', null, 0, HIP, 0)
  k.bone('torso', 'hips', 0, HIP + 0.03, 0)
  k.bone('skirt', 'torso', 0, 0.36, 0)
  k.bone('head', 'torso', 0, 0.585, 0)
  k.bone('eyes', 'head', 0, HEAD.y - 0.012, 0.18)
  k.bone('joy', 'head', 0, HEAD.y - 0.012, 0.18)
  k.bone('brow', 'head', 0, HEAD.y + 0.06, 0.18)
  k.bone('smile', 'head', 0, HEAD.y - 0.088, 0.19)
  k.bone('mouth', 'head', 0, HEAD.y - 0.092, 0.19)
  k.bone('tip', 'head', 0, HEAD.y + 0.3, 0)
  for (const [s, x] of [['L', 1], ['R', -1]] as const) {
    k.bone(`arm${s}`, 'torso', x * w, 0.53, 0)
    k.bone(`fore${s}`, `arm${s}`, x * (w + 0.035), ELBOW, 0)
    k.bone(`leg${s}`, 'hips', x * 0.068, HIP, 0)
    k.bone(`shin${s}`, `leg${s}`, x * 0.068, KNEE, 0)
    k.bone(`foot${s}`, `shin${s}`, x * 0.068, 0.045, 0)
  }
  k.bone('prop', 'foreR', -w - 0.055, HAND, 0.01)

  // 頭與臉
  k.add(warp(new THREE.IcosahedronGeometry(1, 3), (v) => {
    v.set(v.x * HEAD.x * jaw(v.y), HEAD.y + v.y * HEAD.h, v.z * HEAD.z)
  }), o.skin, 'head', FILL)
  k.add(rod(0.06, 0.07, 0.08, 7).translate(0, 0.575, 0), o.skin, 'torso', FILL)
  const flush = new THREE.Color(o.skin).lerp(new THREE.Color(CORAL), 0.34).getStyle()
  const nose = new THREE.Color(o.skin).lerp(new THREE.Color(CORAL), 0.22).getStyle()
  k.add(face(ball(0.026, 0.023, 0.022), 0, -0.042, 0.008), nose, 'head', FILL)
  for (const x of [1, -1]) {
    k.add(face(ball(0.026, 0.038, 0.011), x * 0.088, -0.012, 0.002), INK, 'eyes')
    k.add(face(ball(0.0085, 0.0085, 0.004), x * 0.088 - 0.008, 0.004, 0.013), '#ffffff', 'eyes', 0.8)
    k.add(face(ring(0.026, 0.0075, 6, 4, Math.PI), x * 0.088, -0.02, 0.006), INK, 'joy')
    k.add(face(ball(0.034, 0.024, 0.006), x * 0.142, -0.068, 0.001), flush, 'head', FILL)
    k.add(ball(0.03, 0.04, 0.026).translate(x * HEAD.x * 1.02, HEAD.y - 0.015, -0.005), o.skin, 'head', FILL)
  }
  if (!lip) k.add(face(ring(0.028, 0.0062, 7, 4, Math.PI * 0.84).rotateZ(Math.PI * 1.08), 0, -0.078, 0.004), '#8d4038', 'smile')
  k.add(face(ball(0.028, 0.03, 0.007), 0, -0.092, 0.003 + lip), '#76303a', 'mouth')
  k.add(face(ball(0.017, 0.012, 0.005), 0, -0.107, 0.008 + lip), CORAL, 'mouth')

  // 手腳：關節附近兩根骨頭混合，彎起來是弧線
  for (const [s, x] of [['L', 1], ['R', -1]] as const) {
    const arm: Bind = (_x, y) => [`arm${s}`, `fore${s}`, smooth(ELBOW + 0.035, ELBOW - 0.035, y)]
    const leg: Bind = (_x, y) => [`leg${s}`, `shin${s}`, smooth(KNEE + 0.035, KNEE - 0.035, y)]
    const ax = (y: number) => x * (w + ((0.53 - y) / 0.245) * 0.055)
    const tube = (rows: [number, number][]) => loft(rows.map(([y, r]) => [y, r, r, ax(y)] as Ring), 7)
    if (o.bare) {
      k.add(tube([[0.3, 0.034], [0.36, 0.036], [0.43, 0.038]]), o.skin, arm, FILL)
      k.add(tube([[0.395, 0.052], [0.42, 0.054], [0.425, 0.045]]), o.cuff, arm)
      k.add(tube([[0.42, 0.045], [0.5, 0.05], [0.55, 0.04], [0.565, 0.015]]), o.sleeve, arm)
    } else {
      k.add(tube([[0.315, 0.043], [0.36, 0.042], [0.405, 0.042], [0.45, 0.044], [0.51, 0.048], [0.55, 0.04], [0.565, 0.015]]), o.sleeve, arm)
      k.add(tube([[0.305, 0.044], [0.31, 0.05], [0.335, 0.05], [0.34, 0.042]]), o.cuff, arm)
    }
    k.add(ball(0.041, 0.043, 0.041).translate(ax(HAND), HAND, 0), o.glove ?? o.skin, `fore${s}`, FILL)
    k.add(ball(0.016, 0.022, 0.018).translate(ax(HAND) - x * 0.022, HAND + 0.012, 0.032), o.glove ?? o.skin, `fore${s}`, FILL)
    k.add(loft([[0.05, 0.046], [0.1, 0.045], [0.15, 0.047], [0.2, 0.052], [0.28, 0.058]].map(([y, r]) => [y, r, r, x * 0.068] as Ring), 7), o.legs, leg)
    k.add(warp(ball(0.056, 0.05, 0.088), (v) => { v.y = Math.max(0, v.y + 0.036); v.x += x * 0.07; v.z += 0.026 }), o.shoes, `foot${s}`)
    k.add(rod(0.052, 0.055, 0.045, 7).translate(x * 0.068, 0.07, 0), o.shoes, `shin${s}`)
  }
}

/** 眉毛 */
const brows = (k: Kit, color: string, y = 0.062, tilt = 0.12, thick = 0.012) => {
  for (const x of [1, -1]) k.add(face(box(0.05, thick, 0.012), x * 0.088, y, 0.004, -x * tilt), color, 'brow')
}
/** 沿著身體的一圈或一片，比底下的衣服大一點 */
const wrap = (rings: Ring[], grow: number, n: number, a0 = 0, a1 = TAU) =>
  loft(rings.map(([y, rx, rz = rx, cx, cz]) => [y, rx + grow, rz + grow, cx, cz] as Ring), n, a0, a1)
const hem: Bind = (_x, y) => ['torso', 'skirt', smooth(0.36, 0.2, y)]
/** 取某個高度的身體半徑 */
function girth(rings: Ring[], y: number): [number, number] {
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1], b = rings[i]
    if (y > b[0]) continue
    const t = (y - a[0]) / (b[0] - a[0])
    return [THREE.MathUtils.lerp(a[1], b[1], t), THREE.MathUtils.lerp(a[2] ?? a[1], b[2] ?? b[1], t)]
  }
  return [0.1, 0.1]
}
/** 把小東西貼在身體正面，a 是從正面往左右轉的角度 */
function pin(g: THREE.BufferGeometry, rings: Ring[], y: number, a: number, lift = 0.004) {
  const [rx, rz] = girth(rings, y)
  return g.rotateY(a).translate(Math.sin(a) * (rx + lift), y, Math.cos(a) * (rz + lift))
}

const REST_L: Arm = [0, 0.12, -0.18, 0]

/** 七種造型，由帽子決定職業 */
const outfits: Record<Look['hat'], (k: Kit, look: Look, base: Pick<Build, 'skin' | 'hair'>) => Build> = {
  // 阿燈：頭上頂著一座小燈塔，長大衣、金圍巾
  lamp(k, l, base) {
    const b: Build = { ...base, wide: 0.128, sleeve: l.body, cuff: l.accent, legs: '#23405a', shoes: BOOT, right: [-0.62, -0.22, -0.55, 0], left: REST_L, prop: [0, 0], tempo: 1, swing: 1 }
    person(k, b)
    const coat: Ring[] = [[0.1, 0.2, 0.185], [0.2, 0.18, 0.165], [0.33, 0.148, 0.132], [0.46, 0.134, 0.115], [0.55, 0.112, 0.095], [0.6, 0.065, 0.06]]
    k.add(loft(coat, 11), l.body, hem)
    k.add(wrap([[0.098, 0.2, 0.185], [0.128, 0.195, 0.18]], 0.006, 11), l.accent, hem)
    for (const y of [0.26, 0.35, 0.44]) for (const a of [0.38, -0.38]) k.add(pin(ball(0.014, 0.014, 0.008), coat, y, a), l.accent, hem)
    k.add(wrap([[0.535, 0.115, 0.1], [0.57, 0.12, 0.105], [0.61, 0.09, 0.085]], 0.012, 9), l.accent, 'torso')
    k.add(pin(loft([[-0.12, 0.034, 0.012], [0, 0.026, 0.014], [0.03, 0.02, 0.012]], 6).rotateZ(0.12), coat, 0.52, 0.5, 0.012), l.accent, 'torso')
    k.add(hair((x) => 0.36 - 0.5 * Math.abs(x - 0.35), { side: 0.0, back: -0.72, long: 1.12, flare: 0.12 }), l.hair, 'head')
    brows(k, l.hair)
    // 燈室帽
    const y = HEAD.y + 0.165, hat = (g: THREE.BufferGeometry, c: string, glow = 0) => k.add(g.rotateX(-0.1).rotateZ(-0.09).translate(0.012, y, -0.02), c, 'head', glow)
    hat(rod(0.19, 0.215, 0.034, 12), NAVY)
    hat(rod(0.135, 0.15, 0.04, 12).translate(0, 0.036, 0), CREAM)
    hat(rod(0.092, 0.092, 0.12, 8).translate(0, 0.115, 0), GLASS, 1)
    for (let i = 0; i < 4; i++) hat(rod(0.009, 0.009, 0.125, 4).translate(0.102, 0.116, 0).rotateY((i * Math.PI) / 2 + 0.4), NAVY)
    hat(rod(0.118, 0.13, 0.022, 10).translate(0, 0.185, 0), NAVY)
    hat(new THREE.ConeGeometry(0.128, 0.1, 10).translate(0, 0.245, 0), CORAL)
    hat(ball(0.02).translate(0, 0.302, 0), GOLD)
    return b
  },

  // 米勒：胖胖的，大鬍子、沾滿麵粉的圍裙和軟帽
  miller(k, l, base) {
    const shirt = new THREE.Color(l.body).offsetHSL(-0.015, 0.06, -0.17).getStyle()
    const b: Build = { ...base, wide: 0.176, sleeve: shirt, cuff: l.accent, bare: true, legs: '#5d4a52', shoes: BOOT, right: [-0.3, -0.2, -2.05, 0.1], left: [0.05, 0.22, -0.35, -0.12], prop: [-0.62, 0.32], tempo: 0.82, swing: 0.9 }
    person(k, b)
    const belly: Ring[] = [[0.2, 0.14, 0.14], [0.25, 0.19, 0.19], [0.34, 0.212, 0.212, 0, 0.012], [0.44, 0.198, 0.182, 0, 0.008], [0.53, 0.152, 0.125], [0.6, 0.075, 0.07]]
    k.add(loft(belly, 11), shirt, 'torso')
    k.add(wrap([[0.535, 0.148, 0.122], [0.575, 0.12, 0.106], [0.615, 0.08, 0.078]], 0.012, 9), CORAL, 'torso')
    k.add(new THREE.ConeGeometry(0.06, 0.09, 4).scale(1, 1, 0.4).rotateX(Math.PI - 0.5).translate(0, 0.525, 0.142), CORAL, 'torso')
    k.add(wrap([[0.13, 0.2, 0.2, 0, 0.012], [0.25, 0.2, 0.2, 0, 0.006], [0.34, 0.212, 0.212, 0, 0.012], [0.42, 0.2, 0.188, 0, 0.008]], 0.012, 7, -1.15, 1.15), l.accent, hem)
    k.add(wrap([[0.42, 0.2, 0.188, 0, 0.008], [0.5, 0.17, 0.144]], 0.012, 5, -0.6, 0.6), l.accent, 'torso')
    k.add(wrap([[0.385, 0.206, 0.198, 0, 0.01], [0.415, 0.202, 0.192, 0, 0.008]], 0.018, 12), GOLD, 'torso')
    k.add(pin(box(0.13, 0.07, 0.012), belly, 0.3, 0, 0.022), '#f1dfca', 'torso')
    k.add(hair(() => 0.3, { side: -0.05, back: -0.62, puff: 1.07 }), l.hair, 'head')
    brows(k, l.hair, 0.066, 0.2, 0.02)
    // 翹鬍子
    for (const x of [1, -1]) {
      k.add(face(ball(0.052, 0.027, 0.024), x * 0.043, -0.066, 0.014, -x * 0.35), l.hair, 'smile')
      k.add(face(ball(0.026, 0.017, 0.016), x * 0.094, -0.058, 0.014, x * 0.7), l.hair, 'smile')
    }
    // 軟帽
    const y = HEAD.y + 0.12, hat = (g: THREE.BufferGeometry, c: string) => k.add(g.rotateX(-0.12).rotateZ(0.12).translate(0, y, -0.02), c, 'head')
    hat(loft([[0, 0.212, 0.196], [0.05, 0.2, 0.186]], 12), '#e6cdb0')
    hat(loft([[0.045, 0.2, 0.186], [0.085, 0.262, 0.24, -0.012], [0.135, 0.24, 0.22, -0.03], [0.17, 0.14, 0.13, -0.04]], 11), l.accent)
    return b
  },

  // 星星：尖帽上掛著星星，圓眼鏡、長髮、星空長袍
  star(k, l, base) {
    const b: Build = { ...base, wide: 0.112, sleeve: l.body, cuff: l.accent, legs: '#3b3a6e', shoes: INK, right: [-0.72, -0.16, -0.75, 0.2], left: [0, 0.14, -0.3, 0], prop: [0.62, -0.18], tempo: 1.1, swing: 0.9 }
    person(k, b)
    const robe: Ring[] = [[0.07, 0.205, 0.195], [0.18, 0.178, 0.165], [0.32, 0.138, 0.125], [0.45, 0.118, 0.105], [0.55, 0.1, 0.088], [0.6, 0.06, 0.056]]
    k.add(loft(robe, 10), l.body, hem)
    k.add(wrap([[0.07, 0.205, 0.195], [0.095, 0.2, 0.19]], 0.005, 10), l.accent, hem)
    k.add(wrap([[0.43, 0.165, 0.145], [0.5, 0.135, 0.118], [0.57, 0.09, 0.08], [0.605, 0.062, 0.058]], 0.01, 9), '#474683', 'torso')
    k.add(pin(star(0.034, 0.012), robe, 0.545, 0, 0.028), l.accent, 'torso', 0.4)
    for (const [y, a, r] of [[0.32, 0.55, 0.024], [0.22, -0.35, 0.03], [0.14, 0.75, 0.021], [0.36, -0.85, 0.018], [0.17, -1.5, 0.026], [0.28, 2.4, 0.03], [0.17, 3.5, 0.024], [0.2, 1.6, 0.022]])
      k.add(pin(star(r, 0.007), robe, y, a), l.accent, hem, 0.5)
    k.add(hair((x) => 0.2 + 0.06 * Math.cos(x * 9), { side: 0.12, back: -0.95, long: 1.5, flare: 0.1, puff: 1.08 }), l.hair, 'head')
    // 圓眼鏡
    for (const x of [1, -1]) k.add(face(ring(0.056, 0.0065, 14, 4), x * 0.088, -0.014, 0.02), l.accent, 'head')
    k.add(box(0.03, 0.008, 0.008).translate(0, HEAD.y - 0.008, HEAD.z + 0.016), l.accent, 'head')
    // 彎彎的尖帽，帽尖會晃
    const y = HEAD.y + 0.1
    const lean = (v: THREE.Vector3) => { v.applyAxisAngle(new THREE.Vector3(1, 0, 0), -0.16); v.y += y; v.z -= 0.012 }
    const soft: Bind = (_x, yy) => ['head', 'tip', smooth(HEAD.y + 0.22, HEAD.y + 0.42, yy)]
    k.add(warp(loft([[0.02, 0.3, 0.285], [0.036, 0.3, 0.285], [0.055, 0.2, 0.19]], 12), lean), l.body, 'head')
    k.add(warp(loft([[0.045, 0.212, 0.2], [0.095, 0.194, 0.184]], 12), lean), l.accent, 'head')
    k.add(warp(loft([[0.09, 0.19, 0.18], [0.2, 0.128, 0.122, 0.008], [0.3, 0.074, 0.07, 0.04], [0.37, 0.036, 0.034, 0.088], [0.4, 0.012, 0.012, 0.13]], 9), lean), l.body, soft)
    k.add(warp(star(0.052, 0.02).translate(0.145, 0.375, 0), lean), l.accent, soft, 1)
    return b
  },

  // 墨墨：貝雷帽、大領子、麻花辮，捧著書
  beret(k, l, base) {
    const b: Build = { ...base, wide: 0.11, sleeve: l.body, cuff: l.accent, legs: '#4f6f78', shoes: '#8a4a3a', right: [-0.62, 0.02, -1.0, 0.52], left: [-0.62, -0.02, -1.0, -0.5], prop: [0.35, 0], tempo: 1.05, swing: 0.8 }
    person(k, b)
    const dress: Ring[] = [[0.13, 0.196, 0.182], [0.22, 0.165, 0.15], [0.33, 0.128, 0.115], [0.45, 0.116, 0.1], [0.55, 0.098, 0.086], [0.6, 0.06, 0.056]]
    k.add(loft(dress, 10), l.body, hem)
    k.add(wrap([[0.13, 0.196, 0.182], [0.165, 0.184, 0.17]], 0.005, 10), l.accent, hem)
    for (const y of [0.3, 0.38, 0.46]) k.add(pin(ball(0.012, 0.012, 0.007), dress, y, 0), CORAL, hem)
    k.add(wrap([[0.505, 0.142, 0.13], [0.545, 0.118, 0.105], [0.6, 0.068, 0.066]], 0.01, 9), l.accent, 'torso')
    for (const x of [1, -1]) k.add(new THREE.ConeGeometry(0.026, 0.056, 4).scale(1, 1, 0.55).rotateZ(x * 1.75).translate(x * 0.03, 0.545, 0.122), CORAL, 'torso')
    k.add(ball(0.013).translate(0, 0.546, 0.128), '#dd6350', 'torso')
    k.add(hair((x) => 0.34 - 0.55 * Math.abs(x + 0.3), { side: 0.02, back: -0.6, flare: 0.05 }), l.hair, 'head')
    // 搭在肩上的辮子
    for (let i = 0; i < 4; i++) k.add(ball(0.044 - i * 0.004, 0.04, 0.04 - i * 0.004).translate(0.185 - i * 0.004, 0.655 - i * 0.052, 0.045 + i * 0.022), l.hair, 'head')
    k.add(ball(0.02, 0.026, 0.02).translate(0.17, 0.452, 0.115), CORAL, 'head')
    brows(k, l.hair, 0.064, -0.1, 0.01)
    for (const [x, y] of [[0.118, -0.045], [0.145, -0.04], [0.132, -0.056]]) for (const s of [1, -1]) k.add(face(ball(0.0055, 0.0055, 0.003, 0), x * s, y, 0.008), '#c98a6a', 'head')
    // 斜戴的貝雷帽和羽毛筆
    const y = HEAD.y + 0.15, hat = (g: THREE.BufferGeometry, c: string) => k.add(g.rotateZ(-0.26).rotateX(-0.12).translate(0.03, y, -0.01), c, 'head')
    hat(loft([[0, 0.17, 0.165], [0.025, 0.215, 0.205, 0.01], [0.065, 0.235, 0.22, 0.03], [0.105, 0.19, 0.18, 0.035], [0.125, 0.09, 0.085, 0.03]], 12), CORAL)
    hat(rod(0.01, 0.014, 0.04, 5).translate(0.03, 0.14, 0), CORAL)
    k.add(loft([[0, 0.005], [0.05, 0.026, 0.006], [0.13, 0.034, 0.008], [0.2, 0.026, 0.007], [0.25, 0.004]], 5).rotateY(0.5).rotateX(-0.75).rotateZ(0.5).translate(-0.17, HEAD.y + 0.13, 0.05), CREAM, 'head')
    k.add(ball(0.022).translate(-0.172, HEAD.y + 0.135, 0.055), GOLD, 'head')
    return b
  },

  // 阿旗：安全帽、反光背心、濃眉、寬肩膀
  helmet(k, l, base) {
    const b: Build = { ...base, wide: 0.158, sleeve: CREAM, cuff: '#e9d8c4', glove: WOOD, legs: NAVY, shoes: BOOT, right: [-0.66, -0.66, -0.4, 0], left: [0.1, 0.62, -0.25, -1.45], prop: [0, 0.1], tempo: 0.95, swing: 1.1, tail: 'flag' }
    person(k, b)
    const vest: Ring[] = [[0.215, 0.13, 0.118], [0.26, 0.152, 0.136], [0.36, 0.162, 0.142], [0.47, 0.172, 0.142], [0.545, 0.142, 0.112], [0.595, 0.072, 0.068]]
    k.add(loft([[0.2, 0.125, 0.112], [0.28, 0.13, 0.118]], 10), NAVY, 'torso')
    k.add(loft(vest, 10), l.body, 'torso')
    for (const y of [0.29, 0.38]) k.add(wrap([[y, ...girth(vest, y)], [y + 0.032, ...girth(vest, y + 0.032)]], 0.006, 10), l.accent, 'torso')
    for (const a of [0.62, -0.62, Math.PI - 0.62, Math.PI + 0.62]) {
      const strip = (y: number): Ring => [y, ...girth(vest, y)]
      k.add(wrap([strip(0.41), strip(0.47), strip(0.545), strip(0.575)], 0.006, 1, a - 0.13, a + 0.13), l.accent, 'torso')
    }
    k.add(pin(box(0.012, 0.32, 0.008), vest, 0.38, 0, -0.002), '#c9503f', 'torso')
    k.add(wrap([[0.225, 0.134, 0.122], [0.25, 0.146, 0.13]], 0.01, 10), WOOD, 'torso')
    k.add(hair(() => 0.36, { side: -0.12, back: -0.6, puff: 1.06 }), l.hair, 'head')
    k.add(beard((x) => -0.5 + Math.abs(x) * 0.6, 0.1, 1.06), new THREE.Color(l.hair).lerp(new THREE.Color(l.skin), 0.3).getStyle(), 'head')
    brows(k, l.hair, 0.054, 0.22, 0.02)
    // 安全帽
    const y = HEAD.y + 0.092, hat = (g: THREE.BufferGeometry, c: string) => k.add(g.rotateX(-0.1).translate(0, y, -0.01), c, 'head')
    hat(loft([[0, 0.256, 0.262, 0, 0.02], [0.022, 0.256, 0.262, 0, 0.02], [0.03, 0.235, 0.225]], 12), l.accent)
    hat(loft([[0.02, 0.24, 0.228], [0.09, 0.225, 0.214], [0.15, 0.17, 0.162], [0.185, 0.08, 0.076]], 12), l.accent)
    for (const [x, c] of [[0, '#e7ae49'], [0.075, l.accent], [-0.075, l.accent]] as const)
      hat(ring(0.2 - Math.abs(x) * 0.35, x ? 0.012 : 0.02, 12, 4, Math.PI).rotateY(Math.PI / 2).scale(1, 0.93, 1.08).translate(x, 0.012, 0), c)
    return b
  },

  // 阿築：護目鏡、吊帶褲、亂翹的頭髮，背著一捲捲的圖
  goggles(k, l, base) {
    const top = new THREE.Color(l.accent).offsetHSL(-0.01, 0, -0.1).getStyle()
    const b: Build = { ...base, wide: 0.126, sleeve: top, cuff: l.accent, legs: l.body, shoes: WOOD, right: [0.1, -0.3, -1.15, 0.12], left: REST_L, prop: [1.18, -0.12], tempo: 1.15, swing: 1.1 }
    person(k, b)
    const shirt: Ring[] = [[0.21, 0.122, 0.112], [0.27, 0.142, 0.128], [0.38, 0.138, 0.122], [0.48, 0.132, 0.112], [0.55, 0.112, 0.094], [0.6, 0.065, 0.06]]
    k.add(loft([[0.21, 0.122, 0.112], [0.27, 0.142, 0.128], [0.37, 0.139, 0.123]], 10), l.body, 'torso')
    k.add(loft([[0.36, 0.137, 0.121], [0.48, 0.132, 0.112], [0.55, 0.112, 0.094], [0.6, 0.065, 0.06]], 10), top, 'torso')
    const row = (y: number): Ring => [y, ...girth(shirt, y)]
    k.add(wrap([row(0.36), row(0.42), row(0.49)], 0.012, 4, -0.68, 0.68), l.body, 'torso')
    for (const a of [0.56, -0.56, Math.PI - 0.4, Math.PI + 0.4]) k.add(wrap([row(0.36), row(0.48), row(0.55), [0.585, 0.082, 0.072]], 0.01, 1, a - 0.11, a + 0.11), l.body, 'torso')
    for (const a of [0.5, -0.5]) k.add(pin(ball(0.013, 0.013, 0.007), shirt, 0.475, a, 0.014), GOLD, 'torso')
    k.add(pin(box(0.09, 0.062, 0.012), shirt, 0.415, 0, 0.012), '#3d8290', 'torso')
    k.add(pin(box(0.012, 0.07, 0.01), shirt, 0.435, 0.12, 0.022), GOLD, 'torso')
    k.add(hair((x) => 0.38 - 0.2 * Math.abs(x) + 0.09 * Math.sin(x * 14), { side: -0.02, back: -0.66, puff: 1.1 }), l.hair, 'head')
    locks(k, l.hair, -0.115, [-1.1, -0.55, 0, 0.55, 1.1], 1, 0.55)
    for (const [x, y, z, rx, rz, s] of [[0.03, 0.225, -0.02, -0.25, -0.2, 1.15], [-0.07, 0.21, -0.03, -0.35, 0.45, 1], [0.11, 0.19, -0.05, -0.4, -0.7, 0.95], [0.02, 0.15, -0.15, -1.15, 0.1, 1.2], [-0.15, 0.13, -0.09, -0.7, 0.95, 1]])
      k.add(new THREE.ConeGeometry(0.06 * s, 0.15 * s, 5).rotateZ(rz).rotateX(rx).translate(x, HEAD.y + y, z), l.hair, 'head')
    brows(k, l.hair, 0.052, 0.02, 0.014)
    // 推到額頭上的護目鏡
    const gear = (g: THREE.BufferGeometry, c: string, glow = 0) => k.add(g.rotateX(-0.42).translate(0, HEAD.y + 0.085, 0.012), c, 'head', glow)
    gear(loft([[-0.018, 0.246, 0.232], [0.018, 0.246, 0.232]], 14), BOOT)
    for (const x of [1, -1]) {
      gear(rod(0.056, 0.062, 0.05, 10).rotateX(Math.PI / 2).rotateY(x * 0.36).translate(x * 0.076, 0.004, 0.225), GOLD)
      gear(rod(0.044, 0.044, 0.012, 10).rotateX(Math.PI / 2).rotateY(x * 0.36).translate(x * 0.084, 0.004, 0.249), '#bfe9ef', 0.35)
    }
    k.add(rod(0.007, 0.007, 0.16, 5).rotateX(1.35).translate(-0.262, HEAD.y + 0.02, 0.01), GOLD, 'head')
    // 背後的圖筒
    const tube = (g: THREE.BufferGeometry, c: string) => k.add(g.rotateZ(0.62).translate(0, 0.42, -0.165), c, 'torso')
    tube(rod(0.052, 0.052, 0.3, 8), WOOD)
    tube(rod(0.056, 0.056, 0.03, 8).translate(0, 0.13, 0), GOLD)
    tube(rod(0.026, 0.026, 0.14, 7).translate(0.012, 0.2, 0.01), CREAM)
    tube(rod(0.02, 0.02, 0.12, 7).translate(-0.022, 0.19, -0.012), '#4f8fc0')
    return b
  },

  // 阿海：白鬍子船長，雙排扣大衣，身上斜背一捆纜繩
  captain(k, l, base) {
    const b: Build = { ...base, wide: 0.156, sleeve: l.body, cuff: l.accent, legs: l.accent, shoes: INK, right: [-0.3, -0.3, -0.5, 0], left: [0.08, 0.62, -0.2, -1.45], prop: [0.1, 0], tempo: 0.86, swing: 1.05, lip: 0.04 }
    person(k, b)
    const coat: Ring[] = [[0.17, 0.172, 0.158], [0.27, 0.168, 0.155], [0.36, 0.17, 0.158], [0.46, 0.165, 0.142], [0.545, 0.135, 0.108], [0.6, 0.072, 0.068]]
    k.add(loft(coat, 11), l.body, hem)
    k.add(wrap([[0.168, 0.172, 0.158], [0.192, 0.172, 0.158]], 0.006, 11), GOLD, hem)
    k.add(wrap([[0.275, 0.168, 0.155], [0.305, 0.169, 0.156]], 0.007, 11), l.accent, 'torso')
    k.add(pin(box(0.04, 0.036, 0.012), coat, 0.29, 0, 0.01), GOLD, 'torso')
    for (const y of [0.225, 0.36, 0.43]) for (const a of [0.34, -0.34]) k.add(pin(ball(0.014, 0.014, 0.008), coat, y, a), GOLD, hem)
    for (const x of [1, -1]) k.add(loft([[0, 0.05, 0.05], [0.018, 0.046, 0.046]], 8).rotateZ(-x * 0.35).translate(x * 0.15, 0.555, 0), GOLD, 'torso')
    k.add(hair(() => 0.4, { side: -0.08, back: -0.66, puff: 1.08 }), l.hair, 'head')
    k.add(beard((x) => -0.4 + Math.abs(x) ** 1.5 * 0.75, 0.62, 1.11), l.hair, 'head')
    for (const x of [1, -1]) k.add(face(ball(0.05, 0.024, 0.022), x * 0.042, -0.068, 0.014, -x * 0.32), '#f4efe8', 'smile')
    brows(k, l.hair, 0.056, 0.1, 0.022)
    k.add(face(ball(0.031, 0.027, 0.026), 0, -0.04, 0.01), '#e08f73', 'head')
    // 船長帽
    const y = HEAD.y + 0.1, hat = (g: THREE.BufferGeometry, c: string) => k.add(g.rotateX(-0.13).rotateZ(0.06).translate(0, y, -0.01), c, 'head')
    hat(loft([[0, 0.226, 0.212], [0.075, 0.226, 0.212]], 12), l.accent)
    hat(loft([[0.07, 0.226, 0.212], [0.12, 0.285, 0.268], [0.15, 0.272, 0.255], [0.168, 0.12, 0.11]], 12), l.body)
    hat(wrap([[0.062, 0.228, 0.214], [0.08, 0.228, 0.214]], 0.005, 12), GOLD)
    hat(loft([[-0.012, 0.225, 0.3, 0, 0.012], [0.008, 0.222, 0.215, 0, 0.004]], 7, -0.95, 0.95), '#1d3a50')
    hat(loft([[-0.012, 0.222, 0.215, 0, 0.004], [-0.013, 0.225, 0.3, 0, 0.012]].reverse() as Ring[], 7, -0.95, 0.95), '#1d3a50')
    hat(star(0.042, 0.016).translate(0, 0.075, 0.235), GOLD)
    return b
  },

  none(k, l, base) {
    const b: Build = { ...base, wide: 0.122, sleeve: l.body, cuff: l.accent, legs: NAVY, shoes: BOOT, right: [0, -0.12, -0.18, 0], left: REST_L, prop: [0, 0], tempo: 1, swing: 1 }
    person(k, b)
    k.add(loft([[0.2, 0.135, 0.125], [0.3, 0.145, 0.13], [0.46, 0.132, 0.112], [0.55, 0.108, 0.092], [0.6, 0.065, 0.06]], 10), l.body, 'torso')
    k.add(hair((x) => 0.36 - 0.4 * Math.abs(x - 0.2)), l.hair, 'head')
    brows(k, l.hair)
    return b
  },
}

/** 道具都直立著做，原點在右手掌心 */
const props: Record<Look['prop'], (k: Kit, look: Look, w: number) => void> = {
  lantern(k, _l, w) {
    const put = (g: THREE.BufferGeometry, c: string, glow = 0) => k.add(g.translate(-w - 0.055, HAND, 0.01), c, 'prop', glow)
    put(ring(0.036, 0.007, 10, 4).translate(0, -0.03, 0), NAVY)
    put(new THREE.ConeGeometry(0.062, 0.045, 8).translate(0, -0.085, 0), NAVY)
    put(rod(0.043, 0.047, 0.085, 8).translate(0, -0.148, 0), GLASS, 1.2)
    for (let i = 0; i < 4; i++) put(rod(0.0055, 0.0055, 0.09, 4).translate(0.05, -0.148, 0).rotateY((i * Math.PI) / 2 + 0.78), NAVY)
    put(rod(0.054, 0.06, 0.022, 8).translate(0, -0.2, 0), NAVY)
  },
  wrench(k, _l, w) {
    const put = (g: THREE.BufferGeometry, c: string) => k.add(g.translate(-w - 0.055, HAND, 0.01), c, 'prop')
    put(box(0.042, 0.36, 0.024).translate(0, 0.13, 0), STEEL)
    put(box(0.05, 0.14, 0.032).translate(0, -0.03, 0), CORAL)
    put(ring(0.058, 0.021, 9, 5, TAU * 0.76).rotateZ(Math.PI / 2 + TAU * 0.12).translate(0, 0.365, 0), STEEL)
    put(rod(0.036, 0.036, 0.03, 8).rotateX(Math.PI / 2).translate(0, -0.11, 0), CORAL)
  },
  telescope(k, _l, w) {
    const put = (g: THREE.BufferGeometry, c: string, glow = 0) => k.add(g.translate(-w - 0.055, HAND, 0.01), c, 'prop', glow)
    put(rod(0.026, 0.024, 0.13, 8).translate(0, -0.05, 0), WOOD)
    put(rod(0.032, 0.03, 0.12, 8).translate(0, 0.065, 0), GOLD)
    put(rod(0.04, 0.038, 0.13, 8).translate(0, 0.18, 0), NAVY)
    put(rod(0.046, 0.046, 0.022, 8).translate(0, 0.25, 0), GOLD)
    put(rod(0.034, 0.034, 0.006, 8).translate(0, 0.264, 0), '#cfeef2', 0.4)
    put(rod(0.031, 0.031, 0.018, 8).translate(0, -0.12, 0), GOLD)
  },
  book(k, _l, w) {
    // 翻開的書，捧在胸前；掌心在書的右下角
    const put = (g: THREE.BufferGeometry, c: string) => k.add(g.rotateX(-0.35).translate(-w - 0.055 + 0.105, HAND + 0.03, 0.05), c, 'prop')
    for (const x of [1, -1]) {
      put(box(0.115, 0.15, 0.012).translate(x * 0.056, 0, 0).rotateY(x * 0.3), NAVY)
      put(box(0.102, 0.136, 0.018).translate(x * 0.052, 0, -0.012).rotateY(x * 0.3), CREAM)
      put(box(0.036, 0.046, 0.004).translate(x * 0.056, 0.01, 0.008).rotateY(x * 0.3), GOLD)
    }
    put(box(0.016, 0.152, 0.014).translate(0, 0, 0.002), '#1f4159')
  },
  flag(k, l, w) {
    const x = -w - 0.055
    k.bone('tail1', 'prop', x, HAND, 0.01)
    k.bone('tail2', 'tail1', x - 0.13, HAND, 0.01)
    k.bone('tail3', 'tail2', x - 0.24, HAND, 0.01)
    k.add(rod(0.0125, 0.0145, 1.12, 6).translate(x, HAND + 0.22, 0.01), WOOD, 'prop')
    k.add(ball(0.024).translate(x, HAND + 0.79, 0.01), l.accent, 'prop')
    const cloth: Bind = (px) => {
      const t = (x - px) / 0.33
      return t < 0.42 ? ['tail1', 'tail2', smooth(0.1, 0.42, t)] : ['tail2', 'tail3', smooth(0.45, 0.8, t)]
    }
    const v: number[] = []
    for (let i = 0; i < 6; i++) {
      const at = (j: number, up: number) => [x - 0.008 - (j / 6) * 0.33, HAND + 0.66 + up * 0.105 * (1 - j / 6) - j * 0.004, 0.01]
      const a = at(i, -1), b = at(i + 1, -1), c = at(i + 1, 1), d = at(i, 1)
      v.push(...a, ...c, ...b, ...a, ...d, ...c, ...a, ...b, ...c, ...a, ...c, ...d)
    }
    k.add(soup(v), l.accent, cloth)
  },
  rope(k, _l, w) {
    const put = (g: THREE.BufferGeometry, c: string) => k.add(g.translate(-w - 0.055, HAND, 0.01), c, 'prop')
    for (const [r, x, c, a] of [[0.1, -0.024, WOOD, 0.1], [0.108, 0, '#d3a27e', -0.08], [0.098, 0.024, WOOD, 0.04], [0.09, 0.004, '#b57f60', 0.2]] as const)
      put(ring(r, 0.0165, 14, 5).scale(0.86, 1.1, 1).rotateY(Math.PI / 2 + a).translate(x, -r * 0.98, 0), c)
    put(ring(0.036, 0.015, 9, 5).rotateX(Math.PI / 2).translate(0, -0.05, 0), '#d3a27e')
    put(loft([[-0.27, 0.012], [-0.24, 0.02], [-0.18, 0.015]].map(([y, r]) => [y, r, r, 0.012, 0.075] as Ring), 5), WOOD)
  },
  blueprint(k, _l, w) {
    const put = (g: THREE.BufferGeometry, c: string) => k.add(g.translate(-w - 0.055, HAND, 0.01), c, 'prop')
    put(rod(0.043, 0.043, 0.4, 9).translate(0, 0.04, 0), '#4f8fc0')
    put(rod(0.036, 0.036, 0.412, 9).translate(0, 0.04, 0), CREAM)
    for (const y of [-0.1, 0.18]) put(rod(0.0445, 0.0445, 0.008, 9).translate(0, y, 0), '#dff1fa')
    put(rod(0.047, 0.047, 0.026, 9).translate(0, 0.04, 0), CORAL)
  },
  none() {},
}

const AREA = new THREE.Box3(new THREE.Vector3(-0.34, 0, -0.3), new THREE.Vector3(0.34, 1.25, 0.34))

function animate(k: Kit, b: Build, scale: number, seed: number): Petter {
  const { root, pose, bones: B } = k.done(scale, AREA)
  const rand = rng(seed)
  const holds = b.holds ?? false
  let move = 0, pace = rand(), talk = 0, sit = 0, hang = 0, joy = 0
  let yaw = 0, pitch = 0, yawTo = 0, pitchTo = 0, glance = rand() * 2, blinkAt = rand() * 3, blink = 1
  let waveT = 9, hopT = 9
  let petting = false, pet = 0, petT = 0, poking = false
  let poker: THREE.Mesh | null = null
  const tip = new THREE.Vector3(), back2 = new THREE.Vector3()
  // 摸貓用的手臂：由手要到的位置反推手肘
  const restA = B.foreR.position.clone(), restF = B.prop.position.clone(), lenA = restA.length(), lenF = restF.length()
  restA.normalize()
  restF.normalize()
  const aim = new THREE.Vector3(), pole = new THREE.Vector3(), elbow = new THREE.Vector3()
  const upper = new THREE.Quaternion(), fore = new THREE.Quaternion(), back = new THREE.Quaternion(), into = new THREE.Matrix4()
  /** 手掌沿著貓背由前往後順過去，再抬起來回到前面 */
  const caress = () => {
    const u = (petT / 1.55) % 1, down = u < 0.66
    stroke.at = down ? smooth(0.02, 0.64, u) : 1 - smooth(0.7, 0.98, u)
    const high = down ? 0 : Math.sin(((u - 0.66) / 0.34) * Math.PI) * 0.085
    stroke.press = down ? 1 : Math.max(0, 1 - high * 40)
    aim.set((0.1 - 0.5 * stroke.at) * (CAT / SIZE), (stroke.lift + stroke.arch) / SIZE + 0.555 * (CAT / SIZE) + 0.034 + high, PET_GAP / SIZE)
    // 撥火：手往前一戳一收
    if (poking) aim.set(-0.05, 0.27 + 0.03 * Math.sin(petT * 5), 0.27 + 0.1 * Math.sin(petT * 7.5))
    B.hips.updateMatrix()
    B.torso.updateMatrix()
    aim.applyMatrix4(into.multiplyMatrices(B.hips.matrix, B.torso.matrix).invert()).sub(B.armR.position)
    const d = Math.min(aim.length(), lenA + lenF - 0.002)
    aim.normalize()
    const along = (lenA * lenA - lenF * lenF + d * d) / (2 * d)
    pole.set(-0.8, 0.35, -0.3).addScaledVector(aim, -(aim.x * -0.8 + aim.y * 0.35 + aim.z * -0.3)).normalize()
    elbow.copy(aim).multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, lenA * lenA - along * along)))
    aim.multiplyScalar(d).sub(elbow).normalize()
    upper.setFromUnitVectors(restA, elbow.normalize())
    fore.setFromUnitVectors(restF, aim).premultiply(back.copy(upper).invert())
    B.armR.quaternion.slerp(upper, pet)
    B.foreR.quaternion.slerp(fore, pet)
  }
  const last = new THREE.Quaternion(), turn = new THREE.Quaternion()
  const own = rand() * 20
  const ease = (dt: number, r: number) => 1 - Math.exp(-dt * r)
  const mix = THREE.MathUtils.lerp

  /**
   * 圍巾。每一節是臨界阻尼的彈簧，用精確解推進，快慢不受影格率影響。
   * 飄動的相位用累加的：若寫成 time * 頻率，速度一有變化相位就會亂跳，玩得越久抖得越厲害。
   */
  const spring = (i: number, to: number, w: number, dt: number) => {
    const e = Math.exp(-w * dt), d = cloth[i] - to, c = cloth[i + 1] + w * d
    cloth[i] = to + (d + c * dt) * e
    cloth[i + 1] = (cloth[i + 1] - w * c * dt) * e
  }
  const cloth = new Float64Array(12) // 三節的 [抬起, 速度, 側擺, 速度]
  let breeze = 0, host: THREE.Object3D | null = null
  const lastAt = new THREE.Vector3(), hung = new THREE.Quaternion(), bend = new THREE.Euler()
  const flutter = (dt: number, live: number, wind: number, gust: number, up: number) => {
    turn.copy(last).invert().multiply(root.quaternion)
    last.copy(root.quaternion)
    const angle = turn.y * Math.sign(turn.w || 1) * 2
    // 換場景、瞬間移動：不要把那一下當成真的甩動
    const jumped = root.parent !== host || root.position.distanceToSquared(lastAt) > 0.04
    host = root.parent
    lastAt.copy(root.position)
    const spin = jumped || dt <= 0 ? 0 : THREE.MathUtils.clamp(angle / dt, -5, 5)
    const lifted = 0.1 + 0.68 * wind + 0.36 * gust + hang * 0.9 - up * 1.6, aside = spin * 0.1
    if (jumped) for (let i = 0; i < 12; i += 4) { cloth[i] = lifted; cloth[i + 1] = cloth[i + 2] = cloth[i + 3] = 0 }
    // 後一節追前一節，所以會一節一節慢半拍
    spring(0, lifted, 9, dt); spring(4, cloth[0], 11, dt); spring(8, cloth[4], 10, dt)
    spring(2, aside, 7, dt); spring(6, cloth[2] * 1.7, 9, dt); spring(10, cloth[6] * 1.25, 8, dt)
    breeze = (breeze + dt * TAU * (0.42 + 0.5 * wind + 0.55 * gust + 0.25 * hang)) % (TAU * 10)
    const amp = (0.03 + 0.045 * wind + 0.05 * gust + 0.05 * hang) * live
    const x1 = cloth[0] + Math.sin(breeze) * amp, x2 = cloth[4] + Math.sin(breeze - 1.1) * amp * 1.9, x3 = cloth[8] + Math.sin(breeze - 2.2) * amp * 2.9
    const w = breeze * 0.7, z1 = cloth[2] + Math.sin(w) * amp * 0.6, z2 = cloth[6] + Math.sin(w - 1) * amp * 1.2, z3 = cloth[10] + Math.sin(w - 2) * amp * 1.8
    // 角度以腳下的地面為準：先抵消身體走路時的扭轉，圍巾才不會跟著肩膀左右甩
    hung.copy(B.hips.quaternion).multiply(B.torso.quaternion).invert()
    B.tail1.quaternion.setFromEuler(bend.set(x1, 0, z1)).premultiply(hung)
    B.tail2.rotation.set(x2 - x1, 0, z2 - z1)
    B.tail3.rotation.set(x3 - x2, 0, z3 - z2)
  }

  // ── 腳步 ──
  const THIGH = HIP - KNEE, SHIN = KNEE - 0.045, TOE = 0.09, SOLE = 0.045
  const joint = new THREE.Vector3(), tilt = new THREE.Quaternion()
  /**
   * 一隻腳。p 是步伐進度，0 到 duty 踩在地上：腳尖相對身體等速後退，剛好抵消前進，所以不會滑；
   * 之後離地往前擺。先決定腳要在哪，再反推大腿和小腿的角度。
   */
  const plant = (n: 'L' | 'R', p: number, duty: number, reach: number, front: number, kick: number, k: number) => {
    let toe: number, high = 0, heel: number
    if (p < duty) {
      const u = p / duty
      toe = front - reach * u
      heel = 0.95 * smooth(0.5, 1.05, u)
    } else {
      const u = (p - duty) / (1 - duty), pull = -Math.min(0.55, (reach * (1 - duty)) / duty), v = 1 - u
      // 三次曲線接上離地與著地時的速度
      toe = (1 + 2 * u) * v * v * (front - reach) + u * v * v * pull + u * u * (3 - 2 * u) * front - u * u * v * pull * 0.9
      high = Math.sin(Math.PI * u ** 0.85) * kick
      heel = 0.93 * smooth(0.75, 0, u) - 0.16 * smooth(0.55, 0.85, u) * smooth(1, 0.88, u)
      high += Math.max(0, -Math.sin(heel)) * 0.14 // 腳尖翹起時，腳跟不要插進地裡
    }
    const c = Math.cos(heel), i = Math.sin(heel), leg = B[`leg${n}`]
    joint.set(n === 'L' ? 0.068 : -0.068, high + SOLE * c + TOE * i, toe + SOLE * i - TOE * c)
    joint.sub(B.hips.position).applyQuaternion(tilt.copy(B.hips.quaternion).invert()).sub(leg.position)
    const d = Math.min(joint.length(), THIGH + SHIN - 0.0005), side = Math.atan2(joint.x, Math.hypot(joint.y, joint.z))
    const line = Math.atan2(joint.z, -joint.y), open = Math.acos(THREE.MathUtils.clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1))
    const upper = line + open, knee = Math.PI - Math.acos(THREE.MathUtils.clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1))
    const shin = B[`shin${n}`], foot = B[`foot${n}`]
    leg.rotation.x = mix(leg.rotation.x, -upper, k)
    leg.rotation.z = mix(leg.rotation.z, side, k)
    shin.rotation.x = mix(shin.rotation.x, knee, k)
    foot.rotation.x = mix(foot.rotation.x, heel - (knee - upper), k)
  }

  return {
    root,
    wave() { if (waveT > 1.6) waveT = 0 },
    hop() { if (hopT > 0.5) hopT = 0 },
    pet(on, poke = false) {
      if (on && !petting) petT = 0
      petting = on
      if (on) poking = poke
      if (on && poke && !poker) {
        // 火鉗：一根鐵棒，前端有個彎鉤，握把是木頭的
        const rod = new THREE.CylinderGeometry(0.02, 0.017, 0.72, 6).rotateX(Math.PI / 2).translate(0, 0, 0.3)
        const hook = new THREE.CylinderGeometry(0.016, 0.016, 0.1, 6).translate(0, 0.03, 0.62)
        const grip = new THREE.CylinderGeometry(0.028, 0.028, 0.15, 7).rotateX(Math.PI / 2)
        const dye = (g: THREE.BufferGeometry, hex: string) => { const c = new THREE.Color(hex), n = g.attributes.position.count; return g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3)) }
        poker = new THREE.Mesh(mergeGeometries([dye(rod, '#2a2733'), dye(hook, '#2a2733'), dye(grip, WOOD)]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, flatShading: true }))
        poker.castShadow = true
        root.add(poker)
      }
    },
    update(dt, time, s) {
      const live = s.calm ? 0.25 : 1
      pet += ((petting ? 1 : 0) - pet) * ease(dt, 6)
      if (pet < 0.002) pet = 0
      petT += dt * (s.calm ? 0.5 : 1)
      const t = time * b.tempo + own
      move += (s.speed - move) * ease(dt, 14)
      talk += ((s.talking ? 1 : 0) - talk) * ease(dt, 7)
      sit += ((s.sitting ? 1 : 0) - sit) * ease(dt, 6)
      hang += ((s.hanging ? 1 : 0) - hang) * ease(dt, 6)
      waveT += dt
      hopT += dt
      const go = smooth(0.003, 0.03, move) * (1 - sit) * (1 - hang), jog = smooth(0.08, 0.4, move) * go, run = smooth(0.5, 0.82, move) * go
      // 每秒走幾個身高、每秒幾步、一步踩多長，三者決定腳貼地的時間：貼地多久就後退多遠，才不會打滑
      const fast = Math.max(s.speed, 0.004) / scale
      const beat = 0.5 * Math.min(1, fast / 0.3) + 3.55 * (1 - Math.exp(-fast / 2.3))
      const reach = Math.min(0.2 + 0.09 * jog + 0.05 * run, (0.64 * fast) / beat), duty = (reach * beat) / fast
      pace = (pace + dt * beat) % 1
      // sn：左腳在前為正；cs：左腳正在往前擺為正
      const phase = pace * TAU + Math.PI / 2, sn = Math.sin(phase), cs = Math.cos(phase)
      /** 踩地時最低 -1，騰空時最高 1 */
      const beatUp = -Math.cos(2 * TAU * (pace - duty / 2))
      const wave = smooth(0, 0.22, waveT) * smooth(1.6, 1.3, waveT)
      const flap = Math.sin(waveT * 14)
      const breath = Math.sin(t * 1.9) * (1 - go)

      // 跳：先蹲，再彈起來
      let up = 0, squash = 0
      if (hopT < 0.62) {
        if (hopT < 0.1) squash = -hopT * 1.6
        else if (hopT < 0.48) {
          const u = (hopT - 0.1) / 0.38
          up = 4 * u * (1 - u) * 0.24 * live
          squash = 0.1 * (1 - u)
        } else squash = -0.16 * (1 - (hopT - 0.48) / 0.14)
      }
      B.hips.position.y = mix(mix(mix(HIP, 0.1, sit), 0.3, hang), 0.156, pet) + up + go * (-0.022 - 0.004 * jog + 0.006 * run + beatUp * (0.017 * jog + 0.019 * run - 0.005 * (1 - jog)))
      B.hips.scale.set(1 - squash * 0.5, 1 + squash, 1 - squash * 0.5)
      B.hips.rotation.y = -sn * (0.09 + 0.07 * run) * go
      B.hips.rotation.z = -Math.cos(TAU * (pace - duty / 2)) * (0.05 - 0.022 * jog) * go * b.swing + Math.sin(t * 0.7) * 0.018 * live * (1 - go)

      const talkNod = Math.sin(t * 3.1) * 0.03 * talk * live
      B.torso.rotation.set(0.03 * go + 0.08 * jog + 0.26 * run + talkNod - 0.05 * hang + 0.42 * pet, sn * (0.17 + 0.17 * run) * go + 0.36 * pet, -Math.sin(t * 0.7) * 0.012 * live)
      B.torso.scale.set(1 - breath * 0.006, 1 + breath * 0.014, 1 + breath * 0.008)

      // 腿
      const flex = hang > 0.01 ? Math.sin(t * 1.3) * 0.12 * hang : 0
      const thigh = -1.42 * sit - 1.15 * hang - 0.95 * pet, calf = 0.12 * sit + 1.0 * hang + 2.14 * pet
      B.legL.rotation.x = thigh + flex
      B.legR.rotation.x = thigh - flex
      B.shinL.rotation.x = calf + flex * 1.5
      B.shinR.rotation.x = calf - flex * 1.5
      B.legL.rotation.z = 0.14 * sit + 0.1 * pet
      B.legR.rotation.z = -0.14 * sit - 0.1 * pet
      B.footL.rotation.x = -(B.legL.rotation.x + B.shinL.rotation.x) * pet
      B.footR.rotation.x = -(B.legR.rotation.x + B.shinR.rotation.x) * pet
      if (go > 0.001) {
        const front = reach * 0.5 + 0.035 + 0.01 * run, kick = 0.035 + 0.03 * jog + 0.07 * run
        plant('L', pace, duty, reach, front, kick, go)
        plant('R', (pace + 0.5) % 1, duty, reach, front, kick, go)
      }

      // 手：平常姿勢、走路擺動、說話比劃、揮手，依序疊上去
      const swing = (0.34 + 0.16 * jog + 0.38 * run) * go * b.swing
      const keep = holds ? 0.22 : 1
      const loose = 1 - 0.75 * go
      const g = talk * (1 - wave) * live
      let lx = b.left[0] * loose + sn * swing, lz = mix(b.left[1], 0.16, go), lfx = b.left[2] - go * 0.15 - jog * 0.45 - run * 0.85 + sn * 0.25 * run, lfz = b.left[3] * loose
      lz += breath * 0.018
      lx = mix(lx, -0.42 + Math.sin(t * 2.2) * 0.22, g)
      lz = mix(lz, 0.3 + Math.sin(t * 1.6 + 1) * 0.14, g)
      lfx = mix(lfx, -1.15 + Math.sin(t * 3.3) * 0.38, g)
      lfz = mix(lfz, 0.1, g)
      const rest = Math.max(sit, 0) * (1 - wave)
      lx = mix(lx, -0.45, rest); lfx = mix(lfx, -0.5, rest)
      lx = mix(lx, -0.85, pet); lz = mix(lz, 0.05, pet); lfx = mix(lfx, -0.75, pet); lfz = mix(lfz, -0.35, pet) // 左手擱在膝上
      lx = mix(lx, -0.12, wave); lz = mix(lz, 2.42, wave); lfx = mix(lfx, -0.1, wave); lfz = mix(lfz, 0.25 + flap * 0.42, wave)
      // 跳起來時雙手張開
      lz += up * 5.5 * (1 - wave)
      B.armL.rotation.set(mix(lx, 0, hang), 0, mix(lz, 2.32, hang))
      B.foreL.rotation.set(mix(lfx, 0, hang), 0, mix(lfz, 0.42, hang))
      const rx = mix(b.right[0] - sn * swing * keep, -0.45, holds ? 0 : sit) + Math.sin(t * 2.7) * 0.04 * g
      const rz = b.right[1] - breath * 0.018 - up * (holds ? 1.2 : 5.5)
      const rfx = mix(b.right[2] - (holds ? 0 : go * 0.15 + jog * 0.45 + run * 0.85 + sn * 0.25 * run), -0.5, holds ? 0 : sit)
      B.armR.rotation.set(mix(rx, 0, hang), 0, mix(rz, -2.32, hang))
      B.foreR.rotation.set(mix(rfx, 0, hang), 0, mix(b.right[3], -0.42, hang))
      if (pet) caress()
      B.prop.rotation.x = b.prop[0] - rx - rfx + sn * 0.12 * go + Math.sin(t * 1.4) * 0.03 * live
      B.prop.rotation.z = b.prop[1] - rz + cs * 0.06 * go

      // 頭：看著人，或自己東張西望
      glance -= dt
      if (glance < 0) {
        glance = 1.6 + rand() * 3.4
        const still = rand() < 0.35 || s.calm
        yawTo = still ? 0 : (rand() - 0.5) * 1.3
        pitchTo = still ? 0 : (rand() - 0.6) * 0.3
      }
      const seen = s.gaze !== undefined && s.gaze !== null
      const wantYaw = seen ? THREE.MathUtils.clamp(s.gaze as number, -0.95, 0.95) : yawTo * (1 - go * 0.8)
      yaw += (wantYaw - yaw) * ease(dt, 5)
      pitch += ((seen || talk > 0.5 ? 0 : pitchTo * (1 - go)) - pitch) * ease(dt, 4)
      yaw = mix(yaw, -0.06 - 0.12 * stroke.at, pet * 0.2)
      B.head.rotation.set(pitch - 0.06 * jog - 0.2 * run + 0.22 * pet + Math.sin(t * 4.3) * 0.045 * talk * live, yaw - sn * (0.08 + 0.1 * run) * go, Math.sin(t * 0.9) * 0.025 * live + wave * 0.13 - pet * 0.1 + Math.sin(t * 2.1) * 0.04 * talk * live)
      B.head.position.y = 0.285 + breath * 0.004 - up * 0.04

      // 眼睛和嘴巴
      blinkAt -= dt
      if (blinkAt < 0) blinkAt = rand() < 0.2 ? 0.22 : 1.8 + rand() * 3.6
      blink = blinkAt < 0.13 ? Math.abs(blinkAt - 0.065) / 0.065 : 1
      joy += ((waveT < 1.45 || (hopT > 0.08 && hopT < 0.75) ? 1 : 0) - joy) * ease(dt, 20)
      B.eyes.scale.set(1, Math.max(0.001, Math.max(0.09, blink) * (1 - joy)), joy > 0.95 ? 0.001 : 1)
      B.eyes.position.x = yaw * 0.012
      B.eyes.position.y = 0.188 - 0.012 * pet
      B.joy.scale.setScalar(Math.max(0.001, joy))
      const said = Math.max(0, Math.sin(time * 12.5 + own) * 0.55 + Math.sin(time * 7.7) * 0.45) * smooth(-0.95, -0.5, Math.sin(time * 1.35 + own))
      const open = Math.max(said * talk, joy * 0.75, pet * 0.45)
      B.mouth.scale.set(0.75 + open * 0.3, Math.max(0.001, open), open < 0.06 ? 0.001 : 1)
      B.smile.position.y = 0.112 + open * 0.012
      B.smile.scale.set(1 + joy * 0.1, 1, 1)
      B.brow.position.y = 0.26 + open * 0.008 + joy * 0.012 + Math.max(0, Math.sin(t * 1.7)) * 0.008 * talk

      // 衣襬和帽尖慢半拍
      B.skirt.rotation.set(0.04 * jog + 0.14 * run + beatUp * 0.03 * jog, -sn * 0.1 * go, Math.sin(t * 0.7 - 0.6) * 0.02 * live - cs * 0.05 * go)
      B.tip.rotation.set(-0.1 * jog - 0.16 * run - Math.cos(2 * TAU * (pace - duty / 2) - 1.1) * (0.05 * jog + 0.06 * run) - up * 0.6, 0, Math.sin(t * 1.3) * 0.06 * live + cs * 0.12 * go)

      // 背包比身體慢一拍，跑起來會顛
      if (B.pack) {
        const late = -Math.cos(2 * TAU * (pace - duty / 2) - 1.3)
        B.pack.position.y = 0.25 - late * (0.006 * jog + 0.013 * run) - up * 0.08
        B.pack.rotation.x = -late * (0.02 * jog + 0.05 * run) - 0.05 * run
        B.pack.rotation.z = -sn * 0.03 * jog
      }
      // 圍巾：跑得越快飄得越高，轉彎會甩到外側
      if (b.tail === 'flag') {
        const wind = 0.6 + 0.4 * Math.sin(t * 0.5)
        B.tail1.rotation.y = (Math.sin(t * 2.6) * 0.22 * wind + 0.15) * live - run * 0.5
        B.tail2.rotation.y = Math.sin(t * 2.6 - 1.1) * 0.38 * wind * live
        B.tail3.rotation.y = Math.sin(t * 2.6 - 2.2) * 0.5 * wind * live
      } else if (b.tail) flutter(dt, live, smooth(0.08, 0.4, move), smooth(0.5, 0.82, move), up) // 坐船也有風，所以只看速度
      pose()
      if (poker) {
        poker.visible = poking && pet > 0.05
        if (poker.visible) {
          B.prop.updateWorldMatrix(true, false)
          tip.setFromMatrixPosition(B.prop.matrixWorld)
          poker.position.copy(tip).multiplyScalar(SIZE)
          poker.quaternion.setFromUnitVectors(back2.set(0, 0, 1), tip.set(0.02 - tip.x, 0.13 - tip.y, 1.02 - tip.z).normalize())
          poker.scale.setScalar(SIZE * pet)
        }
      }
    },
  }
}
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)

/** 居民。原點在腳底，面向 +z，身高約 0.13 × look.height */
export function createResident(look: Look): Character {
  const seed = hash(look.body + look.hat + look.prop)
  const k = new Kit(seed)
  const b = outfits[look.hat](k, look, { skin: look.skin, hair: look.hair })
  props[look.prop](k, look, b.wide)
  b.holds = look.prop !== 'none'
  return animate(k, b, SIZE * look.height, seed)
}

/** 旅人：黃外套、珊瑚色圍巾、背著行囊。多半從背後看，所以背面也要好看 */
export function createTraveller(): Petter {
  const k = new Kit(41)
  const hairColor = '#5a3d36'
  const b: Build = { skin: '#f3c9a5', hair: hairColor, wide: 0.118, sleeve: GOLD, cuff: '#e3a844', legs: NAVY, shoes: '#8a5a4a', right: [0, -0.12, -0.18, 0], left: REST_L, prop: [0, 0], tempo: 1.1, swing: 1.15, tail: 'scarf' }
  person(k, b)
  const coat: Ring[] = [[0.17, 0.168, 0.152], [0.26, 0.15, 0.136], [0.36, 0.134, 0.12], [0.47, 0.126, 0.108], [0.55, 0.106, 0.09], [0.6, 0.065, 0.06]]
  k.add(loft(coat, 11), GOLD, hem)
  k.add(wrap([[0.168, 0.168, 0.152], [0.19, 0.165, 0.149]], 0.005, 11), '#e3a844', hem)
  for (const y of [0.27, 0.36, 0.45]) k.add(pin(ball(0.013, 0.013, 0.008), coat, y, 0), CREAM, hem)
  for (const a of [0.7, -0.7]) k.add(pin(box(0.075, 0.05, 0.012), coat, 0.27, a, 0.002), '#e8ad47', hem)
  k.add(hair((x) => 0.3 - 0.42 * Math.abs(x - 0.4) + 0.05 * Math.sin(x * 11), { side: 0, back: -0.7, puff: 1.11 }), hairColor, 'head')
  locks(k, hairColor, -0.125, [-1.35, -0.8, -0.27, 0.27, 0.8, 1.35], 1.05)
  // 頭頂翹起來的一撮
  for (const [x, z, rx, rz, s] of [[0.015, -0.05, -0.5, -0.35, 1.25], [-0.035, -0.075, -0.8, 0.5, 1], [0.06, -0.09, -0.95, -0.9, 0.9]])
    k.add(new THREE.ConeGeometry(0.05 * s, 0.17 * s, 5).scale(1, 1, 0.6).translate(0, 0.05 * s, 0).rotateZ(rz).rotateX(rx).translate(x, HEAD.y + 0.2, z), hairColor, 'tip')
  brows(k, hairColor, 0.062, 0.08)

  // 背包：毯子捲、口袋、一只小杯子。掛在肩膀的高度，自己會晃
  k.bone('pack', 'torso', 0, 0.55, -0.11)
  const pack = (g: THREE.BufferGeometry, c: string, glow = 0) => k.add(g.scale(1.14, 1.08, 1.12).translate(0, 0.39, -0.172), c, 'pack', glow)
  pack(loft([[-0.12, 0.092, 0.05], [-0.09, 0.112, 0.066], [0.04, 0.108, 0.064], [0.1, 0.085, 0.05]], 9), NAVY)
  pack(loft([[0.035, 0.114, 0.071], [0.085, 0.1, 0.06], [0.112, 0.07, 0.04]], 9), '#376a8c')
  pack(box(0.11, 0.075, 0.03).translate(0, -0.055, -0.062), '#376a8c')
  pack(ball(0.012).translate(0, -0.03, -0.08), GOLD)
  pack(rod(0.042, 0.042, 0.25, 9).rotateZ(Math.PI / 2).translate(0, 0.142, 0.002), MINT)
  for (const x of [1, -1]) {
    pack(rod(0.045, 0.045, 0.018, 9).rotateZ(Math.PI / 2).translate(x * 0.07, 0.142, 0.002), WOOD)
    pack(rod(0.026, 0.026, 0.254, 7).rotateZ(Math.PI / 2).translate(0, 0.142, 0.002), CREAM)
    k.add(wrap([[0.33, ...girth(coat, 0.33)], [0.45, ...girth(coat, 0.45)], [0.55, 0.106, 0.09], [0.58, 0.085, 0.076]], 0.008, 1, x * 0.72 - 0.13, x * 0.72 + 0.13), WOOD, 'torso')
  }
  pack(rod(0.026, 0.021, 0.042, 7).translate(-0.128, -0.05, 0), CREAM)

  // 圍巾：脖子一圈，後面長長一條分成三段
  k.add(wrap([[0.53, 0.108, 0.098], [0.57, 0.122, 0.112], [0.615, 0.092, 0.09]], 0.014, 9), CORAL, 'torso')
  k.add(ball(0.036, 0.034, 0.03).translate(0.055, 0.572, -0.118), CORAL, 'torso')
  k.bone('tail1', 'torso', 0.055, 0.575, -0.14)
  k.bone('tail2', 'tail1', 0.055, 0.465, -0.14)
  k.bone('tail3', 'tail2', 0.055, 0.355, -0.14)
  const ribbon: Bind = (_x, y) => (y > 0.45 ? ['tail2', 'tail1', smooth(0.42, 0.52, y)] : ['tail3', 'tail2', smooth(0.31, 0.41, y)])
  const strip = (x: number, len: number, wide: number, c: string, z: number) => {
    const rows: Ring[] = []
    for (let i = 0; i <= 7; i++) rows.unshift([0.585 - (len * i) / 7, wide * (0.62 + 0.38 * Math.min(1, i / 3)), 0.0085, x + i * 0.003, z])
    k.add(loft(rows, 4, Math.PI / 4, Math.PI / 4 + TAU), c, ribbon)
    k.add(loft([[0.585 - len - 0.004, wide * 1.42, 0.0125, x + 0.021, z], [0.585 - len + 0.03, wide * 1.4, 0.0125, x + 0.02, z]], 4, Math.PI / 4, Math.PI / 4 + TAU), CREAM, ribbon)
  }
  strip(0.06, 0.36, 0.05, CORAL, -0.255)
  strip(-0.01, 0.25, 0.042, '#dd6350', -0.245)
  return animate(k, b, SIZE, 41)
}

// ---------------------------------------------------------------- 貓

const CAT_AREA = new THREE.Box3(new THREE.Vector3(-0.6, 0, -0.95), new THREE.Vector3(0.6, 1.3, 0.95))

/** 三花貓，高約 0.05 */
export function createCat(): Petter {
  const k = new Kit(9)
  const fur = '#fff3e4', patch = '#e98a5b', dark = '#6a5566'
  k.bone('body', null, 0, 0.36, -0.3)
  k.bone('head', 'body', 0, 0.52, 0.26)
  k.bone('eyes', 'head', 0, 0.665, 0.6)
  k.bone('joy', 'head', 0, 0.665, 0.6)
  k.bone('mouth', 'head', 0, 0.565, 0.64)
  k.bone('earL', 'head', 0.17, 0.84, 0.4)
  k.bone('earR', 'head', -0.17, 0.84, 0.4)
  for (const [n, x, z] of [['fl', 0.11, 0.16], ['fr', -0.11, 0.16], ['bl', 0.115, -0.3], ['br', -0.115, -0.3]] as const) k.bone(n, 'body', x, 0.3, z)
  k.bone('tail1', 'body', 0, 0.44, -0.46)
  k.bone('tail2', 'tail1', 0, 0.62, -0.56)
  k.bone('tail3', 'tail2', 0, 0.82, -0.58)

  // 身體沿著 z 長，做好直立的再放倒
  const trunk = (g: THREE.BufferGeometry, c: string) => k.add(g.rotateX(Math.PI / 2).translate(0, 0.38, -0.08), c, 'body')
  trunk(loft([[-0.42, 0.09, 0.09], [-0.36, 0.17, 0.165], [-0.2, 0.2, 0.19], [0.05, 0.19, 0.175], [0.25, 0.175, 0.17], [0.34, 0.1, 0.11]], 9), fur)
  trunk(loft([[-0.34, 0.176, 0.172], [-0.2, 0.208, 0.197], [-0.06, 0.2, 0.188]], 5, Math.PI - 1.2, Math.PI + 0.7), patch)
  trunk(loft([[0.02, 0.198, 0.184], [0.12, 0.19, 0.18], [0.2, 0.186, 0.178]], 4, Math.PI - 0.5, Math.PI + 1.3), dark)
  const H = { x: 0.31, y: 0.255, z: 0.25, cy: 0.66, cz: 0.4 }
  k.add(warp(new THREE.IcosahedronGeometry(1, 3), (v) => { v.set(v.x * H.x * (1 + 0.07 * smooth(0.2, -0.5, v.y)), v.y * H.y + H.cy, v.z * H.z + H.cz) }), fur, 'head')
  // 頭上的花斑：和頭同形狀，只浮出左右兩塊
  for (const [s, c] of [[1, patch], [-1, dark]] as const)
    k.add(warp(new THREE.IcosahedronGeometry(1, 3), (v) => {
      const on = smooth(-0.14, 0.12, Math.min(v.x * s - 0.12, v.y - 0.22 + v.z * 0.12))
      v.multiplyScalar(THREE.MathUtils.lerp(0.86, 1.03, on))
      v.set(v.x * H.x, v.y * H.y + H.cy, v.z * H.z + H.cz)
    }), c, 'head')
  const on = (g: THREE.BufferGeometry, x: number, y: number, lift: number) => {
    const z = H.z * Math.sqrt(Math.max(0, 1 - (x / H.x) ** 2 - (y / H.y) ** 2))
    return g.rotateY(x * 2.4).translate(x, H.cy + y, H.cz + z + lift)
  }
  for (const x of [1, -1]) {
    k.add(new THREE.ConeGeometry(0.1, 0.2, 4).rotateY(0.6).scale(1, 1, 0.6).rotateZ(-x * 0.24).translate(x * 0.18, 0.915, 0.38), x > 0 ? patch : dark, x > 0 ? 'earL' : 'earR')
    k.add(new THREE.ConeGeometry(0.056, 0.12, 3).scale(1, 1, 0.4).rotateZ(-x * 0.24).translate(x * 0.176, 0.9, 0.43), '#f6b3a4', x > 0 ? 'earL' : 'earR')
    k.add(on(ball(0.042, 0.056, 0.022), x * 0.125, 0.005, 0.004), INK, 'eyes')
    k.add(on(ball(0.014, 0.014, 0.008), x * 0.125 - 0.012, 0.03, 0.026), '#ffffff', 'eyes', 0.8)
    k.add(on(ring(0.042, 0.013, 6, 4, Math.PI), x * 0.125, -0.012, 0.012), INK, 'joy')
    k.add(on(ball(0.045, 0.03, 0.01), x * 0.2, -0.07, 0.004), '#f6b3a4', 'head')
    k.add(on(ring(0.024, 0.008, 5, 4, Math.PI).rotateZ(Math.PI), x * 0.024, -0.082, 0.012), dark, 'head')
  }
  k.add(on(ball(0.022, 0.016, 0.014), 0, -0.055, 0.008), '#e8796b', 'head')
  k.add(on(ball(0.022, 0.03, 0.012), 0, -0.115, 0.004), '#a8434a', 'mouth')
  for (const n of ['fl', 'fr', 'bl', 'br']) {
    const x = n[1] === 'l' ? 0.11 : -0.11, z = n[0] === 'f' ? 0.17 : -0.3
    k.add(loft([[0.04, 0.05, 0.05, x, z], [0.18, 0.052, 0.055, x, z], [0.33, 0.07, 0.08, x, z]], 6), n === 'br' ? patch : fur, n)
    k.add(warp(ball(0.062, 0.05, 0.08), (v) => { v.y = Math.max(0, v.y + 0.038); v.x += x; v.z += z + 0.022 }), fur, n)
  }
  const tail: Bind = (_x, y) => (y < 0.66 ? ['tail1', 'tail2', smooth(0.54, 0.66, y)] : ['tail2', 'tail3', smooth(0.74, 0.88, y)])
  k.add(loft([[0.4, 0.045, 0.045, 0, -0.44], [0.52, 0.048, 0.048, 0, -0.51], [0.62, 0.048, 0.048, 0, -0.55], [0.74, 0.048, 0.048, 0, -0.57], [0.84, 0.047, 0.047, 0, -0.575]], 6), patch, tail)
  k.add(loft([[0.84, 0.047, 0.047, 0, -0.575], [0.94, 0.044, 0.044, 0, -0.57], [1.0, 0.018, 0.018, 0, -0.56]], 6), dark, 'tail3')
  // 小鈴鐺項圈
  k.add(ring(0.15, 0.022, 11, 5).rotateX(1.05).translate(0, 0.5, 0.27), CORAL, 'body')
  k.add(ball(0.034).translate(0, 0.42, 0.4), GOLD, 'body')

  const { root, pose, bones: B } = k.done(CAT, CAT_AREA)
  const rand = rng(77)
  let move = 0, phase = 0, sit = 0, joy = 0, hopT = 9, waveT = 9, blinkAt = 2, glance = 1, yaw = 0, yawTo = 0, flick = 3, wag = 0
  let petted = false, pet = 0
  const ease = (dt: number, r: number) => 1 - Math.exp(-dt * r)
  return {
    root,
    wave() { waveT = 0 },
    hop() { if (hopT > 0.5) hopT = 0 },
    pet(on) { petted = on },
    update(dt, time, s) {
      const live = s.calm ? 0.3 : 1
      pet += ((petted ? 1 : 0) - pet) * ease(dt, 5)
      if (pet < 0.002) pet = 0
      move += (s.speed - move) * ease(dt, 10)
      sit += ((s.sitting && !petted && move < 0.02 ? 1 : 0) - sit) * ease(dt, 5)
      hopT += dt
      waveT += dt
      const go = smooth(0.004, 0.05, move), run = smooth(0.12, 0.45, move)
      phase = (phase + dt * TAU * 4.6 * (1 - Math.exp(-move / 0.17))) % TAU
      const sn = Math.sin(phase), cs = Math.cos(phase)
      let up = 0, tilt = 0
      if (hopT < 0.55) {
        const u = hopT / 0.55
        up = 4 * u * (1 - u) * 0.85 * live
        tilt = Math.cos(u * Math.PI) * -0.45 * live
      }
      // 背迎著手弓起來：手在前面時抬肩，滑到後面時翹屁股
      const lean = pet * (stroke.at * 0.26 - 0.1), rise = pet * (0.02 + stroke.press * 0.012) + Math.sin(time * 60) * 0.0025 * pet * live
      stroke.arch = (rise - (0.4 - 0.5 * stroke.at) * Math.sin(lean)) * CAT
      B.body.position.y = 0.36 + up + rise - sit * 0.17 + Math.abs(sn) * go * (0.02 + 0.06 * run)
      B.body.rotation.set(tilt + lean - sit * 0.52 + cs * 0.1 * run, sn * 0.05 * go, sn * 0.04 * go)
      const a = go * (0.5 + 0.5 * run), fold = up > 0.05 ? 0.5 : 0
      // 對角的腳一起動
      B.fl.rotation.x = -sn * a + sit * 0.52 - fold - lean
      B.br.rotation.x = -sn * a - sit * 0.95 + fold - lean
      B.fr.rotation.x = sn * a + sit * 0.52 - fold - lean
      B.bl.rotation.x = sn * a - sit * 0.95 + fold - lean

      glance -= dt
      if (glance < 0) { glance = 1.2 + rand() * 3; yawTo = s.calm ? 0 : (rand() - 0.5) * 1.5 }
      const want = s.gaze !== undefined && s.gaze !== null ? THREE.MathUtils.clamp(s.gaze, -1, 1) : yawTo * (1 - go)
      yaw += (want - yaw) * ease(dt, 6)
      const purr = waveT < 1.2 ? Math.sin(waveT * 9) * 0.16 * smooth(1.2, 0.8, waveT) : 0
      yaw *= 1 - pet * 0.2
      B.head.rotation.set(sit * 0.5 - tilt * 0.6 - cs * 0.04 * go - lean - pet * (0.2 + 0.1 * Math.sin(time * 1.6)), yaw + pet * 0.16, Math.sin(time * 0.8) * 0.05 * live + purr - pet * (0.14 + 0.08 * Math.sin(time * 1.1)))
      flick -= dt
      if (flick < 0) flick = 1.5 + rand() * 4
      const twitch = flick < 0.2 ? Math.sin((flick / 0.2) * TAU) * 0.35 : 0
      B.earL.rotation.z = twitch
      B.earR.rotation.z = flick > 1 && flick < 1.15 ? -0.3 : 0
      blinkAt -= dt
      if (blinkAt < 0) blinkAt = 2 + rand() * 4
      joy += ((hopT < 0.7 || waveT < 1.2 || petted ? 1 : 0) - joy) * ease(dt, 18)
      B.eyes.scale.set(1, Math.max(0.001, (blinkAt < 0.16 ? 0.1 : 1) * (1 - joy)), joy > 0.95 ? 0.001 : 1)
      B.joy.scale.setScalar(Math.max(0.001, joy))
      B.mouth.scale.setScalar(Math.max(0.001, joy * (1 - pet)))
      // 一格一格累加：直接用時間乘速度，速度一變尾巴就會跳
      wag = (wag + dt * (1.5 + 2.5 * run)) % TAU
      const w = wag, curl = 0.16 + 0.12 * live
      B.tail1.rotation.set(-0.25 * run - sit * 0.5 + 0.1 - lean + pet * 0.12, 0, Math.sin(w) * curl * (1 - pet * 0.6))
      B.tail2.rotation.set(0.1 + sit * 0.3, 0, Math.sin(w - 0.9) * curl * 1.4)
      B.tail3.rotation.set(0.35 + pet * (0.5 + 0.25 * Math.sin(time * 2.3)), 0, Math.sin(w - 1.8) * curl * 1.8)
      pose()
    },
  }
}

// ---------------------------------------------------------------- 天燈

/** 降落用的天燈，底下掛著鞦韆。原點在旅人腳底，旅人要傳 hanging: true */
export function createBalloon(): { root: THREE.Group; update(dt: number, time: number): void } {
  const k = new Kit(63)
  k.bone('sway', null, 0, 3.1, 0)
  k.bone('lamp', 'sway', 0, 1.62, 0)
  const rows: Ring[] = [[1.5, 0.5], [1.75, 0.66], [2.1, 0.84], [2.45, 0.93], [2.75, 0.9], [2.98, 0.72], [3.12, 0.42], [3.17, 0.05]]
  const n = 12
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU
    const c = i % 2 ? CREAM : CORAL
    for (let j = 0; j < rows.length - 1; j++) k.add(loft([rows[j], rows[j + 1]], 1, a0, a1), c, 'lamp', Math.max(0.06, 0.55 - j * 0.12))
    // 裡面也要看得到
    k.add(loft(rows.slice(0, 5).map(([y, r]) => [y, r * 0.985] as Ring), 1, a0, a1).scale(-1, 1, 1), '#ffd58a', 'lamp', 0.7)
  }
  k.add(ring(0.505, 0.026, 18, 5).rotateX(Math.PI / 2).translate(0, 1.5, 0), WOOD, 'lamp')
  for (let i = 0; i < 6; i++) k.add(pin(star(0.085, 0.02), rows.map(([y, r]) => [y, r, r] as Ring), 2.45, ((i + 0.5) / 6) * TAU + 0.26, -0.022), GOLD, 'lamp', 0.5)
  // 紙燈下緣的一圈小旗
  for (let i = 0; i < 24; i++) k.add(new THREE.ConeGeometry(0.06, 0.11, 4).scale(1, 1, 0.12).rotateX(Math.PI).translate(0, 1.44, 0.512).rotateY((i / 24) * TAU), i % 2 ? GOLD : CREAM, 'lamp', 0.3)
  // 火苗
  k.add(rod(0.012, 0.012, 1, 4).rotateZ(Math.PI / 2).translate(0, 1.5, 0), WOOD, 'lamp')
  k.add(rod(0.1, 0.07, 0.07, 8).translate(0, 1.53, 0), NAVY, 'lamp')
  k.bone('fire', 'lamp', 0, 1.56, 0)
  k.add(loft([[1.56, 0.05], [1.62, 0.085], [1.72, 0.05], [1.82, 0.006]], 6), GOLD, 'fire', 2.4)
  // 繩子與鞦韆板
  const X = 0.275
  for (const x of [1, -1]) {
    for (const z of [1, -1]) k.add(loft([[1.12, 0.01, 0.01, x * X, 0], [1.5, 0.01, 0.01, x * 0.37, z * 0.34]], 4), '#8a6a63', 'sway')
    k.add(rod(0.011, 0.011, 0.92, 5).translate(x * X, 0.66, 0), '#8a6a63', 'sway')
    k.add(ball(0.026).translate(x * X, 1.12, 0), GOLD, 'sway')
    k.add(ball(0.022).translate(x * X, 0.2, 0), GOLD, 'sway')
  }
  k.add(box(0.6, 0.032, 0.17).translate(0, 0.225, 0.02), WOOD, 'sway')
  const { root, pose, bones: B } = k.done(SIZE, new THREE.Box3(new THREE.Vector3(-0.95, 0, -0.95), new THREE.Vector3(0.95, 3.2, 0.95)))
  return {
    root,
    update(_dt, time) {
      B.lamp.rotation.set(Math.sin(time * 0.9) * 0.035, Math.sin(time * 0.3) * 0.25, Math.sin(time * 1.15 + 1) * 0.045)
      const f = 1 + Math.sin(time * 17) * 0.12 + Math.sin(time * 29) * 0.08
      B.fire.scale.set(1 / Math.sqrt(f), f, 1 / Math.sqrt(f))
      pose()
    },
  }
}
