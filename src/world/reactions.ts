import * as THREE from 'three'
import { birdPaint, birdShape } from './birds'
import type { Landmarks } from './landmarks'
import type { Trees } from './scenery'
import type { Shot } from './sound'
import { mat, patch, R, rng, SEA, sites, smooth, type SiteKey } from './terrain'
import type { Frame, Mode, Part, Spot } from './types'

const ANY: Mode[] = ['orbit', 'walk', 'sail'], NEAR: Mode[] = ['walk', 'sail']
const Y = new THREE.Vector3(0, 1, 0)
const lerp = THREE.MathUtils.lerp
/** 往目標靠近，和更新率無關 */
const ease = (a: number, b: number, rate: number, dt: number) => b + (a - b) * Math.exp(-rate * dt)
/** 彈簧。重複觸發時只改目標或速度，所以動作不會跳 */
type Spring = { x: number; v: number; to: number }
const spring = (): Spring => ({ x: 0, v: 0, to: 0 })
const pull = (s: Spring, k: number, c: number, dt: number) => {
  s.v += (k * (s.to - s.x) - c * s.v) * dt
  s.x += s.v * dt
}

/** 四道星芒的小星星 */
const starMap = () => {
  const c = document.createElement('canvas'), n = 96, h = n / 2
  c.width = c.height = n
  const g = c.getContext('2d')!
  const glow = (sx: number, sy: number, a: number) => {
    const r = g.createRadialGradient(0, 0, 0, 0, 0, h)
    r.addColorStop(0, `rgba(255,255,255,${a})`)
    r.addColorStop(0.35, `rgba(255,255,255,${a * 0.3})`)
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.setTransform(sx, 0, 0, sy, h, h)
    g.fillStyle = r
    g.fillRect(-n, -n, n * 2, n * 2)
  }
  glow(1, 0.05, 1)
  glow(0.05, 1, 1)
  glow(0.42, 0.42, 0.9)
  return new THREE.CanvasTexture(c)
}

