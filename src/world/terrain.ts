import * as THREE from 'three'
import { SimplexNoise } from 'three/examples/jsm/math/SimplexNoise.js'

/** 星球半徑與海面半徑。所有尺寸都以星球座標為準，不含畫面縮放 */
export const R = 3
export const SEA = R * 0.998

export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const simplex = new SimplexNoise({ random: rng(7) })
export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const deg = Math.PI / 180
export const at = (lat: number, lon: number) =>
  new THREE.Vector3(Math.cos(lat * deg) * Math.sin(lon * deg), Math.sin(lat * deg), Math.cos(lat * deg) * Math.cos(lon * deg))

/** 地標的位置。整平地面後才蓋東西，height 是整平後的高度（負值是海）。porch 讓門前（南面）平得更遠，石階才踩得到地 */
export const sites = {
  home: { dir: at(24, 0), radius: 0.3, height: 0.2 },
  about: { dir: at(16, 74), radius: 0.32, height: 0.16 },
  project: { dir: at(20, 148), radius: 0.36, height: 0.22, porch: 0.26 },
  slotA: { dir: at(20, 124), radius: 0.26, height: 0.12 },
  slotB: { dir: at(20, 172), radius: 0.26, height: 0.12 },
  blog: { dir: at(22, 236), radius: 0.32, height: 0.16 },
  contact: { dir: at(14, 322), radius: 0.6, height: -0.5 },
}
export type SiteKey = keyof typeof sites
export type Site = (typeof sites)[SiteKey]
/**
 * 專案的空地：緯度、經度，以及從門前接回小路的路線。
 * 順序就是分配的順序，只能往後加，不能調換，舊專案才會一直待在同一個地方。
 */
const lots: [lat: number, lon: number, trail?: [number, number][]][] = [
  [20, 124],
  [20, 172],
  [20, 200.1],
  [40, 78.3, [[28.7, 78.3], [27.1, 83], [10.6, 93.1], [7.2, 91.6]]],
  [18, 44.2],
  [-2, 160.1, [[-13.3, 160.1], [-18.2, 158.9], [-21.1, 164.1], [-22.8, 170.6], [-19.4, 177.3], [3.4, 174.2], [7.8, 176.9]]],
  [-4, 186.5, [[-15.3, 186.5], [-24.2, 189.8], [-27.5, 179.8], [-22.5, 171.6]]],
  [38, 258.9, [[26.7, 258.9], [25.3, 253], [10.7, 241.7], [9.3, 233.6], [14.5, 227.1]]],
  [64, 82.1, [[52.7, 82.1], [50.8, 90], [38.8, 95.8], [27.1, 83]]],
  [50, 155.6, [[38.7, 155.6], [29.5, 132.8], [34, 122.5], [33, 102.7], [36.9, 93.9]]],
  [-4, 90.2, [[-15.3, 90.2], [-15.9, 83.6], [-13.4, 82.1], [0.2, 75.5], [4.8, 77.9]]],
  [-14, 14.4, [[-25.3, 14.4], [-24.6, 25.6], [-29.2, 37.4], [-26.2, 43.9], [-11.4, 61.8], [-0.6, 58.3], [3.8, 60]]],
  [-60, 128, [[-71.3, 128], [-67, 153.8], [-55.6, 152.8], [-46.7, 162.7], [-45.9, 168.4], [-29.1, 173.1], [-26.2, 176.9]]],
  [-40, 99.2, [[-51.3, 99.2], [-72.7, 115], [-71.4, 132]]],
  [-46, 302.3, [[-57.3, 302.3], [-67, 295.1], [-78.2, 328.3], [-73.3, 126.9]]],
  [-38, 246.2, [[-49.3, 246.2], [-55.7, 247.6], [-60, 283], [-62.1, 295.3]]],
]
export const plots = lots.map(([lat, lon, trail]) => {
  if (!trail) return { dir: at(lat, lon), trail: [] as THREE.Vector3[] }
  const line = new THREE.CatmullRomCurve3(trail.map(([a, b]) => at(a, b)))
  return { dir: at(lat, lon), trail: line.getSpacedPoints(Math.max(2, Math.round(line.getLength() / 0.08))).map((p) => p.normalize()) }
})
/** 第 index 塊空地的方向 */
export const plotDir = (index: number) => plots[index].dir.clone()

