// 建築外殼：島、圓牆、地板、門，四個房間共用
import * as THREE from 'three'
import { C, seeded, type P, type Sculpt } from './sculpt'
import type { Stage } from './stage'

export const deg = Math.PI / 180
/** 圓牆上的位置。a 是角度，0 在正後方，往右為正；ry 讓零件面向圓心 */
export const round = (a: number, r: number) => ({ x: r * Math.sin(a * deg), z: -r * Math.cos(a * deg), ry: -a * deg })
export const roundAt = (a: number, r: number): [number, number] => [r * Math.sin(a * deg), -r * Math.cos(a * deg)]

/** 剖開的圓牆：每一列有內外半徑和顏色，兩端的切面看得到牆厚 */
export function roundWall(
  s: Sculpt, from: number, to: number, n: number,
  rows: { y: number; r: number; t: number; hex?: string; out?: string; cut?: string }[],
) {
  const at = (a: number, r: number, y: number): P => [r * Math.sin(a * deg), y, -r * Math.cos(a * deg)]
  for (let j = 0; j < rows.length - 1; j++) {
    const p = rows[j], q = rows[j + 1]
    for (let i = 0; i < n; i++) {
      const a = from + ((to - from) * i) / n, b = from + ((to - from) * (i + 1)) / n
      if (p.hex) s.face(p.hex, at(a, p.r, p.y), at(b, p.r, p.y), at(b, q.r, q.y), at(a, q.r, q.y), 1, 1, { vary: 0.02 })
      if (p.out) s.face(p.out, at(b, p.r + p.t, p.y), at(a, p.r + p.t, p.y), at(a, q.r + q.t, q.y), at(b, q.r + q.t, q.y), 1, 1, { vary: 0.02 })
      if (j === rows.length - 2) s.face(q.cut ?? p.cut ?? C.cream, at(a, q.r, q.y), at(b, q.r, q.y), at(b, q.r + q.t, q.y), at(a, q.r + q.t, q.y))
    }
    const cut = p.cut ?? C.cream
    s.face(cut, at(from, p.r + p.t, p.y), at(from, p.r, p.y), at(from, q.r, q.y), at(from, q.r + q.t, q.y))
    s.face(cut, at(to, p.r, p.y), at(to, p.r + p.t, p.y), at(to, q.r + q.t, q.y), at(to, q.r, q.y))
  }
}

/** 木地板，沿 x 一條一條鋪。half 給每個深度的半寬，圓的方的都能切 */
export function boards(s: Sculpt, zMin: number, zMax: number, half: (z: number) => number, colors: readonly string[], plank = 0.052, gloss = 0.12) {
  for (let z0 = zMin; z0 < zMax - 0.004; z0 += plank) {
    const z1 = Math.min(zMax, z0 + plank - 0.0016)
    const cuts = [-0.8]
    for (let x = -0.62 + s.rand() * 0.3; x < 0.62; x += 0.2 + s.rand() * 0.16) cuts.push(x)
    cuts.push(0.8)
    for (let i = 0; i < cuts.length - 1; i++) {
      const X = (x: number, z: number) => Math.max(-half(z), Math.min(half(z), x)), g = 0.0008
      const a: P = [X(cuts[i], z1) + g, 0, z1], b: P = [X(cuts[i + 1], z1) - g, 0, z1], c: P = [X(cuts[i + 1], z0) - g, 0, z0], d: P = [X(cuts[i], z0) + g, 0, z0]
      const w = Math.max(b[0] - a[0], c[0] - d[0])
      if (w > 0.004) s.face(colors[Math.floor(s.rand() * colors.length)], a, b, c, d, Math.max(1, Math.round(w / 0.055)), 1, { vary: 0.06, gloss })
    }
  }
}
export const roundFloor = (s: Sculpt, R: number, colors: readonly string[], plank = 0.052, gloss = 0.12) =>
  boards(s, -R, R, (z) => Math.sqrt(Math.max(0, R * R - z * z)), colors, plank, gloss)

/** 平牆，從室內看 a 在左、b 在右。回傳貼在牆面上的子座標：x 沿牆、y 往上、z 朝室內 */
export function flatWall(s: Sculpt, a: readonly [number, number], b: readonly [number, number], y0: number, y1: number, hex: string, out: string, t = 0.045) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx)
  const nu = Math.max(1, Math.round(len / 0.055)), nv = Math.max(1, Math.round((y1 - y0) / 0.055)), h = len / 2
  const on = { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, ry, len }
  s.at(on.x, 0, on.z, { ry }, (s) => {
    s.face(hex, [-h, y0, 0], [h, y0, 0], [h, y1, 0], [-h, y1, 0], nu, nv, { vary: 0.01 })
    s.face(out, [h, y0, -t], [-h, y0, -t], [-h, y1, -t], [h, y1, -t], 4, 3)
    s.face(C.cream, [-h, y1, 0], [h, y1, 0], [h, y1, -t], [-h, y1, -t])
    s.face(C.cream, [-h, y0, -t], [-h, y0, 0], [-h, y1, 0], [-h, y1, -t])
    s.face(C.cream, [h, y0, 0], [h, y0, -t], [h, y1, -t], [h, y1, 0])
  })
  return on
}

