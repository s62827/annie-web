import * as THREE from 'three'
import type { Ground } from './ground'
import type { Walker } from './types'

export type Input = { x: number; y: number }
/** 走不過去的地方：樹幹、建築。radius 是弧度 */
export type Blocker = { dir: THREE.Vector3; radius: number }
/** 可以走在水上的木棧道：從 from 到 to，寬度與高度（離星球中心） */
/** 可以踩上去的圓台與台階，top 是檯面到星球中心的距離 */
export type Pad = { dir: THREE.Vector3; radius: number; top: number }
export type Deck = { from: THREE.Vector3; to: THREE.Vector3; half: number; radius: number }

const PACE = 0.44
const RUN = 0.85
const BODY = 0.011 // 身體半徑，弧度

const q = new THREE.Quaternion()
const next = new THREE.Vector3(), step = new THREE.Vector3(), side = new THREE.Vector3(), away = new THREE.Vector3(), goalDir = new THREE.Vector3()

/** 讓向量重新貼齊球面的切平面 */
export const flatten = (v: THREE.Vector3, up: THREE.Vector3) => v.addScaledVector(up, -v.dot(up)).normalize()

export function createWalk(ground: Ground, sea: number, blockers: Blocker[], decks: Deck[], pads: Pad[] = []) {
  const w: Walker = { up: new THREE.Vector3(0, 1, 0), forward: new THREE.Vector3(0, 0, 1), speed: 0 }
  /** 鏡頭面向的方向，和人分開，轉身時畫面才不會甩 */
  const look = new THREE.Vector3(0, 0, 1)
  let goal: THREE.Vector3 | null = null
  let stuck = 0
  let radius = 3
  let arrive: (() => void) | null = null, giveUp: (() => void) | null = null
  let stopAt = 0
  let ghost = false
  let real = 0
  const was = new THREE.Vector3()

  /** 站在棧道上時回傳棧道高度，否則 0 */
  const deckAt = (d: THREE.Vector3) => {
    for (const k of decks) {
      step.subVectors(k.to, k.from)
      const len = step.length()
      step.divideScalar(len)
      side.subVectors(d, k.from)
      const along = side.dot(step)
      if (along < -k.half || along > len) continue
      if (side.addScaledVector(step, -along).length() < k.half) return k.radius
    }
    return 0
  }
  const height = (d: THREE.Vector3) => {
    let h = Math.max(ground.radius(d), deckAt(d))
    for (const k of pads) if (k.top > h && d.angleTo(k.dir) < k.radius) h = k.top
    return h
  }
  const open = (d: THREE.Vector3) => deckAt(d) > 0 || ground.radius(d) > sea + 0.012

  const carry = (to: THREE.Vector3) => {
    q.setFromUnitVectors(w.up, to)
    w.forward.applyQuaternion(q)
    look.applyQuaternion(q)
    w.up.copy(to)
    flatten(w.forward, w.up)
    flatten(look, w.up)
  }

  return {
    walker: w,
    look,
    get radius() { return radius },
    get busy() { return !!goal },
    /** 實際移動的速度：頂著牆時是 0，腳才不會原地空跑 */
    get pace() { return real },
    open,
    height,
    place(up: THREE.Vector3, facing: THREE.Vector3) {
      w.up.copy(up).normalize()
      flatten(w.forward.copy(facing), w.up)
      look.copy(w.forward)
      w.speed = 0
      goal = null
      arrive = null
      radius = height(w.up)
    },
    /** 走到指定方向，到了之後做一件事；一直被擋住就放棄，改叫 fail */
    goTo(dir: THREE.Vector3, near = 0.02, then?: () => void, fail?: () => void) {
      goal = goalDir.copy(dir).normalize()
      stopAt = near
      arrive = then ?? null
      giveUp = fail ?? null
      stuck = 0
    },
    stop() { goal = null; arrive = null },
    /** 進出門時暫時忽略牆壁 */
    set ghost(on: boolean) { ghost = on },
    /** 離某個人太近時往外退一步，面向不變。回傳是否真的退了 */
    nudge(from: THREE.Vector3, amount: number) {
      flatten(away.copy(from), w.up).negate()
      if (!Number.isFinite(away.x)) away.copy(w.forward).negate()
      for (const turn of [0, 0.8, -0.8, 1.5, -1.5]) {
        next.copy(w.up).addScaledVector(side.copy(away).applyAxisAngle(w.up, turn), amount).normalize()
        if (open(next) && blockers.every((b) => b.dir === from || next.angleTo(b.dir) > b.radius + BODY * 0.8)) { carry(next); return true }
      }
      return false
    },
    /** 拖曳轉動視角 */
    turn(angle: number) {
      look.applyAxisAngle(w.up, angle)
      flatten(look, w.up)
    },
    update(input: Input, dt: number, run = false) {
      const pace = run ? RUN : PACE
      was.copy(w.up)
      let want = 0
      const manual = Math.hypot(input.x, input.y)
      if (manual > 0.12) {
        goal = null
        arrive = null
        side.crossVectors(look, w.up)
        step.copy(look).multiplyScalar(input.y).addScaledVector(side, input.x).normalize()
        want = Math.min(1, manual)
      } else if (goal) {
        const left = w.up.angleTo(goal)
        if (left < stopAt + BODY) {
          const done = arrive
          goal = null
          arrive = null
          w.speed *= 0.5
          done?.()
        } else {
          flatten(step.copy(goal), w.up)
          want = Math.min(1, 0.35 + left * 14)
        }
      }

      if (want) {
        // 先轉身再加速，轉彎的弧線比較自然
        const turn = 1 - Math.exp(-dt * 11)
        if (w.forward.dot(step) < -0.95) w.forward.addScaledVector(side.crossVectors(w.up, w.forward), 0.3)
        w.forward.lerp(step, turn)
        flatten(w.forward, w.up)
        want *= Math.max(0.25, w.forward.dot(step))
      }
      w.speed += (want * pace - w.speed) * (1 - Math.exp(-dt * (want ? 7 : 11)))
      if (w.speed < 0.002) w.speed = 0

      if (w.speed) {
        const arc = (w.speed * dt) / radius
        next.copy(w.up).addScaledVector(w.forward, arc).normalize()
        let bumped = false
        for (const b of blockers) {
          if (ghost) break
          const min = b.radius + BODY
          const a = next.angleTo(b.dir)
          if (a >= min) continue
          bumped = true
          // 沿著障礙物外圍滑過去，不要卡住
          flatten(away.copy(b.dir), next).negate()
          next.addScaledVector(away, Math.min(min - a, arc * 1.5)).normalize()
          if (goal) next.addScaledVector(side.crossVectors(next, away), arc * 0.9).normalize()
        }
        if (!ghost && !open(next)) {
          // 碰到水邊：試著往左右沿岸走
          bumped = true
          let ok = false
          for (const s of [0.7, -0.7, 1.35, -1.35]) {
            away.copy(w.forward).applyAxisAngle(w.up, s)
            next.copy(w.up).addScaledVector(away, arc * 0.8).normalize()
            if (open(next)) { ok = true; break }
          }
          if (!ok) { next.copy(w.up); w.speed *= 0.6 }
        }
        carry(next)
        stuck = bumped ? stuck + dt : Math.max(0, stuck - dt * 2)
        if (goal && stuck > 1.6) { const fail = giveUp; goal = null; arrive = giveUp = null; fail?.() }
      }

      real += ((was.distanceTo(w.up) * radius) / Math.max(dt, 1e-3) - real) * (1 - Math.exp(-dt * 14))
      if (real < 0.004) real = 0

      // 往前走時鏡頭慢慢繞到背後；往回走不轉，免得暈
      const f = w.forward.dot(look)
      if (w.speed > 0.05 && f > -0.55) {
        look.lerp(w.forward, (1 - Math.exp(-dt * 1.7)) * Math.min(1.5, w.speed / PACE))
        flatten(look, w.up)
      }
      radius += (height(w.up) - radius) * (1 - Math.exp(-dt * 16))
    },
  }
}
export type Walk = ReturnType<typeof createWalk>
