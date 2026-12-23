// 其他專案的房子：每一棟都有專案看板、技術、GitHub、成品網址和出口，造型與窗外的世界由各種屋型決定
import * as THREE from 'three'
import type { Project } from '../../data'
import { tones, type Tone } from '../houses'
import type { Frame, HouseId } from '../types'
import { C, seeded, type P, type Rect } from './sculpt'
import { doorway, write } from './shell'
import { FONT, LAMP, OWN, Stage, STAR, WINK, type Mark, type Part, type Room } from './stage'
import { vista, type Vista } from './vista'

const BOARD: Rect = [32, 32, 600, 400], SCREEN: Rect = [32, 460, 320, 200], PLATE: Rect = [372, 460, 240, 84]
/** 各屋型自己畫圖的空位 */
export const ART: Rect = [32, 690, 600, 300], ART2: Rect = [664, 604, 328, 388]
const LABEL = (i: number): Rect => [664, 32 + i * 92, 300, 84]

/** 看板與標籤的紙色、墨色 */
export type Ink = { board: [paper: string, ink: string, soft: string, accent: string]; label: [paper: string, ink: string, edge: string]; art?: (c: CanvasRenderingContext2D, tone: Tone, turn: number) => void }
type XZ = readonly [x: number, z: number]
export type Slot = { at: P; ry?: number; stand: XZ }
type Move = 'sway' | 'hop' | 'spin' | 'slide'

export class Kit {
  readonly f: Part
  /** 屋外的立體景物，不投影也不參與遮蔽 */
  readonly far: Part
  readonly rand: () => number
  readonly tone: Tone
  /** 同一種屋型的季節或天氣，0 到 2 */
  readonly turn: number
  private moves: { part: Part; mark: Mark; how: Move; at: P; ry: number; i: number }[] = []
  private drifts: { mesh: THREE.InstancedMesh; seeds: Float32Array; box: readonly number[]; speed: number; flat: boolean }[] = []
  private exit: ReturnType<typeof doorway> | null = null
  constructor(readonly st: Stage, readonly project: Project, readonly names: string[], seed: number, tone: number) {
    this.f = st.fixed
    this.far = st.part({ ao: 0 })
    this.far.solid = this.far.cast = this.far.receive = this.far.block = false
    this.rand = seeded(seed)
    this.tone = tones[tone % tones.length]
    this.turn = (seed >>> 16) % 3
  }
  /** 依季節挑一個 */
  of<T>(...list: T[]) { return list[this.turn % list.length] }
  pick<T>(list: readonly T[]) { return list[Math.floor(this.rand() * list.length)] }

  scenery(v: Vista) {
    this.st.scene.add(vista(v, this.turn * 5 + this.rand() * 11, this.st.uTime, this.st.uStill))
    this.st.scene.background = new THREE.Color(v.sky[2])
  }

  /** 專案看板。at 是畫面中心，frame 在同一個座標裡加框；swing 是吊著的，會晃 */
  board(at: P, ry: number, w: number, stand: XZ, frame: (s: Part, w: number, h: number) => void, o: { rx?: number; swing?: number; glow?: number } = {}) {
    const h = (w * 2) / 3, m = this.st.mark('project'), up = o.swing ?? 0
    const p = this.part(m, [at[0], at[1] + up, at[2]], ry)
    p.at(0, -up, 0, { rx: o.rx }, (s) => { frame(s, w, h); s.print(w, h, BOARD, 0, 0, 0.004, { glow: o.glow ?? 0.18 }) })
    this.moves.push({ part: p, mark: m, how: up ? 'sway' : 'hop', at: [at[0], at[1] + up, at[2]], ry, i: 0 })
    this.st.spot('project', '看專案介紹', [p], stand, 0.17, { type: 'project', slug: this.project.slug })
    this.wink(at[0] + (Math.cos(ry) * w) / 2.3, at[1] + h / 2.4, at[2] + 0.02, 0)
  }
  private part(m: Mark | undefined, at: P, ry: number) {
    const p = this.st.part({ mark: m, ao: 0.6 }).put(at[0], at[1], at[2], ry)
    p.cast = false
    return p
  }

