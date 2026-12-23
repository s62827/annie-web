import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Ground } from './ground'
import { at, live, mat, patch as blend, R, rng, SEA, sites, smooth, stand } from './terrain'
import type { Frame, Part, Spot } from './types'

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm'
/** 雲要讓開的區域：方向與半徑（弧度），星球本地座標 */
export type Zone = { dir: THREE.Vector3; radius: number }

const BASE = 13 // 平常就在的雲
const MORE = 11 // 變陰才長出來的雲
const N = BASE + MORE
const NEAR = 6 // 旅人身邊的雨用幾組雨滴
const SLOTS = N + NEAR
const DROPS = 190 // 每組幾滴
const SPLASHES = 420
const SPROUTS = 200
const BOLTS = 4
const PATCHES = 3
const BOWS = 3

const FALL = 1.35 // 雨滴落下的速度，星球單位／秒
const POUR = 9 // 點一次下幾秒
const GAP = 0.62 // 兩道閃電最少隔多久，保證任何一秒內不超過兩次
const NEVER = 1e9
const AROUND = 1.5 // 旅人身邊下雨的範圍

const kinds: Record<WeatherKind, { cloud: number; rain: number; dark: number; storm: number }> = {
  clear: { cloud: 0, rain: 0, dark: 0, storm: 0 },
  cloudy: { cloud: 0.6, rain: 0, dark: 0.2, storm: 0 },
  rain: { cloud: 0.85, rain: 0.75, dark: 0.55, storm: 0 },
  storm: { cloud: 1, rain: 1, dark: 0.88, storm: 1 },
}

type Cloud = {
  dir: THREE.Vector3; r: number; lat: number; speed: number; size: number
  /** 出現的順序，0 最早；平常的雲是 -1 */
  rank: number
  first: number; count: number
  /** 雲底的半長與半寬 */
  a: number; b: number
  show: number; dark: number; swell: number; pour: number; glow: number
  squash: number; push: number; shiver: number
  /** 被點之後：雨從 from 下到 until，結束後要不要有彩虹 */
  from: number; until: number; bow: boolean
  raining: boolean; drip: number; sow: number
}

const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt))
/** 閃光的亮度曲線：柔和升起，再慢慢退去 */
const flare = (age: number) => (age < 0 ? 0 : age < 0.09 ? smooth(0, 0.09, age) : Math.exp(-(age - 0.09) / 0.17))

/** 地標正面：從太空看過去，視線會穿過地標南側上空 */
const faces = (): Zone[] =>
  Object.values(sites).map((s) => ({
    dir: s.dir.clone().addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(stand(s.dir)), 0.24).normalize(),
    radius: 0.2,
  }))

// ---------------------------------------------------------------- 形狀

/** 一團雲朵：低面數的球，底部壓平 */
function puffShape() {
  const g = new THREE.IcosahedronGeometry(1, 1)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.4) p.setY(i, -0.4 + (p.getY(i) + 0.4) * 0.12)
  return g
}

/** 一道閃電，高度 0 到 1，斷面是菱形。mid 是中心線，用來變細 */
function boltShape() {
  const pos: number[] = [], mid: number[] = [], nor: number[] = []
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const limb = (pts: number[][]) => {
    const corner = (k: number, s: number) => {
      const [x, y, z, w] = pts[k]
      const t = (s * Math.PI) / 2
      return [x + Math.cos(t) * w, y, z + Math.sin(t) * w * 0.8]
    }
    for (let k = 0; k < pts.length - 1; k++)
      for (let s = 0; s < 4; s++) {
        const quad: [number, number][] = [[k, s], [k + 1, s], [k, s + 1], [k, s + 1], [k + 1, s], [k + 1, s + 1]]
        for (let t = 0; t < 6; t += 3) {
          const tri = quad.slice(t, t + 3)
          a.fromArray(corner(...tri[0])); b.fromArray(corner(...tri[1])); c.fromArray(corner(...tri[2]))
          b.sub(a); c.sub(a)
          b.cross(c).normalize()
          for (const [q, e] of tri) {
            pos.push(...corner(q, e))
            mid.push(...pts[q].slice(0, 3))
            nor.push(b.x, b.y, b.z)
          }
        }
      }
  }
  limb([
    [0.02, 1, 0, 0.022], [0.1, 0.83, 0.02, 0.026], [0.015, 0.79, 0, 0.028], [-0.075, 0.6, -0.02, 0.024], [0.035, 0.55, 0.01, 0.026],
    [0.095, 0.38, 0.02, 0.019], [0.005, 0.335, 0, 0.02], [-0.045, 0.17, -0.015, 0.013], [0.015, 0.14, 0, 0.012], [0, 0, 0, 0.001],
  ])
  limb([[-0.06, 0.62, -0.01, 0.014], [-0.17, 0.5, -0.05, 0.013], [-0.115, 0.465, -0.05, 0.012], [-0.21, 0.27, -0.09, 0.001]])
  limb([[0.09, 0.4, 0.02, 0.012], [0.19, 0.29, 0.06, 0.01], [0.155, 0.265, 0.06, 0.009], [0.23, 0.13, 0.09, 0.001]])
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('mid', new THREE.Float32BufferAttribute(mid, 3))
  return g
}

/** 水花：一圈漣漪加上四顆彈起的水珠。part 0 是漣漪（edge 內外緣），1 是水珠 */
function splashShape() {
  const pos: number[] = [], part: number[] = [], edge: number[] = []
  const SIDES = 11
  for (let i = 0; i < SIDES; i++) {
    const p = (k: number) => [Math.cos((k / SIDES) * Math.PI * 2), 0, Math.sin((k / SIDES) * Math.PI * 2)]
    const a = p(i), b = p(i + 1)
    pos.push(...a, ...a, ...b, ...b, ...a, ...b)
    edge.push(0, 1, 0, 0, 1, 1)
    part.push(0, 0, 0, 0, 0, 0)
  }
  const bead = new THREE.OctahedronGeometry(1).attributes.position
  for (let k = 0; k < 4; k++)
    for (let i = 0; i < bead.count; i++) {
      pos.push(bead.getX(i), bead.getY(i) * 1.7, bead.getZ(i))
      part.push(1)
      edge.push(k)
    }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1))
  g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1))
  return g
}

