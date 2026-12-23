// 燈塔：藍調時刻的圓形房間，暖光從頭頂的燈室灑下來
import * as THREE from 'three'
import { profile } from '../../data'
import { exhibits } from '../../content/exhibits'
import type { Frame } from '../types'
import { C, type P, type Rect } from './sculpt'
import { deg, doorway, garden, island, lines, ringInlay, round, roundAt, roundFloor, roundWall } from './shell'
import { DOT, DUST, FIRE, flames, FONT, glass, LAMP, OWN, shaft, SPARK, Stage, STAR, WINK, type Room } from './stage'

const R = 0.55
const ART = { portrait: [32, 32, 320, 400] as Rect, diploma: [384, 32, 440, 312] as Rect, pageL: [32, 464, 220, 300] as Rect, pageR: [264, 464, 220, 300] as Rect, photo: [520, 380, 140, 110] as Rect, chart: [520, 520, 400, 260] as Rect }

function draw(c: CanvasRenderingContext2D) {
  { // 畫像：看不出是誰的剪影，背後是這顆星球
    const [x, y, w, h] = ART.portrait
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip()
    const g = c.createLinearGradient(0, y, 0, y + h)
    g.addColorStop(0, '#2b5876'); g.addColorStop(0.55, '#f0a08a'); g.addColorStop(1, '#fbe0b4')
    c.fillStyle = g; c.fillRect(x, y, w, h)
    c.fillStyle = '#fff8ef'
    for (let i = 0; i < 16; i++) c.fillRect(x + ((i * 97) % w), y + ((i * 53) % (h * 0.4)), 4, 4)
    const cx = x + w / 2
    c.fillStyle = '#4fb0cf'; c.beginPath(); c.arc(cx, y + 176, 122, 0, 7); c.fill()
    c.fillStyle = '#aadfb0'
    for (const [dx, dy, r] of [[-60, -50, 44], [-20, -84, 30], [66, 20, 46], [40, -66, 26], [-88, 30, 24]]) { c.beginPath(); c.arc(cx + dx, y + 176 + dy, r, 0, 7); c.fill() }
    c.fillStyle = '#fff8ef'; c.beginPath(); c.ellipse(cx + 84, y + 86, 34, 13, 0, 0, 7); c.ellipse(cx - 106, y + 128, 30, 11, 0, 0, 7); c.fill()
    c.fillStyle = '#1d3f58'
    c.beginPath(); c.ellipse(cx, y + 206, 66, 76, 0, 0, 7); c.fill()
    c.beginPath(); c.moveTo(x + 28, y + h); c.bezierCurveTo(x + 34, y + 296, cx - 70, y + 290, cx, y + 288); c.bezierCurveTo(cx + 70, y + 290, x + w - 34, y + 296, x + w - 28, y + h); c.fill()
    c.fillStyle = '#f6c25b'; c.font = FONT(92, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('A', cx, y + 350)
    c.restore()
  }
  { // 證書：只有標題，學校名稱由介面顯示
    const [x, y, w, h] = ART.diploma
    c.fillStyle = '#fffaf0'; c.fillRect(x, y, w, h)
    c.strokeStyle = '#e3a83f'; c.lineWidth = 8; c.strokeRect(x + 18, y + 18, w - 36, h - 36)
    c.lineWidth = 2; c.strokeRect(x + 30, y + 30, w - 60, h - 60)
    c.fillStyle = '#2b5876'; c.font = FONT(58, 800); c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText('在學證明', x + w / 2, y + 84)
    c.font = FONT(38, 700); c.fillStyle = '#c9553f'; c.fillText('Annie', x + w / 2, y + 146)
    lines(c, x + 84, y + 190, w - 168, 3, 22, '#b9a9a0', 4)
  }
  for (const [r, seed] of [[ART.pageL, 7], [ART.pageR, 9]] as const) {
    const [x, y, w, h] = r
    c.fillStyle = '#fdf3e0'; c.fillRect(x, y, w, h)
    if (seed === 7) {
      c.fillStyle = '#c9553f'; c.font = FONT(38, 800); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('航海日誌', x + 26, y + 44)
      lines(c, x + 28, y + 92, w - 56, 8, 25, '#5f7d92', seed)
    } else {
      lines(c, x + 28, y + 40, w - 56, 4, 25, '#5f7d92', seed)
      c.strokeStyle = '#f0745f'; c.lineWidth = 6; c.setLineDash([12, 10]); c.beginPath(); c.moveTo(x + 36, y + 250); c.bezierCurveTo(x + 80, y + 150, x + 130, y + 280, x + 184, y + 170); c.stroke(); c.setLineDash([])
      c.fillStyle = '#2b5876'; c.beginPath(); c.arc(x + 36, y + 250, 10, 0, 7); c.arc(x + 184, y + 170, 10, 0, 7); c.fill()
    }
  }
  { // 小相片：海平線
    const [x, y, w, h] = ART.photo
    c.fillStyle = '#fff8ef'; c.fillRect(x, y, w, h)
    c.fillStyle = '#f8c6b4'; c.fillRect(x + 10, y + 10, w - 20, 50); c.fillStyle = '#4fb0cf'; c.fillRect(x + 10, y + 56, w - 20, h - 66)
    c.fillStyle = '#f6c25b'; c.beginPath(); c.arc(x + w / 2, y + 56, 16, Math.PI, 0); c.fill()
  }
  { // 桌上的海圖
    const [x, y, w, h] = ART.chart
    c.fillStyle = '#f3dfb8'; c.fillRect(x, y, w, h)
    c.strokeStyle = '#c9a877'; c.lineWidth = 2
    for (let i = 1; i < 8; i++) { c.beginPath(); c.moveTo(x + (w * i) / 8, y); c.lineTo(x + (w * i) / 8, y + h); c.stroke() }
    for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(x, y + (h * i) / 5); c.lineTo(x + w, y + (h * i) / 5); c.stroke() }
    c.fillStyle = '#aadfb0'; c.beginPath(); c.ellipse(x + 110, y + 90, 70, 44, 0.4, 0, 7); c.ellipse(x + 300, y + 170, 60, 50, -0.3, 0, 7); c.fill()
  }
}