type Flat = { dir: THREE.Vector3; radius: number; height: number; porch: number; edge: number; lot: boolean }
let flats: Flat[] = [], used = 0
/** 蓋了東西的地方：地標加上用到的空地，不含海灣 */
export const builtUp = () => flats.filter((f) => f.height > 0)
/** 保留給下一個專案的空地數量 */
export const RESERVED = 2
/** 除了第一個專案（天文台），最多蓋幾棟 */
export const ROOM = plots.length - RESERVED
/** 告訴地形有幾個專案，整平剛好夠用的空地。要在 createLand 之前呼叫，沒有呼叫就當作一個 */
export function preparePlots(projects: number) {
  const n = Math.min(ROOM, Math.max(0, projects - 1)) + RESERVED
  if (n === used) return
  used = n
  const { slotA: _a, slotB: _b, ...rest } = sites
  flats = [
    ...Object.values(rest).map((s) => ({ porch: 0, ...s, lot: false })),
    ...plots.slice(0, n).map((p) => ({ dir: p.dir, radius: 0.26, height: 0.12, porch: 0.26, lot: true })),
  ].map((s) => ({ ...s, edge: Math.cos(s.radius) }))
  lay()
  cached = null
  cells.clear()
}

/** 每個地標門前的空地。旅人降落在燈塔前面這一點 */
export const front = (key: SiteKey | THREE.Vector3, south = 11) => {
  const { x, y, z } = typeof key === 'string' ? sites[key].dir : key
  return at(Math.asin(y) / deg - south, Math.atan2(x, z) / deg)
}
/** 串起所有地標的小路。路經過的地方會填平成陸地，用走的一定到得了 */
export const road = (() => {
  const stops = (['home', 'about', 'slotA', 'project', 'slotB', 'blog'] as const).map((k) => front(k))
  const pts: THREE.Vector3[] = []
  stops.slice(1).forEach((b, i) => {
    const a = stops[i], n = Math.max(3, Math.round(a.angleTo(b) / 0.09)), side = new THREE.Vector3().crossVectors(a, b).normalize()
    const bend = Math.sin(i * 2.4 + 1) * 0.09 * Math.min(1, a.angleTo(b))
    for (let k = 0; k < n; k++) {
      const t = k / n
      pts.push(a.clone().lerp(b, t).normalize().addScaledVector(side, Math.sin(t * Math.PI * 2) * bend).normalize())
    }
  })
  pts.push(stops[stops.length - 1])
  return pts
})()
/** 目前鋪好的路：主要道路，加上用到的空地各自的支線 */
export let paths: THREE.Vector3[][] = []
/** 每一段路的起點、方向、長度平方 */
let segs = new Float64Array(0), trunk = 0
const lay = () => {
  paths = [road, ...plots.slice(0, used).map((p) => p.trail).filter((t) => t.length)]
  const all: number[] = []
  paths.forEach((line, k) => {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1], x = b.x - a.x, y = b.y - a.y, z = b.z - a.z
      all.push(a.x, a.y, a.z, x, y, z, x * x + y * y + z * z)
    }
    if (!k) trunk = all.length
  })
  segs = Float64Array.from(all)
}
/** 離小路多遠（弧度），超過 0.34 就不細算。支線的影響範圍比較窄，才不會把山都剷平 */
export function offRoad(d: THREE.Vector3) {
  let best = 0.34
  for (let i = 0; i < segs.length; i += 7) {
    const x = d.x - segs[i], y = d.y - segs[i + 1], z = d.z - segs[i + 2]
    if (x * x + y * y + z * z > 0.19) continue
    const t = Math.min(1, Math.max(0, (x * segs[i + 3] + y * segs[i + 4] + z * segs[i + 5]) / segs[i + 6]))
    const s = Math.hypot(x - segs[i + 3] * t, y - segs[i + 4] * t, z - segs[i + 5] * t)
    best = Math.min(best, i < trunk || s < 0.1 ? s : 0.1 + (s - 0.1) * 3.43)
  }
  return best
}

