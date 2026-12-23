// 碼頭倉庫：大門敞開，外面就是港口、吊車和海鷗。每種技術是一箱貨
import { C, type P } from './sculpt'
import { boards, island, porthole, squircle, wall } from './shell'
import * as V from './vista'
import { barrel, books, crate, lamp } from './props'
import { LAMP } from './stage'
import type { HouseType } from './house'

const STEEL = '#5f7488'

export const warehouse: HouseType = {
  ink: (t) => ({ board: ['#fff8ea', '#22384a', '#4f6474', t.accent], label: ['#f7e6cf', '#3a2a22', '#b98464'] }),
  build(k) {
    const { st, f, far, tone } = k, W = 0.58, BZ = -0.42, FZ = 0.4, H = 0.3, TOP = 0.36
    st.shine('#4f6474', '#eef6ff')
    k.scenery(k.of<V.Vista>(
      { sky: ['#4aa3dc', '#9fd6ee', '#f2f7ea'], far: [V.HILLS, '#a9c6cf', 0.02, 0.2], mid: [V.FLAT, '#8fb8c4', -0.06, 0], near: [V.FLAT, '#3f9fc0', -0.02, 0], water: '#2f8fb8', sun: [0.7, 0.85, 0.1, '#fff6d8'], cloud: 0.9, mist: 0.35, birds: 6 },
      { sky: ['#3f6f9f', '#e59a7a', '#ffd3a0'], far: [V.HILLS, '#8f7f9c', 0.02, 0.22], mid: [V.FLAT, '#8f7f9c', -0.06, 0], near: [V.FLAT, '#4f7f9f', -0.02, 0], water: '#3f6f94', sun: [-0.45, 0.1, 0.14, '#ffc98a'], cloud: 0.6, mist: 0.4, birds: 5 },
      { sky: ['#7f97a6', '#aabcc4', '#dbe3e0'], far: [V.HILLS, '#9aacb6', 0.02, 0.22], mid: [V.FLAT, '#8fa3ac', -0.06, 0], near: [V.FLAT, '#6f8f9c', -0.02, 0], water: '#5f8292', cloud: 0.8, mist: 0.85, birds: 4, fall: V.RAIN, fallHex: '#f0f8fa' },
    ))
    // ── 碼頭與海面上的東西 ──
    island(f, squircle(0.74, 0.62), [[-0.03, 0, '#c9bfb4', 0], [-0.03, 0.98, '#c9bfb4', 0.01], [-0.06, 1.0, '#a89c92', 0.01], [-0.075, 1.12, k.of('#7fd0e0', '#7fa9bf', '#8fb0b8'), 0.02], [-0.16, 1.14, k.of('#3f9fc4', '#4f7f9f', '#6f909c'), 0.02], [-0.26, 1.0, k.of('#2f7fa4', '#3f6684', '#587884'), 0.06], [-0.38, 0.62, C.purple, 0.12], [-0.48, 0.26, '#75668f', 0.16]], 0, -0.02)
    const crane = (x: number, z: number, s: number, hex: string) => far.at(x, -0.1, z, { s, ry: 0.15 }, (q) => {
      const g = { glow: 0.3 }
      for (const a of [-0.07, 0.07]) for (const b of [-0.05, 0.05]) q.box(0.014, 0.42, 0.014, hex, a, 0.21, b, g)
      for (const y of [0.14, 0.3, 0.41]) { q.box(0.15, 0.012, 0.012, hex, 0, y, 0.05, g); q.box(0.15, 0.012, 0.012, hex, 0, y, -0.05, g) }
      q.box(0.09, 0.05, 0.08, C.cream, 0.01, 0.45, 0, g); q.box(0.05, 0.02, 0.004, '#8fc4dc', 0.02, 0.455, 0.041, { glow: 0.6 })
      q.box(0.56, 0.018, 0.02, hex, -0.14, 0.5, 0, g); q.box(0.014, 0.12, 0.014, hex, 0.03, 0.55, 0, g)
      q.tube([[0.03, 0.61, 0], [-0.4, 0.51, 0]], 0.003, 4, C.ink, g); q.tube([[0.03, 0.61, 0], [0.13, 0.51, 0]], 0.003, 4, C.ink, g)
      q.cyl(0.0022, 0.0022, 0.16, 4, C.ink, -0.33, 0.42, 0, g); q.box(0.11, 0.05, 0.05, tone.accent, -0.33, 0.32, 0, g)
    })
    crane(-0.1, -1.15, 1.15, C.coral); crane(0.72, -0.9, 1.05, C.gold)
    far.at(0.22, -0.06, -1.0, { ry: -0.25 }, (q) => { // 貨輪
      const g = { glow: 0.3 }
      q.box(0.5, 0.07, 0.12, '#2f4f6c', 0, 0.02, 0, { ...g, bevel: 0.02 }); q.box(0.51, 0.018, 0.125, C.rust, 0, -0.014, 0, g); q.box(0.09, 0.11, 0.09, C.cream, 0.17, 0.1, 0, g); q.box(0.07, 0.016, 0.004, '#2f4f6c', 0.17, 0.13, 0.046, g); q.cyl(0.014, 0.016, 0.05, 8, C.coral, 0.18, 0.18, 0, g)
      for (let i = 0; i < 8; i++) q.box(0.066, 0.034, 0.04, [C.coral, C.gold, C.mint, '#7fb4e6'][(i * 3) % 4], -0.19 + (i % 4) * 0.07, 0.074 + Math.floor(i / 4) * 0.036, 0.01, g)
    })
    far.at(-0.78, -0.07, -0.55, { ry: 0.5 }, (q) => { q.box(0.2, 0.036, 0.08, C.coral, 0, 0.01, 0, { glow: 0.3, bevel: 0.014 }); q.cyl(0.004, 0.004, 0.24, 5, C.oak, 0, 0.14, 0, { glow: 0.3 }); q.face(C.cream, [0.01, 0.04, 0], [0.1, 0.05, 0], [0.012, 0.25, 0], [0.012, 0.25, 0], 1, 1, { glow: 0.5 }); q.face(C.cream, [-0.01, 0.05, 0], [-0.012, 0.21, 0], [-0.08, 0.055, 0], [-0.08, 0.055, 0], 1, 1, { glow: 0.5 }) })
    for (const x of [-0.24, 0.24]) { far.cyl(0.018, 0.02, 0.07, 9, C.oak, x, 0.0, -0.58, { glow: 0.15 }); far.torus(0.019, 0.005, 12, 5, '#e9d3a8', x, 0.012, -0.58, { glow: 0.2 }) }

    // ── 地板與後牆：中間是推開的大門，左邊是出口 ──
    boards(f, BZ, FZ, () => W, ['#b9aca2', '#aea197', '#c6b9ad', '#a4978e'], 0.09, 0.15)
    for (let i = 0; i < 16; i++) f.face(i % 2 ? C.gold : '#3a4452', [-0.24 + i * 0.03, 0.0012, -0.325], [-0.21 + i * 0.03, 0.0012, -0.325], [-0.195 + i * 0.03, 0.0012, -0.355], [-0.225 + i * 0.03, 0.0012, -0.355])
    f.box(W * 2 + 0.08, 0.036, 0.026, '#8f857c', 0, -0.018, FZ + 0.008)
    const arch = (x: number) => H + TOP * Math.sqrt(Math.max(0, 1 - (x / W) ** 2)), D0 = -0.26, D1 = 0.2
    wall(f, [-W, BZ], [W, BZ], H + TOP, tone.wall, tone.wall, [[D0, 0, D1, 0.29], [-0.075, 0.4, 0.075, 0.55]], { top: arch })
    f.at(0, 0, BZ, {}, (s) => {
      porthole(s, 0, 0.475, 0.075, tone.wall, tone.wall); s.at(0, 0.475, 0.003, { rx: 1.5708 }, (s) => s.torus(0.082, 0.01, 22, 6, tone.trim, 0, 0, 0)); s.box(0.15, 0.006, 0.006, tone.trim, 0, 0.475, -0.01); s.box(0.006, 0.15, 0.006, tone.trim, 0, 0.475, -0.01)
      // 滑軌與推到兩旁的門板
      s.box(1.0, 0.014, 0.02, STEEL, -0.03, 0.312, 0.016, { gloss: 0.6 })
      s.at(D1 + 0.012, 0.004, 0.018, {}, (s) => { s.box(0.1, 0.292, 0.012, tone.door, 0.05, 0.146, 0, { seg: 0.06 }); for (const y of [0.02, 0.146, 0.272]) s.box(0.1, 0.016, 0.018, tone.trim, 0.05, y, 0); s.box(0.012, 0.29, 0.018, tone.trim, 0.006, 0.146, 0); s.cyl(0.011, 0.011, 0.012, 10, STEEL, 0.03, 0.305, 0.004, { rx: 1.57, gloss: 0.7 }) })
      for (const [x, h] of [[D0 - 0.012, 0.3], [D1 + 0.004, 0.3]]) s.box(0.024, h, 0.03, tone.trim, x, h / 2, 0.004, { seg: 0.07 }); s.box(D1 - D0 + 0.05, 0.022, 0.03, tone.trim, (D0 + D1) / 2, 0.296, 0.002, { seg: 0.07 })
    })
    for (const e of [-1, 1]) {
      const q = wall(f, e < 0 ? [-W, FZ] : [W, BZ], e < 0 ? [-W, BZ] : [W, FZ], H, tone.accent, tone.accent, [[-0.16, 0.13, 0.12, 0.25]])
      f.at(q.x, 0, q.z, { ry: q.ry }, (s) => { for (let i = 0; i < 17; i++) { const x = -0.4 + i * 0.05; s.box(0.018, x > -0.18 && x < 0.14 ? 0.12 : H, 0.012, tone.accent, x, x > -0.18 && x < 0.14 ? 0.06 : H / 2, 0.004, { bevel: 0.004, vary: 0.08, seg: 0.08 }) } s.box(0.3, 0.012, 0.024, C.cream, -0.02, 0.124, 0.006); s.box(0.3, 0.012, 0.024, C.cream, -0.02, 0.256, 0.006); for (const x of [-0.02, -0.162, 0.122]) s.box(0.01, 0.13, 0.016, C.cream, x, 0.19, 0.004) })
    }
    // ── 拱頂：浪板與鋼肋 ──
    const N = 14, at = (i: number, r: number, z: number): P => { const a = Math.PI * (1 - i / N); return [Math.cos(a) * (W + r), H + Math.sin(a) * (TOP + r), z] }
    for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const z0 = BZ - 0.03 + j * 0.222, z1 = z0 + 0.222; f.face(i % 2 ? '#c9b8a8' : '#bba999', at(i, 0, z1), at(i, 0, z0), at(i + 1, 0, z0), at(i + 1, 0, z1), 1, 1, { vary: 0.04 }); f.face(tone.roof, at(i, 0.028, z0), at(i, 0.028, z1), at(i + 1, 0.028, z1), at(i + 1, 0.028, z0), 1, 1, { vary: 0.09 }) }
    for (const z of [BZ + 0.02, -0.16, 0.12, FZ + 0.045]) f.tube(Array.from({ length: N + 1 }, (_, i) => at(i, z > FZ ? 0.014 : -0.012, z)), z > FZ ? 0.02 : 0.0085, 5, z > FZ ? tone.trim : STEEL, { gloss: 0.3 })
    for (const x of [-0.3, 0.3]) f.box(0.016, 0.016, FZ - BZ, STEEL, x, arch(x) - 0.022, (FZ + BZ) / 2, { gloss: 0.4 })

    k.door([-0.445, 0, BZ + 0.008], 0, [-0.445, BZ + 0.15], '#dff0f4')
    // ── 專案看板：掛在右牆上的船期板 ──
    k.board([0.425, 0.215, BZ + 0.018], 0, 0.236, [0.4, -0.2], (s, w, h) => { s.box(w + 0.026, h + 0.026, 0.01, STEEL, 0, 0, -0.004, { gloss: 0.4, bevel: 0.003 }); s.box(w + 0.05, 0.016, 0.034, tone.accent, 0, h / 2 + 0.022, 0.008); for (const x of [-1, 1]) { s.lathe([[0.014, -0.01], [0.006, 0.004], [0, 0.005]], 9, C.ink, x * 0.06, h / 2 + 0.034, 0.03); s.ico(0.005, 0, '#fff0c0', x * 0.06, h / 2 + 0.024, 0.03, { glow: 1.1 }) } })

    // ── 一箱箱的技術 ──
    const bx = -0.375, bz = 0.22, w = 0.142, h = 0.056
    k.tech(([[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1], [-0.45, 2], [0.42, 2]] as const).map(([u, r], i) => ({ at: [bx + u * (w + 0.008), r * (h + 0.002), bz + (i % 2) * 0.008] as P, ry: ((i * 5) % 3 - 1) * 0.035 + 0.1, stand: [bx + 0.24, bz + 0.03] as const })), 'hop', (s, tag, i) => { crate(s, 0, 0, 0, w, h, 0.09, 0, i % 3 === 1 ? '#c99566' : '#dcae7c', i % 2 ? C.oak : '#a97552'); tag(0.126, 0, h / 2, 0.0495) })
    // ── 吊鉤與貨板 ──
    const hook = st.part({ mark: st.mark('hoist', false), ao: 0.5 }).put(0.1, 0.62, 0.02)
    hook.solid = hook.block = false
    hook.cyl(0.0018, 0.0018, 0.24, 4, C.ink, 0, -0.12, 0); hook.box(0.034, 0.03, 0.022, C.gold, 0, -0.25, 0, { gloss: 0.5 }); hook.tube([[0, -0.264, 0], [0.012, -0.28, 0], [0.008, -0.298, 0], [-0.008, -0.298, 0], [-0.012, -0.286, 0]], 0.0038, 6, STEEL, { gloss: 0.8, end: 0.002 })
    f.box(W * 1.76, 0.022, 0.026, C.gold, 0, 0.625, 0.02, { gloss: 0.3, seg: 0.09 }); f.box(0.06, 0.03, 0.05, STEEL, 0.1, 0.606, 0.02, { gloss: 0.5 })
    k.toy('hoist', '操作吊鉤', [hook], [0.1, 0.12], st.marks.get('hoist'))
    f.at(0.2, 0, 0.0, { ry: 0.3 }, (s) => { for (let i = 0; i < 5; i++) s.box(0.15, 0.006, 0.018, C.honey, 0, 0.0155, -0.05 + i * 0.025); for (const x of [-0.06, 0, 0.06]) s.box(0.014, 0.012, 0.12, C.oak, x, 0.006, 0) }); crate(f, 0.19, 0.019, -0.005, 0.075, 0.06, 0.07, 0.45); barrel(f, 0.262, 0.019, 0.012, 0.9)
    // ── 右前：木桶、纜繩、管理員的桌子 ──
    barrel(f, 0.495, 0, 0.0, 1.25, tone.trim); barrel(f, 0.5, 0, 0.1, 1.15); k.screen([0.5, 0.083, 0.1], -0.4, [0.39, 0.13])
    crate(f, 0.42, 0, 0.27, 0.12, 0.062, 0.08, -0.25, tone.roof, C.cream); k.cat([0.42, 0.062, 0.27], -0.3, [0.29, 0.27], '#e9e2d6')
    for (let i = 0; i < 4; i++) f.torus(0.038 - i * 0.003, 0.0062, 16, 5, i % 2 ? '#e9d3a8' : '#d9bd8a', 0.24, 0.006 + i * 0.0105, 0.325)
    if (k.turn === 1) books(f, -0.03, 0.03, 0, 0.3, [C.coral, C.navy]); else f.at(-0.02, 0, 0.33, { ry: 0.5 }, (s) => { s.box(0.1, 0.007, 0.056, STEEL, 0, 0.022, 0, { gloss: 0.4 }); for (const x of [-0.034, 0.034]) for (const z of [-0.022, 0.022]) s.cyl(0.0095, 0.0095, 0.007, 9, C.ink, x, 0.0095, z, { rx: 1.57 }); s.tube([[-0.05, 0.022, -0.02], [-0.066, 0.09, -0.02], [-0.066, 0.09, 0.02], [-0.05, 0.022, 0.02]], 0.0032, 5, C.gold) })
    // ── 窗台上的海鷗 ──
    const gull = st.part({ mark: st.mark('gull', false), ao: 0.4 }).put(0.0, 0.03, -0.5, 0.4)
    gull.solid = gull.block = false
    gull.ico(0.017, 1, C.cream, 0, 0.022, 0, { sz: 1.5, sy: 0.9 }); gull.ico(0.0112, 1, C.cream, 0, 0.041, 0.016); gull.cyl(0, 0.0036, 0.013, 5, C.gold, 0, 0.0395, 0.03, { rx: 1.57 }); gull.box(0.014, 0.003, 0.02, C.ink, 0, 0.026, -0.03, { rx: 0.2 })
    for (const e of [-1, 1]) { gull.ico(0.0021, 0, C.ink, e * 0.0075, 0.044, 0.0225); gull.box(0.004, 0.016, 0.036, '#c3ccd6', e * 0.015, 0.024, -0.006, { rx: 0.2 }); gull.cyl(0.001, 0.001, 0.012, 4, C.gold, e * 0.005, 0.005, 0) }
    k.toy('gull', '逗逗海鷗', [gull], [0.0, -0.33], st.marks.get('gull')); far.cyl(0.016, 0.019, 0.1, 9, C.oak, 0, -0.02, -0.5, { glow: 0.15 })
    for (const x of [-0.3, 0.3]) { lamp(f, x, arch(x) - 0.03, 0.16, 1.15, '#ffd08a', LAMP, 0.1); st.glow.add(x, arch(x) - 0.165, 0.16, 0.09, '#ff9d48', 0.24, { chan: LAMP }) }

    st.key(k.of('#fff1d6', '#ffcf9c', '#eef3f4'), k.of(4.6, 3.8, 3.6), [-0.5, 1.0, 1.4], [0.05, 0.1, -0.15], 0.5, 4)
    st.fill(k.of('#cfe9f6', '#d9b8c4', '#cfdbe0'), k.of('#c9a88c', '#b98a70', '#a39a92'), k.of(1.6, 1.3, 1.6))
    st.bulb('#ffc88a', 0.1, [0.42, 0.34, -0.25], 0.6); st.bulb('#ffd0a0', 0.07, [-0.3, 0.4, 0.2], 0.8)
    st.vignette('#1a2c3a', 0.35)
    const kick = (id: string) => st.marks.get(id)!.kick
    return {
      entry: { x: -0.445, z: BZ + 0.16, heading: 0.6 }, bounds: { minX: -0.53, maxX: 0.53, minZ: -0.375, maxZ: 0.365 }, shade: '#4a4552',
      update(_, live, t) {
        const h = kick('hoist'), g = kick('gull') * live
        hook.mesh.position.y = 0.62 - Math.sin(Math.min(1, h) * Math.PI) * 0.1 * live; hook.mesh.rotation.z = Math.sin(t * 1.1) * 0.03 + Math.sin(t * 5) * 0.12 * h * live
        gull.mesh.position.y = 0.03 + Math.abs(Math.sin(t * 7)) * 0.07 * g; gull.mesh.rotation.y = 0.4 + Math.sin(t * 0.5) * 0.4 + g * Math.sin(t * 4)
      },
    }
  },
}
