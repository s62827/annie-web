// 鐘亭：紅柱、飛簷、一口大銅鐘，四面都是雪山。每一枚風鈴是一種技術
import { C, type P } from './sculpt'
import { boards, island, ringInlay, squircle } from './shell'
import * as V from './vista'
import { lamp, pot, ringOf, stones, tree } from './props'
import { LAMP, OWN, SOFT, SPARK } from './stage'
import type { HouseType } from './house'

type XZ = [number, number]
const SNOW = '#f4f8ff', DARK = '#4a2f33'

export const bellpavilion: HouseType = {
  ink: (t) => ({ board: ['#f6ecd9', '#33262c', '#62505a', t.accent], label: ['#fff6e2', '#43303a', '#d9a53f'] }),
  build(k) {
    const { st, f, far, tone } = k, red = '#b9463c', H = 0.42
    st.shine('#4a4360', '#ffe6bc')
    k.scenery(k.of<V.Vista>(
      { sky: ['#5f8fc9', '#a9c8e8', '#ffd9d2'], far: [V.PEAKS, '#8fa3cc', 0.06, 0.72], mid: [V.PEAKS, '#a9b8dc', -0.16, 0.5], near: [V.PINES, '#6f8fae', -0.5, 0.3], sun: [-0.85, 0.72, 0.09, '#fff0e0'], snow: 1.15, cloud: 0.5, mist: 0.55, fall: V.SNOW, fallHex: '#ffffff' },
      { sky: ['#3a4a8c', '#a77fb4', '#ffb9a2'], far: [V.PEAKS, '#8a7cb8', 0.06, 0.72], mid: [V.PEAKS, '#a796cc', -0.16, 0.5], near: [V.PINES, '#5f5f94', -0.5, 0.3], sun: [0.75, 0.3, 0.12, '#ffd0a4'], snow: 1.1, cloud: 0.4, mist: 0.5 },
      { sky: ['#3fa3d8', '#9fdcea', '#fff1d6'], far: [V.PEAKS, '#7f9cc4', 0.06, 0.72], mid: [V.HILLS, '#8fc48a', -0.1, 0.3], near: [V.PINES, '#4f9470', -0.5, 0.36], sun: [0.8, 0.8, 0.1, '#fff4d0'], snow: 1.1, cloud: 0.8, mist: 0.4, fall: V.LEAF, fallHex: '#ffc4d2', birds: 4 },
    ))
    // 第三種是春天：只剩山頭有雪，腳下是草地
    const spring = k.turn === 2, ground = spring ? '#a9cf94' : SNOW
    island(f, squircle(0.72, 0.68), [[-0.034, 0, ground, 0], [-0.034, 0.6, ground, 0.05], [-0.036, 0.96, spring ? '#9cc688' : '#eaf1fb', 0.04], [-0.062, 1.03, spring ? '#7fae74' : '#d5e2f2', 0.03], [-0.12, 0.98, '#a9a3b8', 0.05], [-0.22, 0.84, '#8f88a6', 0.09], [-0.34, 0.6, C.purple, 0.13], [-0.46, 0.3, '#75668f', 0.16]], 0, -0.06)
    ;[[-0.5, -0.72, 1.4], [-0.24, -0.86, 1.1], [0.3, -0.84, 1.3], [0.54, -0.7, 1.6], [0.82, -0.3, 1.3], [-0.84, -0.32, 1.3], [-0.8, 0.12, 0.9], [0.84, 0.16, 1.0]].forEach(([x, z, s]) => tree(far, 'pine', x, -0.05, z, s, spring ? ['#4f9a72', '#63ad80'] : ['#4f7f86', '#5f929a'], { snow: spring ? undefined : SNOW }))
    // 一株紅梅，配色隨季節
    far.tube([[-0.02, -0.04, -0.66], [0.01, 0.06, -0.66], [-0.05, 0.16, -0.65], [-0.02, 0.27, -0.66]], 0.013, 6, DARK, { end: 0.005, glow: 0.2 }); far.tube([[-0.04, 0.14, -0.65], [-0.13, 0.2, -0.64], [-0.17, 0.27, -0.64]], 0.007, 5, DARK, { end: 0.003, glow: 0.2 }); far.tube([[-0.0, 0.08, -0.66], [0.09, 0.15, -0.65], [0.12, 0.23, -0.65]], 0.007, 5, DARK, { end: 0.003, glow: 0.2 })
    for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.02 + (i % 5) * 0.016, c = [[-0.02, 0.27], [-0.15, 0.24], [0.11, 0.2]][i % 3]; far.ico(0.0085, 0, k.of('#e2495a', '#ffb0c0', '#ffa3b8'), c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r * 0.7, -0.65 + Math.sin(a * 1.7) * 0.02, { glow: 0.4 }) }

    // ── 八角石台 ──
    const c: XZ[] = [[-0.55, 0.2], [-0.55, -0.16], [-0.31, -0.42], [0.31, -0.42], [0.55, -0.16], [0.55, 0.2]]
    const half = (z: number) => (z < -0.16 ? 0.55 - ((-0.16 - z) / 0.26) * 0.24 : z < 0.2 ? 0.55 : 0.55 - ((z - 0.2) / 0.2) * 0.17)
    boards(f, -0.42, 0.4, half, ['#cfc4cc', '#c2b6c0', '#dad0d6', '#b8acb8'], 0.082, 0.2)
    const edge: XZ[] = [...c, [0.38, 0.4], [-0.38, 0.4]]
    edge.forEach((a, i) => { const b = edge[(i + 1) % 8], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.08); for (let j = 0; j < n; j++) { const u = (j + 0.5) / n, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u; f.box(0.076, 0.034, 0.036, j % 2 ? '#b3a7b6' : '#c4b9c6', x * 1.02, -0.018, z * 1.02, { ry: -Math.atan2(b[1] - a[1], b[0] - a[0]), vary: 0.05 }) } })
    f.at(0, 0.0012, 0.04, {}, (s) => { ringInlay(s, 0.15, 0.158, C.brass, 0, 40, 1); ringInlay(s, 0.176, 0.18, C.brass, 0, 40, 1); for (let i = 0; i < 8; i++) { const a = i * 0.7854; s.face(i % 2 ? red : tone.roof, [Math.sin(a - 0.16) * 0.1, 0, Math.cos(a - 0.16) * 0.1], [Math.sin(a) * 0.144, 0, Math.cos(a) * 0.144], [Math.sin(a + 0.16) * 0.1, 0, Math.cos(a + 0.16) * 0.1], [Math.sin(a) * 0.055, 0, Math.cos(a) * 0.055], 1, 1, { gloss: 0.3 }) } })

    // ── 紅柱、格子欄杆、橫樑 ──
    for (const [x, z] of c) { f.lathe([[0, 0], [0.028, 0], [0.028, 0.012], [0.02, 0.022], [0.016, 0.03], [0.015, H], [0, H]], 10, ['#c4b9c6', '#c4b9c6', '#c4b9c6', C.gold, red, red], x * 0.97, 0, z * 0.97, { gloss: 0.25 }); f.torus(0.0165, 0.003, 10, 5, C.gold, x * 0.97, H - 0.05, z * 0.97, { gloss: 1 }) }
    for (let i = 0; i < 5; i++) {
      const a = c[i], b = c[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.97 - 0.03, ry = Math.atan2(a[1] - b[1], b[0] - a[0])
      f.at(((a[0] + b[0]) / 2) * 0.97, 0, ((a[1] + b[1]) / 2) * 0.97, { ry }, (s) => {
        s.box(len, 0.026, 0.02, red, 0, H - 0.012, 0, { seg: 0.07 }); s.box(len, 0.01, 0.024, C.gold, 0, H - 0.03, 0, { gloss: 0.8, seg: 0.09 })
        for (let j = 0; j < 9; j++) s.box(0.02, 0.012, 0.022, [tone.roof, C.gold, tone.accent][j % 3], (j - 4) * (len / 9.2), H - 0.044, 0)
        if (i === 1) return
        s.box(len, 0.01, 0.014, red, 0, 0.092, 0, { seg: 0.09 }); s.box(len, 0.008, 0.012, red, 0, 0.024, 0)
        const n = Math.round(len / 0.05); for (let j = 0; j <= n; j++) s.box(0.006, 0.07, 0.009, red, (j / n - 0.5) * (len - 0.006), 0.058, 0, { bevel: 0 }); s.box(len, 0.005, 0.009, C.gold, 0, 0.058, 0, { bevel: 0, gloss: 0.6 }); if (!spring) s.box(len * 0.98, 0.007, 0.018, SNOW, 0, 0.1, 0, { glow: 0.12 })
      })
    }
    // ── 飛簷：下層翹角、上層小頂，瓦上積雪 ──
    const eave = (k0: number, y: number, h: number, k1: number, lift: number) => { for (let i = 0; i < 5; i++) {
      const a = c[i], b = c[i + 1], p = (q: XZ, s: number, yy: number): P => [q[0] * s, yy, q[1] * s], m: XZ = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      for (let j = 0; j < 4; j++) {
        const u = j / 4, v = (j + 1) / 4, e = (t: number) => k0 + (k1 - k0) * t, yy = (t: number) => y + h * t ** 1.5, lf = (t: number) => lift * (1 - t) ** 3
        for (const [q, r, l0, l1] of [[a, m, 1, 0], [m, b, 0, 1]] as const) {
          const A = p(q, e(u), yy(u) + lf(u) * l0), B = p(r, e(u), yy(u) + lf(u) * l1), D = p(q, e(v), yy(v) + lf(v) * l0), E = p(r, e(v), yy(v) + lf(v) * l1), up = (w: P): P => [w[0], w[1] + 0.02, w[2]]
          f.face('#a0584c', A, B, E, D, 3, 1, { vary: 0.05 }); f.face(j || spring ? tone.roof : SNOW, up(B), up(A), up(D), up(E), 3, 1, { vary: 0.06 }); if (!j) f.face(C.gold, B, A, up(A), up(B), 3, 1, { gloss: 0.7 })
        }
      }
      if (i) f.tube(Array.from({ length: 5 }, (_, j) => { const t = j / 4; return [a[0] * (k0 + (k1 - k0) * t), y + h * t ** 1.5 + lift * (1 - t) ** 3 + 0.022, a[1] * (k0 + (k1 - k0) * t)] as P }), 0.01, 5, C.gold, { gloss: 0.8 })
    } }
    eave(1.24, H + 0.005, 0.15, 0.5, 0.06); for (const [x, z] of c) f.cyl(0.0085, 0.0085, 0.09, 7, red, x * 0.5, H + 0.2, z * 0.5)
    eave(0.72, H + 0.25, 0.2, 0.03, 0.045); f.lathe([[0.022, H + 0.46], [0.03, H + 0.48], [0.014, H + 0.5], [0.02, H + 0.52], [0, H + 0.56]], 10, C.gold, 0, 0, -0.03, { gloss: 1 })
    for (const e of [-1, 1]) { const p: P[] = [[e * 0.55 * 1.24, H + 0.075, 0.2 * 1.24], [e * 0.55 * 0.9, H + 0.045, 0.2 * 0.9], [e * 0.55 * 0.5, H + 0.155, 0.1]]; f.tube(p, 0.0135, 6, C.gold, { gloss: 0.7 }); f.ico(0.016, 1, C.gold, ...p[0], { gloss: 1 }) }

    // ── 大銅鐘與撞木 ──
    const by = H + 0.02, bz = -0.12
    f.box(0.66, 0.026, 0.03, red, 0, by, bz, { seg: 0.08 }); f.torus(0.014, 0.0045, 12, 6, C.brass, 0, by - 0.026, bz, { rx: 1.57, gloss: 1 })
    const ring = st.mark('bell', false), bell = st.part({ mark: ring, ao: 0.6 }).put(0, by - 0.034, bz)
    bell.solid = bell.block = false
    bell.lathe([[0.066, -0.165], [0.074, -0.168], [0.08, -0.16], [0.072, -0.13], [0.066, -0.08], [0.058, -0.034], [0.038, -0.01], [0.012, 0], [0, 0.002]], 18, ['#c98a34', '#e3a83f', '#e3a83f', '#d99a38', '#e3a83f', '#d99a38', '#e3a83f', '#c98a34'], 0, 0, 0, { gloss: 1, vary: 0.02 }); bell.lathe([[0, -0.03], [0.05, -0.05], [0.066, -0.165]].reverse() as [number, number][], 18, '#5a3a2c', 0, 0, 0); for (const y of [-0.05, -0.1, -0.14]) bell.torus(y === -0.05 ? 0.0625 : y === -0.1 ? 0.0695 : 0.0755, 0.0022, 20, 4, C.gold, 0, y, 0, { gloss: 1 })
    ringOf(8, 0.0645, (x, z) => bell.ico(0.0042, 0, C.gold, x, -0.068, z, { gloss: 1 }))
    const log = st.part({ mark: ring, ao: 0.5 }).put(0.145, by - 0.01, bz + 0.012)
    log.solid = log.block = false
    log.cyl(0.0135, 0.0135, 0.1, 9, C.honey, 0, -0.135, 0, { rz: 1.57 }); for (const x of [-0.032, 0.032]) log.cyl(0.0013, 0.0013, 0.13, 3, '#e9d3a8', x, -0.065, 0); log.torus(0.0142, 0.003, 10, 4, C.coral, -0.038, -0.135, 0, { rz: 1.57 })
    k.toy('bell', '敲鐘', [bell, log], [0.0, 0.06], ring)

    // ── 風鈴：鈴身下面掛著名牌 ──
    k.tech([0, 1, 2, 3, 4, 5].map((i) => { const x = i % 2 ? 0.252 : -0.235, r = Math.floor(i / 2); return { at: [x, 0.362 - r * 0.094, -0.345 + r * 0.012] as P, stand: [x * 0.9, -0.22] as const } }), 'sway', (s, tag, i) => {
      s.cyl(0.0008, 0.0008, i < 2 ? 0.03 : 0.018, 3, C.ink, 0, 0.018, 0); s.lathe([[0.0165, -0.018], [0.0175, -0.016], [0.014, 0.0], [0.006, 0.008], [0, 0.009]], 9, [C.brass, tone.accent, tone.accent, C.gold], 0, 0, 0, { gloss: 0.7 }); s.cyl(0.0007, 0.0007, 0.02, 3, C.ink, 0, -0.024, 0)
      s.box(0.112, 0.036, 0.004, '#e0b06c', 0, -0.05, 0, { bevel: 0.001 }); tag(0.107, 0, -0.05, 0.0024)
    })
    // ── 出口與屏風 ──
    const m: XZ = [(c[1][0] + c[2][0]) / 2 * 0.985, (c[1][1] + c[2][1]) / 2 * 0.985], ry = Math.atan2(c[1][1] - c[2][1], c[2][0] - c[1][0]), nx = Math.sin(ry), nz = Math.cos(ry)
    f.at(m[0], 0, m[1], { ry }, (s) => { for (const e of [-1, 1]) s.box(0.108, 0.2, 0.012, tone.wall, e * 0.128, 0.1, 0, { seg: 0.06 }); s.box(0.36, 0.018, 0.022, red, 0, 0.208, 0) })
    k.door([m[0] + nx * 0.006, 0, m[1] + nz * 0.006], ry, [m[0] + nx * 0.14, m[1] + nz * 0.14], '#eef4ff')
    k.board([-0.335, 0.11, 0.27], 0.22, 0.24, [-0.16, 0.25], (s, w, h) => { s.box(w + 0.024, h + 0.024, 0.01, red, 0, 0, -0.004, { gloss: 0.3, bevel: 0.003 }); for (const x of [-1, 1]) { s.box(0.014, h + 0.05, 0.016, DARK, x * (w / 2 + 0.012), -0.004, -0.004); s.ico(0.008, 1, C.gold, x * (w / 2 + 0.012), h / 2 + 0.026, -0.004, { gloss: 1 }); s.box(0.018, 0.01, 0.06, DARK, x * (w / 2 + 0.012), -h / 2 - 0.026, -0.004) } })
    // ── 供桌、石燈、香爐 ──
    f.box(0.2, 0.012, 0.075, DARK, 0.41, 0.07, 0.08, { ry: -0.7, bevel: 0.003 }); for (const [x, z] of [[-0.085, 0], [0.085, 0]]) f.at(0.41, 0, 0.08, { ry: -0.7 }, (s) => s.box(0.014, 0.066, 0.06, DARK, x, 0.033, z))
    k.cat([0.375, 0.076, 0.125], -0.55, [0.29, 0.16], '#d8574a', C.gold); k.screen([0.45, 0.076, 0.042], -0.6, [0.36, -0.03])
    f.at(0.31, 0, 0.29, {}, (s) => { for (let i = 0; i < 3; i++) s.cyl(0.004, 0.005, 0.024, 6, C.brass, Math.cos(i * 2.1) * 0.022, 0.012, Math.sin(i * 2.1) * 0.022, { gloss: 1 }); s.lathe([[0, 0.02], [0.03, 0.022], [0.036, 0.042], [0.03, 0.05], [0, 0.046]], 12, C.brass, 0, 0, 0, { gloss: 1 }); for (const x of [-0.008, 0, 0.008]) { s.cyl(0.0011, 0.0011, 0.05, 4, C.rust, x, 0.07, 0); s.ico(0.0022, 0, '#ff8a4a', x, 0.096, 0, { glow: 1.2, chan: OWN }) } })
    for (let i = 0; i < 6; i++) st.glow.add(0.31, 0.1, 0.29, 0.012, '#d9d0e6', 0.22, { shape: SOFT, move: SPARK, phase: i / 6, sx: 0.025, sy: 0.17, speed: 0.4 })
    pot(f, 0.49, 0, -0.08, 1.4, '#5f7f9c', k.of(0, 2, 1), C.coral); stones(f, [[-0.5, 0.52, 0.04], [0.2, 0.52, 0.036], [0.5, 0.48, 0.05]], -0.03, spring ? ['#b8adbd', '#cbbfca'] : [SNOW, '#d5dfee'])
    for (const x of [-0.42, 0.42]) { lamp(f, x, H - 0.02, 0.14, 1.35, '#ff6f52', LAMP, 0.03); st.glow.add(x, H - 0.09, 0.14, 0.11, '#ff7a45', 0.34, { chan: LAMP }) }
    const flake = spring ? ['#ffc4d2', '#ffe0e6', '#ff9fb6'] : ['#ffffff', '#eef5ff'], big = spring ? 0.01 : 0.0045
    k.drift(flake, 26, [-0.8, 0.8, -0.05, 0.8, -0.8, -0.46], big, 0.06, spring); k.drift(flake, 14, [-0.85, 0.85, -0.05, 0.8, 0.44, 0.62], big, 0.06, spring)

    st.key(k.of('#ffe9d4', '#ffd0b0', '#fff0cc'), k.of(4, 3.4, 4.8), [-0.55, 1.05, 1.35], [0.03, 0.12, -0.12], 0.5, 4)
    st.fill(k.of('#bcd3f5', '#b39ad8', '#d6efe6'), k.of('#d9a59a', '#c98a8a', '#c9b088'), k.of(1.55, 1.3, 1.7))
    st.bulb('#ff8a5a', 0.12, [-0.38, 0.32, 0.18], 0.8); st.bulb('#ffb070', 0.12, [0.38, 0.3, 0.2], 0.8)
    st.vignette('#24244a', 0.36)
    const kick = () => ring.kick
    return {
      entry: { x: m[0] + nx * 0.15, z: m[1] + nz * 0.15, heading: 0.9 }, bounds: { minX: -0.51, maxX: 0.51, minZ: -0.38, maxZ: 0.365 }, inside: (x, z) => z < 0.39 && Math.abs(x) < half(z) - 0.012, shade: '#4f4468',
      tall: { target: [0, 0.3, 0], pitch: 0.24, w: 1.24, h: 1.8 },
      update(_, live, t) {
        const b = kick()
        bell.mesh.rotation.z = Math.sin(t * 9) * 0.09 * b * live; log.mesh.rotation.z = -Math.sin(Math.min(1, (1 - b) * 5) * Math.PI) * 0.42 * (b ? 1 : 0) * live + Math.sin(t * 0.9) * 0.02
        st.uChan.value[OWN] = 0.8 + 0.2 * Math.sin(t * 2.7)
      },
    }
  },
}
