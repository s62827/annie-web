import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Ground } from './ground'
import { createLand, mat, patch, R, rng, SEA, sites, smooth } from './terrain'
import type { Frame, Part, Spot } from './types'
import type { Deck } from './walk'

type V3 = THREE.Vector3
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const TAU = Math.PI * 2

// ───────────── 海浪：著色器和 JS 用同一條公式，船才會跟著水面起伏

export const SWELL = /* glsl */ `
float swell(vec3 d, float t) {
  return .0046 * sin(dot(d, vec3(25., 11., 17.)) + t * .9)
       + .0034 * sin(dot(d, vec3(-14., 31., 21.)) + t * 1.25)
       + .0022 * sin(dot(d, vec3(38., -19., -33.)) - t * 1.6);
}`
/** 海面相對於 SEA 的高度 */
export const swell = (d: V3, t: number) =>
  0.0046 * Math.sin(d.x * 25 + d.y * 11 + d.z * 17 + t * 0.9) +
  0.0034 * Math.sin(-d.x * 14 + d.y * 31 + d.z * 21 + t * 1.25) +
  0.0022 * Math.sin(d.x * 38 - d.y * 19 - d.z * 33 - t * 1.6)

const NOISE = /* glsl */ `
float hash(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
// 查表比現算八個角落快很多
uniform highp sampler3D uNoise;
float noise(vec3 x) { vec3 i = floor(x), f = x - i; return texture(uNoise, (i + f * f * (3. - 2. * f) + .5) / 32.).r; }`

/** 看得到多遠的魚，星球單位 */
const SIGHT = 1.5

/** 水有多濁、水面反光多強。魚和水面共用，看起來才在同一片水裡 */
const OPTICS = /* glsl */ `
#define SEA ${SEA.toFixed(4)}
float murk(float d) { return 1. - exp(-max(d, 0.) * 6.2); }
// 視線在水裡走了多遠。貼著水面看時很長，所以遠處水下的東西會自然消失
float swum(vec3 p, vec3 eye) { vec3 u = normalize(eye - p); float b = dot(p, u); return max(0., -b + sqrt(max(0., b * b + SEA * SEA - dot(p, p)))); }
float gloss(float c) { return pow(1. - clamp(c, 0., 1.), 4.); }`

const grain = (() => {
  const rand = rng(9), t = new THREE.Data3DTexture(Uint8Array.from({ length: 32 ** 3 }, () => rand() * 255), 32, 32, 32)
  t.format = THREE.RedFormat
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
})()

/** 所有海的材質共用的即時參數 */
export const tide = {
  uNoise: { value: grain },
  uTime: { value: 0 },
  uNight: { value: 0 },
  uClear: { value: 0 },
  /** 鏡頭位置，星球座標 */
  uEye: { value: vec(0, 0, 9) },
  /** 碼頭的燈 */
  uLamp: { value: vec(0, 0, 9) },
  /** 玩家的位置：太遠的生物淡出，也就不用計算 */
  uFocus: { value: vec(0, 0, 9) },
}

// ───────────── 海床高度圖：把陸地的三角面烤成立方體貼圖，GPU 和大量查詢都用它

const N = 192
type Bed = {
  /** 海床相對於海面的高度，海裡是負的 */
  at: (d: V3) => number
  /** 同上，但把珊瑚也算進去，游泳的動物用這個 */
  floor: (d: V3) => number
  /** 在 floor 上放一個高到 top 的東西 */
  raise: (d: V3, radius: number, top: number) => void
  normal: (d: V3, out: V3) => V3
  texture: THREE.CubeTexture
}

function bakeBed(land: THREE.Mesh): Bed {
  const p = land.geometry.attributes.position.array as Float32Array
  const data = new Float32Array(6 * N * N).fill(-0.2)
  // 立方體貼圖的慣例：每一面的 (s, t, 主軸)
  const axes = [[2, -1, 1, -1, 0, 1], [2, 1, 1, -1, 0, -1], [0, 1, 2, 1, 1, 1], [0, 1, 2, -1, 1, -1], [0, 1, 1, -1, 2, 1], [0, -1, 1, -1, 2, -1]]
  const s = [0, 0, 0], t = [0, 0, 0]
  for (let o = 0; o < p.length; o += 9) {
    const ax = p[o], ay = p[o + 1], az = p[o + 2]
    const ux = p[o + 3] - ax, uy = p[o + 4] - ay, uz = p[o + 5] - az, wx = p[o + 6] - ax, wy = p[o + 7] - ay, wz = p[o + 8] - az
    const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx]
    const h = n[0] * ax + n[1] * ay + n[2] * az
    for (let f = 0; f < 6; f++) {
      const [si, ss, ti, ts, mi, ms] = axes[f]
      // 只有靠近這一面的三角形才需要畫
      if (p[o + mi] * ms < 1.45) continue
      for (let k = 0; k < 3; k++) {
        const m = p[o + k * 3 + mi] * ms
        s[k] = ((p[o + k * 3 + si] * ss) / m) * N * 0.5 + N * 0.5 - 0.5
        t[k] = ((p[o + k * 3 + ti] * ts) / m) * N * 0.5 + N * 0.5 - 0.5
      }
      const x0 = Math.max(0, Math.ceil(Math.min(s[0], s[1], s[2]) - 0.01)), x1 = Math.min(N - 1, Math.floor(Math.max(s[0], s[1], s[2]) + 0.01))
      const y0 = Math.max(0, Math.ceil(Math.min(t[0], t[1], t[2]) - 0.01)), y1 = Math.min(N - 1, Math.floor(Math.max(t[0], t[1], t[2]) + 0.01))
      if (x0 > x1 || y0 > y1) continue
      const area = (s[1] - s[0]) * (t[2] - t[0]) - (s[2] - s[0]) * (t[1] - t[0])
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const b = ((x - s[0]) * (t[2] - t[0]) - (s[2] - s[0]) * (y - t[0])) / area
        const c = ((s[1] - s[0]) * (y - t[0]) - (x - s[0]) * (t[1] - t[0])) / area
        if (b < -0.01 || c < -0.01 || b + c > 1.01) continue
        const u = ((x + 0.5) / N) * 2 - 1, v = ((y + 0.5) / N) * 2 - 1
        const down = (n[si] * ss * u + n[ti] * ts * v + n[mi] * ms) / Math.sqrt(1 + u * u + v * v)
        data[(f * N + y) * N + x] = h / down - SEA
      }
    }
  }
  const faces = Array.from({ length: 6 }, (_, f) => {
    const half = new Uint16Array(N * N)
    for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[f * N * N + i])
    return new THREE.DataTexture(half, N, N, THREE.RedFormat, THREE.HalfFloatType)
  })
  const texture = new THREE.CubeTexture(faces as unknown as HTMLImageElement[])
  texture.format = THREE.RedFormat
  texture.type = THREE.HalfFloatType
  texture.generateMipmaps = false
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  const tall = data.slice()
  let o = 0, u = 0, w = 0
  /** 雙線性查表。o、u、w 留給 raise 用 */
  const read = (map: Float32Array, d: V3) => {
    const x = Math.abs(d.x), y = Math.abs(d.y), z = Math.abs(d.z)
    let f: number, s: number, t: number
    if (x >= y && x >= z) { f = d.x > 0 ? 0 : 1; s = (d.x > 0 ? -d.z : d.z) / x; t = -d.y / x }
    else if (y >= z) { f = d.y > 0 ? 2 : 3; s = d.x / y; t = (d.y > 0 ? d.z : -d.z) / y }
    else { f = d.z > 0 ? 4 : 5; s = (d.z > 0 ? d.x : -d.x) / z; t = -d.y / z }
    const a = Math.min(N - 1.001, Math.max(0, (s * 0.5 + 0.5) * N - 0.5)), b = Math.min(N - 1.001, Math.max(0, (t * 0.5 + 0.5) * N - 0.5))
    const i = a | 0, j = b | 0
    o = (f * N + j) * N + i; u = a - i; w = b - j
    return (map[o] * (1 - u) + map[o + 1] * u) * (1 - w) + (map[o + N] * (1 - u) + map[o + N + 1] * u) * w
  }
  const p1 = vec(), p2 = vec(), e1 = vec(), e2 = vec()
  const bed: Bed = {
    texture,
    normal(d, out) {
      e1.set(d.y, d.z, d.x).cross(d).normalize()
      e2.crossVectors(d, e1)
      const step = 0.007, r = SEA + bed.at(d)
      p1.copy(d).addScaledVector(e1, step).normalize()
      p1.multiplyScalar(SEA + bed.at(p1)).addScaledVector(d, -r)
      p2.copy(d).addScaledVector(e2, step).normalize()
      p2.multiplyScalar(SEA + bed.at(p2)).addScaledVector(d, -r)
      return out.crossVectors(p1, p2).normalize()
    },
    at: (d) => read(data, d),
    floor: (d) => read(tall, d),
    raise(d, radius, top) {
      e1.set(d.y, d.z, d.x).cross(d).normalize()
      e2.crossVectors(d, e1)
      for (let x = -radius; x <= radius; x += 0.005) for (let y = -radius; y <= radius; y += 0.005) {
        if (x * x + y * y > radius * radius) continue
        read(tall, p1.copy(d).addScaledVector(e1, x).addScaledVector(e2, y).normalize())
        const near = o + (u > 0.5 ? 1 : 0) + (w > 0.5 ? N : 0)
        tall[near] = Math.max(tall[near], top)
      }
    },
  }
  return bed
}

// ───────────── 碼頭的位置

const DECK = SEA + 0.052 // 木板高度
const LENGTH = 0.225 // 弧度
const HALF = 0.021

export type Pier = {
  /** 靠岸那一端 */
  dir: V3
  /** 往外海的切線 */
  heading: V3
  /** 船停的位置 */
  berth: V3
  /** 船停在哪一側：1 左、-1 右。繩索扶手和燈在另一側 */
  hand: number
  deck: Deck
  /** 碼頭全長，弧度 */
  length: number
  /** 碼頭座標轉星球方向：along 往外海、side 往左，單位都是弧度 */
  spot: (along: number, side: number, out: V3) => V3
}
const known = new WeakMap<Ground, Pier>()

/** 在海灣的東南岸找港口：離燈塔夠遠、背後一路平緩（從陸地看過去不會被山擋住）、外面夠深 */
export function pierSite(ground: Ground): Pier {
  const old = known.get(ground)
  if (old) return old
  const c = sites.contact.dir
  const east = vec(0, 1, 0).cross(c).normalize(), north = vec().crossVectors(c, east)
  const d = vec(), o = vec(), h = vec(), e = vec(), n = vec(), side = vec(), dir = vec(), heading = vec()
  const high = (x: number, k: number) => ground.radius(d.copy(o).addScaledVector(h, x).addScaledVector(side, k).normalize()) - SEA
  let best = Infinity
  for (let x = 0.44; x < 0.59; x += 0.02) for (let y = -0.36; y < -0.19; y += 0.02) {
    o.copy(c).addScaledVector(east, x).addScaledVector(north, y).normalize()
    // 岸邊的高度剛好接上木板
    if (Math.abs(ground.radius(o) - DECK) > 0.014 || o.angleTo(sites.home.dir) < 0.46) continue
    e.copy(east).addScaledVector(o, -east.dot(o)).normalize()
    n.crossVectors(o, e)
    for (let turn = 160; turn <= 230; turn += 10) {
      const t = (turn / 360) * TAU
      h.copy(e).multiplyScalar(Math.cos(t)).addScaledVector(n, Math.sin(t))
      side.crossVectors(o, h)
      if (high(0.12, 0) > -0.04 || high(0.17, 0) > -0.1 || high(0.22, 0.055) > -0.08 || high(0.22, -0.055) > -0.08) continue
      // 岸上要平，至少有一側是乾的，船長才有地方站
      let cost = 0, right = 1, left = 1
      for (const p of [-0.015, -0.045, -0.075, -0.105]) for (const q of [-0.06, -0.03, 0, 0.03, 0.06]) {
        const v = high(p, q)
        cost += Math.abs(v - 0.08) * 0.15
        if (q <= 0) right = Math.min(right, v)
        if (q >= 0) left = Math.min(left, v)
      }
      let back = 0
      for (let p = 0.13; p < 0.4; p += 0.03) for (const q of [-0.06, 0, 0.06]) back = Math.max(back, high(-p, q))
      cost += Math.max(0, 0.035 - Math.max(right, left)) * 6 + Math.max(0, back - 0.15) * 3
      if (cost < best) { best = cost; dir.copy(o); heading.copy(h) }
    }
  }
  const left = vec().crossVectors(dir, heading)
  const spot: Pier['spot'] = (along, side, out) =>
    out.copy(dir).multiplyScalar(Math.cos(along)).addScaledVector(heading, Math.sin(along)).addScaledVector(left, side).normalize()
  // 船停在水比較深的那一側
  const deep = (k: number) => [0.1, 0.16, 0.22].reduce((sum, a) => sum + ground.radius(spot(a, k * 0.07, d)), 0)
  const hand = deep(1) < deep(-1) ? 1 : -1
  const pier: Pier = {
    dir, heading, spot, hand, length: LENGTH,
    berth: spot(LENGTH * 0.74, hand * (HALF + 0.036), vec()),
    deck: { from: dir.clone(), to: spot(LENGTH, 0, vec()), half: HALF, radius: DECK },
  }
  known.set(ground, pier)
  return pier
}

// ───────────── 幾何小工具

