// 專案的房子共用的家具與草木。座標都在呼叫者目前的子座標裡
import { C, type Opt, type P, type Sculpt } from './sculpt'

const TAU = Math.PI * 2
export const LEAF = ['#5fb08d', '#7cc49b', '#4a9a7c']

/** 樹。round 闊葉、pine 針葉、bamboo 竹叢。遠景用 glow 補亮，才不會因為照不到主光而變黑 */
export function tree(s: Sculpt, kind: 'round' | 'pine' | 'bamboo', x: number, y: number, z: number, k: number, hex: readonly string[], o: Opt & { snow?: string; bark?: string } = {}) {
  const q = { glow: 0.3, ...o }, bark = o.bark ?? C.bark
  s.at(x, y, z, { s: k, ry: x * 7 + z * 3 }, (s) => {
    if (kind === 'round') {
      s.tube([[0, 0, 0], [0.012, 0.12, 0.004], [0.004, 0.22, 0]], 0.022, 6, bark, { ...q, end: 0.012 })
      s.tube([[0.008, 0.13, 0], [0.06, 0.2, 0.01]], 0.01, 5, bark, q); s.tube([[0.008, 0.15, 0], [-0.055, 0.22, -0.01]], 0.01, 5, bark, q)
      ;[[0, 0.31, 0, 0.1], [0.09, 0.25, 0.02, 0.07], [-0.085, 0.26, -0.01, 0.072], [0.02, 0.27, 0.07, 0.07], [0.03, 0.39, -0.01, 0.07], [-0.05, 0.35, 0.04, 0.06]].forEach(([a, b, c, r], i) => s.ico(r, 1, hex[i % hex.length], a, b, c, { ...q, sy: 0.82, vary: 0.05 }))
    } else if (kind === 'pine') {
      s.cyl(0.014, 0.02, 0.07, 6, bark, 0, 0.03, 0, q)
      for (let i = 0; i < 4; i++) { const r = 0.1 - i * 0.021, h = 0.1 + i * 0.075; s.lathe([[0, h - 0.045], [r, h - 0.05], [r * 0.5, h + 0.02], [0, h + 0.07]], 7, [bark, hex[i % hex.length], o.snow ?? hex[(i + 1) % hex.length]], 0, 0, 0, { ...q, ry: i }) }
    } else for (let i = 0; i < 6; i++) {
      const a = i * 2.4, r = 0.02 + i * 0.012, h = 0.34 + (i % 3) * 0.07, bx = Math.sin(a) * r, bz = Math.cos(a) * r
      for (let j = 0; j < 4; j++) s.cyl(0.0065, 0.007, h / 4 - 0.003, 6, j % 2 ? '#7fb56a' : '#92c47a', bx + j * j * 0.002, (j + 0.5) * (h / 4), bz, q)
      for (let j = 0; j < 4; j++) s.ico(0.03, 0, hex[j % hex.length], bx + Math.sin(a + j * 1.9) * 0.032, h * (0.62 + j * 0.13), bz + Math.cos(a + j * 1.9) * 0.032, { ...q, sy: 0.3, sz: 0.5, ry: j * 1.3, rz: 0.4 })
    }
  })
}
/** 盆栽：0 小灌木、1 闊葉、2 開花、3 垂蔓、4 仙人掌 */
export function pot(s: Sculpt, x: number, y: number, z: number, k: number, hex: string, kind = 0, bloom: string = C.coral) {
  s.at(x, y, z, { s: k, ry: x * 9 }, (s) => {
    s.lathe([[0, 0], [0.018, 0], [0.025, 0.028], [0.028, 0.029], [0.028, 0.036], [0, 0.033]], 9, hex)
    if (kind === 4) { s.ico(0.02, 1, LEAF[2], 0, 0.056, 0, { sy: 1.5 }); s.ico(0.009, 0, LEAF[0], 0.02, 0.064, 0, { sy: 1.4 }); s.ico(0.006, 0, bloom, 0, 0.088, 0); return }
    const n = kind === 1 ? 7 : 8
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = 0.012 + (i % 3) * 0.007
      if (kind === 1) { const h = 0.1 + (i % 3) * 0.022; s.tube([[0, 0.032, 0], [Math.sin(a) * r, h * 0.7, Math.cos(a) * r], [Math.sin(a) * r * 2.6, h, Math.cos(a) * r * 2.6]], 0.0024, 4, LEAF[2]); s.ico(0.019, 0, LEAF[i % 3], Math.sin(a) * r * 3, h, Math.cos(a) * r * 3, { sy: 0.32, sz: 1.4, ry: a, rx: 0.45 }) }
      else if (kind === 3) s.tube([[0, 0.036, 0], [Math.sin(a) * 0.032, 0.036, Math.cos(a) * 0.032], [Math.sin(a) * 0.04, -0.012 - (i % 3) * 0.018, Math.cos(a) * 0.04]], 0.0055, 4, LEAF[i % 3], { end: 0.0015 })
      else s.ico(0.017, 0, kind === 2 && i % 2 ? bloom : LEAF[i % 3], Math.sin(a) * r * 1.3, 0.046 + (i % 4) * 0.011, Math.cos(a) * r * 1.3, { rx: i, sy: 0.9 })
    }
  })
}
/** 吊燈籠，掛點在 y，燈身往下 */
export function lamp(s: Sculpt, x: number, y: number, z: number, k: number, hex: string, chan: number, drop = 0.03) {
  s.cyl(0.0011, 0.0011, drop, 4, C.ink, x, y - drop / 2, z)
  s.at(x, y - drop, z, { s: k }, (s) => {
    s.lathe([[0, -0.056], [0.014, -0.055], [0.024, -0.044], [0.028, -0.028], [0.024, -0.012], [0.014, -0.001], [0, 0]], 10, [C.ink, hex, hex, hex, hex, C.ink], 0, 0, 0, { glow: 0.85, chan, vary: 0.06 })
    for (const h of [-0.012, -0.028, -0.044]) s.torus(h === -0.028 ? 0.0282 : 0.0243, 0.0008, 12, 3, C.ink, 0, h, 0)
  })
}
export function crate(s: Sculpt, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, hex: string = C.honey, trim: string = C.oak) {
  s.at(x, y, z, { ry }, (s) => {
    s.box(w, h, d, hex, 0, h / 2, 0, { bevel: 0.002, vary: 0.06 })
    for (const j of [0.09, 0.91]) for (const k of [-1, 1]) { s.box(w + 0.004, h * 0.16, 0.005, trim, 0, h * j, (k * d) / 2, { bevel: 0.001 }); s.box(0.005, h * 0.16, d + 0.002, trim, (k * w) / 2, h * j, 0, { bevel: 0.001 }) }
    for (const i of [-1, 1]) for (const k of [-1, 1]) s.box(0.009, h, 0.005, trim, i * (w / 2 - 0.003), h / 2, k * (d / 2 + 0.0005), { bevel: 0.001 })
  })
}
export function barrel(s: Sculpt, x: number, y: number, z: number, k: number, hex: string = C.oak) {
  s.lathe([[0, 0], [0.027 * k, 0], [0.034 * k, 0.022 * k], [0.036 * k, 0.036 * k], [0.034 * k, 0.05 * k], [0.027 * k, 0.072 * k], [0, 0.07 * k]], 11, hex, x, y, z, { vary: 0.07 })
  for (const h of [0.016, 0.056]) s.torus(0.0335 * k, 0.0018 * k, 14, 4, C.iron, x, y + h * k, z, { gloss: 0.6 })
}
/** 桌子：方桌或圓桌 */
export function table(s: Sculpt, x: number, z: number, w: number, d: number, h: number, hex: string, leg: string, ry = 0) {
  s.at(x, 0, z, { ry }, (s) => {
    s.box(w, 0.012, d, hex, 0, h - 0.006, 0, { bevel: 0.003 })
    for (const i of [-1, 1]) for (const k of [-1, 1]) s.box(0.011, h - 0.012, 0.011, leg, i * (w / 2 - 0.012), (h - 0.012) / 2, k * (d / 2 - 0.012))
  })
}
export function stool(s: Sculpt, x: number, z: number, r: number, h: number, hex: string, leg: string = C.bark) {
  s.cyl(r, r * 0.94, 0.011, 10, hex, x, h - 0.005, z, { bevel: 0.003 })
  for (let i = 0; i < 3; i++) s.cyl(0.0034, 0.0048, h - 0.01, 5, leg, x + Math.cos(i * 2.1 + 0.5) * r * 0.62, (h - 0.01) / 2, z + Math.sin(i * 2.1 + 0.5) * r * 0.62)
}
/** 一塊塊的石頭，踏腳石或池畔 */
export const stones = (s: Sculpt, list: readonly (readonly [number, number, number])[], y: number, hexes: readonly string[], o: Opt = {}) => list.forEach(([x, z, r], i) => s.ico(r, 0, hexes[i % hexes.length], x, y, z, { sy: 0.5, ry: i * 1.7, vary: 0.05, ...o }))
/** 書：一排直立的彩色書背 */
export function books(s: Sculpt, x0: number, x1: number, y: number, z: number, hexes: readonly string[]) {
  for (let x = x0; x < x1;) { const t = 0.007 + s.rand() * 0.008, h = 0.04 + s.rand() * 0.018; s.box(t, h, 0.034, hexes[Math.floor(s.rand() * hexes.length)], x + t / 2, y + h / 2, z, { bevel: 0, vary: 0.1, rz: s.rand() < 0.1 ? 0.18 : 0 }); x += t + 0.0012 }
}
export const ringOf = (n: number, r: number, fn: (x: number, z: number, a: number, i: number) => void, from = 0) => { for (let i = 0; i < n; i++) { const a = from + (i / n) * TAU; fn(Math.sin(a) * r, Math.cos(a) * r, a, i) } }
export type { P }
