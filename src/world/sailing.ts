import * as THREE from 'three'
import type { Sea } from './sea'
import { swell, SWELL, tide } from './sea'
import { R, SEA, smooth } from './terrain'
import type { Frame, Spot, Walker } from './types'
import { flatten } from './walk'

/** 船在海上的縮放：模型長 0.68，縮成約 0.37，0.13 高的旅人剛好坐得下 */
const SIZE = 0.55
/** 從太空看的時候放大一點，才看得清楚 */
const FAR = 0.92
const TOP = 0.55
/** 自動靠岸時只演最後這一段（弧度），前面在地平線後面，看不到 */
const LAST = 0.62
/** 乘客的座位，船的本地座標（船頭 +x）。坐在帆的另一側，頭不會撞到帆桁 */
export const SEAT = { offset: new THREE.Vector3(-0.2, 0.09, -0.068), yaw: Math.PI / 2 }

/** 船身輪廓的檢查點：[左, 前]，星球單位 */
const OUTLINE = [[0, 0.195], [0.045, 0.135], [-0.045, 0.135], [0.075, 0.04], [-0.075, 0.04], [0.074, -0.07], [-0.074, -0.07], [0.05, -0.165], [-0.05, -0.165], [0, 0]]
const TRAIL = 84

export interface Sailing {
  /** 上船。w.up 如果在離船很遠的水面上，船會移到那裡；否則人移到船上 */
  board: (w: Walker) => void
  update: (w: Walker, input: { x: number; y: number }, f: Frame) => void
  /** 自動駕駛：朝這個方向開，到了就停並清空；null 取消。玩家一操作也會取消。要先 board，並照常呼叫 update */
  sailTo: (dir: THREE.Vector3 | null) => void
  /** 自動駕駛的目標，抵達後是 null */
  readonly course: THREE.Vector3 | null
  /** 把沒人的船叫到岸邊某一點旁邊，回傳幾秒後會到；那裡停不了船時回傳 0 */
  callTo: (shore: THREE.Vector3) => number
  /** 船正在自己靠過來 */
  readonly coming: boolean
  /** 兩點之間的水路，沿岸繞開陸地；不相通時回傳 null。每次呼叫都會產生新的向量 */
  route: (from: THREE.Vector3, to: THREE.Vector3) => THREE.Vector3[] | null
  /** 靠得夠近時，回傳可以下船的位置（同一個向量會重複使用，要留著請 clone） */
  dockable: (w: Walker) => THREE.Vector3 | null
  leave: () => void
  /** 旅人的位置：世界座標的位置與朝向（+z 朝船頭），已含搖晃與傾斜 */
  seat: THREE.Object3D
  /** 船現在在哪個方向 */
  dir: THREE.Vector3
  /** 上船與下船的互動點，直接併進 spots */
  spots: Spot[]
}