/** 地形高度，大於 0 是陸地 */
export function elevation(d: THREE.Vector3, path = offRoad(d)) {
  let e = 0, amp = 0.62, f = 1.15
  for (let i = 0; i < 4; i++) {
    e += amp * simplex.noise3d(d.x * f + 3.1, d.y * f, d.z * f)
    amp *= 0.48
    f *= 2.05
  }
  e += 0.1
  if (e > 0.24) e += (e - 0.24) * 1.9 * (1 - Math.abs(simplex.noise3d(d.x * 3.2, d.y * 3.2 + 5, d.z * 3.2)))
  // 路邊不能有高山，走在路上時才不會擋住鏡頭
  if (path < 0.34 && e > 0.3) e = Math.min(e, 0.3 + smooth(0.17, 0.34, path) * 0.95)
  if (path < 0.17) e += (0.13 + e * 0.12 - e) * smooth(0.17, 0.07, path)
  for (const s of flats) {
    const c = d.dot(s.dir)
    // 空地四周的山坡慢慢升高，不要變成深井
    if (s.lot && c > 0.9 && e > 0.3) e = Math.min(e, 0.3 + smooth(0.24, 0.45, Math.acos(Math.min(1, c))) * 0.95)
    if (c > s.edge) {
      const a = Math.acos(Math.min(1, c)), south = Math.max(0, (s.dir.y - d.y) / Math.max(a, 0.01))
      e += (s.height - e) * smooth(s.radius, s.radius * (0.6 + s.porch * south), a)
    }
  }
  return Math.max(-0.6, Math.min(1.25, e))
}
/** 某個方向上，地面離星球中心多遠 */
export const surface = (d: THREE.Vector3) => R * (1 + elevation(d) * 0.15)

const Y = new THREE.Vector3(0, 1, 0)
/** 以某個方向為「上」的座標系，+z 朝南（就是正面朝向鏡頭） */
export function stand(up: THREE.Vector3) {
  const east = new THREE.Vector3().crossVectors(Y, up).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(east, up, new THREE.Vector3().crossVectors(east, up)))
}