const tint = new THREE.Color()
/** 上色並統一成沒有索引的幾何，才能合併成一次繪製 */
function paint(g: THREE.BufferGeometry, color: string | ((x: number, y: number, z: number) => string)) {
  const o = g.index ? g.toNonIndexed() : g
  o.deleteAttribute('uv')
  const p = o.attributes.position, c = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i += 3) {
    const mid = (k: 'getX' | 'getY' | 'getZ') => (p[k](i) + p[k](i + 1) + p[k](i + 2)) / 3
    tint.set(typeof color === 'string' ? color : color(mid('getX'), mid('getY'), mid('getZ')))
    for (let k = 0; k < 3; k++) tint.toArray(c, (i + k) * 3)
  }
  o.setAttribute('color', new THREE.BufferAttribute(c, 3))
  o.computeVertexNormals()
  return o
}
const faces = (pts: number[]) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
const mirror = (pts: number[]) => pts.flatMap((_, i) => (i % 3 ? [] : [-pts[i], pts[i + 1], pts[i + 2]]))
/** 沿著 z 軸放樣的身體。每一站是 [z, 半寬, 上緣, 下緣]，從頭到尾 */
function loft(rows: number[][], sides = 6) {
  const pts: number[] = []
  const at = ([z, w, top, low]: number[], k: number) => {
    const a = (k / sides) * TAU, y = Math.cos(a)
    return [Math.sin(a) * w, (top + low) / 2 + (y * (top - low)) / 2, z]
  }
  const put = (...t: number[][]) => {
    const [a, b, c] = t
    const same = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-5
    if (!same(a, b) && !same(b, c) && !same(a, c)) pts.push(...a, ...b, ...c)
  }
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < sides; k++) {
    const a = at(rows[i], k), b = at(rows[i], k + 1), c = at(rows[i + 1], k), d = at(rows[i + 1], k + 1)
    put(a, b, c)
    put(b, d, c)
  }
  return faces(pts)
}

/** 和 y 軸同高的座標：x 向左、y 向上、z 往外海 */
function basis(dir: V3, forward: V3, radius: number, scale = 1) {
  const z = forward.clone().addScaledVector(dir, -forward.dot(dir)).normalize()
  return new THREE.Matrix4().makeBasis(vec().crossVectors(dir, z), dir, z).scale(vec(scale, scale, scale)).setPosition(dir.clone().multiplyScalar(radius))
}

// ───────────── 水面

function createWater(bed: Bed) {
  // 自己細分二十面體：比 IcosahedronGeometry 快，又能順手丟掉陸地底下的三角形
  const seed = new THREE.IcosahedronGeometry(1, 0).attributes.position
  const CUT = 39, row = CUT + 1
  const v = vec(), A = vec(), B = vec(), D = vec()
  const net = new Float32Array(row * row * 3), low = new Float32Array(row * row)
  const pts = new Float32Array(20 * CUT * CUT * 9)
  let used = 0
  const add = (...ids: number[]) => {
    if (Math.min(low[ids[0]], low[ids[1]], low[ids[2]]) > 0.03) return
    for (const k of ids) { pts[used++] = net[k * 3]; pts[used++] = net[k * 3 + 1]; pts[used++] = net[k * 3 + 2] }
  }
  for (let f = 0; f < 60; f += 3) {
    A.fromBufferAttribute(seed, f); B.fromBufferAttribute(seed, f + 1); D.fromBufferAttribute(seed, f + 2)
    for (let i = 0; i <= CUT; i++) for (let j = 0; j <= CUT - i; j++) {
      v.copy(A).multiplyScalar(CUT - i - j).addScaledVector(B, i).addScaledVector(D, j).normalize()
      // 打散網格，切面大小不一才自然
      const w = 0.0075
      v.set(v.x + w * Math.sin(v.y * 91 + v.z * 57), v.y + w * Math.sin(v.z * 83 + v.x * 61), v.z + w * Math.sin(v.x * 97 + v.y * 71)).normalize()
      const k = i * row + j
      v.toArray(net, k * 3)
      low[k] = bed.at(v)
    }
    for (let i = 0; i < CUT; i++) for (let j = 0; j < CUT - i; j++) {
      const k = i * row + j
      add(k, k + row, k + 1)
      if (j < CUT - i - 1) add(k + 1, k + row, k + row + 1)
    }
  }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pts.slice(0, used), 3))
  geo.setAttribute('normal', geo.attributes.position)
  geo.boundingSphere = new THREE.Sphere(vec(), SEA + 0.05)

  // 水面占畫面最大：用便宜的漫射材質，反光自己算
  const m = patch(new THREE.MeshLambertMaterial({ flatShading: true, transparent: true, depthWrite: false, premultipliedAlpha: true }), 'sea-water', (s) => {
    Object.assign(s.uniforms, tide, { uBed: { value: bed.texture } })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSea, vLamp; uniform vec3 uLamp; uniform float uTime;\n${SWELL}`)
      .replace('#include <begin_vertex>', `
        vLamp = (modelViewMatrix * vec4(uLamp, 1.)).xyz;
        float jit = fract(sin(dot(floor(position * 500. + .5), vec3(12.99, 78.23, 37.72))) * 43758.5);
        vec3 transformed = position * (${SEA.toFixed(4)} + swell(position, uTime) + .0042 * sin(uTime * (.7 + jit) + jit * 40.));
        vSea = transformed;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSea, vLamp; uniform samplerCube uBed; uniform vec3 uEye; uniform float uTime, uNight, uClear;
        ${NOISE}${OPTICS}
        float web(vec3 p) {
          // 兩層脊線取交集，就是水底那種互相勾著的亮線
          vec3 bendy = vec3(noise(p * .7 + uTime * .22), noise(p.yzx * .7 - uTime * .2), noise(p.zxy * .7 + 4.));
          p += bendy * 1.1;
          float a = abs(2. * noise(p + vec3(0., uTime * .3, 0.)) - 1.);
          float b = abs(2. * noise(p * 1.21 + 9. - vec3(uTime * .26, 0., uTime * .1)) - 1.);
          float line = min(a, b) + .35 * max(a, b);
          return pow(1. - smoothstep(.0, .2, line), 1.6);
        }`)
      .replace('#include <color_fragment>', `
        vec3 up = normalize(vSea), look = normalize(vSea - uEye);
        float c = max(dot(-look, up), .04);
        float depth = length(vSea) - SEA - textureCube(uBed, up).r;
        // 沿著視線找到真正看見的那塊海床
        vec3 hit = vSea; float gap = depth;
        for (int i = 0; i < 2; i++) { hit += look * clamp(gap / max(c, .3), -.2, .4) * .8; gap = length(hit) - SEA - textureCube(uBed, normalize(hit)).r; }
        float path = max(depth, length(hit - vSea) * .55);
        float deep = murk(path), shine = gloss(c);
        vec3 tone = mix(vec3(.24, .80, .76), vec3(.075, .45, .66), smoothstep(.12, .72, deep));
        tone = mix(tone, vec3(.03, .23, .46), smoothstep(.62, .95, deep));
        tone = mix(tone, vec3(.72, .9, .96), shine * .75);
        float body = mix(.16 + .74 * deep, .97, shine);
        // 岸邊的浪花：貼岸一圈，加上往岸上推的細線
        float n = noise(vSea * 17. + uTime * .12), n2 = noise(vSea * 46.);
        float d = depth + (n - .5) * .014;
        float foam = 1. - smoothstep(.0065, .0085, d + (n2 - .5) * .006);
        if (depth < .075) for (int i = 0; i < 2; i++) {
          float k = fract(uTime * .085 + float(i) * .5 + noise(up * 5.) * .8);
          float at = mix(.062, .004, k), w = .0042 * sin(k * 3.14);
          foam = max(foam, (1. - smoothstep(w * .7, w, abs(d - at))) * smoothstep(.28, .4, noise(vSea * 24. + float(i) * 7. - uTime * .1)) * .85);
        }
        foam *= step(-.01, depth);
        diffuseColor.rgb = mix(tone, vec3(1., .985, .96), foam);
        body = mix(body, .95, foam);
        // 陽光穿過水面，在沙上晃動的光網
        float net = exp(-path * 6.) * smoothstep(.0, .03, depth) * (1. - foam) * (1. - shine);
        if (net > .06) net *= web(hit * 15.);`)
      .replace('#include <opaque_fragment>', `
        // 碼頭的燈映在水上：每個切面各自反射，自然碎成一條光帶
        vec3 lamp = vLamp + vViewPosition; float far = length(lamp);
        vec3 facet = normalize(normal + (vec3(n2, hash(floor(vSea * 30.)), n) - .5) * .16);
        float warm = pow(max(dot(facet, normalize(lamp / far + normalize(vViewPosition))), 0.), 110.) / (.3 + far * far * 2.);
        // 細碎的反光：每一小片水各有自己的角度，剛好對到太陽或月亮才閃一下
        float spark = 0., gleam = 0.;
        #if NUM_DIR_LIGHTS > 0
          vec3 cell = floor(vSea * 74.), tilt = vec3(hash(cell), hash(cell + 7.), hash(cell + 13.)) - .5;
          tilt += .5 * vec3(sin(uTime * 1.7 + tilt.y * 40.), sin(uTime * 1.3 + tilt.z * 40.), sin(uTime * 2.1 + tilt.x * 40.)) * .45;
          vec3 half_ = normalize(directionalLights[0].direction + normalize(vViewPosition));
          float shiny = max(0., dot(normal, half_)); shiny *= shiny; shiny *= shiny; shiny *= shiny; shiny *= shiny; shiny *= shiny; shiny *= shiny; // 64 次方
          vec3 in_ = abs(fract(vSea * 74.) - .5);
          spark = smoothstep(.994, .999, dot(normalize(normal + tilt * .42), half_)) * step(in_.x + in_.y + in_.z, .5) * (1. - foam);
          gleam = shiny * (1. - foam);
        #endif
        vec3 glow = reflectedLight.directDiffuse * gleam * .32 + reflectedLight.directDiffuse * net * vec3(.12, .1, .055)
                  + spark * mix(vec3(1., .97, .88), vec3(.62, .8, 1.), uNight) * mix(.75, .5, uNight)
                  + vec3(1., .62, .25) * uNight * (warm * .32 + .011 / (.05 + far * far * 3.));
        vec4 base = vec4(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, 1.), add = vec4(glow, 1.);
        gl_FragColor = vec4(linearToOutputTexel(base).rgb * body + linearToOutputTexel(add).rgb * (1. - .4 * body), body);`)
      .replace('#include <tonemapping_fragment>', '')
      .replace('#include <colorspace_fragment>', '')
      .replace('#include <premultiplied_alpha_fragment>', '')
      .replace('#include <dithering_fragment>', 'gl_FragColor *= uClear;')
  })
  const mesh = new THREE.Mesh(geo, m)
  mesh.receiveShadow = true
  mesh.renderOrder = 1
  const inv = new THREE.Matrix4()
  mesh.onBeforeRender = (_r, _s, camera) => {
    tide.uEye.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv.copy(mesh.matrixWorld).invert())
  }
  return mesh
}

/** 讓材質知道自己在水下多深：越深越淡，露出水面的部分不受影響 */
function submerge(m: THREE.MeshStandardMaterial, key: string, reach: number, bend: string, extra: Record<string, THREE.IUniform> = {}) {
  m.transparent = true
  m.side = THREE.DoubleSide
  m.forceSinglePass = true
  return patch(m, `sea-${key}`, (s) => {
    Object.assign(s.uniforms, tide, extra)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 aSwim; varying vec3 vSea; uniform float uTime;\n${Object.keys(extra).map((k) => `uniform float ${k};`).join('')}`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;\n${bend}\nvSea = (instanceMatrix * vec4(transformed, 1.)).xyz;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSea; uniform vec3 uEye, uFocus; uniform float uClear, uNight;\n${OPTICS}`)
      .replace('#include <opaque_fragment>', `
        float down = SEA - length(vSea), wet = smoothstep(-.003, .003, down);
        float seen = (1. - murk(down) * .8) * exp(-max(0., swum(vSea, uEye) - down * 1.4) * 3.);
        outgoingLight = mix(outgoingLight, outgoingLight * vec3(.72, .98, 1.06), wet * murk(down + .05));
        outgoingLight += diffuseColor.rgb * vec3(.34, .5, .62) * uNight * .55; // 月光下魚身微微發亮
        diffuseColor.a = mix(1., seen, wet) * uClear * (1. - smoothstep(${(reach - 0.3).toFixed(2)}, ${reach.toFixed(2)}, distance(vSea, uFocus)));
        #include <opaque_fragment>`)
  })
}

// ───────────── 魚的造型

const C = { coral: '#f0745f', deep: '#d9553f', gold: '#f6c25b', amber: '#e89b3c', navy: '#2b5876', sky: '#7fb6cf', white: '#fff8ef', ink: '#17303f', pink: '#f3a697' }
const eye = (x: number, y: number, z: number, s: number) =>
  mergeGeometries([-1, 1].map((k) => paint(new THREE.OctahedronGeometry(s, 0).scale(0.5, 1, 1).translate(k * x, y, z), C.ink)))
const flat = (pts: number[], color: string) => paint(faces(pts), color)