export function createSailing(boat: THREE.Object3D, sea: Sea): Sailing {
  const { pier, depth } = sea
  const rig = new THREE.Group()
  rig.name = 'rig'
  sea.root.add(rig)

  rig.add(boat)
  boat.position.set(0, 0, 0)
  boat.rotation.set(0, -Math.PI / 2, 0) // 船頭轉到 +z

  const seat = new THREE.Object3D()
  seat.position.copy(SEAT.offset)
  seat.rotation.y = SEAT.yaw
  seat.scale.setScalar(1 / SIZE)
  ;(boat.children[0] ?? boat).add(seat)

  // ── 帆：風越大越鼓，沒風時輕輕抖動
  const fill = { value: 0.6 }, luff = { value: 1 }
  boat.traverse((o) => {
    if (o.name !== 'sail' || !(o instanceof THREE.Mesh)) return
    const old = o.material as THREE.Material
    const m = old.clone()
    const key = old.customProgramCacheKey()
    m.onBeforeCompile = (s, r) => {
      old.onBeforeCompile(s, r)
      Object.assign(s.uniforms, { uFill: fill, uLuff: luff, uGust: tide.uTime })
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uFill, uLuff, uGust;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed.z = position.z * uFill + sin(uGust * 7. - position.x * 22. + position.y * 9.) * min(.02, abs(position.z) * .3) * uLuff;`)
    }
    m.customProgramCacheKey = () => `${key}-billow`
    o.material = m
  })

  // ── 船尾的航跡：一條越走越寬的帶子，紋路在著色器裡畫
  const spine = new THREE.BufferGeometry()
  const aDir = new THREE.BufferAttribute(new Float32Array(TRAIL * 6), 3).setUsage(THREE.DynamicDrawUsage)
  const aSide = new THREE.BufferAttribute(new Float32Array(TRAIL * 6), 3).setUsage(THREE.DynamicDrawUsage)
  /** x 左右、y 誕生時間、z 當時的力道、w 走過的距離 */
  const aInfo = new THREE.BufferAttribute(new Float32Array(TRAIL * 8), 4).setUsage(THREE.DynamicDrawUsage)
  for (let i = 0; i < TRAIL * 2; i++) aInfo.setXYZW(i, i % 2 ? 1 : -1, -99, 0, 0)
  spine.setAttribute('position', aDir)
  spine.setAttribute('aSide', aSide)
  spine.setAttribute('aInfo', aInfo)
  spine.setIndex(Array.from({ length: TRAIL - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat())
  const FOAM = 'vec3 tone(float k) { return mix(vec3(1., 1., .99), mix(vec3(.36, .62, .84), vec3(.5, .98, .95), k), uNight); }'
  const wake = new THREE.Mesh(spine, new THREE.ShaderMaterial({
    uniforms: tide, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `attribute vec3 aSide; attribute vec4 aInfo; varying vec3 vAt; varying vec4 vInfo; varying float vAge; uniform float uTime; ${SWELL}
      void main() {
        vInfo = aInfo; vAge = clamp((uTime - aInfo.y) / 3.4, 0., 1.);
        float wide = .068 + .2 * pow(vAge, .8);
        vec3 d = normalize(position + aSide * aInfo.x * wide / ${R.toFixed(1)});
        vAt = d * (${SEA.toFixed(4)} + swell(d, uTime) + .004);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.);
      }`,
    fragmentShader: `varying vec3 vAt; varying vec4 vInfo; varying float vAge; uniform float uTime, uNight, uClear;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      ${FOAM}
      void main() {
        float u = vInfo.x, a = abs(u), along = vInfo.w;
        float wide = .068 + .2 * pow(vAge, .8);
        float rag = n(vec2(along * 34., u * wide * 60.)), slow = n(vec2(along * 11., u * 3.));
        // 兩條外擴的船浪，加上中間的碎泡
        float arm = 1. - smoothstep(.06, .11, abs(a - .84 + (slow - .5) * .12));
        arm *= smoothstep(.25 + vAge * .5, .4 + vAge * .5, rag + .22);
        float inner = 1. - smoothstep(.0, .1, a - .045 / wide * (1. - vAge * .6));
        inner *= smoothstep(.3 + vAge * .75, .42 + vAge * .75, rag);
        float ribs = smoothstep(.72, .8, .5 + .5 * sin(along * 62. - a * 9.)) * step(a, .78) * step(.2, a) * smoothstep(.35, .55, slow) * .35;
        float k = max(max(arm, inner), ribs) * vInfo.z * (1. - vAge) * smoothstep(1., .75, vAge);
        if (k < .01) discard;
        gl_FragColor = vec4(tone(rag), min(.95, k * 1.15) * uClear);
      }`,
  }))
  wake.frustumCulled = false
  wake.renderOrder = 4
  sea.root.add(wake)

  // ── 船頭撥開的水：左右各一片翻起來的浪，速度越快越高
  const beam = [[0.004, 0.195], [0.04, 0.142], [0.066, 0.075], [0.076, 0], [0.072, -0.07]]
  const curl: number[] = [], rows: number[] = []
  for (const s of [1, -1]) for (let i = 0; i < beam.length - 1; i++) {
    const p = (k: number, lane: number) => {
      const [x, z] = beam[k], t = k / (beam.length - 1), out = [0, 0.016 + 0.018 * t, 0.034 + 0.05 * t][lane]
      return [s * (x + out), [0, 1 - t * 0.85, 0][lane], z - out * 0.9]
    }
    for (const lane of [0, 1]) {
      curl.push(...p(i, lane), ...p(i, lane + 1), ...p(i + 1, lane), ...p(i, lane + 1), ...p(i + 1, lane + 1), ...p(i + 1, lane))
      const t = i / 4, e = (i + 1) / 4
      rows.push(lane, t, lane + 1, t, lane, e, lane + 1, t, lane + 1, e, lane, e)
    }
  }
  const crest = new THREE.BufferGeometry()
  crest.setAttribute('position', new THREE.Float32BufferAttribute(curl, 3))
  crest.setAttribute('aLane', new THREE.Float32BufferAttribute(rows, 2))
  const rush = { value: 0 }
  const bow = new THREE.Mesh(crest, new THREE.ShaderMaterial({
    uniforms: { ...tide, uRush: rush }, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `attribute vec2 aLane; varying vec2 vLane; varying float vUp; varying vec3 vP; uniform float uRush, uTime;
      void main() {
        vec3 p = position; float lick = .8 + .2 * sin(uTime * 9. + p.z * 40. + sign(p.x) * 1.4);
        p.x *= mix(.86, 1., uRush); p.y = .003 + p.y * .03 * uRush * lick; vLane = aLane; vUp = position.y; vP = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `varying vec2 vLane; varying float vUp; varying vec3 vP; uniform float uRush, uNight, uClear, uTime;
      ${FOAM}
      void main() {
        float edge = 1. - smoothstep(1.25, 1.4, vLane.x + .3 * sin(vP.z * 90. - uTime * 6.) + .12 * sin(vP.z * 210. + uTime * 9.));
        float a = edge * smoothstep(0., .25, uRush) * (1. - vLane.y) * step(.06, (1. - vLane.y) * uRush);
        if (a < .02) discard;
        gl_FragColor = vec4(tone(vUp * .6) * mix(.86, 1., vUp), a * .92 * uClear);
      }`,
  }))
  bow.frustumCulled = false
  bow.renderOrder = 5
  rig.add(bow)

  // ── 狀態
  const dir = pier.berth.clone(), fwd = pier.heading.clone()
  flatten(fwd, dir)
  /** away：停在碼頭以外的岸邊 */
  let aboard = false, away = false, near = false, fresh = true
  let speed = 0, yaw = 0, slip = 0, show = 0, heel = 0, tip = 0, wind = 0, travelled = 0, span = 0, grow = 1, foamy = 0
  const shore = new THREE.Vector3(), goal = new THREE.Vector3()
  let course: THREE.Vector3 | null = null
  /** 自動駕駛卡住多久；大於 1 時先倒車 */
  let stuck = 0, last = 9

  const left = new THREE.Vector3(), next = new THREE.Vector3(), p = new THREE.Vector3(), push = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3()
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), roll = new THREE.Quaternion(), euler = new THREE.Euler()

  const offPier = (d: THREE.Vector3) => {
    a.subVectors(d, pier.dir)
    const along = Math.max(-0.02, Math.min(pier.length, a.dot(pier.heading)))
    return pier.spot(along, 0, a).distanceTo(d)
  }
  /** 自動駕駛走的是檢查過的水路，只看船身中線，才過得了窄水道 */
  let slim = 1
  const solid = (d: THREE.Vector3) => depth(d) < (slim < 1 ? 0.012 : 0.022) || offPier(d) < pier.deck.half + 0.004
  /** 船放在 at 時碰到幾個點；push 是離開陸地的方向，twist 是船頭該往哪轉 */
  let twist = 0
  const touch = (at: THREE.Vector3, face = fwd) => {
    let hits = 0
    twist = 0
    push.set(0, 0, 0)
    left.crossVectors(at, face).normalize()
    for (const [px, pz] of OUTLINE) {
      const x = px * slim, z = pz * slim
      p.copy(at).addScaledVector(left, x / R).addScaledVector(face, z / R).normalize()
      if (!solid(p)) continue
      hits++
      push.addScaledVector(left, -x).addScaledVector(face, -z)
      twist += x === 0 ? 0 : -Math.sign(x) * z
    }
    if (hits && push.lengthSq() > 1e-8) push.normalize()
    return hits
  }

  /** 找最近、能站人的岸：先看碼頭，再一圈一圈往外找 */
  const findShore = () => {
    near = false
    a.subVectors(dir, pier.dir)
    const along = Math.max(0.03, Math.min(pier.length - 0.02, a.dot(pier.heading)))
    if (pier.spot(along, 0, a).distanceTo(dir) * R < 0.34) { near = true; return void shore.copy(a) }
    left.crossVectors(dir, fwd)
    for (let r = 0.12; r < 0.4; r += 0.035) for (let i = 0; i < 18; i++) {
      const t = (i / 18) * Math.PI * 2
      p.copy(dir).addScaledVector(fwd, (Math.cos(t) * r) / R).addScaledVector(left, (Math.sin(t) * r) / R).normalize()
      const h = -depth(p)
      if (h < 0.024 || h > 0.2) continue
      // 再往岸上踏一步，腳才不會泡水
      b.copy(p).addScaledVector(a.subVectors(p, dir).normalize(), 0.012).normalize()
      const h2 = -depth(b)
      if (h2 < 0.024 || h2 - h > 0.05) continue
      near = true
      return void shore.copy(b)
    }
  }

  // ── 水路：在海面撒點、相鄰的連起來，第一次用到才建
  const free = (d: THREE.Vector3) => depth(d) > 0.03 && offPier(d) > pier.deck.half + 0.026
  const roomy = (d: THREE.Vector3) => {
    if (depth(d) < 0.036 || !free(d)) return false
    left.set(d.y, d.z, d.x).cross(d).normalize()
    push.crossVectors(left, d)
    for (let i = 0; i < 6; i++) if (depth(p.copy(d).addScaledVector(left, Math.cos(i * 1.047) * 0.026).addScaledVector(push, Math.sin(i * 1.047) * 0.026).normalize()) < 0.022) return false
    return true
  }
  /** 兩點之間的直線都在水上 */
  const clear = (from: THREE.Vector3, to: THREE.Vector3) => {
    const n = Math.ceil(from.distanceTo(to) / 0.01)
    push.crossVectors(from, to).normalize().multiplyScalar(0.03)
    for (let i = 1; i < n; i++) {
      if (!free(next.lerpVectors(from, to, i / n).normalize())) return false
      // 兩側也要留出船身的寬度，頭尾除外
      if (i % 2 && i > 4 && i < n - 4 && (depth(p.copy(next).add(push).normalize()) < 0.022 || depth(p.copy(next).sub(push).normalize()) < 0.022)) return false
    }
    return true
  }
  let web: { at: THREE.Vector3[]; links: number[][] } | null = null
  const weave = () => {
    const at: THREE.Vector3[] = [], cells = new Map<number, number[]>(), wide = 0.085
    const cell = (v: number) => Math.floor((v + 1) / wide)
    for (let i = 0; i < 5200; i++) {
      const y = 1 - (2 * (i + 0.5)) / 5200, r = Math.sqrt(1 - y * y), t = i * 2.399963
      const d = new THREE.Vector3(Math.cos(t) * r, y, Math.sin(t) * r)
      if (!roomy(d)) continue
      const k = (cell(d.x) * 64 + cell(d.y)) * 64 + cell(d.z)
      cells.has(k) ? cells.get(k)!.push(at.length) : cells.set(k, [at.length])
      at.push(d)
    }
    const links = at.map((d, i) => {
      const out: number[] = []
      for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++)
        for (const j of cells.get(((cell(d.x) + x) * 64 + cell(d.y) + y) * 64 + cell(d.z) + z) ?? [])
          if (j !== i && at[j].distanceTo(d) < wide && [0.25, 0.5, 0.75].every((k) => free(next.lerpVectors(d, at[j], k).normalize()))) out.push(j)
      return out
    })
    return { at, links }
  }
  /** 最近、而且中間沒有隔著沙洲的水路點 */
  const close = (d: THREE.Vector3) => {
    const { at } = (web ??= weave())
    const some: [number, number][] = []
    for (let i = 0; i < at.length; i++) { const k = at[i].distanceTo(d); if (k < 0.16) some.push([k, i]) }
    return some.sort((x, y) => x[0] - y[0]).find(([, i]) => clear(d, at[i]))?.[1] ?? -1
  }
  const route = (from: THREE.Vector3, to: THREE.Vector3) => {
    if (clear(from, to)) return [from.clone(), to.clone()]
    web ??= weave()
    const { at, links } = web
    const start = close(to), end = close(from)
    if (start < 0 || end < 0) return null
    // 從終點往回找，前一站的連結剛好就是下一步
    const via = new Int32Array(at.length).fill(-1), queue = [start]
    via[start] = start
    for (let n = 0; n < queue.length && via[end] < 0; n++) for (const j of links[queue[n]]) if (via[j] < 0) { via[j] = queue[n]; queue.push(j) }
    if (via[end] < 0) return null
    const raw = [from.clone()]
    for (let i = end; ; i = via[i]) { raw.push(at[i].clone()); if (i === start) break }
    raw.push(to.clone())
    // 拉直：看得到更遠的點就直接過去
    const path = [raw[0]]
    for (let i = 0; i < raw.length - 1;) {
      let j = Math.min(raw.length - 1, i + 14)
      while (j > i + 1 && !clear(raw[i], raw[j])) j--
      path.push(raw[(i = j)])
    }
    return path
  }

  /** 不相通的湖：在同一片水裡找一個離人最遠的角落，讓船從那裡過來 */
  const inlet = (at: THREE.Vector3, watcher: THREE.Vector3) => {
    const start = close(at)
    if (start < 0) return null
    const { at: spots, links } = web!
    const hops = new Map([[start, 0]]), queue = [start]
    let best = start
    for (let n = 0; n < queue.length; n++) {
      const i = queue[n], k = hops.get(i)!
      if (spots[i].distanceTo(watcher) > spots[best].distanceTo(watcher)) best = i
      if (k < 11) for (const j of links[i]) if (!hops.has(j)) { hops.set(j, k + 1); queue.push(j) }
    }
    return spots[best].distanceTo(at) > 0.09 ? route(spots[best], at) : null
  }

  // ── 自己開的船：沿著水路滑到定點
  type Voyage = { path: THREE.Vector3[]; sum: number[]; t: number; span: number; face: THREE.Vector3; at: THREE.Vector3 }
  let voyage: Voyage | null = null
  /** 走完 path，最後面向 face。reach 是只演最後多長 */
  const launch = (path: THREE.Vector3[], face: THREE.Vector3, reach: number, span: number, watcher: THREE.Vector3 | null) => {
    let total = 0
    for (let i = path.length - 1; i > 0; i--) {
      const len = path[i].distanceTo(path[i - 1])
      if (total + len > reach) {
        path[i - 1] = path[i].clone().lerp(path[i - 1], (reach - total) / len).normalize()
        path.splice(0, i - 1)
        break
      }
      total += len
    }
    const sum = [0]
    for (let i = 1; i < path.length; i++) sum.push(sum[i - 1] + path[i].distanceTo(path[i - 1]))
    voyage = { path, sum, t: 0, span, face: face.clone(), at: path[path.length - 1] }
    if (path[0].distanceTo(dir) < 0.01) return
    // 換了起點：還在視線內的話，讓船從小變大，不要憑空出現
    if (watcher && path[0].angleTo(watcher) < 0.5) grow = 0
    fresh = true
    dir.copy(path[0])
    flatten(fwd.subVectors(path[1], path[0]), dir)
  }
  const travel = (dt: number) => {
    const v = voyage!
    v.t = Math.min(1, v.t + dt / v.span)
    const total = v.sum[v.sum.length - 1], s = total * (1 - (1 - v.t) ** 2.4)
    let i = 1
    while (i < v.sum.length - 1 && v.sum[i] < s) i++
    a.copy(dir)
    dir.lerpVectors(v.path[i - 1], v.path[i], v.sum[i] > v.sum[i - 1] ? Math.min(1, (s - v.sum[i - 1]) / (v.sum[i] - v.sum[i - 1])) : 1).normalize()
    speed = Math.min(0.85, (a.distanceTo(dir) * R) / Math.max(dt, 0.001))
    // 前半段跟著航向，最後慢慢轉到停船的方向
    const end = smooth(0.45, 0.97, v.t)
    b.subVectors(v.path[i], v.path[i - 1])
    flatten(b, dir).multiplyScalar(1 - end)
    if (b.dot(v.face) < -0.9 * b.length()) b.addScaledVector(left.crossVectors(dir, v.face), 0.2 * end)
    b.addScaledVector(v.face, end)
    left.crossVectors(dir, fwd)
    const turn = b.dot(left)
    if (b.lengthSq() > 1e-6) flatten(fwd.lerp(b.normalize(), 1 - Math.exp(-dt * (5 + end * 6))), dir)
    yaw += (Math.max(-1, Math.min(1, turn)) - yaw) * (1 - Math.exp(-dt * 4))
    if (v.t >= 1) voyage = null
  }
  const goHome = (reach: number, time: number) => {
    away = false
    const path = route(dir, pier.berth)
    if (path) launch(path, pier.heading, reach, time, null)
    else { dir.copy(pier.berth); flatten(fwd.copy(pier.heading), dir); fresh = true; grow = 0 }
  }

  /** 把船擺到現在的位置：浮力、傾斜、帆 */
  const pose = (dt: number) => {
    const t = sea.time
    // 讓魚和海龜知道船在哪、多快
    const { hull } = sea
    hull.speed = dt > 0 ? Math.min(3, (hull.dir.distanceTo(dir) * R) / dt) : 0
    hull.dir.copy(dir)
    hull.fwd.copy(fwd)
    left.crossVectors(dir, fwd)
    const front = swell(p.copy(dir).addScaledVector(fwd, 0.05).normalize(), t), back = swell(p.copy(dir).addScaledVector(fwd, -0.05).normalize(), t)
    const l = swell(p.copy(dir).addScaledVector(left, 0.03).normalize(), t), r = swell(p.copy(dir).addScaledVector(left, -0.03).normalize(), t)
    const k = Math.min(1, Math.abs(speed) / TOP)
    // 轉彎時往外側傾，速度快時船頭微微抬起
    heel += (yaw * speed * 0.62 + k * 0.045 - heel) * (1 - Math.exp(-dt * 2.4))
    tip += (-(k * 0.05) + (front - back) * -1.6 - tip) * (1 - Math.exp(-dt * 5))
    mtx.makeBasis(left, dir, fwd)
    q.setFromRotationMatrix(mtx).multiply(roll.setFromEuler(euler.set(tip, 0, heel + (l - r) * 2.2)))
    rig.quaternion.copy(q)
    rig.position.copy(dir).multiplyScalar(SEA + (front + back + l + r) / 4 - 0.002)
    // 在太空放大時，往外挪一點才不會壓到碼頭
    rig.position.addScaledVector(left, (1 - show) * 0.075 * pier.hand)
    grow = Math.min(1, grow + dt / 0.45)
    boat.scale.setScalar(THREE.MathUtils.lerp(FAR, SIZE, smooth(0, 1, show)) * Math.max(0.02, smooth(0, 1, grow)))
    wind += ((aboard || voyage ? 0.35 + 0.65 * k : 0) - wind) * (1 - Math.exp(-dt * 1.4))
    fill.value = 0.55 + wind * 0.95 + Math.sin(t * 1.7) * 0.05
    luff.value = 1 - wind * 0.85
    rush.value += (smooth(0.06, TOP, Math.abs(speed)) - rush.value) * (1 - Math.exp(-dt * 4))
    bow.visible = rush.value > 0.02 && show > 0.99
  }

  const stamp = (i: number, power: number) => {
    // 帶子從船身中段開始，兩側的船浪才像從船頭撥出來的
    p.copy(dir).addScaledVector(fwd, 0.03 / R).normalize()
    left.crossVectors(p, fwd).normalize()
    for (const k of [i * 2, i * 2 + 1]) {
      aDir.setXYZ(k, p.x, p.y, p.z)
      aSide.setXYZ(k, left.x, left.y, left.z)
      aInfo.setY(k, sea.time)
      aInfo.setZ(k, power)
      aInfo.setW(k, travelled)
    }
  }
  const drag = (dt: number) => {
    const moved = Math.abs(speed) * dt
    travelled += moved
    span += moved
    const power = smooth(0.05, 0.3, Math.abs(speed))
    if (fresh) {
      for (let i = 0; i < TRAIL; i++) stamp(i, 0)
      fresh = false
    }
    if (span > 0.022) {
      span = 0
      // 整條往後推一格，最前面留給船
      for (const at of [aDir, aSide, aInfo]) (at.array as Float32Array).copyWithin(at.itemSize * 2, 0, at.array.length - at.itemSize * 2)
    }
    stamp(0, power)
    aDir.needsUpdate = aSide.needsUpdate = aInfo.needsUpdate = true
  }

  /** 沒有人在船上：靠在碼頭邊；停在別處時，等人走遠了才自己回來 */
  const idle = (f: Frame, dt: number) => {
    if (voyage) return travel(dt)
    speed *= Math.exp(-dt * 1.6)
    yaw *= Math.exp(-dt * 3)
    if (away && dir.angleTo(f.walker.up) > 1.05) goHome(LAST, 6)
  }

  let was: Frame['mode'] = 'orbit'
  sea.follow((f, dt) => {
    const landed = f.mode !== 'orbit' && f.mode !== 'leaving'
    if (!landed && was !== f.mode && dir.angleTo(pier.berth) > 0.001) {
      // 離開星球：船沿著水路回到碼頭
      aboard = false
      course = null
      goHome(9, f.still ? 0.01 : 2.8)
    }
    was = f.mode
    show = f.still ? +landed : THREE.MathUtils.clamp(show + (landed ? dt : -dt) / 1.6, 0, 1)
    if (!aboard) { idle(f, dt); pose(dt) }
    // 開走一陣子之後浪花散了，就不用再畫
    if (Math.abs(speed) > 0.02) foamy = 3.6
    else foamy = Math.max(0, foamy - dt)
    wake.visible = landed && foamy > 0
    if (wake.visible) drag(dt)
  })
  const spots: Spot[] = [
    {
      id: 'boat', label: '搭船出海', reach: 0.42, pick: [boat], modes: ['walk'], enabled: () => !aboard && !voyage,
      position: (out) => out.copy(dir).multiplyScalar(SEA + 0.03), action: { type: 'board' },
    },
    {
      id: 'dock', label: '靠岸下船', reach: 0.6, pick: [], modes: ['sail'], enabled: () => aboard && near && Math.abs(speed) < 0.3,
      position: (out) => out.copy(shore).multiplyScalar(SEA), action: { type: 'dock' },
    },
  ]

  return {
    seat, dir, spots, route,
    get course() { return course },
    get coming() { return !!voyage },
    sailTo(to) { course = to ? goal.copy(to).normalize() : null; stuck = 0; last = 9 },
    callTo(to) {
      if (aboard) return 0
      // 已經在旁邊就不用動
      if (!voyage && dir.distanceTo(to) * R < 0.36) return 0.01
      const face = new THREE.Vector3(), at = new THREE.Vector3(), along = new THREE.Vector3(), side = new THREE.Vector3()
      side.set(to.y, to.z, to.x).cross(to).normalize()
      along.crossVectors(side, to)
      for (let r = 0.04; r < 0.17; r += 0.008) for (let i = 0; i < 24; i++) {
        const t = (i / 24) * Math.PI * 2
        at.copy(to).addScaledVector(side, Math.cos(t) * r).addScaledVector(along, Math.sin(t) * r).normalize()
        if (depth(at) < 0.035) continue
        // 船身和岸平行，方便上船
        face.subVectors(at, to).cross(at).normalize()
        if (touch(at, face)) continue
        const path = route(dir, at) ?? inlet(at, to)
        if (!path) continue
        if (path.length > 1 && face.dot(b.subVectors(at, path[path.length - 2])) < 0) face.negate()
        away = at.angleTo(pier.berth) > 0.1
        let length = 0
        for (let k = 1; k < path.length; k++) length += path[k].distanceTo(path[k - 1])
        const time = length > LAST ? 1.6 : 0.7 + length * 1.5
        launch(path, face, LAST, time, to)
        return time
      }
      return 0
    },
    board(w) {
      aboard = true
      away = false
      voyage = null
      course = null
      // 呼叫端已經把人放到水面上：船就出現在那裡
      if (depth(w.up) > 0.03 && w.up.distanceTo(dir) > 0.12) {
        dir.copy(w.up)
        flatten(fwd.copy(w.forward), dir)
        grow = 0
        fresh = true
      }
      w.up.copy(dir)
      w.forward.copy(fwd)
      speed = yaw = slip = w.speed = 0
    },
    leave() {
      if (!aboard) return
      aboard = false
      course = null
      findShore()
      // 附近沒有岸就自己回碼頭，免得船漂在搭不到的地方
      if (near && dir.angleTo(pier.berth) > 0.16) away = true
      else goHome(near ? 9 : LAST, near ? 1.6 : 5)
    },
    dockable(w) {
      if (!aboard) { dir.copy(w.up); findShore() }
      return near ? shore : null
    },
    update(w, input, f) {
      if (!aboard) return
      const dt = Math.min(f.dt, 0.05)
      dir.copy(w.up)
      fwd.copy(w.forward)
      let { x, y } = input
      if (course && Math.hypot(x, y) > 0.3) course = null
      if (course) {
        a.subVectors(course, dir)
        const gap = a.length()
        left.crossVectors(dir, fwd)
        const err = Math.atan2(-a.dot(left), a.dot(fwd))
        x = Math.max(-1, Math.min(1, err * 2))
        y = Math.max(0.14, 1 - Math.abs(err)) * Math.min(1, 0.3 + gap * 5)
        // 卡在岸邊就倒車，邊退邊把船頭轉過去
        stuck = stuck > 1 ? (stuck > 2.4 ? 0 : stuck + dt) : last - gap < 0.02 * dt && Math.abs(err) < 1.2 ? stuck + dt : Math.max(0, stuck - dt * 2)
        last = gap
        if (stuck > 1) { y = -1; x = -x }
        // 目標在陸地上時，靠得夠近就算到了
        if (gap < 0.03 || (gap < 0.13 && near && solid(course))) { course = null; x = y = 0 }
      }
      // 慢慢加速，放手後還會滑一段
      const want = y > 0 ? y * TOP : y * 0.15
      speed += (want - speed) * (1 - Math.exp(-dt * (Math.abs(want) > Math.abs(speed) ? 0.95 : 0.6)))
      const bite = course ? 1.1 : 0.3 + 0.75 * Math.min(1, Math.abs(speed) / 0.3)
      yaw += (-x * bite * (speed < -0.02 ? -1 : 1) - yaw) * (1 - Math.exp(-dt * 2.6))
      slip += (-yaw * speed * 0.3 - slip) * (1 - Math.exp(-dt * 2))

      slim = course ? 0.15 : 1
      const now = touch(dir)
      left.crossVectors(dir, fwd)
      a.copy(fwd).multiplyScalar(speed).addScaledVector(left, slip)
      next.copy(dir).addScaledVector(a, dt / R).normalize()
      b.copy(a)
      if (touch(next)) {
        // 貼著海岸滑：拿掉往陸地的速度，再輕輕推開
        const into = b.dot(push)
        if (into < 0) b.addScaledVector(push, -into)
        b.addScaledVector(push, 0.1)
        yaw += twist * dt * 22
        next.copy(dir).addScaledVector(b, dt / R).normalize()
        speed += (Math.min(Math.abs(speed), Math.max(0, b.dot(fwd))) * Math.sign(speed || 1) - speed) * (1 - Math.exp(-dt * 4))
        if (touch(next) > now) {
          // 還是會更靠岸：這一格只往外推
          next.copy(dir).addScaledVector(push, (0.12 * dt) / R).normalize()
          speed *= 1 - dt * 3
          if (touch(next) > now) next.copy(dir)
        }
      }
      yaw = Math.max(-1.3, Math.min(1.3, yaw))
      dir.copy(next)
      fwd.applyAxisAngle(dir, yaw * dt)
      flatten(fwd, dir)
      w.up.copy(dir)
      w.forward.copy(fwd)
      w.speed = Math.abs(speed)
      slim = 1
      findShore()
      pose(dt)
    },
  }
}
