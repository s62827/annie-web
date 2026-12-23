// 風車：早晨的工坊。所有零件掛在同一個相位 drive 上，主軸一轉整間都跟著動
import * as THREE from 'three'
import type { Frame } from '../types'
import { C, type P, type Rect } from './sculpt'
import { belt, boards, doorway, flatWall, garden, island, lines, squircle } from './shell'
import { DOT, DUST, FONT, glass, LAMP, OWN, shaft, SPARK, Stage, STAR, WINK, type Part, type Room } from './stage'

const ART = { plan: [32, 32, 420, 280] as Rect, label: [480, 32, 160, 160] as Rect, gauge: [680, 32, 160, 160] as Rect }

function draw(c: CanvasRenderingContext2D) {
  { // 工作台上的藍圖
    const [x, y, w, h] = ART.plan
    c.fillStyle = '#2f6f9c'; c.fillRect(x, y, w, h)
    c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 1.5
    for (let i = 1; i < 14; i++) { c.beginPath(); c.moveTo(x + i * 30, y); c.lineTo(x + i * 30, y + h); c.stroke() }
    for (let i = 1; i < 10; i++) { c.beginPath(); c.moveTo(x, y + i * 30); c.lineTo(x + w, y + i * 30); c.stroke() }
    c.strokeStyle = '#fff8ef'; c.lineWidth = 5
    for (const [dx, dy, r, n] of [[130, 140, 78, 16], [268, 110, 46, 10], [330, 186, 34, 8]]) {
      c.beginPath(); c.arc(x + dx, y + dy, r, 0, 7); c.stroke(); c.beginPath(); c.arc(x + dx, y + dy, r * 0.25, 0, 7); c.stroke()
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; c.beginPath(); c.moveTo(x + dx + Math.cos(a) * r, y + dy + Math.sin(a) * r); c.lineTo(x + dx + Math.cos(a) * (r + 11), y + dy + Math.sin(a) * (r + 11)); c.stroke() }
    }
    lines(c, x + 210, y + 244, 170, 2, 18, '#cfe6f2', 3)
  }
  { // 包裹上的貼紙
    const [x, y, w, h] = ART.label
    c.fillStyle = '#fff8ef'; c.fillRect(x, y, w, h)
    c.fillStyle = '#f0745f'; c.fillRect(x, y, w, 36)
    c.fillStyle = '#2b5876'; c.font = FONT(64, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('A', x + w / 2, y + 78)
    lines(c, x + 24, y + 126, w - 48, 2, 16, '#8fa3b0', 5)
  }
  { // 儀表
    const [x, y, w, h] = ART.gauge, cx = x + w / 2, cy = y + h / 2
    c.fillStyle = '#fff8ef'; c.fillRect(x, y, w, h)
    c.lineWidth = 7
    for (let i = 0; i <= 8; i++) { const a = 2.4 + (i / 8) * 4.6; c.strokeStyle = i > 5 ? '#f0745f' : '#2b5876'; c.beginPath(); c.moveTo(cx + Math.cos(a) * 54, cy + Math.sin(a) * 54); c.lineTo(cx + Math.cos(a) * 68, cy + Math.sin(a) * 68); c.stroke() }
  }
}

const TAU = Math.PI * 2
/** 咬合：主動輪轉到 a 時，從動輪該轉到哪裡，齒才會對到縫 */
const mesh = (phi: number, n1: number, a: number, n2: number) => phi + Math.PI + ((phi - a) * n1 - Math.PI) / n2

