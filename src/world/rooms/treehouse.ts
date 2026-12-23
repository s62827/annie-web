// 樹屋：樹幹從屋子中間穿過去，四面看出去都是樹海
import { C, type P } from './sculpt'
import { boards, porthole, wall } from './shell'
import * as V from './vista'
import { crate, lamp, pot, ringOf, stool } from './props'
import { LAMP } from './stage'
import type { HouseType } from './house'

const BARK = '#96694f', DEEP = '#7d5442', ROPE = '#e6cf9e'
type XZ = [number, number]

export const treehouse: HouseType = {
  ink: (t) => ({ board: ['#e9c48f', '#3d2a20', '#5d4334', t.accent], label: ['#f3d6a2', '#4a3024', '#b98a55'] }),
  build(k) {
    const { st, f, far, tone } = k, tx = 0.03, tz = -0.15, H = 0.42
    st.shine('#4a5a3c', '#fff3c4')
    const leaf = k.of(['#6cc08a', '#8bd19a', '#4da878'], ['#f0a24a', '#e2703c', '#f6c25b'], ['#9cc77a', '#bcd98c', '#6fab6c'])
    k.scenery(k.of<V.Vista>(
      { sky: ['#3b9de2', '#86ccf2', '#dcf4ea'], far: [V.PEAKS, '#93c6c0', 0.0, 0.42], mid: [V.LEAVES, '#6fc08a', -0.2, 0.3], near: [V.LEAVES, '#4aa070', -0.6, 0.4], sun: [0.95, 0.98, 0.1, '#fff6d0'], cloud: 0.95, mist: 0.4, birds: 5 },
      { sky: ['#5aa9dc', '#b5dcea', '#fff0cc'], far: [V.HILLS, '#d9a878', 0.0, 0.36], mid: [V.LEAVES, '#e99c48', -0.2, 0.3], near: [V.LEAVES, '#c8643a', -0.6, 0.4], sun: [-0.9, 0.7, 0.1, '#ffe9b0'], cloud: 0.6, mist: 0.45, birds: 3, fall: V.LEAF, fallHex: '#ee8a3e' },
      { sky: ['#5f9fc4', '#f0d9a8', '#ffe8b8'], far: [V.PEAKS, '#c9b48c', 0.0, 0.42], mid: [V.LEAVES, '#a5c078', -0.2, 0.3], near: [V.LEAVES, '#6d9a62', -0.6, 0.4], sun: [-0.75, 0.42, 0.13, '#ffe3a0'], cloud: 0.4, mist: 0.85, birds: 4 },
    ))

    // ── 平台：八角形，架在樹幹上 ──
    const c: XZ[] = [[-0.56, 0.24], [-0.52, -0.2], [-0.29, -0.47], [0.29, -0.47], [0.52, -0.2], [0.56, 0.24]]
    const half = (z: number) => (z < -0.2 ? 0.52 - ((-0.2 - z) / 0.27) * 0.23 : z < 0.24 ? 0.52 + ((z + 0.2) / 0.44) * 0.04 : 0.56 - ((z - 0.24) / 0.18) * 0.12)
    boards(f, -0.47, 0.42, half, ['#d6a676', '#c8925f', '#e0b586', '#cd9c6c'], 0.05)
    const rim: XZ[] = [...c, [0.44, 0.42], [-0.44, 0.42]]
    rim.forEach((a, i) => { const b = rim[(i + 1) % 8]; f.tube([[a[0], -0.014, a[1]], [b[0], -0.014, b[1]]], 0.0165, 6, i % 2 ? BARK : DEEP) })
    // 樹幹往下、往上，枝條撐住平台
    f.lathe([[0.2, -0.7], [0.14, -0.42], [0.105, -0.12], [0.092, 0.0], [0.082, 0.2], [0.076, 0.42], [0.066, 0.66], [0.05, 0.86]], 9, [DEEP, BARK, DEEP, BARK, '#a1735a', BARK, DEEP], tx, 0, tz, { vary: 0.08 })
    ringOf(7, 0.09, (x, z, a) => f.tube([[tx + x * 1.05, 0.0, tz + z * 1.05], [tx + x * 0.93, 0.2, tz + z * 0.93], [tx + x * 0.8, 0.5, tz + z * 0.8]], 0.012, 4, a % 2 > 1 ? '#a1735a' : DEEP, { end: 0.004 }))
    ringOf(6, 0.09, (x, z) => { far.tube([[tx + x, -0.34, tz + z], [tx + x * 3.2, -0.14, tz + z * 3], [tx + x * 5, -0.03, tz + z * 4]], 0.022, 6, BARK, { end: 0.012, glow: 0.2 }) })
    f.tube([[tx, 0.5, tz], [0.2, 0.62, -0.24], [0.42, 0.78, -0.2]], 0.026, 6, BARK, { end: 0.012 }); f.tube([[tx, 0.56, tz], [-0.16, 0.68, -0.2], [-0.4, 0.86, -0.1]], 0.024, 6, BARK, { end: 0.012 })
    // 樹冠：腳下和頭頂
    const puff = (x: number, y: number, z: number, r: number, i: number) => far.ico(r, 1, leaf[i % 3], x, y, z, { sy: 0.8, glow: 0.34, vary: 0.06, ry: i })
    ;[[-0.62, -0.26, 0.1, 0.17], [0.66, -0.24, 0.0, 0.18], [-0.4, -0.32, 0.42, 0.16], [0.38, -0.33, 0.44, 0.17], [0, -0.4, 0.5, 0.17], [-0.7, -0.14, -0.4, 0.2], [0.74, -0.12, -0.45, 0.2], [-0.3, -0.12, -0.75, 0.2], [0.08, -0.16, -0.82, 0.21], [0.42, -0.1, -0.78, 0.2], [-0.66, 0.0, -0.8, 0.19], [0.78, 0.04, -0.85, 0.18], [0.16, -0.5, 0.2, 0.2], [-0.2, -0.5, 0.2, 0.2]].forEach(([x, y, z, r], i) => puff(x, y, z, r, i))
    ;[[0.44, 0.9, -0.24, 0.16], [0.24, 1.0, -0.2, 0.17], [-0.42, 0.94, -0.16, 0.16], [-0.2, 1.04, -0.16, 0.18], [0.02, 1.1, -0.2, 0.19], [0.6, 0.78, -0.3, 0.12], [-0.6, 0.82, -0.26, 0.13]].forEach(([x, y, z, r], i) => puff(x, y, z, r, i + 1))
    for (let i = 0; i < 5; i++) f.ico(0.034 + (i % 3) * 0.01, 1, leaf[i % 3], -0.44 + i * 0.22, -0.05 - (i % 2) * 0.02, 0.46, { sy: 0.8 })
    k.drift(leaf, 12, [-0.7, 0.7, -0.1, 0.7, -0.7, 0.55], 0.01, 0.05)

    // ── 牆：左後是木板牆和門，右後有大圓窗，中間和兩側敞開 ──
    const plank = (a: XZ, b: XZ, top: number, skip: (x: number, y: number) => boolean) => {
      const w = wall(f, a, b, top, tone.wall, tone.wall, k0)
      f.at(w.x, 0, w.z, { ry: w.ry }, (s) => { const n = Math.round(w.len / 0.045); for (let i = 0; i < n; i++) { const x = -w.len / 2 + (i + 0.5) * (w.len / n); if (!skip(x, 0)) s.box(w.len / n - 0.002, top, 0.008, i % 2 ? '#d9aa78' : '#cb9763', x, top / 2, 0.003, { vary: 0.07, bevel: 0.002, seg: 0.07 }) } })
      return w
    }
    let k0: [number, number, number, number][] = []
    const wl = plank(c[1], c[2], H - 0.02, (x) => Math.abs(x + 0.02) < 0.07)
    f.at(wl.x, 0, wl.z, { ry: wl.ry }, (s) => { for (let i = 0; i < 3; i++) s.box(0.046, H - 0.21, 0.008, i % 2 ? '#d9aa78' : '#cb9763', -0.066 + i * 0.046, 0.19 + (H - 0.21) / 2, 0.003, { vary: 0.07, bevel: 0.002 }) })
    const R = 0.118
    k0 = [[-R, 0.232 - R, R, 0.232 + R]]
    const wr = plank(c[3], c[4], H - 0.02, (x) => Math.abs(x) < R)
    f.at(wr.x, 0, wr.z, { ry: wr.ry }, (s) => {
      porthole(s, 0, 0.232, R, '#d9aa78', tone.wall)
      s.at(0, 0.232, 0.004, { rx: Math.PI / 2 }, (s) => s.torus(R + 0.006, 0.011, 26, 6, tone.accent, 0, 0, 0, { gloss: 0.3 }))
      s.box(0.006, R * 2, 0.008, C.cream, 0, 0.232, -0.012); s.box(R * 2, 0.006, 0.008, C.cream, 0, 0.232, -0.012)
      s.box(0.2, 0.011, 0.04, C.honey, 0, 0.232 - R - 0.018, 0.016); pot(s, -0.06, 0.232 - R - 0.012, 0.02, 0.62, tone.roof, 2, tone.accent); pot(s, 0.055, 0.232 - R - 0.012, 0.02, 0.55, C.cream, 4)
    })
    // 欄杆：柱子加交叉的繩網
    const rail = (a: XZ, b: XZ) => {
      const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.09), at = (u: number, y: number): P => [a[0] + (b[0] - a[0]) * u, y, a[1] + (b[1] - a[1]) * u]
      for (let i = 0; i <= n; i++) f.cyl(0.0055, 0.0065, 0.1, 6, BARK, ...at(i / n, 0.05))
      f.tube([at(0, 0.1), at(1, 0.1)], 0.0075, 6, C.honey)
      for (let i = 0; i < n; i++) { f.tube([at(i / n, 0.012), at((i + 1) / n, 0.088)], 0.0018, 4, ROPE); f.tube([at((i + 1) / n, 0.012), at(i / n, 0.088)], 0.0018, 4, ROPE) }
    }
    rail(c[2], c[3]); rail(c[4], c[5]); rail(c[1], c[0])
    for (const [x, z] of c) f.tube([[x * 0.985, 0, z * 0.985], [x * 0.975, H + 0.01, z * 0.975]], 0.013, 6, DEEP)

    // ── 屋頂：繞著樹幹收上去的木瓦 ──
    const top: P = [tx, 0.76, tz - 0.02], e = c.map(([x, z]): P => [x * 1.17, H - 0.012, z * 1.17])
    const mix = (a: P, b: P, u: number, y = 0): P => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + y, a[2] + (b[2] - a[2]) * u]
    for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) {
      const u = j / 7.6, v = (j + 1) / 7.6, a = e[i], b = e[i + 1]
      f.face(j % 2 ? '#a8744f' : '#9b6947', mix(a, top, u), mix(b, top, u), mix(b, top, v), mix(a, top, v), 4, 1, { vary: 0.06 })
      f.face(tone.roof, mix(b, top, u, 0.02), mix(a, top, u, 0.02), mix(a, top, v, 0.034), mix(b, top, v, 0.034), 4, 1, { vary: 0.1 })
    }
    e.forEach((p, i) => { f.tube([mix(p, top, 0, 0.008), mix(p, top, 0.86, 0.02)], i % 5 ? 0.0095 : 0.016, 5, i % 5 ? DEEP : tone.trim); if (i < 5) f.tube([mix(p, p, 0, 0.004), mix(e[i + 1], p, 0, 0.004)], 0.012, 5, tone.trim) })
    // 沿著後簷的一串燈
    const wire: P[] = Array.from({ length: 17 }, (_, i) => [-0.29 + i * 0.03625, H - 0.004 - Math.abs(Math.sin((i / 16) * Math.PI * 4)) * 0.024, -0.45])
    st.loose.tube(wire, 0.0011, 3, C.ink)
    for (let i = 1; i < 16; i += 2) { st.loose.ico(0.0062, 0, k.pick(['#ffd27a', '#ffb39a', '#fff0b8']), wire[i][0], wire[i][1] - 0.008, wire[i][2], { glow: 1.05, chan: LAMP, sy: 1.3 }); st.glow.add(wire[i][0], wire[i][1] - 0.008, wire[i][2], 0.03, '#ff9d58', 0.3, { chan: LAMP }) }

    // ── 出口、吊著的看板 ──
    const n: XZ = [Math.sin(wl.ry), Math.cos(wl.ry)], q = -0.02
    k.door([wl.x + Math.cos(wl.ry) * q + n[0] * 0.008, 0, wl.z - Math.sin(wl.ry) * q + n[1] * 0.008], wl.ry, [wl.x + n[0] * 0.14, wl.z + n[1] * 0.14], '#e6f6d8')
    k.board([-0.208, 0.262, -0.4], 0.06, 0.212, [-0.2, -0.27], (s, w, h) => {
      for (let i = 0; i < 4; i++) s.box(w + 0.03, (h + 0.028) / 4 - 0.001, 0.01, i % 2 ? '#b98254' : '#a97248', 0, (i - 1.5) * ((h + 0.028) / 4), -0.004, { vary: 0.07 })
      for (const x of [-1, 1]) { s.tube([[x * (w / 2 - 0.01), h / 2 + 0.012, 0], [x * (w / 2 - 0.02), h / 2 + 0.075, 0]], 0.0028, 5, ROPE); s.ico(0.0045, 0, C.brass, x * (w / 2 + 0.006), h / 2 + 0.004, 0.003, { gloss: 1 }) }
      s.ico(0.017, 0, leaf[0], -w / 2 - 0.004, h / 2 + 0.01, 0.006, { sz: 0.4 }); s.ico(0.013, 0, leaf[1], -w / 2 + 0.014, h / 2 + 0.016, 0.006, { sz: 0.4 })
    }, { swing: 0.14 })
    f.tube([[-0.36, H - 0.03, -0.4], [-0.04, H - 0.02, -0.4]], 0.009, 6, DEEP)

    // ── 釘在樹幹上的路標：每一塊是一種技術 ──
    k.tech([0, 1, 2, 3, 4, 5].map((i) => ({ at: [tx + (i % 2 ? 0.024 : -0.018), 0.375 - (i + Math.max(0, 4 - k.names.length) * 0.7) * 0.052, tz + 0.098] as P, ry: 0, stand: [tx + (i % 2 ? 0.05 : -0.05), 0.02] as const })), 'sway', (s, tag, i) => {
      const d = i % 2 ? 1 : -1, y = 0.0205, a = (i * 7) % 3 * 0.02 - 0.02
      s.at(0, 0, 0, { rz: a }, (s) => {
        s.box(0.146, y * 2, 0.008, '#d9a56a', 0, 0, 0, { bevel: 0.0015 })
        for (const z of [0.004, -0.004]) { const t: P[] = [[d * 0.073, -y - 0.006, z], [d * 0.104, 0, z], [d * 0.073, y + 0.006, z]]; s.face('#d9a56a', ...(d * z > 0 ? [t[0], t[1], t[2], t[2]] : [t[0], t[2], t[1], t[1]]) as [P, P, P, P]) }
        s.ico(0.003, 0, C.iron, -0.066, 0, 0.005); s.ico(0.003, 0, C.iron, 0.066, 0, 0.005); tag(0.126, 0, 0, 0.0046)
      })
    })
    // 樹洞裡的貓頭鷹
    f.ico(0.034, 1, '#3d2820', tx, 0.462, tz + 0.062, { sz: 0.35, sy: 1.15 }); f.at(tx, 0.462, tz + 0.07, { rx: Math.PI / 2 }, (s) => s.torus(0.036, 0.006, 14, 5, '#a1735a'))
    const owl = st.part({ mark: st.mark('owl', false), ao: 0.3 }).put(tx, 0.44, tz + 0.05)
    owl.cast = owl.solid = false
    owl.ico(0.02, 1, '#b98a62', 0, 0.018, 0, { sy: 1.15 }); owl.ico(0.0125, 1, '#f3dcb8', 0, 0.012, 0.0125, { sy: 1.1 })
    for (const e of [-1, 1]) { owl.ico(0.0078, 1, '#fff8ef', e * 0.0085, 0.028, 0.0145, { sz: 0.5 }); owl.ico(0.0036, 0, C.ink, e * 0.0085, 0.028, 0.0185); owl.cyl(0, 0.005, 0.011, 4, '#a1735a', e * 0.012, 0.043, 0.004, { rz: -e * 0.3 }) }
    owl.cyl(0, 0.003, 0.007, 4, C.gold, 0, 0.022, 0.02, { rx: 1.8 })
    k.toy('owl', '叫醒貓頭鷹', [owl], [tx + 0.12, 0.03], st.marks.get('owl'))

    // ── 鞦韆 ──
    const swing = st.part({ mark: st.mark('swing', false), ao: 0.5 }).put(0.34, H, 0.0, 0.25)
    swing.solid = false
    for (const x of [-0.045, 0.045]) swing.tube([[x, 0, 0], [x, -0.335, 0]], 0.0024, 5, ROPE)
    swing.box(0.12, 0.009, 0.042, tone.accent, 0, -0.338, 0, { bevel: 0.002 })
    f.tube([[0.12, H + 0.02, 0.05], [0.56, H - 0.01, -0.06]], 0.0105, 6, DEEP)
    k.toy('swing', '推一下鞦韆', [swing], [0.24, 0.08], st.marks.get('swing'))

    // ── 家具：樹樁桌、木箱、地毯 ──
    f.at(-0.3, 0, 0.13, {}, (s) => { s.lathe([[0, 0], [0.062, 0], [0.052, 0.02], [0.05, 0.05], [0, 0.05]], 11, [DEEP, BARK, BARK, '#e6bd88']); for (const r of [0.018, 0.033]) s.torus(r, 0.0012, 16, 3, '#b98254', 0, 0.0505, 0) })
    k.cat([-0.3, 0.05, 0.128], 0.15, [-0.2, 0.2], '#e79a56'); stool(f, -0.41, 0.2, 0.027, 0.04, tone.roof, DEEP)
    crate(f, 0.445, 0, 0.235, 0.09, 0.05, 0.07, -0.3); k.screen([0.445, 0.05, 0.235], -0.25, [0.35, 0.29])
    ringOf(9, 0.075, (x, z, a, i) => f.ico(0.044, 0, i % 2 ? leaf[0] : leaf[2], 0.06 + x, 0.002, 0.235 + z * 0.72, { sy: 0.06, sz: 1.5, ry: a }))
    f.ico(0.05, 0, leaf[1], 0.06, 0.003, 0.235, { sy: 0.07 })
    pot(f, -0.475, 0, -0.06, 1.2, tone.accent, 1); f.at(0.43, 0, -0.17, {}, (s) => k.of(
      () => { s.lathe([[0, 0], [0.024, 0], [0.03, 0.04], [0, 0.036]], 9, C.honey); s.torus(0.03, 0.002, 10, 4, C.iron, 0, 0.034, 0); for (let i = 0; i < 6; i++) s.ico(0.011, 0, i % 2 ? C.coral : C.gold, Math.sin(i * 1.1) * 0.014, 0.042 + (i % 3) * 0.005, Math.cos(i * 1.1) * 0.014) },
      () => { for (let i = 0; i < 5; i++) s.ico(0.026 - i * 0.002, 1, ['#e8843c', '#f0a24a'][i % 2], Math.sin(i * 1.3) * 0.02, 0.018 + (i > 2 ? 0.03 : 0), Math.cos(i * 1.3) * 0.02, { sy: 0.8 }) },
      () => { s.cyl(0.004, 0.004, 0.2, 5, C.honey, 0, 0.1, 0, { rz: 0.15 }); s.torus(0.024, 0.002, 12, 4, C.iron, -0.016, 0.205, 0, { rx: 1.2 }) },
    )())
    lamp(f, -0.47, H - 0.03, 0.02, 1.1, '#ffd98f', LAMP, 0.03); st.glow.add(-0.47, H - 0.09, 0.02, 0.09, '#ffb45e', 0.25, { chan: LAMP })

    st.key(k.of('#fff4d8', '#ffe0b0', '#ffd9a0'), k.of(5, 4.4, 4), [-0.35, 1.5, 1.35], [0.02, 0.1, -0.1], 0.46, 3)
    st.fill(k.of('#d8f0ff', '#ffe9cf', '#ffe6bc'), k.of('#9cc78a', '#d99a5c', '#b0b070'), k.of(1.7, 1.5, 1.45))
    st.bulb('#ffc27a', 0.05, [-0.42, 0.3, 0.05], 0.5); st.bulb('#ffd9a0', 0.05, [0.3, 0.34, 0.25], 0.5)
    st.vignette('#1f3a2c', 0.3)
    const kick = (id: string) => st.marks.get(id)!.kick
    return {
      entry: { x: wl.x + n[0] * 0.13, z: wl.z + n[1] * 0.13, heading: 0.7 }, bounds: { minX: -0.52, maxX: 0.52, minZ: -0.43, maxZ: 0.375 }, inside: (x, z) => z < 0.4 && Math.abs(x) < half(z) - 0.012,
      shade: '#4a3a34', blockers: [-0.07, 0, 0.07].flatMap((z) => [-0.035, 0.035].map((x) => ({ x: 0.34 + x + z * 0.25, z: z - x * 0.25, r: 0.043 }))), tall: { target: [0, 0.24, 0], pitch: 0.25, w: 1.24, h: 1.9 },
      update(_, live, t) {
        const o = kick('owl'), out = Math.min(1, o * 2.2)
        owl.mesh.position.set(tx, 0.44 + out * 0.008, tz + 0.06 + out * 0.028); owl.mesh.rotation.y = Math.sin(t * 5) * 0.7 * out * live; owl.mesh.rotation.z = Math.sin(t * 0.7) * 0.05
        swing.mesh.rotation.x = (Math.sin(t * 3.4) * 0.3 * kick('swing') + Math.sin(t * 0.8) * 0.04) * live
      },
    }
  },
}