/** 點了會有反應的地標和樹。play 用來放音效 */
export function createReactions(landmarks: Landmarks, trees: Trees, play: (name: Shot) => void = () => {}): Part {
  const { act, parts, groups, boat } = landmarks
  const root = new THREE.Group()
  root.name = 'reactions'
  const rand = rng(91)
  let still = false

  // ── 燈塔：點亮後光束掃十秒，晚上會一直轉 ──
  const beam = { left: 0, level: 0, speed: 0, lamp: spring() }
  parts.beam.pivot.rotation.y = 0.5
  const lighthouse = (f: Frame) => {
    beam.left = Math.max(0, beam.left - f.dt)
    const on = beam.left > 0, dark = f.night > 0.5
    beam.level = ease(beam.level, on ? (dark ? 1 : 0.62) : dark ? 0.5 : 0, on ? 3 : 1.1, f.dt)
    beam.speed = ease(beam.speed, still ? 0 : on ? 1.5 : 0.5, 1.4, f.dt)
    beam.lamp.to = on ? 1 : 0
    pull(beam.lamp, 40, on ? 6 : 12, f.dt)
    parts.beam.pivot.visible = beam.level > 0.01
    parts.beam.pivot.rotation.y += beam.speed * f.dt
    parts.beam.opacity.value = beam.level
    parts.lamp.boost = beam.lamp.x * lerp(3.4, 1.6, f.night)
    parts.windows.home.boost = beam.lamp.x * (1 - f.night)
  }

  // ── 風車：用力推一把，慢慢停下來 ──
  const mill = landmarks.spins.find((s) => s.o === parts.blades)!
  let wind = 0
  const windmill = (f: Frame) => {
    wind *= Math.exp(-f.dt * 0.42)
    mill.boost = ease(mill.boost, -wind, 2.4, f.dt)
    parts.windows.about.boost = ease(parts.windows.about.boost, Math.min(1, wind / 5) * (1 - f.night * 0.6), 4, f.dt)
  }

  // ── 天文台：圓頂轉一圈，天窗打開，望遠鏡升起來 ──
  const view = { left: 0, light: 0, times: 0, turn: spring(), open: spring(), rise: spring() }
  const aims = [0.5, -0.55, 0.12]
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starMap(), color: '#fff2cc', blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }))
  // 望遠鏡完全升起時的方向
  star.position.set(0, 0.09 + Math.cos(0.58) * 0.72, 0.05 + Math.sin(0.58) * 0.72)
  star.raycast = () => {}
  star.visible = false
  star.renderOrder = 6
  parts.dome.add(star)
  const observatory = (f: Frame) => {
    view.left = Math.max(0, view.left - f.dt)
    const on = view.left > 0
    view.light = ease(view.light, on ? 1 : 0, 2.6, f.dt)
    if (!still) {
      view.open.to = on || view.rise.x > 0.12 ? 1 : 0
      view.rise.to = on && view.open.x > 0.7 ? 1 : 0
      pull(view.turn, 1.8, 2.5, f.dt)
      pull(view.open, 16, 7, f.dt)
      pull(view.rise, 14, 6, f.dt)
    } else {
      // 減少動態時直接回到關好的樣子，不要停在一半
      for (const k of [view.open, view.rise]) k.x = k.v = k.to = 0
      view.turn.x = view.turn.to
      view.turn.v = 0
    }
    act.turn = view.turn.x
    act.open = view.open.x
    act.rise = view.rise.x
    parts.inside.boost = view.light * lerp(1.1, -0.35, f.night)
    parts.eye.boost = Math.max(0, view.rise.x) * lerp(1.2, -0.5, f.night)
    parts.windows.project.boost = view.light * (1 - f.night * 0.7)
    const shine = (still ? view.light : smooth(0.55, 1, view.rise.x) * (1 - smooth(0.08, 0.5, Math.abs(view.turn.v)))) * f.night
    star.visible = shine > 0.02
    if (star.visible) {
      star.material.opacity = shine
      star.scale.setScalar(still ? 0.3 : (0.29 + Math.sin(f.time * 5.3) * 0.05 + Math.sin(f.time * 12.1) * 0.03) * shine)
    }
  }

  // ── 小屋：窗戶亮起來，煙囪吐幾個煙圈 ──
  const RINGS = 12
  const home = { left: 0, light: spring(), queue: 0, wait: 0 }
  const smoke = Array.from({ length: RINGS }, () => ({ age: 9, life: 3, side: 0, tip: 0 }))
  const fade = new THREE.InstancedBufferAttribute(new Float32Array(RINGS), 1).setUsage(THREE.DynamicDrawUsage)
  const ringShape = new THREE.TorusGeometry(0.036, 0.014, 7, 16).rotateX(Math.PI / 2)
  ringShape.setAttribute('aFade', fade)
  const rings = new THREE.InstancedMesh(ringShape, patch(
    mat('#ffffff', { transparent: true, depthWrite: false, flatShading: false, emissive: '#ffffff', emissiveIntensity: 0.16 }), 'smoke-ring', (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFade; varying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= vFade;')
    }), RINGS)
  const flue = parts.chimney.position.clone().applyMatrix4(groups.blog.matrix)
  const flueUp = sites.blog.dir, flueEast = new THREE.Vector3().crossVectors(Y, flueUp).normalize()
  const flueTurn = groups.blog.quaternion.clone()

  // ── 旗子：一陣大風 ──
  const gust = [0, 0]

  // ── 樹：搖一搖，掉幾片葉子，偶爾飛出一隻小鳥 ──
  const sway = Array.from({ length: 8 }, () => ({ i: -1, x: spring(), z: spring() }))
  const LEAVES = 72, BIRDS = 3
  type Bit = { age: number; life: number; floor: number; p: THREE.Vector3; v: THREE.Vector3; up: THREE.Vector3; a: number; b: number; wa: number; wb: number }
  const bits = (n: number): Bit[] => Array.from({ length: n }, () => ({
    age: 9, life: 0, floor: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), up: new THREE.Vector3(), a: 0, b: 0, wa: 0, wb: 0,
  }))
  const leaves = bits(LEAVES), flock = bits(BIRDS)
  const leafShape = new THREE.BufferGeometry()
  leafShape.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 0.55, 0.2, 0, 0, 0, 1, 0, 0, -1, 0, 0, 1, -0.55, 0.2, 0].map((n) => n * 0.017), 3))
  leafShape.computeVertexNormals()
  const litter = new THREE.InstancedMesh(leafShape, mat('#ffffff', { side: THREE.DoubleSide }), LEAVES)
  litter.setColorAt(0, new THREE.Color())
  const beat = { value: 0 }
  const birds = new THREE.InstancedMesh(birdShape(BIRDS, rand), birdPaint(beat), BIRDS)
  let nextLeaf = 0, shaken = 0

  for (const o of [rings, litter, birds]) {
    o.frustumCulled = false
    o.visible = false
    o.raycast = () => {}
    o.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    root.add(o)
  }

  // ── 帆船：在太空點它會搖，船燈跟著眨眼 ──
  const deck = { left: 0, beat: 0, rock: spring(), roll: spring() }
  const sailboat = (f: Frame) => {
    pull(deck.rock, 24, 1.7, f.dt)
    pull(deck.roll, 20, 1.6, f.dt)
    act.rock = deck.rock.x
    act.roll = deck.roll.x
    deck.left = Math.max(0, deck.left - f.dt)
    deck.beat = deck.left ? deck.beat + f.dt : 0
    const wink = (0.5 - 0.5 * Math.cos(deck.beat * (still ? 2.1 : 7.5))) * Math.min(1, deck.left * 2)
    parts.lantern.boost = wink * lerp(4, -3.6, f.night)
  }

  // 每一格共用的暫存
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), tip = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), side = new THREE.Vector3()
  const none = new THREE.Matrix4().makeScale(0, 0, 0), origin = new THREE.Vector3()

  const puffing = (f: Frame) => {
    home.left = Math.max(0, home.left - f.dt)
    home.light.to = home.left > 0 ? 1 : 0
    pull(home.light, 46, home.left > 0 ? 7 : 13, f.dt)
    parts.windows.blog.boost = home.light.x * lerp(2.2, 0.9, f.night)
    home.wait -= f.dt
    if (home.queue && home.wait <= 0) {
      const r = smoke.find((r) => r.age >= r.life)
      if (r) {
        home.queue--
        home.wait = 0.5
        r.age = 0
        r.life = 2.8 + rand() * 0.6
        r.side = 0.05 + rand() * 0.09
        r.tip = (rand() - 0.5) * 0.5
      }
    }
    let alive = false
    for (let i = 0; i < RINGS; i++) {
      const r = smoke[i]
      if (r.age >= r.life) { rings.setMatrixAt(i, none); continue }
      alive = true
      r.age += f.dt
      const t = Math.min(1, r.age / r.life), up = 1 - (1 - t) ** 1.35
      p.copy(flue).addScaledVector(flueUp, 0.02 + up * 0.6).addScaledVector(flueEast, r.side * t * t * 2)
      q.copy(flueTurn).multiply(tip.setFromEuler(e.set(0.45 + r.tip * t, 0, -r.tip * t)))
      rings.setMatrixAt(i, m.compose(p, q, s.setScalar(0.75 + up * 2.1)))
      fade.setX(i, smooth(0, 0.08, t) * (1 - smooth(0.4, 1, t)) * 0.9)
    }
    rings.visible = alive
    if (alive) rings.instanceMatrix.needsUpdate = fade.needsUpdate = true
  }

  const shake = (hit?: THREE.Intersection) => {
    const i = hit ? trees.find(hit.object, hit.instanceId) : -1
    if (i < 0) return
    play('pop')
    if (still) return
    const t = trees.spots[i]
    let slot = sway.find((w) => w.i === i) ?? sway.find((w) => w.i < 0)
    if (!slot) { // 都在忙，借用搖得最小的那一棵
      slot = sway.reduce((a, b) => (Math.abs(a.x.x) + Math.abs(a.z.x) < Math.abs(b.x.x) + Math.abs(b.z.x) ? a : b))
      trees.pose(slot.i, 0, 0)
    }
    if (slot.i !== i) { slot.i = i; slot.x.x = slot.x.v = slot.z.x = slot.z.v = 0 }
    const a = rand() * 6.28
    slot.x.v = THREE.MathUtils.clamp(slot.x.v + Math.cos(a) * 2.7, -3.4, 3.4)
    slot.z.v = THREE.MathUtils.clamp(slot.z.v + Math.sin(a) * 2.7, -3.4, 3.4)

    const floor = t.pos.length() + 0.012
    /** 從樹冠裡的隨機位置出發 */
    const from = (b: Bit, up: number, spread: number) => {
      const a = rand() * 6.28
      side.crossVectors(Y, t.dir).normalize().applyAxisAngle(t.dir, a)
      b.age = 0
      b.floor = floor
      b.up.copy(t.dir)
      b.p.copy(t.pos).addScaledVector(t.dir, up * t.size.y).addScaledVector(side, spread * t.size.x)
    }
    for (let n = 7 + ((rand() * 4) | 0); n--;) {
      const b = leaves[nextLeaf]
      from(b, 0.12 + rand() * 0.12, 0.055)
      b.life = 1.9 + rand() * 0.8
      b.v.copy(side).multiplyScalar(0.12 + rand() * 0.16).addScaledVector(t.dir, 0.16 + rand() * 0.22)
      b.a = rand() * 6; b.b = rand() * 6; b.wa = 2 + rand() * 4; b.wb = 1 + rand() * 3
      litter.setColorAt(nextLeaf, t.color)
      nextLeaf = (nextLeaf + 1) % LEAVES
    }
    litter.instanceColor!.needsUpdate = true
    // 第一次一定有鳥，之後看運氣
    const b = flock.find((b) => b.age >= b.life)
    if (b && (!shaken++ || rand() < 0.4)) {
      from(b, 0.24, 0.02)
      b.life = 4.6
      b.v.copy(side).multiplyScalar(0.3).addScaledVector(t.dir, 0.5)
      b.wa = rand() < 0.5 ? 0.8 : -0.8
    }
  }

  const woods = (f: Frame) => {
    for (const w of sway) {
      if (w.i < 0) continue
      pull(w.x, 74, 2.7, f.dt)
      pull(w.z, 74, 2.7, f.dt)
      const calm = Math.abs(w.x.x) + Math.abs(w.z.x) < 0.002 && Math.abs(w.x.v) + Math.abs(w.z.v) < 0.02
      trees.pose(w.i, calm ? 0 : w.x.x, calm ? 0 : w.z.x)
      if (calm) w.i = -1
    }
    let alive = false
    for (let i = 0; i < LEAVES; i++) {
      const b = leaves[i]
      if (b.age >= b.life) { litter.setMatrixAt(i, none); continue }
      alive = true
      b.age += f.dt
      if (b.p.length() > b.floor) { // 落到地上就停住
        b.v.addScaledVector(b.up, -0.62 * f.dt).multiplyScalar(Math.exp(-1.7 * f.dt))
        b.p.addScaledVector(b.v, f.dt)
        b.a += b.wa * f.dt
        b.b += b.wb * f.dt
      }
      q.setFromUnitVectors(Y, b.up).multiply(tip.setFromEuler(e.set(Math.sin(b.a) * 0.9, b.b, Math.cos(b.a) * 0.7)))
      litter.setMatrixAt(i, m.compose(b.p, q, s.setScalar(Math.max(0, Math.min(1, b.age * 8, (b.life - b.age) * 2.6)))))
    }
    litter.visible = alive
    if (alive) litter.instanceMatrix.needsUpdate = true

    alive = false
    for (let i = 0; i < BIRDS; i++) {
      const b = flock[i]
      if (b.age >= b.life) { birds.setMatrixAt(i, none); continue }
      alive = true
      b.age += f.dt
      // 先衝出樹冠，再繞著弧線飛遠
      b.v.addScaledVector(b.up, -0.12 * f.dt).applyAxisAngle(b.up, b.wa * f.dt)
      b.p.addScaledVector(b.v, f.dt)
      m.lookAt(b.v, origin, b.up)
      q.setFromRotationMatrix(m)
      birds.setMatrixAt(i, m.compose(b.p, q, s.setScalar(0.24 * Math.max(0, Math.min(1, b.age * 5, (b.life - b.age) * 1.2)))))
    }
    birds.visible = alive
    if (alive) { beat.value += f.dt * 1.7; birds.instanceMatrix.needsUpdate = true }
  }

  // ── 點擊 ──
  const ball = new THREE.Sphere(), edge = new THREE.Vector3()
  /** 射線先碰到星球，後面的東西就不算點到 */
  const front = (o: THREE.Object3D) => o.traverse((x) => {
    if (!(x as THREE.Mesh).isMesh) return
    const cast = x.raycast
    x.raycast = (rc, list) => {
      const from = list.length
      cast.call(x, rc, list)
      if (list.length === from) return
      ball.center.setFromMatrixPosition(root.matrixWorld)
      ball.radius = SEA * 0.985 * root.matrixWorld.getMaxScaleOnAxis()
      if (!rc.ray.intersectSphere(ball, edge)) return
      const near = edge.distanceTo(rc.ray.origin)
      for (let i = list.length - 1; i >= from; i--) if (list[i].distance > near) list.splice(i, 1)
    }
  })
  const body = (o: THREE.Object3D, name: string) => o.getObjectByName(name)!
  type Run = (hit?: THREE.Intersection) => void
  const spot = (id: string, label: string, key: SiteKey, pick: THREE.Object3D[], run: Run, modes = ANY, enabled = () => true): Spot => {
    pick.forEach(front)
    return { id: `play-${id}`, label, position: (o) => o.copy(sites[key].dir).multiplyScalar(R), reach: 0, pick, modes, action: { type: 'play', run }, enabled }
  }
  const air = new THREE.MeshBasicMaterial()
  /** 從太空看，地標只有幾十個像素，用看不見的圓柱當點擊範圍，手指才點得到。走在地上時直接點模型，才不會擋到門 */
  const landmark = (id: string, label: string, key: SiteKey, g: THREE.Object3D, bodies: THREE.Object3D[], r: number, h: number, run: Run, near = NEAR) => {
    const area = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8).translate(0, h / 2, 0), air)
    area.name = 'reach'
    area.visible = false
    g.add(area)
    const shown = () => { for (let o: THREE.Object3D | null = g; o && o !== root.parent; o = o.parent) if (!o.visible) return false; return true }
    const far = spot(`${id}-far`, label, key, [area], run, ['orbit'], shown)
    return near.length ? [spot(id, label, key, bodies, run, near, shown), far] : [far]
  }
  const flag = (i: 0 | 1) => {
    const g = parts.flags[i].parent!
    return landmark(`flag-${i}`, '揮揮旗子', 'project', g, [body(g, 'plot'), parts.flags[i]], 0.36, 0.55, () => { gust[i] = 1; play('pop') })
  }

  const spots: Spot[] = [
    ...landmark('lighthouse', '點亮燈塔', 'home', groups.home, [body(groups.home, 'lighthouse')], 0.3, 1.25, () => { beam.left = 10; play('lamp') }),
    ...landmark('windmill', '推動風車', 'about', groups.about, [body(groups.about, 'windmill'), parts.blades], 0.4, 1.15, () => { wind = Math.min(17, wind + 10); play('mill') }),
    ...landmark('observatory', '打開圓頂', 'project', groups.project, [body(groups.project, 'observatory'), parts.dome], 0.46, 0.85, () => {
      view.left = 11
      if (!still && view.turn.to - view.turn.x < 2) view.turn.to = ++view.times * Math.PI * 2 + aims[view.times % 3]
      play('dome')
    }),
    ...landmark('cottage', '敲敲小屋', 'blog', groups.blog, [body(groups.blog, 'cottage')], 0.34, 0.6, () => {
      home.left = 7
      if (!still) home.queue = Math.min(8, home.queue + 4)
      play('chime')
    }),
    ...flag(0), ...flag(1),
    ...landmark('boat', '搖搖船', 'contact', boat, [], 0.38, 0.75, () => {
      deck.left = 3.4
      if (!still) {
        deck.roll.v = Math.min(1.5, deck.roll.v + 1.1)
        deck.rock.v = Math.max(-0.9, deck.rock.v - 0.6)
      }
      play('bell')
    }, []),
    spot('tree', '搖搖樹', 'home', trees.meshes, shake),
  ]

  return {
    root, spots,
    update(f) {
      still = f.still
      lighthouse(f)
      windmill(f)
      observatory(f)
      puffing(f)
      for (const i of [0, 1]) {
        gust[i] *= Math.exp(-f.dt * 0.5)
        act.flutter[i] = ease(act.flutter[i], gust[i], 5, f.dt)
      }
      woods(f)
      sailboat(f)
    },
  }
}
