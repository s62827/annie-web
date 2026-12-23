import * as THREE from 'three'
import { ball, box, cone, cyl, gable, GLASS, ring, roof, tris, windowAt, type Kit, type Soup } from './kit'

/** 一塊空地上可以用的工具，由 landmarks.ts 準備。座標都以空地中心為原點，+z 是正面 */
export type Lot = {
  k: Kit
  rest: (shape: Soup | THREE.BufferGeometry, color: string, x: number, z: number, h: number, rx?: number, ry?: number, rz?: number) => void
  base: (r0: number, r1: number, top: number, n: number) => void
  solid: (x: number, z: number, r: number) => void
  pad: (x: number, y: number, z: number, r: number, rim?: number) => void
  door: (key: string, color: string, x: number, y: number, z: number, w?: number, h?: number) => Doorway
  steps: (x: number, top: number, z: number, w?: number) => number
  path: (x: number, z: number, n: number) => void
}
export type Doorway = { leaf: THREE.Mesh; entry: { out: THREE.Vector3; in: THREE.Vector3 } }
export type Tone = { roof: string; wall: string; accent: string; door: string; trim: string }
/** top 是最高點的本地高度 */
type House = (l: Lot, c: Tone, glow: number, key: string) => { door: Doorway; top: number }

const STONE = '#e6d6d0', PAVER = '#f4eae0', WOOD = '#b98464', PLANK = '#d3a37d', GOLD = '#f3bd58', WHITE = '#fff6ea', DARK = '#22384a', LEAF = ['#5fb08a', '#7cc58f', '#4ba685']
export const tones: Tone[] = [
  { roof: '#2f5c7c', wall: '#fff6ea', accent: '#ef7560', door: '#5fb08a', trim: '#b98464' },
  { roof: '#ef7560', wall: '#f7e6cf', accent: '#2f5c7c', door: '#2f5c7c', trim: '#d3a37d' },
  { roof: '#5fa588', wall: '#fff6ea', accent: '#f3bd58', door: '#ef7560', trim: '#b98464' },
  { roof: '#7d6b9e', wall: '#fbeee0', accent: '#f3a091', door: '#3f8f95', trim: '#a97b5f' },
  { roof: '#3f8f95', wall: '#fff1dc', accent: '#ef7560', door: '#e0a43c', trim: '#b98464' },
  { roof: '#d58a4e', wall: '#f3ead9', accent: '#3f8f95', door: '#7d6b9e', trim: '#d3a37d' },
]

/** 檯面高度 */
const FLOOR = 0.047
/** 平台、外圈的踏點、門前的石階 */
export const yard = (l: Lot, sides = 14) => {
  l.base(0.35, 0.39, FLOOR, sides)
  l.pad(0, FLOOR + 0.006, 0, 0.35, 0.1)
  // 檯面是平的、星球是圓的，越靠近邊緣離球心越遠，外圈另外補一圈
  for (let i = 0; i < 12; i++) l.pad(Math.sin(i * 0.5236) * 0.28, FLOOR + 0.006, Math.cos(i * 0.5236) * 0.28, 0.08)
  l.path(0, l.steps(0, FLOOR + 0.003, 0.342, 0.15) + 0.05, 1)
}
const lantern = (k: Kit, glow: number, x: number, y: number, z: number, color = '#ffe2a6', s = 1) => {
  k.add(cyl(0.016 * s, 0.013 * s, 0.032 * s, 6), color, x, y, z, 0, 0, 0, glow)
  k.add(cone(0.021 * s, 0.016 * s, 6), DARK, x, y + 0.024 * s, z).add(cyl(0.013 * s, 0.013 * s, 0.006, 6), DARK, x, y - 0.018 * s, z)
}
const pot = (l: Lot, x: number, z: number, color: string, tall = 0.03) => {
  l.k.add(cyl(0.024, 0.017, 0.034, 7), '#cf8468', x, FLOOR + 0.017, z).add(ball(0.026, 0), color, x, FLOOR + 0.034 + tall * 0.5, z)
  l.solid(x, z, 0.024)
}
const crate = (l: Lot, x: number, y: number, z: number, s: number, ry = 0) => {
  l.k.add(box(s, s, s), PLANK, x, y + s / 2, z, 0, ry)
  for (const h of [0.12, 0.88]) l.k.add(box(s + 0.006, s * 0.14, s + 0.006), WOOD, x, y + s * h, z, 0, ry)
}
const barrel = (l: Lot, x: number, z: number, color = WOOD) => {
  l.k.add(cyl(0.034, 0.028, 0.034, 9), color, x, FLOOR + 0.017, z).add(cyl(0.028, 0.034, 0.034, 9), color, x, FLOOR + 0.051, z)
  l.k.add(cyl(0.035, 0.035, 0.007, 9), DARK, x, FLOOR + 0.034, z)
  l.solid(x, z, 0.036)
}
/** 四面斜的屋頂，四個角微微翹起。底 w × d，頂 tw × td */
const hip = (w: number, d: number, tw: number, td: number, h: number, lift = 0) => {
  const o: number[] = []
  const low = [[w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2], [-w / 2, d / 2]], high = [[tw / 2, td / 2], [tw / 2, -td / 2], [-tw / 2, -td / 2], [-tw / 2, td / 2]]
  for (let i = 0; i < 4; i++) {
    const [ax, az] = low[i], [bx, bz] = low[(i + 1) % 4], [cx, cz] = high[i], [ex, ez] = high[(i + 1) % 4]
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, nx = (cx + ex) / 2, nz = (cz + ez) / 2
    o.push(ax, lift, az, mx, 0, mz, cx, h, cz, mx, 0, mz, nx, h, nz, cx, h, cz, mx, 0, mz, ex, h, ez, nx, h, nz, mx, 0, mz, bx, lift, bz, ex, h, ez)
    o.push(mx, 0, mz, ax, lift, az, 0, 0.012, 0, bx, lift, bz, mx, 0, mz, 0, 0.012, 0) // 屋簷的底面
  }
  return tris(o)
}