/** top、low：上下鰭離中心多遠；long：頭尾離中心最遠的距離。都是縮放前 */
type Kind = { geo: THREE.BufferGeometry; top: number; low: number; long: number; pace: number; size: number; spread: number; wag: number }
function fishKinds(): Kind[] {
  // 珊瑚色、白帶：圓潤的小丑魚
  const clown = mergeGeometries([
    paint(loft([[0.036, 0, 0, 0], [0.027, 0.007, 0.009, -0.007], [0.014, 0.0115, 0.0165, -0.0135], [0.007, 0.012, 0.018, -0.015], [-0.006, 0.011, 0.0175, -0.0145], [-0.012, 0.0095, 0.0155, -0.0125], [-0.026, 0.004, 0.007, -0.0055], [-0.031, 0.0025, 0.0055, -0.0045]]),
      (_x, y, z) => (z < 0.014 && z > 0.0068) || (z < -0.006 && z > -0.0121) ? C.white : y > 0.009 ? C.deep : C.coral),
    flat([0, 0.005, -0.03, 0, 0.0155, -0.049, 0, 0, -0.043, 0, -0.004, -0.03, 0, 0, -0.043, 0, -0.0145, -0.047, 0, 0.005, -0.03, 0, 0, -0.043, 0, -0.004, -0.03], C.navy),
    flat([0, 0.016, 0.012, 0, 0.026, -0.006, 0, 0.012, -0.014], C.navy),
    flat([0.011, -0.003, 0.012, 0.022, -0.008, -0.002, 0.0105, -0.005, 0.002, ...mirror([0.011, -0.003, 0.012, 0.022, -0.008, -0.002, 0.0105, -0.005, 0.002])], C.gold),
    eye(0.0082, 0.0035, 0.0235, 0.0028),
  ])
  // 金色：扁高的天使魚
  const angel = mergeGeometries([
    paint(loft([[0.033, 0, -0.001, -0.001], [0.024, 0.005, 0.009, -0.01], [0.011, 0.008, 0.022, -0.021], [0.005, 0.0082, 0.026, -0.024], [-0.006, 0.0075, 0.025, -0.023], [-0.014, 0.0055, 0.018, -0.016], [-0.023, 0.0025, 0.0065, -0.006]]),
      (_x, y, z) => z < 0.0112 && z > 0.0049 ? C.navy : z > 0.02 ? C.amber : y < -0.012 ? C.white : C.gold),
    flat([0, 0.0055, -0.022, 0, 0.014, -0.039, 0, 0, -0.032, 0, -0.005, -0.022, 0, 0, -0.032, 0, -0.014, -0.039, 0, 0.0055, -0.022, 0, 0, -0.032, 0, -0.005, -0.022], C.white),
    flat([0, 0.024, 0.004, 0, 0.045, -0.026, 0, 0.018, -0.014, 0, -0.022, 0.004, 0, -0.017, -0.014, 0, -0.041, -0.025], C.amber),
    eye(0.0052, 0.003, 0.0215, 0.0028),
  ])
  // 深藍：細長的小魚，數量多
  const dart = mergeGeometries([
    paint(loft([[0.034, 0, 0, 0], [0.024, 0.0046, 0.005, -0.005], [0.008, 0.0068, 0.0085, -0.0085], [-0.01, 0.0056, 0.0068, -0.0066], [-0.027, 0.0018, 0.0024, -0.0022]]),
      (_x, y) => (y > 0.0018 ? C.navy : y > -0.002 ? C.sky : C.white)),
    flat([0, 0.002, -0.026, 0, 0.0105, -0.041, 0, 0, -0.034, 0, -0.002, -0.026, 0, 0, -0.034, 0, -0.0105, -0.041], C.navy),
    flat([0, 0.008, 0.004, 0, 0.0145, -0.008, 0, 0.0065, -0.008], C.navy),
    eye(0.0046, 0.0012, 0.0225, 0.0021),
  ])
  // 白底珊瑚斑：尾巴飄逸的錦鯉
  const koi = mergeGeometries([
    paint(loft([[0.05, 0, 0, 0], [0.041, 0.0085, 0.008, -0.007], [0.024, 0.0125, 0.0125, -0.0105], [0.01, 0.0128, 0.013, -0.011], [-0.008, 0.0105, 0.011, -0.009], [-0.026, 0.006, 0.0075, -0.0055], [-0.042, 0.0025, 0.0045, -0.003]]),
      (x, y, z) => y > 0.001 && ((z > 0.012 && z < 0.045) || (z < -0.012 && z > -0.03) || (z < 0.008 && z > -0.008 && x > 0.002)) ? C.coral : C.white),
    flat([0, 0.004, -0.04, 0, 0.018, -0.075, 0, 0.001, -0.06, 0, -0.003, -0.04, 0, 0.001, -0.06, 0, -0.016, -0.071, 0, 0.004, -0.04, 0, 0.001, -0.06, 0, -0.003, -0.04], C.pink),
    flat([0, 0.012, 0.014, 0, 0.022, -0.004, 0, 0.0095, -0.016], C.pink),
    flat([0.011, -0.004, 0.027, 0.03, -0.007, 0.009, 0.0115, -0.005, 0.014, ...mirror([0.011, -0.004, 0.027, 0.03, -0.007, 0.009, 0.0115, -0.005, 0.014])], C.pink),
    eye(0.0088, 0.002, 0.036, 0.0025),
  ])
  return [
    { geo: clown, top: 0.026, low: 0.015, long: 0.049, pace: 0.13, size: 1.12, spread: 0.13, wag: 1 },
    { geo: angel, top: 0.045, low: 0.041, long: 0.041, pace: 0.09, size: 0.98, spread: 0.13, wag: 0.8 },
    { geo: dart, top: 0.015, low: 0.011, long: 0.041, pace: 0.2, size: 1.05, spread: 0.19, wag: 0.9 },
    { geo: koi, top: 0.022, low: 0.016, long: 0.075, pace: 0.11, size: 1.05, spread: 0.16, wag: 1.3 },
  ]
}

function whaleShape() {
  const body = loft([
    [0.288, 0, 0.004, -0.02], [0.272, 0.036, 0.028, -0.04], [0.225, 0.066, 0.052, -0.058], [0.14, 0.087, 0.068, -0.07], [0.04, 0.089, 0.071, -0.07],
    [-0.06, 0.071, 0.06, -0.052], [-0.145, 0.043, 0.042, -0.028], [-0.205, 0.022, 0.026, -0.01], [-0.245, 0.01, 0.014, 0],
  ], 10)
  // 肚皮的白邊到嘴角微微上揚，像在笑
  const belly = (x: number, y: number, z: number) => (y < -0.022 + smooth(0.14, 0.26, z) * 0.012 && z > -0.14 ? (Math.abs(x) < 0.02 ? '#f3e6e0' : C.white) : y > 0.045 ? '#2f6283' : '#3b7295')
  const fluke = [0, 0.012, -0.232, 0.052, 0.012, -0.262, 0, 0.004, -0.272, 0.052, 0.012, -0.262, 0.122, 0.018, -0.312, 0, 0.004, -0.272, 0.052, 0.012, -0.262, 0.09, 0.016, -0.262, 0.122, 0.018, -0.312]
  const flipper = [0.07, -0.035, 0.125, 0.128, -0.062, 0.05, 0.072, -0.044, 0.07, 0.128, -0.062, 0.05, 0.148, -0.074, 0.0, 0.072, -0.044, 0.07]
  return mergeGeometries([
    paint(body, belly),
    flat([...fluke, ...mirror(fluke)], '#2f6283'),
    flat([...flipper, ...mirror(flipper)], '#2f6283'),
    flat([0, 0.056, -0.05, 0, 0.077, -0.098, 0, 0.05, -0.105], '#2f6283'),
    eye(0.0835, -0.008, 0.168, 0.0068),
  ])
}

function turtleShape() {
  const shell = new THREE.IcosahedronGeometry(0.06, 1).scale(0.86, 0.5, 1.05)
  const sp = shell.attributes.position
  for (let i = 0; i < sp.count; i++) if (sp.getY(i) < -0.004) sp.setY(i, -0.004 + (sp.getY(i) + 0.004) * 0.3)
  let k = 0
  const front = [0.034, 0.002, 0.044, 0.062, 0, 0.05, 0.036, 0, 0.02, 0.062, 0, 0.05, 0.112, 0.002, 0.012, 0.036, 0, 0.02]
  const back = [0.03, 0, -0.036, 0.062, 0, -0.07, 0.016, 0, -0.054]
  return mergeGeometries([
    paint(shell, (_x, y) => (y < 0 ? '#f8e0b6' : ['#4ea98a', '#3d937b', '#5fb08d', '#2f7f74'][k++ % 4])),
    paint(new THREE.IcosahedronGeometry(0.019, 1).scale(0.82, 0.8, 1.15).translate(0, 0.006, 0.079), '#aadfb0'),
    flat([...front, ...mirror(front)], '#8fcf9f'),
    flat([...back, ...mirror(back)], '#8fcf9f'),
    eye(0.0135, 0.011, 0.088, 0.0032),
  ])
}

// ───────────── 游動的主體：魚群的領頭、鯨魚、海龜共用

type Roamer = { dir: V3; fwd: V3; home: V3; range: number; safe: number; feel: number; turn: number; seed: number; speed: number; /** 絕不進到比這更窄的地方 */ least: number }

export interface Sea extends Part {
  pierDir: V3
  pierHeading: V3
  berth: V3
  deck: Deck
  pier: Pier
  ground: Ground
  /** 某個方向的水深，陸地是負的。查表，比 ground.radius 快很多 */
  depth: (dir: V3) => number
  /** 0 看不見（用不透明的海），1 是清澈的水 */
  setClear: (amount: number) => void
  /** 鯨魚要浮上來卻被船擋住時，回傳牠的方向，船該讓開；否則是 null */
  readonly makeWay: V3 | null
  /** 水面濺起水花：power 1 約是一條魚 */
  splash: (dir: V3, power: number) => void
  /** 目前的海水時間，海浪公式用 */
  readonly time: number
  /** 船現在的位置，動物會讓開。由 createSailing 寫入，speed 是實際速度 */
  hull: { dir: V3; fwd: V3; speed: number }
  /** 跟著海一起更新的東西（船） */
  follow: (fn: (f: Frame, dt: number) => void) => void
}

