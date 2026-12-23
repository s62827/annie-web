import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { projects } from '../data'
import { residents as people } from '../data/residents'
import { createCat, createResident, PET_GAP, stroke, type Character, type Petter, type Pose } from './characters'
import type { Ground } from './ground'
import { pierSite } from './sea'
import { mat, offRoad, R, rng, SEA, sites, smooth, type SiteKey, builtUp, plotDir, ROOM } from './terrain'
import type { Frame, Part, Spot, Walker } from './types'

type Blocker = { dir: THREE.Vector3; radius: number }
export type Residents = Part & {
  /** 腳底的位置，星球本地座標 */
  positionOf(id: string, out: THREE.Vector3): THREE.Vector3
  /** 聊過了，頭上的小泡泡就不再出現 */
  met(id: string): void
  /** 摸貓。流程：start 拿到該站的方向，走過去、面向 position，再呼叫旅人的 pet(true)；結束時 stop */
  petting: {
    /** 旅人該站的方向（單位向量）。貓會側身等著，旅人站定後牠自己靠過來對準 */
    start(w: Walker): THREE.Vector3
    stop(): void
    position(out: THREE.Vector3): THREE.Vector3
  }
}

/** 建築連同平台、台階的範圍（弧度），居民不站上去 */
const KEEP: Record<SiteKey, number> = { home: 0.15, about: 0.145, project: 0.205, slotA: 0.158, slotB: 0.158, blog: 0.2, contact: 0 }
const DEG = Math.PI / 180
const NEAR = 0.7 / R, STROLL = 0.05, CAT_PACE = 0.13
/** 以旅人為中心的夾角餘弦：超過 SIGHT 就在地平線後面，超過 AWAKE（1.6 單位）就不動，超過 CLOSE 就降低更新率 */
const SIGHT = Math.cos(0.87), AWAKE = Math.cos(1.6 / R), CLOSE = Math.cos(0.8 / R), LAZY = 1 / 30

const v = new THREE.Vector3(), to = new THREE.Vector3(), side = new THREE.Vector3(), probe = new THREE.Vector3(), back = new THREE.Vector3()
const mtx = new THREE.Matrix4(), turnQ = new THREE.Quaternion()
const flat = (a: THREE.Vector3, up: THREE.Vector3) => a.addScaledVector(up, -a.dot(up)).normalize()

/** 在球面上站著、會走會轉身的東西 */
class Body<T extends Character = Character> {
  up = new THREE.Vector3()
  forward = new THREE.Vector3()
  goal = new THREE.Vector3()
  walking = false
  speed = 0
  private ground: Ground
  readonly who: T
  /** 還沒算進動畫的時間 */
  owed = 0
  constructor(who: T, ground: Ground) {
    this.who = who
    this.ground = ground
    who.root.matrixAutoUpdate = false
  }


  put(dir: THREE.Vector3, facing: THREE.Vector3) {
    this.up.copy(dir).normalize()
    flat(this.forward.copy(facing), this.up)
    this.settle()
  }
  /** 某個方向在自己的哪一側，正值是左邊 */
  bearing(dir: THREE.Vector3) {
    flat(v.copy(dir), this.up)
    side.crossVectors(this.up, this.forward)
    return Math.atan2(v.dot(side), v.dot(this.forward))
  }
  turn(angle: number) {
    this.forward.applyAxisAngle(this.up, angle)
  }
  /** 往前走 arc 弧度 */
  step(arc: number) {
    v.copy(this.up).addScaledVector(this.forward, arc).normalize()
    turnQ.setFromUnitVectors(this.up, v)
    this.forward.applyQuaternion(turnQ)
    this.up.copy(v)
    flat(this.forward, this.up)
  }
  settle() {
    const o = this.who.root
    o.position.copy(this.up).multiplyScalar(this.ground.radius(this.up))
    side.crossVectors(this.up, this.forward)
    o.quaternion.setFromRotationMatrix(mtx.makeBasis(side, this.up, this.forward))
    o.updateMatrix()
  }
}