/** 全場景共用的即時參數，由 createWorld 每一格更新 */
export const live = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  /** 星球中心，鏡頭座標 */
  uCore: { value: new THREE.Vector3() },
  /** 大氣的顏色 */
  uAir: { value: new THREE.Color('#fff') },
  /** 主角的位置（鏡頭座標）與透視範圍，擋在前面的東西會透開；w 為 0 時不作用 */
  uWho: { value: new THREE.Vector4(0, 0, -1, 0) },
  /** 擋在鏡頭和主角中間的房子（最多兩棟）整棟淡出：xyz 是從星球中心看過去的方向（鏡頭座標），w 是範圍的餘弦 */
  uGone: { value: [new THREE.Vector4(0, 0, 1, 1), new THREE.Vector4(0, 0, 1, 1)] },
  /** 每棟兩個數字：淡出多少（0 到 1）、地基的高度（以下的留著，腳才有地方踩） */
  uGoneK: { value: new THREE.Vector4() },
}

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0]
/** 所有會落在星球上的材質都加一層大氣：越靠近星球邊緣，越融進天空的顏色 */
const haze = (s: Shader) => {
  s.uniforms.uCore = live.uCore
  s.uniforms.uAir = live.uAir
  s.uniforms.uWho = live.uWho
  s.uniforms.uGone = live.uGone
  s.uniforms.uGoneK = live.uGoneK
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uCore, uAir; uniform vec4 uWho, uGone[2], uGoneK;')
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      #ifndef SOLID
      // 沒有房子要淡出、也不在主角前面時，完全不用算
      if (uGoneK.x > 0. || uGoneK.z > 0.) {
        vec2 g = mod(floor(gl_FragCoord.xy), 4.);
        float d = mod(g.x * 5. + g.y * 7. + mod(g.x * g.y, 3.) * 3., 16.) / 16.;
        vec3 q = -vViewPosition - uCore; float len = length(q);
        if (uGoneK.x > d && len > uGoneK.y && dot(q, uGone[0].xyz) > len * uGone[0].w) discard;
        if (uGoneK.z > d && len > uGoneK.w && dot(q, uGone[1].xyz) > len * uGone[1].w) discard;
      }
      if (uWho.w > 0.) {
        float depth = vViewPosition.z / -uWho.z; // 0 在鏡頭，1 在主角
        if (depth < .9) {
          float off = length(-vViewPosition.xy - uWho.xy * depth) / max(depth, .12);
          // 越靠近鏡頭，讓開的範圍越大，樹貼到臉上時才不會佔滿畫面
          float wide = uWho.w * mix(3.4, 1., smoothstep(.2, .82, depth));
          float keep = smoothstep(wide * .6, wide, off) + smoothstep(.74, .92, depth);
          vec2 g = mod(floor(gl_FragCoord.xy), 4.);
          float d = mod(g.x * 5. + g.y * 7. + mod(g.x * g.y, 3.) * 3., 16.) / 16.;
          if (keep < d + .03) discard;
        }
      }
      #endif`)
    .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float rim = 1. - clamp(dot(normalize(-vViewPosition - uCore), normalize(vViewPosition)), 0., 1.);
      // 近處不受影響，站在地面時遠方才起霧
      float away = smoothstep(.08, .55, length(vViewPosition) / length(uCore));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, uAir, pow(rim, 3.6) * .42 * away);`)
}
/**
 * 星球上所有東西的材質。粗糙的表面改用 Lambert：看起來一樣，每個像素便宜一半以上；
 * 只有 roughness 小於 0.7 的（水面、魚、玻璃）才用完整的反光計算。
 */
export const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial => {
  const { roughness = 0.85, metalness = 0, ...rest } = extra
  const m = roughness < 0.7
    ? new THREE.MeshStandardMaterial({ color, flatShading: true, roughness, metalness, ...rest })
    : (new THREE.MeshLambertMaterial({ color, flatShading: true, ...rest }) as unknown as THREE.MeshStandardMaterial)
  m.onBeforeCompile = haze
  return m
}
/** 在大氣之外再加自己的著色器片段。key 要唯一，否則會和別的材質共用程式 */
export const patch = <T extends THREE.Material>(m: T, key: string, fn: (s: Shader) => void) => {
  m.onBeforeCompile = (s) => { haze(s); fn(s) }
  m.customProgramCacheKey = () => key
  return m
}

const DETAIL = 24
/** 陸地和海面共用同一組頂點：水深可以精準內插，海岸線的浪花才會貼著岸 */
type Grid = { ids: Uint32Array; dirs: Float32Array; high: Float32Array; hollow: Float32Array; path: Float32Array; count: number }
let cached: Grid | null = null
const cells = new Map<number, number[]>()
preparePlots(1)
/** 二十面體細分。共用的頂點只算一次，高度也就只算一次 */
function grid(): Grid {
  if (cached) return cached
  const t = (1 + Math.sqrt(5)) / 2, n = DETAIL, count = 10 * n * n + 2
  const base = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize())
  const faces = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1]
  const ids = new Uint32Array(20 * n * n * 3), dirs = new Float32Array(count * 3), high = new Float32Array(count), path = new Float32Array(count)
  const edges = new Map<number, number>(), v = new THREE.Vector3()
  let made = 0, w = 0
  const add = (x: THREE.Vector3) => {
    // 打散規則的三角網格，切面才像手工折出來的
    const j = 0.02, { x: a, y: b, z: c } = x
    x.x += j * simplex.noise3d(a * 23, b * 23, c * 23)
    x.y += j * simplex.noise3d(b * 23 + 9, c * 23, a * 23)
    x.normalize().toArray(dirs, made * 3)
    path[made] = offRoad(x)
    high[made] = elevation(x, path[made])
    return made++
  }
  base.forEach((b) => add(v.copy(b)))
  const row = new Uint32Array(n + 1), last = new Uint32Array(n + 1)
  for (let f = 0; f < 60; f += 3) {
    const [a, b, c] = [faces[f], faces[f + 1], faces[f + 2]], A = base[a], B = base[b], C = base[c]
    /** 邊上的點由兩個面共用；k 從編號小的那一端數起 */
    const rim = (p: number, q: number, k: number) => {
      const key = p < q ? (p * 12 + q) * 64 + k : (q * 12 + p) * 64 + n - k
      let id = edges.get(key)
      if (id === undefined) edges.set(key, (id = add(v.copy(base[p]).lerp(base[q], k / n).normalize())))
      return id
    }
    for (let i = 0; i <= n; i++) { // 第 i 排，離 A 有 i 步
      for (let j = 0; j <= i; j++) {
        row[j] = i === 0 ? a : i === n && j === 0 ? b : i === n && j === n ? c
          : j === 0 ? rim(a, b, i) : j === i ? rim(a, c, i) : i === n ? rim(b, c, j)
            : add(v.set(0, 0, 0).addScaledVector(A, n - i).addScaledVector(B, i - j).addScaledVector(C, j).normalize())
      }
      for (let j = 0; j < i; j++) {
        ids[w++] = last[j]; ids[w++] = row[j]; ids[w++] = row[j + 1]
        if (j < i - 1) { ids[w++] = last[j]; ids[w++] = row[j + 1]; ids[w++] = last[j + 1] }
      }
      last.set(row)
    }
  }
  // 比周圍低的地方比較暗：把高度抹平兩次再相減
  let from = high
  for (let pass = 0; pass < 3; pass++) {
    const sum = new Float32Array(count), hits = new Float32Array(count)
    for (let i = 0; i < ids.length; i += 3) {
      const a = ids[i], b = ids[i + 1], c = ids[i + 2], t = from[a] + from[b] + from[c]
      sum[a] += t; sum[b] += t; sum[c] += t
      hits[a] += 3; hits[b] += 3; hits[c] += 3
    }
    from = sum.map((s, i) => s / hits[i])
  }
  const hollow = from.map((s, i) => Math.max(-0.1, Math.min(0.4, (s - high[i]) * 1.9)))
  return (cached = { ids, dirs, high, hollow, path, count })
}

/** 地面上的一點：實際的切面高度與法線，種樹、鋪路都用它，才不會浮空或陷進去 */
export type Footing = { dir: THREE.Vector3; pos: THREE.Vector3; normal: THREE.Vector3; high: number; path: number }
export const newFooting = (): Footing => ({ dir: new THREE.Vector3(), pos: new THREE.Vector3(), normal: new THREE.Vector3(), high: 0, path: 1 })
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), ap = new THREE.Vector3()
const corner = (g: Grid, id: number, out: THREE.Vector3) => out.fromArray(g.dirs, id * 3).multiplyScalar(R * (1 + g.high[id] * 0.15))
const settle = (g: Grid, i: number, u: number, v: number, out: Footing) => {
  corner(g, g.ids[i], A); corner(g, g.ids[i + 1], B); corner(g, g.ids[i + 2], D)
  out.pos.copy(A).multiplyScalar(1 - u - v).addScaledVector(B, u).addScaledVector(D, v)
  out.normal.copy(B.sub(A)).cross(D.sub(A)).normalize()
  out.dir.copy(out.pos).normalize()
  out.high = (out.pos.length() / R - 1) / 0.15
  out.path = g.path[g.ids[i]] * (1 - u - v) + g.path[g.ids[i + 1]] * u + g.path[g.ids[i + 2]] * v
  return out
}
/** 隨機撒點 */
export function scatter(rand: () => number, out: Footing) {
  const g = grid(), i = Math.floor((rand() * g.ids.length) / 3) * 3
  let u = rand(), v = rand()
  if (u + v > 1) { u = 1 - u; v = 1 - v }
  return settle(g, i, u, v, out)
}
/** 附近的切面。用到哪一格才整理哪一格 */
const nearby = (g: Grid, d: THREE.Vector3) => {
  const key = (((d.x * 8 + 8.5) | 0) * 20 + ((d.y * 8 + 8.5) | 0)) * 20 + ((d.z * 8 + 8.5) | 0)
  let list = cells.get(key)
  if (!list) {
    cells.set(key, (list = []))
    for (let i = 0; i < g.ids.length; i += 3) {
      const a = g.ids[i] * 3
      if (g.dirs[a] * d.x + g.dirs[a + 1] * d.y + g.dirs[a + 2] * d.z > 0.952) list.push(i)
    }
  }
  return list
}
/** 指定方向的落點 */
export function footing(d: THREE.Vector3, out: Footing) {
  const g = grid()
  let best = -1
  for (const i of nearby(g, d)) {
    const a = g.ids[i] * 3
    if (g.dirs[a] * d.x + g.dirs[a + 1] * d.y + g.dirs[a + 2] * d.z < 0.995) continue
    A.fromArray(g.dirs, a); B.fromArray(g.dirs, g.ids[i + 1] * 3); D.fromArray(g.dirs, g.ids[i + 2] * 3)
    const m = Math.min(ap.crossVectors(A, B).dot(d), ap.crossVectors(B, D).dot(d), ap.crossVectors(D, A).dot(d))
    if (m >= -1e-6) { best = i; break }
  }
  if (best < 0) return null
  corner(g, g.ids[best], A); corner(g, g.ids[best + 1], B); corner(g, g.ids[best + 2], D)
  out.normal.copy(B).sub(A).cross(D.sub(A)).normalize()
  out.dir.copy(d)
  out.pos.copy(d).multiplyScalar(out.normal.dot(A) / out.normal.dot(d))
  out.high = (out.pos.length() / R - 1) / 0.15
  return out
}

let dim = new Float32Array(0), tint = new Float32Array(0), paint: THREE.BufferAttribute | null = null
/** 把一塊地面壓暗，做出樹下與牆腳的陰影。改完要呼叫 bakeShade() */
export function shade(dir: THREE.Vector3, radius: number, amount: number) {
  const { dirs, count } = grid(), edge = Math.cos(radius)
  for (let i = 0; i < count; i++) {
    const c = dirs[i * 3] * dir.x + dirs[i * 3 + 1] * dir.y + dirs[i * 3 + 2] * dir.z
    if (c > edge) dim[i] *= 1 - amount * smooth(edge, 1, c)
  }
}
export function bakeShade() {
  if (!paint) return
  const { ids } = grid(), c = paint.array
  for (let i = 0; i < ids.length; i++) {
    const k = Math.max(0.42, dim[ids[i]]), t = (i / 3 | 0) * 3
    // 暗處偏冷，不要只是變灰
    c[i * 3] = tint[t] * k * k ** 0.25
    c[i * 3 + 1] = tint[t + 1] * k
    c[i * 3 + 2] = tint[t + 2] * k ** 0.86
  }
  paint.needsUpdate = true
}

export function createLand() {
  const rand = rng(20)
  const { ids, dirs, high, hollow } = grid()
  const pos = new Float32Array(ids.length * 3)
  tint = new Float32Array(ids.length)
  dim = hollow.map((h) => 1 - h)
  for (let i = 0; i < ids.length; i++) {
    const k = ids[i] * 3, r = R * (1 + high[ids[i]] * 0.15)
    pos[i * 3] = dirs[k] * r; pos[i * 3 + 1] = dirs[k + 1] * r; pos[i * 3 + 2] = dirs[k + 2] * r
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const nor = new Float32Array(ids.length * 3)
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  const pick = (h: string) => new THREE.Color(h)
  const sand = pick('#f9e3b8'), wet = pick('#d9c79c'), shoal = pick('#6fbfb8'), deep = pick('#2a7298')
  const grass = pick('#b9df9f'), wood = pick('#63b48c'), rock = pick('#bfa2b6'), stone = pick('#9486ae'), snow = pick('#fffaf3')
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), mid = new THREE.Vector3(), col = new THREE.Color()
  for (let i = 0; i < ids.length; i += 3) {
    const e = (high[ids[i]] + high[ids[i + 1]] + high[ids[i + 2]]) / 3
    mid.fromArray(dirs, ids[i] * 3)
    n.subVectors(a.fromArray(pos, i * 3 + 3), b.fromArray(pos, i * 3)).cross(a.fromArray(pos, i * 3 + 6).sub(b)).normalize()
    for (let k = 0; k < 3; k++) n.toArray(nor, (i + k) * 3)
    const steep = 1 - n.dot(mid)
    if (e < -0.02) col.lerpColors(wet, shoal, smooth(-0.02, -0.16, e)).lerp(deep, smooth(-0.12, -0.42, e))
    else if (e < 0.05) col.copy(sand)
    else if (e < 0.42) col.lerpColors(grass, wood, smooth(0.08, 0.4, e + simplex.noise3d(mid.x * 3, mid.y * 3, mid.z * 3) * 0.12))
    else if (e < 0.78) col.lerpColors(rock, stone, smooth(0.42, 0.78, e))
    else col.copy(snow)
    if (steep > 0.15 && e > 0.12 && e < 0.78) col.lerp(rock, 0.65)
    col.offsetHSL((rand() - 0.5) * 0.012, 0, (rand() - 0.5) * 0.035)
    col.toArray(tint, i)
  }
  paint = new THREE.BufferAttribute(new Float32Array(ids.length * 3), 3)
  g.setAttribute('color', paint)
  bakeShade()
  const m = new THREE.Mesh(g, mat('#ffffff', { vertexColors: true, roughness: 0.95 }))
  m.name = 'land'
  m.castShadow = m.receiveShadow = true
  return m
}

/** 海面：近岸透明、外海深邃，岸邊有一圈會呼吸的浪花 */
export function createOcean() {
  const { ids, dirs, high } = grid()
  const g = new THREE.BufferGeometry()
  // 切面法線在著色器裡算，頂點可以共用
  g.setIndex(new THREE.BufferAttribute(ids.slice(), 1))
  g.setAttribute('position', new THREE.BufferAttribute(dirs.map((d) => d * SEA), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(dirs.slice(), 3))
  g.setAttribute('aHigh', new THREE.BufferAttribute(high.slice(), 1))
  const m = patch(mat('#ffffff', { roughness: 0.34, transparent: true }), 'ocean', (s) => {
    s.uniforms.uTime = live.uTime
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aHigh; uniform float uTime; varying float vDeep; varying vec3 vAt;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float wave = sin(position.x * 5.1 + uTime * .9) + sin(position.y * 6.3 - uTime * .7) + sin(position.z * 5.7 + uTime * 1.1);
        vDeep = -.0133 - aHigh; vAt = position;
        transformed *= 1. + wave * .0011 * smoothstep(.02, .2, vDeep);`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; varying float vDeep; varying vec3 vAt;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ripple = sin(vAt.x * 8.3 + uTime * .5) * sin(vAt.y * 9.7 - uTime * .4) + sin(vAt.z * 11.3 + uTime * .3) * .6;
        float deep = smoothstep(.02, .34, vDeep);
        diffuseColor.rgb = mix(vec3(.24, .72, .72), vec3(.035, .27, .46), deep);
        diffuseColor.a = mix(.5, .8, deep);
        float aa = fwidth(vDeep) + .001;
        float edge = .02 + .009 * ripple + .008 * sin(uTime * .8 + vAt.y * 2.);
        float foam = 1. - smoothstep(edge - aa, edge + aa, vDeep);
        float far = .085 + .016 * sin(uTime * .55 + vAt.x * 3.) + .012 * ripple;
        foam = max(foam, .5 * (1. - smoothstep(.007 - aa, .007 + aa, abs(vDeep - far))) * smoothstep(-.6, .3, ripple));
        diffuseColor = mix(diffuseColor, vec4(1., .99, .96, 1.), foam);`)
      .replace('#include <opaque_fragment>', `float glance = 1. - clamp(dot(normalize(-vViewPosition - uCore), normalize(vViewPosition)), 0., 1.);
        diffuseColor.a = mix(diffuseColor.a, 1., glance * glance);
        #include <opaque_fragment>`)
  })
  const o = new THREE.Mesh(g, m)
  o.name = 'ocean'
  o.receiveShadow = true
  return o
}