/** 雨後冒出來的小草和花。petal 1 的部分用每株自己的顏色 */
function sproutShape() {
  const parts: THREE.BufferGeometry[] = []
  const add = (g: THREE.BufferGeometry, color: string, petal: number) => {
    const flat = g.index ? g.toNonIndexed() : g
    const n = flat.attributes.position.count
    const c = new THREE.Color(color)
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(col, i * 3)
    flat.setAttribute('color', new THREE.BufferAttribute(col, 3))
    flat.setAttribute('petal', new THREE.BufferAttribute(new Float32Array(n).fill(petal), 1))
    flat.deleteAttribute('uv')
    // 法線大致朝上，亮度才會和地面一致，不會變成黑點
    const nor = flat.attributes.normal
    for (let i = 0; i < n; i++) nor.setXYZ(i, nor.getX(i) * 0.4, 1, nor.getZ(i) * 0.4)
    parts.push(flat)
  }
  for (let k = 0; k < 4; k++) {
    const t = k * 1.7
    add(new THREE.ConeGeometry(0.0055, 0.034 + (k % 2) * 0.012, 3).translate(0, 0.016, 0).rotateZ(0.42).rotateY(t), k % 2 ? '#6fc28e' : '#8fd39a', 0)
  }
  add(new THREE.CylinderGeometry(0.002, 0.003, 0.05, 3).translate(0, 0.025, 0), '#6fc28e', 0)
  for (let k = 0; k < 5; k++)
    add(new THREE.OctahedronGeometry(1).scale(0.0125, 0.0045, 0.0085).translate(0.0125, 0, 0).rotateZ(0.3).rotateY((k / 5) * Math.PI * 2).translate(0, 0.052, 0), '#ffffff', 1)
  add(new THREE.OctahedronGeometry(0.0075).translate(0, 0.056, 0), '#ffd873', 0.001)
  return mergeGeometries(parts)
}

/** 閃電照亮的地面：每一片是同心圓，落雷時才貼到地形上 */
const RINGS = 6
function patchShape() {
  const spokes = 20
  const idx: number[] = [], plan: number[] = []
  const per = 1 + RINGS * spokes
  for (let p = 0; p < PATCHES; p++) {
    const o = p * per
    plan.push(0, 0)
    for (let r = 1; r <= RINGS; r++)
      for (let s = 0; s < spokes; s++) {
        const t = ((s + r * 0.5) / spokes) * Math.PI * 2
        plan.push((Math.cos(t) * r) / RINGS, (Math.sin(t) * r) / RINGS)
      }
    for (let r = 0; r < RINGS; r++)
      for (let s = 0; s < spokes; s++) {
        const n = (s + 1) % spokes
        const out0 = o + 1 + r * spokes + s, out1 = o + 1 + r * spokes + n
        if (!r) idx.push(o, out1, out0)
        else {
          const in0 = out0 - spokes, in1 = out1 - spokes
          idx.push(in0, out1, out0, in0, in1, out1)
        }
      }
  }
  const g = new THREE.BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(per * PATCHES * 3), 3))
  g.setAttribute('plan', new THREE.Float32BufferAttribute(plan, 2))
  g.setAttribute('born', new THREE.BufferAttribute(new Float32Array(per * PATCHES * 2).fill(-NEVER), 2))
  return { g, per }
}

// ---------------------------------------------------------------- 天氣