/** 溫室：四面玻璃，看得到裡面的葉子 */
const greenhouse: House = (l, c, glow, key) => {
  const { k } = l, w = 0.36, d = 0.42, z0 = -0.03, wall = 0.17, y0 = FLOOR + 0.055, eave = y0 + wall, rise = 0.15, frame = WHITE
  yard(l)
  k.add(box(w + 0.02, 0.055, d + 0.02), '#d8806a', 0, FLOOR + 0.0275, z0)
  k.add(box(w + 0.036, 0.012, d + 0.036), PAVER, 0, FLOOR + 0.058, z0)
  for (const z of [-0.17, -0.06, 0.05]) for (const x of [-0.1, 0.1]) l.solid(x, z, 0.1)
  const glass = '#bfe2da', panes = 4, step = d / panes, tilt = Math.atan2(rise, w / 2), len = Math.hypot(rise, w / 2)
  /** 玻璃後面的葉子：貼在玻璃外側薄薄一層，晚上會變成剪影 */
  const leaf = (x: number, y: number, z: number, ry: number, s: number, i: number) =>
    k.add(tris([-0.022 * s, 0, 0, 0.022 * s, 0, 0, 0, 0.09 * s, 0]), LEAF[i % 3], x, y, z, 0, ry, ((i * 7) % 5 - 2) * 0.16)
  for (const s of [1, -1]) {
    for (let i = 0; i < panes; i++) {
      const z = z0 - d / 2 + step * (i + 0.5)
      k.add(box(0.006, wall, step - 0.012), glass, s * (w / 2 - 0.004), y0 + wall / 2, z, 0, 0, 0, glow)
      for (let j = 0; j < 3; j++) leaf(s * (w / 2 + 0.001), y0 + 0.008, z + (j - 1) * 0.028, (s * Math.PI) / 2, 0.75 + ((i * 3 + j * 5) % 4) * 0.22, i + j)
      // 屋頂玻璃，其中一片撐開通風
      const open = i === (s > 0 ? 1 : 2) ? 0.22 : 0
      k.add(box(len - 0.01, 0.006, step - 0.012), glass, s * (w / 4), eave + rise / 2 + open * 0.06, z, 0, 0, -s * (tilt - open * 0.7), glow)
    }
    for (let i = 0; i <= panes; i++) {
      const z = z0 - d / 2 + step * i
      k.add(box(0.012, wall, 0.012), frame, s * (w / 2), y0 + wall / 2, z)
      k.add(box(len + 0.01, 0.012, 0.012), frame, s * (w / 4), eave + rise / 2 + 0.003, z, 0, 0, -s * tilt)
    }
    for (const y of [wall * 0.55, wall]) k.add(box(0.014, 0.012, d + 0.012), frame, s * (w / 2), y0 + y, z0)
    const zf = z0 + s * (d / 2)
    k.add(gable(0.006, w - 0.02, rise - 0.01), glass, 0, eave, zf - s * 0.004, 0, Math.PI / 2, 0, glow)
    k.add(box(0.01, rise, 0.01), frame, 0, eave + rise / 2, zf)
    k.add(box(w + 0.012, 0.012, 0.014), frame, 0, eave, zf)
  }
  const front = z0 + d / 2
  k.add(box(w - 0.02, wall, 0.006), glass, 0, y0 + wall / 2, z0 - d / 2 + 0.004, 0, 0, 0, glow)
  for (const s of [1, -1]) {
    k.add(box(0.1, wall, 0.006), glass, s * 0.125, y0 + wall / 2, front - 0.004, 0, 0, 0, glow)
    for (let j = 0; j < 3; j++) leaf(s * 0.125 + (j - 1) * 0.03, y0 + 0.008, front + 0.001, 0, 0.8 + ((j * 5) % 3) * 0.3, j)
  }
  k.add(box(0.026, 0.02, d + 0.05), c.roof, 0, eave + rise + 0.008, z0)
  k.add(ball(0.016, 0), c.accent, 0, eave + rise + 0.03, front + 0.02)
  k.add(box(0.15, 0.2, 0.02), frame, 0, FLOOR + 0.1, front - 0.002)
  const door = l.door(key, c.door, 0, FLOOR + 0.002, front + 0.012, 0.108, 0.15)
  // 門前的花盆與花台
  pot(l, -0.13, 0.25, c.accent); pot(l, 0.13, 0.25, GOLD); pot(l, 0.18, 0.22, LEAF[1], 0.05)
  for (const s of [1, -1]) {
    k.add(box(0.05, 0.035, 0.24), WOOD, s * 0.235, FLOOR + 0.0175, -0.04)
    for (let i = 0; i < 6; i++) k.add(ball(0.021, 0), [c.accent, LEAF[0], GOLD, LEAF[1]][i % 4], s * 0.235, FLOOR + 0.045, -0.14 + i * 0.04)
    l.solid(s * 0.235, -0.1, 0.05); l.solid(s * 0.235, 0.02, 0.05)
  }
  return { door, top: eave + rise + 0.04 }
}