  /** 每種技術一件東西。build 在自己的座標裡做造型，並用 tag 貼上名字 */
  tech(slots: Slot[], how: Move, build: (s: Part, tag: (w: number, x?: number, y?: number, z?: number, rx?: number) => void, i: number) => void) {
    this.names.forEach((name, i) => {
      const s = slots[i], id = `tech-${i}`, m = this.st.mark(id), p = this.part(m, s.at, s.ry ?? 0)
      build(p, (w, x = 0, y = 0, z = 0, rx = 0) => p.print(w, w * 0.28, LABEL(i), x, y, z, { rx, glow: 0.2 }), i)
      this.moves.push({ part: p, mark: m, how, at: s.at, ry: s.ry ?? 0, i })
      this.st.play(id, `看看 ${name}`, [p], s.stand, 0.12)
    })
  }

  /** GitHub：蹲在名牌上的小貓 */
  cat(at: P, ry: number, stand: XZ, hex: string = C.ink, collar: string = this.tone.accent) {
    const url = this.project.repo
    if (!url) return
    const m = this.st.mark('repo'), p = this.part(m, at, ry)
    p.box(0.078, 0.028, 0.044, C.oak, 0, 0.014, 0, { bevel: 0.003 }); p.print(0.072, 0.0252, PLATE, 0, 0.0142, 0.0224, { glow: 0.2 })
    p.at(0, 0.028, -0.002, {}, (s) => {
      s.lathe([[0, 0], [0.021, 0], [0.023, 0.012], [0.015, 0.034], [0.01, 0.042], [0, 0.043]], 9, hex)
      s.ico(0.017, 1, hex, 0, 0.052, 0.004, { sy: 0.88 })
      for (const k of [-1, 1]) { s.cyl(0, 0.0062, 0.013, 4, hex, k * 0.0096, 0.0705, 0.002, { rz: -k * 0.2 }); s.ico(0.0036, 0, '#ffd66b', k * 0.0066, 0.0535, 0.0185, { glow: 0.8 }); s.ico(0.0072, 0, hex, k * 0.0105, 0.004, 0.017, { sz: 1.3 }) }
      s.ico(0.0018, 0, C.coral, 0, 0.0485, 0.021); s.torus(0.0125, 0.0026, 12, 4, collar, 0, 0.0405, 0.001); s.ico(0.0038, 0, C.brass, 0, 0.0375, 0.0135, { gloss: 1 })
      s.tube([[0.012, 0.004, -0.018], [0.03, 0.006, -0.014], [0.034, 0.018, -0.006], [0.028, 0.028, -0.004]], 0.0042, 5, hex, { end: 0.0034 })
    })
    this.moves.push({ part: p, mark: m, how: 'hop', at, ry, i: 0 })
    this.st.spot('repo', '看 GitHub', [p], stand, 0.13, { type: 'link', url })
  }

  /** 成品網址：會發光的小視窗 */
  screen(at: P, ry: number, stand: XZ) {
    const url = this.project.demo
    if (!url) return
    const m = this.st.mark('demo'), p = this.part(m, at, ry)
    p.lathe([[0, 0], [0.026, 0], [0.02, 0.006], [0.005, 0.01], [0.005, 0.024], [0, 0.024]], 10, C.brass, 0, 0, 0, { gloss: 1 })
    p.at(0, 0.058, 0, { rx: -0.1 }, (s) => { s.box(0.118, 0.077, 0.008, this.tone.trim, 0, 0, 0, { bevel: 0.003 }); s.print(0.108, 0.0675, SCREEN, 0, 0, 0.0045, { glow: 0.92 }) })
    this.st.glow.add(at[0], at[1] + 0.06, at[2] + 0.02, 0.1, '#8fd0ff', 0.16)
    this.moves.push({ part: p, mark: m, how: 'spin', at, ry, i: 0 })
    this.st.spot('demo', '打開網站', [p], stand, 0.13, { type: 'link', url })
  }

  door(at: P, ry: number, stand: XZ, port: string) {
    this.exit = doorway(this.st, at, ry, { leaf: this.tone.door, trim: this.tone.trim, frame: C.cream, port })
    this.st.leave(this.exit.mark, [this.exit.leaf], stand, 0.13)
  }
  /** 小驚喜：回傳餘勁，之後在 update 裡用 */
  toy(id: string, label: string, parts: (Part | THREE.Object3D)[], stand: XZ, mark = this.st.mark(id, false)) {
    this.st.play(id, label, parts, stand, 0.09)
    return mark
  }
  wink(x: number, y: number, z: number, phase: number) { this.st.glow.add(x, y, z, 0.03, '#fff1cc', 0.9, { shape: STAR, move: WINK, phase }) }