/** land 是 createGround 用的同一個陸地網格，不給就自己算一份 */
export function createSea(ground: Ground, land: THREE.Mesh = createLand()): Sea {
  const rand = rng(58)
  const root = new THREE.Group()
  root.name = 'sea'
  const life = new THREE.Group()
  root.add(life)
  const spots: Spot[] = []
  const bed = bakeBed(land)
  const pier = pierSite(ground)
  const water = createWater(bed)
  root.add(water)

  // 暫存，避免每一格配置記憶體
  const a = vec(), b = vec(), c = vec(), side = vec(), aim = vec(), probe = vec()
  const column = (d: V3) => -bed.at(d)
  /** 扣掉珊瑚之後，還有多深可以游 */
  const swim = (d: V3) => -bed.floor(d)
  /** 離棧道中線多近（弧度） */
  const nearPier = (d: V3) => {
    a.subVectors(d, pier.dir)
    const along = Math.max(0, Math.min(LENGTH, a.dot(pier.heading)))
    return pier.spot(along, 0, a).distanceTo(d)
  }

  // ── 碼頭
  {
    const bits: THREE.BufferGeometry[] = []
    const d = vec(), ahead = vec()
    const put = (g: THREE.BufferGeometry, along: number, across: number, lift: number, color: Parameters<typeof paint>[1]) => {
      pier.spot(along / R, across / R, d)
      pier.spot(along / R + 0.01, across / R, ahead).sub(d)
      bits.push(paint(g, color).applyMatrix4(basis(d, ahead, DECK + lift)))
    }
    const long = LENGTH * R, wide = HALF * R, off = -pier.hand // 扶手與燈所在的那一側
    const woods = ['#c9987a', '#bd8767', '#d4a988', '#b27c5e', '#c6a08a']
    for (let s = -0.03; s < long; s += 0.0335) {
      const w = wide * 2 + 0.01 + rand() * 0.012
      put(new THREE.BoxGeometry(w, 0.011, 0.028).rotateY((rand() - 0.5) * 0.05).translate((rand() - 0.5) * 0.007, -0.0055 - rand() * 0.0018, 0), s, 0, 0, woods[(rand() * 5) | 0])
    }
    for (let s = 0.02; s < long; s += 0.075) for (const x of [-0.7, 0.7]) put(new THREE.BoxGeometry(0.012, 0.014, 0.078), s, x * wide, -0.02, '#9a6b54')
    const tops: { s: number; h: number }[] = []
    for (let i = 0; i < 5; i++) {
      const s = 0.075 + (i / 4) * (long - 0.09)
      tops.push({ s, h: 0.042 })
      for (const k of [-1, 1]) {
        pier.spot(s / R, (k * (wide + 0.009)) / R, d)
        const under = Math.max(0.03, DECK - ground.radius(d) + 0.02), lamp = i === 4 && k === off
        const h = lamp ? 0.2 : 0.042
        put(new THREE.CylinderGeometry(0.0095, 0.0115, under + h, 7).translate(0, (h - under) / 2, 0), s, k * (wide + 0.009), 0, '#a8765c')
        put(new THREE.CylinderGeometry(0.0108, 0.0108, 0.013, 7).translate(0, h - 0.002, 0), s, k * (wide + 0.009), 0, lamp ? C.navy : C.white)
      }
    }
    // 靠外側的繩索扶手，停船那側留空
    for (let i = 0; i < 4; i++) {
      const s0 = tops[i].s, s1 = tops[i + 1].s, x = off * (wide + 0.009)
      const pt = (t: number) => {
        const s = s0 + (s1 - s0) * t
        return pier.spot(s / R, x / R, vec()).multiplyScalar(DECK + 0.034 - Math.sin(t * Math.PI) * 0.016)
      }
      bits.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map(pt)), 8, 0.0028, 4), '#efdcc6'))
    }
    // 盤好的繩子
    const coil = [0.021, 0.0205, 0.0185].map((r, i) => new THREE.TorusGeometry(r, 0.0042, 5, 12).rotateX(Math.PI / 2).translate(0, 0.004 + i * 0.0068, 0))
    for (const g of coil) put(g, long - 0.13, off * wide * 0.5, 0, '#efdcc6')
    put(new THREE.CylinderGeometry(0.0036, 0.0036, 0.05, 5).rotateZ(Math.PI / 2).rotateY(0.6).translate(0.026, 0.004, 0.02), long - 0.13, off * wide * 0.5, 0, '#efdcc6')
    // 魚籃和一顆浮球
    put(new THREE.CylinderGeometry(0.019, 0.0145, 0.028, 8).translate(0, 0.014, 0), 0.24, off * wide * 0.55, 0, '#d9b48c')
    put(new THREE.CylinderGeometry(0.0205, 0.0205, 0.005, 8).translate(0, 0.028, 0), 0.24, off * wide * 0.55, 0, '#b27c5e')
    put(new THREE.IcosahedronGeometry(0.0145, 1).translate(0, 0.014, 0), 0.278, off * wide * 0.6, 0, (_x, y) => (y > 0.014 ? C.coral : C.white))
    // 燈：從高柱伸出一隻手臂
    const ls = tops[4].s, lx = off * (wide + 0.009), arm = -off * 0.046
    put(new THREE.BoxGeometry(0.056, 0.006, 0.006).translate(-off * 0.024, 0.186, 0), ls, lx, 0, C.navy)
    put(new THREE.CylinderGeometry(0.0012, 0.0012, 0.018, 4).translate(arm, 0.176, 0), ls, lx, 0, C.navy)
    put(new THREE.ConeGeometry(0.0165, 0.012, 6).translate(arm, 0.164, 0), ls, lx, 0, C.navy)
    put(new THREE.CylinderGeometry(0.013, 0.013, 0.004, 6).translate(arm, 0.129, 0), ls, lx, 0, C.navy)
    const wood = new THREE.Mesh(mergeGeometries(bits), mat('#ffffff', { vertexColors: true }))
    wood.castShadow = wood.receiveShadow = true
    wood.name = 'pier'
    root.add(wood)

    pier.spot(ls / R, lx / R, d)
    pier.spot(ls / R + 0.01, lx / R, ahead).sub(d)
    const frame = basis(d, ahead, DECK)
    tide.uLamp.value.set(arm, 0.147, 0).applyMatrix4(frame)
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0105, 0.028, 6).applyMatrix4(frame.clone().multiply(new THREE.Matrix4().makeTranslation(arm, 0.146, 0))), mat('#ffe9b0', { emissive: '#ffc861', emissiveIntensity: 0 }))
    glass.name = 'lantern'
    // 光暈（面向鏡頭）與木板上的一圈光
    const halo = new THREE.PlaneGeometry(1, 1)
    halo.setAttribute('aFlat', new THREE.Float32BufferAttribute([0, 0, 0, 0], 1))
    const pool = new THREE.PlaneGeometry(1, 1)
    pool.setAttribute('aFlat', new THREE.Float32BufferAttribute([1, 1, 1, 1], 1))
    const foot = pier.spot(long / R, 0, vec())
    const glow = new THREE.Mesh(mergeGeometries([halo, pool]), new THREE.ShaderMaterial({
      uniforms: { ...tide, uFoot: { value: basis(foot, pier.heading, DECK + 0.002) } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: `attribute float aFlat; varying vec2 vUv; varying float vFlat; uniform vec3 uLamp; uniform mat4 uFoot;
        void main() { vUv = aFlat > .5 ? vec2(position.x * .124, position.y * .3 - .135) * 6. : position.xy * 2.; vFlat = aFlat;
          vec4 v = aFlat > .5 ? viewMatrix * modelMatrix * uFoot * vec4(position.x * .124, 0., position.y * .3 - .135, 1.) : modelViewMatrix * vec4(uLamp, 1.);
          if (aFlat < .5) v.xy += position.xy * .46 * length(modelMatrix[0].xyz);
          gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec2 vUv; varying float vFlat; uniform float uNight;
        void main() { float r = length(vUv), k = max(0., 1. - r);
          if (vFlat > .5) { if (r > 1.) discard; gl_FragColor = vec4(vec3(1., .66, .3) * k * .5 * uNight, 1.); }
          else gl_FragColor = vec4(vec3(1., .7, .34) * (pow(k, 3.) * .75 + .05 * k) * uNight, 1.); }`,
    }))
    glow.renderOrder = 6
    glow.frustumCulled = false
    root.add(glass, glow)
    root.userData.lamp = { glass, glow }
  }
  const { glass, glow } = root.userData.lamp as { glass: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; glow: THREE.Mesh }

  // ── 漣漪與水花
  const RINGS = 40, DROPS = 150
  const quad = new THREE.PlaneGeometry(2, 2, 6, 6).rotateX(-Math.PI / 2)
  const ringData = new THREE.InstancedBufferAttribute(new Float32Array(RINGS * 3).fill(-99), 3)
  quad.setAttribute('aRing', ringData)
  const rings = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
    uniforms: tide, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `attribute vec3 aRing; varying vec2 v; varying vec3 vRing, vSea; uniform float uTime; ${SWELL}
      void main() { v = position.xz; vRing = aRing; vec3 d = normalize((instanceMatrix * vec4(position, 1.)).xyz);
        vSea = d * (${SEA.toFixed(4)} + swell(d, uTime) + .0035); gl_Position = projectionMatrix * modelViewMatrix * vec4(vSea, 1.); }`,
    fragmentShader: `varying vec2 v; varying vec3 vRing, vSea; uniform float uTime, uNight, uClear; ${NOISE}
      void main() {
        float seg = 6.2832 / 11., ang = atan(v.y, v.x);
        float r = length(v) * cos(floor(.5 + ang / seg) * seg - ang); // 十一邊形，和切面的世界一致
        float a = 0., k = (uTime - vRing.x) / vRing.y;
        if (vRing.z > .5) { // 木樁腳邊，一直都在
          float p = .62 + .1 * sin(uTime * 1.3 + vRing.x);
          a = (smoothstep(.36, .4, r) - smoothstep(p, p + .04, r)) * .8;
        } else {
          if (k < 0. || k > 1.) discard;
          float e = 1. - (1. - k) * (1. - k);
          float w = .11 * (1. - k) + .015;
          a = (1. - smoothstep(w * .75, w, abs(r - e * .93))) * (1. - k);
          a += (1. - smoothstep(w * .5, w * .7, abs(r - e * .52))) * (1. - k) * .7 * step(.1, k);
        }
        a *= smoothstep(.2, .42, noise(vSea * 40. + vRing.x));
        if (a < .01) discard;
        gl_FragColor = vec4(mix(vec3(1.), vec3(.5, .74, .92), uNight), a * uClear);
      }`,
  }), RINGS)
  rings.frustumCulled = false
  rings.renderOrder = 4
  root.add(rings)
  let ringAt = 0
  /** 最後一圈漣漪、最後一滴水消失的時間，過了就不畫 */
  let stir = 0, spray = 0
  const posts: V3[] = []
  for (let i = 0; i < 5; i++) for (const k of [-1, 1]) posts.push(pier.spot((0.075 + (i / 4) * (LENGTH * R - 0.09)) / R, (k * (HALF * R + 0.009)) / R, vec()))
  const wetPosts = posts.filter((p) => column(p) > 0)
  wetPosts.forEach((p, i) => {
    rings.setMatrixAt(i, basis(p, pier.heading, SEA, 0.036))
    ringData.setXYZ(i, i * 2.1, 1, 1)
  })
  for (let i = wetPosts.length; i < RINGS; i++) rings.setMatrixAt(i, basis(pier.berth, pier.heading, SEA, 0.001))
  const ring = (dir: V3, size: number, wait = 0, span = 1.5) => {
    const i = wetPosts.length + (ringAt++ % (RINGS - wetPosts.length))
    frameOf(dir, size, i, rings.instanceMatrix.array as Float32Array)
    rings.instanceMatrix.needsUpdate = true
    ringData.setXYZ(i, tide.uTime.value + wait, span, 0)
    stir = Math.max(stir, tide.uTime.value + wait + span)
    ringData.needsUpdate = true
  }
  /** 平貼在海面的矩陣，直接寫進陣列 */
  const frameOf = (d: V3, s: number, i: number, out: Float32Array) => {
    side.set(d.y, d.z, d.x).cross(d).normalize()
    b.crossVectors(side, d)
    out.set([side.x * s, side.y * s, side.z * s, 0, d.x * s, d.y * s, d.z * s, 0, b.x * s, b.y * s, b.z * s, 0, d.x * SEA, d.y * SEA, d.z * SEA, 1], i * 16)
  }

  const bead = new THREE.InstancedBufferGeometry()
  bead.setAttribute('position', new THREE.OctahedronGeometry(1, 0).attributes.position)
  bead.instanceCount = DROPS
  const dropFrom = new THREE.InstancedBufferAttribute(new Float32Array(DROPS * 4), 4), dropVel = new THREE.InstancedBufferAttribute(new Float32Array(DROPS * 4).fill(-99), 4)
  bead.setAttribute('aFrom', dropFrom)
  bead.setAttribute('aVel', dropVel)
  const drops = new THREE.Mesh(bead, new THREE.ShaderMaterial({
    uniforms: tide,
    vertexShader: `attribute vec4 aFrom, aVel; varying float vLit; uniform float uTime;
      void main() { float t = uTime - aVel.w; vec3 up = normalize(aFrom.xyz);
        vec3 p = aFrom.xyz + aVel.xyz * t - up * .8 * t * t;
        float s = t < 0. || length(p) < ${(SEA - 0.004).toFixed(4)} ? 0. : aFrom.w * (1. - .25 * t);
        vLit = .5 + .5 * dot(normalize(position), up);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p + position * s, 1.); }`,
    fragmentShader: 'varying float vLit; uniform float uNight; void main() { gl_FragColor = vec4(mix(mix(vec3(.66, .86, .93), vec3(1.), vLit), mix(vec3(.2, .4, .56), vec3(.62, .84, 1.), vLit), uNight), 1.); }',
  }), )
  drops.frustumCulled = false
  root.add(drops)
  let dropAt = 0
  const drop = (from: V3, radius: number, up: number, out: number, size: number, wait: number) => {
    const i = dropAt++ % DROPS
    const t = rand() * TAU
    side.set(from.y, from.z, from.x).cross(from).normalize()
    b.crossVectors(side, from)
    dropFrom.setXYZW(i, from.x * radius, from.y * radius, from.z * radius, size)
    dropVel.setXYZW(i, from.x * up + (side.x * Math.cos(t) + b.x * Math.sin(t)) * out, from.y * up + (side.y * Math.cos(t) + b.y * Math.sin(t)) * out, from.z * up + (side.z * Math.cos(t) + b.z * Math.sin(t)) * out, tide.uTime.value + wait)
    spray = Math.max(spray, tide.uTime.value + wait + 2.4)
    dropFrom.needsUpdate = dropVel.needsUpdate = true
  }
  const splash = (dir: V3, power: number) => {
    ring(dir, 0.075 * power + 0.03)
    ring(dir, 0.12 * power + 0.03, 0.16, 1.9)
    for (let i = 0; i < 9 * power; i++) drop(dir, SEA, 0.26 + rand() * 0.22, 0.05 + rand() * 0.12, 0.0042 + rand() * 0.004, rand() * 0.05)
  }

  // ───────────── 會擋路的東西。距離一律是弧度，量到表面；touchAt 是最近的軸線點

  const touchAt = vec()
  /** 到膠囊軸線的距離。mid 是中心，沿 axis 往後 back、往前 front */
  const rod = (d: V3, mid: V3, axis: V3, back: number, front: number) => {
    const s = d.dot(axis), t = Math.max(-back, Math.min(front, s / Math.sqrt(Math.max(0.1, 1 - s * s))))
    return touchAt.copy(mid).addScaledVector(axis, t).normalize().distanceTo(d)
  }
  const dot = (d: V3, mid: V3) => touchAt.copy(mid).distanceTo(d)
  const hull: Sea['hull'] = { dir: pier.berth.clone(), fwd: pier.heading.clone(), speed: 0 }
  const midway = pier.spot(0, pier.hand * 0.0315, vec())
  const offPier = (d: V3) => {
    // 船靠在碼頭時，中間的縫太窄，多放一個大膠囊把縫填起來
    if (hull.dir.distanceTo(pier.berth) < 0.03) {
      const wide = rod(d, midway, pier.heading, 0.02, 0.2) - 0.062
      if (wide < rod(d, pier.dir, pier.heading, 0.02, 0.229) - HALF - 0.009) { rod(d, midway, pier.heading, 0.02, 0.2); return wide }
    }
    return rod(d, pier.dir, pier.heading, 0.02, 0.229) - HALF - 0.009
  }
  /** 船身。船開得快時，前方也算進去 */
  const offBoat = (d: V3, ahead = 0) => rod(d, hull.dir, hull.fwd, 0.034, 0.038 + ahead) - 0.027

  // ── 找水域
  /** 周圍一圈的最淺深度 */
  const open = (d: V3, wide: number) => {
    let low = swim(d)
    side.set(d.y, d.z, d.x).cross(d).normalize()
    b.crossVectors(side, d)
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * TAU
      low = Math.min(low, swim(probe.copy(d).addScaledVector(side, Math.cos(t) * wide).addScaledVector(b, Math.sin(t) * wide).normalize()))
    }
    return low
  }
  const bay = sites.contact.dir
  /** 先撒一把點，記下每一點周圍有多深，之後找家都從這裡挑 */
  const pool: { dir: V3; deep: number; site: number; pier: number }[] = []
  for (let i = 0; i < 700; i++) {
    const d = vec(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()
    if (i < 240) d.lerp(bay, 0.5 + rand() * 0.48).normalize()
    if (column(d) < 0.07) continue
    pool.push({ dir: d, deep: open(d, 0.055), site: Math.min(...Object.values(sites).map((s) => s.dir.angleTo(d))), pier: offPier(d) })
  }
  /** 已經有主人的水域：中心與半徑 */
  const homes: { dir: V3; wide: number }[] = []
  /** near 附近（或全球）離其他動物最遠的一片水，wide 是活動半徑 */
  const findHome = (near: V3 | null, within: number, deep: number, wide: number) => {
    let best = -9, pick = bay
    for (const p of pool) {
      if (p.deep < deep || p.pier < wide * 0.6 || (near && p.dir.angleTo(near) > within)) continue
      let gap = near ? 0.4 : 2
      for (const h of homes) gap = Math.min(gap, h.dir.angleTo(p.dir) - h.wide - wide)
      // 每個地標附近最好都有魚
      if (!near) gap -= p.site * 0.45
      if (gap > best) { best = gap; pick = p.dir }
    }
    homes.push({ dir: pick, wide })
    return pick
  }

  // ───────────── 游動的主體

  const roamer = (home: V3, range: number, safe: number, feel: number, speed: number): Roamer => {
    const fwd = vec(rand() - 0.5, rand() - 0.5, rand() - 0.5)
    return { dir: home.clone(), fwd: fwd.addScaledVector(home, -fwd.dot(home)).normalize(), home, range, safe, feel, turn: 0, seed: rand() * 90, speed, least: safe * 0.5 }
  }
  /** 閒逛：避開淺灘與障礙、不離家太遠、對目標好奇。room 回傳那一點有多寬敞，orbit 是繞著目標轉的距離 */
  const roam = (r: Roamer, dt: number, time: number, goal: V3 | null, pace: number, room: (d: V3) => number, orbit = 0) => {
    const right = roamSide.crossVectors(r.fwd, r.dir)
    const touch = (s: number, k: number) => room(probe.copy(r.dir).addScaledVector(r.fwd, r.feel * k).addScaledVector(right, r.feel * s).normalize())
    const mid = touch(0, 1.1), lt = touch(-0.75, 0.7), rt = touch(0.75, 0.7)
    const low = Math.min(mid, lt, rt)
    let want = Math.sin(time * 0.31 + r.seed) * 0.4 + Math.sin(time * 0.17 + r.seed * 2.3) * 0.4
    const to = goal ?? (r.dir.angleTo(r.home) > r.range ? r.home : null)
    if (to) {
      aim.subVectors(to, r.dir)
      const away = aim.length()
      let turn = Math.atan2(aim.dot(right), aim.dot(r.fwd))
      // 到了身邊就繞圈圈
      if (goal && away < orbit) turn -= (Math.PI / 2) * Math.min(1.5, (orbit / Math.max(0.01, away)) ** 2) * 0.8 * (Math.sin(r.seed) > 0 ? 1 : -1)
      want = Math.max(-1.6, Math.min(1.6, turn * 1.6))
    }
    if (low < r.safe) {
      const s = Math.abs(rt - lt) < 0.004 ? (Math.sin(r.seed) > 0 ? 1 : -1) : Math.sign(rt - lt)
      want += (s * 3.2 - want) * smooth(r.safe, r.safe * 0.45, low)
    }
    r.turn += (want - r.turn) * Math.min(1, dt * 4)
    r.speed += (pace * (mid < r.safe * 0.7 ? 0.35 : 1) - r.speed) * Math.min(1, dt * 1.6)
    r.fwd.addScaledVector(right, r.turn * dt * Math.min(1, 0.25 + pace * 6))
    trial.copy(r.dir).addScaledVector(r.fwd, (r.speed * dt) / R).normalize()
    const now = room(r.dir), then = room(trial)
    if (then > r.least || then >= now) r.dir.copy(trial)
    else r.fwd.addScaledVector(right, 3 * dt)
    r.fwd.addScaledVector(r.dir, -r.fwd.dot(r.dir)).normalize()
  }
  const roamSide = vec(), trial = vec(), away_ = vec()
  /** 太近就推開：剛量完距離之後呼叫，touchAt 還是最近點。回傳推了多少 */
  const shove = (d: V3, gap: number, least: number, v?: V3) => {
    if (gap >= least) return 0
    away_.subVectors(d, touchAt)
    if (away_.lengthSq() < 1e-8) away_.set(d.y, d.z, d.x).cross(d)
    away_.addScaledVector(d, -away_.dot(d)).normalize()
    d.addScaledVector(away_, least - gap).normalize()
    // 往障礙物去的速度也拿掉
    if (v) { const into = v.dot(away_); if (into < 0) v.addScaledVector(away_, -into) }
    return least - gap
  }

  const single = (name: string, g: THREE.BufferGeometry, m: THREE.MeshStandardMaterial) => {
    g.setAttribute('aSwim', new THREE.InstancedBufferAttribute(new Float32Array([0, 1]), 2))
    const mesh = new THREE.InstancedMesh(g, m, 1)
    mesh.frustumCulled = false
    mesh.renderOrder = 3
    mesh.name = name
    life.add(mesh)
    return mesh
  }
  const ball = new THREE.SphereGeometry(1, 8, 6)
  const ghost = new THREE.MeshBasicMaterial()
  /** 只給點擊判定用的球，不畫 */
  const picker = (name: string) => {
    const o = new THREE.Mesh(ball, ghost)
    o.visible = false
    o.name = name
    root.add(o)
    return o
  }

  // ── 鯨魚：只在海灣最深的地方活動，才能潛到船底下
  /** 鯨魚的外圍半徑（頭尾都算），弧度 */
  const WHALE = 0.108
  /** 鯨魚中心能離家多遠；這個範圍加上身長，水深都在 0.2 以上 */
  const BASIN = 0.14
  const arch = { value: 0 }, kick = { value: 0 }, wave = { value: 0 }
  // 測試時量距離用
  root.userData.arch = arch
  root.userData.kick = kick
  const whaleHome = bay.clone().addScaledVector(pier.dir, -0.16).normalize()
  homes.push({ dir: whaleHome, wide: 0.2 })
  const whale = {
    ...roamer(whaleHome, 0.09, 0.2, 0.1, 0.1),
    mesh: single('whale-body', whaleShape(), submerge(mat('#ffffff', { vertexColors: true, roughness: 0.6 }), 'whale', SIGHT * 1.5, `
      float tail = max(0., .06 - position.z);
      transformed.y += sin(aSwim.x + position.z * 7.) * tail * tail * .34 * aSwim.y - uArch * position.z * position.z;
      transformed.y += uKick * smoothstep(-.02, -.3, position.z);
      transformed.y += sin(aSwim.x * .5) * step(.095, abs(position.x)) * step(-.1, position.z) * .01;`, { uArch: arch, uKick: kick })),
    pick: picker('whale'),
    /** 浮出水面的時間軸，-1 是潛在水裡 */
    show: -1, rest: 7, blown: false, trail: 0, high: -0.12, pitch: 0, wanted: 0,
    /** 有人請牠噴水：船在附近也不躲，只要不會碰到就浮上來 */
    asked: false,
    /** 想浮上來，但船離得太近 */
    squeezed: false,
  }
  root.userData.whale = whale
  const offWhale = (d: V3) => rod(d, whale.dir, whale.fwd, 0.056, 0.048) - 0.05

  // ── 海床：海草、珊瑚、海星
  {
    const blade = (x: number, z: number, h: number, w: number, lean: number) => {
      const pts: number[] = []
      for (let k = 0; k < 3; k++) {
        const y0 = (k / 3) * h, y1 = ((k + 1) / 3) * h, w0 = w * (1 - k / 3), w1 = w * (1 - (k + 1) / 3), l0 = lean * (k / 3) ** 2, l1 = lean * ((k + 1) / 3) ** 2
        pts.push(x - w0 + l0, y0, z, x + w0 + l0, y0, z + 0.003, x + w1 + l1, y1, z, x - w0 + l0, y0, z, x + w1 + l1, y1, z, x - w1 + l1, y1, z + 0.003)
      }
      return faces(pts)
    }
    const weedGeo = mergeGeometries([[0, 0, 1, 0.009, 0.1], [0.022, 0.012, 0.72, 0.008, 0.2], [-0.02, 0.01, 0.82, 0.008, -0.16], [0.006, -0.022, 0.6, 0.007, 0.05], [-0.013, -0.015, 0.5, 0.007, -0.22]].map(
      ([x, z, h, w, l]) => blade(x, z, h * 0.12, w, l * 0.12)))
    weedGeo.computeVertexNormals()
    const branch = (x: number, z: number, h: number, lean: number, turn: number) => new THREE.CylinderGeometry(0.0045, 0.0095, h, 5).translate(0, h / 2, 0).rotateZ(lean).rotateY(turn).translate(x, 0, z)
    const knob = (x: number, y: number, z: number, r: number) => new THREE.IcosahedronGeometry(r, 0).translate(x, y, z)
    const reefGeo = mergeGeometries([branch(0, 0, 0.06, 0.05, 0), branch(0, 0, 0.05, 0.62, 0.4), branch(0, 0, 0.052, 0.55, 2.5), branch(0, 0, 0.042, 0.7, 4.4), branch(0.012, 0.004, 0.03, -0.2, 1),
      knob(-0.003, 0.062, 0, 0.0085), knob(-0.028, 0.041, 0.011, 0.0078), knob(0.021, 0.045, 0.016, 0.008), knob(0.008, 0.034, -0.026, 0.0072)].map((g) => paint(g, '#ffffff')))
    const starPts: number[] = []
    for (let i = 0; i < 10; i++) {
      const p = (k: number) => { const t = (k / 10) * TAU, r = k % 2 ? 0.0095 : 0.025; return [Math.sin(t) * r, k % 2 ? 0.0025 : 0.001, Math.cos(t) * r] }
      starPts.push(0, 0.0085, 0, ...p(i), ...p(i + 1))
    }
    const starGeo = faces(starPts)
    starGeo.computeVertexNormals()

    const weeds: THREE.Matrix4[] = [], reefs: THREE.Matrix4[] = [], stars: THREE.Matrix4[] = []
    const d = vec(), n = vec(), f = vec()
    const scatter = (list: THREE.Matrix4[], most: number, clumps: number, inside: number, lo: number, hi: number, grow: (depth: number) => number, tilt: number) => {
      for (let tries = 0; list.length < most && tries < 9000; tries++) {
        const centre = vec(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()
        // 三分之一種在碼頭海灣，玩家最常看到
        if (rand() < 0.36) centre.lerp(rand() < 0.5 ? pier.berth : bay, 0.72 + rand() * 0.22).normalize()
        for (let i = 0; i < clumps && list.length < most; i++) {
          d.set(centre.x + (rand() - 0.5) * inside, centre.y + (rand() - 0.5) * inside, centre.z + (rand() - 0.5) * inside).normalize()
          const deep = column(d)
          if (deep < lo || deep > hi || nearPier(d) < 0.03) continue
          const whaling = d.distanceTo(whale.home) < BASIN + WHALE + 0.02
          if (whaling && list === reefs) continue // 鯨魚的肚子會碰到
          f.set(rand() - 0.5, rand() - 0.5, rand() - 0.5)
          bed.normal(d, n).lerp(d, 1 - tilt).normalize()
          const size = whaling ? Math.min(0.4, grow(deep)) : grow(deep)
          list.push(basis(n, f, 0, size).setPosition(d.clone().multiplyScalar(SEA - deep - 0.002)))
          if (list === reefs) bed.raise(d, (0.036 * size) / R + 0.006, 0.074 * size - deep)
        }
      }
    }
    scatter(weeds, 190, 7, 0.09, 0.07, 0.3, (h) => Math.min(1.25, (h / 0.14) * (0.65 + rand() * 0.4)), 0.2)
    scatter(reefs, 80, 4, 0.1, 0.055, 0.3, () => 0.7 + rand() * 0.75, 0.5)
    scatter(stars, 60, 2, 0.12, -0.02, 0.11, () => 0.8 + rand() * 0.6, 1)
    const weedMat = patch(mat('#ffffff', { side: THREE.DoubleSide }), 'seaweed', (s) => {
      Object.assign(s.uniforms, tide)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `vec3 transformed = position; vec3 root = instanceMatrix[3].xyz;
          float bend = position.y * position.y * 8.; transformed.x += sin(uTime * .9 + dot(root, vec3(4., 3., 5.)) - position.y * 14.) * bend * .24; transformed.z += cos(uTime * .7 + root.x * 6. - position.y * 10.) * bend * .16;`)
    })
    const sow = (g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[], colors: string[]) => {
      const mesh = new THREE.InstancedMesh(g, m, list.length)
      list.forEach((x, i) => { mesh.setMatrixAt(i, x); mesh.setColorAt(i, tint.set(colors[(rand() * colors.length) | 0]).multiplyScalar(0.9 + rand() * 0.2)) })
      mesh.receiveShadow = true
      life.add(mesh)
    }
    sow(weedGeo, weedMat, weeds, ['#2f7f74', '#3d937b', '#4ea98a', '#5fb08d', '#7fbf86'])
    const reefMat = patch(mat('#ffffff'), 'reef', (s) => {
      s.uniforms.uNight = tide.uNight
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;')
        .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * mix(.42, .16, uNight); // 補回被海水吃掉的顏色\n#include <opaque_fragment>')
    })
    sow(reefGeo, reefMat, reefs, ['#ff6f55', '#ff8f7a', '#ffb0a0', '#ffc13d', '#e884b0', '#b98ae0'])
    sow(starGeo, mat('#ffffff'), stars, [C.coral, C.gold, C.pink, '#e8836b'])
  }

  // 珊瑚種好了，重新量一次有多深
  for (const p of pool) p.deep = open(p.dir, 0.055)

  // ── 水母的群落：大型動物繞開
  const clusters: { dir: V3; wide: number }[] = []
  const offClusters = (d: V3) => { let gap = 9; for (const k of clusters) gap = Math.min(gap, k.dir.distanceTo(d) - k.wide); return gap }

  // ── 海龜
  /** 鰭張開時的外圍半徑，弧度 */
  const TURTLE = 0.048
  const turtle = {
    ...roamer(findHome(pier.berth, 0.34, 0.15, 0.09), 0.1, 0.15, 0.07, 0.06),
    mesh: single('turtle-body', turtleShape(), submerge(mat('#ffffff', { vertexColors: true }), 'turtle', SIGHT, `
      float limb = smoothstep(.04, .11, length(position.xz * vec2(1., .5)) ) * step(position.y, .008) * step(.03, abs(position.x));
      float hail = position.x > .03 && position.z > 0. ? uWave : 0.;
      transformed.y += sin(aSwim.x - position.z * 9.) * limb * .03 * (1. - hail);
      transformed.z += cos(aSwim.x) * limb * .014 * (1. - hail);
      transformed.y += limb * hail * (.052 + .022 * sin(uTime * 9.));
      transformed.x -= limb * hail * .03;`, { uWave: wave })),
    pick: picker('turtle'),
    /** 打招呼的步驟：游過去、（隔著陸地時）先潛下去換位置、浮上來 */
    step: 'none' as 'none' | 'go' | 'sink' | 'hello' | 'away',
    t: 0, spot: vec(), haven: vec(), deep: SEA - 0.07, size: 1, tilt: 0,
  }
  turtle.haven.copy(turtle.home)
  root.userData.turtle = turtle
  const offTurtle = (d: V3) => dot(d, turtle.dir) - TURTLE

  // ── 水母：白天半透明，晚上發光
  const JELLIES = 14
  const bell = new THREE.SphereGeometry(0.03, 9, 4, 0, TAU, 0, Math.PI * 0.56).toNonIndexed()
  const strands: number[] = []
  for (let i = 0; i < 7; i++) {
    const t = (i / 7) * TAU, r = i % 2 ? 0.019 : 0.011, x = Math.cos(t) * r, z = Math.sin(t) * r, w = 0.0022
    for (let k = 0; k < 3; k++) {
      const y0 = -0.002 - k * 0.019, y1 = y0 - 0.019, w0 = w * (1 - k / 3), w1 = w * (1 - (k + 1) / 3)
      strands.push(x - w0, y0, z, x + w0, y0, z, x, y1, z + w1, x, y1, z - w1, x, y1, z + w1, x - w0, y0, z)
    }
  }
  const jellyGeo = mergeGeometries([bell, faces(strands), new THREE.PlaneGeometry(1, 1).toNonIndexed()].map((g, part) => {
    g.deleteAttribute('uv')
    g.deleteAttribute('normal')
    return g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1))
  }))
  const jellyTint = new Float32Array(JELLIES * 4)
  jellyGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(jellyTint, 4))
  const jellies = new THREE.InstancedMesh(jellyGeo, new THREE.ShaderMaterial({
    uniforms: tide, transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `attribute float aPart; attribute vec4 aTint; varying vec3 vP, vTint, vView; varying float vPart, vBeat, vSeen; uniform vec3 uEye; uniform float uTime; ${OPTICS}
      void main() {
        vec3 here = instanceMatrix[3].xyz; vSeen = exp(-max(0., swum(here, uEye) - .09) * 2.6);
        vPart = aPart; vTint = aTint.rgb; vP = position;
        float t = uTime * 1.5 + aTint.a * 6.28; float squeeze = pow(.5 + .5 * sin(t), 2.); vBeat = squeeze;
        vec3 p = position;
        if (aPart < .5) { float rim = smoothstep(.026, -.004, p.y); p.xz *= 1. + rim * (.2 - .42 * squeeze); p.y *= 1. + .22 * squeeze; }
        else if (aPart < 1.5) { float low = -p.y; p.xz *= 1. - .3 * squeeze; p.x += sin(t - low * 60.) * low * .2; p.z += cos(t * .8 - low * 50.) * low * .2; p.y *= 1. + .25 * squeeze; }
        vec4 v;
        if (aPart > 1.5) { vP = vec3(position.xy * 2., 0.); v = modelViewMatrix * instanceMatrix * vec4(0., .005, 0., 1.); v.xy += position.xy * .27 * length(modelMatrix[0].xyz) * length(instanceMatrix[0].xyz); }
        else v = modelViewMatrix * instanceMatrix * vec4(p + vec3(0., squeeze * .012, 0.), 1.);
        vView = v.xyz; gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `varying vec3 vP, vTint, vView; varying float vPart, vBeat, vSeen; uniform float uNight, uClear;
      void main() {
        vec3 c; float a;
        if (vPart > 1.5) { float k = max(0., 1. - length(vP.xy)); c = vTint * k * k * k * uNight * (.26 + .14 * vBeat); a = 0.; }
        else {
          vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
          float rim = 1. - abs(dot(n, normalize(vView)));
          vec3 day = mix(vTint, vec3(1.), .45 + .3 * rim), dark = vTint * (.2 + .42 * rim + .14 * vBeat);
          a = vPart > .5 ? .5 : .34 + .4 * rim;
          c = mix(day * a, dark, uNight); a = mix(a, .3, uNight);
        }
        gl_FragColor = vec4(c, a) * uClear * vSeen; // 越遠越看不見，不會像飄在海平線上
      }`,
  }), JELLIES)
  jellies.frustumCulled = false
  jellies.renderOrder = 5
  jellies.name = 'jellies'
  life.add(jellies)
  type Jelly = { home: V3; dir: V3; wide: number; top: number; play: number; s: number; seed: number }
  const drift: Jelly[] = []
  for (let k = 0; k < 2; k++) {
    const home = findHome(k ? bay : pier.berth, k ? 0.42 : 0.4, 0.17, 0.09)
    clusters.push({ dir: home, wide: 0.081 })
    for (let i = 0; i < JELLIES / 2; i++) {
      const j: Jelly = { home: vec(), dir: vec(), wide: 0, top: 0, play: 0, s: 0.68 + rand() * 0.42, seed: rand() * 50 }
      j.wide = (0.034 * j.s) / R + 0.002
      for (let tries = 0; tries < 40; tries++) {
        const t = rand() * TAU, r = 0.055 * Math.sqrt(rand())
        side.set(home.y, home.z, home.x).cross(home).normalize()
        b.crossVectors(side, home)
        j.home.copy(home).addScaledVector(side, Math.cos(t) * r).addScaledVector(b, Math.sin(t) * r).normalize()
        if (drift.every((o) => o.home.distanceTo(j.home) > o.wide + j.wide + 0.016)) break
      }
      // 傘頂永遠在水面下，船從上面開過也碰不到；觸手不碰海床
      j.top = 0.05 + 0.055 * j.s
      j.play = Math.max(0, open(j.home, 0.022) - j.top - 0.084 * j.s - 0.012)
      j.dir.copy(j.home)
      tint.set(['#ff9fc0', '#8fd8ff', '#c7a6ff', '#ffd08a'][i % 4]).convertLinearToSRGB().toArray(jellyTint, drift.length * 4)
      jellyTint[drift.length * 4 + 3] = rand()
      drift.push(j)
    }
  }

  // ── 魚群
  const kinds = fishKinds()
  type School = Roamer & { kind: number; first: number; n: number; tight: number; scare: number; pick: THREE.Mesh; awake: boolean; jam: number }
  const plan: [number, number, V3 | null, number][] = [
    [0, 9, pier.berth, 0.36], [2, 22, bay, 0.5], [3, 5, pier.berth, 0.45], [1, 7, bay, 0.5],
    [0, 9, null, 0], [1, 8, null, 0], [2, 20, null, 0], [3, 5, null, 0], [0, 8, null, 0], [1, 7, null, 0], [2, 18, null, 0],
  ]
  const total = plan.reduce((n, p) => n + p[1], 0)
  // 每條魚：位置（方向）、速度、朝向、半徑、隊形位置
  const at = Array.from({ length: total }, () => vec()), vel = at.map(() => vec()), nose = at.map(() => vec())
  const deep = new Float32Array(total), slot = new Float32Array(total * 3), beat = new Float32Array(total), girth = new Float32Array(total)
  /** 被夾在縫裡時縮小，塞得下才長回來。1 是正常大小 */
  const fit = new Float32Array(total).fill(1), lost = new Uint8Array(total)
  /** 每種魚至少要多深的水才游得下 */
  const need = kinds.map((k) => (k.top + k.low) * k.size * 1.18 + 0.022)
  const schools: School[] = []
  const meshes = kinds.map((k, i) => {
    const count = plan.reduce((n, p) => n + (p[0] === i ? p[1] : 0), 0)
    k.geo.setAttribute('aSwim', new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage))
    const m = submerge(mat('#ffffff', { vertexColors: true, roughness: 0.55 }), `fish${i}`, SIGHT, `
      float along = clamp((.025 - position.z) / .05, 0., 1.6);
      transformed.x += sin(aSwim.x - along * 2.6) * along * along * .0062 * aSwim.y * ${k.wag.toFixed(1)};
      transformed.x += cos(aSwim.x) * .0012 * aSwim.y;`)
    const mesh = new THREE.InstancedMesh(k.geo, m, count)
    mesh.frustumCulled = false
    mesh.renderOrder = 3
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.name = `fish-kind-${i}`
    life.add(mesh)
    return mesh
  })
  {
    let first = 0
    for (const [kind, n, near, within] of plan) {
      const k = kinds[kind], safe = Math.max(0.07, need[kind] + 0.012)
      const home = findHome(near, within, safe, 0.1)
      const s: School = { ...roamer(home, near ? 0.16 : 0.26, safe, 0.05, k.pace), least: need[kind] + 0.006, kind, first, n, tight: 1, scare: 0, pick: picker(`school-${schools.length}`), awake: true, jam: 0 }
      for (let i = 0; i < n; i++) {
        const f = first + i
        // 紡錘形的隊伍
        const t = (i + 0.5) / n, ang = i * 2.4
        slot.set([Math.cos(ang) * Math.sqrt(t) * 0.62, rand(), Math.sin(ang) * Math.sqrt(t)], f * 3)
        c.crossVectors(home, s.fwd)
        at[f].copy(home).addScaledVector(c, (slot[f * 3] * k.spread) / R).addScaledVector(s.fwd, (slot[f * 3 + 2] * k.spread) / R).normalize()
        nose[f].copy(s.fwd)
        deep[f] = SEA - 0.06
        beat[f] = rand() * TAU
        girth[f] = k.size * (0.82 + rand() * 0.36)
      }
      first += n
      schools.push(s)
    }
  }

  // 跳出水面的魚
  type Leap = { fish: number; t: number; from: V3; to: V3; high: number; span: number; /** 起跳時有多深（離球心），從那裡往上衝 */ low: number }
  const leaps: Leap[] = Array.from({ length: 4 }, () => ({ fish: -1, t: 0, from: vec(), to: vec(), high: 0, span: 1, low: SEA }))
  root.userData.leaps = leaps
  const leapOf = (n: number) => { for (const l of leaps) if (l.fish === n) return l; return null }
  let still = false
  const visitor = vec(0, 1, 0)
  /** 整條弧線（含入水之後）都不會碰到碼頭、船、人、岸與大動物 */
  const clearArc = (from: V3, to: V3, long: number, wet: number) => {
    for (let k = 0; k <= 1.13; k += 0.125) {
      trial.lerpVectors(from, to, k).normalize()
      if (swim(trial) < wet || offPier(trial) < long + 0.012 || offBoat(trial, (hull.speed * 1.3) / R) < long + 0.018 + (hull.speed * 0.25) / R) return false
      if ((turtle.step === 'go' || turtle.step === 'sink') && dot(trial, turtle.spot) < long + TURTLE + 0.012) return false
      if (dot(trial, visitor) < long + 0.03 || offTurtle(trial) < long + 0.012 + (turtle.speed * 1.2) / R || offWhale(trial) < long + 0.02 + (whale.speed * 1.2) / R || offClusters(trial) < 0.012) return false
    }
    return true
  }
  const leap = (s: School) => {
    const l = leaps.find((x) => x.fish < 0)
    if (!l) return
    s.scare = 1
    const k = kinds[s.kind]
    let shown = s.first
    for (let i = 0; i < s.n; i++) {
      const f = s.first + i
      if (leapOf(f)) continue
      shown = f
      if (still) break
      const long = (k.long * girth[f] * 1.1) / R
      side.crossVectors(at[f], s.fwd)
      // 從正前方開始，往兩側找一個落點
      for (let n = 0; n < 12; n++) {
        const t = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * (TAU / 12)
        probe.copy(at[f]).addScaledVector(s.fwd, Math.cos(t) * 0.1).addScaledVector(side, Math.sin(t) * 0.1).normalize()
        if (!clearArc(at[f], probe, long, need[s.kind] + 0.01)) continue
        l.fish = f
        l.from.copy(at[f])
        l.to.copy(probe)
        l.t = -0.12
        l.low = 0
        l.high = 0.15 + rand() * 0.05
        l.span = 0.95
        return
      }
    }
    // 沒有安全的地方可以跳，就只在水面攪一圈
    ring(at[shown], 0.12, 0, 2.4)
    ring(at[shown], 0.2, 0.4, 2.8)
  }
  schools.forEach((s, i) => spots.push({
    id: `fish-${i}`, label: '看魚跳起來', reach: 0.55, pick: [s.pick], modes: ['walk', 'sail'],
    position: (out) => out.copy(s.dir).multiplyScalar(SEA),
    action: { type: 'play', run: () => leap(s) },
  }))
  spots.push({
    id: 'whale', label: '請鯨魚噴水', reach: 1.1, pick: [whale.pick], modes: ['walk', 'sail'],
    position: (out) => out.copy(whale.dir).multiplyScalar(SEA),
    action: { type: 'play', run: () => { if (whale.show < 0) { whale.wanted = 14; whale.asked = true; ring(a.copy(whale.dir), 0.12, 0, 1.4) } else if (whale.blown && whale.show < 3.4) spout() } },
  })
  spots.push({
    id: 'turtle', label: '和海龜打招呼', reach: 0.5, pick: [turtle.pick], modes: ['walk', 'sail'],
    position: (out) => out.copy(turtle.dir).multiplyScalar(SEA),
    action: { type: 'play', run: () => { if (turtle.step === 'none') greet() } },
  })
  const spout = () => {
    a.copy(whale.dir).addScaledVector(whale.fwd, 0.045).normalize()
    const from = SEA + 0.055 + whale.high
    for (let i = 0; i < (still ? 16 : 84); i++) {
      const t = i / 84
      drop(a, from, 0.8 + rand() * 0.28 - t * 0.12, 0.025 + rand() * 0.12, 0.0095 + rand() * 0.009, t * 0.8)
    }
  }

  // ───────────── 每一格

  let clear = 0, phase = 0, sailing = false
  const followers: ((f: Frame, dt: number) => void)[] = []
  /** 直接把姿態寫進實例矩陣：d 是上、h 是前 */
  const pose = (out: Float32Array, i: number, d: V3, radius: number, h: V3, s: number) => {
    side.crossVectors(d, h).normalize()
    b.crossVectors(h, side)
    const o = i * 16
    out[o] = side.x * s; out[o + 1] = side.y * s; out[o + 2] = side.z * s; out[o + 3] = 0
    out[o + 4] = b.x * s; out[o + 5] = b.y * s; out[o + 6] = b.z * s; out[o + 7] = 0
    out[o + 8] = h.x * s; out[o + 9] = h.y * s; out[o + 10] = h.z * s; out[o + 11] = 0
    out[o + 12] = d.x * radius; out[o + 13] = d.y * radius; out[o + 14] = d.z * radius; out[o + 15] = 1
  }
  const lure = vec()
  /** 人在岸邊或船上時，附近魚群游過去的水中位置；太遠就回傳 null */
  const curious = (r: Roamer, reach: number, room: (d: V3) => number) => {
    if (r.dir.angleTo(visitor) > reach) return null
    if (sailing) return lure.copy(visitor)
    for (let k = 0; k <= 1; k += 0.125) if (room(lure.lerpVectors(visitor, r.dir, k).normalize()) > r.safe + 0.012) return lure
    return null
  }

  /** 魚群領頭看到的空間：水深，或離障礙物多遠，取小的 */
  const fishRoom = (d: V3) => Math.min(swim(d), Math.max(0, offPier(d) - 0.03) * 3, Math.max(0, offBoat(d) - 0.03) * 3, Math.max(0, offClusters(d) - 0.02) * 3, Math.max(0, offWhale(d) - 0.03) * 3)
  const seen = [0, 0, 0, 0], before = vec()
  const moveFish = (dt: number) => {
    const slow = still ? 0.16 : 1
    seen.fill(0)
    let busy = false
    for (const l of leaps) if (l.fish >= 0) busy = true
    for (const s of schools) {
      s.pick.position.copy(s.dir).multiplyScalar(SEA - 0.03)
      // 太遠的魚群停在原地，不算也不畫
      s.awake = s.dir.angleTo(visitor) < SIGHT / R + 0.06
      if (!s.awake) continue
      const k = kinds[s.kind], floor = need[s.kind]
      const goal = still ? null : curious(s, 0.42, fishRoom)
      s.scare *= Math.exp(-dt * 1.1)
      const near = goal ? smooth(0.05, 0.2, s.dir.angleTo(goal)) : 0
      roam(s, dt, phase, goal, k.pace * slow * (goal ? 0.75 + near * 1.1 : 1), fishRoom, sailing ? 0.15 : 0.075)
      // 領頭被船或水母困住：回家重新集合
      s.jam = fishRoom(s.dir) < 0.035 ? s.jam + dt : 0
      if (s.jam > 1.5 && fishRoom(s.home) > 0.05) { s.dir.copy(s.home); s.fwd.addScaledVector(s.dir, -s.fwd.dot(s.dir)).normalize(); s.jam = 0; for (let i = 0; i < s.n; i++) lost[s.first + i] = 1 }
      // 水域窄的時候隊伍收緊
      s.tight += (Math.min(1, Math.max(0.3, (open(s.dir, 0.045) - 0.02) / 0.07)) * (goal ? 0.8 : 1) + s.scare * 0.6 - s.tight) * Math.min(1, dt * 2)
      s.pick.scale.setScalar(k.spread * 0.8 + 0.03)
      const byPier = offPier(s.dir) < 0.32, byBoat = offBoat(s.dir) < 0.4, byWhale = offWhale(s.dir) < 0.32, byTurtle = offTurtle(s.dir) < 0.32, byJelly = offClusters(s.dir) < 0.32
      const array = meshes[s.kind].instanceMatrix.array as Float32Array
      const beats = meshes[s.kind].geometry.attributes.aSwim as THREE.InstancedBufferAttribute
      c.crossVectors(s.dir, s.fwd)
      for (let i = 0; i < s.n; i++) {
        const n = s.first + i, p = at[n], v = vel[n], h = nose[n], o = n * 3
        const g = seen[s.kind]++
        const hop = busy ? leapOf(n) : null
        if (hop && hop.t > 0) {
          // 從現在的位置和深度起跳，不要先閃到水面
          if (!hop.low) { hop.low = deep[n]; hop.from.copy(p) }
          const t = hop.t / hop.span
          p.lerpVectors(hop.from, hop.to, t).normalize()
          // 跳到一半船開過來：整條弧線往旁邊挪
          if (byBoat) {
            trial.copy(p)
            if (shove(p, offBoat(p), (k.long * girth[n]) / R + 0.006)) { trial.subVectors(p, trial); hop.from.add(trial).normalize(); hop.to.add(trial).normalize() }
          }
          const up = Math.sin(t * Math.PI)
          h.lerp(a.subVectors(hop.to, hop.from).normalize().addScaledVector(p, Math.cos(t * Math.PI) * 1.9).normalize(), Math.min(1, dt * 16)).normalize()
          beat[n] += dt * 26
          beats.setXY(g, beat[n], 1.3)
          const base = t < 0.5 ? hop.low : SEA - k.top * girth[n] - 0.014
          deep[n] = base + (SEA + hop.high - base) * up
          pose(array, g, p, deep[n], h, girth[n])
          continue
        }
        before.copy(p)
        const w = (k.spread / R) * s.tight
        const sway = Math.sin(phase * 0.5 + n * 1.7) * 0.16
        aim.copy(s.dir).addScaledVector(c, (slot[o] + sway) * w).addScaledVector(s.fwd, slot[o + 2] * w).normalize().sub(p)
        // 彈簧追隊形，再加上領頭的速度
        const lead = (s.speed * slow) / R
        v.addScaledVector(aim, dt * 9 * slow).addScaledVector(a.copy(s.fwd).multiplyScalar(lead).sub(v), Math.min(1, dt * 2.6))
        const top = (k.pace * 2.6 * slow) / R, sp = v.length()
        if (sp > top) v.multiplyScalar(top / sp)
        trial.copy(p).addScaledVector(v, dt).normalize()
        const here = swim(p), next = swim(trial)
        if (next > floor || next >= here) p.copy(trial)
        else {
          // 前面太淺：往領頭的方向退
          trial.copy(p).addScaledVector(aim.subVectors(s.dir, p).normalize(), top * 0.5 * dt).normalize()
          if (swim(trial) >= Math.min(here, floor)) p.copy(trial)
          v.multiplyScalar(0.5)
        }
        // 同一群魚之間也保持距離
        for (let m = s.first; m < n; m++) {
          const least = ((girth[n] + girth[m]) * k.long * 0.62) / R
          a.subVectors(p, at[m])
          const flat = a.length(), rise = (deep[n] - deep[m]) / R, apart = Math.hypot(flat, rise * 1.6)
          if (apart < least && flat > 1e-5) p.addScaledVector(a, ((least - apart) / flat) * Math.min(1, dt * 5)).normalize()
        }
        // 不管怎麼游，最後都不能和任何東西重疊
        for (let again = 0; again < 6; again++) {
          // 夾在兩個東西中間時，一次多推一點才出得來
          const body = (k.long * girth[n] * (1 + again * 0.25)) / R + 0.003
          let moved = 0
          if (byJelly) for (const k of clusters) moved += shove(p, dot(p, k.dir) - k.wide, body, v)
          if (byTurtle) moved += shove(p, offTurtle(p), body, v)
          if (byWhale) moved += shove(p, offWhale(p), body, v)
          if (byPier) moved += shove(p, offPier(p), body, v)
          if (byBoat) moved += shove(p, offBoat(p), body + 0.003, v)
          if (!moved) break
        }
        // 被推得再遠，一格也只移動一點點：看起來是滑開，不是瞬移。暫時重疊的部分由下面的縮小處理
        const most = (top * 1.8 + (byBoat ? (hull.speed * 1.5) / R : 0)) * dt + 1e-4, went = p.distanceTo(before)
        if (went > most) p.lerpVectors(before, p, most / went).normalize()
        v.addScaledVector(p, -v.dot(p))
        const col = swim(p)
        // 船把魚擠到岸邊、縫隙塞不下時：縮到塞得下，再從領頭身邊游出來
        const size = k.long * girth[n]
        const stray = lost[n] || p.distanceTo(s.dir) > 0.2
        let space = 1
        if (byBoat || stray) space = Math.min(space, ((offBoat(p) - 0.002) * R) / size)
        if (byPier || stray) space = Math.min(space, ((offPier(p) - 0.002) * R) / size)
        if (byWhale || stray) space = Math.min(space, ((offWhale(p) - 0.002) * R) / size)
        if (byTurtle || stray) space = Math.min(space, ((offTurtle(p) - 0.002) * R) / size)
        if (byJelly || stray) space = Math.min(space, ((offClusters(p) - 0.002) * R) / size)
        space = Math.max(0, Math.min(space, (col - 0.024) / ((k.low + k.top) * girth[n])))
        if (space < 0.6 || p.distanceTo(s.dir) > 0.24) lost[n] = 1 // 塞不下，或離隊太遠
        fit[n] = lost[n] ? fit[n] - dt * 4 : Math.max(Math.min(space, fit[n] + dt * 2.5), fit[n] - dt * 6)
        if (fit[n] <= 0) {
          fit[n] = 0
          if (swim(s.dir) > floor + 0.004 && fishRoom(s.dir) > 0.04) { p.copy(s.dir); v.set(0, 0, 0); deep[n] = SEA - 0.07; lost[n] = 0 }
        }
        const scale = Math.max(0.001, girth[n] * fit[n]), lo = k.low * scale + 0.007, hi = k.top * scale + 0.014
        const goalR = SEA - Math.max(hi, Math.min(col - lo, hi + (col - hi - lo) * (0.1 + slot[o + 1] * 0.75 + Math.sin(phase * 0.4 + n) * 0.08)))
        const was = deep[n]
        deep[n] = Math.max(SEA - col + lo, was + (goalR - was) * Math.min(1, dt * 1.8))
        const rise = dt > 0 ? (deep[n] - was) / dt / R : 0
        a.copy(v).addScaledVector(p, Math.max(-lead * 0.5, Math.min(lead * 0.5, rise)))
        if (a.lengthSq() > 1e-9) h.lerp(a.normalize(), Math.min(1, dt * 5)).normalize()
        beat[n] += dt * slow * (5 + sp * R * 62)
        beats.setXY(g, beat[n], 0.5 + Math.min(1, sp * R * 3.4))
        pose(array, g, p, deep[n], h, scale)
      }
    }
    for (let i = 0; i < meshes.length; i++) {
      const m = meshes[i]
      m.count = seen[i]
      m.visible = seen[i] > 0
      if (!m.visible) continue
      m.instanceMatrix.needsUpdate = true
      ;(m.geometry.attributes.aSwim as THREE.InstancedBufferAttribute).needsUpdate = true
    }
    for (const l of leaps) {
      if (l.fish < 0) continue
      const was = l.t
      l.t += dt
      // 出水與入水各濺一次
      const rise = l.low ? (SEA - l.low) / (SEA + l.high - l.low) : 0.2, off = Math.asin(Math.min(1, Math.max(0, rise))) / Math.PI
      const out = l.span * off, back = l.span * 0.925
      if (was <= out && l.t > out) splash(a.lerpVectors(l.from, l.to, off).normalize(), 0.7)
      if (was <= back && l.t > back) splash(a.lerpVectors(l.from, l.to, 0.925).normalize(), 1.15)
      if (l.t > l.span) { vel[l.fish].subVectors(l.to, l.from).multiplyScalar(0.3); at[l.fish].copy(l.to); l.fish = -1 }
    }
  }

  // 船不算障礙：這一帶夠深，船來了就潛到船底下，不會被逼到淺水
  const whaleRoom = (d: V3) => Math.min(swim(d), Math.max(0, offPier(d) - WHALE) * 6, Math.max(0, offClusters(d) - WHALE) * 6, Math.max(0, offTurtle(d) - WHALE) * 6)
  const moveWhale = (dt: number) => {
    const w = whale
    w.mesh.visible = w.dir.angleTo(visitor) < (SIGHT * 1.5) / R + 0.1
    if (!w.mesh.visible) { w.squeezed = w.asked = false; w.wanted = 0; return }
    // 船靠近：潛到船底下
    // 平常用外接圓離得遠遠的；有人請牠噴水時，改用頭、身、尾實際的距離
    let gap = offBoat(w.dir) - WHALE
    if (w.asked) {
      gap = 9
      for (const k of [-0.095, -0.05, 0, 0.05, 0.085]) gap = Math.min(gap, offBoat(probe.copy(w.dir).addScaledVector(w.fwd, k).normalize()) - (k < -0.06 ? 0.03 : 0.05))
    }
    const duck = gap < (w.asked ? 0.004 + (hull.speed * 0.2) / R : 0.06 + (hull.speed * 0.8) / R)
    // 想浮上來但船就在頭上：先游開一點
    const crowded = (w.wanted > 0 || (w.asked && !w.blown)) && gap < (w.asked ? 0.03 : 0.14)
    if (crowded) lure.copy(w.dir).multiplyScalar(2).sub(hull.dir).normalize().lerp(w.home, 0.35).normalize()
    w.squeezed = w.asked && !w.blown && gap < 0.045
    roam(w, dt, phase, crowded ? lure : null, still ? 0.02 : crowded ? (w.asked ? 0.42 : 0.2) : 0.1, whaleRoom)
    // 絕不離開深水區
    const far = w.dir.distanceTo(w.home)
    if (far > BASIN) w.dir.lerp(w.home, 1 - BASIN / far).normalize()
    w.rest -= dt
    w.wanted = Math.max(0, w.wanted - dt)
    if (w.show < 0 && w.wanted === 0) w.asked = false
    if (w.show < 0 && !duck && gap > (w.asked ? 0.012 : 0.1) && (w.wanted > 0 || (w.rest < 0 && !still))) { w.show = 0; w.blown = false; w.wanted = 0 }
    let high = still ? -0.09 : -0.12, pitch = 0, curl = 0, flip = 0
    if (w.show >= 0) {
      const t = (w.show += dt)
      if (still) high = -0.09 + 0.08 * smooth(0, 1.8, t) * smooth(6.5, 4, t)
      else {
        high = -0.12 + 0.122 * smooth(0, 1.8, t) - 0.05 * smooth(3.7, 5, t) - 0.072 * smooth(5.4, 7.2, t)
        pitch = 0.16 * smooth(0.1, 0.8, t) * smooth(1.9, 1, t) - 0.2 * smooth(3.5, 4.7, t) * smooth(7, 5.6, t)
        curl = 0.35 * smooth(3.1, 4.2, t) * smooth(6.2, 5, t)
        // 下潛前把尾巴舉出水面
        flip = 0.13 * smooth(3.7, 4.8, t) * smooth(6.6, 5.5, t)
        w.trail -= dt
        if (t > 1 && t < 5.4 && w.trail < 0) { w.trail = 0.34; ring(a.copy(w.dir).addScaledVector(w.fwd, t < 3.6 ? 0.03 : -0.05).normalize(), 0.17, 0, 1.7) }
      }
      if (t > 1.85 && !w.blown) { w.blown = true; w.high = high; spout(); splash(w.dir, 1) }
      if (t > 7.3 || duck) {
        // 還沒噴就被船逼下去：不算完成，等有空間再浮上來
        const again = w.asked && !w.blown
        w.show = -1
        w.wanted = again ? 8 : 0
        w.asked = again
        w.rest = 15 + rand() * 12
        w.blown = false
      }
    }
    const fast = Math.min(1, dt * (duck ? 10 : 12))
    if (duck) { high = -0.2; pitch = curl = flip = 0 }
    w.high += (high - w.high) * fast
    w.pitch += (pitch - w.pitch) * fast
    arch.value += (curl - arch.value) * fast
    kick.value += (flip - kick.value) * fast
    const beats = w.mesh.geometry.attributes.aSwim as THREE.InstancedBufferAttribute
    beats.setXY(0, beats.getX(0) + dt * (still ? 0.3 : 1.7 + w.speed * 6), duck ? 0.25 : 1)
    beats.needsUpdate = true
    // 頭、中、尾三處都不能碰到海床，低頭時頭會更低
    const under = Math.min(swim(w.dir), swim(probe.copy(w.dir).addScaledVector(w.fwd, 0.085).normalize()), swim(probe.copy(w.dir).addScaledVector(w.fwd, -0.09).normalize()))
    const dip = Math.max(0, -w.pitch) * 0.25 + arch.value * 0.07 + Math.max(0, w.pitch) * 0.24
    const radius = Math.max(SEA + w.high, SEA - under + 0.077 + dip)
    a.copy(w.fwd).addScaledVector(w.dir, Math.tan(w.pitch)).normalize()
    pose(w.mesh.instanceMatrix.array as Float32Array, 0, w.dir, radius, a, 1)
    w.mesh.instanceMatrix.needsUpdate = true
    w.pick.position.copy(w.dir).multiplyScalar(radius)
    w.pick.scale.setScalar(0.2)
  }

  // ── 海龜打招呼
  /** 正在跳的魚經過的地方，海龜不要游進去 */
  const offLeaps = (d: V3) => {
    let gap = 9
    for (const l of leaps) if (l.fish >= 0) for (let k = 0; k <= 1; k += 0.5) {
      const far = middle.lerpVectors(l.from, l.to, k).normalize().distanceTo(d)
      if (far < gap) { gap = far; near_.copy(middle) }
    }
    return gap - 0.045
  }
  const middle = vec(), near_ = vec()
  const turtleRoom = (d: V3) => Math.min(swim(d), Math.max(0, offLeaps(d) - TURTLE) * 5, Math.max(0, offPier(d) - TURTLE) * 5, Math.max(0, offBoat(d) - TURTLE) * 5, Math.max(0, offClusters(d) - TURTLE) * 5, Math.max(0, offWhale(d) - TURTLE) * 5)
  /** 人或船旁邊、隔著大約一個海龜身長的空水域；偏好在視線前方 */
  const berthFor = (facing: V3) => {
    let best = 9
    const wet = sailing ? 0.145 : 0.1
    c.crossVectors(visitor, facing)
    for (let far = 0.06; far < 0.4; far += 0.014) for (let i = 0; i < 20; i++) {
      const t = (i / 20) * TAU
      trial.copy(visitor).addScaledVector(facing, Math.cos(t) * far).addScaledVector(c, Math.sin(t) * far).normalize()
      const cost = far + 0.035 * (1 - Math.cos(t))
      if (cost >= best || swim(trial) < wet || dot(trial, visitor) < TURTLE + 0.045) continue
      if (offPier(trial) < TURTLE + 0.03 || offBoat(trial) < TURTLE + 0.04 || offWhale(trial) < TURTLE + 0.08 || offClusters(trial) < TURTLE + 0.02 || offLeaps(trial) < TURTLE + 0.01) continue
      if (open(trial, TURTLE) < 0.075) continue
      // 中間隔著船或帆就看不到了，除非人就在船上
      let hidden = 0
      if (!sailing) for (const k of [0.35, 0.55, 0.75]) if (offBoat(probe.lerpVectors(visitor, trial, k).normalize()) < 0.012) hidden = 0.2
      if (cost + hidden >= best) continue
      best = cost + hidden
      turtle.spot.copy(trial)
    }
    return best < 9
  }
  const greet = () => {
    const t = turtle
    t.t = 0
    if (!berthFor(looking)) { ring(t.dir, 0.14, 0, 2.2); return }
    // 中間有路就游過去，沒有就潛下去再從旁邊浮上來
    let way = t.dir.angleTo(t.spot) < 0.42
    for (let k = 0.1; k < 1 && way; k += 0.1) if (turtleRoom(trial.lerpVectors(t.dir, t.spot, k).normalize()) < 0.05) way = false
    t.step = way ? 'go' : 'sink'
  }
  const looking = vec(0, 0, 1)
  /** 朝目標轉身，回傳還差多少角度 */
  const face = (r: Roamer, to: V3, rate: number, dt: number) => {
    aim.subVectors(to, r.dir)
    roamSide.crossVectors(r.fwd, r.dir)
    const turn = Math.atan2(aim.dot(roamSide), aim.dot(r.fwd))
    r.fwd.addScaledVector(roamSide, Math.max(-rate, Math.min(rate, turn * 5)) * dt).addScaledVector(r.dir, -r.fwd.dot(r.dir)).normalize()
    return turn
  }

  const moveTurtle = (dt: number) => {
    const t = turtle
    t.mesh.visible = t.dir.angleTo(visitor) < SIGHT / R + 0.05
    if (!t.mesh.visible) { t.step = 'none'; return }
    const gap = offBoat(t.dir) - TURTLE
    // 船開過來：放棄打招呼，貼著海床躲到船底下
    const duck = gap < 0.03 + (hull.speed * 0.8) / R
    if (duck && t.step !== 'none' && t.step !== 'away' && hull.speed > 0.03) t.step = 'none'
    // 水太淺躲不到船底下：直接游回深水
    if (duck && t.step === 'none' && gap < 0.03 + (hull.speed * 0.5) / R && swim(t.dir) < 0.152) { t.step = 'away'; t.t = 0; t.spot.copy(t.haven) }
    t.t += dt
    t.safe = t.step === 'go' || (!sailing && swim(t.dir) < 0.15) ? 0.095 : 0.15
    let up = 0, shrink = 1
    if (t.step === 'hello') {
      up = smooth(0, 0.9, t.t) * smooth(4.6, 3.7, t.t)
      // 轉過來看著人
      face(t, visitor, 2.4, dt)
      t.speed *= 1 - dt * 3
      if (t.t > 4.7) { t.step = 'none'; t.home = t.dir.clone().lerp(t.home, 0.5).normalize() }
    } else if (t.step === 'go') {
      // 路線已經確認過是空的，直直游過去
      const left = face(t, t.spot, 3.8, dt)
      const pace = (still ? 0.06 : Math.min(0.5, 0.05 + t.dir.angleTo(t.spot) * 2.6)) * Math.max(0.05, 1 - Math.abs(left))
      t.speed += (pace - t.speed) * Math.min(1, dt * 5)
      t.dir.addScaledVector(t.fwd, (t.speed * dt) / R).normalize()
      t.fwd.addScaledVector(t.dir, -t.fwd.dot(t.dir)).normalize()
      if (t.dir.angleTo(t.spot) < 0.016) { t.step = 'hello'; t.t = 0; ring(t.spot, 0.16, 0.5, 2.2); ring(t.spot, 0.2, 1.1, 2.4) }
      else if (t.t > 5) { t.step = 'sink'; t.t = 0 }
    } else if (t.step === 'sink' || t.step === 'away') {
      const quick = t.step === 'away' ? 3 : 1
      shrink = smooth(0.55, 0.05, t.t * quick)
      if (t.t * quick > 0.6) { t.dir.copy(t.spot); t.fwd.addScaledVector(t.dir, -t.fwd.dot(t.dir)).normalize(); t.deep = SEA - Math.min(0.075, swim(t.dir) - 0.05); t.step = quick > 1 ? 'none' : 'hello'; t.t = 0 }
    } else {
      const goal = still ? null : curious(t, 0.3, turtleRoom)
      roam(t, dt, phase + 40, goal, still ? 0.012 : duck ? 0.14 : 0.06, turtleRoom, 0.12)
    }
    t.size += (shrink - t.size) * Math.min(1, dt * (t.step === 'away' ? 25 : 9))
    const hi = smooth(0.35, 1, up)
    wave.value = still ? hi * 0.4 : hi
    t.tilt += (up * 0.24 - t.tilt) * Math.min(1, dt * (duck ? 14 : 6))
    const beats = t.mesh.geometry.attributes.aSwim as THREE.InstancedBufferAttribute
    beats.setX(0, beats.getX(0) + dt * (still ? 0.5 : 2.4 + t.speed * 14))
    beats.needsUpdate = true
    const want = duck ? SEA - 0.3 : SEA - 0.078 + up * 0.09
    t.deep += (want - t.deep) * Math.min(1, dt * (duck ? 11 : 4))
    if (t.deep + 0.05 > SEA - 0.04) shove(t.dir, offBoat(t.dir), TURTLE + 0.004)
    shove(t.dir, offPier(t.dir), TURTLE + 0.004)
    shove(t.dir, offWhale(t.dir), TURTLE + 0.004)
    const jumping = offLeaps(t.dir)
    if (jumping < TURTLE) { dot(t.dir, near_); shove(t.dir, jumping, TURTLE) }
    // 肚子與划水的鰭都不碰海床；龜殼和頭也不會頂到船底
    t.deep = Math.max(SEA - swim(t.dir) + 0.05 + t.tilt * 0.08, t.deep)
    a.copy(t.fwd).addScaledVector(t.dir, t.tilt).normalize()
    // 真的來不及躲：縮進船底看不到的地方
    if (t.deep > SEA - 0.095) t.size = Math.min(t.size, Math.max(0, offBoat(t.dir) / TURTLE))
    pose(t.mesh.instanceMatrix.array as Float32Array, 0, t.dir, t.deep, a, 1.15 * Math.max(0.01, t.size))
    t.mesh.instanceMatrix.needsUpdate = true
    t.pick.position.copy(t.dir).multiplyScalar(t.deep)
    t.pick.scale.setScalar(0.11)
  }

  const moveJellies = () => {
    jellies.visible = false
    for (const k of clusters) if (k.dir.angleTo(visitor) < SIGHT / R + 0.12) jellies.visible = true
    if (!jellies.visible) return
    const array = jellies.instanceMatrix.array as Float32Array
    for (let i = 0; i < JELLIES; i++) {
      const j = drift[i], q = phase * 0.05 + j.seed
      side.set(j.home.y, j.home.z, j.home.x).cross(j.home).normalize()
      b.crossVectors(side, j.home)
      j.dir.copy(j.home).addScaledVector(side, Math.sin(q) * 0.01).addScaledVector(b, Math.cos(q * 1.3) * 0.01).normalize()
      a.copy(b).addScaledVector(j.dir, Math.sin(q * 3) * 0.15).normalize()
      pose(array, i, j.dir, SEA - j.top - (j.play * (1 + Math.sin(phase * 0.35 + j.seed))) / 2, a, j.s)
    }
    jellies.instanceMatrix.needsUpdate = true
  }

  return {
    root, spots, ground, pier, hull,
    pierDir: pier.dir, pierHeading: pier.heading, berth: pier.berth, deck: pier.deck,
    splash,
    depth: column,
    follow: (fn) => { followers.push(fn) },
    get time() { return phase },
    get makeWay() { return whale.squeezed ? whale.dir : null },
    setClear(amount) {
      clear = Math.min(1, Math.max(0, amount))
      tide.uClear.value = clear
      water.visible = life.visible = clear > 0.001
      if (clear < 0.001) rings.visible = drops.visible = false
    },
    update(f) {
      still = f.still
      const dt = Math.min(f.dt, 0.05)
      phase += dt * (still ? 0.35 : 1)
      tide.uTime.value = phase
      tide.uNight.value = f.night
      glass.material.emissiveIntensity = f.night * (2.6 + Math.sin(phase * 7) * 0.12)
      glow.visible = f.night > 0.02
      for (const fn of followers) fn(f, dt)
      if (clear < 0.001) return
      visitor.copy(f.walker.up)
      looking.copy(f.walker.forward)
      sailing = f.mode === 'sail'
      moveWhale(dt)
      moveTurtle(dt)
      moveJellies()
      moveFish(dt)
      tide.uFocus.value.copy(visitor).multiplyScalar(SEA)
      drops.visible = phase < spray
      rings.visible = phase < stir || pier.dir.angleTo(visitor) < 0.75
    },
  }
}