/** 鐘塔：四面都有鐘，晚上鐘面會亮 */
const clockTower: House = (l, c, glow, key) => {
  const { k } = l, y = FLOOR
  yard(l, 12)
  k.add(box(0.31, 0.04, 0.31), STONE, 0, y + 0.02, -0.03).add(box(0.27, 0.46, 0.27), c.wall, 0, y + 0.25, -0.03)
  l.solid(0, -0.03, 0.2)
  for (const sx of [1, -1]) for (const sz of [1, -1]) for (let i = 0; i < 6; i++) // 牆角的砌石
    k.add(box(i % 2 ? 0.05 : 0.036, 0.062, i % 2 ? 0.036 : 0.05), c.trim, sx * 0.124, y + 0.075 + i * 0.077, -0.03 + sz * 0.124)
  k.add(box(0.31, 0.024, 0.31), c.trim, 0, y + 0.49, -0.03)
  k.add(box(0.28, 0.2, 0.28), c.accent, 0, y + 0.6, -0.03).add(box(0.33, 0.026, 0.33), WHITE, 0, y + 0.71, -0.03)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, s = Math.sin(a), n = Math.cos(a)
    const put = (g: Soup | THREE.BufferGeometry, color: string, dx: number, dy: number, out: number, rz = 0, id = 0, rx = 0) =>
      k.add(g, color, s * out + n * dx, y + 0.6 + dy, -0.03 + n * out - s * dx, rx, a, rz, id)
    // 圓盤要立起來：先繞 x 轉 90 度，再面向外側
    const face = cyl(0.074, 0.074, 0.016, 18)
    for (let j = 0; j < face.length; j += 3) { const t = face[j + 1]; face[j + 1] = -face[j + 2]; face[j + 2] = t }
    put(face, '#fff3d6', 0, 0, 0.144, 0, glow)
    put(ring(0.076, 0.008, 18), GOLD, 0, 0, 0.15)
    for (let j = 0; j < 4; j++) put(box(0.007, 0.014, 0.004), DARK, Math.sin(j * 1.5708) * 0.058, Math.cos(j * 1.5708) * 0.058, 0.153, -j * 1.5708)
    put(box(0.009, 0.044, 0.004), DARK, Math.sin(-1.05) * 0.019, Math.cos(-1.05) * 0.019, 0.155, 1.05)
    put(box(0.006, 0.058, 0.004), DARK, Math.sin(1.05) * 0.026, Math.cos(1.05) * 0.026, 0.157, -1.05)
  }
  k.add(hip(0.37, 0.37, 0.05, 0.05, 0.2, 0.012), c.roof, 0, y + 0.72, -0.03)
  k.add(hip(0.07, 0.07, 0.004, 0.004, 0.09), c.roof, 0, y + 0.915, -0.03)
  k.add(ball(0.018, 1), GOLD, 0, y + 1.01, -0.03).add(cyl(0.004, 0.004, 0.06, 4), GOLD, 0, y + 1.04, -0.03)
  for (const [h, s] of [[0.27, 0.05], [0.39, 0.05]]) windowAt(k, glow, c.trim, 0, y + h, 0.109, s, 0.06)
  for (const s of [1, -1]) windowAt(k, glow, c.trim, s * 0.139, y + 0.32, -0.03, 0.05, 0.07, (s * Math.PI) / 2)
  // 門廊
  k.add(box(0.17, 0.19, 0.06), c.wall, 0, y + 0.095, 0.13)
  roofX(k, c.roof, 0.2, 0.11, 0.06, 0, y + 0.19, 0.135)
  l.solid(0, 0.09, 0.09)
  const door = l.door(key, c.door, 0, y + 0.002, 0.162)
  for (const s of [1, -1]) {
    k.add(cyl(0.006, 0.008, 0.12, 5), DARK, s * 0.15, y + 0.06, 0.24)
    lantern(k, glow, s * 0.15, y + 0.14, 0.24)
    l.solid(s * 0.15, 0.24, 0.014)
    k.add(box(0.1, 0.034, 0.04), WOOD, s * 0.23, y + 0.017, 0.13)
    for (let i = 0; i < 4; i++) k.add(ball(0.019, 0), i % 2 ? c.accent : LEAF[i % 3], s * 0.23 - 0.036 + i * 0.024, y + 0.044, 0.13)
    l.solid(s * 0.23, 0.13, 0.05)
  }
  return { door, top: y + 1.07 }
}

/** 小雨遮：屋脊朝正面 */
function roofX(k: Kit, color: string, w: number, d: number, h: number, x: number, y: number, z: number) {
  const a = Math.atan2(h, w / 2), len = Math.hypot(h, w / 2) + 0.02
  k.add(gable(d - 0.03, w - 0.03, h - 0.01), WHITE, x, y, z, 0, Math.PI / 2)
  for (const s of [1, -1]) k.add(box(len, 0.014, d), color, x + (s * w) / 4, y + h / 2 + 0.004, z, 0, 0, -s * a)
}