export function createWeather(ground: Ground) {
  const rand = rng(44)
  const root = new THREE.Group()
  root.name = 'weather'
  const state = { cloud: 0, rain: 0, flash: 0, wet: 0 }

  // 共用的即時參數
  const uClock = { value: 0 }, uNight = { value: 0 }
  /** 距離 1 的地方，一個 CSS 像素有多寬 */
  const uPx = { value: 0.0006 }
  const eye = new THREE.Vector3(0, 0, 12), uEye = { value: eye } // 鏡頭在星球本地的位置
  let clock = 0

  const v = new THREE.Vector3(), w = new THREE.Vector3(), east = new THREE.Vector3(), south = new THREE.Vector3()
  const move = new THREE.Vector3()
  const basis = new THREE.Matrix4(), local = new THREE.Matrix4(), full = new THREE.Matrix4()
  const size2 = new THREE.Vector2(), col = new THREE.Color(), quat = new THREE.Quaternion(), one = new THREE.Vector3()

  /** 某方向的東與南，和 stand() 相同但不配置記憶體 */
  const axes = (up: THREE.Vector3) => {
    east.set(up.z, 0, -up.x).normalize()
    south.crossVectors(east, up)
  }

  // ---------- 雲：全部的雲朵共用一個 InstancedMesh
  const clouds: Cloud[] = []
  const puffs: { m: THREE.Matrix4; x: number; y: number; z: number; core: number; tone: number; beat: number }[] = []
  for (let i = 0; i < N; i++) {
    const extra = i >= BASE, k = i - BASE
    const n = 4 + ((rand() * 3) | 0)
    const long = 0.12 + n * 0.038 + rand() * 0.03
    const first = puffs.length
    const lift = rand() * 0.6
    for (let j = 0; j <= n; j++) {
      // 中間大、兩端小，最後一顆疊在上面
      const top = j === n
      const u = top ? (rand() - 0.5) * 0.7 : (j / (n - 1)) * 2 - 1
      const s = (top ? 0.17 : 0.225 - Math.abs(u + (lift - 0.3) * 0.5) * 0.085) * (0.88 + rand() * 0.22)
      const x = u * long, z = top ? 0 : ((j % 2) - 0.5) * 0.1 + (rand() - 0.5) * 0.05
      const y = top ? 0.1 : s * 0.36 - 0.06
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28),
        new THREE.Vector3(s * 1.08, s * 0.94, s),
      )
      puffs.push({ m, x, y, z, core: 1 - Math.abs(u) * 0.55, tone: 0.97 + rand() * 0.06, beat: rand() * 6.28 })
    }
    const lat = extra ? -46 + rand() * 100 : -50 + rand() * 105
    const dir = at(lat, extra ? k * (360 / MORE) + 11 + rand() * 12 : i * 27.7 + rand() * 14)
    clouds.push({
      dir, r: R * (1.31 + rand() * 0.075), lat: (lat * Math.PI) / 180, speed: 0.011 + rand() * 0.017,
      size: (extra ? 1 : 0.84) + rand() * 0.28, rank: extra ? k / MORE : -1,
      first, count: n + 1, a: long + 0.05, b: 0.13,
      show: extra ? 0 : 1, dark: 0, swell: 0, pour: 0, glow: 0, squash: 0, push: 0, shiver: 0,
      from: NEVER, until: -NEVER, bow: false, raining: false, drip: 0, sow: 0,
    })
  }
  const glows = new THREE.InstancedBufferAttribute(new Float32Array(puffs.length), 1)
  const puffGeo = puffShape()
  puffGeo.setAttribute('aGlow', glows)
  const cloudMat = mat('#ffffff', { roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.13 })
  const uGlow = { value: new THREE.Color('#ffe9c4') }
  cloudMat.onBeforeCompile = (s) => {
    s.uniforms.uGlow = uGlow
    s.uniforms.uNight = uNight
    s.uniforms.uAir = live.uAir
    s.uniforms.uEye = uEye
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow, vUnder; uniform vec3 uEye;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 home = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
        vGlow = aGlow; vUnder = smoothstep(.2, -.5, dot(normalize(uEye - home), normalize(home)));`)
    // 從裡面透出來的光：正對鏡頭的面最亮，邊緣還看得到雲的顏色
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow, vUnder; uniform vec3 uGlow, uAir; uniform float uNight;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= diffuseColor.rgb;
        float core = max(dot(normal, normalize(vViewPosition)), 0.);
        // 從地面仰望時，陽光會透過雲；少了這層，雲底只剩灰色
        totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(1.), uAir, .35) * vUnder * (.2 + .24 * core) * (1. - .85 * uNight);
        totalEmissiveRadiance += uGlow * vGlow * (.18 + .9 * core * core);`)
  }
  const sky = new THREE.InstancedMesh(puffGeo, cloudMat, puffs.length)
  sky.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  sky.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(puffs.length * 3), 3).setUsage(THREE.DynamicDrawUsage)
  glows.setUsage(THREE.DynamicDrawUsage)
  sky.castShadow = true
  sky.frustumCulled = false
  sky.onBeforeRender = (renderer, _s, camera) => {
    renderer.getDrawingBufferSize(size2)
    uPx.value = (2 * renderer.getPixelRatio()) / (camera.projectionMatrix.elements[5] * size2.y)
    root.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld))
  }
  root.add(sky)

  // ---------- 點擊判定：看不見的橢球，不畫也不花 draw call
  const pickMat = new THREE.MeshBasicMaterial({ visible: false })
  const pickGeo = new THREE.IcosahedronGeometry(1, 1)
  const picks = clouds.map((c) => {
    const m = new THREE.Mesh(pickGeo, pickMat)
    m.name = 'cloud-pick'
    m.scale.set(c.a + 0.16, 0.26, 0.28)
    root.add(m)
    return m
  })

  // ---------- 雨
  const vec4s = (n: number, ...d: [number, number, number, number]) => Array.from({ length: n }, () => new THREE.Vector4(...d))
  /** uA：方向與雲底高度；uB：開始、停止、半長、半寬；uC：密度、位移 u v、是否跟著旅人 */
  const uA = { value: vec4s(SLOTS, 0, 1, 0, 4) }, uB = { value: vec4s(SLOTS, NEVER, -NEVER, 0.4, 0.2) }, uC = { value: vec4s(SLOTS, 0, 0, 0, 0) }
  const axesGlsl = `
    void axes(vec3 up, out vec3 e, out vec3 s){ e = normalize(vec3(up.z, 0., -up.x) + 1e-5); s = cross(e, up); }`
  const rainGeo = new THREE.InstancedBufferGeometry()
  {
    // 風箏形的雨絲：x 是左右，y 是頭（0）到尾（1）
    rainGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0.22, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, -1, 0.22, 0], 3))
    const seed = new Float32Array(SLOTS * DROPS * 4), slot = new Float32Array(SLOTS * DROPS)
    for (let i = 0; i < slot.length; i++) {
      slot[i] = Math.floor(i / DROPS)
      for (let k = 0; k < 4; k++) seed[i * 4 + k] = rand()
    }
    rainGeo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4))
    rainGeo.setAttribute('slot', new THREE.InstancedBufferAttribute(slot, 1))
    rainGeo.instanceCount = 0
  }
  const rainMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uClock, uNight, uPx, uA, uB, uC },
    vertexShader: `
      attribute vec4 seed; attribute float slot; varying float vTail, vFade;
      uniform vec4 uA[${SLOTS}], uB[${SLOTS}], uC[${SLOTS}]; uniform float uClock, uPx;
      ${axesGlsl}
      void main(){
        int k = int(slot + .5);
        vec4 A = uA[k], B = uB[k], C = uC[k];
        float low = ${(SEA - 0.03).toFixed(4)}, head = A.w - .05 * (1. - C.w), tall = head - low;
        float T = tall / (${FALL.toFixed(2)} * (.86 + .28 * seed.w));
        float turn = uClock / T + seed.z, p = fract(turn), lap = floor(turn);
        // 只畫在下雨期間離開雲的雨滴，開始與結束都有前後
        float born = uClock - p * T;
        float on = step(B.x, born) * step(born, B.y) * step(seed.w, C.x);
        vec2 s = fract(seed.xy + lap * vec2(.618, .381) * (1. - C.w) + C.yz) * 2. - 1.;
        vec2 disc = s * sqrt(1. - s.yx * s.yx * .5);
        vec2 o = mix(disc * B.zw, s * B.zw, C.w);
        vec3 e, z; axes(A.xyz, e, z);
        vec3 d = normalize(A.xyz + (e * o.x + z * o.y) / A.w);
        float r = head - tall * p * (.72 + .28 * p);
        float len = mix(.07, .15, seed.y) * mix(1., 1.7, C.x > 0. ? smoothstep(4., 12., length(modelViewMatrix[3].xyz)) : 0.);
        vec3 a = (modelViewMatrix * vec4(d * r, 1.)).xyz, b = (modelViewMatrix * vec4(d * (r + len), 1.)).xyz;
        float scale = length(modelViewMatrix[0].xyz);
        vec3 c = mix(a, b, position.y);
        float px = -c.z * uPx, wide = .0029 * scale;
        vec3 side = normalize(cross(b - a, a));
        c += side * position.x * clamp(wide, px * 1.05, px * 1.9); // 太近的雨滴不要變成冰柱
        vTail = position.y;
        // 太靠近鏡頭的雨滴淡掉，旅人身邊的雨在範圍邊緣也淡掉
        float edge = mix(1., 1. - smoothstep(.72, 1., max(abs(s.x), abs(s.y))), C.w);
        vFade = on * edge * smoothstep(.15, .6, -c.z) * mix(.75, 1., seed.y) * smoothstep(0., .06, p);
        gl_Position = projectionMatrix * vec4(c, 1.) * on;
      }`,
    fragmentShader: `
      varying float vTail, vFade; uniform float uNight;
      void main(){
        vec3 c = mix(vec3(.72, .89, 1.), vec3(.36, .62, .88), smoothstep(.0, .6, vTail));
        c *= mix(1., .62, uNight);
        gl_FragColor = vec4(c, vFade * mix(.95, .28, vTail) * mix(1., .8, uNight));
        #include <colorspace_fragment>
      }`,
  })
  const rain = new THREE.Mesh(rainGeo, rainMat)
  rain.renderOrder = 4

  // ---------- 水花與漣漪：環狀緩衝，生出來之後都在頂點著色器裡動
  const splashGeo = splashShape()
  const splashPos = new THREE.InstancedBufferAttribute(new Float32Array(SPLASHES * 3), 3).setUsage(THREE.DynamicDrawUsage)
  const splashInfo = new THREE.InstancedBufferAttribute(new Float32Array(SPLASHES * 4).fill(-NEVER), 4).setUsage(THREE.DynamicDrawUsage)
  splashGeo.setAttribute('spot', splashPos)
  splashGeo.setAttribute('info', splashInfo) // 出生時間、是否在海上、大小、角度
  splashGeo.instanceCount = SPLASHES
  const splash = new THREE.Mesh(splashGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uClock, uNight, uPx },
    vertexShader: `
      attribute float part, edge; attribute vec3 spot; attribute vec4 info; varying float vA;
      uniform float uClock, uPx;
      ${axesGlsl}
      void main(){
        float t = (uClock - info.x) / mix(.42, .85, info.y * (1. - part));
        vec3 up = normalize(spot), e, z; axes(up, e, z);
        float scale = length(modelViewMatrix[0].xyz);
        float px = -(modelViewMatrix * vec4(spot, 1.)).z * uPx / scale;
        float size = max(info.z, px * 5.5), k = 1. - (1. - t) * (1. - t);
        vec3 p;
        if (part < .5) {
          float r = size * (.15 + .95 * k), thick = max(size * .16, px * 1.1) * (1. - t * .6);
          p = (e * position.x + z * position.z) * (r - thick * (1. - edge));
          vA = (1. - t) * (1. - t) * mix(.4, .85, info.y);
        } else {
          float a = info.w + edge * 1.62;
          float h = (2.3 + sin(edge * 4. + info.w) * .7) * (1. - info.y * .35);
          p = (e * cos(a) + z * sin(a)) * size * .8 * k + up * size * h * t * (1.1 - t);
          p += (e * position.x + up * position.y + z * position.z) * max(size * .075, px * .6) * (1. - t * t);
          vA = .95 * smoothstep(1., .7, t);
        }
        float on = step(0., t) * step(t, 1.) * step(.004, vA);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(spot + p, 1.) * on;
      }`,
    fragmentShader: `
      varying float vA; uniform float uNight;
      void main(){
        gl_FragColor = vec4(vec3(.88, .96, 1.) * mix(1., .6, uNight), vA);
        #include <colorspace_fragment>
      }`,
  }))
  splash.renderOrder = 3
  let splashAt = 0
  const drop = (d: THREE.Vector3, size: number) => {
    const g = ground.radius(d), sea = g < SEA
    const o = splashAt = (splashAt + 1) % SPLASHES
    const r = sea ? SEA + 0.004 : g + 0.002
    splashPos.setXYZ(o, d.x * r, d.y * r, d.z * r)
    splashInfo.setXYZW(o, clock, sea ? 1 : 0, size * (sea ? 1.35 : 0.85) * (0.75 + rand() * 0.5), rand() * 6.28)
    splashPos.needsUpdate = splashInfo.needsUpdate = true
    splashUntil = clock + 1
  }
  let splashUntil = -1

  // ---------- 雨後的花草
  const sproutGeo = sproutShape()
  const lives = new THREE.InstancedBufferAttribute(new Float32Array(SPROUTS * 3).fill(-NEVER), 3)
  sproutGeo.setAttribute('aLife', lives) // 出生、壽命、開不開花
  const sproutMat = blend(mat('#ffffff', { vertexColors: true, flatShading: false }), 'sprout', (s) => {
    s.uniforms.uClock = uClock
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aLife; attribute float petal; uniform float uClock;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = mix(color.rgb, instanceColor.rgb, step(.5, petal));')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float age = uClock - aLife.x;
        float g = clamp(age / .7, 0., 1.) - 1.;
        g = 1. + 2.7 * g * g * g + 1.7 * g * g; // 彈一下再站好
        g *= smoothstep(0., .08, age) * (1. - smoothstep(aLife.y - 5., aLife.y, age));
        float head = clamp((age - .35) / .6, 0., 1.) * aLife.z;
        if (petal > 0.) transformed = mix(vec3(0., .05, 0.), transformed, head);
        if (aLife.z < .5 && position.y > .045) transformed.y = min(transformed.y, .045);
        transformed *= g;`)
  })
  const sprouts = new THREE.InstancedMesh(sproutGeo, sproutMat, SPROUTS)
  sprouts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SPROUTS * 3), 3)
  sprouts.frustumCulled = false
  const petals = ['#fff6ee', '#ffb3a6', '#ffd98a', '#d9c2f5', '#ffffff'].map((h) => new THREE.Color(h))
  const flats = Object.values(sites)
  let sproutAt = 0, sproutUntil = -1
  const sow = (d: THREE.Vector3) => {
    const g = ground.radius(d), e = (g / R - 1) / 0.15
    if (e < 0.06 || e > 0.4) return
    ground.normal(d, w)
    if (w.dot(d) < 0.88) return
    for (const s of flats) if (d.angleTo(s.dir) < s.radius * 0.45) return
    const o = sproutAt = (sproutAt + 1) % SPROUTS
    axes(d)
    basis.makeBasis(east, d, south)
    const s = 0.8 + rand() * 0.55
    full.compose(w.copy(d).multiplyScalar(g - 0.003), quat.setFromRotationMatrix(basis), one.setScalar(s))
    sprouts.setMatrixAt(o, full.multiply(local.makeRotationY(rand() * 6.28)))
    sprouts.setColorAt(o, petals[(rand() * petals.length) | 0])
    const life = 20 + rand() * 12
    lives.setXYZ(o, clock, life, rand() < 0.5 ? 1 : 0)
    lives.needsUpdate = sprouts.instanceMatrix.needsUpdate = sprouts.instanceColor!.needsUpdate = true
    sproutUntil = Math.max(sproutUntil, clock + life)
  }

  // ---------- 閃電
  type Strike = { cloud: number; born: number; power: number; soft: boolean }
  const strikes: Strike[] = Array.from({ length: BOLTS }, () => ({ cloud: 0, born: -NEVER, power: 0, soft: false }))
  const queue = Array.from({ length: 10 }, () => ({ cloud: 0, at: NEVER, power: 1 }))
  const feet = new THREE.InstancedBufferAttribute(new Float32Array(BOLTS * 3), 3)
  const forms = new THREE.InstancedBufferAttribute(new Float32Array(BOLTS * 4).fill(-NEVER), 4) // 出生、高度、角度、強度
  const boltGeo = boltShape()
  boltGeo.setAttribute('foot', feet)
  boltGeo.setAttribute('form', forms)
  boltGeo.instanceCount = BOLTS
  const bolts = new THREE.Mesh(boltGeo, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uClock, uPx },
    vertexShader: `
      attribute vec3 mid, foot; attribute vec4 form; varying float vY, vLit; uniform float uClock, uPx;
      ${axesGlsl}
      void main(){
        float age = uClock - form.x, on = step(0., age) * step(age, .62);
        vec3 up = normalize(foot), e, z; axes(up, e, z);
        float scale = length(modelViewMatrix[0].xyz), px = -(modelViewMatrix * vec4(foot, 1.)).z * uPx / scale;
        // 亮完之後變細消失
        float thin = (1. - smoothstep(.24, .62, age)) * mix(.75, 1., form.w) * max(1., px * 2. / .026);
        vec3 p = mid + (position - mid) * thin;
        float c = cos(form.z), s = sin(form.z);
        p.xz = mat2(c, s, -s, c) * p.xz;
        vec3 n = vec3(c * normal.x - s * normal.z, normal.y, s * normal.x + c * normal.z);
        vec3 wn = normalize(mat3(modelViewMatrix) * (e * n.x + up * n.y + z * n.z));
        vLit = abs(dot(wn, normalize(vec3(-.55, .35, .75))));
        vY = mid.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(foot + e * p.x + z * p.z + up * p.y * form.y, 1.) * on;
        vY = p.y + smoothstep(0., .1, age) * 1.1 - 1.1;
      }`,
    fragmentShader: `
      varying float vY, vLit;
      void main(){
        if (vY < 0.) discard; // 從雲往下長
        gl_FragColor = vec4(mix(vec3(1., .72, .22), vec3(1., .97, .8), smoothstep(.12, .8, vLit)), 1.);
        #include <colorspace_fragment>
      }`,
  }))
  bolts.renderOrder = 1

  // 光暈：一片罩著整道閃電，一片在落點
  const haloGeo = new THREE.InstancedBufferGeometry()
  haloGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 1].flatMap((_, k) => [-1, -1, k, 1, -1, k, 1, 1, k, -1, -1, k, 1, 1, k, -1, 1, k]).slice(0, 36), 3))
  haloGeo.setAttribute('foot', feet)
  haloGeo.setAttribute('form', forms)
  haloGeo.instanceCount = BOLTS
  const flareGlsl = 'float flare(float a){ return a < 0. ? 0. : a < .09 ? smoothstep(0., .09, a) : exp(-(a - .09) / .17); }'
  const halo = new THREE.Mesh(haloGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uClock },
    vertexShader: `
      attribute vec3 foot; attribute vec4 form; varying vec2 vP; varying float vA; uniform float uClock;
      ${flareGlsl}
      void main(){
        float k = flare(uClock - form.x) * form.w, scale = length(modelViewMatrix[0].xyz);
        vec3 up = normalize(foot);
        vec3 a = (modelViewMatrix * vec4(foot, 1.)).xyz, b = (modelViewMatrix * vec4(foot + up * form.y, 1.)).xyz;
        vec3 c = mix(a, b, .5), axis = b - a, side = normalize(cross(axis, c));
        vP = position.xy; vA = k * mix(.34, .4, position.z);
        vec3 p = position.z < .5 ? c + axis * .68 * position.y + side * position.x * .4 * scale : a + vec3(position.xy, 0.) * .3 * scale;
        p += normalize(-p) * .06 * scale;
        gl_Position = projectionMatrix * vec4(p, 1.) * step(.01, k);
      }`,
    fragmentShader: `
      varying vec2 vP; varying float vA;
      void main(){
        float d = max(0., 1. - length(vP));
        gl_FragColor = vec4(vec3(1., .86, .58) * vA * d * d, 1.);
      }`,
  }))
  halo.frustumCulled = false
  halo.renderOrder = 6

  // 照亮地面：用底下的顏色相乘再加回去，才像真的被照到
  const { g: patchGeo, per } = patchShape()
  const patch = new THREE.Mesh(patchGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, uniforms: { uClock, uNight },
    vertexShader: `
      attribute vec2 plan, born; varying float vA; varying vec2 vP; uniform float uClock;
      ${flareGlsl}
      void main(){
        vP = plan; vA = flare(uClock - born.x) * born.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.) * step(.01, vA);
      }`,
    fragmentShader: `
      varying float vA; varying vec2 vP; uniform float uNight;
      void main(){
        float d = max(0., 1. - length(vP));
        gl_FragColor = vec4(vec3(1., .9, .66) * vA * d * d * mix(1.05, 3.6, uNight), 1.);
      }`,
  }))
  patch.renderOrder = 2
  let patchAt = 0

  // ---------- 彩虹
  const uBowA = { value: vec4s(BOWS, 0, 0, 0, 0) }, uBowB = { value: vec4s(BOWS, 0, 0, 0, 0) } // 中心與大小；透明度、展開、左右
  const bowGeo = new THREE.InstancedBufferGeometry()
  {
    const seg = 60, p: number[] = []
    for (let i = 0; i < seg; i++) {
      const a = i / seg, b = (i + 1) / seg
      p.push(a, 0, 0, a, 1, 0, b, 1, 0, a, 0, 0, b, 1, 0, b, 0, 0)
    }
    bowGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    bowGeo.setAttribute('bow', new THREE.InstancedBufferAttribute(new Float32Array(BOWS).map((_, i) => i), 1))
    bowGeo.instanceCount = BOWS
  }
  const bow = new THREE.Mesh(bowGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uBowA, uBowB },
    vertexShader: `
      attribute float bow; varying vec2 vP; varying vec2 vK; uniform vec4 uBowA[${BOWS}], uBowB[${BOWS}];
      void main(){
        vec4 A = uBowA[int(bow + .5)], B = uBowB[int(bow + .5)];
        float scale = length(modelViewMatrix[0].xyz);
        vec3 up = normalize(mat3(modelViewMatrix) * A.xyz), c = (modelViewMatrix * vec4(A.xyz, 1.)).xyz;
        vec3 look = normalize(-c);
        // 永遠面向鏡頭；拱頂朝當地的上方，正對星球時改朝畫面上方
        vec3 u = up - look * dot(up, look);
        u = normalize(u + vec3(0., 1., 0.) * smoothstep(.45, 0., length(u)));
        vec3 r = normalize(cross(u, look));
        float t = mix(-.13, 1.13, position.x) * 3.14159, w = mix(.8, 1., position.y);
        // 仰望時掛在雲的後面，俯瞰時浮到前面才不會被山切掉
        c += look * scale * mix(-.3, .35, smoothstep(-.2, .35, dot(up, look)));
        c += (r * -cos(t) * B.z + u * sin(t)) * w * A.w * scale;
        vP = position.xy; vK = B.xy;
        gl_Position = projectionMatrix * vec4(c, 1.) * step(.004, B.x);
      }`,
    fragmentShader: `
      varying vec2 vP, vK;
      void main(){
        vec3 c = mix(vec3(.62, .42, .95), vec3(.3, .66, 1.), smoothstep(.06, .26, vP.y));
        c = mix(c, vec3(.42, .86, .55), smoothstep(.26, .44, vP.y));
        c = mix(c, vec3(1., .92, .42), smoothstep(.44, .6, vP.y));
        c = mix(c, vec3(1., .58, .3), smoothstep(.6, .76, vP.y));
        c = mix(c, vec3(1., .32, .34), smoothstep(.76, .92, vP.y));
        float a = smoothstep(0., .22, vP.y) * smoothstep(1., .86, vP.y);
        a *= smoothstep(0., .26, vP.x) * smoothstep(1., .74, vP.x); // 兩端化開
        a *= smoothstep(vK.y, vK.y - .25, vP.x); // 從一端畫到另一端
        gl_FragColor = vec4(c, a * vK.x);
        #include <colorspace_fragment>
      }`,
  }))
  bow.renderOrder = 5
  const arcs = Array.from({ length: BOWS }, () => ({ cloud: 0, born: -NEVER, life: 0, side: 1 }))

  for (const o of [rain, splash, sprouts, bolts, halo, patch, bow]) {
    o.frustumCulled = false
    o.visible = false
    root.add(o)
  }

  // ---------------------------------------------------------------- 行為

  const amb = { cloud: 0, rain: 0, dark: 0, storm: 0 }
  let goal = kinds.clear, started = false, still = false
  let lastFlash = -NEVER, nextFar = NEVER, washed = false
  let zones: Zone[] = faces()
  let onLand = false, night = 0
  const walkerUp = new THREE.Vector3(0, 1, 0)
  const listeners: ((distance: number) => void)[] = []

  const plan = (cloud: number, when: number, power = 1) => {
    for (const q of queue) if (q.at === NEVER) {
      q.cloud = cloud
      q.at = when
      q.power = power
      return
    }
  }

  /** 雲底範圍內隨機一個方向 */
  const under = (c: Cloud, spread: number, out: THREE.Vector3) => {
    const t = rand() * 6.283, r = Math.sqrt(rand()) * spread
    const grow = c.size * (1 + c.swell)
    axes(c.dir)
    return out.copy(c.dir)
      .addScaledVector(east, (Math.cos(t) * r * c.a * grow) / c.r)
      .addScaledVector(south, (Math.sin(t) * r * c.b * grow) / c.r)
      .normalize()
  }

  const strike = (i: number, power: number) => {
    const c = clouds[i]
    let s = strikes[0], o = 0
    for (let k = 1; k < BOLTS; k++) if (strikes[k].born < s.born) { s = strikes[k]; o = k }
    s.cloud = i
    s.born = lastFlash = clock
    s.power = power
    s.soft = still
    const away = onLand ? c.dir.angleTo(walkerUp) * R : 4
    for (const cb of listeners) cb(away)
    if (still) return
    // 從其中一團雲朵的正下方劈出來，頂端才會藏在雲裡
    const p = puffs[c.first + ((rand() * (c.count - 1)) | 0)], grow = c.size * (1 + c.swell)
    axes(c.dir)
    v.copy(c.dir).addScaledVector(east, (p.x * grow) / c.r).addScaledVector(south, (p.z * grow) / c.r).normalize()
    const g = Math.max(ground.radius(v), SEA)
    feet.setXYZ(o, v.x * g, v.y * g, v.z * g)
    forms.setXYZW(o, clock, c.r - 0.02 - g, rand() * 6.28, power)
    feet.needsUpdate = forms.needsUpdate = true
    c.shiver = Math.max(c.shiver, 0.55)
    // 把光貼到落點附近的地形上
    const at0 = (patchAt = (patchAt + 1) % PATCHES) * per
    const pos = patchGeo.attributes.position, shape = patchGeo.attributes.plan, born = patchGeo.attributes.born
    axes(w.copy(v))
    const e0 = move.copy(east), s0 = south
    for (let k = at0; k < at0 + per; k++) {
      v.copy(w).addScaledVector(e0, shape.getX(k) * 0.2).addScaledVector(s0, shape.getY(k) * 0.2).normalize()
      const r = Math.max(ground.radius(v), SEA) + 0.006
      pos.setXYZ(k, v.x * r, v.y * r, v.z * r)
      born.setXY(k, clock, power)
    }
    pos.needsUpdate = born.needsUpdate = true
  }

  const poke = (i: number) => {
    const c = clouds[i]
    if (!c) return
    if (!still) {
      c.push -= 9
      c.shiver = 1
    }
    if (clock < c.until) {
      // 還在下：再劈一道
      plan(i, Math.max(clock + 0.28, c.from + 0.6))
      c.until = Math.max(c.until, clock + 2.4)
      return
    }
    c.from = clock + 1.15
    c.until = c.from + POUR
    c.bow = true
    plan(i, clock + 3 + rand() * 0.35)
    if (rand() < 0.65) plan(i, clock + 4.9 + rand() * 1.6)
  }

  const launchBow = (i: number) => {
    let a = arcs[0]
    for (const k of arcs) if (k.born < a.born) a = k
    a.cloud = i
    a.born = clock
    a.life = 12
    a.side = rand() < 0.5 ? 1 : -1
  }

  /** 讓雲慢慢飄，避開地標與彼此。wind 0 時只做避讓 */
  const drift = (dt: number, wind: number) => {
    for (let i = 0; i < N; i++) {
      const c = clouds[i]
      axes(c.dir)
      const lat = Math.asin(THREE.MathUtils.clamp(c.dir.y, -1, 1))
      move.copy(east).multiplyScalar(c.speed * wind * Math.cos(lat) * (1 - 0.88 * c.pour))
      move.addScaledVector(south, (lat - c.lat) * 0.03)
      const wide = (c.a * c.size) / c.r
      for (let k = 0; k < zones.length; k++) {
        const z = zones[k], gap = z.radius + wide * 0.9 - c.dir.angleTo(z.dir)
        if (gap <= 0) continue
        v.copy(c.dir).sub(z.dir)
        v.addScaledVector(c.dir, -v.dot(c.dir)).normalize()
        // 稍微往旁邊帶，迎面飄來的雲才不會卡住
        v.addScaledVector(south, v.dot(south) >= 0 ? 0.5 : -0.5)
        move.addScaledVector(v, Math.min(0.22, gap * 0.8))
      }
      for (let k = 0; k < N; k++) {
        const o = clouds[k]
        if (k === i || o.show < 0.1 || c.show < 0.1) continue
        const gap = wide + (o.a * o.size) / o.r - c.dir.angleTo(o.dir)
        if (gap <= 0) continue
        v.copy(c.dir).sub(o.dir)
        v.addScaledVector(c.dir, -v.dot(c.dir)).normalize()
        move.addScaledVector(v, Math.min(0.1, gap * 0.35))
      }
      c.dir.addScaledVector(move, dt).normalize()
      if (Math.abs(c.dir.y) > 0.9) { c.dir.y = Math.sign(c.dir.y) * 0.9; c.dir.normalize() }
    }
  }
  const settle = () => { for (let i = 0; i < 160; i++) drift(0.12, 0) }
  settle()

  // 旅人身邊的雨：雨滴固定在世界上，超出範圍就從另一邊補回來
  const near = { up: new THREE.Vector3(0, 1, 0), u: 0, v: 0, pour: 0, start: NEVER, stop: -NEVER, drip: 0, ready: false }
  const follow = (up: THREE.Vector3, on: boolean, dt: number) => {
    near.pour = damp(near.pour, on ? amb.rain : 0, 2, dt)
    if (on && near.stop < NEVER) { near.start = clock; near.stop = NEVER }
    else if (!on && near.stop === NEVER) near.stop = clock
    if (!near.ready) { near.up.copy(up); near.ready = true }
    axes(up)
    v.copy(up).sub(near.up)
    near.u = (near.u - (v.dot(east) * 4) / (AROUND * 2)) % 1
    near.v = (near.v - (v.dot(south) * 4) / (AROUND * 2)) % 1
    near.up.copy(up)
    for (let k = N; k < SLOTS; k++) {
      uA.value[k].set(up.x, up.y, up.z, 4.35)
      uB.value[k].set(near.start, near.stop, AROUND, AROUND)
      uC.value[k].set(near.pour, near.u + 1, near.v + 1, 1)
    }
    if (!on || clock < near.start + 0.7) return
    near.drip += dt * near.pour * 110
    while (near.drip > 1) {
      near.drip--
      const t = rand() * 6.283, r = Math.pow(rand(), 0.7) * 0.95
      drop(w.copy(up).addScaledVector(east, (Math.cos(t) * r) / R).addScaledVector(south, (Math.sin(t) * r) / R).normalize(), 0.02)
    }
  }

  const white = new THREE.Color('#ffffff'), slate = new THREE.Color('#7a8aac')

  const update = (f: Frame) => {
    const dt = Math.min(f.dt, 0.05)
    clock += dt
    uClock.value = clock
    still = f.still
    night = uNight.value = f.night
    onLand = f.mode !== 'orbit'
    walkerUp.copy(f.walker.up)

    // 大環境
    const snap = started ? dt : 1000
    started = true
    amb.cloud = damp(amb.cloud, goal.cloud, 0.7, snap)
    amb.dark = damp(amb.dark, goal.dark, 0.6, snap)
    amb.rain = damp(amb.rain, goal.rain * smooth(0.45, 0.75, amb.cloud), 0.8, snap)
    if (amb.rain > 0.4) washed = true
    else if (washed && amb.rain < 0.1 && goal.rain === 0) {
      // 雨停了，在看得到的地方掛一道彩虹
      washed = false
      let best = -1, score = -Infinity
      for (let i = 0; i < N; i++) {
        if (clouds[i].show < 0.6) continue
        v.copy(clouds[i].dir)
        const s = onLand ? v.dot(f.walker.forward) - Math.abs(v.angleTo(f.walker.up) - 0.5) * 1.5 : v.dot(w.copy(eye).normalize())
        if (s > score) { score = s; best = i }
      }
      if (best >= 0 && night < 0.3) launchBow(best)
    }

    drift(dt, still ? 0 : 1)

    // 遠方的雷
    if (goal.storm && nextFar === NEVER) nextFar = clock + 2 + rand() * 2
    if (!goal.storm) nextFar = NEVER
    if (clock > nextFar) {
      nextFar = clock + 4.5 + rand() * 6
      const from = (rand() * N) | 0
      w.copy(eye).normalize()
      for (let k = 0; k < N; k++) {
        const i = (from + k) % N, c = clouds[i]
        if (c.show < 0.7) continue
        const a = c.dir.angleTo(onLand ? walkerUp : w)
        if (onLand ? a < 0.32 || a > 1 : a > 1.25) continue
        plan(i, clock, onLand ? 0.6 : 0.8)
        break
      }
    }

    // 一次只劈一道，彼此隔開
    if (clock - lastFlash > (still ? 2.6 : GAP)) {
      let due = null
      for (const q of queue) if (q.at <= clock && (!due || q.at < due.at)) due = q
      if (due) {
        due.at = NEVER
        strike(due.cloud, due.power)
      }
    }

    state.flash = 0
    let anyRain = false, lastSlot = 0, shelter = 0, overhead = 0
    for (let i = 0; i < N; i++) {
      const c = clouds[i]
      const wet = clock < c.until
      const want = c.rank < 0 ? 1 : smooth(c.rank * 0.7, c.rank * 0.7 + 0.3, amb.cloud)
      c.show = damp(c.show, want, 1.6, snap)
      const busy = wet && clock > c.from - 1
      c.dark = damp(c.dark, busy ? 1 : amb.dark, busy ? 2.6 : 1.1, busy ? dt : snap)
      c.swell = damp(c.swell, (busy ? 0.3 : 0) + amb.cloud * 0.22, busy ? 2.4 : 0.9, dt)
      // 擠壓用彈簧，晃動自然停下
      c.push += (-c.squash * 170 - c.push * 9) * dt
      c.squash += c.push * dt
      c.shiver *= Math.exp(-dt * 2.6)

      const mine = wet && clock > c.from
      const wide = amb.rain > 0.08 && c.show > 0.6 && c.rank < 0.75
      const pouring = mine || wide
      const B = uB.value[i], C = uC.value[i]
      if (pouring && !c.raining) { B.x = clock; B.y = NEVER; c.raining = true }
      if (!pouring && c.raining) { B.y = clock; c.raining = false }
      c.pour = damp(c.pour, mine ? (still ? 0.6 : 1) : wide ? amb.rain * 0.72 : 0, 2.2, dt)
      if (!wet && c.bow) {
        c.bow = false
        if (night < 0.3 && goal.rain === 0) launchBow(i)
      }

      // 雲裡的光
      c.glow = 0
      for (let k = 0; k < BOLTS; k++) {
        const s = strikes[k], age = clock - s.born
        if (s.cloud !== i || age > 3) continue
        if (s.soft) c.glow = Math.max(c.glow, 0.3 * Math.sin(Math.min(1, age / 2.6) * Math.PI) ** 2)
        else {
          const g = flare(age) * s.power
          c.glow = Math.max(c.glow, g)
          state.flash = Math.max(state.flash, g * (onLand ? 1 - smooth(0.5, 1.3, c.dir.angleTo(walkerUp)) * 0.75 : 0.6))
        }
      }

      // 位置與形狀
      const grow = c.size * c.show * (1 + c.swell)
      axes(c.dir)
      const fat = grow * (1 - c.squash * 0.5), tall = grow * (1 + c.squash)
      basis.makeBasis(v.copy(east).multiplyScalar(fat), w.copy(c.dir).multiplyScalar(tall), move.copy(south).multiplyScalar(fat))
      basis.setPosition(c.dir.x * c.r, c.dir.y * c.r, c.dir.z * c.r)
      col.lerpColors(white, slate, c.dark)
      const calm = still ? 0 : 1
      const quake = c.shiver * 0.012 * calm
      for (let k = c.first; k < c.first + c.count; k++) {
        const p = puffs[k]
        local.copy(p.m)
        const beat = Math.sin(clock * 0.9 + p.beat) * 0.007 * calm
        local.elements[12] = p.x + Math.sin(clock * 47 + p.beat * 3) * quake
        local.elements[13] = p.y + beat + Math.sin(clock * 53 + p.beat * 5) * quake
        local.elements[14] = p.z + Math.sin(clock * 41 + p.beat * 7) * quake
        sky.setMatrixAt(k, full.multiplyMatrices(basis, local))
        const o = k * 3, tint = sky.instanceColor!.array
        tint[o] = col.r * p.tone
        tint[o + 1] = col.g * p.tone
        tint[o + 2] = col.b * p.tone
        glows.array[k] = c.glow * p.core
      }
      const hit = picks[i]
      hit.position.copy(c.dir).multiplyScalar(c.r + 0.02)
      hit.quaternion.setFromRotationMatrix(basis.makeBasis(east, c.dir, south))
      hit.scale.set((c.a + 0.16) * grow, 0.26 * grow, 0.28 * grow).addScalar(0.0001)

      // 這朵雲的雨
      const fall = (c.r - SEA) / FALL
      if (c.raining || clock < B.y + fall * 1.3) {
        anyRain = true
        lastSlot = i + 1
        uA.value[i].set(c.dir.x, c.dir.y, c.dir.z, c.r)
        B.z = c.a * grow
        B.w = c.b * grow
        // 停雨後密度保留到最後一滴落地
        if (c.raining) C.x = c.pour
        if (clock > B.x + fall * 0.8 && clock < B.y + fall) {
          c.drip += dt * C.x * (mine ? 34 : 18)
          while (c.drip > 1) { c.drip--; drop(under(c, 1, v), 0.024) }
          if (mine) {
            c.sow += dt * 5
            while (c.sow > 1) { c.sow--; sow(under(c, 1.15, v)) }
          }
        }
        const reach = (B.z * 1.15) / c.r
        shelter = Math.max(shelter, c.pour * (1 - smooth(reach * 0.55, reach * 1.5, c.dir.angleTo(walkerUp))))
        if (mine) overhead = Math.max(overhead, 1 - smooth(reach, reach * 3, c.dir.angleTo(walkerUp)))
      }
    }
    sky.instanceMatrix.needsUpdate = sky.instanceColor!.needsUpdate = glows.needsUpdate = true

    const around = (f.mode === 'walk' || f.mode === 'sail') && amb.rain > 0.08
    const tail = clock < near.stop + 1.2 && near.stop < NEVER
    if (around || tail || near.pour > 0.02) follow(f.walker.up, around, dt)
    else near.ready = false
    rainGeo.instanceCount = (around || tail ? SLOTS : lastSlot) * DROPS
    rain.visible = anyRain || around || tail
    splash.visible = clock < splashUntil
    sprouts.visible = clock < sproutUntil
    const age = clock - lastFlash
    bolts.visible = halo.visible = patch.visible = !still && age < 1

    // 彩虹：掛在雲的肩膀上，慢慢展開再散去
    bow.visible = false
    for (let k = 0; k < BOWS; k++) {
      const a = arcs[k], t = clock - a.born, B = uBowB.value[k]
      B.x = 0
      if (t > a.life) continue
      const c = clouds[a.cloud]
      const r = c.r - 0.5
      axes(c.dir)
      uBowA.value[k].set(c.dir.x * r + east.x * 0.34 * a.side, c.dir.y * r + east.y * 0.34 * a.side, c.dir.z * r + east.z * 0.34 * a.side, 0.86)
      B.set(0.7 * smooth(0, 1.6, t) * (1 - smooth(a.life - 3.5, a.life, t)) * (1 - smooth(0.2, 0.45, night)), still ? 1.3 : 1.3 * smooth(0, 2.4, t), a.side, 0)
      if (B.x > 0.004) bow.visible = true
    }

    state.rain = damp(state.rain, Math.max(amb.rain, shelter), 3, dt)
    state.cloud = Math.max(amb.cloud, onLand ? overhead * 0.55 : 0)
    state.wet = THREE.MathUtils.clamp(state.wet + dt * (state.rain > 0.06 ? state.rain * 0.3 : -0.04), 0, 1)
  }

  const spots: Spot[] = clouds.map((c, i) => ({
    id: `cloud-${i}`,
    label: '讓雲下雨',
    position: (out) => out.copy(c.dir).multiplyScalar(c.r),
    reach: 0,
    pick: [picks[i]],
    action: { type: 'play', run: () => poke(i) },
    modes: ['orbit', 'walk', 'sail'],
    enabled: () => c.show > 0.5,
  }))

  let placed = false
  const weather: Part & {
    state: typeof state
    /** 點了一朵雲：下雨、打雷、出彩虹 */
    poke: (cloud: number) => void
    set: (kind: WeatherKind) => void
    /** 打雷時呼叫。distance 是和旅人的地面距離（星球單位），在太空中固定為 4 */
    thunder: (cb: (distance: number) => void) => void
    /** 雲要讓開的區域，取代預設的地標正面。第一次設定立刻就位，之後慢慢飄開 */
    avoid: (list: Zone[]) => void
    /** 地標正面的預設區域，可以和自己的區域合併後交給 avoid */
    faces: () => Zone[]
  } = {
    root, spots, update, state, poke, faces,
    set(kind) { goal = kinds[kind] },
    thunder(cb) { listeners.push(cb) },
    avoid(list) {
      zones = list
      if (!placed && !started) settle()
      placed = true
    },
  }
  return weather
}
export type Weather = ReturnType<typeof createWeather>
