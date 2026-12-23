// 溫室：四面玻璃，外面是下著雨的清晨。每一盆植物都插著一種技術的名牌
import * as THREE from 'three'
import { C, type P } from './sculpt'
import { boards, island, squircle } from './shell'
import * as V from './vista'
import { LEAF, pot, ringOf, stool, table, tree } from './props'
import { LAMP, SOFT, SPARK } from './stage'
import type { HouseType } from './house'

const WHITE = '#fbf4e8', BRICK = ['#d8806a', '#c97360', '#e2937c']

export const greenhouse: HouseType = {
  ink: () => ({ board: ['#2f4a43', '#fff6e6', '#d5e6d8', '#f6c25b'], label: ['#fff8ea', '#2f5a48', '#8fc4a0'] }),
  build(k) {
    const { st, f, far, tone } = k, W = 0.54, BZ = -0.42, FZ = 0.4, B = 0.085, EH = 0.33, RH = 0.66
    st.shine('#5f7a74', '#f4fbf2')
    k.scenery(k.of<V.Vista>(
      { sky: ['#9fb9c4', '#c3d6d6', '#e6ede2'], far: [V.PEAKS, '#a9c2c4', 0.0, 0.5], mid: [V.PINES, '#86aca2', -0.14, 0.34], near: [V.PINES, '#5f8f80', -0.5, 0.42], cloud: 0.5, mist: 0.95, fall: V.RAIN, fallHex: '#f2fbff' },
      { sky: ['#8fc3dd', '#cfe6ea', '#fff0dc'], far: [V.HILLS, '#a8c9b0', 0.0, 0.42], mid: [V.LEAVES, '#c9b3d6', -0.14, 0.2], near: [V.LEAVES, '#a78fc4', -0.5, 0.3], sun: [-0.8, 0.5, 0.12, '#fff2cc'], cloud: 0.5, mist: 0.75, birds: 2 },
      { sky: ['#b6c4d6', '#d8e0e8', '#f3f3f0'], far: [V.PEAKS, '#b8c6d6', 0.0, 0.52], mid: [V.PINES, '#9fb5bd', -0.14, 0.34], near: [V.PINES, '#7f9fa6', -0.5, 0.42], snow: 1, cloud: 0.6, mist: 0.9, fall: V.SNOW, fallHex: '#ffffff' },
    ))
    const grass = k.of('#8dbb94', '#a9cf97', '#eef2f0')
    island(f, squircle(0.72, 0.72), [[-0.032, 0, grass, 0], [-0.032, 0.6, grass, 0.04], [-0.034, 0.97, grass, 0.03], [-0.055, 1.03, k.of('#74a57f', '#8fbb80', '#d5dfe2'), 0.02], [-0.1, 1, '#b28d78', 0.03], [-0.18, 0.9, '#96756a', 0.07], [-0.3, 0.66, C.rock, 0.12], [-0.44, 0.34, C.purple, 0.16]], 0, -0.12)
    const pines = k.of(['#6f9f8c', '#82b09c'], ['#8fbf7a', '#a6cf8c'], ['#6f9aa0', '#86adb0']), snow = k.turn === 2 ? '#f7fbff' : undefined
    ;[[-0.42, -0.72, 1.2], [-0.2, -0.78, 1.5], [0.12, -0.8, 1.3], [0.36, -0.74, 1.6], [0.74, -0.45, 1.5], [-0.78, -0.4, 1.4], [0.8, 0.0, 1.1], [-0.82, 0.05, 1.2]].forEach(([x, z, s]) => k.turn === 1 ? tree(far, 'round', x, -0.05, z, s, pines) : tree(far, 'pine', x, -0.05, z, s, pines, { snow }))

    // ── 地面：中間一條石板路，兩側是土床 ──
    boards(f, BZ, FZ, () => W, ['#d9cbbd', '#cdbdb0', '#e3d6c8', '#c6b7ac'], 0.075, 0.1)
    // ── 磚牆腳與白色窗框 ──
    const brick = (a: P, b: P) => { const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.058), ry = Math.atan2(a[2] - b[2], b[0] - a[0]); for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const u = (i + (j % 2 ? 0.5 : 0.25)) / n; if (u < 1) f.box(0.055, 0.026, 0.036, BRICK[(i * 2 + j) % 3], a[0] + (b[0] - a[0]) * u, 0.014 + j * 0.028, a[2] + (b[2] - a[2]) * u, { ry, vary: 0.05, bevel: 0.003 }) } }
    const bar = (a: P, b: P, r = 0.0065) => f.tube([a, b], r, 4, WHITE)
    brick([-0.29, 0, BZ], [W, 0, BZ]); brick([-W, 0, BZ], [-0.42, 0, BZ]); brick([-W, 0, FZ], [-W, 0, BZ]); brick([W, 0, BZ], [W, 0, FZ])
    const roof = (x: number) => EH + (RH - EH) * (1 - Math.abs(x) / W)
    for (const e of [-1, 1]) {
      f.box(0.044, 0.012, FZ - BZ + 0.04, WHITE, e * W, B + 0.006, (FZ + BZ) / 2); bar([e * W, EH, BZ], [e * W, EH, FZ], 0.0095); bar([e * W, 0.21, BZ], [e * W, 0.21, FZ], 0.005)
      for (let i = 0; i <= 5; i++) { const z = BZ + ((FZ - BZ) * i) / 5; bar([e * W, B, z], [e * W, EH, z]); bar([e * W, EH, z], [0, RH, z], i % 5 ? 0.0065 : 0.0095) }
      for (const u of [0.34, 0.68]) bar([e * W * (1 - u), EH + (RH - EH) * u, BZ], [e * W * (1 - u), EH + (RH - EH) * u, FZ], 0.005)
      for (const x of [0.09, 0.27]) bar([e * x, B, BZ], [e * x, roof(x), BZ])
    }
    f.box(0.71, 0.012, 0.044, WHITE, 0.185, B + 0.006, BZ); f.box(W * 2, 0.014, 0.02, WHITE, 0, EH, BZ); bar([-W, 0.21, BZ], [W, 0.21, BZ], 0.005)
    f.box(0.022, 0.022, FZ - BZ + 0.08, tone.roof, 0, RH + 0.008, (FZ + BZ) / 2); f.ico(0.017, 1, tone.accent, 0, RH + 0.034, FZ + 0.03, { gloss: 0.6 })
    // 薄薄的玻璃反光：一片加法的面，不影響後面的景
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#dff2f2', transparent: true, opacity: 0.09, depthWrite: false }))
    glass.scale.set(W * 2, EH, 1); glass.position.set(0, EH / 2 + 0.04, BZ - 0.004); glass.renderOrder = 4
    st.scene.add(glass)

    // ── 出口與黑板 ──
    k.door([-0.355, 0, BZ + 0.012], 0, [-0.355, BZ + 0.15], '#eef6ee')
    k.board([-0.345, 0.112, 0.285], 0.24, 0.23, [-0.19, 0.27], (s, w, h) => {
      s.box(w + 0.03, h + 0.03, 0.009, C.honey, 0, 0, -0.004, { bevel: 0.003 })
      for (const x of [-1, 1]) s.box(0.012, 0.2, 0.01, C.oak, x * (w / 2 + 0.008), -0.012, -0.006, { rz: x * -0.03 })
      s.box(0.012, 0.19, 0.01, C.oak, 0, -0.02, -0.04, { rx: 0.32 }); s.box(w + 0.02, 0.008, 0.02, C.oak, 0, -h / 2 - 0.018, 0.006)
      s.ico(0.013, 0, LEAF[0], w / 2, h / 2 + 0.012, 0.004, { sz: 0.5 }); s.ico(0.011, 0, tone.accent, w / 2 - 0.018, h / 2 + 0.016, 0.004, { sz: 0.5 })
    }, { rx: -0.12 })

    // ── 階梯花架：六盆植物 ──
    const bx = 0.16, step = [[0.075, -0.295], [0.2, -0.375]]
    for (const [y, z] of step) { f.box(0.62, 0.01, 0.075, C.honey, bx, y, z, { bevel: 0.002, seg: 0.06 }); for (const x of [-0.29, 0, 0.29]) f.box(0.012, y, 0.06, C.oak, bx + x, y / 2, z) }
    const kinds = [4, 2, 0, 1, 1, 2]
    k.tech([[-0.205, 0], [0, 0], [0.205, 0], [-0.205, 1], [0, 1], [0.205, 1]].map(([x, j], i) => ({ at: [bx + x, step[k.names.length < 4 ? 0 : j][0] + 0.005, step[k.names.length < 4 ? 0 : j][1]] as P, stand: [bx + x * 0.9, -0.19] as const, i })), 'hop', (s, tag, i) => {
      pot(s, 0, 0, 0, i < 3 && k.names.length > 3 ? 1.05 : 1.25, k.pick([tone.accent, tone.roof, C.cream, C.purple]), kinds[i], k.pick([C.coral, C.gold, '#f7b6c4']))
      s.box(0.124, 0.038, 0.005, C.honey, 0, 0.019, 0.0385, { bevel: 0.0015 }); tag(0.118, 0, 0.019, 0.0414)
    })
    // ── 兩側的綠意 ──
    for (const [x, z, s, q] of [[-0.475, -0.12, 1.5, 1], [-0.48, 0.02, 1.2, 3], [0.475, -0.09, 1.55, 1], [0.48, 0.05, 1.2, 2]] as const) pot(f, x, 0, z, s, k.pick(['#cf8468', C.cream, tone.trim]), q, tone.accent)
    for (const [x, z] of [[-0.2, -0.02], [0.24, 0.03], [0.02, 0.2]]) { const y = roof(x) - 0.02; f.cyl(0.0012, 0.0012, y - 0.43, 3, C.oak, x, (y + 0.43) / 2, z); pot(f, x, 0.4, z, 1.3, C.honey, 3) }
    for (let i = 0; i < 12; i++) f.ico(0.026, 0, LEAF[i % 3], (i % 2 ? 1 : -1) * (W - 0.012), EH - 0.01 - (i % 4) * 0.018, BZ + 0.05 + i * 0.066, { sx: 0.4, rx: i })

    // ── 工作檯：小貓、視窗、澆水壺 ──
    table(f, 0.42, 0.245, 0.17, 0.1, 0.07, C.honey, C.oak, -0.25); k.screen([0.45, 0.07, 0.235], -0.35, [0.31, 0.28]); k.cat([0.36, 0.07, 0.262], -0.2, [0.29, 0.22], '#6c6a80')
    const can = st.part({ mark: st.mark('can', false), ao: 0.5 }).put(0.13, 0, 0.27, 0.4)
    can.lathe([[0, 0], [0.026, 0], [0.028, 0.004], [0.024, 0.04], [0, 0.04]], 12, tone.accent, 0, 0, 0, { gloss: 0.5 }); can.tube([[-0.02, 0.012, 0], [-0.05, 0.036, 0], [-0.058, 0.046, 0]], 0.0055, 6, tone.accent, { gloss: 0.5 }); can.lathe([[0.005, 0], [0.012, 0.008], [0, 0.009]], 8, C.brass, -0.057, 0.046, 0, { rz: 0.9, gloss: 1 }); can.tube([[0.012, 0.04, 0], [0.03, 0.056, 0], [0.042, 0.036, 0], [0.026, 0.01, 0]], 0.0032, 5, tone.accent, { gloss: 0.5 })
    k.toy('can', '澆一下花', [can], [0.05, 0.31], st.marks.get('can'))
    for (let i = 0; i < 8; i++) st.glow.add(0.075, 0.03, 0.29, 0.0032, '#c8f0ff', 0.9, { move: SPARK, phase: i / 8, sx: 0.03, sy: -0.03, speed: 1.6, chan: 1 })
    stool(f, -0.1, 0.33, 0.026, 0.042, C.mint, C.oak)
    f.at(0.07, 0, -0.09, {}, (s) => { ringOf(3, 0.012, (x, z, _, i) => s.lathe([[0, 0], [0.018, 0], [0.024, 0.024], [0, 0.02]], 9, BRICK[i], x, i * 0.012, z)) })

    // ── 蝴蝶 ──
    const flies = [0, 1, 2].map((i) => { const p = st.part({ mark: i ? st.marks.get('butterfly')! : st.mark('butterfly', false), ao: 0 }); p.solid = p.cast = p.block = false; const hex = [tone.accent, C.gold, '#b9a2e8'][i]; for (const e of [-1, 1]) for (const d of [1, -1]) { const a: P = [0, 0, 0.004 * d], b: P = [e * 0.016, 0.006, 0.012 * d], c: P = [e * 0.011, 0.005, 0]; p.face(hex, [0, 0, 0], a, b, c, 1, 1, { glow: 0.4 }); p.face(hex, c, b, a, [0, 0, 0], 1, 1, { glow: 0.4 }) } p.box(0.0022, 0.0022, 0.016, C.ink); return p.mesh })
    k.toy('butterfly', '跟蝴蝶玩', flies, [0.12, -0.02], st.marks.get('butterfly'))
    for (let i = 0; i < 10; i++) st.glow.add((i % 5) * 0.2 - 0.4, 0.02, -0.2 + (i % 3) * 0.2, 0.08, '#e8f4ee', 0.05, { shape: SOFT, move: SPARK, phase: i / 10, sx: 0.06, sy: 0.3, speed: 0.12 })

    st.key(k.of('#f3f7ee', '#ffeccb', '#eef4ff'), k.of(3.4, 4.6, 3.8), [-0.5, 1.3, 1.25], [0.05, 0.08, -0.1], 0.5, 6)
    st.fill(k.of('#d8eaec', '#e6f0ea', '#dfe9f6'), k.of('#8fae90', '#b6b38a', '#a9b6bc'), k.of(1.9, 1.7, 1.9))
    st.bulb('#ffc98a', 0.05, [0.4, 0.2, 0.3], 0.5); st.bulb('#ffe0b0', 0.05, [-0.3, 0.3, 0.3], 0.6)
    st.vignette('#2f4a4a', 0.28)
    st.uChan.value[LAMP] = 1
    const kick = (id: string) => st.marks.get(id)!.kick
    return {
      entry: { x: -0.355, z: BZ + 0.16, heading: 0.5 }, bounds: { minX: -0.49, maxX: 0.49, minZ: -0.37, maxZ: 0.365 }, shade: '#4f6a5c',
      update(_, live, t) {
        const c = kick('can'), pour = Math.sin(Math.min(1, c * 1.4) * Math.PI * 0.5)
        can.mesh.rotation.z = pour * 0.75 * live; can.mesh.position.y = pour * 0.03 * live
        st.uChan.value[1] = c > 0.15 ? 1 : 0
        const b = kick('butterfly')
        flies.forEach((o, i) => {
          const a = t * (0.35 + i * 0.09) + i * 2.1, r = 0.1 + i * 0.05 + b * 0.08
          o.position.set(0.12 + Math.sin(a) * r, 0.24 + i * 0.03 + Math.sin(a * 2.3) * 0.03 + b * 0.05, -0.06 + Math.cos(a) * r); o.rotation.y = a + 1.57; o.scale.x = 0.35 + 0.65 * Math.abs(Math.cos(t * (9 + b * 9) + i))
        })
      },
    }
  },
}