/** 樹屋：門開在樹幹裡，房間架在樹上 */
const treeHouse: House = (l, c, glow, key) => {
  const { k } = l, y = FLOOR, bark = '#a87a60', deep = '#94684f'
  yard(l, 11)
  k.add(cyl(0.125, 0.18, 0.2, 9, 0.35), bark, 0, y + 0.1, -0.05).add(cyl(0.1, 0.125, 0.28, 9, 0.35), bark, 0, y + 0.34, -0.05)
  l.solid(0, -0.05, 0.19)
  for (const a of [1.1, 1.9, 2.8, 3.7, 4.5, 5.2]) { // 樹根
    k.add(cone(0.05, 0.2, 5), a > 3 ? deep : bark, Math.sin(a) * 0.17, y + 0.05, -0.05 + Math.cos(a) * 0.17, Math.cos(a) * -1.05, 0, Math.sin(a) * 1.05)
  }
  k.add(box(0.15, 0.2, 0.06), deep, 0, y + 0.1, 0.105)
  roofX(k, c.roof, 0.19, 0.12, 0.055, 0, y + 0.19, 0.125)
  l.solid(0, 0.09, 0.075)
  const door = l.door(key, c.door, 0, y + 0.002, 0.138, 0.1, 0.15)
  lantern(k, glow, 0.1, y + 0.17, 0.15)
  // 樹上的平台
  const h = y + 0.47
  k.add(cyl(0.3, 0.29, 0.022, 10), PLANK, 0, h, -0.03)
  for (let i = 0; i < 5; i++) { // 斜撐
    const a = i * 1.2566 + 0.63
    k.add(cyl(0.01, 0.012, 0.24, 5), WOOD, Math.sin(a) * 0.17, h - 0.09, -0.04 + Math.cos(a) * 0.17, Math.cos(a) * 0.86, 0, -Math.sin(a) * 0.86)
  }
  for (let i = 0; i < 10; i++) {
    const a = i * 0.6283 + 0.314, b = a + 0.314
    k.add(cyl(0.006, 0.007, 0.075, 5), WOOD, Math.sin(a) * 0.282, h + 0.045, -0.03 + Math.cos(a) * 0.282)
    if (i !== 0) for (const t of [0.04, 0.076]) k.add(box(0.176, 0.007, 0.007), t > 0.05 ? c.trim : PLANK, Math.sin(b) * 0.268, h + t, -0.03 + Math.cos(b) * 0.268, 0, b)
  }
  k.add(box(0.27, 0.17, 0.22), c.wall, 0, h + 0.095, -0.06)
  for (const sx of [1, -1]) for (const sz of [1, -1]) k.add(box(0.018, 0.17, 0.018), c.trim, sx * 0.135, h + 0.095, -0.06 + sz * 0.11)
  k.add(gable(0.27, 0.22, 0.12), c.wall, 0, h + 0.18, -0.06)
  roof(k, c.roof, c.accent, 0.29, 0.22, 0.12, 0, h + 0.18, -0.06, 0.05)
  windowAt(k, glow, c.trim, -0.06, h + 0.1, 0.052, 0.07, 0.07)
  windowAt(k, glow, c.trim, 0.137, h + 0.1, -0.06, 0.06, 0.07, Math.PI / 2)
  windowAt(k, glow, c.trim, -0.137, h + 0.1, -0.06, 0.06, 0.07, -Math.PI / 2)
  k.add(box(0.07, 0.13, 0.012), c.door, 0.06, h + 0.076, 0.052).add(ball(0.006, 0), GOLD, 0.085, h + 0.075, 0.061)
  lantern(k, glow, 0.24, h + 0.1, 0.1)
  // 梯子
  for (const s of [1, -1]) k.add(box(0.01, 0.5, 0.01), WOOD, 0.215 + s * 0.028, y + 0.23, 0.235, -0.12)
  for (let i = 0; i < 9; i++) k.add(box(0.06, 0.008, 0.01), PLANK, 0.215, y + 0.03 + i * 0.05, 0.258 - i * 0.006)
  l.solid(0.215, 0.25, 0.035)
  // 樹冠
  const crown: [number, number, number, number][] = [[-0.24, 0.24, -0.2, 0.15], [0.25, 0.27, -0.2, 0.14], [0, 0.4, -0.24, 0.18], [-0.16, 0.42, -0.1, 0.13], [0.17, 0.44, -0.12, 0.13], [0, 0.55, -0.1, 0.14]]
  const greens = ['#7cc58f', '#63b48c', '#8fd09a']
  crown.forEach(([x, dy, z, r], i) => k.add(ball(r, 1), greens[i % 3], x, h + dy, z, i, i * 2))
  k.add(ball(0.02, 0), c.accent, 0.2, h + 0.38, -0.02).add(ball(0.02, 0), c.accent, -0.2, h + 0.33, -0.06).add(ball(0.018, 0), c.accent, 0.04, h + 0.62, 0.02)
  pot(l, -0.18, 0.2, c.accent)
  return { door, top: h + 0.7 }
}

/** 碼頭倉庫：拱形屋頂、吊臂、一堆木箱 */
const warehouse: House = (l, c, glow, key) => {
  const { k } = l, y = FLOOR, w = 0.54, d = 0.32, z0 = -0.05, wall = 0.17, front = z0 + d / 2
  yard(l, 16)
  k.add(box(w + 0.02, 0.03, d + 0.02), STONE, 0, y + 0.015, z0).add(box(w, wall, d), c.accent, 0, y + 0.03 + wall / 2, z0)
  for (const x of [-0.17, 0, 0.17]) l.solid(x, z0, 0.165)
  const top = y + 0.03 + wall, n = 6, r = d / 2 + 0.03, flat = 0.82
  for (let i = 0; i <= 18; i++) for (const s of [1, -1]) k.add(box(0.007, wall, 0.008), c.trim, -w / 2 + 0.01 + (i * (w - 0.02)) / 18, y + 0.03 + wall / 2, z0 + s * (d / 2))
  for (let i = 0; i < n; i++) { // 拱頂：一片片浪板
    const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI, za = Math.cos(a) * r, ya = Math.sin(a) * r * flat, zb = Math.cos(b) * r, yb = Math.sin(b) * r * flat
    k.add(box(w + 0.06, 0.014, Math.hypot(za - zb, ya - yb) + 0.008), i % 2 ? c.roof : c.roof, 0, top + (ya + yb) / 2, z0 + (za + zb) / 2, Math.atan2(ya - yb, zb - za) + Math.PI)
  }
  for (const s of [1, -1]) { // 兩端的半圓牆
    const fan: number[] = []
    for (let i = 0; i < n; i++) {
      const p = [0, Math.sin((i / n) * Math.PI) * (r - 0.012) * flat, Math.cos((i / n) * Math.PI) * (r - 0.012)], q = [0, Math.sin(((i + 1) / n) * Math.PI) * (r - 0.012) * flat, Math.cos(((i + 1) / n) * Math.PI) * (r - 0.012)]
      fan.push(0, 0, 0, ...(s > 0 ? [...q, ...p] : [...p, ...q]))
    }
    k.add(tris(fan), c.wall, (s * w) / 2 - s * 0.002, top, z0)
    k.add(ring(0.036, 0.007, 12).rotateY(Math.PI / 2), c.trim, (s * w) / 2, top + 0.06, z0)
    const eye = cyl(0.034, 0.034, 0.01, 12)
    for (let j = 0; j < eye.length; j += 3) { const t = eye[j]; eye[j] = eye[j + 1]; eye[j + 1] = -t }
    k.add(eye, GLASS, (s * w) / 2, top + 0.06, z0, 0, 0, 0, glow)
  }
  k.add(box(w + 0.07, 0.016, 0.03), c.trim, 0, top + r * flat + 0.008, z0)
  for (const s of [1, -1]) windowAt(k, glow, WHITE, s * 0.185, y + 0.125, front + 0.005, 0.085, 0.065)
  // 大門與吊臂
  k.add(box(0.2, 0.2, 0.03), WHITE, 0, y + 0.1, front + 0.005)
  const door = l.door(key, c.door, 0, y + 0.002, front + 0.024, 0.15, 0.165)
  k.add(box(0.24, 0.13, 0.05), c.accent, 0, top + 0.04, front - 0.02)
  roofX(k, c.roof, 0.27, 0.1, 0.075, 0, top + 0.1, front - 0.01)
  k.add(box(0.016, 0.016, 0.16), WOOD, 0, top + 0.105, front + 0.05).add(cyl(0.0025, 0.0025, 0.07, 4), DARK, 0, top + 0.066, front + 0.118).add(ring(0.011, 0.0035, 8), DARK, 0, top + 0.026, front + 0.118)
  lantern(k, glow, 0.125, y + 0.19, front + 0.024); lantern(k, glow, -0.125, y + 0.19, front + 0.024)
  // 貨物
  crate(l, 0.2, y, 0.19, 0.07, 0.3); crate(l, 0.265, y, 0.13, 0.058, -0.2); crate(l, 0.205, y + 0.07, 0.185, 0.05, 0.9)
  l.solid(0.2, 0.19, 0.05); l.solid(0.265, 0.13, 0.042)
  barrel(l, -0.2, 0.19); barrel(l, -0.255, 0.145, PLANK)
  return { door, top: top + r * flat + 0.04 }
}

