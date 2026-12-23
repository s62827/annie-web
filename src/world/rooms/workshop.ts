// 工坊：鋸齒天窗、熔爐、打鐵聲。大窗外是山谷，火車正開過高架橋
import { C, type P, type Sculpt } from './sculpt'
import { boards, island, squircle, wall } from './shell'
import * as V from './vista'
import { barrel, ringOf, stool, table, tree } from './props'
import { DOT, FIRE, flames, OWN, SPARK } from './stage'
import type { HouseType } from './house'

const BRICK = ['#c97360', '#b8604f', '#d98873', '#a9564a'], STEEL = '#5f7488'

export const workshop: HouseType = {
  ink: () => ({ board: ['#2b6594', '#ffffff', '#d2e8f4', '#f6c25b'], label: ['#fff3d6', '#2a3648', '#c98a34'] }),
  build(k) {
    const { st, f, far, tone } = k, W = 0.56, BZ = -0.42, FZ = 0.4, H = 0.36
    st.shine('#4a3f48', '#ffdca6')
    k.scenery(k.of<V.Vista>(
      { sky: ['#6fa3cf', '#f5bfa0', '#ffe2b0'], far: [V.PEAKS, '#c3a0b4', 0.02, 0.46], mid: [V.HILLS, '#b5b184', -0.1, 0.2], near: [V.HILLS, '#8fa869', -0.34, 0.2], sun: [0.35, 0.22, 0.12, '#ffdf9a'], cloud: 0.6, mist: 0.6, birds: 3 },
      { sky: ['#3f97d8', '#94d2f0', '#e8f6e4'], far: [V.HILLS, '#9cc4b0', 0.02, 0.36], mid: [V.HILLS, '#e9c44a', -0.1, 0.2], near: [V.HILLS, '#d9a832', -0.34, 0.2], sun: [-0.8, 0.95, 0.1, '#fff6d0'], cloud: 0.95, mist: 0.35, birds: 4 },
      { sky: ['#5a5a8f', '#e08a6a', '#ffc58a'], far: [V.PEAKS, '#8f6a8c', 0.02, 0.46], mid: [V.LEAVES, '#c96a3c', -0.12, 0.2], near: [V.HILLS, '#8f5a3c', -0.34, 0.2], sun: [-0.3, 0.14, 0.14, '#ffb56a'], cloud: 0.5, mist: 0.5, fall: V.LEAF, fallHex: '#e8803c' },
    ))
    const grass = k.of('#a3b573', '#d6b844', '#b5764a')
    island(f, squircle(0.72, 0.62), [[-0.032, 0, grass, 0], [-0.032, 0.6, grass, 0.04], [-0.034, 0.97, grass, 0.03], [-0.055, 1.03, k.of('#8a9c5f', '#b99c38', '#96603c'), 0.02], [-0.1, 1, '#b08a70', 0.03], [-0.18, 0.9, '#94705e', 0.07], [-0.3, 0.66, C.rock, 0.12], [-0.44, 0.34, C.purple, 0.16]], 0, -0.02)
    // ── 高架橋與火車 ──
    const g = { glow: 0.32 }, tz = -1.25
    for (let i = 0; i < 11; i++) { const x = -1.5 + i * 0.3; far.box(0.05, 0.6, 0.09, '#d9b8a4', x, -0.24, tz, g); if (i < 10) for (let j = 0; j < 6; j++) { const a = (j / 6) * Math.PI, b = ((j + 1) / 6) * Math.PI, q = (t: number, y: number): P => [x + 0.15 - Math.cos(t) * 0.125, y, tz + 0.045], y = (t: number) => -0.05 + Math.sin(t) * 0.1; far.face('#cfa996', q(a, y(a)), q(b, y(b)), q(b, 0.085), q(a, 0.085), 1, 1, g) } }
    far.box(3.2, 0.026, 0.11, '#e6cbb8', 0, 0.095, tz, { ...g, bevel: 0, seg: 0.4 })
    for (const [x, z, s] of [[-0.66, -0.6, 1.3], [0.7, -0.62, 1.4], [-0.84, -0.1, 1.1], [0.84, 0.0, 1.0]]) k.turn ? tree(far, 'round', x, -0.05, z, s, k.of(['#8fae6a'], ['#8fb85a', '#a6c86a'], ['#e07a3c', '#c95a34', '#f0a04a'])) : tree(far, 'pine', x, -0.05, z, s, ['#6f9468', '#84a878'])
    const mark = st.mark('train', false), train = st.part({ mark, ao: 0 })
    train.solid = train.cast = train.receive = train.block = false
    train.box(0.12, 0.05, 0.06, C.coral, 0.02, 0.04, 0, g); train.cyl(0.024, 0.024, 0.1, 10, '#2f4a63', 0.1, 0.044, 0, { ...g, rz: 1.57 }); train.box(0.05, 0.04, 0.062, C.coral, -0.02, 0.078, 0, g); train.box(0.03, 0.02, 0.064, '#ffe2a0', -0.02, 0.08, 0, { glow: 0.9 }); train.cyl(0.011, 0.008, 0.034, 8, '#2f4a63', 0.13, 0.082, 0, g)
    for (let i = 0; i < 4; i++) { const x = -0.13 - i * 0.145; train.box(0.13, 0.058, 0.058, [C.cream, C.gold, C.mint, C.cream][i], x, 0.048, 0, g); train.box(0.135, 0.01, 0.064, C.navy, x, 0.08, 0, g); for (let j = 0; j < 3; j++) train.box(0.024, 0.02, 0.06, '#ffe2a0', x + (j - 1) * 0.038, 0.054, 0, { glow: 0.85, bevel: 0 }) }
    for (let i = 0; i < 12; i++) train.cyl(0.0095, 0.0095, 0.064, 8, C.ink, 0.12 - i * 0.063, 0.0095, 0, { ...g, rx: 1.57 })

    // ── 地板與磚牆 ──
    boards(f, BZ, FZ, () => W, ['#a99a96', '#9c8d8a', '#b6a8a2', '#8f827f'], 0.075, 0.15)
    f.box(W * 2 + 0.08, 0.034, 0.026, C.oak, 0, -0.018, FZ + 0.008)
    const X0 = -0.335, X1 = 0.035, Y0 = 0.13, Y1 = 0.325
    wall(f, [-W, BZ], [W, BZ], H, BRICK[0], BRICK[0], [[X0, Y0, X1, Y1]])
    for (const e of [-1, 1]) wall(f, e < 0 ? [-W, FZ] : [W, BZ], e < 0 ? [-W, BZ] : [W, FZ], H, BRICK[0], BRICK[0], [[-0.16, 0.14, 0.12, 0.3]])
    const bricks = (s: Sculpt, x0: number, x1: number, skip: (x: number, y: number) => boolean) => { for (let j = 0; j < 11; j++) for (let x = x0 + (j % 2 ? 0.03 : 0.0); x < x1; x += 0.061) { const y = 0.016 + j * 0.032; if (skip(x, y) || s.rand() < 0.42) continue; s.box(0.056, 0.0265, 0.012, BRICK[Math.floor(s.rand() * 4)], x, y, 0.001, { bevel: 0.003, vary: 0.05 }) } }
    f.at(0, 0, BZ, {}, (s) => bricks(s, -W + 0.03, W - 0.02, (x, y) => (x > X0 - 0.045 && x < X1 + 0.045 && y > Y0 - 0.03 && y < Y1 + 0.03) || (Math.abs(x + 0.445) < 0.09 && y < 0.2)))
    for (const e of [-1, 1]) f.at(e * W, 0, -0.01, { ry: -e * 1.5708 }, (s) => bricks(s, -0.38, 0.38, (x, y) => x > -0.21 && x < 0.17 && y > 0.11 && y < 0.33))
    f.at((X0 + X1) / 2, (Y0 + Y1) / 2, BZ, {}, (s) => {
      const w = X1 - X0, h = Y1 - Y0
      for (const e of [-1, 1]) { s.box(0.018, h + 0.03, 0.026, C.cream, e * (w / 2 + 0.005), 0, 0.004, { seg: 0.07 }); s.box(w + 0.03, 0.018, 0.026, C.cream, 0, e * (h / 2 + 0.005), 0.004, { seg: 0.07 }) }
      for (const u of [-0.25, 0, 0.25]) s.box(0.006, h, 0.01, C.cream, u * w, 0, -0.01); for (const u of [-0.17, 0.17]) s.box(w, 0.006, 0.01, C.cream, 0, u * h, -0.01); s.box(w + 0.06, 0.012, 0.05, C.honey, 0, -h / 2 - 0.016, 0.014)
    })
    // ── 鋸齒屋頂：每一齒左側是天窗。只留後半，前面剖開才看得到屋裡 ──
    const T = (W * 2) / 3, CUT = -0.2
    f.box(W * 2 + 0.05, 0.024, 0.04, STEEL, 0, H + 0.004, BZ + 0.006, { gloss: 0.4, seg: 0.09 })
    for (let i = 0; i < 3; i++) {
      const x = -W + T * i, y = H + 0.012, R = 0.155, z0 = BZ - 0.03, z1 = CUT, up = 0.022
      f.face('#8a6250', [x, y + R, z1], [x, y + R, z0], [x + T, y, z0], [x + T, y, z1], 5, 4, { vary: 0.05 }); f.face(tone.roof, [x + T, y + up, z1], [x + T, y + up, z0], [x, y + R + up, z0], [x, y + R + up, z1], 5, 6, { vary: 0.08 })
      f.face(BRICK[1], [x, y, BZ], [x + T, y, BZ], [x, y + R, BZ], [x, y + R, BZ]); f.tube([[x, y + R + 0.008, z1], [x + T, y + 0.008, z1]], 0.0145, 5, tone.trim); f.tube([[x, y, z1], [x, y + R, z1]], 0.012, 5, C.cream)
      for (let j = 0; j <= 2; j++) f.box(0.008, R, 0.008, C.cream, x + 0.002, y + R / 2, BZ + ((CUT - BZ) * j) / 2); for (const v of [0.02, R - 0.01]) f.box(0.012, 0.012, CUT - BZ, C.cream, x + 0.002, y + v, (CUT + BZ) / 2)
      if (i) f.box(0.018, 0.02, CUT - BZ, STEEL, x, H - 0.002, (CUT + BZ) / 2, { gloss: 0.4 })
    }
    for (const e of [-1, 1]) f.box(0.018, 0.02, FZ - BZ, STEEL, e * (W - 0.012), H - 0.002, (FZ + BZ) / 2, { gloss: 0.4, seg: 0.09 })

    k.door([-0.445, 0, BZ + 0.01], 0, [-0.445, BZ + 0.15], k.of('#ffe0b4', '#e4f4e0', '#ffc896'))
    // ── 專案看板：釘在牆上的藍圖 ──
    k.board([0.192, 0.226, BZ + 0.014], 0, 0.246, [0.17, -0.2], (s, w, h) => { s.box(w + 0.026, h + 0.026, 0.008, C.honey, 0, 0, -0.004, { bevel: 0.002 }); for (const x of [-1, 1]) for (const y of [-1, 1]) s.ico(0.0058, 1, C.coral, x * (w / 2 - 0.006), y * (h / 2 - 0.006), 0.007, { gloss: 0.6 }) })

    // ── 熔爐 ──
    const fx = 0.43, fz = BZ + 0.075
    f.at(fx, 0, BZ, {}, (s) => {
      s.box(0.21, 0.024, 0.17, '#8f827f', 0, 0.012, 0.08); for (const e of [-1, 1]) for (let j = 0; j < 4; j++) s.box(0.045, 0.034, 0.13, BRICK[(j + (e > 0 ? 1 : 0)) % 4], e * 0.078, 0.042 + j * 0.035, 0.066, { bevel: 0.005, vary: 0.06 }); s.box(0.12, 0.14, 0.01, '#3a1f22', 0, 0.09, 0.012, { bevel: 0 })
      for (let i = -2; i <= 2; i++) s.box(0.042, 0.04, 0.134, BRICK[(i + 4) % 4], i * 0.04, 0.186 - Math.abs(i) * 0.005, 0.066, { rz: -i * 0.09, bevel: 0.005 }); s.box(0.2, 0.026, 0.14, STEEL, 0, 0.217, 0.066, { gloss: 0.5, bevel: 0.006 })
      s.lathe([[0.075, 0.23], [0.036, 0.29], [0.032, 0.62], [0.044, 0.625], [0.044, 0.65], [0, 0.65]], 12, STEEL, 0, 0, 0.06, { gloss: 0.6 }); for (const y of [0.33, 0.44]) s.torus(0.034, 0.004, 14, 5, C.brass, 0, y, 0.06, { gloss: 1 })
      ringOf(8, 0.028, (x, z, _, i) => s.ico(0.014, 0, i % 2 ? '#ff7a3a' : '#5a2a28', x, 0.034, 0.06 + z, i % 2 ? { glow: 0.95, chan: FIRE } : {}))
    })
    st.scene.add(flames([-0.026, -0.006, 0.014, 0.03].map((x, i) => ({ x: fx + x, y: 0.036, z: fz - 0.012 + (i % 2) * 0.014, r: 0.017, h: [0.062, 0.092, 0.078, 0.056][i] })), st.uTime, st.uHeat)); st.glow.add(fx, 0.08, fz, 0.2, '#ff7a35', 0.5, { chan: FIRE })
    // ── 鐵砧與鐵鎚 ──
    const ax = 0.25, az = -0.06
    f.cyl(0.036, 0.042, 0.05, 9, C.bark, ax, 0.025, az); f.at(ax, 0.05, az, { ry: 0.35 }, (s) => { s.box(0.034, 0.016, 0.03, C.iron, 0, 0.008, 0, { gloss: 0.6 }); s.box(0.076, 0.018, 0.034, C.iron, 0.004, 0.025, 0, { gloss: 0.8, bevel: 0.004 }); s.cyl(0.001, 0.0095, 0.042, 7, C.iron, -0.053, 0.026, 0, { rz: 1.57, gloss: 0.8 }); s.box(0.034, 0.005, 0.01, '#ff9a4a', 0.012, 0.0365, 0, { glow: 0.9, chan: FIRE }) })
    const hammer = st.part({ mark: st.mark('hammer', false), ao: 0.4 }).put(ax + 0.075, 0.1, az + 0.012, 0.35)
    hammer.solid = hammer.cast = false
    hammer.box(0.09, 0.008, 0.008, C.honey, -0.04, 0, 0); hammer.box(0.02, 0.036, 0.02, STEEL, -0.084, -0.004, 0, { gloss: 0.9, bevel: 0.003 })
    k.toy('hammer', '敲打鐵砧', [hammer], [ax - 0.09, az + 0.09], st.marks.get('hammer'))
    for (let i = 0; i < 14; i++) st.glow.add(ax + 0.01, 0.09, az, 0.0034, '#ffc04a', 1.2, { shape: DOT, move: SPARK, phase: i / 14, sx: 0.09, sy: 0.07 + (i % 3) * 0.03, speed: 2 + (i % 4) * 0.4, chan: OWN })

    // ── 控制台：每種技術一個開關和燈號 ──
    const cx = -0.36, cz = 0.225, ry = 0.2
    f.at(cx, 0, cz, { ry }, (s) => {
      s.box(0.35, 0.07, 0.1, tone.roof, 0, 0.035, 0, { bevel: 0.006, seg: 0.07 }); s.box(0.36, 0.105, 0.012, STEEL, 0, 0.108, -0.004, { rx: -0.62, gloss: 0.4, seg: 0.07, bevel: 0.004 }); for (const e of [-1, 1]) s.face(tone.roof, ...(e > 0 ? [[0.172, 0.068, 0.048], [0.172, 0.068, -0.045], [0.172, 0.15, -0.04], [0.172, 0.15, -0.04]] : [[-0.172, 0.068, -0.045], [-0.172, 0.068, 0.048], [-0.172, 0.15, -0.04], [-0.172, 0.15, -0.04]]) as [P, P, P, P]); s.box(0.345, 0.082, 0.008, tone.roof, 0, 0.108, -0.046)
      s.at(0.14, 0.165, -0.03, {}, (s) => { s.cyl(0.004, 0.004, 0.03, 6, C.brass, 0, -0.01, 0, { gloss: 1 }); s.ico(0.011, 1, C.coral, 0, 0.012, 0, { glow: 0.8, chan: OWN }) })
    })
    k.tech([0, 1, 2, 3, 4, 5].map((i) => { const u = ((i % 3) - 1) * 0.112, v = i < 3 ? 0.024 : -0.025, y = 0.112 + v * Math.cos(0.62), z = 0.006 - v * Math.sin(0.62); return { at: [cx + Math.cos(ry) * u + Math.sin(ry) * z, y, cz - Math.sin(ry) * u + Math.cos(ry) * z] as P, ry, stand: [cx + 0.27, cz + 0.02] as const } }), 'hop', (s, tag, i) => s.at(0, 0, 0, { rx: -0.62 }, (s) => {
      s.box(0.107, 0.043, 0.005, '#3a4656', 0, 0, 0.001, { bevel: 0.0015 }); tag(0.1, 0, -0.006, 0.0042); s.ico(0.0048, 1, [C.mint, C.gold, C.coral][i % 3], -0.042, 0.0145, 0.005, { glow: 1.05 }); s.cyl(0.0022, 0.0022, 0.013, 5, C.brass, 0.04, 0.0145, 0.008, { rx: 1.1, gloss: 1 }); s.ico(0.0038, 0, C.coral, 0.04, 0.018, 0.0135)
    }))
    // ── 天軸與皮帶輪 ──
    const shaft = st.part({ ao: 0.4 }).put(0, 0.345, -0.24)
    shaft.solid = shaft.cast = shaft.block = false
    shaft.cyl(0.006, 0.006, 0.86, 7, STEEL, 0.02, 0, 0, { rz: 1.57, gloss: 0.7 })
    for (const [x, r, hex] of [[-0.36, 0.036, C.oak], [-0.09, 0.03, tone.accent], [0.36, 0.04, C.oak]] as const) shaft.at(x, 0, 0, { ry: 1.5708 }, (s) => s.gear(12, r, 0.016, { rim: hex, spoke: C.brass, spokes: 4, gloss: 0.4 }))
    for (const x of [-0.24, 0.24]) f.box(0.014, 0.03, 0.02, C.iron, x, 0.356, -0.24)

    // ── 工作檯、鋼管與油桶 ──
    table(f, 0.42, 0.22, 0.19, 0.11, 0.072, C.honey, C.oak, -0.3); k.screen([0.465, 0.072, 0.195], -0.4, [0.29, 0.24]); k.cat([0.375, 0.072, 0.235], -0.25, [0.28, 0.27], '#8a5a44'); stool(f, 0.26, 0.335, 0.026, 0.044, tone.accent)
    barrel(f, 0.51, 0, -0.05, 1.15, tone.accent); for (let i = 0; i < 5; i++) f.cyl(0.0115, 0.0115, 0.17, 8, i % 2 ? '#8fa6b2' : '#7892a0', -0.485, 0.0125 + (i > 2 ? 0.02 : 0), -0.09 + (i % 3) * 0.024 + (i > 2 ? 0.012 : 0), { rx: 1.57, gloss: 0.6 })
    k.of(() => ringOf(3, 0.02, (x, z, _, i) => f.at(-0.05 + x * 2, 0.004 + i * 0.006, 0.33 + z, { rx: -1.57 }, (s) => s.gear(9, 0.02, 0.007, { rim: C.brass, spoke: C.brass, spokes: 3, gloss: 1 }))), () => { f.box(0.09, 0.034, 0.045, C.coral, -0.05, 0.018, 0.33, { ry: 0.3 }); f.box(0.05, 0.006, 0.008, C.brass, -0.05, 0.043, 0.33, { ry: 0.3, gloss: 1 }) }, () => { for (let i = 0; i < 3; i++) f.cyl(0.02 - i * 0.002, 0.02 - i * 0.002, 0.014, 10, [C.mint, C.gold, C.coral][i], -0.05, 0.007 + i * 0.014, 0.33) })()

    st.key(k.of('#ffdfb0', '#fff2d4', '#ffc08a'), k.of(4, 4.8, 3.6), [-0.55, 1.1, 1.3], [0.05, 0.1, -0.15], 0.5, 4)
    st.fill(k.of('#f0d0c4', '#d3ecf6', '#c99ab0'), k.of('#b98a70', '#c9b070', '#a96a50'), k.of(1.45, 1.6, 1.2))
    const fire = st.bulb('#ff8040', 0.3, [fx - 0.03, 0.12, fz + 0.12], 1.1, 1.4); st.bulb('#ffd9a0', 0.05, [-0.3, 0.3, 0.25], 0.7)
    st.vignette('#2a1a22', 0.38)
    const kick = (id: string) => st.marks.get(id)!.kick
    let go = 0.4, spin = 0
    return {
      entry: { x: -0.445, z: BZ + 0.16, heading: 0.6 }, bounds: { minX: -0.51, maxX: 0.51, minZ: -0.375, maxZ: 0.365 }, shade: '#4a2f3a',
      update(_, live, t, dt) {
        const h = kick('hammer'), flick = 0.9 + 0.08 * Math.sin(t * 8.3) + 0.07 * Math.sin(t * 21.7), hit = Math.abs(Math.sin(t * 6))
        st.uChan.value[FIRE] = flick; fire.intensity = 0.3 * flick
        st.uChan.value[OWN] = h > 0.1 ? 1 : 0.0001
        hammer.mesh.rotation.z = h > 0.05 ? -hit * 0.9 * live : -0.25; hammer.mesh.position.y = 0.1 - (h > 0.05 ? (1 - hit) * 0.012 : 0)
        go = (go + dt * (0.035 + kick('train') * 0.18)) % 1; train.mesh.position.set(-1.7 + go * 3.9, 0.108, tz)
        spin += dt * (0.8 + h * 3); shaft.mesh.rotation.x = spin
      },
    }
  },
}