/** 圓角方形的島緣 */
export const squircle = (w: number, d: number) => (a: number) => (Math.abs(Math.sin(a) / w) ** 4 + Math.abs(Math.cos(a) / d) ** 4) ** -0.25 * (1 + 0.025 * Math.sin(a * 5 + 1))

/** 皮帶：繞過兩個輪子的閉合環，在 z 固定的平面上 */
export function belt(s: Sculpt, a: readonly [number, number, number], b: readonly [number, number, number], z: number, hex: string, r = 0.0032) {
  const al = Math.atan2(b[1] - a[1], b[0] - a[0]), be = Math.acos((a[2] - b[2]) / Math.hypot(b[0] - a[0], b[1] - a[1])), pts: P[] = []
  const arc = (c: readonly [number, number, number], from: number, to: number) => { for (let i = 0; i <= 8; i++) { const t = from + ((to - from) * i) / 8; pts.push([c[0] + Math.cos(t) * c[2], c[1] + Math.sin(t) * c[2], z]) } }
  arc(a, al + be, al - be + Math.PI * 2)
  arc(b, al - be, al + be)
  pts.push(pts[0])
  s.tube(pts, r, 5, hex)
}

/** 平躺在地上的圓環，嵌花地板用 */
export function ringInlay(s: Sculpt, r0: number, r1: number, hex: string, y: number, n = 32, gloss = 0.4) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b)
    s.face(hex, [sa * r1, y, ca * r1], [sb * r1, y, cb * r1], [sb * r0, y, cb * r0], [sa * r0, y, ca * r0], 1, 1, { gloss, vary: 0.02 })
  }
}

/** 浮在空中的一塊地：草皮、土、岩層往下收尖。outline 給每個角度的半徑，rings 是 [高度, 縮放, 顏色, 亂數] */
export function island(s: Sculpt, outline: (a: number) => number, rings: [y: number, k: number, hex: string, jitter: number][], cx = 0, cz = 0, n = 34) {
  const rand = seeded(11)
  const pts = rings.map(([y, k, , j]) => Array.from({ length: n }, (_, i): P => {
    const a = (i / n) * Math.PI * 2, r = outline(a) * k * (1 + (rand() - 0.5) * j)
    return [cx + Math.sin(a) * r, y + (rand() - 0.5) * j * 0.25, cz + Math.cos(a) * r]
  }))
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) {
    const k = (i + 1) % n, a = pts[j][i], b = pts[j][k], c = pts[j + 1][k], d = pts[j + 1][i]
    // 由上往下繞
    s.face(rings[j + 1][2], d, c, b, a, 1, 1, { vary: 0.07 })
  }
  const last = pts[pts.length - 1], tip: P = [cx, rings[rings.length - 1][0] - 0.05, cz]
  s.tint(rings[rings.length - 1][2])
  for (let i = 0; i < n; i++) s.face(rings[rings.length - 1][2], tip, tip, last[(i + 1) % n], last[i], 1, 1, { vary: 0.07 })
}

/** 草叢、小花、石頭，撒在屋外的草皮上 */
export function garden(s: Sculpt, spots: [x: number, z: number, kind: 'tuft' | 'flower' | 'stone' | 'shrub', size?: number][], y = -0.03) {
  for (const [x, z, kind, k = 1] of spots) {
    if (kind === 'stone') s.ico(0.022 * k, 0, '#b8a9bd', x, y + 0.004, z, { sy: 0.7, ry: x * 40 })
    else if (kind === 'shrub') for (let i = 0; i < 3; i++) s.ico((0.03 + s.rand() * 0.012) * k, 1, ['#5fb08d', '#4ea98a', '#7cc49b'][i], x + (i - 1) * 0.026 * k, y + 0.02 * k, z + (s.rand() - 0.5) * 0.02, { sy: 0.85 })
    else {
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7 + x * 20
        s.cyl(0, 0.0035 * k, 0.03 * k, 3, i % 2 ? '#5fb08d' : '#7cc49b', x + Math.sin(a) * 0.007, y + 0.013 * k, z + Math.cos(a) * 0.007, { rx: Math.cos(a) * 0.4, rz: -Math.sin(a) * 0.4 })
      }
      if (kind === 'flower') s.ico(0.0085 * k, 0, ['#f0745f', '#f6c25b', '#fff8ef', '#f8c6b4'][Math.floor(s.rand() * 4)], x, y + 0.034 * k, z)
    }
  }
}