/** 鐘亭：下面是八角小屋，上面掛著一口鐘 */
const bellPavilion: House = (l, c, glow, key) => {
  const { k } = l, y = FLOOR, turn = Math.PI / 8, z0 = -0.03, flat = Math.cos(turn)
  yard(l, 16)
  k.add(cyl(0.225, 0.235, 0.03, 8, turn), STONE, 0, y + 0.015, z0).add(cyl(0.195, 0.205, 0.23, 8, turn), c.wall, 0, y + 0.145, z0)
  l.solid(0, z0, 0.21)
  for (let i = 0; i < 8; i++) {
    const a = i * 0.7854 + turn
    k.add(cyl(0.012, 0.013, 0.24, 6), c.accent, Math.sin(a) * 0.203, y + 0.15, z0 + Math.cos(a) * 0.203)
  }
  for (const i of [1, 2, 6, 7]) { const a = i * 0.7854; windowAt(k, glow, c.trim, Math.sin(a) * 0.2 * flat, y + 0.15, z0 + Math.cos(a) * 0.2 * flat, 0.062, 0.08, a) }
  /** 八角的飛簷：越往外越平 */
  const eaves = (r: number, h: number, s: number) => {
    k.add(cyl(r * 0.72, r, 0.035 * s, 8, turn), c.roof, 0, h, z0).add(cyl(r * 0.42, r * 0.72, 0.065 * s, 8, turn), c.roof, 0, h + 0.05 * s, z0)
    k.add(cyl(r + 0.004, r - 0.006, 0.01, 8, turn), GOLD, 0, h - 0.019 * s, z0)
    for (let i = 0; i < 8; i++) { const a = i * 0.7854 + turn; k.add(ball(0.013 * s, 0), GOLD, Math.sin(a) * r, h - 0.004, z0 + Math.cos(a) * r) }
  }
  eaves(0.31, y + 0.275, 1)
  const h = y + 0.36
  k.add(cyl(0.15, 0.16, 0.024, 8, turn), WHITE, 0, h, z0)
  for (let i = 0; i < 8; i++) {
    const a = i * 0.7854 + turn, b = a + 0.3927
    k.add(cyl(0.0095, 0.0095, 0.2, 6), c.accent, Math.sin(a) * 0.132, h + 0.11, z0 + Math.cos(a) * 0.132)
    k.add(box(0.1, 0.008, 0.008), c.accent, Math.sin(b) * 0.122, h + 0.055, z0 + Math.cos(b) * 0.122, 0, b)
  }
  k.add(cyl(0.004, 0.004, 0.05, 5), DARK, 0, h + 0.19, z0)
  k.add(cyl(0.02, 0.05, 0.05, 10), GOLD, 0, h + 0.145, z0).add(cyl(0.05, 0.062, 0.05, 10), GOLD, 0, h + 0.095, z0).add(cyl(0.066, 0.066, 0.01, 10), '#dca24a', 0, h + 0.068, z0).add(ball(0.013, 0), DARK, 0, h + 0.058, z0)
  eaves(0.24, h + 0.225, 0.9)
  k.add(cone(0.1, 0.12, 8, turn), c.roof, 0, h + 0.35, z0).add(ball(0.022, 1), GOLD, 0, h + 0.415, z0).add(ball(0.013, 1), GOLD, 0, h + 0.445, z0)
  k.add(box(0.15, 0.2, 0.03), c.trim, 0, y + 0.1, z0 + 0.186)
  const door = l.door(key, c.door, 0, y + 0.002, z0 + 0.206, 0.108, 0.155)
  for (const s of [1, -1]) {
    lantern(k, glow, s * 0.21, y + 0.215, z0 + 0.19, '#ff9a7a', 1.25)
    k.add(cyl(0.0025, 0.0025, 0.03, 4), DARK, s * 0.21, y + 0.258, z0 + 0.19)
    k.add(cyl(0.03, 0.036, 0.06, 8), STONE, s * 0.16, y + 0.03, 0.24).add(ball(0.034, 0), LEAF[1], s * 0.16, y + 0.08, 0.24)
    l.solid(s * 0.16, 0.24, 0.034)
  }
  return { door, top: h + 0.47 }
}

