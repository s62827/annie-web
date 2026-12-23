// 茶屋：榻榻米、紙門、地爐。後牆整面敞開，外面是有池塘的庭院
import { C, type P, type Sculpt } from './sculpt'
import { island, squircle, wall } from './shell'
import * as V from './vista'
import { lamp, LEAF, ringOf, stones, tree } from './props'
import { LAMP, SOFT, SPARK, OWN } from './stage'
import type { HouseType } from './house'

const WOOD = '#7a5140', DARK = '#5b3b31', PAPER = '#fff1d6'

/** 紙門：木格子，紙透光 */
const shoji = (s: Sculpt, x: number, y: number, z: number, w: number, h: number, ry = 0, glow = 0.62) => s.at(x, y, z, { ry }, (s) => {
  s.box(w, h, 0.004, PAPER, 0, h / 2, 0, { glow, bevel: 0 })
  for (const k of [-1, 1]) { s.box(0.009, h, 0.011, WOOD, k * (w / 2 - 0.004), h / 2, 0, { bevel: 0 }); s.box(w, 0.009, 0.011, WOOD, 0, h / 2 + k * (h / 2 - 0.004), 0, { bevel: 0 }) }
  for (let i = 1; i < 4; i++) s.box(0.0032, h, 0.008, WOOD, (i / 4 - 0.5) * w, h / 2, 0, { bevel: 0 })
  for (let i = 1; i < 6; i++) s.box(w, 0.0032, 0.008, WOOD, 0, (i / 6) * h, 0, { bevel: 0 })
})