export function home(): Room {
  const st = new Stage('home', draw), f = st.fixed
  st.shine('#33425c', '#ffdf9e')
  const FROM = -116, TO = 116, LAND = 0.823

  // ── 島與塔身 ──
  island(f, (a) => 0.7 + 0.03 * Math.sin(a * 3) + 0.02 * Math.sin(a * 7), [
    [-0.03, 0, C.sand, 0], [-0.03, 0.9, C.sand, 0.03], [-0.05, 1, '#ffffff', 0.02], [-0.056, 1.07, C.sea, 0.02], [-0.12, 1.09, '#3b93b4', 0.02],
    [-0.16, 0.98, C.sand, 0.05], [-0.24, 0.8, C.rock, 0.1], [-0.36, 0.52, C.purple, 0.14], [-0.47, 0.24, '#75668f', 0.16],
  ])
  f.lathe([[0.56, -0.034], [0.6, -0.034], [0.6, -0.012], [0.556, -0.006], [0.55, -0.006]], 46, C.stone, 0, 0, 0, { vary: 0.09 })
  roundFloor(f, R, [C.wood, '#cc9873', '#b77f60', '#d3a27c'])
  const taper = (y: number) => R - Math.max(0, y - 0.45) * 0.09
  const rows = [0, 0.05, 0.1, 0.15, 0.2, 0.26, 0.32, 0.38, 0.44, 0.5, 0.57, 0.64, 0.71, 0.78, 0.84, 0.9, 0.97, 1.04, 1.12, 1.2]
  const band = (y: number) => (Math.floor((y + 0.001) / 0.2) % 2 ? C.coral : C.cream)
  roundWall(f, FROM, TO, 40, rows.map((y) => ({ y, r: taper(y), t: 0.05, hex: C.plaster, out: band(y), cut: band(y) })))
  roundWall(f, FROM, TO, 26, [1.2, 1.23, 1.32, 1.43, 1.52].map((y, i) => ({ y, r: [0.485, 0.5, 0.33, 0.12, 0][i], t: [0.07, 0.07, 0.06, 0.05, 0.03][i], hex: '#8a4f4c', out: C.coral, cut: C.rust })))
  f.ico(0.03, 1, C.gold, 0, 1.56, 0, { gloss: 1 })
  f.cyl(0.004, 0.006, 0.1, 5, C.gold, 0, 1.61, 0, { gloss: 1 })
  // 護牆板與腰線
  const boards = 44
  for (let i = 0; i < boards; i++) {
    const a = FROM + ((i + 0.5) / boards) * (TO - FROM), w = round(a, R - 0.004)
    if (Math.abs(a + 62) < 9) continue
    f.box(0.0485, 0.142, 0.01, i % 2 ? '#37698a' : '#30607f', w.x, 0.076, w.z, { ry: w.ry, vary: 0.05, bevel: 0.003, seg: 0.075 })
    const k = round(a, R - 0.008)
    f.box(0.054, 0.011, 0.02, C.honey, k.x, 0.151, k.z, { ry: k.ry, bevel: 0.002 })
    f.box(0.054, 0.013, 0.014, C.honey, k.x, 0.0065, k.z, { ry: k.ry, bevel: 0 })
  }
  // 頂樓平台：樓梯的終點，靠左半圈
  for (let i = 0; i < 13; i++) {
    const a = -16.5 - i * 7.7, w = round(a, 0.445)
    f.box(0.071, 0.016, 0.15, i % 2 ? C.honey : '#d39a6b', w.x, LAND - 0.008, w.z, { ry: w.ry, vary: 0.05, seg: 0.05 })
    const e = round(a, 0.367)
    f.box(0.052, 0.026, 0.012, C.navy, e.x, LAND - 0.013, e.z, { ry: e.ry })
    if (i % 2 === 0) { f.cyl(0.0042, 0.005, 0.088, 6, C.navy, e.x, LAND + 0.044, e.z); f.ico(0.0075, 0, C.brass, e.x, LAND + 0.092, e.z, { gloss: 1 }) }
    if (i % 3 === 1) { const b = round(a, R - 0.06); f.tube([[b.x, LAND - 0.1, b.z], [e.x, LAND - 0.02, e.z]], 0.007, 5, C.bark) }
  }

  // ── 地上的羅盤 ──
  const cx = -0.07, cz = 0.13
  f.at(cx, 0.0012, cz, {}, (s) => {
    ringInlay(s, 0.146, 0.158, C.brass, 0)
    ringInlay(s, 0.05, 0.146, '#2f5f7e', 0)
    ringInlay(s, 0, 0.05, '#2f5f7e', 0, 16)
    ringInlay(s, 0.09, 0.094, C.brass, 0.0006)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, L = i % 2 ? 0.085 : 0.138, w = 0.026, y = 0.0012 + (i % 2 ? 0 : 0.0006)
      const tip: P = [Math.sin(a) * L, y, Math.cos(a) * L], l: P = [Math.sin(a - 0.7) * w, y, Math.cos(a - 0.7) * w], r: P = [Math.sin(a + 0.7) * w, y, Math.cos(a + 0.7) * w], o: P = [0, y, 0]
      s.face(i % 2 ? C.mint : C.cream, o, l, tip, tip, 1, 1, { gloss: 0.3 })
      s.face(i % 2 ? '#7cc49b' : C.coral, o, tip, r, r, 1, 1, { gloss: 0.3 })
    }
  })
  // 指針：點羅盤會轉
  const needleMark = st.mark('compass', false)
  const needle = st.part({ mark: needleMark, ao: 0.3 }).put(cx, 0.008, cz)
  needle.solid = false
  needle.face(C.coral, [-0.011, 0, 0], [0.011, 0, 0], [0, 0.002, -0.08], [0, 0.002, -0.08], 1, 1, { glow: 0.35 })
  needle.face(C.cream, [0.011, 0, 0], [-0.011, 0, 0], [0, 0.002, 0.08], [0, 0.002, 0.08], 1, 1, { glow: 0.2 })
  needle.cyl(0.009, 0.011, 0.008, 10, C.brass, 0, 0.001, 0, { gloss: 1 })
  st.play('compass', '轉一下羅盤', [needle], [cx, cz], 0.09)

  // ── 沿牆而上的旋轉樓梯：23 階，從右前方繞過後牆，接上頂樓平台 ──
  const steps = 23, rise = 0.034, turn = 5.5, first = 111, rail: P[] = []
  const tread = (i: number) => (i < 0 ? 0 : i >= steps ? LAND : rise * (i + 1) + 0.007)
  const stair = st.part({ mark: st.mark('stairs-up', false) })
  for (let i = 0; i < steps; i++) {
    const a = first - i * turn, y = rise * (i + 1), w = round(a, R - 0.058)
    stair.box(0.063, 0.014, 0.112, i % 2 ? C.honey : '#d39a6b', w.x, y, w.z, { ry: w.ry, vary: 0.05 })
    if (i < 6) stair.box(0.05, y - 0.008, 0.096, C.cream, w.x, (y - 0.008) / 2, w.z, { ry: w.ry, bevel: 0.001, seg: 0.05 })
    // 內側的樓梯樑
    const p = roundAt(a + turn / 2, R - 0.114), q = roundAt(a - turn / 2, R - 0.114), y0 = y - rise / 2 - 0.004, y1 = y + rise / 2 - 0.004
    stair.face('#37698a', [p[0], y0 - 0.026, p[1]], [p[0], y0 + 0.008, p[1]], [q[0], y1 + 0.008, q[1]], [q[0], y1 - 0.026, q[1]])
    stair.face('#244a63', [q[0], y1 - 0.026, q[1]], [q[0], y1 + 0.008, q[1]], [p[0], y0 + 0.008, p[1]], [p[0], y0 - 0.026, p[1]])
    const k = round(a, R - 0.112)
    if (i % 3 === 0) {
      stair.cyl(0.0042, 0.005, 0.088, 6, C.navy, k.x, y + 0.05, k.z)
      stair.ico(0.0075, 0, C.brass, k.x, y + 0.098, k.z, { gloss: 1 })
    }
    rail.push([k.x, y + [0.09, 0.08, 0.081][i % 3], k.z])
  }
  for (let i = 0; i < 13; i++) { const [x, z] = roundAt(-16.5 - i * 7.7, 0.367); rail.push([x, LAND + (i % 2 ? 0.078 : 0.088), z]) }
  st.loose.tube(rail, 0.0048, 6, '#e9d3a8')
  st.spot('stairs-up', '爬上塔頂', [stair], roundAt(122, 0.43), 0.15, { type: 'climb', up: true })

  // ── 頂樓的門，外面是陽台和海平線 ──
  const TOP = -40, tw = round(TOP, taper(LAND) - 0.014)
  const gate = doorway(st, [tw.x, LAND, tw.z], tw.ry, { leaf: '#37698a', trim: C.navy, frame: C.cream, port: '#ffd9a8' }, 'gallery')
  gate.mark.shine = false

  // ── 門 ──
  const dw = round(-62, R - 0.012)
  const door = doorway(st, [dw.x, 0, dw.z], dw.ry, { leaf: C.coral, trim: C.rust, frame: C.cream, port: '#bfe4ee' })
  st.leave(door.mark, [door.leaf], roundAt(-62, 0.44))

  // ── 圓窗 ──
  const panes: Parameters<typeof glass>[0] = []
  for (const [a, y, r] of [[-39.5, 0.305, 0.07], [66, 0.5, 0.05], [24, 0.8, 0.05]]) {
    const w = round(a, taper(y) - 0.008)
    panes.push({ at: [w.x, y, w.z], ry: w.ry, w: r * 2, h: r * 2, round: true })
    f.at(w.x, y, w.z, { ry: w.ry, rx: Math.PI / 2 }, (s) => {
      s.lathe([[r - 0.002, 0], [r + 0.02, 0], [r + 0.02, 0.008], [r + 0.012, 0.016], [r + 0.001, 0.016], [r - 0.004, 0.004]], 20, C.brass, 0, -0.004, 0, { gloss: 1, vary: 0.02 })
      for (let i = 0; i < 8; i++) s.ico(0.0042, 0, '#b97a2c', Math.cos(i * 0.785 + 0.4) * (r + 0.011), 0.012, Math.sin(i * 0.785 + 0.4) * (r + 0.011), { gloss: 1 })
      s.box(0.005, 0.005, r * 2, C.brass, 0, 0.003, 0, { gloss: 1 }); s.box(r * 2, 0.005, 0.005, C.brass, 0, 0.003, 0, { gloss: 1 })
    })
  }
  panes.push({ at: [tw.x + Math.sin(tw.ry) * 0.001, LAND + gate.H / 2, tw.z + Math.cos(tw.ry) * 0.001], ry: tw.ry, w: gate.W, h: gate.H })
  const sea = glass(panes, /* glsl */ `
    vec3 view(vec2 p, vec2 q) {
      // 樓上的窗和門：海平線跟著抬高，站在塔頂才看得到海
      float up = step(.62, vO.y) * .56;
      float h = p.y - .3 - up;
      vec3 sky = mix(vec3(.96, .55, .36), vec3(.2, .45, .62), smoothstep(-.02, .3, h));
      sky = mix(sky, vec3(1., .82, .55), exp(-abs(h) * 16.) * .8);
      float cl = noise(vec2(p.x * 9. + uTime * .05, h * 34.)); sky = mix(sky, vec3(1., .74, .62), smoothstep(.62, .8, cl) * smoothstep(0., .08, h) * .8);
      float d = -h, w = noise(vec2(p.x * 26. + sin(d * 60. + uTime) * .6, d * 90. - uTime * .7));
      vec3 sea = mix(vec3(.16, .5, .62), vec3(.05, .24, .38), smoothstep(0., .22, d)) + step(.72, w) * vec3(.9, .62, .4) * exp(-d * 8.) * .5;
      vec3 c = mix(sky, sea, smoothstep(-.002, .002, d));
      // 遠方的小帆船
      vec2 b = p - vec2(-.62 + sin(uTime * .05) * .1, .3 + up + sin(uTime * .9) * .002);
      if (b.y > 0. && b.y < .06 && abs(b.x) < (.06 - b.y) * .5) c = vec3(1., .95, .86);
      if (b.y > -.008 && b.y < 0. && abs(b.x) < .026 + b.y) c = vec3(.85, .33, .26);
      return c * (1. - .35 * smoothstep(.5, 1., length(q) / .07) * (1. - step(.7, vO.y)));
    }`, st.uTime)
  st.scene.add(sea)

  // ── 在學證明 ──
  const dm = st.mark('diploma'), dp = round(-19, R - 0.012)
  const dipHang = new THREE.Group()
  dipHang.position.set(dp.x, 0.385, dp.z); dipHang.rotation.y = dp.ry
  st.scene.add(dipHang)
  const dip = st.part({ parent: dipHang, mark: dm })
  dip.at(0, -0.075, 0.006, {}, (s) => {
    s.box(0.168, 0.124, 0.01, C.bark, 0, 0, 0)
    for (const y of [-0.058, 0.058]) s.box(0.17, 0.012, 0.018, C.oak, 0, y, 0.002)
    for (const x of [-0.08, 0.08]) s.box(0.012, 0.124, 0.018, C.oak, x, 0, 0.002)
    s.print(0.15, 0.106, ART.diploma, 0, 0, 0.0065)
    // 金色封印和緞帶
    for (const x of [-0.008, 0.008]) s.box(0.011, 0.034, 0.002, C.coral, 0.052 + x, -0.052, 0.012, { rz: -x * 22 })
    s.lathe([[0, 0], [0.016, 0], [0.013, 0.005], [0, 0.005]], 12, C.gold, 0.052, -0.034, 0.011, { rx: Math.PI / 2, gloss: 1 })
    s.tube([[-0.05, 0.064, 0], [0, 0.082, 0.002], [0.05, 0.064, 0]], 0.0016, 4, C.brass)
  })
  f.ico(0.006, 0, C.brass, dp.x, 0.393, dp.z, { gloss: 1 })
  st.read('diploma', '看', [dip], roundAt(-19, 0.4))

  // ── 畫像 ──
  const pm = st.mark('portrait'), pp = round(4, R - 0.012)
  const hang = new THREE.Group()
  hang.position.set(pp.x, 0.435, pp.z); hang.rotation.y = pp.ry
  st.scene.add(hang)
  const por = st.part({ parent: hang, mark: pm })
  por.at(0, -0.12, 0.008, {}, (s) => {
    const w = 0.15, h = 0.19
    s.box(w + 0.03, h + 0.03, 0.012, '#b97a2c', 0, 0, 0, { gloss: 0.8 })
    for (const k of [-1, 1]) {
      s.box(w + 0.036, 0.016, 0.022, C.gold, 0, k * (h / 2 + 0.01), 0.003, { gloss: 1, bevel: 0.006 })
      s.box(0.016, h + 0.036, 0.022, C.gold, k * (w / 2 + 0.01), 0, 0.003, { gloss: 1, bevel: 0.006 })
      for (const j of [-1, 1]) s.ico(0.0125, 1, C.gold, k * (w / 2 + 0.01), j * (h / 2 + 0.01), 0.012, { gloss: 1, sz: 0.6 })
    }
    s.lathe([[0, 0], [0.02, 0], [0.016, 0.006], [0, 0.009]], 8, C.gold, 0, h / 2 + 0.018, 0.006, { rx: Math.PI / 2, gloss: 1 })
    s.print(w, h, ART.portrait, 0, 0, 0.0075)
    // 畫框上的小燈
    s.tube([[0, h / 2 + 0.02, 0.006], [0, h / 2 + 0.036, 0.02], [0, h / 2 + 0.034, 0.042]], 0.0024, 5, C.brass, { gloss: 1 })
    s.cyl(0.006, 0.006, 0.08, 8, C.brass, 0, h / 2 + 0.031, 0.045, { rz: Math.PI / 2, gloss: 1 })
    s.box(0.07, 0.003, 0.005, '#ffe7a8', 0, h / 2 + 0.025, 0.045, { glow: 1.4, chan: LAMP })
  })
  st.glow.add(pp.x, 0.4, pp.z + 0.06, 0.12, '#ffb45e', 0.26, { chan: LAMP })
  if (profile.photos.portrait) st.photo(por.mesh, profile.photos.portrait, 0.15, 0.19, [0, -0.12, 0.0162])
  st.read('portrait', '看', [por], roundAt(4, 0.4))

  // ── 壁爐與小東西 ──
  const fp = round(29, R - 0.01)
  const me = st.mark('me')
  f.at(fp.x, 0, fp.z, { ry: fp.ry }, (s) => {
    s.box(0.25, 0.012, 0.12, '#b9a3a6', 0, 0.006, 0.05, { vary: 0.02 })
    s.box(0.14, 0.12, 0.006, '#43283a', 0, 0.066, 0.006, { bevel: 0 })
    s.box(0.14, 0.004, 0.05, '#5a3440', 0, 0.013, 0.03, { bevel: 0 })
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) s.box(0.046 + (i % 2) * 0.006, 0.0295, 0.056, ['#d9c3c0', '#c9b0b4', '#e6d3cf'][(i + (k > 0 ? 1 : 0)) % 3], k * 0.092, 0.027 + i * 0.03, 0.026, { vary: 0.06, bevel: 0.005 })
    for (let i = -2; i <= 2; i++) s.box(0.045, 0.034 + (i === 0 ? 0.008 : 0), 0.058, i % 2 ? '#d9c3c0' : '#e6d3cf', i * 0.046, 0.148, 0.027, { rz: -i * 0.03, vary: 0.05, bevel: 0.005 })
    s.box(0.27, 0.015, 0.082, C.oak, 0, 0.174, 0.036)
    s.box(0.25, 0.008, 0.072, C.bark, 0, 0.1635, 0.034)
    for (let j = 0; j < 7; j++) for (let i = 0; i < 3; i++) s.box(0.054, 0.034, 0.026, ['#e6d3cf', '#d9c3c0', '#f0e0da'][(i + j) % 3], (i - 1) * 0.056 + (j % 2 ? 0.01 : -0.006), 0.2 + j * 0.0355, 0.008, { vary: 0.05, bevel: 0.004 })
    for (const [x, z, r] of [[-0.02, 0.036, 0.4], [0.02, 0.03, -0.3], [0, 0.046, 1.4]]) s.cyl(0.0095, 0.0105, 0.075, 7, C.bark, x, 0.026 + Math.abs(r) * 0.004, z, { rz: Math.PI / 2, ry: r })
    // 柴架和撥火棒
    s.cyl(0.02, 0.018, 0.034, 9, C.iron, 0.155, 0.017, 0.05)
    for (const [x, t] of [[0.15, 0.1], [0.161, -0.12]]) s.cyl(0.0025, 0.0025, 0.12, 5, C.brass, x, 0.066, 0.05, { rz: t, gloss: 1 })
  })
  const inRoom = (x: number, z: number): [number, number] => [fp.x + Math.cos(fp.ry) * x + Math.sin(fp.ry) * z, fp.z - Math.sin(fp.ry) * x + Math.cos(fp.ry) * z]
  const [fx, fz] = inRoom(0, 0.032)
  st.scene.add(flames([-0.034, -0.012, 0.012, 0.034].map((x, i) => { const [a, b] = inRoom(x, 0.032 + (i % 2) * 0.008); return { x: a, y: 0.026, z: b, r: 0.0145, h: [0.05, 0.078, 0.066, 0.046][i] } }), st.uTime, st.uHeat))
  st.glow.add(fx, 0.06, fz, 0.2, '#ff7a35', 0.75, { chan: FIRE })
  for (let i = 0; i < 9; i++) st.glow.add(fx, 0.05, fz + 0.01, 0.0035, '#ffb04a', 1, { shape: DOT, move: SPARK, phase: i / 9, sx: 0.03, sy: 0.12, speed: 0.8 + (i % 3) * 0.3 })
  const keep = st.part({ mark: me }).put(fp.x, 0.1815, fp.z, fp.ry)
  keep.at(0, 0, 0.044, {}, (s) => {
    // 小星球
    s.at(0.072, 0, 0, {}, (s) => {
      s.lathe([[0, 0], [0.017, 0], [0.013, 0.005], [0.004, 0.009], [0.004, 0.014], [0, 0.014]], 10, C.brass, 0, 0, 0, { gloss: 1 })
      s.ico(0.022, 2, C.sea, 0, 0.034, 0, { gloss: 0.6 })
      for (const [a, b, r] of [[0.4, 0.5, 0.012], [-0.6, 0.1, 0.011], [1.4, -0.2, 0.012], [0.1, -0.6, 0.009], [-1.3, 0.7, 0.01]]) s.ico(r, 1, C.leaf, Math.sin(a) * Math.cos(b) * 0.0155, 0.034 + Math.sin(b) * 0.0155, Math.cos(a) * Math.cos(b) * 0.0155)
      s.torus(0.027, 0.0015, 20, 4, C.brass, 0, 0.034, 0, { gloss: 1, rx: 1.2 })
    })
    // 小盆栽
    s.at(-0.082, 0, 0.002, {}, (s) => {
      s.lathe([[0, 0], [0.012, 0], [0.0165, 0.02], [0.0185, 0.021], [0.0185, 0.026], [0, 0.026]], 9, C.coral, 0, 0, 0)
      for (let i = 0; i < 6; i++) { const a = i * 1.05; s.ico(0.0125, 0, i % 2 ? C.leaf : '#7cc49b', Math.sin(a) * 0.013, 0.034 + (i % 3) * 0.006, Math.cos(a) * 0.013, { sy: 1.5, rz: -Math.sin(a) * 0.7, rx: Math.cos(a) * 0.7, sx: 0.55, sz: 0.55 }) }
      s.ico(0.01, 0, '#8fd6ae', 0, 0.05, 0, { sy: 1.8, sx: 0.55, sz: 0.55 })
    })
    // 相框：沒有照片時放一張海平線；第二、三張往兩邊排，貝殼和海星就讓位
    const photos = profile.photos.mantel.slice(0, 3)
    if (photos.length < 2) {
      s.at(-0.034, 0.002, 0.008, {}, (s) => { for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.42; s.cyl(0.001, 0.006, 0.03, 4, i % 2 ? '#f8c6b4' : C.cream, Math.sin(a) * 0.013, 0.013 + Math.cos(a) * 0.004, 0, { rz: Math.PI - a, rx: -0.2 }) } })
      s.at(0.03, 0.013, 0.006, { rx: -0.25 }, (s) => { for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; s.ico(0.0125, 0, C.gold, Math.sin(a) * 0.009, Math.cos(a) * 0.009, 0, { rz: -a, sx: 0.42, sz: 0.4 }) } })
    }
    for (let i = 0; i < Math.max(1, photos.length); i++) {
      const x = -0.001 + [0, -0.046, 0.045][i], y = 0.021 + (i ? -0.001 : 0)
      s.at(x, y, -0.012, { rx: -0.16 }, (s) => { s.box(0.044, 0.038, 0.004, [C.navy, C.oak, C.coral][i]); s.print(0.037, 0.031, ART.photo, 0, 0, 0.0026) })
      if (photos[i]) st.photo(keep.mesh, photos[i], 0.037, 0.031, [x, y + 0.0006, 0.0355], -0.16)
    }
  })
  if (exhibits.some((e) => e.id === 'me')) st.read('me', '看', [keep], roundAt(29, 0.35))
  else st.play('me', '在壁爐邊取暖', [keep], roundAt(29, 0.35))

  // ── 桌子與航海日誌 ──
  const tx = 0.272, tz = 0.0
  f.at(tx, 0, tz, {}, (s) => {
    s.lathe([[0, 0], [0.05, 0], [0.046, 0.008], [0.016, 0.014], [0.012, 0.03], [0.018, 0.045], [0.012, 0.062], [0, 0.062]], 10, C.oak)
    s.cyl(0.098, 0.098, 0.013, 18, C.honey, 0, 0.0685, 0, { bevel: 0.003 })
    s.torus(0.097, 0.0022, 24, 4, C.brass, 0, 0.069, 0, { gloss: 1 })
    s.print(0.1, 0.065, ART.chart, -0.03, 0.0762, 0.036, { rx: -Math.PI / 2 })
    // 提燈
    s.at(0.072, 0.075, -0.034, {}, (s) => {
      s.cyl(0.015, 0.018, 0.007, 8, C.brass, 0, 0.0035, 0, { gloss: 1 }); s.cyl(0.012, 0.012, 0.026, 8, '#ffdf94', 0, 0.02, 0, { glow: 1.25, chan: LAMP })
      s.lathe([[0.0165, 0.032], [0.0165, 0.036], [0.006, 0.045], [0, 0.046]], 8, C.brass, 0, 0, 0, { gloss: 1 })
      for (let i = 0; i < 4; i++) s.cyl(0.0012, 0.0012, 0.03, 4, C.brass, Math.cos(i * 1.57) * 0.0145, 0.02, Math.sin(i * 1.57) * 0.0145, { gloss: 1 })
      s.tube([[-0.013, 0.038, 0], [-0.01, 0.055, 0], [0, 0.061, 0], [0.01, 0.055, 0], [0.013, 0.038, 0]], 0.0013, 4, C.brass, { gloss: 1 })
    })
    // 墨水與羽毛筆
    s.lathe([[0, 0], [0.0105, 0], [0.0105, 0.009], [0.005, 0.013], [0.005, 0.017], [0, 0.017]], 8, C.navy, -0.08, 0.075, 0, { gloss: 1 })
    s.box(0.008, 0.044, 0.0012, C.cream, -0.087, 0.108, -0.002, { rz: 0.35, ry: 0.4 })
    // 圓凳
    s.cyl(0.032, 0.03, 0.012, 10, C.coral, 0.088, 0.048, 0.1, { bevel: 0.003 })
    for (let i = 0; i < 3; i++) s.cyl(0.0035, 0.005, 0.045, 5, C.bark, 0.088 + Math.cos(i * 2.1) * 0.02, 0.021, 0.1 + Math.sin(i * 2.1) * 0.02)
  })
  st.glow.add(tx + 0.072, 0.098, tz - 0.034, 0.12, '#ff9d48', 0.4, { chan: LAMP })
  const lm = st.mark('logbook')
  const log = st.part({ mark: lm }).put(tx - 0.012, 0.075, tz - 0.012, -0.08)
  log.box(0.09, 0.03, 0.006, C.bark, 0, 0.014, -0.024, { rx: -0.5 })
  log.at(0, 0.029, 0, { rx: -0.92 }, (s) => {
    s.box(0.124, 0.084, 0.005, C.navy, 0, 0, 0)
    s.box(0.012, 0.086, 0.007, C.brass, 0, 0, 0, { gloss: 1 })
    for (const k of [-1, 1]) s.at(k * 0.029, 0, 0.0065, { ry: -k * 0.09 }, (s) => {
      s.box(0.057, 0.076, 0.008, '#f3e3c4', 0, 0, 0, { bevel: 0.001 })
      s.print(0.056, 0.075, k < 0 ? ART.pageL : ART.pageR, 0, 0, 0.0043)
    })
    s.box(0.0055, 0.052, 0.0014, C.coral, 0.004, -0.026, 0.0105)
    s.face(C.coral, [0.001, -0.05, 0.0105], [0.007, -0.05, 0.0105], [0.009, -0.064, 0], [-0.001, -0.064, 0])
  })
  // 翻動的一頁
  const tilt = new THREE.Group(), leafPivot = new THREE.Group()
  tilt.position.set(0, 0.029, 0); tilt.rotation.x = -0.92
  leafPivot.position.set(0, 0, 0.0115)
  tilt.add(leafPivot); log.mesh.add(tilt)
  const page = st.part({ parent: leafPivot, mark: lm, ao: 0.4 })
  page.solid = page.cast = false
  page.face('#fdf3e0', [0, -0.037, 0], [0.054, -0.037, 0.002], [0.054, 0.037, 0.002], [0, 0.037, 0], 1, 1, { uv: ART.pageR })
  page.face('#f0dfbf', [0.054, -0.037, 0.0016], [0, -0.037, -0.0004], [0, 0.037, -0.0004], [0.054, 0.037, 0.0016])
  st.read('logbook', '翻', [log, page], [tx - 0.135, tz + 0.03], 0.15)

  // ── 浮標、繩圈、救生圈 ──
  const bm = st.mark('buoy', false)
  const buoy = st.part({ mark: bm }).put(-0.37, 0, 0.185)
  buoy.lathe([[0, 0], [0.034, 0], [0.056, 0.02], [0.056, 0.04], [0.042, 0.062], [0.03, 0.088], [0.018, 0.112], [0, 0.112]], 12, [C.navy, C.navy, C.coral, C.coral, C.cream, C.coral, C.cream], 0, 0, 0, { gloss: 0.35 })
  for (let i = 0; i < 3; i++) buoy.cyl(0.0022, 0.0022, 0.045, 4, C.navy, Math.cos(i * 2.1) * 0.011, 0.133, Math.sin(i * 2.1) * 0.011, { rz: Math.cos(i * 2.1) * 0.2, rx: -Math.sin(i * 2.1) * 0.2 })
  buoy.ico(0.0125, 1, '#ffdf94', 0, 0.128, 0, { glow: 1.1, chan: OWN })
  buoy.cyl(0.003, 0.012, 0.01, 8, C.navy, 0, 0.158, 0)
  buoy.torus(0.057, 0.004, 16, 5, '#e9d3a8', 0, 0.03, 0)
  st.glow.add(-0.37, 0.128, 0.185, 0.08, '#ff9d48', 0.4, { chan: OWN })
  st.play('buoy', '敲敲浮標', [buoy], [-0.28, 0.13], 0.1)
  for (let i = 0; i < 4; i++) f.torus(0.046 - i * 0.0025, 0.0072, 20, 6, i % 2 ? '#e9d3a8' : '#dcc08f', -0.25, 0.007 + i * 0.012, 0.32)
  f.tube([[-0.21, 0.045, 0.31], [-0.19, 0.02, 0.33], [-0.17, 0.006, 0.355], [-0.135, 0.006, 0.365], [-0.1, 0.006, 0.352], [-0.08, 0.006, 0.37]], 0.0066, 6, '#e9d3a8')
  const lr = round(-87, R - 0.022)
  f.at(lr.x, 0.27, lr.z, { ry: lr.ry, rx: Math.PI / 2 }, (s) => { s.torus(0.042, 0.013, 16, 7, [C.coral, C.coral, C.cream, C.cream], 0, 0, 0, { gloss: 0.3 }) })

  // ── 信號旗 ──
  const flags: P[] = []
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, w = round(-74 + t * 66, R - 0.035)
    flags.push([w.x, 0.6 - Math.sin(t * Math.PI * 2) ** 2 * 0.035, w.z])
  }
  st.loose.tube(flags, 0.0018, 4, '#e9d3a8')
  for (let i = 1; i < 16; i++) {
    const p = flags[i], a = (-74 + (i / 16) * 66) * deg
    st.loose.box(0.026, 0.032, 0.002, [C.coral, C.cream, C.navy, C.gold, C.mint][i % 5], p[0], p[1] - 0.019, p[2], { ry: -a, bevel: 0, rx: 0.08 })
    if (i % 5 === 1) st.loose.box(0.012, 0.014, 0.0032, C.navy, p[0], p[1] - 0.019, p[2], { ry: -a, bevel: 0, rx: 0.08 })
  }

  // ── 扶手上的海鷗 ──
  const gm = st.mark('gull', false), gp = rail[9]
  const gull = st.part({ mark: gm }).put(gp[0], gp[1] + 0.01, gp[2], 0.5)
  gull.ico(0.017, 1, C.cream, 0, 0.022, 0, { sz: 1.5, sy: 0.9 })
  gull.ico(0.011, 1, C.cream, 0, 0.041, 0.016)
  gull.cyl(0, 0.0036, 0.013, 5, C.gold, 0, 0.0395, 0.03, { rx: Math.PI / 2 })
  for (const k of [-1, 1]) { gull.ico(0.0021, 0, C.ink, k * 0.0075, 0.044, 0.0225); gull.cyl(0.001, 0.001, 0.012, 4, C.gold, k * 0.005, 0.005, 0) }
  gull.box(0.014, 0.003, 0.02, C.ink, 0, 0.026, -0.03, { rx: 0.2 })
  const wings = [-1, 1].map((k) => {
    const w = st.part({ parent: gull.mesh, mark: gm }).put(k * 0.013, 0.028, 0)
    w.box(0.004, 0.017, 0.038, '#cfd6dd', k * 0.002, -0.006, -0.006, { rx: 0.2 })
    return w.mesh
  })
  st.play('gull', '和海鷗打招呼', [gull, ...wings], [0.34, -0.14], 0.12)

  // ── 頭頂的大燈 ──
  const big = st.mark('lamp', false)
  const lens = st.part({ mark: big, ao: 0 }).put(0, 1.0, -0.02)
  lens.solid = lens.cast = false
  lens.lathe([[0, -0.075], [0.04, -0.075], [0.062, -0.055], [0.056, -0.05], [0.078, -0.028], [0.07, -0.023], [0.084, 0], [0.07, 0.023], [0.078, 0.028], [0.056, 0.05], [0.062, 0.055], [0.04, 0.075], [0, 0.075]],
    14, ['#e8963f', '#f2ac54', '#e8963f', '#f9c376', '#f2ac54', '#ffdf9e', '#ffdf9e', '#f2ac54', '#f9c376', '#e8963f', '#f2ac54'], 0, 0, 0, { glow: 0.86, chan: LAMP, vary: 0.05 })
  for (let i = 0; i < 7; i++) lens.box(0.005, 0.17, 0.008, C.brass, Math.sin(i * 0.8976) * 0.087, 0, Math.cos(i * 0.8976) * 0.087, { ry: i * 0.8976, gloss: 1 })
  for (const y of [-0.085, 0.085]) lens.torus(0.082, 0.007, 20, 6, C.brass, 0, y, 0, { gloss: 1 })
  lens.lathe([[0, -0.125], [0.012, -0.118], [0.02, -0.105], [0.05, -0.09], [0.08, -0.085]], 12, C.brass, 0, 0, 0, { gloss: 1 })
  lens.lathe([[0.08, 0.085], [0.04, 0.115], [0.012, 0.125], [0.006, 0.3], [0, 0.3]], 12, C.brass, 0, 0, 0, { gloss: 1 })
  // 拉繩
  const cord = st.part({ mark: big }).put(-0.15, 0.78, -0.22)
  cord.solid = cord.cast = false
  cord.tube([[0, 0, 0], [0, -0.3, 0], [0, -0.52, 0]], 0.0024, 5, '#e9d3a8')
  cord.lathe([[0, -0.57], [0.012, -0.566], [0.009, -0.54], [0.003, -0.52], [0, -0.52]], 8, C.coral)
  st.play('lamp', '拉一下大燈', [lens, cord], [-0.15, -0.18], 0.1)
  st.glow.add(0, 0.98, 0, 0.42, '#ff8a3c', 0.16, { chan: LAMP })
  st.glow.add(0, 1.0, 0, 0.16, '#ffb46a', 0.12, { chan: LAMP })
  st.scene.add(shaft([0, 0.94, -0.02], [0, 0, 0.02], 0.08, 0.42, '#ff9a55', 0.034))
  const beams = new THREE.Group()
  beams.position.set(0, 1.0, -0.02)
  beams.add(shaft([0.05, 0, 0], [1.1, 0.04, 0], 0.05, 0.2, '#ffa85c', 0.035), shaft([-0.05, 0, 0], [-1.1, 0.04, 0], 0.05, 0.2, '#ffa85c', 0.035))
  st.scene.add(beams)

  // ── 屋外 ──
  // 平台門口落下來的天光
  const dn = [Math.sin(tw.ry), Math.cos(tw.ry)]
  st.scene.add(shaft([tw.x - dn[0] * 0.02, LAND + 0.13, tw.z - dn[1] * 0.02], [tw.x + dn[0] * 0.2, LAND, tw.z + dn[1] * 0.2], 0.05, 0.08, '#ffc79a', 0.07, 4))
  st.glow.add(tw.x + dn[0] * 0.03, LAND + 0.09, tw.z + dn[1] * 0.03, 0.13, '#ff9a6a', 0.1)
  garden(f, [[-0.62, 0.2, 'tuft'], [-0.5, 0.4, 'flower'], [0.55, 0.32, 'tuft', 1.2], [0.47, 0.42, 'stone', 1.2], [-0.42, 0.48, 'stone'], [0.36, 0.52, 'flower'], [-0.2, 0.6, 'tuft'], [0.62, 0.12, 'stone', 1.6], [0.14, 0.6, 'stone', 0.7], [-0.64, -0.02, 'stone', 1.7]], -0.034)
  for (let i = 0; i < 26; i++) st.glow.add(0, 0.34, 0, 0.0022 + (i % 3) * 0.0008, '#ffd9a0', 0.75, { shape: DOT, move: DUST, phase: (i * 0.618) % 1, sx: 0.7, sy: 0.65 })
  for (const [x, y, z, p] of [[dp.x + 0.065, 0.36, dp.z + 0.03, 0.1], [pp.x + 0.085, 0.42, pp.z + 0.05, 0.45], [fp.x + 0.05, 0.235, fp.z + 0.09, 0.7], [tx + 0.03, 0.135, tz + 0.02, 0.9]])
    st.glow.add(x, y, z, 0.032, '#fff1cc', 0.95, { shape: STAR, move: WINK, phase: p })

  // ── 燈光 ──
  st.key('#ffc987', 2.7, [0.1, 1.17, 0.42], [0, 0.05, -0.12], 0.75, 5)
  st.fill('#9cc7dd', '#e08a6a', 0.95)
  const fire = st.bulb('#ff8a48', 0.16, [fx * 0.86, 0.09, fz * 0.86], 0.9)
  const lampLight = st.bulb('#ffc27a', 0.13, [0, 0.8, 0.2], 1.6, 1.2)
  st.bulb('#ffd9a6', 0.55, [-0.25, 0.55, 1.1], 2.4, 1.2)
  st.sky(['#12304c', '#24506e', '#5b90a6', '#e6ab92', '#f6cfa4'], 40)
  st.vignette('#0d2237', 0.5)
  st.finish('#5b3a5e')

  const k = (id: string) => st.marks.get(id)!.kick
  // 樓下的展品在塔頂時不能互動
  for (const s of st.spots) s.enabled = () => st.level < 0.02
  const top = () => st.level > 0.98
  st.spot('gallery', '開門到陽台', [gate.leaf, sea], roundAt(TOP + 15, 0.44), 0.2, { type: 'tower' }, top)
  st.spot('stairs-down', '下樓', [stair], roundAt(TOP + 30, 0.46), 0.26, { type: 'climb', up: false }, top)
  // 腳踩的高度：跨過踏板邊緣時抬起來，其餘時間貼著踏面
  const A0 = 122, A1 = TOP + 17
  let last = -1, face = 0
  const path = (t: number, out: THREE.Vector3) => {
    const a = A0 + (A1 - A0) * t, u = (first + turn / 2 - a) / turn + 0.3, i = Math.floor(u)
    const lift = THREE.MathUtils.smoothstep(u - i, 0, 0.45), y = tread(i - 1) + (tread(i) - tread(i - 1)) * lift
    const r = 0.43 + 0.057 * THREE.MathUtils.smoothstep(t, 0, 0.06) - 0.047 * THREE.MathUtils.smoothstep(t, 0.86, 1), c = Math.cos(a * deg), s = Math.sin(a * deg)
    out.set(r * s, y, -r * c)
    // 往上爬朝前進方向，到頂轉向門外；往下走就掉頭
    const down = t < last, turnOut = THREE.MathUtils.smoothstep(t, 0.93, 1)
    let want = Math.atan2(-c, -s) + (down ? Math.PI : 0)
    if (!down && turnOut) { const d = Math.atan2(s - 0.6, -c + 0.2) - want; want += Math.atan2(Math.sin(d), Math.cos(d)) * turnOut }
    if (t !== last) {
      const d = want - face
      face += Math.atan2(Math.sin(d), Math.cos(d)) * (last < 0 || Math.abs(t - last) > 0.4 ? 1 : 1 - Math.exp(-Math.abs(t - last) * 55))
      last = t
    }
    return face
  }
  let spin = 0, beam = 0.4
  const [ex, ez] = roundAt(-60, 0.4)
  return st.room({
    inside: (x, z) => Math.hypot(x, z) < 0.51,
    entry: { x: ex, z: ez, heading: 1.1 },
    bounds: { minX: -0.47, maxX: 0.47, minZ: -0.47, maxZ: 0.46 },
    blockers: [
      { x: tx, z: tz, r: 0.105 }, { x: tx + 0.088, z: tz + 0.1, r: 0.035 }, { x: -0.37, z: 0.185, r: 0.062 }, { x: -0.25, z: 0.32, r: 0.055 },
      { x: fp.x * 0.93, z: fp.z * 0.93, r: 0.12 }, ...[108, 98, 88].map((a) => { const [x, z] = roundAt(a, R - 0.05); return { x, z, r: 0.07 } }),
      // 圓牆的四個角
      { x: -0.55, z: -0.5, r: 0.2 }, { x: 0.58, z: -0.5, r: 0.26 }, { x: -0.56, z: 0.44, r: 0.22 }, { x: 0.56, z: 0.44, r: 0.22 },
    ],
    stairs: { seconds: 4.5, path },
    setLevel: (t) => st.setLevel(t),
    frameFor: st.frame(
      { target: [0, 0.27, -0.02], pitch: 0.2, w: 1.3, h: 0.84 }, { target: [0, 0.5, 0], pitch: 0.24, w: 1.16, h: 2.1 },
      [{ target: [-0.15, 0.95, -0.14], pitch: 0.16, w: 0.8, h: 0.56 }, { target: [-0.15, 0.94, -0.12], pitch: 0.18, w: 0.72, h: 1.1 }],
    ),
    update(fr: Frame) {
      const dt = st.tick(fr), t = st.time, live = fr.still ? 0 : 1
      const flick = 0.92 + 0.08 * Math.sin(t * 9) + 0.06 * Math.sin(t * 23.7)
      st.uChan.value[FIRE] = flick + k('me') * 0.4
      st.uChan.value[LAMP] = 1 + k('lamp') * 0.3 - st.level * 0.25
      st.uChan.value[OWN] = (fr.still ? 0.8 : 0.55 + 0.45 * Math.sin(t * 2.2)) + k('buoy') * 0.6
      st.uHeat.value = 1 + k('me') * 0.5
      fire.intensity = 0.16 * flick * (1 + k('me') * 0.8)
      lampLight.intensity = (0.13 + st.level * 0.16) * (1 + k('lamp') * 1.6)
      lampLight.position.set(-0.12 * st.level, 0.8 + 0.34 * st.level, 0.2 + 0.24 * st.level)
      door.swing()
      gate.open(THREE.MathUtils.smoothstep(st.level, 0.72, 1) * 1.62)
      beam += dt * (0.35 + k('lamp') * 3)
      beams.rotation.y = beam
      beams.visible = st.level < 0.05
      lens.mesh.rotation.y = -beam
      cord.mesh.position.y = 0.78 - Math.sin(Math.min(1, k('lamp')) * Math.PI) * 0.04 * live
      spin += dt * k('compass') * 14
      needle.mesh.rotation.y = 0.5 + spin + Math.sin(t * 0.8) * 0.08
      dipHang.rotation.z = Math.sin(t * 9) * 0.09 * k('diploma') * live
      hang.rotation.z = Math.sin(t * 8) * 0.07 * k('portrait') * live
      keep.mesh.position.y = 0.1815 + Math.abs(Math.sin(t * 9)) * 0.012 * k('me') * live
      leafPivot.rotation.y = -Math.PI * 0.965 * live * THREE.MathUtils.smoothstep(k('logbook'), 0.1, 0.9) - 0.06 - Math.max(0, Math.sin(t * 0.7)) * 0.12
      buoy.mesh.rotation.z = Math.sin(t * 7) * 0.22 * k('buoy') * live + Math.sin(t * 0.9) * 0.02
      const hop = k('gull') * live, flap = hop * (1.1 + Math.sin(t * 34) * 0.7)
      gull.mesh.position.y = gp[1] + 0.01 + Math.abs(Math.sin(t * 7)) * 0.05 * hop
      gull.mesh.rotation.y = 0.5 + Math.sin(t * 0.5) * 0.35
      wings[0].rotation.z = -(0.1 + flap)
      wings[1].rotation.z = 0.1 + flap
    },
  })
}