/** 有框的木門，門板另成零件才能推開。正面朝 +z，左下角鉸鏈 */
export function doorway(st: Stage, at: P, ry: number, look: { leaf: string; trim: string; frame: string; port?: string }, id = 'door') {
  const W = 0.108, H = 0.17
  st.fixed.at(at[0], at[1], at[2], { ry }, (s) => {
    // 門外透進來的天光；陽台的門外是真的海平線，由窗景負責
    if (id === 'door') s.box(W, H, 0.004, look.port ?? '#ffe9b8', 0, H / 2, 0.002, { glow: 1.1, bevel: 0 })
    s.box(0.017, H + 0.012, 0.026, look.frame, -W / 2 - 0.007, H / 2, 0.006)
    s.box(0.017, H + 0.012, 0.026, look.frame, W / 2 + 0.007, H / 2, 0.006)
    s.box(W + 0.05, 0.02, 0.034, look.frame, 0, H + 0.012, 0.008)
    s.box(W + 0.02, 0.01, 0.05, look.frame, 0, 0.004, 0.014)
    s.box(W + 0.03, 0.006, 0.075, look.trim, 0, 0.004, 0.075, { ry: 0.02 })
    for (let i = 0; i < 5; i++) s.box(0.005, 0.0065, 0.075, look.leaf, -W / 2 + 0.012 + i * 0.021, 0.0045, 0.075, { ry: 0.02, bevel: 0 })
  })
  const m = st.mark(id)
  const hinge = new THREE.Group()
  hinge.position.set(at[0] - Math.cos(ry) * (W / 2), at[1], at[2] + Math.sin(ry) * (W / 2))
  hinge.rotation.y = ry
  st.scene.add(hinge)
  const leaf = st.part({ parent: hinge, mark: m })
  leaf.at(W / 2, H / 2 + 0.004, 0.016, {}, (s) => {
    for (let i = 0; i < 4; i++) s.box(W / 4 - 0.0015, H - 0.006, 0.01, look.leaf, -W / 2 + (i + 0.5) * (W / 4), 0, 0, { vary: 0.08 })
    for (const y of [-0.052, 0.05]) s.box(W - 0.012, 0.014, 0.0135, look.trim, 0, y, 0.001)
    s.lathe([[0, 0], [0.024, 0], [0.024, 0.006], [0.017, 0.008], [0, 0.008]], 12, C.brass, 0, 0.022, 0.004, { rx: Math.PI / 2, gloss: 1 })
    s.lathe([[0, 0], [0.0165, 0], [0, 0.002]], 12, look.port ?? '#ffe9b8', 0, 0.022, 0.0115, { rx: Math.PI / 2, glow: 1 })
    s.ico(0.0075, 1, C.brass, W / 2 - 0.014, -0.012, 0.012, { gloss: 1 })
    for (const y of [-0.052, 0.05]) s.box(0.03, 0.005, 0.0155, C.iron, -W / 2 + 0.014, y, 0.001, { gloss: 0.6 })
  })
  // 進來時門還沒關上，慢慢闔起來
  m.kick = 1
  return { mark: m, leaf, W, H, open: (k: number) => { hinge.rotation.y = ry - k * 1.15 }, /** 往屋外推開：正面看過去就是門板變窄。往屋內轉的話會掃過站在門口的人 */
    swing: () => { hinge.scale.x = Math.max(0.14, Math.cos(Math.min(1, m.kick * 1.25) * 1.45 * (1 - st.uStill.value))) } }
}

/** 印刷品常用的假文字行 */
export function lines(c: CanvasRenderingContext2D, x: number, y: number, w: number, n: number, gap: number, hex: string, seed = 1) {
  const rand = seeded(seed)
  c.strokeStyle = hex
  c.lineWidth = gap * 0.24
  c.lineCap = 'round'
  for (let i = 0; i < n; i++) {
    let p = x
    const end = x + w * (i === n - 1 ? 0.55 : 0.88 + rand() * 0.12)
    while (p < end - 4) {
      const q = Math.min(end, p + gap * (0.8 + rand() * 2.4))
      c.beginPath(); c.moveTo(p, y + i * gap); c.lineTo(q, y + i * gap); c.stroke()
      p = q + gap * 0.55
    }
  }
}