  /** 近處真的會飄的葉子、花瓣或雪 */
  drift(hexes: string[], n: number, box: readonly [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number], size: number, speed: number, flat = true) {
    const p = this.st.part({ count: n })
    p.cast = false
    if (flat) p.face('#ffffff', [-size, 0, 0], [0, 0, size * 0.55], [size, 0, 0], [0, 0, -size * 0.55]), p.face('#ffffff', [0, 0, -size * 0.55], [size, 0, 0], [0, 0, size * 0.55], [-size, 0, 0])
    else p.ico(size, 0, '#ffffff', 0, 0, 0, { glow: 0.5 })
    const mesh = p.mesh as THREE.InstancedMesh
    for (let i = 0; i < n; i++) mesh.setColorAt(i, new THREE.Color(hexes[i % hexes.length]))
    this.drifts.push({ mesh, seeds: Float32Array.from({ length: n * 4 }, this.rand), box, speed, flat })
  }

  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private one = new THREE.Vector3(1, 1, 1)
  /** 共用的動作：展品的反應、門、飄落物 */
  step(live: number) {
    const t = this.st.time
    this.exit?.swing()
    for (let j = 0; j < this.moves.length; j++) {
      const { part: { mesh: o }, mark: { kick: k }, how, at, ry, i } = this.moves[j], e = k * live
      if (how === 'sway') { o.rotation.z = Math.sin(t * 7) * 0.3 * e + Math.sin(t * 0.9 + i * 1.3) * 0.018; o.rotation.x = Math.sin(t * 5.3) * 0.1 * e }
      else if (how === 'hop') { o.position.y = at[1] + Math.abs(Math.sin(t * 8)) * 0.02 * e; o.rotation.z = Math.sin(t * 11) * 0.05 * e }
      else if (how === 'spin') o.rotation.y = ry + (1 - k) ** 3 * (k ? Math.PI * 2 * live : 0)
      else { const s = Math.sin(Math.min(1, k) * Math.PI) * 0.032 * live; o.position.x = at[0] + Math.sin(ry) * s; o.position.z = at[2] + Math.cos(ry) * s }
    }
    for (let j = 0; j < this.drifts.length; j++) {
      const { mesh, seeds, box, speed, flat } = this.drifts[j]
      for (let i = 0; i < mesh.count; i++) {
        const a = seeds[i * 4], b = seeds[i * 4 + 1], c = seeds[i * 4 + 2], d = seeds[i * 4 + 3], fall = (d + t * speed * (0.7 + a * 0.6)) % 1
        this.v.set(box[0] + (box[1] - box[0]) * a + Math.sin(t * (0.6 + b) + b * 9) * 0.05, box[3] + (box[2] - box[3]) * fall, box[4] + (box[5] - box[4]) * c + Math.cos(t * 0.7 + c * 9) * 0.03)
        if (flat) this.q.setFromEuler(this.e.set(t * (1 + a) + b * 6, t * (0.6 + c) + a * 6, Math.sin(t * 1.3 + d * 6)))
        this.one.setScalar(Math.min(1, fall * 9, (1 - fall) * 9))
        mesh.setMatrixAt(i, this.m4.compose(this.v, this.q, this.one))
      }
      mesh.instanceMatrix.needsUpdate = true
    }
  }
}

/** 屋型回傳的東西：形狀、入口和每幀的動作 */
export type Built = {
  entry: Room['entry']; bounds: Room['bounds']; inside?: (x: number, z: number) => boolean
  wide?: Parameters<Stage['frame']>[0]; tall?: Parameters<Stage['frame']>[1]
  shade?: string
  /** 會動的東西掃過的範圍，造型本身已經自動算進去 */
  blockers?: Room['blockers']
  update?: (f: Frame, live: number, t: number, dt: number) => void
}
export type HouseType = { ink: (tone: Tone) => Ink; build: (k: Kit) => Built }

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ (h >>> 13)) >>> 0 }

