// 鐘塔：站在鐘面後方，看得到透光的鐘和機芯，兩側長窗外是城市的屋頂
import { C, type P } from './sculpt'
import { boards, island, porthole, squircle, wall, type Hole } from './shell'
import * as V from './vista'
import { books, lamp, stool, table } from './props'
import { LAMP, OWN } from './stage'
import type { HouseType } from './house'

const STONE = ['#d9cdc8', '#cbbdba', '#e6dbd4'], TAU = Math.PI * 2

export const clocktower: HouseType = {
  ink: (t) => ({ board: ['#24384f', '#fff3d6', '#c9d6e4', t.accent], label: ['#fff3d6', '#24384f', '#e3a83f'] }),
  build(k) {
    const { st, f, far, tone } = k, W = 0.5, BZ = -0.42, FZ = 0.4, H = 0.72, CY = 0.445, CR = 0.158
    st.shine('#3a3350', '#ffd79a')
    k.scenery(k.of<V.Vista>(
      { sky: ['#33335f', '#b0668a', '#ffb27a'], far: [V.CITY, '#8a5f8c', -0.02, 0.3], mid: [V.CITY, '#5b4577', -0.26, 0.34], near: [V.CITY, '#3a2f5c', -0.62, 0.36], sun: [-0.7, 0.12, 0.13, '#ffc27a'], cloud: 0.5, mist: 0.35, lit: 1, birds: 2 },
      { sky: ['#101a3c', '#26386f', '#6a6aa0'], far: [V.CITY, '#33406f', -0.02, 0.3], mid: [V.CITY, '#232c56', -0.26, 0.34], near: [V.CITY, '#171d3f', -0.62, 0.36], sun: [0.75, 0.72, 0.1, '#fff1cc'], stars: 1, mist: 0.25, lit: 1.3 },
      { sky: ['#5f7894', '#93a9b8', '#d3dcd8'], far: [V.CITY, '#8497a4', -0.02, 0.3], mid: [V.CITY, '#5f7486', -0.26, 0.34], near: [V.CITY, '#43566a', -0.62, 0.36], cloud: 0.7, mist: 0.7, lit: 0.9, fall: V.RAIN, fallHex: '#e6f0f6' },
    ))
    // ── 腳下是塔身，後面是一片屋頂 ──
    island(f, squircle(0.62, 0.52), [[-0.03, 0, STONE[1], 0], [-0.03, 0.98, STONE[1], 0.01], [-0.07, 1.04, STONE[2], 0.01], [-0.09, 0.98, STONE[0], 0.01], [-0.3, 0.95, STONE[1], 0.02], [-0.55, 0.93, STONE[0], 0.02], [-0.8, 0.92, STONE[1], 0.02]], 0, -0.02, 28)
    const roofs = k.of(['#b5543f', '#8f4458', '#c96a4a', '#5d4a78'], ['#3a4678', '#2f3966', '#47518a', '#29305a'], ['#6f8496', '#8a6f78', '#5f7688', '#7d8f9c'])
    ;[[-0.62, -0.95, 0.3, 0.36], [-0.3, -0.85, 0.26, 0.22], [0.02, -1.05, 0.34, 0.3], [0.34, -0.9, 0.26, 0.26], [0.66, -1.0, 0.32, 0.4], [-0.95, -0.6, 0.3, 0.2], [0.98, -0.62, 0.3, 0.24], [-0.8, -0.1, 0.24, 0.05], [0.84, -0.05, 0.26, 0.08], [-0.86, 0.35, 0.26, -0.06], [0.88, 0.38, 0.26, -0.02]].forEach(([x, z, w, y], i) => far.at(x, 0, z, { ry: (i % 3 - 1) * 0.12 }, (s) => {
      const d = w * 0.9, wallHex = k.of('#a5708c', '#3d4776', '#9aa8ae')
      s.box(w, 0.9, d, wallHex, 0, y - 0.45, 0, { glow: 0.3, bevel: 0 })
      for (const e of [-1, 1]) s.face(roofs[i % 4], ...(e > 0 ? [[-w / 2 - 0.01, y, d / 2 + 0.01], [w / 2 + 0.01, y, d / 2 + 0.01], [w / 2 + 0.01, y + w * 0.36, 0], [-w / 2 - 0.01, y + w * 0.36, 0]] : [[w / 2 + 0.01, y, -d / 2 - 0.01], [-w / 2 - 0.01, y, -d / 2 - 0.01], [-w / 2 - 0.01, y + w * 0.36, 0], [w / 2 + 0.01, y + w * 0.36, 0]]) as [P, P, P, P], 6, 3, { glow: 0.32, vary: 0.08 })
      for (let j = 0; j < 3; j++) s.box(w * 0.14, w * 0.2, 0.004, '#ffcf7a', (j - 1) * w * 0.28, y - w * 0.24, d / 2 + 0.002, { glow: (i + j) % 3 ? 1 : 0.35, bevel: 0 })
      s.box(0.03, 0.09, 0.03, wallHex, w * 0.26, y + w * 0.3, 0, { glow: 0.25 })
    }))

    // ── 地板與石牆：正中圓鐘，兩側長拱窗 ──
    boards(f, BZ, FZ, () => W, ['#a8785c', '#9a6c54', '#b58567', '#8f624d'], 0.06, 0.25)
    f.box(W * 2 + 0.08, 0.03, 0.022, STONE[0], 0, -0.016, FZ + 0.006)
    const win: Hole[] = [[-0.43, 0.26, -0.21, 0.54], [0.21, 0.26, 0.43, 0.54]]
    wall(f, [-W, BZ], [W, BZ], H, tone.wall, tone.wall, [[-CR, CY - CR, CR, CY + CR], ...win])
    f.at(0, 0, BZ, {}, (s) => {
      porthole(s, 0, CY, CR, tone.wall, tone.wall)
      for (const [x0, y0, x1, y1] of win) {
        const w = x1 - x0, cx = (x0 + x1) / 2
        for (const e of [-1, 1]) s.box(0.02, y1 - y0, 0.026, tone.trim, cx + e * (w / 2 + 0.004), (y0 + y1) / 2, 0.004, { seg: 0.07 })
        s.box(w + 0.06, 0.016, 0.05, STONE[2], cx, y0 - 0.008, 0.01); s.box(w + 0.03, 0.022, 0.03, tone.trim, cx, y1 + 0.006, 0.005)
        s.box(0.005, y1 - y0, 0.007, C.ink, cx, (y0 + y1) / 2, -0.012); for (const u of [0.33, 0.66]) s.box(w, 0.005, 0.007, C.ink, cx, y0 + (y1 - y0) * u, -0.012)
      }
    })
    for (const e of [-1, 1]) wall(f, e < 0 ? [-W, FZ] : [W, BZ], e < 0 ? [-W, BZ] : [W, FZ], H, tone.wall, tone.wall, [[-0.17, 0.2, 0.09, 0.5]])
    // 牆角與牆腳的砌石
    for (let i = 0; i < 9; i++) for (const e of [-1, 1]) { f.box(i % 2 ? 0.07 : 0.05, 0.072, 0.03, STONE[i % 3], e * (W - 0.02), 0.04 + i * 0.077, BZ + 0.012, { bevel: 0.005 }); f.box(0.03, 0.072, i % 2 ? 0.07 : 0.05, STONE[(i + 1) % 3], e * (W + 0.004), 0.04 + i * 0.077, FZ - 0.03, { bevel: 0.005 }) }
    for (let i = 0; i < 15; i++) { const x = -W + (i + 0.5) * (W * 2 / 15); if (Math.abs(x + 0.36) > 0.075) f.box(0.064, 0.05, 0.022, STONE[i % 3], x, 0.026, BZ + 0.006, { bevel: 0.005, vary: 0.05 }) }
    f.box(W * 2 + 0.06, 0.03, 0.05, tone.trim, 0, H, BZ + 0.01, { seg: 0.07 })
    // 屋頂四面坡
    for (const [a, b, c2, d] of [[[-W - 0.09, H + 0.01, BZ - 0.09], [W + 0.09, H + 0.01, BZ - 0.09], [0.05, H + 0.46, -0.05], [-0.05, H + 0.46, -0.05]], [[-W - 0.09, H + 0.01, FZ], [-W - 0.09, H + 0.01, BZ - 0.09], [-0.05, H + 0.46, -0.05], [-0.05, H + 0.46, FZ]], [[W + 0.09, H + 0.01, BZ - 0.09], [W + 0.09, H + 0.01, FZ], [0.05, H + 0.46, FZ], [0.05, H + 0.46, -0.05]]] as P[][]) { const up = (p: P): P => [p[0], p[1] + 0.024, p[2]]; f.face('#7a5647', a, b, c2, d, 7, 6, { vary: 0.05 }); f.face(tone.roof, up(b), up(a), up(d), up(c2), 7, 6, { vary: 0.09 }) }
    for (const e of [-1, 1]) f.tube([[e * (W + 0.09), H + 0.02, FZ], [e * 0.05, H + 0.47, FZ]], 0.017, 6, tone.trim)
    f.ico(0.02, 1, C.gold, 0, H + 0.52, 0, { gloss: 1 })

    // ── 鐘面背側：玻璃是透明的，從背後看得到城市 ──
    f.at(0, CY, BZ - 0.012, { rx: Math.PI / 2 }, (s) => { s.torus(CR + 0.004, 0.013, 30, 7, C.brass, 0, 0.014, 0, { gloss: 1 }); s.torus(0.088, 0.0024, 26, 4, C.brass, 0, 0.004, 0, { gloss: 1 }) })
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; f.box(i % 3 ? 0.006 : 0.011, i % 3 ? 0.02 : 0.034, 0.005, '#4a3a4a', Math.sin(a) * 0.126, CY + Math.cos(a) * 0.126, BZ - 0.004, { rz: -a, bevel: 0 }) }
    st.glow.add(0, CY, BZ + 0.03, 0.26, '#ffb45e', 0.2)
    const hands = [0.074, 0.112].map((L, i) => { const p = st.part({ ao: 0 }).put(0, CY, BZ + 0.004 + i * 0.006); p.solid = p.cast = p.block = false; p.box(i ? 0.008 : 0.013, L, 0.004, '#3a2f45', 0, L / 2 - 0.012, 0, { bevel: 0.001 }); p.cyl(0.013 - i * 0.003, 0.013 - i * 0.003, 0.006, 12, C.brass, 0, 0, 0.002, { rx: Math.PI / 2, gloss: 1 }); return p.mesh })

    // ── 機芯：主輪在鐘下方，兩側的小輪一起轉 ──
    const Z = BZ + 0.042, gears = [[0, 0.215, 12, C.gold, C.oak], [-0.107, 0.189, 10, tone.accent, C.honey], [0.107, 0.189, 10, tone.roof, C.honey]].map(([x, y, n, rim, spoke]) => { const g = st.part({ ao: 0.5 }).put(x as number, y as number, Z); g.solid = g.cast = false; g.gear(n as number, (n as number) * 0.005, 0.016, { rim: rim as string, spoke: spoke as string, spokes: 4, gloss: 0.7 }); return g.mesh })
    f.box(0.36, 0.014, 0.03, C.oak, 0, 0.142, BZ + 0.02); for (const x of [-0.107, 0, 0.107]) f.cyl(0.005, 0.005, 0.05, 6, C.iron, x, x ? 0.189 : 0.215, BZ + 0.026, { rx: 1.57, gloss: 0.6 })
    // 鐘擺
    const pend = st.part({ mark: st.mark('pendulum', false), ao: 0.4 }).put(-0.19, 0.63, BZ + 0.07)
    pend.solid = pend.cast = false
    pend.cyl(0.0032, 0.0032, 0.4, 6, C.brass, 0, -0.2, 0, { gloss: 1 }); pend.lathe([[0, -0.006], [0.036, -0.004], [0.036, 0.004], [0, 0.008]], 18, C.gold, 0, -0.4, 0, { rx: 1.57, gloss: 1 }); pend.lathe([[0, 0], [0.018, 0], [0, 0.003]], 12, tone.accent, 0, -0.4, 0.008, { rx: 1.57 })
    f.box(0.05, 0.026, 0.09, C.oak, -0.19, 0.645, BZ + 0.05)
    k.toy('pendulum', '推一下鐘擺', [pend], [-0.18, -0.24], st.marks.get('pendulum'))
    // 重錘
    for (const [x, y] of [[0.19, 0.4], [0.165, 0.33]]) { f.cyl(0.0012, 0.0012, H - y, 3, C.brass, x, (H + y) / 2, BZ + 0.05); f.cyl(0.0105, 0.0105, 0.06, 10, C.gold, x, y - 0.03, BZ + 0.05, { gloss: 1, bevel: 0.002 }) }

    k.door([-0.36, 0, BZ + 0.01], 0, [-0.36, BZ + 0.14], k.of('#ffcf9a', '#93a5dd', '#d8e6ea'))
    // ── 專案看板：黃銅框的立牌 ──
    k.board([-0.315, 0.12, 0.28], 0.24, 0.235, [-0.15, 0.27], (s, w, h) => {
      s.box(w + 0.032, h + 0.032, 0.012, C.brass, 0, 0, -0.005, { gloss: 0.9, bevel: 0.004 }); for (const x of [-1, 1]) for (const y of [-1, 1]) s.ico(0.006, 1, C.gold, x * (w / 2 + 0.008), y * (h / 2 + 0.008), 0.004, { gloss: 1 })
      for (const x of [-1, 1]) s.box(0.014, 0.036, 0.014, C.oak, x * (w / 2 - 0.03), -h / 2 - 0.028, -0.006); s.box(w, 0.01, 0.055, C.oak, 0, -h / 2 - 0.036, -0.006)
    })
    // ── 零件櫃：每格一個小齒輪和名牌 ──
    const cx = 0.338, cz = BZ + 0.052, ry = 0
    f.at(cx, 0, cz, { ry }, (s) => { s.box(0.31, 0.172, 0.05, C.oak, 0, 0.087, -0.006, { bevel: 0.004, seg: 0.07 }); s.box(0.33, 0.012, 0.066, C.honey, 0, 0.178, -0.004); s.box(0.004, 0.16, 0.003, C.honey, 0, 0.09, 0.0205); lamp(s, 0, 0, 0, 0.01, C.gold, LAMP, 0) })
    k.tech([0, 1, 2, 3, 4, 5].map((i) => { const u = (i % 2 ? 1 : -1) * 0.077, y = 0.147 - Math.floor(i / 2) * 0.053; return { at: [cx + Math.cos(ry) * u + Math.sin(ry) * 0.021, y, cz - Math.sin(ry) * u + Math.cos(ry) * 0.021] as P, ry, stand: [cx + u * 0.6, cz + 0.13] as const } }), 'slide', (s, tag, i) => {
      s.box(0.148, 0.046, 0.012, '#c8926a', 0, 0, 0, { bevel: 0.002 }); s.at(-0.056, 0, 0.0085, {}, (s) => s.gear(8, 0.0145, 0.005, { rim: [C.gold, tone.accent, C.brass][i % 3], spoke: C.brass, spokes: 3, gloss: 1 })); tag(0.104, 0.019, 0, 0.0065)
    })
    k.cat([cx - 0.02, 0.184, cz], ry, [cx - 0.05, cz + 0.14], '#3d3a55'); k.screen([cx + 0.09, 0.184, cz], -0.12, [cx + 0.09, cz + 0.14])
    // ── 鐘錶匠的桌子 ──
    table(f, 0.36, 0.27, 0.16, 0.09, 0.066, C.honey, C.bark, -0.15); stool(f, 0.23, 0.31, 0.026, 0.042, tone.accent)
    f.at(0.36, 0.066, 0.27, { ry: -0.15 }, (s) => { books(s, -0.072, -0.03, 0, -0.018, [C.coral, C.navy, C.gold, C.cream]); s.at(0.02, 0.004, 0.012, { rx: -1.57 }, (s) => s.gear(9, 0.018, 0.006, { rim: C.brass, spoke: C.gold, spokes: 3, gloss: 1 })); s.lathe([[0, 0], [0.013, 0], [0.013, 0.012], [0.009, 0.02], [0, 0.022]], 10, C.brass, 0.056, 0, -0.014, { gloss: 1 }); s.cyl(0.0022, 0.0022, 0.06, 5, C.iron, 0.03, 0.003, -0.02, { rz: 1.57, ry: 0.5, gloss: 1 }) })
    for (const x of [-0.27, 0.3]) { lamp(f, x, H - 0.02, 0.06, 1.2, '#ffd08a', LAMP, 0.09); st.glow.add(x, H - 0.145, 0.06, 0.1, '#ff9d48', 0.3, { chan: LAMP }) }
    // 布穀鳥
    f.at(-0.36, 0.215, BZ + 0.004, {}, (s) => s.box(0.05, 0.004, 0.03, C.oak, 0, 0, 0.012))

    st.key(k.of('#ffc48f', '#ffd3a0', '#ffe6cc'), k.of(3.3, 2.7, 3.2), [-0.4, 1.0, 1.3], [0.04, 0.12, -0.2], 0.48, 4)
    st.fill(k.of('#c08ab8', '#6f80c8', '#b8cbd8'), k.of('#d98a6a', '#8a6a7a', '#9a8a84'), k.of(1.25, 1.1, 1.45))
    st.bulb('#ffb870', 0.26, [0, CY - 0.02, BZ + 0.2], 0.9, 1.3); st.bulb('#ffb870', 0.12, [0.05, 0.5, 0.2], 1)
    st.vignette('#171230', 0.45)
    const kick = (id: string) => st.marks.get(id)!.kick
    let turn = 0
    return {
      entry: { x: -0.36, z: BZ + 0.16, heading: 0.6 }, bounds: { minX: -0.45, maxX: 0.45, minZ: -0.36, maxZ: 0.365 }, shade: '#4a3550',
      wide: { target: [0, 0.29, -0.03], pitch: 0.2, w: 1.24, h: 0.86 }, tall: { target: [0, 0.38, 0], pitch: 0.24, w: 1.14, h: 1.9 },
      update(_, live, t, dt) {
        const p = kick('pendulum'), now = Date.now() / 60000 + 480
        turn += dt * (0.4 + p * 5)
        gears[0].rotation.z = turn; gears[1].rotation.z = gears[2].rotation.z = -turn * 1.2 + 0.31
        pend.mesh.rotation.z = Math.sin(t * 2.6) * (0.13 + p * 0.22) * live
        // 台北時間；從背後看，指針是反著走的
        hands[0].rotation.z = (now / 720) * TAU % TAU; hands[1].rotation.z = (now / 60) * TAU % TAU
        st.uChan.value[OWN] = 1
      },
    }
  },
}