export function about(): Room {
  const st = new Stage('about', draw), f = st.fixed
  st.shine('#6a5a4c', '#fff3d6')

  // ── 島、地板、牆 ──
  island(f, squircle(0.72, 0.62), [
    [-0.03, 0, C.mint, 0], [-0.03, 0.55, C.mint, 0.04], [-0.032, 0.96, '#aadfb0', 0.03], [-0.05, 1.03, '#8fcf9d', 0.02], [-0.09, 1, '#c79b78', 0.03],
    [-0.16, 0.92, '#a97a63', 0.06], [-0.26, 0.72, C.rock, 0.12], [-0.38, 0.44, C.purple, 0.16], [-0.48, 0.18, '#75668f', 0.16],
  ], 0, -0.02)
  const W = 0.57, BX = 0.36, BZ = -0.46, DZ = -0.2, FZ = 0.42, H = 0.56
  boards(f, BZ, FZ, (z) => (z > DZ ? W : W - ((W - BX) * (DZ - z)) / (DZ - BZ)), ['#cfa27d', '#c08a6a', '#d9b08c', '#c6946f'], 0.055)
  f.box(W * 2 + 0.09, 0.03, 0.022, C.oak, 0, -0.016, FZ + 0.006)
  for (let i = 0; i < 9; i++) f.box(0.02, 0.026, 0.03, C.bark, -0.52 + i * 0.13, -0.018, FZ + 0.016)
  const corners: [number, number][] = [[-W, FZ - 0.02], [-W, DZ], [-BX, BZ], [BX, BZ], [W, DZ], [W, FZ - 0.02]]
  const walls = corners.slice(0, 5).map((a, i) => flatWall(f, a, corners[i + 1], 0, H, '#fbeeda', C.cream))
  walls.forEach((w, k) => f.at(w.x, 0, w.z, { ry: w.ry }, (s) => {
    // 薄荷色的木板腰牆
    const n = Math.round(w.len / 0.052)
    for (let i = 0; i < n; i++) {
      const x = -w.len / 2 + ((i + 0.5) / n) * w.len
      if (k === 1 && Math.abs(x) < 0.075) continue
      s.box(w.len / n - 0.0022, 0.125, 0.009, i % 2 ? '#86c4a6' : '#7ab99b', x, 0.0625, 0.004, { vary: 0.05, bevel: 0.0025, seg: 0.07 })
      s.box(w.len / n, 0.01, 0.018, C.honey, x, 0.13, 0.007, { bevel: 0.002 })
    }
    s.box(w.len, 0.03, 0.03, C.oak, 0, H - 0.016, 0.012, { seg: 0.06 })
    if (k > 1) s.box(w.len, 0.016, 0.018, C.oak, 0, 0.31, 0.006, { seg: 0.06 })
  }))
  for (const [x, z] of corners) f.box(0.036, H, 0.036, C.oak, x * 0.985, H / 2, z * 0.985, { ry: Math.abs(x) < 0.4 ? 0.4 * Math.sign(x) : 0, seg: 0.07 })
  // 塔頂的木構架，往上收成帽子
  const cap = 0.98
  for (const [x, z] of corners) { f.tube([[x * 0.985, H, z * 0.985], [x * 0.52, cap, z * 0.52]], 0.0145, 5, C.oak); f.ico(0.021, 0, C.bark, x * 0.76, 0.775, z * 0.76) }
  for (const [k, y] of [[0.76, 0.78], [0.52, cap]] as const) for (let i = 0; i < 5; i++) { const a = corners[i], b = corners[i + 1]; f.tube([[a[0] * k, y, a[1] * k], [b[0] * k, y, b[1] * k]], 0.011, 5, C.honey) }
  for (const i of [1, 2, 3]) for (let j = 0; j < 9; j++) {
    const a = corners[i], b = corners[i + 1], y0 = H + 0.01 + j * 0.047, y1 = y0 + 0.041, k0 = 1.03 - (y0 - H) * 1.13, k1 = 1.03 - (y1 - H) * 1.13
    f.face(j % 3 ? C.cream : '#f3e3cc', [a[0] * k0, y0, a[1] * k0], [b[0] * k0, y0, b[1] * k0], [b[0] * k1, y1, b[1] * k1], [a[0] * k1, y1, a[1] * k1], 5, 1, { vary: 0.04 })
    f.face(C.cream, [b[0] * k0, y0, b[1] * k0], [a[0] * k0, y0, a[1] * k0], [a[0] * k1, y1, a[1] * k1], [b[0] * k1, y1, b[1] * k1])
  }
  f.lathe([[0.37, cap - 0.01], [0.38, cap + 0.02], [0.26, 1.15], [0.11, 1.24], [0, 1.26]], 14, C.navy, 0, 0, -0.08, { from: Math.PI / 2, to: Math.PI * 1.5 })
  f.lathe([[0.36, cap - 0.005], [0.25, 1.135], [0.1, 1.225], [0, 1.245]].map(([a, y]) => [a, y] as const), 14, '#24425c', 0, 0, -0.08, { from: Math.PI * 1.5, to: Math.PI / 2 })
  f.ico(0.02, 1, C.gold, 0, 1.275, -0.08, { gloss: 1 })

  // ── 齒輪組 ──
  const Z = -0.385, GW = 0.026, N = { m: 22, a: 10, b: 14, c: 10 }, R = (n: number) => (n * 0.015) / 2
  const M: [number, number] = [0, 0.3], phA = (150 * Math.PI) / 180, phB = (-25 * Math.PI) / 180, phC = (85 * Math.PI) / 180
  const next = (from: [number, number], phi: number, r: number): [number, number] => [from[0] + Math.cos(phi) * r, from[1] + Math.sin(phi) * r]
  const A = next(M, phA, R(N.m) + R(N.a)), B = next(M, phB, R(N.m) + R(N.b)), D = next(B, phC, R(N.b) + R(N.c))
  for (const [x, y] of [M, A, B, D]) {
    f.box(0.03, y + 0.03, 0.022, C.oak, x, (y + 0.03) / 2, BZ + 0.014, { seg: 0.06 })
    f.cyl(0.02, 0.022, 0.016, 10, C.iron, x, y, BZ + 0.034, { rx: Math.PI / 2, gloss: 0.6 })
    f.cyl(0.0075, 0.0075, 0.09, 8, C.iron, x, y, Z - 0.015, { rx: Math.PI / 2, gloss: 0.6 })
  }
  const main = st.part({ mark: st.mark('python'), ao: 0.5 }).put(M[0], M[1], Z)
  main.solid = false
  // 深藍和金各半圈
  main.gear(N.m, R(N.m), GW, { rim: (i) => (i < N.m / 2 ? '#3a7299' : C.gold), spoke: C.cream, spokes: 6, gloss: 0.45 })
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + TAU / N.m / 2; main.cyl(0.006, 0.006, GW * 1.5, 6, C.brass, Math.cos(a) * 0.122, Math.sin(a) * 0.122, 0, { rx: Math.PI / 2, gloss: 1 }) }
  main.torus(0.052, 0.005, 20, 6, C.brass, 0, 0, GW * 0.5, { rx: Math.PI / 2, gloss: 1 })
  st.read('python', '看', [main], [-0.03, -0.05], 0.12)
  const small = (n: number, at: [number, number], rim: string) => {
    const g = st.part({ ao: 0.5 }).put(at[0], at[1], Z)
    g.solid = false
    g.gear(n, R(n), GW * 0.9, { rim, spoke: C.honey, spokes: n > 12 ? 5 : 4, gloss: 0.35 })
    g.cyl(0.021, 0.021, 0.018, 12, C.bark, 0, 0, 0.032, { rx: Math.PI / 2 })
    return g.mesh
  }
  const gA = small(N.a, A, C.coral), gB = small(N.b, B, '#8fcfae'), gC = small(N.c, D, C.purple)
  // 從帽子下來的主軸，底下的燈籠齒輪咬住主齒輪
  const mast = st.part({ ao: 0.5 }).put(0, 0, -0.335)
  mast.solid = false
  mast.cyl(0.0125, 0.0125, 0.62, 8, C.oak, 0, 0.8, 0)
  for (const y of [0.448, 0.496]) mast.cyl(0.043, 0.043, 0.009, 14, C.honey, 0, y, 0, { bevel: 0.002 })
  for (let i = 0; i < 8; i++) mast.cyl(0.0048, 0.0048, 0.046, 6, C.brass, Math.cos((i * TAU) / 8) * 0.034, 0.472, Math.sin((i * TAU) / 8) * 0.034, { gloss: 1 })
  for (const y of [0.56, 0.7, 0.9]) mast.cyl(0.016, 0.016, 0.012, 8, C.iron, 0, y, 0, { gloss: 0.6 })
  for (let i = 0; i < 14; i++) mast.box(0.012, 0.03, 0.018, C.cream, Math.cos((i * TAU) / 14) * 0.1, 0.985, Math.sin((i * TAU) / 14) * 0.1, { ry: (-i * TAU) / 14 })
  mast.cyl(0.1, 0.1, 0.016, 14, C.honey, 0, 0.972, 0, { bevel: 0.003 })
  // 帽子裡的大齒輪和屋外的風車葉
  const sails = st.part({ ao: 0 }).put(0, 1.09, -0.25)
  sails.solid = sails.cast = false
  sails.gear(16, 0.1, 0.022, { rim: C.honey, spoke: C.oak, spokes: 4 })
  sails.cyl(0.013, 0.013, 0.42, 8, C.oak, 0, 0, -0.2, { rx: Math.PI / 2 })
  for (let i = 0; i < 4; i++) sails.at(0, 0, -0.4, { rz: (i * Math.PI) / 2 + 0.4 }, (s) => {
    s.box(0.018, 0.56, 0.014, C.wood, 0, 0.29, 0)
    for (let j = 0; j < 5; j++) s.box(0.12, 0.008, 0.008, C.wood, 0.05, 0.16 + j * 0.092, 0)
    s.box(0.1, 0.38, 0.005, C.cream, 0.058, 0.345, -0.004, { vary: 0.02 })
  })

  // ── PostgreSQL：一層一層的穀倉 ──
  const pg = st.mark('postgres'), sx = -0.24, sz = -0.275, SR = 0.078, LH = 0.043
  const silo = st.part({ mark: pg }).put(sx, 0, sz)
  silo.cyl(SR + 0.014, SR + 0.018, 0.018, 16, C.oak, 0, 0.034, 0, { bevel: 0.003 })
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; silo.box(0.018, 0.03, 0.018, C.bark, Math.cos(a) * 0.07, 0.014, Math.sin(a) * 0.07) }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; silo.cyl(0.0036, 0.0036, 0.225, 5, C.brass, Math.cos(a) * (SR + 0.0065), 0.153, Math.sin(a) * (SR + 0.0065), { gloss: 1 }) }
  silo.cyl(SR + 0.012, SR + 0.012, 0.012, 18, C.brass, 0, 0.268, 0, { gloss: 1 })
  silo.lathe([[SR + 0.018, 0.272], [0.03, 0.318], [0.018, 0.32], [0.018, 0.338], [0, 0.34]], 12, [C.navy, C.brass, C.brass, C.brass], 0, 0, 0, { gloss: 0.3 })
  // 出料口、一堆麥子和麻袋
  silo.at(0.02, 0.044, SR + 0.004, {}, (s) => { s.box(0.032, 0.026, 0.022, C.brass, 0, 0.006, 0, { gloss: 1 }); s.box(0.024, 0.006, 0.034, C.brass, 0, -0.012, 0.018, { rx: 0.5, gloss: 1 }) })
  f.lathe([[0.04, 0], [0.024, 0.012], [0.008, 0.022], [0, 0.024]], 9, C.gold, sx + 0.02, 0, sz + 0.128)
  const layers = st.part({ mark: pg, count: 5 })
  layers.lathe([[0, 0], [SR - 0.006, 0], [SR, 0.004], [SR, LH - 0.007], [SR - 0.006, LH - 0.003], [0, LH - 0.003]], 18, '#ffffff', 0, 0, 0, { gloss: 0.25, vary: 0.02 })
  for (let i = 0; i < 16; i++) layers.ico(0.0045, 0, '#ffffff', Math.sin(i * 2.4) * SR * 0.99, 0.01 + ((i * 7) % 10) * 0.0024, Math.cos(i * 2.4) * SR * 0.99, { vary: 0.2 })
  const sack = (x: number, z: number, k: number) => {
    f.lathe([[0, 0], [0.03 * k, 0], [0.036 * k, 0.018 * k], [0.03 * k, 0.045 * k], [0.013 * k, 0.056 * k], [0.02 * k, 0.066 * k], [0, 0.062 * k]], 9, '#e6cfa4', x, 0, z, { ry: x * 9 })
    f.torus(0.0135 * k, 0.003 * k, 9, 4, C.coral, x, 0.056 * k, z)
  }
  belt(st.loose, [A[0], A[1], 0.022], [sx, 0.332, 0.019], Z + 0.033, C.bark)
  st.read('postgres', '看', [silo, layers], [-0.235, -0.1], 0.13)

  // ── Celery 與 RabbitMQ：輸送帶 ──
  const qm = st.mark('queue'), x0 = -0.085, x1 = 0.235, qz = -0.135, top = 0.082, rr = 0.0135
  const line = st.part({ mark: qm })
  for (const k of [-1, 1]) {
    line.box(x1 - x0 + 0.03, 0.02, 0.008, C.coral, (x0 + x1) / 2, top - rr - 0.002, qz + k * 0.045)
    for (const x of [x0 + 0.02, (x0 + x1) / 2, x1 - 0.02]) line.box(0.012, top - 0.024, 0.01, C.rust, x, (top - 0.024) / 2, qz + k * 0.045)
    for (let x = x0; x < x1 + 0.01; x += 0.04) line.cyl(0.0055, 0.0055, 0.004, 8, C.brass, x, top - rr, qz + k * 0.05, { rx: Math.PI / 2, gloss: 1 })
  }
  line.box(x1 - x0, 0.014, 0.076, '#33414f', (x0 + x1) / 2, top - rr, qz, { bevel: 0.001 })
  // 打包機：包裹從這裡出來
  line.at(x0 - 0.03, 0, qz, {}, (s) => {
    s.box(0.075, 0.105, 0.115, C.navy, 0, 0.0525, 0, { bevel: 0.007 })
    s.box(0.066, 0.05, 0.1, '#35678a', 0, 0.128, 0, { bevel: 0.008 })
    s.box(0.004, 0.056, 0.078, '#16222e', 0.037, 0.106, 0, { bevel: 0 })
    for (let i = 0; i < 4; i++) s.box(0.003, 0.03, 0.016, C.coral, 0.0405, 0.121, -0.028 + i * 0.0186, { bevel: 0, rx: (i - 1.5) * 0.04 })
    s.cyl(0.012, 0.015, 0.026, 8, C.brass, -0.014, 0.162, -0.02, { gloss: 1 })
    s.lathe([[0, 0], [0.022, 0], [0.022, 0.006], [0.018, 0.008]], 14, C.brass, 0, 0.1, 0.057, { rx: Math.PI / 2, gloss: 1 })
    s.print(0.03, 0.03, ART.gauge, 0, 0.1, 0.0655)
    for (let i = 0; i < 3; i++) s.ico(0.005, 1, [C.mint, C.gold, C.coral][i], -0.02 + i * 0.02, 0.066, 0.059, { glow: 0.95, chan: i === 1 ? OWN : 0 })
  })
  // 收包裹的木箱推車
  line.at(x1 + 0.062, 0, qz, {}, (s) => {
    for (const k of [-1, 1]) { s.box(0.084, 0.044, 0.006, C.honey, 0, 0.038, k * 0.045); s.box(0.006, 0.044, 0.09, C.honey, k * 0.041, 0.038, 0) }
    s.box(0.08, 0.005, 0.088, C.oak, 0, 0.017, 0)
    for (const i of [-1, 1]) for (const k of [-1, 1]) s.cyl(0.0125, 0.0125, 0.006, 10, C.iron, i * 0.026, 0.0125, k * 0.05, { rx: Math.PI / 2 })
    s.box(0.028, 0.024, 0.03, '#d9a877', -0.016, 0.034, 0.018, { ry: 0.3 }); s.box(0.03, 0.026, 0.028, '#e2b98c', 0.015, 0.034, -0.014, { ry: -0.4 })
  })
  const slats = st.part({ mark: qm, count: 30 })
  slats.cast = false
  slats.box(0.0125, 0.003, 0.078, '#4b5f73', 0, 0, 0, { bevel: 0 })
  const parcels = st.part({ mark: qm, count: 6 })
  parcels.box(0.036, 0.03, 0.036, '#dca873', 0, 0.015, 0, { bevel: 0.0025 })
  parcels.box(0.0365, 0.0306, 0.008, C.coral, 0, 0.0151, 0, { bevel: 0 })
  parcels.print(0.018, 0.018, ART.label, 0.0045, 0.015, 0.0187)
  parcels.print(0.018, 0.018, ART.label, 0, 0.0308, 0, { rx: -Math.PI / 2 })
  belt(st.loose, [B[0], B[1], 0.022], [x1 - 0.004, top - rr, 0.016], Z + 0.033, C.bark)
  f.cyl(0.0045, 0.0045, 0.3, 6, C.iron, x1 - 0.004, top - rr, -0.24, { rx: Math.PI / 2, gloss: 0.6 })
  f.cyl(0.016, 0.016, 0.014, 12, C.bark, x1 - 0.004, top - rr, Z + 0.033, { rx: Math.PI / 2 })
  st.read('queue', '看', [line, slats, parcels], [0.12, -0.03], 0.12)

  // ── Docker：貨櫃和吊車 ──
  const dk = st.mark('docker'), px = 0.428, pz = -0.135, jy = 0.462
  const crate = (s: Part, hex: string, x: number, y: number, z: number, ry = 0) => s.at(x, y, z, { ry }, (s) => {
    const w = 0.142, h = 0.056, d = 0.058
    s.box(w, h, d, hex, 0, h / 2, 0, { bevel: 0.002 })
    for (let i = 0; i < 11; i++) for (const k of [-1, 1]) s.box(0.0062, h - 0.014, 0.004, hex, -w / 2 + 0.012 + i * 0.0118, h / 2, k * (d / 2 + 0.0004), { bevel: 0, vary: 0.05 })
    for (const i of [-1, 1]) for (const k of [-1, 1]) s.box(0.007, h + 0.002, 0.007, C.cream, i * (w / 2 - 0.002), h / 2, k * (d / 2 - 0.002), { bevel: 0.001 })
    for (const y of [0.003, h - 0.003]) for (const k of [-1, 1]) s.box(w, 0.006, 0.006, C.cream, 0, y, k * (d / 2 - 0.0015), { bevel: 0.001 })
  })
  const stack = st.part({ mark: dk })
  crate(stack, '#3f8fc0', px, 0, pz)
  crate(stack, C.gold, px - 0.006, 0, pz - 0.068, 0.03)
  crate(stack, '#7cc4a0', px + 0.004, 0.058, pz - 0.066, -0.04)
  const hook = st.part({ mark: dk, ao: 0.5 }).put(px, 0, pz)
  hook.solid = false
  crate(hook, C.coral, 0, 0, 0)
  for (const i of [-1, 1]) for (const k of [-1, 1]) hook.tube([[i * 0.062, 0.057, k * 0.024], [0, 0.1, 0]], 0.0013, 4, '#e9d3a8')
  hook.torus(0.006, 0.0022, 10, 5, C.iron, 0, 0.106, 0, { rx: Math.PI / 2, gloss: 1 })
  hook.box(0.012, 0.012, 0.01, C.gold, 0, 0.117, 0, { gloss: 1 })
  // 吊臂
  f.box(0.02, 0.024, 0.33, C.oak, px, jy + 0.03, pz - 0.11, { seg: 0.06 })
  f.tube([[px, jy - 0.05, -0.375], [px, jy + 0.02, pz - 0.07]], 0.008, 5, C.oak)
  f.cyl(0.017, 0.017, 0.009, 12, C.brass, px, jy, pz, { rx: Math.PI / 2, gloss: 1 })
  for (const k of [-1, 1]) f.box(0.01, 0.04, 0.003, C.iron, px, jy + 0.008, pz + k * 0.008, { gloss: 0.5 })
  st.loose.tube([[D[0], D[1] + 0.02, Z + 0.034], [px - 0.014, jy + 0.012, pz]], 0.0017, 4, '#e9d3a8')
  const cable = st.part().put(px, jy, pz)
  cable.solid = cable.cast = false
  cable.cyl(0.0016, 0.0016, 1, 4, '#e9d3a8', 0, -0.5, 0)
  st.read('docker', '看', [stack, hook], [0.37, 0.0], 0.13)

  // ── LLM：黃銅支架裡的水晶 ──
  const lm = st.mark('llm'), lx = -0.47, lz = 0.25, ly = 0.148
  const stand = st.part({ mark: lm }).put(lx, 0, lz)
  stand.lathe([[0, 0], [0.066, 0], [0.066, 0.012], [0.054, 0.018], [0.05, 0.044], [0.06, 0.05], [0.06, 0.058], [0.02, 0.064], [0, 0.064]], 8, [C.oak, C.oak, C.brass, C.navy, C.brass, C.brass, C.brass, C.brass], 0, 0, 0, { gloss: 0.6 })
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; stand.ico(0.0042, 1, i % 2 ? '#b9f5dc' : '#d8c4ff', Math.sin(a) * 0.0505, 0.032, Math.cos(a) * 0.0505, { glow: 1, chan: OWN }) }
  for (const k of [-1, 1]) stand.tube([[k * 0.03, 0.058, 0], [k * 0.07, 0.085, 0], [k * 0.082, 0.12, 0], [k * 0.08, ly, 0]], 0.0045, 6, C.brass, { gloss: 1 })
  stand.lathe([[0, 0], [0.004, 0], [0.02, 0.01], [0.022, 0.014], [0, 0.012]], 8, C.brass, 0, 0.066, 0, { gloss: 1 })
  const ring1 = st.part({ mark: lm, ao: 0 }).put(lx, ly, lz), ring2 = st.part({ mark: lm, ao: 0 }).put(lx, ly, lz)
  ring1.solid = ring2.solid = ring1.cast = ring2.cast = false
  ring1.torus(0.076, 0.0036, 32, 6, C.brass, 0, 0, 0, { rx: Math.PI / 2, gloss: 1 })
  ring2.torus(0.064, 0.003, 28, 6, C.gold, 0, 0, 0, { gloss: 1 })
  for (let i = 0; i < 4; i++) ring2.ico(0.0056, 0, C.coral, Math.cos(i * 1.571) * 0.064, 0, Math.sin(i * 1.571) * 0.064, { gloss: 1 })
  const gem = st.part({ mark: lm, ao: 0 }).put(lx, ly, lz)
  gem.solid = gem.cast = false
  const facets = ['#a98be8', '#c9b2ff', '#8fe3c6', '#b49af0', '#d9ccff', '#7fd6c0']
  const shard = (s: Part, n: number) => { for (let i = 0; i < n; i++) s.lathe([[0, -0.052], [0.026, -0.012], [0.029, 0.014], [0, 0.056]], 1, [facets[i % 6], facets[(i + 2) % 6], facets[(i + 4) % 6]], 0, 0, 0, { glow: 0.72, chan: OWN, vary: 0.12, from: (i / n) * TAU, to: ((i + 1) / n) * TAU }) }
  shard(gem, 6)
  for (const [a, r, k] of [[0.5, 0.026, 0.5], [2.6, 0.028, 0.42], [4.5, 0.024, 0.36]]) gem.at(Math.sin(a) * r, -0.018, Math.cos(a) * r, { rx: Math.cos(a) * 0.55, rz: -Math.sin(a) * 0.55, s: k }, (s) => shard(s, 5))
  st.glow.add(lx, ly, lz, 0.15, '#8a63ff', 0.32, { chan: OWN })
  for (let i = 0; i < 7; i++) st.glow.add(lx, ly - 0.03, lz, 0.0036, i % 2 ? '#b8ffe6' : '#cdb6ff', 0.9, { shape: DOT, move: SPARK, phase: i / 7, sx: 0.05, sy: 0.12, speed: 0.6 })
  f.tube([[lx - 0.04, 0.012, lz - 0.04], [-0.53, 0.01, 0.15], [-0.552, 0.03, 0.09], [-0.553, 0.2, 0.07], [-0.553, 0.52, 0.07]], 0.0055, 6, C.brass, { gloss: 1 })
  st.read('llm', '看', [stand, ring1, ring2, gem], [lx + 0.14, lz - 0.02], 0.13)

  // ── 門和工具牆（左後斜牆）──
  const dw = walls[1], n: P = [Math.sin(dw.ry), 0, Math.cos(dw.ry)]
  const door = doorway(st, [dw.x + n[0] * 0.006, 0, dw.z + n[2] * 0.006], dw.ry, { leaf: C.navy, trim: '#3d7396', frame: C.cream, port: '#cdeefa' })
  st.leave(door.mark, [door.leaf], [dw.x + n[0] * 0.12, dw.z + n[2] * 0.12], 0.12)
  f.at(dw.x, 0.36, dw.z, { ry: dw.ry }, (s) => { s.box(0.25, 0.15, 0.01, C.honey, 0, 0, 0.008); for (const y of [-0.075, 0.075]) s.box(0.262, 0.012, 0.018, C.oak, 0, y, 0.009) })
  const tools = st.part({ mark: st.mark('tools', false), ao: 0.6 }).put(dw.x + n[0] * 0.02, 0.41, dw.z + n[2] * 0.02, dw.ry)
  tools.solid = false
  for (const x of [-0.09, -0.045, 0.004, 0.05, 0.094]) tools.ico(0.004, 0, C.brass, x, 0, 0.002, { gloss: 1 })
  tools.at(-0.09, 0, 0, {}, (t) => { t.box(0.011, 0.08, 0.008, C.coral, 0, -0.05, 0); t.box(0.036, 0.018, 0.014, C.iron, 0, -0.008, 0, { gloss: 0.8 }) })
  tools.at(-0.045, 0, 0, {}, (t) => { t.box(0.009, 0.06, 0.006, C.iron, 0, -0.04, 0, { gloss: 0.8 }); for (const y of [-0.008, -0.074]) for (const k of [-1, 1]) t.box(0.007, 0.018, 0.007, C.iron, k * 0.007, y, 0, { gloss: 0.8, rz: k * -0.3 }) })
  tools.at(0.004, 0, 0, {}, (t) => { t.face('#dfe6ea', [-0.012, -0.084, 0.001], [0.014, -0.084, 0.001], [0.01, -0.026, 0.001], [-0.01, -0.026, 0.001], 1, 1, { gloss: 0.9 }); t.box(0.03, 0.026, 0.008, C.gold, 0, -0.014, 0) })
  tools.at(0.05, 0, 0, {}, (t) => { t.cyl(0.0075, 0.006, 0.034, 7, C.mint, 0, -0.016, 0); t.cyl(0.0022, 0.0022, 0.046, 5, C.iron, 0, -0.055, 0, { gloss: 1 }) })
  tools.at(0.094, 0, 0, {}, (t) => { t.torus(0.017, 0.0035, 14, 5, '#e9d3a8', 0, -0.02, 0, { rx: Math.PI / 2 }); t.torus(0.014, 0.0035, 14, 5, '#dcc08f', 0, -0.022, 0.005, { rx: Math.PI / 2 }) })
  st.play('tools', '敲敲工具牆', [tools], [-0.47, -0.16], 0.06)

  // ── 右後斜牆和左牆的窗 ──
  const ww = walls[3], wn: P = [Math.sin(ww.ry), 0, Math.cos(ww.ry)]
  const panes = [{ at: [ww.x + wn[0] * 0.003, 0.42, ww.z + wn[2] * 0.003] as P, ry: ww.ry, w: 0.17, h: 0.14 }, { at: [-W + 0.003, 0.36, -0.03] as P, ry: Math.PI / 2, w: 0.16, h: 0.15 }]
  for (const p of panes) f.at(p.at[0], p.at[1], p.at[2], { ry: p.ry }, (s) => {
    for (const k of [-1, 1]) { s.box(0.014, p.h + 0.02, 0.022, C.cream, k * (p.w / 2 + 0.004), 0, 0.006); s.box(p.w + 0.03, 0.014, 0.022, C.cream, 0, k * (p.h / 2 + 0.004), 0.006) }
    s.box(0.006, p.h, 0.01, C.cream, 0, 0, 0.005); s.box(p.w, 0.006, 0.01, C.cream, 0, 0.01, 0.005)
    s.box(p.w + 0.05, 0.01, 0.04, C.honey, 0, -p.h / 2 - 0.014, 0.014)
  })
  st.scene.add(glass(panes, /* glsl */ `
    vec3 view(vec2 p, vec2 q) {
      float h = p.y - .2;
      vec3 c = mix(vec3(.92, .97, .92), vec3(.42, .74, .9), smoothstep(0., .42, h));
      float cl = noise(vec2(p.x * 6. - uTime * .06, h * 15.)) * .6 + noise(vec2(p.x * 13. - uTime * .06, h * 30.)) * .4;
      c = mix(c, vec3(1.), smoothstep(.52, .68, cl) * smoothstep(.02, .12, h));
      float a = .04 + .035 * sin(p.x * 7.) , b = -.02 + .03 * sin(p.x * 11. + 2.);
      c = mix(c, vec3(.52, .78, .62), smoothstep(.004, 0., h - a)); c = mix(c, vec3(.38, .67, .5), smoothstep(.004, 0., h - b));
      return c * (.9 + .1 * smoothstep(.09, .0, abs(q.y)));
    }`, st.uTime))

  // ── 煞車桿 ──
  f.at(-0.475, 0, -0.045, {}, (s) => { s.box(0.05, 0.014, 0.07, C.iron, 0, 0.007, 0, { gloss: 0.4 }); for (const k of [-1, 1]) s.box(0.006, 0.034, 0.03, C.iron, k * 0.013, 0.028, 0, { gloss: 0.4 }) })
  const lever = st.part({ mark: st.mark('brake', false), ao: 0.6 }).put(-0.475, 0.03, -0.045)
  lever.solid = false
  lever.box(0.009, 0.12, 0.009, C.brass, 0, 0.056, 0, { gloss: 1 })
  lever.ico(0.0135, 1, C.coral, 0, 0.122, 0, { gloss: 0.5 })
  st.play('brake', '放開煞車', [lever], [-0.4, -0.05], 0.09)

  // ── 右前方的工作台 ──
  const bx = 0.46, bz = 0.14
  f.at(bx, 0, bz, { ry: -0.12 }, (s) => {
    s.box(0.17, 0.014, 0.12, C.honey, 0, 0.075, 0, { bevel: 0.003 })
    for (const i of [-1, 1]) for (const k of [-1, 1]) s.box(0.014, 0.07, 0.014, C.oak, i * 0.07, 0.035, k * 0.046)
    s.box(0.15, 0.008, 0.1, C.oak, 0, 0.022, 0)
    s.print(0.092, 0.06, ART.plan, -0.026, 0.0828, 0.018, { rx: -Math.PI / 2 })
    s.cyl(0.0055, 0.0055, 0.064, 7, '#3f82ad', -0.02, 0.087, -0.022, { rz: Math.PI / 2, ry: 0.1 })
    // 工具箱、小齒輪、馬克杯、檯燈
    s.box(0.052, 0.026, 0.028, C.coral, -0.04, 0.04, 0.01); s.box(0.03, 0.005, 0.006, C.brass, -0.04, 0.057, 0.01, { gloss: 1 })
    s.at(0.045, 0.086, 0.028, { rx: -Math.PI / 2 }, (s) => { s.gear(9, 0.017, 0.007, { rim: C.brass, spoke: C.brass, spokes: 3, gloss: 1 }) })
    s.cyl(0.0095, 0.0085, 0.02, 9, C.cream, 0.066, 0.092, 0.002); s.cyl(0.0078, 0.0078, 0.001, 9, C.bark, 0.066, 0.1023, 0.002)
    s.cyl(0.015, 0.018, 0.006, 10, C.navy, 0.05, 0.085, -0.036); s.tube([[0.05, 0.086, -0.036], [0.064, 0.13, -0.044], [0.03, 0.165, -0.03]], 0.0026, 5, C.brass, { gloss: 1 })
    s.lathe([[0.022, -0.012], [0.008, 0.008], [0, 0.01]], 10, C.navy, 0.026, 0.165, -0.026, { rz: 0.45 }); s.lathe([[0, 0.006], [0.0215, -0.012]], 10, '#ffe2a0', 0.026, 0.165, -0.026, { rz: 0.45, glow: 1.1, chan: LAMP })
  })
  st.glow.add(bx + 0.02, 0.155, bz - 0.02, 0.08, '#ff9d48', 0.3, { chan: LAMP })

  // ── 麻袋上的小老鼠 ──
  sack(0.27, 0.31, 1.1); sack(0.345, 0.335, 0.95); sack(0.325, 0.26, 0.85)
  const mouse = st.part({ mark: st.mark('mouse', false), ao: 0.4 }).put(0.27, 0.07, 0.31, -0.5)
  mouse.solid = false
  mouse.ico(0.0135, 1, '#b7a7b8', 0, 0.011, 0, { sz: 1.35, sy: 0.95 }); mouse.ico(0.0095, 1, '#c7b9c8', 0, 0.019, 0.014, { sz: 1.2 })
  for (const k of [-1, 1]) { mouse.ico(0.0062, 1, '#f1b7ae', k * 0.0075, 0.028, 0.01, { sz: 0.4 }); mouse.ico(0.0016, 0, C.ink, k * 0.005, 0.021, 0.0235) }
  mouse.ico(0.002, 0, C.coral, 0, 0.0175, 0.0265)
  mouse.tube([[0, 0.006, -0.016], [0.008, 0.004, -0.03], [-0.002, 0.006, -0.042], [0.006, 0.012, -0.05]], 0.0015, 4, '#f1b7ae')
  st.play('mouse', '逗逗小老鼠', [mouse], [0.2, 0.27], 0.09)

  // 吊燈
  f.box(W * 1.9, 0.022, 0.022, C.oak, 0, 0.72, 0.11)
  for (const x of [-0.27, 0.2]) {
    f.cyl(0.0014, 0.0014, 0.2, 4, C.ink, x, 0.62, 0.11)
    f.lathe([[0.034, 0], [0.03, 0.01], [0.012, 0.026], [0.006, 0.036], [0, 0.036]], 12, C.navy, x, 0.5, 0.11, { gloss: 0.4 })
    f.lathe([[0, 0.012], [0.032, 0.001]], 12, '#ffe2a0', x, 0.5, 0.11, { glow: 1.1, chan: LAMP })
    f.ico(0.009, 1, '#fff2cc', x, 0.499, 0.11, { glow: 1.2, chan: LAMP })
    st.glow.add(x, 0.495, 0.11, 0.09, '#ff9d48', 0.25, { chan: LAMP })
  }

  // ── 屋外 ──
  garden(f, [[-0.64, 0.3, 'shrub'], [-0.52, 0.5, 'flower'], [-0.36, 0.52, 'tuft', 1.2], [-0.15, 0.55, 'flower'], [0.08, 0.52, 'stone'], [0.2, 0.55, 'tuft'], [0.42, 0.52, 'flower', 1.2], [0.64, 0.26, 'shrub', 0.9], [0.56, 0.48, 'stone', 1.3], [-0.66, 0.05, 'tuft', 1.4], [0.66, 0.02, 'tuft', 1.2]], -0.032)
  for (let i = 0; i < 34; i++) st.glow.add(0.05, 0.3, -0.05, 0.002 + (i % 3) * 0.0008, '#fff0cc', 0.8, { shape: DOT, move: DUST, phase: (i * 0.618) % 1, sx: 0.9, sy: 0.6 })
  for (const [x, y, z, p] of [[0.1, 0.4, -0.34, 0.05], [sx + 0.05, 0.25, sz + 0.08, 0.3], [0.02, 0.12, -0.08, 0.5], [lx + 0.03, 0.19, lz + 0.03, 0.72], [px + 0.05, 0.12, pz + 0.04, 0.88]])
    st.glow.add(x, y, z, 0.034, '#fff6dd', 0.95, { shape: STAR, move: WINK, phase: p })
  st.scene.add(shaft([ww.x - 0.02, 0.44, ww.z + 0.02], [0.02, 0, 0.12], 0.075, 0.13, '#ffe2ad', 0.075, 4))

  // ── 燈光 ──
  st.key('#ffe3b8', 5.2, [-0.75, 1.15, 1.25], [0.03, 0.14, -0.22], 0.44, 3)
  st.fill('#cfeaf5', '#e9b48c', 1.5)
  st.bulb('#ffc27a', 0.08, [bx, 0.17, bz], 0.5)
  const magic = st.bulb('#a58bff', 0.12, [lx + 0.03, ly + 0.02, lz + 0.05], 0.6)
  st.sky(['#5fb3dc', '#97d0e6', '#d3ecea', '#fdf0d8'])
  st.vignette('#2b5876', 0.28)
  st.finish('#7a4f4a')

  const k = (id: string) => st.marks.get(id)!.kick
  const tmp = new THREE.Matrix4(), at = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), axis = new THREE.Vector3(0, 0, 1), up = new THREE.Vector3(0, 1, 0)
  const lay = layers.mesh as THREE.InstancedMesh, sl = slats.mesh as THREE.InstancedMesh, pc = parcels.mesh as THREE.InstancedMesh
  ;[C.navy, '#4fa58a', C.coral, C.gold, C.cream].forEach((h, i) => lay.setColorAt(i, new THREE.Color(h)))
  const straight = x1 - x0, loop = straight * 2 + TAU * rr, span = straight + 0.12
  let drive = 0.4, run = 0, gemTurn = 0
  const pose = (t: number, live: number) => {
    main.mesh.rotation.z = drive
    main.mesh.scale.setScalar(1 + k('python') * Math.sin(t * 14) * 0.035 * live)
    gA.rotation.z = mesh(phA, N.m, drive, N.a)
    const b = mesh(phB, N.m, drive, N.b)
    gB.rotation.z = b
    gC.rotation.z = mesh(phC, N.b, b, N.c)
    mast.mesh.rotation.y = (drive * N.m) / 8
    sails.mesh.rotation.z = drive * 0.5
    // 穀倉：一層一層跳
    const e = k('postgres')
    for (let i = 0; i < 5; i++) {
      const hop = Math.max(0, Math.sin((1 - e) * 13 - i * 0.75)) * 0.03 * e * live * (i / 4 + 0.15)
      lay.setMatrixAt(i, tmp.compose(at.set(sx, 0.046 + i * LH + hop, sz), q.setFromAxisAngle(up, drive * (i % 2 ? 0.25 : -0.25)), sc.setScalar(1)))
    }
    lay.instanceMatrix.needsUpdate = true
    // 履帶：上層、右端半圈、下層、左端半圈
    for (let i = 0; i < 30; i++) {
      let s = (run + (i / 30) * loop) % loop, x = 0, y = 0, a = 0
      if (s < straight) { x = x0 + s; y = top }
      else if ((s -= straight) < Math.PI * rr) { a = -s / rr; x = x1 - Math.sin(a) * rr; y = top - rr + Math.cos(a) * rr }
      else if ((s -= Math.PI * rr) < straight) { x = x1 - s; y = top - rr * 2; a = Math.PI }
      else { a = Math.PI - (s - straight) / rr; x = x0 - Math.sin(a) * rr; y = top - rr + Math.cos(a) * rr }
      sl.setMatrixAt(i, tmp.compose(at.set(x, y, qz), q.setFromAxisAngle(axis, a), sc.setScalar(1)))
    }
    sl.instanceMatrix.needsUpdate = true
    // 包裹：出打包機、過輸送帶、落進推車
    for (let i = 0; i < 6; i++) {
      const s = (run + (i / 6) * span) % span, over = Math.max(0, s - straight - 0.012)
      const hop = k('queue') * Math.abs(Math.sin(t * 11 + i * 1.3)) * 0.016 * live
      at.set(x0 - 0.03 + s + over * 0.1, Math.max(0.022, top + 0.0015 - over * over * 9 + (over ? 0 : hop)), qz)
      sc.setScalar(over > 0.055 ? Math.max(0.001, 1 - (over - 0.055) * 40) : 1)
      pc.setMatrixAt(i, tmp.compose(at, q.setFromAxisAngle(axis, -Math.min(0.9, over * 14)), sc))
    }
    pc.instanceMatrix.needsUpdate = true
    // 吊車：跟著鼓輪上上下下
    const lift = 0.058 + (0.5 - 0.5 * Math.cos(drive * 0.8)) * 0.17 + k('docker') * Math.abs(Math.sin(t * 8)) * 0.03 * live
    hook.mesh.position.y = lift
    hook.mesh.rotation.y = Math.sin(drive * 0.8) * 0.12 + k('docker') * Math.sin(t * 7) * 0.2 * live
    cable.mesh.scale.y = Math.max(0.01, jy - lift - 0.122)
    ring1.mesh.rotation.y = gemTurn
    ring2.mesh.rotation.set(0.5 + gemTurn * 0.7, gemTurn * 0.4, 0.3)
    gem.mesh.rotation.y = -gemTurn * 1.3
    gem.mesh.position.y = ly + Math.sin(t * 1.4) * 0.004
    gem.mesh.scale.setScalar(1 + k('llm') * 0.18 * live)
  }
  pose(0, 0)
  return st.room({
    entry: { x: -0.375, z: -0.13, heading: 0.9 },
    bounds: { minX: -0.52, maxX: 0.52, minZ: -0.4, maxZ: 0.37 },
    blockers: [
      { x: sx, z: sz, r: 0.09 }, { x: lx, z: lz, r: 0.075 }, { x: -0.475, z: -0.045, r: 0.03 }, { x: -0.475, z: -0.09, r: 0.022 },
      ...[-0.11, -0.04, 0.04, 0.12, 0.2, 0.29].map((x) => ({ x, z: qz, r: 0.055 })), { x: 0.39, z: pz - 0.02, r: 0.07 }, { x: 0.47, z: pz - 0.02, r: 0.07 },
      { x: bx - 0.04, z: bz, r: 0.066 }, { x: bx + 0.04, z: bz, r: 0.066 }, { x: 0.27, z: 0.31, r: 0.036 }, { x: 0.345, z: 0.335, r: 0.034 }, { x: 0.325, z: 0.26, r: 0.03 },
      { x: 0.03, z: -0.3, r: 0.13 }, { x: 0.25, z: -0.3, r: 0.12 },
    ],
    frameFor: st.frame({ target: [0, 0.255, -0.03], pitch: 0.21, w: 1.34, h: 0.82 }, { target: [0, 0.42, 0], pitch: 0.27, w: 1.2, h: 1.9 }),
    update(fr: Frame) {
      const dt = st.tick(fr), t = st.time, live = fr.still ? 0 : 1
      const push = k('python') * 2.4 + k('postgres') + k('queue') * 1.6 + k('docker') * 1.4 + k('llm') + k('brake') * 5
      drive += dt * (0.34 + push)
      run += dt * (0.34 + push) * 0.13
      gemTurn += dt * (0.5 + push * 0.4 + k('llm') * 7)
      st.uChan.value[OWN] = (fr.still ? 0.95 : 0.88 + 0.12 * Math.sin(t * 2)) + k('llm') * 0.4
      magic.intensity = 0.12 * (st.uChan.value[OWN] + k('llm'))
      door.swing()
      tools.mesh.rotation.z = Math.sin(t * 21) * 0.05 * k('tools') * live
      tools.mesh.position.y = 0.41 + Math.abs(Math.sin(t * 13)) * 0.012 * k('tools') * live
      lever.mesh.rotation.x = -0.35 + THREE.MathUtils.smoothstep(k('brake'), 0, 0.5) * 0.85
      const hop = k('mouse') * live
      mouse.mesh.position.y = 0.07 + Math.abs(Math.sin(t * 9)) * 0.045 * hop
      mouse.mesh.rotation.y = -0.5 + Math.sin(t * 0.6) * 0.3 + hop * Math.sin(t * 6) * 0.8
      pose(t, live)
    },
  })
}