export const teahouse: HouseType = {
  ink: (t) => ({ board: ['#fbf0da', '#3a2a28', '#6b5650', t.accent], label: ['#f0cf9c', '#4a2f25', '#c99a62'] }),
  build(k) {
    const { st, f, far, tone } = k, W = 0.55, BZ = -0.4, FZ = 0.38, H = 0.38
    st.shine('#5a4038', '#ffe0b0')
    // 三個季節：楓紅的傍晚、櫻花的清晨、螢火蟲的夏夜
    const leaf = k.of(['#e2583a', '#f08a3c', '#d9432f'], ['#f7b6c4', '#fbd3da', '#f29bb0'], ['#4f9a6e', '#6fb57c', '#3f8260'])
    k.scenery(k.of<V.Vista>(
      { sky: ['#e8946a', '#f7bd85', '#ffe3b4'], far: [V.PEAKS, '#c98a86', 0.02, 0.5], mid: [V.LEAVES, '#c9603f', -0.12, 0.3], near: [V.LEAVES, '#8f4a35', -0.5, 0.34], sun: [-0.62, 0.62, 0.13, '#ffdf9e'], cloud: 0.45, mist: 0.5, snow: 0.3, fall: V.LEAF, fallHex: '#e8643c' },
      { sky: ['#79bce6', '#b9dcf0', '#ffe3e2'], far: [V.PEAKS, '#a7b4cf', 0.02, 0.56], mid: [V.LEAVES, '#f2b3c2', -0.12, 0.28], near: [V.LEAVES, '#d98ba2', -0.5, 0.34], sun: [0.7, 0.72, 0.09, '#fff3e0'], cloud: 0.45, mist: 0.62, snow: 1, fall: V.LEAF, fallHex: '#ffd0dc' },
      { sky: ['#1f2f5c', '#3d5a85', '#8fa7a8'], far: [V.HILLS, '#38557a', 0.05, 0.42], mid: [V.LEAVES, '#2b5a5c', -0.12, 0.3], near: [V.LEAVES, '#1d4445', -0.5, 0.34], sun: [-0.55, 0.78, 0.1, '#fff0c4'], stars: 0.9, mist: 0.35, fall: V.FLIES, fallHex: '#ffe27a' },
    ))

    // ── 庭院 ──
    const moss = k.of('#a9b070', '#a8cf9a', '#5f9a78')
    island(f, (a) => squircle(0.74, 0.92)(a), [[-0.034, 0, moss, 0], [-0.034, 0.5, moss, 0.04], [-0.036, 0.97, moss, 0.03], [-0.055, 1.03, '#8d9a62', 0.02], [-0.1, 1, '#b08a6c', 0.03], [-0.18, 0.9, '#94705e', 0.07], [-0.3, 0.66, C.rock, 0.12], [-0.44, 0.34, C.purple, 0.16]], 0, -0.3)
    far.lathe([[0.27, -0.03], [0.24, -0.026], [0, -0.026]], 22, [C.stone, k.of('#e39a72', '#8fc4dc', '#2f5f80')], -0.02, 0, -0.76, { gloss: 1, glow: 0.35 })
    ringOf(15, 0.262, (x, z, a, i) => far.ico(0.026 + (i % 4) * 0.006, 0, ['#b9a9a6', '#cbbdb6', '#9d8f92'][i % 3], x - 0.02, -0.02, z - 0.76, { sy: 0.7, ry: a, glow: 0.25 }))
    for (const [x, z] of [[-0.1, -0.7], [0.07, -0.74], [0.02, -0.66]]) far.ico(0.03, 0, '#6fae7c', x, -0.022, z, { sy: 0.1, glow: 0.3 })
    // 紅色小橋與石燈籠
    for (let i = 0; i < 9; i++) { const u = i / 8 - 0.5, y = 0.045 - u * u * 0.17; far.box(0.04, 0.007, 0.1, C.rust, 0.13 + u * 0.32, y, -0.86, { glow: 0.3, rz: u * -0.65 }); if (i % 2 === 0) for (const e of [-1, 1]) far.cyl(0.004, 0.004, 0.05, 5, C.coral, 0.13 + u * 0.32, y + 0.026, -0.86 + e * 0.046, { glow: 0.3 }) }
    for (const e of [-1, 1]) far.tube([-0.5, -0.25, 0, 0.25, 0.5].map((u): P => [0.13 + u * 0.32, 0.096 - u * u * 0.17, -0.86 + e * 0.046]), 0.0045, 5, C.coral, { glow: 0.3 })
    far.at(-0.2, -0.03, -0.62, {}, (s) => { s.cyl(0.012, 0.02, 0.05, 6, C.stone, 0, 0.025, 0, { glow: 0.2 }); s.box(0.036, 0.028, 0.036, '#ffd98f', 0, 0.064, 0, { glow: 0.95 }); s.lathe([[0.04, 0.078], [0.012, 0.096], [0, 0.104]], 6, C.stone, 0, 0, 0, { glow: 0.2 }) })
    tree(far, 'round', -0.36, -0.04, -0.98, 1.25, leaf); tree(far, 'round', 0.4, -0.04, -1.04, 1.45, leaf); tree(far, 'round', 0.75, -0.06, -0.6, 1.3, leaf); tree(far, 'round', -0.78, -0.06, -0.5, 1.35, leaf)
    tree(far, 'bamboo', 0.33, -0.04, -0.66, 1, LEAF); tree(far, 'pine', -0.06, -0.04, -1.16, 0.9, ['#4f7f63', '#5f9070'])
    k.drift(leaf, 20, [-0.6, 0.6, -0.03, 0.5, -0.95, -0.44], 0.011, 0.07)
    k.drift(leaf, 9, [-0.75, 0.75, -0.05, 0.75, 0.4, 0.6], 0.011, 0.05)

    // ── 榻榻米 ──
    const mats: [number, number, number, number][] = []
    for (const x of [-0.41, 0.41]) for (const z of [-0.265, -0.005, 0.25]) mats.push([x, z, 0.27, 0.252])
    for (const z of [-0.33, -0.2, -0.07, 0.06, 0.19, 0.31]) for (const x of [-0.137, 0.137]) mats.push([x, z, 0.27, z > 0.3 ? 0.12 : 0.126])
    mats.forEach(([x, z, w, d], i) => {
      const n = Math.max(3, Math.round(d / 0.03))
      for (let j = 0; j < n; j++) { const a = z - d / 2 + (j / n) * d, b = a + d / n; f.face(i % 2 ? '#d3cf95' : '#c9c98d', [x - w / 2, 0, b], [x + w / 2, 0, b], [x + w / 2, 0, a], [x - w / 2, 0, a], 5, 1, { vary: 0.045 }) }
      for (const e of [-1, 1]) f.box(w > d * 1.5 ? w : 0.008, 0.0014, w > d * 1.5 ? 0.008 : d, tone.roof, w > d * 1.5 ? x : x + e * (w / 2 - 0.005), 0.0006, w > d * 1.5 ? z + e * (d / 2 - 0.005) : z, { bevel: 0 })
    })
    f.box(W * 2 + 0.06, 0.03, 0.05, WOOD, 0, -0.014, FZ + 0.018); f.box(W * 2 + 0.14, 0.018, 0.09, C.honey, 0, -0.03, FZ + 0.08)
    stones(f, [[-0.12, FZ + 0.17, 0.05], [0.03, FZ + 0.19, 0.055], [0.19, FZ + 0.17, 0.045]], -0.03, [C.stone, '#c9bbb8'])

    // ── 牆與柱：左段是門，中段全開，右段是掛軸 ──
    const L = -0.29, Q = 0.15
    wall(f, [-W, BZ], [L, BZ], H, tone.wall, tone.wall); wall(f, [Q, BZ], [W, BZ], H, tone.wall, tone.wall)
    wall(f, [-W, FZ], [-W, BZ], H, tone.wall, tone.wall, [[-0.24, 0.05, 0.24, 0.31]]); wall(f, [W, BZ], [W, FZ], H, tone.wall, tone.wall, [[-0.24, 0.05, 0.24, 0.31]])
    for (const e of [-1, 1]) for (let i = 0; i < 3; i++) shoji(f, e * (W + 0.014), 0.05, -0.17 + i * 0.16, 0.16, 0.26, e * -1.5708)
    for (const x of [-W, L, Q, W]) f.box(0.026, H + 0.02, 0.026, WOOD, x * 0.985, H / 2, BZ + 0.008, { seg: 0.06 })
    for (const e of [-1, 1]) f.box(0.03, H + 0.02, 0.03, WOOD, e * W * 0.985, H / 2, FZ, { seg: 0.06 })
    f.box(W * 2, 0.024, 0.03, WOOD, 0, H, BZ + 0.008, { seg: 0.06 }); f.box(W + Q, 0.012, 0.022, DARK, (Q - W) / 2, 0.318, BZ + 0.008, { seg: 0.06 }); f.box(Q - L, 0.012, 0.05, C.honey, (Q + L) / 2, 0.004, BZ - 0.01)
    for (const e of [-1, 1]) { f.box(0.03, 0.024, FZ - BZ, WOOD, e * W * 0.985, H, (FZ + BZ) / 2, { seg: 0.06 }) }
    // 欄間：開口上方的木格
    for (let i = 0; i < 15; i++) f.box(0.004, 0.044, 0.006, WOOD, L + 0.02 + i * ((Q - L - 0.04) / 14), 0.347, BZ + 0.006, { bevel: 0 })
    shoji(f, L + 0.052, 0.01, BZ - 0.012, 0.086, 0.3, 0, 0.5); shoji(f, Q - 0.052, 0.01, BZ - 0.012, 0.086, 0.3, 0, 0.5)

    // ── 屋頂：下層四面坡、中間一圈高窗、上層翹角 ──
    const hip = (w: number, z0: number, z1: number, y: number, tw: number, t0: number, h: number, lift: number) => {
      const A: P = [-w, y + lift, z0], B: P = [w, y + lift, z0], a: P = [-tw, y + h, t0], b: P = [tw, y + h, t0], M: P = [0, y, z0], F: P = [-w, y + lift, z1], G: P = [w, y + lift, z1], c: P = [-tw, y + h, z1], d: P = [tw, y + h, z1], N: P = [0, y + h, t0]
      const up = (p: P): P => [p[0], p[1] + 0.02, p[2]]
      const slab = (p: P, q: P, r: P, s: P, n: number) => { f.face('#96674f', p, q, r, s, n, 4, { vary: 0.05 }); f.face(tone.roof, up(q), up(p), up(s), up(r), n, 4, { vary: 0.07 }); f.face(tone.trim, q, p, up(p), up(q)) }
      slab(A, M, N, a, 6); slab(M, B, b, N, 6); slab(F, A, a, c, 7); slab(B, G, d, b, 7)
      for (const e of [-1, 1]) { f.tube([[e * w, y + lift + 0.024, z0], [e * tw, y + h + 0.024, t0]], 0.011, 5, tone.roof); f.ico(0.014, 0, C.gold, e * w, y + lift + 0.024, z0, { gloss: 1 }); f.tube([[e * w, y + lift + 0.01, z1], [e * tw, y + h + 0.01, z1]], 0.013, 5, tone.trim) }
    }
    hip(0.72, BZ - 0.13, FZ + 0.06, H + 0.01, 0.34, -0.14, 0.15, 0.035)
    for (let i = 0; i < 9; i++) shoji(f, -0.29 + i * 0.0725, H + 0.165, -0.13, 0.066, 0.05, 0, 0.8)
    f.box(0.68, 0.014, 0.02, WOOD, 0, H + 0.222, -0.13)
    hip(0.46, -0.22, FZ, H + 0.225, 0.2, 0.02, 0.15, 0.03)
    f.box(0.44, 0.026, 0.03, DARK, 0, H + 0.4, 0.02)
    for (const x of [-0.27, 0, 0.27]) f.tube([[x * 1.6, H + 0.03, BZ - 0.02], [x, H + 0.155, -0.14]], 0.008, 5, WOOD)
    for (const e of [-1, 1]) { lamp(f, e * 0.4, H - 0.012, 0.16, 1.25, '#ff8464', LAMP, 0.03); st.glow.add(e * 0.4, H - 0.075, 0.16, 0.1, '#ff7a45', 0.34, { chan: LAMP }) }

    // ── 出口與掛軸 ──
    k.door([-0.42, 0, BZ + 0.008], 0, [-0.42, BZ + 0.14], k.of('#ffd9a0', '#ffe9ea', '#9fc2d8'))
    k.board([0.352, 0.24, BZ + 0.012], 0, 0.262, [0.35, -0.2], (s, w, h) => {
      s.box(w + 0.05, h + 0.012, 0.003, tone.accent, 0, 0, 0, { bevel: 0 })
      for (const e of [-1, 1]) { s.cyl(0.008, 0.008, h + 0.05, 8, DARK, e * (w / 2 + 0.026), 0, 0.004); s.ico(0.011, 1, C.gold, e * (w / 2 + 0.026), h / 2 + 0.028, 0.004, { gloss: 1 }); s.ico(0.011, 1, C.gold, e * (w / 2 + 0.026), -h / 2 - 0.028, 0.004, { gloss: 1 }) }
    }, { swing: 0 })
    // 矮櫃
    f.box(0.34, 0.012, 0.09, C.honey, 0.355, 0.068, BZ + 0.05, { bevel: 0.003 })
    for (let i = 0; i < 4; i++) { f.box(0.08, 0.052, 0.076, WOOD, 0.232 + i * 0.082, 0.034, BZ + 0.048); f.cyl(0.004, 0.004, 0.004, 6, C.brass, 0.232 + i * 0.082, 0.036, BZ + 0.088, { rx: 1.57, gloss: 1 }) }
    k.cat([0.25, 0.074, BZ + 0.05], 0.05, [0.25, -0.22], '#fff6ea'); k.screen([0.45, 0.074, BZ + 0.046], -0.1, [0.45, -0.22])
    // 盆景或插花
    f.at(0.355, 0.074, BZ + 0.045, {}, (s) => {
      if (k.turn === 1) { s.lathe([[0, 0], [0.01, 0], [0.014, 0.02], [0.006, 0.034], [0.009, 0.04]], 9, '#5f86a8'); s.tube([[0, 0.036, 0], [0.012, 0.07, 0], [-0.006, 0.1, 0.004]], 0.0018, 4, DARK); for (let i = 0; i < 6; i++) s.ico(0.0065, 0, leaf[i % 3], (i % 2 ? 0.012 : -0.004) + i * 0.001, 0.06 + i * 0.009, 0.004) }
      else { s.box(0.044, 0.012, 0.026, '#4f6f8c', 0, 0.006, 0); s.tube([[0, 0.012, 0], [0.01, 0.024, 0], [-0.004, 0.038, 0], [0.012, 0.05, 0]], 0.0036, 5, C.bark, { end: 0.0018 }); for (const [a, b] of [[-0.014, 0.042], [0.018, 0.054], [0.004, 0.062]]) s.ico(0.013, 1, leaf[0], a, b, 0, { sy: 0.55 }) }
    })

    // ── 繪馬架：每一塊木牌是一種技術 ──
    const rx = -0.42, rz = 0.24
    f.at(rx, 0, rz, { ry: 0.24 }, (s) => {
      for (const e of [-1, 1]) { s.box(0.012, 0.166, 0.012, C.rust, e * 0.138, 0.083, 0); s.box(0.02, 0.012, 0.06, C.rust, e * 0.138, 0.006, 0) }
      for (const y of [0.153, 0.104, 0.055]) s.box(0.28, 0.008, 0.008, C.rust, 0, y, 0)
      for (const e of [-1, 1]) s.box(0.33, 0.008, 0.036, tone.roof, 0, 0.17, e * 0.014, { rx: e * 0.5 })
    })
    k.tech([0, 1, 2, 3, 4, 5].map((i) => { const u = (i % 2 ? 1 : -1) * 0.066, y = 0.149 - Math.floor(i / 2) * 0.049; return { at: [rx + Math.cos(0.24) * u + 0.0022, y, rz - Math.sin(0.24) * u + 0.009] as P, ry: 0.24, stand: [rx + 0.21, rz - 0.03] as const } }), 'sway', (s, tag) => {
      s.box(0.122, 0.038, 0.005, '#d9a86c', 0, -0.025, 0, { bevel: 0.001 }); s.tube([[-0.02, -0.006, 0.002], [0, 0.006, 0], [0.02, -0.006, 0.002]], 0.0011, 4, C.coral); tag(0.118, 0, -0.025, 0.0029)
    })

    // ── 地爐與鐵壺 ──
    const hx = 0.33, hz = 0.11
    f.box(0.17, 0.012, 0.17, DARK, hx, 0.005, hz, { bevel: 0.003 }); f.box(0.136, 0.004, 0.136, '#9c8f8c', hx, 0.0105, hz, { bevel: 0 })
    for (let i = 0; i < 7; i++) f.ico(0.011, 0, i % 2 ? '#3a2a2c' : '#ff7a3a', hx + Math.sin(i * 2.4) * 0.02, 0.016, hz + Math.cos(i * 2.4) * 0.02, i % 2 ? {} : { glow: 0.9, chan: OWN })
    // 五德：三隻腳的鐵架
    f.torus(0.027, 0.0026, 14, 5, C.iron, hx, 0.044, hz, { gloss: 0.5 }); ringOf(3, 0.029, (x, z) => f.cyl(0.0024, 0.0024, 0.04, 5, C.iron, hx + x, 0.026, hz + z, { gloss: 0.5 }))
    const kettle = st.part({ mark: st.mark('kettle', false), ao: 0.5 }).put(hx, 0.087, hz)
    kettle.lathe([[0, -0.042], [0.022, -0.04], [0.034, -0.02], [0.032, 0], [0.014, 0.012], [0, 0.014]], 12, '#3c4658', 0, 0, 0, { gloss: 0.7 })
    kettle.tube([[-0.026, -0.004, 0], [-0.02, 0.026, 0], [0, 0.036, 0], [0.02, 0.026, 0], [0.026, -0.004, 0]], 0.0022, 5, C.iron, { gloss: 0.7 }); kettle.tube([[-0.03, -0.014, 0], [-0.044, -0.004, 0], [-0.048, 0.008, 0]], 0.0044, 6, '#3c4658', { end: 0.003 }); kettle.ico(0.005, 0, C.brass, 0, 0.018, 0, { gloss: 1 })
    k.toy('kettle', '煮一壺茶', [kettle], [hx - 0.13, hz + 0.05], st.marks.get('kettle'))
    for (let i = 0; i < 7; i++) st.glow.add(hx - 0.05, 0.1, hz, 0.013, '#ffe6d0', 0.3, { shape: SOFT, move: SPARK, phase: i / 7, sx: 0.02, sy: 0.12, speed: 0.55, chan: 1 })
    st.glow.add(hx, 0.03, hz, 0.09, '#ff6a30', 0.4, { chan: OWN })

    // ── 矮桌、座墊、茶具 ──
    f.cyl(0.092, 0.092, 0.01, 18, C.oak, 0, 0.044, 0.08, { bevel: 0.003, gloss: 0.3 }); ringOf(4, 0.06, (x, z) => f.box(0.012, 0.04, 0.012, DARK, x, 0.02, z + 0.08), 0.78)
    ringOf(3, 0.135, (x, z, a) => f.box(0.076, 0.014, 0.076, k.pick([tone.accent, tone.roof, C.purple]), x, 0.008, z + 0.08, { bevel: 0.006, ry: a }), 2.1)
    f.at(-0.012, 0.049, 0.07, {}, (s) => { s.ico(0.015, 1, '#8a5a48', 0, 0.012, 0, { sy: 0.8, gloss: 0.4 }); s.tube([[0.012, 0.012, 0], [0.024, 0.02, 0]], 0.003, 5, '#8a5a48'); s.ico(0.003, 0, C.brass, 0, 0.026, 0) })
    for (const [x, z] of [[0.04, 0.055], [-0.05, 0.1], [0.022, 0.12]]) { f.cyl(0.0085, 0.0065, 0.01, 8, '#dfe8e2', x, 0.054, z); f.cyl(0.007, 0.007, 0.001, 8, '#9bbf6a', x, 0.0594, z) }
    // 池裡的錦鯉聽到腳步聲會跳
    const koi = st.part({ mark: st.mark('koi', false), ao: 0 }).put(-0.06, -0.04, -0.68)
    koi.solid = koi.cast = koi.block = false
    koi.ico(0.014, 1, '#fff4ea', 0, 0, 0, { sx: 2.1, sy: 0.8, glow: 0.4 }); koi.ico(0.011, 0, C.coral, 0.01, 0.004, 0, { sx: 1.3, glow: 0.4 }); koi.face(C.coral, [-0.026, 0, 0.001], [-0.048, 0.014, 0.001], [-0.044, 0, 0.001], [-0.048, -0.014, 0.001], 1, 1, { glow: 0.4 }); koi.face(C.coral, [-0.026, 0, -0.001], [-0.048, -0.014, -0.001], [-0.044, 0, -0.001], [-0.048, 0.014, -0.001], 1, 1, { glow: 0.4 })
    k.toy('koi', '拍手叫錦鯉', [koi], [-0.06, -0.3], st.marks.get('koi'))

    st.key(k.of('#ffcf96', '#fff0e4', '#c7d4ff'), k.of(3.6, 3.8, 2.6), [-0.6, 0.95, 1.2], [0.05, 0.08, -0.15], 0.52, 4)
    st.fill(k.of('#ffd9b0', '#dfe9f5', '#8ea4d6'), k.of('#c98a5e', '#c9a88f', '#7a6a6a'), k.of(1.35, 1.6, 1.05))
    st.bulb('#ff9a5c', 0.12, [0.36, 0.26, 0.2], 0.9); st.bulb('#ff7a40', 0.07, [hx, 0.06, hz], 0.45)
    st.vignette('#2a1a1c', 0.4)
    const kick = (id: string) => st.marks.get(id)!.kick
    return {
      entry: { x: -0.42, z: BZ + 0.15, heading: 0.6 }, bounds: { minX: -0.5, maxX: 0.5, minZ: -0.36, maxZ: 0.34 }, shade: '#5a3a3a',
      tall: { target: [0, 0.27, 0], pitch: 0.25, w: 1.22, h: 1.7 },
      update(_, live, t) {
        const b = kick('kettle')
        st.uChan.value[1] = 0.5 + b * 3
        st.uChan.value[OWN] = 0.85 + 0.15 * Math.sin(t * 4.3) + b * 0.4
        kettle.mesh.rotation.z = Math.sin(t * 24) * 0.05 * b * live + Math.sin(t * 0.9) * 0.02
        const j = kick('koi'), u = Math.min(1, (1 - j) * 1.6), on = j > 0 && live ? 1 : 0
        koi.mesh.position.set(-0.12 + u * 0.16, -0.045 + Math.sin(u * Math.PI) * 0.16 * on, -0.68)
        koi.mesh.rotation.z = (0.5 - u) * 2 * on
      },
    }
  },
}
