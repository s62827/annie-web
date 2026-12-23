// 石塔：火把、掛毯、魔法書。夜裡從拱窗看得到峽灣和極光
import { C, type P } from './sculpt'
import { boards, deg, island, round, roundAt } from './shell'
import * as V from './vista'
import { ringOf, stones, tree } from './props'
import { FIRE, flames, OWN } from './stage'
import type { HouseType } from './house'

const R = 0.53, ROCK = ['#8d88a6', '#7f7a99', '#9d98b5', '#736e8d'], TAU = Math.PI * 2

export const stonetower: HouseType = {
  ink: (t) => ({ board: ['#4a2f56', '#ffe9b8', '#e6d3e6', '#f0b94a'], label: ['#f7e6c4', '#3a2740', t.accent] }),
  build(k) {
    const { st, f, far, tone } = k, TOP = 0.46, wins = [[-43, 9.5], [19, 10.5]] as const, Y0 = 0.12, Y1 = 0.345
    st.shine('#2f2c52', '#ffcf8a')
    k.scenery(k.of<V.Vista>(
      { sky: ['#081230', '#143055', '#2f6f7f'], far: [V.PEAKS, '#1f3a5c', 0.0, 0.5], mid: [V.PEAKS, '#16294a', -0.1, 0.3], near: [V.FLAT, '#143a54', -0.06, 0], water: '#0f3048', sun: [0.6, 0.9, 0.055, '#dff0ff'], stars: 1, aurora: 0.85, snow: 0.7, mist: 0.3 },
      { sky: ['#1a1440', '#4a2f78', '#a8629c'], far: [V.PEAKS, '#4a3a7c', 0.0, 0.5], mid: [V.PEAKS, '#352a62', -0.1, 0.3], near: [V.FLAT, '#3f3470', -0.06, 0], water: '#33295e', sun: [-0.55, 0.5, 0.17, '#ffe2c0'], stars: 0.9, cloud: 0.35, snow: 0.6, mist: 0.35 },
      { sky: ['#0c1a30', '#1f3f58', '#5f8f8a'], far: [V.PINES, '#1f4350', 0.0, 0.4], mid: [V.PINES, '#17343f', -0.16, 0.32], near: [V.PINES, '#0f2630', -0.5, 0.4], sun: [0.55, 0.62, 0.12, '#f3f7e0'], stars: 0.7, mist: 0.6, fall: V.FLIES, fallHex: '#b8ff9a' },
    ))
    island(f, (a) => 0.68 + 0.03 * Math.sin(a * 5) + 0.02 * Math.sin(a * 8 + 1), [[-0.034, 0, '#4f6f74', 0], [-0.034, 0.7, '#4f6f74', 0.05], [-0.04, 0.98, '#5c7f7c', 0.05], [-0.07, 1.04, '#6c678c', 0.05], [-0.2, 0.94, '#5d587e', 0.12], [-0.34, 0.68, '#524d72', 0.16], [-0.48, 0.34, '#454063', 0.18]])
    ;[[-0.66, -0.42, 1.2], [0.68, -0.4, 1.3], [-0.76, 0.05, 0.9], [0.74, 0.12, 0.9]].forEach(([x, z, s]) => tree(far, 'pine', x, -0.05, z, s, ['#23495a', '#2f5a66'], { glow: 0.45 }))
    stones(f, [[-0.5, 0.42, 0.045], [0.46, 0.46, 0.05], [-0.16, 0.62, 0.035], [0.2, 0.61, 0.03]], -0.03, ROCK)

    // ── 石板地與圓地毯 ──
    boards(f, -R, R, (z) => Math.sqrt(Math.max(0, R * R - z * z)), ['#7d7896', '#716c8a', '#8b86a3', '#68637f'], 0.09, 0.2)
    const rug = [tone.accent, C.gold, tone.accent, '#5a3a6e', tone.accent, C.gold]
    rug.forEach((hex, j) => ringOf(28, 0, (_x, _z, a) => { const b = a + TAU / 28, r0 = j * 0.03, r1 = r0 + 0.03; f.face(hex, [Math.sin(a) * r1 + 0.02, 0.003, Math.cos(a) * r1 * 0.8 + 0.08], [Math.sin(b) * r1 + 0.02, 0.003, Math.cos(b) * r1 * 0.8 + 0.08], [Math.sin(b) * r0 + 0.02, 0.003, Math.cos(b) * r0 * 0.8 + 0.08], [Math.sin(a) * r0 + 0.02, 0.003, Math.cos(a) * r0 * 0.8 + 0.08], 1, 1, { vary: 0.04 }) }))

    // ── 圓石牆：留出兩扇拱窗，牆頂是垛口 ──
    const at = (a: number, r: number, y: number): P => [r * Math.sin(a * deg), y, -r * Math.cos(a * deg)], T = 0.05, FROM = -116, TO = 116, N = 58
    const ys = [0, 0.04, 0.08, Y0, 0.175, 0.23, 0.29, Y1, 0.4, TOP]
    const hole = (a: number, y: number) => wins.some(([c, h]) => Math.abs(a - c) < h && y > Y0 && y < Y1)
    for (let i = 0; i < N; i++) for (let j = 0; j < ys.length - 1; j++) {
      const a = FROM + i * 4, b = a + 4, u = ys[j], v = ys[j + 1], hex = ROCK[Math.floor(k.rand() * 4)]
      if (hole(a + 2, (u + v) / 2)) continue
      f.face(hex, at(a, R, u), at(b, R, u), at(b, R, v), at(a, R, v), 1, 1, { vary: 0.05 }); f.face(hex, at(b, R + T, u), at(a, R + T, u), at(a, R + T, v), at(b, R + T, v), 1, 1, { vary: 0.05 })
    }
    for (const a of [FROM, TO]) for (let j = 0; j < 9; j++) { const w = round(a + (a < 0 ? 0.6 : -0.6), R + T / 2); f.box(0.02, 0.048, T + 0.014 + (j % 2) * 0.01, ROCK[j % 4], w.x, 0.026 + j * 0.051, w.z, { ry: w.ry, bevel: 0.005, vary: 0.05 }) }
    for (let i = 0; i < N; i++) { const w = round(FROM + (i + 0.5) * 4, R + T / 2); if (i % 6 < 4) f.box(0.041, i % 6 < 4 ? 0.075 : 0.03, T + 0.016, ROCK[i % 4], w.x, TOP + 0.034, w.z, { ry: w.ry, bevel: 0.004, vary: 0.05 }); else f.box(0.041, 0.02, T + 0.016, ROCK[2], w.x, TOP + 0.006, w.z, { ry: w.ry }) }
    // 凸出來的石塊
    for (let i = 0; i < 95; i++) { const a = -112 + ((i * 61.8) % 224), y = 0.03 + ((i * 37) % 40) * 0.0105, w = round(a, R - 0.003); if (wins.some(([c, h]) => Math.abs(a - c) < h + 5 && y > Y0 - 0.04 && y < Y1 + 0.05) || (Math.abs(a + 66) < 9 && y < 0.21)) continue; f.box(0.05 + (i % 3) * 0.012, 0.03, 0.012, ROCK[(i * 7) % 4], w.x, y, w.z, { ry: w.ry, bevel: 0.004, vary: 0.07 }) }
    for (const [c, h] of wins) {
      for (const e of [-1, 1]) for (let j = 0; j < 5; j++) { const w = round(c + e * (h + 1.6), R + 0.004); f.box(0.036 + (j % 2) * 0.012, 0.047, 0.036, ROCK[(j + 2) % 4], w.x, Y0 + 0.024 + j * 0.047, w.z, { ry: w.ry, bevel: 0.005, vary: 0.05 }) }
      for (let j = -3; j <= 3; j++) { const w = round(c + j * (h / 3), R + 0.004); f.box(0.04, 0.05, 0.038, ROCK[(j + 4) % 4], w.x, Y1 + 0.014 - Math.abs(j) ** 2 * 0.003, w.z, { ry: w.ry, rz: -j * 0.12, bevel: 0.005 }) }
      const w = round(c, R + 0.01); f.at(w.x, Y0, w.z, { ry: w.ry }, (s) => { s.box(h * 2 * deg * R + 0.05, 0.02, 0.07, ROCK[2], 0, -0.008, 0.006, { bevel: 0.005 }); for (const x of [-0.034, 0.034]) s.cyl(0.0028, 0.0028, Y1 - Y0, 5, C.ink, x, (Y1 - Y0) / 2, -0.02, { gloss: 0.6 }); s.box(h * 2 * deg * R, 0.005, 0.005, C.ink, 0, 0.11, -0.02) })
    }
    // ── 屋頂骨架：只剩梁與尖端的瓦，抬頭就是天空 ──
    const apex: P = [0, 0.98, -0.04], mix = (p: P, u: number): P => [p[0] + (apex[0] - p[0]) * u, p[1] + (apex[1] - p[1]) * u, p[2] + (apex[2] - p[2]) * u]
    for (const a of [-112, -70, -28, 14, 56, 104]) { const w = at(a, R + 0.02, TOP + 0.05); f.tube([w, mix(w, 0.97)], 0.0115, 6, '#6a4a3e'); }
    for (const u of [0.35, 0.62]) f.tube(Array.from({ length: 13 }, (_, i) => mix(at(-112 + i * 18, R + 0.02, TOP + 0.05), u)), 0.0075, 5, '#7d5a4a')
    for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) { const u = 0.63 + j * 0.115, a = at(-112 + i * 18, R + 0.05, TOP + 0.05), b = at(-94 + i * 18, R + 0.05, TOP + 0.05), v = Math.min(0.99, u + 0.125); f.face('#5d4238', mix(a, u), mix(b, u), mix(b, v), mix(a, v), 2, 1); const o = (p: P): P => [p[0] * 1.04, p[1] + 0.016, p[2] * 1.04]; f.face(tone.roof, o(mix(b, u)), o(mix(a, u)), o(mix(a, v)), o(mix(b, v)), 2, 1, { vary: 0.1 }) }
    f.ico(0.02, 1, C.gold, apex[0], apex[1] + 0.02, apex[2], { gloss: 1 })

    const dw = round(-66, R - 0.01)
    k.door([dw.x, 0, dw.z], dw.ry, roundAt(-64, 0.4), k.of('#9fd8d0', '#d8a8d0', '#a9c8b8'))
    // ── 掛毯 ──
    const tp = round(-11, R - 0.02)
    k.board([tp.x, 0.262, tp.z], tp.ry * 0.7, 0.236, roundAt(-11, 0.36), (s, w, h) => {
      s.cyl(0.006, 0.006, w + 0.07, 8, C.brass, 0, h / 2 + 0.016, 0.002, { rz: 1.57, gloss: 1 }); for (const x of [-1, 1]) s.ico(0.0105, 1, C.gold, x * (w / 2 + 0.036), h / 2 + 0.016, 0.002, { gloss: 1 })
      s.box(w + 0.018, h + 0.03, 0.004, tone.accent, 0, 0, -0.001, { bevel: 0 }); for (let i = 0; i < 9; i++) { s.box(0.018, 0.022 + (i % 2) * 0.008, 0.003, i % 2 ? C.gold : tone.accent, (i - 4) * (w / 9 + 0.0015), -h / 2 - 0.022, 0, { bevel: 0 }) }
    }, { swing: 0.1 })
    // ── 火把 ──
    const torch = [[-26.5, 0.265], [4.5, 0.265], [58, 0.3]].map(([a, y]) => { const w = round(a, R - 0.035); f.at(w.x, y, w.z, { ry: w.ry }, (s) => { s.box(0.012, 0.05, 0.036, C.ink, 0, -0.012, -0.018, { gloss: 0.5 }); s.lathe([[0.004, -0.05], [0.009, -0.04], [0.016, 0.01], [0.018, 0.012], [0, 0.012]], 8, '#6a4a3e'); s.torus(0.0165, 0.003, 10, 4, C.brass, 0, 0.006, 0, { gloss: 1 }) }); st.glow.add(w.x, y + 0.045, w.z + 0.01, 0.12, '#ff7f3a', 0.5, { chan: FIRE }); return { x: w.x, y: y + 0.012, z: w.z, r: 0.0125, h: 0.058 } })
    st.scene.add(flames(torch, st.uTime, st.uHeat))

    // ── 石椅上的魔法書：書背就是名牌 ──
    const bx = 0.325, bz = -0.265, ry = -0.42, on = (u: number, y: number, z: number): P => [bx + Math.cos(ry) * u + Math.sin(ry) * z, y, bz - Math.sin(ry) * u + Math.cos(ry) * z]
    f.at(bx, 0, bz, { ry }, (s) => { s.box(0.33, 0.018, 0.115, ROCK[2], 0, 0.056, -0.006, { bevel: 0.005, seg: 0.07 }); for (const x of [-0.12, 0.12]) s.box(0.045, 0.05, 0.09, ROCK[1], x, 0.024, -0.006, { bevel: 0.005 }) })
    const covers = [tone.accent, '#4f7f6a', '#6a4a8f', '#a8623c', '#3f6a96', '#8f3f52']
    k.tech([0, 1, 2, 3, 4, 5].map((i) => ({ at: on((i % 2 ? 1 : -1) * 0.08, 0.066 + Math.floor(i / 2) * 0.0435 + 0.0215, 0.0), ry: ry + ((i * 3) % 5 - 2) * 0.02, stand: [bx - 0.12, bz + 0.15] as const })), 'slide', (s, tag, i) => {
      s.box(0.146, 0.041, 0.088, covers[i], 0, 0, 0, { bevel: 0.003 }); s.box(0.138, 0.033, 0.084, '#f3e3c4', 0.0, 0, -0.006, { bevel: 0 }); for (const x of [-0.063, 0.063]) s.box(0.007, 0.042, 0.089, C.gold, x, 0, 0.0004, { gloss: 1, bevel: 0.001 }); tag(0.112, 0, 0, 0.0448)
    })

    // ── 盔甲、寶箱、水晶球 ──
    const knight = st.part({ mark: st.mark('knight', false), ao: 0.6 }).put(0.445, 0, 0.055, -0.9)
    knight.box(0.06, 0.012, 0.05, ROCK[1], 0, 0.006, 0); for (const x of [-0.012, 0.012]) { knight.cyl(0.0085, 0.0075, 0.06, 7, '#a9b4c6', x, 0.042, 0, { gloss: 0.9 }); knight.box(0.014, 0.01, 0.024, '#8f9ab0', x, 0.017, 0.004, { gloss: 0.9 }) }
    knight.lathe([[0, 0.066], [0.022, 0.068], [0.028, 0.1], [0.024, 0.116], [0, 0.12]], 9, '#b9c4d6', 0, 0, 0, { gloss: 0.9 }); knight.lathe([[0, 0.118], [0.017, 0.12], [0.0185, 0.138], [0.012, 0.154], [0, 0.158]], 9, '#a9b4c6', 0, 0, 0, { gloss: 0.9 }); knight.box(0.024, 0.0045, 0.006, C.ink, 0, 0.138, 0.016); knight.tube([[0, 0.156, 0], [0, 0.182, -0.008], [0, 0.176, -0.03]], 0.006, 5, tone.accent, { end: 0.002 }); knight.box(0.034, 0.042, 0.006, tone.accent, 0.03, 0.082, 0.02, { ry: 0.3, bevel: 0.002 }); knight.cyl(0.0018, 0.0018, 0.2, 5, C.honey, -0.034, 0.11, 0.012); knight.cyl(0, 0.006, 0.022, 4, '#dfe6f0', -0.034, 0.22, 0.012, { gloss: 1 })
    k.toy('knight', '跟盔甲敬禮', [knight], [0.34, 0.08], st.marks.get('knight'))
    f.at(0.3, 0, 0.3, { ry: -0.25 }, (s) => { s.box(0.11, 0.046, 0.066, '#8a5a40', 0, 0.023, 0, { bevel: 0.003 }); for (const x of [-0.045, 0, 0.045]) s.box(0.01, 0.048, 0.069, C.brass, x, 0.023, 0, { gloss: 1, bevel: 0.001 }); s.box(0.116, 0.008, 0.072, '#9c6a4c', 0, 0.05, 0) }); k.cat([0.3, 0.054, 0.3], -0.25, [0.18, 0.3], '#2a2440')
    f.at(-0.37, 0, 0.26, {}, (s) => { s.lathe([[0, 0], [0.036, 0], [0.03, 0.01], [0.012, 0.018], [0.011, 0.044], [0.03, 0.052], [0.034, 0.06], [0, 0.06]], 10, '#6a4a3e'); ringOf(8, 0.0335, (x, z) => s.ico(0.0034, 0, C.gold, x, 0.056, z, { gloss: 1 })) })
    if (k.project.demo) k.screen([-0.37, 0.06, 0.26], 0.3, [-0.26, 0.29])
    const orb = st.part({ mark: st.mark('orb', false), ao: 0 }).put(-0.21, 0.066, 0.36)
    orb.solid = orb.cast = false
    orb.ico(0.026, 2, k.of('#8ff0d8', '#e0a8ff', '#c8ff9a'), 0, 0, 0, { glow: 0.7, chan: OWN, vary: 0.2 }); f.lathe([[0, 0], [0.026, 0], [0.018, 0.012], [0.01, 0.022], [0.02, 0.04], [0, 0.04]], 9, C.brass, -0.21, 0, 0.36, { gloss: 1 }); st.glow.add(-0.21, 0.066, 0.36, 0.1, k.of('#5fe0c0', '#c07fff', '#9fe06a'), 0.4, { chan: OWN })
    k.toy('orb', '摸摸水晶球', [orb], [-0.12, 0.33], st.marks.get('orb'))
    const p = round(88, R - 0.06); f.at(p.x, 0, p.z, { ry: p.ry }, (s) => k.of(() => { for (let i = 0; i < 4; i++) s.cyl(0.0035, 0.0035, 0.19, 5, C.honey, -0.03 + i * 0.02, 0.095, 0, { rx: -0.14 }) }, () => { s.lathe([[0, 0], [0.03, 0], [0.04, 0.04], [0.02, 0.07], [0.026, 0.08], [0, 0.078]], 10, '#a8623c') }, () => { s.box(0.07, 0.12, 0.05, '#6a4a3e', 0, 0.06, 0); s.box(0.06, 0.05, 0.004, C.gold, 0, 0.08, 0.026, { gloss: 1 }) })())

    st.key('#ffc48a', 2.5, [-0.3, 1.0, 1.25], [0.03, 0.1, -0.15], 0.52, 5)
    st.fill(k.of('#5fa8b8', '#a884d0', '#7fb0a4'), k.of('#6a5a8a', '#8a5a80', '#5a6a6a'), k.of(1.45, 1.35, 1.35))
    const fire = st.bulb('#ff8a48', 0.26, [-0.06, 0.32, -0.28], 1.1, 1.3), side = st.bulb('#ff8a48', 0.16, [0.36, 0.34, -0.12], 0.8, 1.3)
    st.vignette('#070a1e', 0.5)
    const kick = (id: string) => st.marks.get(id)!.kick
    return {
      entry: { x: roundAt(-62, 0.4)[0], z: roundAt(-62, 0.4)[1], heading: 1.1 }, bounds: { minX: -0.48, maxX: 0.48, minZ: -0.48, maxZ: 0.45 }, inside: (x, z) => Math.hypot(x, z) < 0.5, shade: '#2f2a52',
      wide: { target: [0, 0.265, -0.03], pitch: 0.2, w: 1.3, h: 0.84 }, tall: { target: [0, 0.32, 0], pitch: 0.24, w: 1.16, h: 1.8 },
      update(_, live, t) {
        const flick = 0.9 + 0.09 * Math.sin(t * 9.1) + 0.07 * Math.sin(t * 23.3), n = kick('knight') * live
        st.uChan.value[FIRE] = flick; fire.intensity = 0.26 * flick; side.intensity = 0.16 * (1.9 - flick)
        st.uChan.value[OWN] = 0.85 + 0.15 * Math.sin(t * 1.9) + kick('orb') * 0.7
        orb.mesh.rotation.y = t * 0.4; orb.mesh.scale.setScalar(1 + kick('orb') * 0.12 * live)
        knight.mesh.rotation.y = -0.9 + Math.sin(t * 9) * 0.1 * n; knight.mesh.position.y = Math.abs(Math.sin(t * 9)) * 0.012 * n
      },
    }
  },
}