/** 工坊：鋸齒屋頂採光，旁邊一根大煙囪 */
const workshop: House = (l, c, glow, key) => {
  const { k } = l, y = FLOOR, w = 0.42, d = 0.3, x0 = -0.05, z0 = -0.05, wall = 0.18, front = z0 + d / 2, brick = '#d8806a'
  yard(l, 14)
  k.add(box(w + 0.02, 0.03, d + 0.02), STONE, x0, y + 0.015, z0).add(box(w, wall, d), brick, x0, y + 0.03 + wall / 2, z0)
  for (const x of [-0.15, -0.05, 0.05]) l.solid(x, z0, 0.155)
  for (let i = 0; i < 22; i++) { // 凸出來的磚
    const s = i % 3 ? 1 : -1
    k.add(box(0.034, 0.013, 0.006), i % 2 ? '#c87058' : '#e39a84', x0 - 0.19 + ((i * 37) % 39) * 0.01, y + 0.05 + ((i * 23) % 14) * 0.011, s > 0 ? front + 0.001 : z0 - d / 2 - 0.001)
  }
  const top = y + 0.03 + wall, tooth = w / 3, rise = 0.11
  k.add(box(w + 0.03, 0.016, d + 0.03), WHITE, x0, top + 0.004, z0)
  for (let i = 0; i < 3; i++) { // 鋸齒：左邊是玻璃，右邊是斜屋頂
    const x = x0 - w / 2 + tooth * i, zf = z0 + d / 2, zb = z0 - d / 2, yb = top + 0.01
    k.add(tris([x, yb, zf, x + tooth, yb, zf, x, yb + rise, zf, x + tooth, yb, zb, x, yb, zb, x, yb + rise, zb]), brick)
    k.add(box(0.008, rise - 0.012, d - 0.02), GLASS, x - 0.001, yb + rise / 2, z0, 0, 0, 0, glow)
    for (let j = 0; j <= 4; j++) k.add(box(0.014, rise, 0.009), WHITE, x, yb + rise / 2, zb + (j * d) / 4)
    k.add(box(Math.hypot(tooth, rise) + 0.022, 0.014, d + 0.034), c.roof, x + tooth / 2, yb + rise / 2 + 0.006, z0, 0, 0, -Math.atan2(rise, tooth))
    k.add(box(0.02, 0.014, d + 0.036), WHITE, x, yb + rise + 0.005, z0)
  }
  // 煙囪
  const cx = 0.235, cz = -0.07
  k.add(box(0.12, 0.05, 0.12), STONE, cx, y + 0.025, cz).add(cyl(0.036, 0.052, 0.6, 9), brick, cx, y + 0.34, cz)
  for (const [h, r] of [[0.1, 0.052], [0.34, 0.046], [0.56, 0.041]]) k.add(cyl(r, r + 0.001, 0.016, 9), WHITE, cx, y + h, cz)
  k.add(cyl(0.05, 0.042, 0.03, 9), c.roof, cx, y + 0.65, cz).add(cyl(0.032, 0.032, 0.004, 9), DARK, cx, y + 0.666, cz)
  l.solid(cx, cz, 0.075)
  // 齒輪招牌
  const gy = top + 0.055, gz = front + 0.016
  k.add(ring(0.04, 0.012, 14), GOLD, x0, gy, gz).add(box(0.075, 0.01, 0.008), GOLD, x0, gy, gz).add(box(0.01, 0.075, 0.008), GOLD, x0, gy, gz)
  for (let i = 0; i < 8; i++) k.add(box(0.017, 0.017, 0.014), GOLD, x0 + Math.sin(i * 0.7854) * 0.057, gy + Math.cos(i * 0.7854) * 0.057, gz, 0, 0, -i * 0.7854)
  k.add(box(0.16, 0.19, 0.03), WHITE, 0, y + 0.095, front + 0.004)
  const door = l.door(key, c.door, 0, y + 0.002, front + 0.024, 0.115, 0.155)
  k.add(box(0.19, 0.012, 0.085), c.roof, 0, y + 0.2, front + 0.045, 0.24)
  windowAt(k, glow, WHITE, -0.165, y + 0.13, front + 0.005, 0.12, 0.085)
  windowAt(k, glow, WHITE, x0 - w / 2 - 0.002, y + 0.13, z0, 0.13, 0.085, -Math.PI / 2)
  windowAt(k, glow, WHITE, 0.115, y + 0.14, front + 0.005, 0.045, 0.06)
  lantern(k, glow, 0.09, y + 0.175, front + 0.04)
  // 門外的材料
  for (let i = 0; i < 5; i++) k.add(cyl(0.014, 0.014, 0.16, 6), i % 2 ? '#8fa6b2' : '#7892a0', -0.22, y + 0.014 + (i > 2 ? 0.025 : 0), 0.15 + (i % 3) * 0.029 + (i > 2 ? 0.014 : 0), 0, 0, Math.PI / 2)
  l.solid(-0.25, 0.18, 0.05); l.solid(-0.19, 0.18, 0.05)
  barrel(l, 0.21, 0.13, c.accent); crate(l, 0.15, y, 0.2, 0.055, 0.4)
  l.solid(0.15, 0.2, 0.04)
  return { door, top: y + 0.7 }
}