/** 還沒聊過的人，頭上飄著一個小對話泡泡 */
function bubble() {
  const paint = (g: THREE.BufferGeometry, c: string) => {
    const o = g.index ? g.toNonIndexed() : g
    o.deleteAttribute('uv')
    const col = new THREE.Color(c), a = new Float32Array(o.attributes.position.count * 3)
    for (let i = 0; i < a.length; i += 3) col.toArray(a, i)
    o.setAttribute('color', new THREE.BufferAttribute(a, 3))
    return o
  }
  const dots = [-1, 0, 1].map((x) => paint(new THREE.IcosahedronGeometry(0.0042, 1).scale(1, 1, 0.6).translate(x * 0.0115, 0.026, 0.0095), '#f0745f'))
  return mergeGeometries([
    paint(new THREE.IcosahedronGeometry(1, 2).scale(0.027, 0.0185, 0.0105).translate(0, 0.026, 0), '#fff8ef'),
    paint(new THREE.ConeGeometry(0.0065, 0.014, 4).scale(1, 1, 0.7).rotateX(Math.PI).rotateZ(-0.35).translate(-0.006, 0.0045, 0), '#fff8ef'),
    ...dots,
  ])
}

export function createResidents(ground: Ground, blockers: Blocker[]): Residents {
  const root = new THREE.Group()
  root.name = 'residents'
  const rand = rng(88)
  const places = [
    ...(Object.keys(KEEP) as SiteKey[]).filter((k) => KEEP[k]).map((k) => ({ dir: sites[k].dir, radius: KEEP[k] })),
    ...builtUp().map((b) => ({ dir: b.dir, radius: 0.158 })).filter((b) => !(Object.keys(KEEP) as SiteKey[]).some((k) => sites[k].dir.angleTo(b.dir) < 0.02)),
  ]

  /** 不在海裡、不在建築或樹上，room 是要多留的空間（弧度） */
  const open = (d: THREE.Vector3, room: number, dry = 0.03) => {
    if (ground.radius(d) < SEA + dry) return false
    for (const b of places) if (d.distanceToSquared(b.dir) < (b.radius + room * 0.4) ** 2) return false
    for (const b of blockers) if (d.distanceToSquared(b.dir) < (b.radius + room) ** 2) return false
    return true
  }
  /** 站得穩：四周也都是陸地，而且不太斜 */
  const level = (d: THREE.Vector3) => {
    if (ground.normal(d, v).dot(d) < 0.93) return false
    const h = ground.radius(d)
    side.set(0, 1, 0).cross(d).normalize()
    back.crossVectors(d, side)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      probe.copy(d).addScaledVector(side, Math.cos(a) * 0.022).addScaledVector(back, Math.sin(a) * 0.022).normalize()
      const r = ground.radius(probe)
      if (r < SEA + 0.02 || Math.abs(r - h) > 0.035) return false
    }
    return true
  }
  const taken: THREE.Vector3[] = []
  /** 從想要的位置往外一圈圈找，第一個合適的就是 */
  const settleNear = (want: THREE.Vector3) => {
    const e = new THREE.Vector3(0, 1, 0).cross(want).normalize(), n = new THREE.Vector3().crossVectors(want, e), d = new THREE.Vector3()
    for (const strict of [true, false])
      for (let r = 0; r < 0.6; r += 0.012) {
        const count = Math.max(1, Math.round((r / 0.012) * 3))
        for (let i = 0; i < count; i++) {
          // 從南邊開始找，盡量站在建築前面
          const a = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * ((Math.PI * 2) / count) - Math.PI / 2
          d.copy(want).addScaledVector(e, Math.cos(a) * r).addScaledVector(n, Math.sin(a) * r).normalize()
          if (open(d, strict ? 0.03 : 0.014) && (!strict || (level(d) && offRoad(d) > 0.024)) && taken.every((t) => t.distanceTo(d) > 0.07)) return d.clone()
        }
      }
    return want.clone()
  }

  type Soul = {
    id: string; body: Body; home: THREE.Vector3; ease: THREE.Vector3; pose: Pose
    wait: number; near: boolean; greeted: boolean; met: boolean; talking: boolean; swell: number; tall: number
  }
  const pier = pierSite(ground)
  /** 船長站在碼頭靠岸那一端的旁邊，不擋住走道。碼頭可能緊鄰燈塔，所以只避開燈塔的平台 */
  const quay = () => {
    const d = new THREE.Vector3(), best = new THREE.Vector3()
    let least = Infinity
    for (const [room, far] of [[0.03, 0.08], [0.022, 0.1], [0.014, 1]]) {
      if (least < Infinity) break
      for (let along = -0.14; along <= 0.02; along += 0.008)
        for (let off = 0.038; off < 0.16; off += 0.008)
          for (const s of [1, -1]) {
            pier.spot(along, off * s, d)
            const cost = Math.hypot(along + 0.012, off)
            const high = ground.radius(d) - SEA
            if (cost >= least || cost > far || high < 0.025 || high > 0.13 || d.distanceTo(sites.home.dir) < 0.118) continue
            if (blockers.some((b) => d.distanceTo(b.dir) < b.radius + room) || !level(d)) continue
            least = cost
            best.copy(d)
          }
    }
    return least < Infinity ? best : settleNear(pier.dir)
  }
  const souls: Soul[] = people.map((p) => {
    // 工地主任和造島師永遠待在還空著的地旁邊，專案變多就跟著搬
    const free = Math.min(ROOM, Math.max(0, projects.length - 1))
    const site = p.near === 'slotA' ? plotDir(free) : p.near === 'slotB' ? plotDir(free + 1) : sites[p.near].dir
    const e = new THREE.Vector3(0, 1, 0).cross(site).normalize(), n = new THREE.Vector3().crossVectors(site, e)
    const captain = p.near === 'contact'
    const home = captain ? quay() : settleNear(site.clone().addScaledVector(e, Math.tan(p.east * DEG)).addScaledVector(n, Math.tan(p.north * DEG)).normalize())
    taken.push(home)
    // 平常面向南邊（鏡頭的方向），微微朝著自己的地標前方；船長看著碼頭
    const ease = captain ? pier.spot(0.03, 0, new THREE.Vector3()).sub(home) : n.clone().negate().addScaledVector(e, -Math.sign(p.east) * 0.35)
    const body = new Body(createResident(p.look), ground)
    body.put(home, ease)
    body.who.root.name = p.id
    body.who.update(0.3, taken.length * 1.7, { speed: 0 })
    root.add(body.who.root)
    return { id: p.id, body, home, ease, pose: { speed: 0, gaze: null }, wait: 3 + rand() * 6, near: false, greeted: false, met: false, talking: false, swell: 0, tall: p.look.height }
  })

  // ── 貓 ──
  const cat = new Body<Petter>(createCat(), ground)
  const catHome = settleNear(sites.home.dir.clone().addScaledVector(new THREE.Vector3(1, 0, 0), -0.16).addScaledVector(new THREE.Vector3(0, 1, 0), -0.17).normalize())
  cat.put(catHome, new THREE.Vector3(0.4, -1, 0.3))
  cat.who.root.name = 'cat'
  cat.who.update(0.3, 0, { speed: 0, sitting: true })
  root.add(cat.who.root)
  const catPose: Pose = { speed: 0, sitting: true, gaze: null }
  let catWait = 3, fond = 0, stuck = 0

  // ── 泡泡 ──
  const bubbles = new THREE.InstancedMesh(bubble(), mat('#ffffff', { vertexColors: true, emissive: '#fff1dc', emissiveIntensity: 0.3 }), souls.length)
  bubbles.frustumCulled = false
  root.add(bubbles)
  const size = new THREE.Vector3(), place = new THREE.Vector3(), spin = new THREE.Quaternion()

  const spots: Spot[] = souls.map((s, i) => ({
    id: s.id,
    label: `和${people[i].name}聊天`,
    position: (out) => out.copy(s.body.who.root.position),
    reach: 0.42,
    pick: [s.body.who.root],
    action: { type: 'talk', resident: s.id },
  }))
  spots.push({
    id: 'cat', label: '摸摸小貓', position: (out) => out.copy(cat.who.root.position), reach: 0.3, pick: [cat.who.root],
    action: { type: 'pet' },
  })

  // ── 摸貓 ──
  let guest: Walker | null = null, patience = 0
  const seat = new THREE.Vector3(), flank = new THREE.Vector3(), spot = new THREE.Vector3()
  const petting: Residents['petting'] = {
    start(w) {
      guest = w
      patience = 7
      fond = 18 // 被摸過就會跟著走一陣子
      cat.walking = false
      cat.speed = 0
      flat(flank.subVectors(w.up, cat.up), cat.up)
      // 旅人站在貓的側面；那一側走不過去就繞一點
      for (let i = 0; i < 12; i++) {
        spot.copy(flank).applyAxisAngle(cat.up, (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.52)
        seat.copy(cat.up).addScaledVector(spot, PET_GAP / R).normalize()
        if (open(seat, 0.008, 0.014)) break
      }
      return seat
    },
    stop() {
      if (!guest) return
      guest = null
      cat.who.pet(false)
      cat.who.wave()
      catWait = 1.2
    },
    position: (out) => out.copy(cat.who.root.position),
  }
  /** 側身對著旅人，站到手剛好摸得到背的地方 */
  const cuddle = (w: Walker, f: Frame) => {
    const gap = cat.up.angleTo(w.up)
    const close = gap < 0.03 && w.speed < 0.06
    // 人走掉了，或說要摸卻一直沒來，就不等了
    patience = close ? 7 : patience - f.dt
    if (gap > 0.35 || patience < 0 || f.mode !== 'walk') return petting.stop()
    flat(flank.subVectors(w.up, cat.up), cat.up)
    if (close && w.forward.dot(flank) < -0.75) {
      flat(flank.copy(w.forward).negate(), cat.up)
      spot.copy(w.up).addScaledVector(w.forward, PET_GAP / R).normalize()
      cat.up.lerp(spot, 1 - Math.exp(-f.dt * 7)).normalize()
      flat(cat.forward, cat.up)
    }
    const spun = face(cat, cat.bearing(to.crossVectors(flank, cat.up)), f.dt, 7)
    cat.settle()
    stroke.lift = cat.who.root.position.length() - ground.radius(w.up)
    cat.who.pet(close)
    catPose.speed = f.still || f.dt <= 0 ? 0 : Math.min(0.05, (Math.abs(spun) / f.dt) * 0.02)
    catPose.sitting = false
    catPose.gaze = null
    catPose.calm = f.still
    cat.who.update(f.dt, f.time, catPose)
  }

  /** 平滑轉向，回傳這一格轉了多少 */
  const face = (b: Body, angle: number, dt: number, rate: number) => {
    const most = 5 * dt, a = Math.max(-most, Math.min(most, angle * (1 - Math.exp(-dt * rate))))
    b.turn(a)
    return a
  }

  const live = (s: Soul, f: Frame) => {
    const { body, pose } = s, w = f.walker
    const here = f.mode === 'walk'
    const gap = body.up.angleTo(w.up)
    const talking = f.talking === s.id
    if (s.talking && !talking && !f.still) body.who.wave() // 道別
    s.talking = talking
    s.near = here && gap < (s.near ? NEAR * 1.12 : NEAR)
    if (s.near && !s.greeted) {
      s.greeted = true
      if (!talking) body.who.wave()
    }
    pose.talking = talking
    pose.calm = f.still
    let spun = 0, want = 0
    if (talking || s.near) {
      body.walking = false
      s.wait = 2 + rand() * 4
      to.subVectors(w.up, body.up)
      const a = body.bearing(to)
      pose.gaze = a
      // 頭先轉，差太多身體才跟上；說話時整個人面向對方
      if (talking || Math.abs(a) > 0.5) spun = face(body, talking ? a : a - Math.sign(a) * 0.3, f.dt, 5)
    } else {
      pose.gaze = null
      if (f.still) body.walking = false
      if (body.walking) {
        to.subVectors(body.goal, body.up)
        const left = body.up.angleTo(body.goal), a = body.bearing(to)
        spun = face(body, a, f.dt, 4)
        if (left < 0.004) {
          body.walking = false
          s.wait = 4 + rand() * 9
        } else want = STROLL * Math.max(0, Math.cos(a)) * smooth(0, 0.012, left + 0.003)
      } else {
        // 站著的時候慢慢轉回平常的方向
        const a = body.bearing(s.ease)
        if (Math.abs(a) > 0.45) spun = face(body, a, f.dt, 1.6)
        s.wait -= f.dt
        if (s.wait < 0 && !f.still) {
          s.wait = 1.5
          const r = 0.018 + rand() * 0.03, t = rand() * Math.PI * 2
          side.set(0, 1, 0).cross(s.home).normalize()
          back.crossVectors(s.home, side)
          body.goal.copy(s.home).addScaledVector(side, Math.cos(t) * r).addScaledVector(back, Math.sin(t) * r).normalize()
          to.copy(body.up).lerp(body.goal, 0.5).normalize()
          body.walking = open(body.goal, 0.024) && open(to, 0.02) && level(body.goal) && offRoad(body.goal) > 0.02
        }
      }
    }
    body.speed += (want - body.speed) * (1 - Math.exp(-f.dt * 6))
    if (body.speed > 0.001) body.step((body.speed * f.dt) / R)
    if (body.speed > 0.001 || spun) body.settle()
    // 原地轉身時腳也會踏兩步
    pose.speed = f.still ? 0 : Math.max(body.speed, f.dt > 0 ? Math.min(0.045, (Math.abs(spun) / f.dt) * 0.03) : 0)
    body.who.update(f.dt, f.time, pose)
  }

  const prowl = (f: Frame) => {
    if (guest) cuddle(guest, f)
    if (guest) return
    const w = f.walker, b = cat, here = f.mode === 'walk' && !f.still
    const gap = b.up.angleTo(w.up)
    fond = Math.max(0, fond - f.dt)
    catWait -= f.dt
    const following = here && fond > 0 && gap < 0.6
    let want = 0, spun = 0
    catPose.gaze = null
    if (following) {
      to.subVectors(w.up, b.up)
      const a = b.bearing(to)
      catPose.gaze = a
      if (catWait < 0 && gap > (b.walking ? 0.036 : 0.06)) {
        b.walking = true
        spun = face(b, a, f.dt, 7)
        want = Math.min(0.5, 0.1 + (gap - 0.03) * 3.2) * Math.max(0.15, Math.cos(a))
      } else {
        b.walking = false
        if (Math.abs(a) > 0.7) spun = face(b, a, f.dt, 4)
      }
    } else if (b.walking && !f.still) {
      to.subVectors(b.goal, b.up)
      const a = b.bearing(to)
      spun = face(b, a, f.dt, 5)
      if (b.up.angleTo(b.goal) < 0.008 || catWait < -9) {
        b.walking = false
        catWait = 3 + rand() * 6
      } else want = CAT_PACE * Math.max(0.1, Math.cos(a))
    } else {
      if (here && gap < NEAR) {
        to.subVectors(w.up, b.up)
        catPose.gaze = b.bearing(to)
      }
      if (catWait < 0 && !f.still) {
        // 有人經過時，偶爾會自己跟上去
        if (here && gap < 0.28 && w.speed > 0.05 && rand() < 0.4) fond = 8 + rand() * 8
        catWait = 1
        const r = 0.05 + rand() * 0.12, t = rand() * Math.PI * 2
        side.set(0, 1, 0).cross(b.up).normalize()
        back.crossVectors(b.up, side)
        b.goal.copy(b.up).addScaledVector(side, Math.cos(t) * r).addScaledVector(back, Math.sin(t) * r).normalize()
        b.walking = b.goal.angleTo(catHome) < 0.5 && open(b.goal, 0.012)
      }
    }
    b.speed += (want - b.speed) * (1 - Math.exp(-f.dt * 7))
    if (b.speed > 0.002) {
      // 前面走不過去就往兩旁繞，繞不過就坐下
      const arc = (b.speed * f.dt) / R
      let ok = false
      for (let i = 0; i < 5 && !ok; i++) {
        const a = i === 0 ? 0 : (i % 2 ? 1 : -1) * (i < 3 ? 0.7 : 1.4)
        back.copy(b.forward).applyAxisAngle(b.up, a)
        probe.copy(b.up).addScaledVector(back, 0.014).normalize()
        if (!open(probe, 0.006, 0.02)) continue
        ok = true
        if (a) b.turn(a * Math.min(1, f.dt * 9))
      }
      if (ok) {
        stuck = 0
        b.step(arc)
      } else {
        b.speed = 0
        stuck += f.dt
        if (stuck > 0.4) { b.walking = false; stuck = 0; catWait = 2 + rand() * 3; if (!following) b.turn(1.2) }
      }
    }
    if (b.speed > 0.002 || spun) b.settle()
    catPose.speed = f.still ? 0 : Math.max(b.speed, f.dt > 0 ? Math.min(0.05, (Math.abs(spun) / f.dt) * 0.02) : 0)
    catPose.sitting = !b.walking && b.speed < 0.02
    catPose.calm = f.still
    b.who.update(f.dt, f.time, catPose)
  }

  const float = (s: Soul, i: number, f: Frame): number => {
    const o = s.body.who.root
    // 遠遠就看得到；走近後會出現文字提示，泡泡就讓開
    const gap = s.body.up.distanceTo(f.walker.up)
    const show = !s.met && f.mode === 'walk' && !f.talking && gap > 0.15 && gap < 0.8 ? 1 : 0
    s.swell += (show - s.swell) * (1 - Math.exp(-f.dt * 9))
    if (s.swell < 0.004) mtx.makeScale(0, 0, 0)
    else {
      const bob = f.still ? 0 : Math.sin(f.time * 2.1 + i * 1.7) * 0.005
      place.copy(o.position).addScaledVector(s.body.up, 0.13 * s.tall * 1.34 + 0.008 + bob)
      flat(to.subVectors(f.walker.up, s.body.up), s.body.up)
      side.crossVectors(s.body.up, to)
      spin.setFromRotationMatrix(mtx.makeBasis(side, s.body.up, to))
      mtx.compose(place, spin, size.setScalar(s.swell * (1 + s.swell * (1 - s.swell) * 0.9) * smooth(0.8, 0.5, gap) * 1.25))
    }
    bubbles.setMatrixAt(i, mtx)
    return s.swell
  }

  const lazy = {} as Frame
  /** 這一格要不要算。看不到的移出場景，遠的不動，中等距離的一秒算 30 次；時間差寫進 lazy */
  const awake = (b: Body, f: Frame, low: boolean, always: boolean) => {
    const near = b.up.dot(f.walker.up), seen = !low || near > SIGHT, o = b.who.root
    if (seen !== (o.parent === root)) { if (seen) root.add(o); else root.remove(o) }
    if (!seen || near < AWAKE) { b.owed = 0; return false }
    b.owed += f.dt
    if (!always && near < CLOSE && b.owed < LAZY) return false
    lazy.dt = Math.min(0.06, b.owed)
    lazy.time = f.time; lazy.still = f.still; lazy.night = f.night; lazy.mode = f.mode; lazy.walker = f.walker; lazy.talking = f.talking
    b.owed = 0
    return true
  }

  return {
    root,
    spots,
    petting,
    update(f) {
      // 從太空看、在室內時：不畫也不算
      root.visible = f.mode !== 'orbit' && f.mode !== 'inside'
      if (!root.visible) return
      const low = f.mode === 'walk' || f.mode === 'sail'
      let puffed = 0
      for (let i = 0; i < souls.length; i++) {
        const s = souls[i]
        if (awake(s.body, f, low, f.talking === s.id)) live(s, lazy)
        puffed = Math.max(puffed, float(s, i, f))
      }
      bubbles.visible = puffed > 0.004
      if (bubbles.visible) bubbles.instanceMatrix.needsUpdate = true
      if (awake(cat, f, low, !!guest)) prowl(lazy)
    },
    positionOf(id, out) {
      const s = souls.find((x) => x.id === id)
      return s ? out.copy(s.body.who.root.position) : out
    },
    met(id) {
      const s = souls.find((x) => x.id === id)
      if (s) s.met = true
    },
  }
}