/** 牆上的開口：沿牆座標 x0、y0、x1、y1 */
export type Hole = readonly [x0: number, y0: number, x1: number, y1: number]
/** 有真窗洞的平牆，從室內看 a 在左、b 在右。top 給每個 x 的牆頂，山牆用。回傳貼牆的座標 */
export function wall(s: Sculpt, a: readonly [number, number], b: readonly [number, number], y1: number, hex: string, out: string, holes: readonly Hole[] = [], o: { t?: number; y0?: number; top?: (x: number) => number } = {}) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx), h = len / 2, t = o.t ?? 0.036, y0 = o.y0 ?? 0
  const on = { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, ry, len }
  const cuts = (from: number, to: number, extra: number[]) => {
    const edge = [from, ...extra.filter((v) => v > from && v < to), to].sort((p, q) => p - q), list = [from]
    for (let i = 1; i < edge.length; i++) { const n = Math.max(1, Math.ceil((edge[i] - edge[i - 1]) / 0.06)); for (let k = 1; k <= n; k++) list.push(edge[i - 1] + ((edge[i] - edge[i - 1]) * k) / n) }
    return list
  }
  const xs = cuts(-h, h, holes.flatMap((q) => [q[0], q[2]])), ys = cuts(y0, y1, holes.flatMap((q) => [q[1], q[3]])), Y = (x: number, y: number) => (o.top ? Math.min(y, o.top(x)) : y)
  s.at(on.x, 0, on.z, { ry }, (s) => {
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
      const p = xs[i], q = xs[i + 1], u = ys[j], v = ys[j + 1], mx = (p + q) / 2, my = (u + v) / 2
      if (holes.some((k) => mx > k[0] && mx < k[2] && my > k[1] && my < k[3])) continue
      s.face(hex, [p, Y(p, u), 0], [q, Y(q, u), 0], [q, Y(q, v), 0], [p, Y(p, v), 0], 1, 1, { vary: 0.012 })
      s.face(out, [q, Y(q, u), -t], [p, Y(p, u), -t], [p, Y(p, v), -t], [q, Y(q, v), -t], 1, 1, { vary: 0.012 })
    }
    for (const [p, u, q, v] of holes) {
      s.face(C.cream, [p, u, 0], [q, u, 0], [q, u, -t], [p, u, -t]); s.face(C.cream, [q, v, 0], [p, v, 0], [p, v, -t], [q, v, -t])
      s.face(C.cream, [p, v, 0], [p, u, 0], [p, u, -t], [p, v, -t]); s.face(C.cream, [q, u, 0], [q, v, 0], [q, v, -t], [q, u, -t])
    }
    for (const k of [-1, 1]) { const x = k * h; s.face(C.cream, [x, y0, k * -t / 2 - t / 2], [x, y0, k * t / 2 - t / 2], [x, Y(x, y1), k * t / 2 - t / 2], [x, Y(x, y1), k * -t / 2 - t / 2]) }
  })
  return on
}
/** 把方形窗洞補成圓的，座標在牆面上 */
export function porthole(s: Sculpt, x: number, y: number, r: number, hex: string, out: string, t = 0.036) {
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, b = ((i + 1) / 24) * Math.PI * 2
    const p = (q: number, z: number): P => [x + Math.cos(q) * r, y + Math.sin(q) * r, z], o = (q: number, z: number): P => { const k = r / Math.max(Math.abs(Math.cos(q)), Math.abs(Math.sin(q))); return [x + Math.cos(q) * k, y + Math.sin(q) * k, z] }
    s.face(hex, p(a, 0), o(a, 0), o(b, 0), p(b, 0)); s.face(out, p(b, -t), o(b, -t), o(a, -t), p(a, -t)); s.face(C.cream, p(b, 0), p(b, -t), p(a, -t), p(a, 0))
  }
}

/** 自動換行的文字，英文單字不拆，標點不放行首。回傳寫了幾行 */
export function write(c: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, lead: number, max: number) {
  const words = text.match(/[\x21-\x7e]+|\s+|[，。、；：！？」）]|[^\x21-\x7e\s，。、；：！？」）]/gu) ?? [], rows: string[] = []
  let row = ''
  for (const q of words) {
    if (row && c.measureText(row + q).width > w && !/^[，。、；：！？」）]$/u.test(q)) { rows.push(row.trimEnd()); row = q.trimStart() } else row += q
  }
  if (row.trim()) rows.push(row)
  if (rows.length > max) rows[max - 1] = rows[max - 1].slice(0, -1) + '…'
  rows.slice(0, max).forEach((q, i) => c.fillText(q, x, y + i * lead))
  return Math.min(max, rows.length)
}