/** 石塔：垛口、爬藤、尖頂 */
const stoneTower: House = (l, c, glow, key) => {
  const { k } = l, y = FLOOR, z0 = -0.03, stones = ['#d9cdc8', '#c6b8b8', '#e8ddd6'], rad = (h: number) => 0.225 - h * 0.075
  yard(l, 13)
  k.add(cyl(0.235, 0.25, 0.04, 14), '#c6b8b8', 0, y + 0.02, z0).add(cyl(rad(0.5), rad(0), 0.5, 14), '#d2c5c1', 0, y + 0.25, z0)
  l.solid(0, z0, 0.23)
  for (let i = 0; i < 44; i++) { // 一顆顆凸出來的石頭
    const h = 0.06 + ((i * 29) % 41) * 0.0105, a = i * 2.399
    if (Math.cos(a) > 0.86 && h < 0.24) continue
    const r = rad(h) - 0.004
    k.add(box(0.05 + (i % 3) * 0.01, 0.03, 0.02), stones[i % 3], Math.sin(a) * r, y + h, z0 + Math.cos(a) * r, 0, a)
  }
  const top = y + 0.5
  k.add(cyl(0.232, 0.19, 0.045, 14), '#c6b8b8', 0, top + 0.02, z0).add(cyl(0.226, 0.226, 0.014, 14), '#e8ddd6', 0, top + 0.048, z0)
  for (let i = 0; i < 10; i++) { const a = i * 0.6283; k.add(box(0.07, 0.05, 0.026), stones[i % 3], Math.sin(a) * 0.212, top + 0.078, z0 + Math.cos(a) * 0.212, 0, a) }
  k.add(cyl(0.108, 0.115, 0.17, 10), c.wall, 0, top + 0.13, z0)
  for (const a of [0, 1.8, -1.8]) windowAt(k, glow, c.trim, Math.sin(a) * 0.109, top + 0.14, z0 + Math.cos(a) * 0.109, 0.042, 0.06, a)
  k.add(cyl(0.1, 0.16, 0.045, 10), c.roof, 0, top + 0.232, z0).add(cone(0.1, 0.19, 10), c.roof, 0, top + 0.345, z0)
  k.add(cyl(0.004, 0.004, 0.1, 4), WOOD, 0, top + 0.47, z0).add(tris([0, 0.03, 0.001, 0, -0.012, 0.001, 0.085, 0.006, 0.001, 0, -0.012, -0.001, 0, 0.03, -0.001, 0.085, 0.006, -0.001]), c.accent, 0.003, top + 0.49, z0)
  for (const [a, h] of [[0.75, 0.3], [-0.7, 0.36], [0.05, 0.36], [2.2, 0.3], [-2, 0.26]]) { const r = rad(h) - 0.003; windowAt(k, glow, c.trim, Math.sin(a) * r, y + h, z0 + Math.cos(a) * r, 0.034, 0.072, a) }
  // 爬藤
  for (let i = 0; i < 15; i++) { const h = 0.03 + i * 0.026, a = -1.25 + Math.sin(i * 1.7) * 0.16 + i * 0.012, r = rad(h) + 0.004; k.add(ball(0.03 - i * 0.0009, 0), i % 5 === 3 ? c.accent : LEAF[i % 3], Math.sin(a) * r, y + h, z0 + Math.cos(a) * r, i, i) }
  k.add(box(0.17, 0.2, 0.06), stones[1], 0, y + 0.1, z0 + 0.2)
  k.add(cyl(0.085, 0.085, 0.06, 12).map((v, j, o) => (j % 3 === 1 ? o[j + 1] : j % 3 === 2 ? -o[j - 1] : v)), stones[1], 0, y + 0.2, z0 + 0.2)
  l.solid(0, z0 + 0.15, 0.085)
  const door = l.door(key, c.door, 0, y + 0.002, z0 + 0.232, 0.112, 0.155)
  for (const s of [1, -1]) {
    k.add(box(0.012, 0.012, 0.05), DARK, s * 0.115, y + 0.15, z0 + 0.21)
    lantern(k, glow, s * 0.115, y + 0.165, z0 + 0.24)
  }
  barrel(l, 0.22, 0.17); pot(l, -0.19, 0.2, c.accent); pot(l, -0.24, 0.15, LEAF[0], 0.05)
  return { door, top: top + 0.54 }
}

/** 茶屋：架高的外廊、紙門、兩層翹角屋頂 */
const teaHouse: House = (l, c, glow, key) => {
  const { k } = l, z0 = -0.05, w = 0.38, d = 0.25, frame = '#8a5f4c', deck = FLOOR + 0.034, front = z0 + d / 2, paper = '#fff4df'
  yard(l, 16)
  // 外廊
  k.add(box(0.54, 0.014, 0.4), PLANK, 0, deck - 0.007, z0 + 0.01)
  for (const x of [-0.25, -0.085, 0.085, 0.25]) for (const z of [-0.18, 0.18]) k.add(box(0.026, 0.026, 0.026), STONE, x, FLOOR + 0.011, z0 + 0.01 + z)
  for (let i = 0; i < 9; i++) k.add(box(0.003, 0.002, 0.4), WOOD, -0.24 + i * 0.06, deck + 0.0005, z0 + 0.01)
  k.add(box(0.17, 0.02, 0.05), PAVER, 0, FLOOR + 0.01, 0.185)
  for (const x of [-0.16, 0, 0.16]) for (const z of [-0.12, 0]) l.pad(x, deck, z0 + 0.06 + z, 0.13)
  for (const x of [-0.2, -0.12, -0.04, 0.04, 0.12, 0.2]) l.pad(x, deck, 0.115, 0.05)
  for (const x of [-0.11, 0, 0.11]) l.solid(x, z0, 0.128)
  k.add(box(w, 0.19, d), c.wall, 0, deck + 0.095, z0)
  for (const x of [-w / 2, -0.075, 0.075, w / 2]) for (const s of [1, -1]) k.add(box(0.016, 0.19, 0.016), frame, x, deck + 0.095, z0 + (s * d) / 2)
  /** 紙門：木格子後面透光 */
  const shoji = (x: number, z: number, ry: number, wide: number) => {
    const a = Math.cos(ry), b = Math.sin(ry), put = (g: Soup, color: string, dx: number, dy: number, out: number, id = 0) => k.add(g, color, x + a * dx + b * out, deck + 0.088 + dy, z - b * dx + a * out, 0, ry, 0, id)
    put(box(wide, 0.15, 0.006), paper, 0, 0, 0.002, glow)
    for (let i = 0; i <= 4; i++) put(box(0.0045, 0.15, 0.007), frame, (i / 4 - 0.5) * wide, 0, 0.005)
    for (let i = 0; i <= 4; i++) put(box(wide, 0.0045, 0.007), frame, 0, (i / 4 - 0.5) * 0.15, 0.005)
  }
  for (const s of [1, -1]) {
    shoji(s * 0.132, front, 0, 0.098)
    shoji((s * w) / 2, z0, (s * Math.PI) / 2, 0.19)
  }
  k.add(box(0.14, 0.18, 0.014), frame, 0, deck + 0.09, front + 0.001)
  const door = l.door(key, c.door, 0, deck, front + 0.022, 0.105, 0.15)
  // 廊柱
  for (const x of [-0.24, 0.24]) for (const z of [-0.155, 0.175]) {
    k.add(cyl(0.009, 0.01, 0.2, 6), c.accent, x, deck + 0.1, z0 + 0.01 + z)
    l.solid(x, z0 + 0.01 + z, 0.011)
  }
  const eave = deck + 0.195
  k.add(hip(0.66, 0.52, 0.32, 0.19, 0.095, 0.034), c.roof, 0, eave, z0 + 0.01)
  k.add(box(0.31, 0.055, 0.175), c.wall, 0, eave + 0.11, z0 + 0.01)
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) k.add(box(0.036, 0.026, 0.006), paper, -0.112 + i * 0.056, eave + 0.115, z0 + 0.01 + s * 0.089, 0, 0, 0, glow)
  k.add(hip(0.46, 0.33, 0.22, 0.012, 0.115, 0.03), c.roof, 0, eave + 0.135, z0 + 0.01)
  k.add(box(0.25, 0.018, 0.024), frame, 0, eave + 0.254, z0 + 0.01)
  for (const s of [1, -1]) {
    k.add(ball(0.015, 0), GOLD, s * 0.128, eave + 0.264, z0 + 0.01)
    k.add(cyl(0.002, 0.002, 0.035, 4), DARK, s * 0.15, eave - 0.018, 0.155)
    lantern(k, glow, s * 0.15, eave - 0.052, 0.155, '#ff8a6c', 1.3)
  }
  // 小石燈與盆栽
  k.add(cyl(0.018, 0.026, 0.05, 6), STONE, 0.24, FLOOR + 0.025, 0.2).add(box(0.036, 0.026, 0.036), '#ffe2a6', 0.24, FLOOR + 0.062, 0.2, 0, 0, 0, glow).add(hip(0.07, 0.07, 0.01, 0.01, 0.026, 0.006), STONE, 0.24, FLOOR + 0.075, 0.2)
  l.solid(0.24, 0.2, 0.03)
  pot(l, -0.23, 0.21, LEAF[2], 0.05)
  return { door, top: eave + 0.29 }
}