export function raise(project: Project, type: HouseType, toneAt?: number): Room {
  const seed = hash(project.slug), tone = toneAt ?? (seed >>> 8) % tones.length, id: HouseId = `house:${project.slug}`, names = project.stack.slice(0, 6), look = tones[tone % tones.length], ink = type.ink(look)
  const draw = (c: CanvasRenderingContext2D) => {
    c.textBaseline = 'middle'
    { // 看板：標題、摘要、期間
      const [x, y, w, h] = BOARD, [paper, fg, soft, accent] = ink.board
      c.fillStyle = paper; c.fillRect(x, y, w, h)
      c.strokeStyle = accent; c.lineWidth = 6; c.strokeRect(x + 14, y + 14, w - 28, h - 28)
      c.fillStyle = fg; c.textAlign = 'left'
      let px = 62
      const wide = () => { c.font = FONT(px, 800); return Math.max(...(project.titleLines.length ? project.titleLines : [project.title]).map((l) => c.measureText(l).width)) }
      while (px > 32 && wide() > w - 92) px -= 2
      const rows = project.titleLines.length ? project.titleLines : [project.title]
      rows.slice(0, 2).forEach((l, i) => c.fillText(l, x + 46, y + 74 + i * px * 1.15, w - 92))
      const top = y + 74 + (Math.min(2, rows.length) - 1) * px * 1.15 + px * 0.72
      c.fillStyle = accent; c.fillRect(x + 46, top, 74, 7)
      c.fillStyle = soft; c.font = FONT(29, 600)
      const used = write(c, project.summary, x + 46, top + 46, w - 92, 42, Math.floor((y + h - 62 - top - 30) / 42))
      c.font = FONT(24, 700); c.fillStyle = accent
      if (top + 46 + used * 42 < y + h - 34) c.fillText(project.period, x + 46, y + h - 46)
    }
    names.forEach((name, i) => {
      const [x, y, w, h] = LABEL(i), [paper, fg, edge] = ink.label
      c.fillStyle = paper; c.fillRect(x, y, w, h)
      c.strokeStyle = edge; c.lineWidth = 7; c.strokeRect(x + 5, y + 5, w - 10, h - 10)
      c.fillStyle = fg; c.textAlign = 'center'
      let px = 50
      do c.font = FONT(px, 800); while (c.measureText(name).width > w - 34 && (px -= 2) > 20)
      c.fillText(name, x + w / 2, y + h / 2 + 2, w - 26)
    })
    { // 名牌
      const [x, y, w, h] = PLATE
      c.fillStyle = '#fff8ef'; c.fillRect(x, y, w, h); c.strokeStyle = '#e3a83f'; c.lineWidth = 6; c.strokeRect(x + 4, y + 4, w - 8, h - 8)
      c.fillStyle = '#1a2740'; c.textAlign = 'center'; c.font = FONT(48, 800); c.fillText('GitHub', x + w / 2, y + h / 2 + 2)
    }
    if (project.demo) { // 瀏覽器視窗
      const [x, y, w, h] = SCREEN
      c.fillStyle = '#eaf6ff'; c.fillRect(x, y, w, h); c.fillStyle = '#2b5876'; c.fillRect(x, y, w, 40)
      ;['#f0745f', '#f6c25b', '#7cc49b'].forEach((q, i) => { c.fillStyle = q; c.beginPath(); c.arc(x + 22 + i * 24, y + 20, 7, 0, 7); c.fill() })
      c.fillStyle = '#fff'; c.fillRect(x + 96, y + 10, w - 110, 20)
      c.fillStyle = '#2b5876'; c.textAlign = 'center'; c.font = FONT(44, 800); c.fillText('打開網站', x + w / 2, y + 98)
      c.fillStyle = '#f0745f'; c.beginPath(); c.moveTo(x + w / 2 - 14, y + 136); c.lineTo(x + w / 2 + 20, y + 156); c.lineTo(x + w / 2 - 14, y + 176); c.fill()
    }
    ink.art?.(c, look, (seed >>> 16) % 3)
  }
  const st = new Stage(id, draw, project.title + project.summary + '打開網站GitHub' + names.join(''))
  const kit = new Kit(st, project, names, seed, tone), b = type.build(kit)
  st.finish(b.shade)
  const wide = b.wide ?? { target: [0, 0.255, -0.03], pitch: 0.21, w: 1.34, h: 0.83 }
  return st.room({
    entry: b.entry, bounds: b.bounds, inside: b.inside, blockers: b.blockers ?? [],
    frameFor: st.frame(wide, b.tall ?? { target: [0, 0.25, 0], pitch: 0.25, w: 1.2, h: 1.7 }),
    update(fr) {
      const dt = st.tick(fr), live = fr.still ? 0 : 1
      st.uChan.value[LAMP] = 0.96 + 0.04 * Math.sin(st.time * 3.1)
      st.uChan.value[OWN] = 1
      kit.step(live)
      b.update?.(fr, live, st.time, dt)
    },
  })
}