export const houses: { kind: string; build: House }[] = [
  { kind: 'greenhouse', build: greenhouse },
  { kind: 'clocktower', build: clockTower },
  { kind: 'treehouse', build: treeHouse },
  { kind: 'warehouse', build: warehouse },
  { kind: 'bellpavilion', build: bellPavilion },
  { kind: 'workshop', build: workshop },
  { kind: 'stonetower', build: stoneTower },
  { kind: 'teahouse', build: teaHouse },
]

const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h ^ (h >>> 13)) >>> 0
}
/**
 * 由 slug 決定外型和配色。只避開比自己早的鄰居，所以之後新增專案，舊的房子不會變樣。
 * dirs 是每個專案的空地方向。
 */
export function choose(slugs: string[], dirs: THREE.Vector3[]) {
  const out: { kind: number; tone: number }[] = []
  slugs.forEach((slug, i) => {
    const h = hash(slug), near = out.filter((_, j) => i - j < 4 || dirs[j].angleTo(dirs[i]) < 0.95)
    let kind = h % houses.length, tone = (h >>> 8) % tones.length
    for (let n = 0; n < houses.length && near.some((o) => o.kind === kind); n++) kind = (kind + 1) % houses.length
    for (let n = 0; n < tones.length && near.slice(-3).some((o) => o.tone === tone); n++) tone = (tone + 1) % tones.length
    out.push({ kind, tone })
  })
  return out
}

/** 招牌：全部畫在同一張圖上，整顆星球只要畫一次 */
export type Sign = { title: string; titleLines?: string[]; language?: string }
export function signSheet(items: Sign[]) {
  const W = 512, H = 208, cols = items.length > 1 ? 2 : 1, rows = Math.ceil(items.length / cols), font = "'Chiron GoRound TC Variable', sans-serif"
  const canvas = document.createElement('canvas')
  canvas.width = W * cols
  canvas.height = H * rows
  const g = canvas.getContext('2d')!
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  /** 斷在詞和詞之間，不會把「考試」拆開 */
  const words = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null
  const split = (text: string) => text.split(/(\s+)/).flatMap((t) => (/^[\x20-\x7e]*$/.test(t) || !words ? [t] : [...words.segment(t)].map((w) => w.segment)))
  const wrap = (text: string, max: number) => {
    const lines: string[] = []
    let line = ''
    for (const word of split(text)) {
      if (!line || g.measureText(line + word.trimEnd()).width <= max) { line += line ? word : word.trimStart(); continue }
      lines.push(line.trimEnd())
      line = word.trimStart()
    }
    if (line.trim()) lines.push(line.trimEnd())
    return lines
  }
  const draw = () => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    items.forEach((item, i) => {
      const x = (i % cols) * W, y = Math.floor(i / cols) * H, room = H - (item.language ? 92 : 48)
      g.fillStyle = '#fff6e6'
      g.fillRect(x, y, W, H)
      g.strokeStyle = '#e3c9a6'
      g.lineWidth = 5
      g.strokeRect(x + 12, y + 12, W - 24, H - 24)
      let size = 78, lines: string[] = []
      for (; size >= 30; size -= 4) {
        g.font = `700 ${size}px ${font}`
        lines = item.titleLines?.length ? item.titleLines : wrap(item.title, W - 64)
        if (lines.length * size * 1.18 <= room && lines.every((l) => g.measureText(l).width <= W - 56)) break
      }
      g.fillStyle = '#1f3d54'
      const mid = y + (item.language ? (H - 40) / 2 : H / 2)
      lines.forEach((l, n) => g.fillText(l, x + W / 2, mid + (n - (lines.length - 1) / 2) * size * 1.18, W - 48))
      if (item.language) {
        g.font = `600 28px ${font}`
        g.fillStyle = '#a5694f'
        g.fillText(item.language, x + W / 2, y + H - 42, W - 80)
      }
    })
    map.needsUpdate = true
  }
  draw()
  // 網頁字型載入後再畫一次
  document.fonts?.load(`700 48px ${font}`, items.map((i) => i.title + (i.language ?? '')).join('')).then(draw, () => {})
  /** 第 i 塊招牌在圖上的範圍：左、下、右、上 */
  const uv = (i: number) => [(i % cols) / cols, 1 - (Math.floor(i / cols) + 1) / rows, ((i % cols) + 1) / cols, 1 - Math.floor(i / cols) / rows]
  return { map, uv }
}
