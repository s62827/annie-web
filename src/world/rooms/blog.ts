// 小屋：黃昏的書房。爐火和檯燈是暖的，窗外是紫色的天，螢火蟲剛出來
import * as THREE from 'three'
import { exhibits } from '../../content/exhibits'
import type { Frame } from '../types'
import { C, type P, type Rect } from './sculpt'
import { boards, doorway, flatWall, garden, island, lines, squircle } from './shell'
import { DOT, DUST, FIRE, flames, FLY, FONT, glass, LAMP, OWN, SOFT, SPARK, Stage, STAR, TWINKLE, WINK, type Room } from './stage'

const drafts = exhibits.filter((e) => e.room === 'blog').slice(0, 4)
const INK = ['#f0745f', '#e3a83f', '#4fa58a', '#8f7ea8']
const page = (i: number): Rect => [32 + i * 236, 32, 220, 300]
const ART = { photo: [32, 370, 200, 150] as Rect, clock: [260, 370, 150, 150] as Rect }

function draw(c: CanvasRenderingContext2D) {
  // 稿紙：暫定題目寫在最上面
  drafts.forEach((d, i) => {
    const [x, y, w, h] = page(i)
    c.fillStyle = '#fffaf0'; c.fillRect(x, y, w, h)
    c.fillStyle = INK[i]; c.fillRect(x, y, w, 20)
    c.fillStyle = '#2b3d5c'; c.font = FONT(33, 800); c.textAlign = 'left'; c.textBaseline = 'middle'
    // 逐字量寬度斷行，標題換了也不會超出紙邊
    const rows: string[] = []
    for (const part of d.title.split('，')) {
      let row = ''
      for (const ch of part) { if (c.measureText(row + ch).width > w - 34) { rows.push(row); row = '' } row += ch }
      if (row.trim()) rows.push(row.trim())
    }
    rows.slice(0, 4).forEach((s, j) => c.fillText(s, x + 18, y + 54 + j * 40))
    const top = y + 60 + Math.min(4, rows.length) * 40
    lines(c, x + 20, top, w - 40, Math.max(1, Math.floor((y + h - top - 14) / 22)), 22, '#a9b3c0', 4 + i)
  })
  { // 壁爐上的風景畫
    const [x, y, w, h] = ART.photo, g = c.createLinearGradient(0, y, 0, y + h)
    g.addColorStop(0, '#5b5a9c'); g.addColorStop(1, '#f8b49f')
    c.fillStyle = g; c.fillRect(x, y, w, h)
    c.fillStyle = '#fff2cc'; c.beginPath(); c.arc(x + 140, y + 46, 18, 0, 7); c.fill()
    c.fillStyle = '#6b5a94'; c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + 60, y + 62); c.lineTo(x + 120, y + h); c.fill()
    c.fillStyle = '#4a4377'; c.beginPath(); c.moveTo(x + 60, y + h); c.lineTo(x + 140, y + 84); c.lineTo(x + w, y + h); c.fill()
  }
  { // 時鐘
    const [x, y, w, h] = ART.clock, cx = x + w / 2, cy = y + h / 2
    c.fillStyle = '#fff8ef'; c.fillRect(x, y, w, h)
    c.strokeStyle = '#2b5876'; c.lineWidth = 7; c.lineCap = 'round'
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; c.beginPath(); c.moveTo(cx + Math.cos(a) * 54, cy + Math.sin(a) * 54); c.lineTo(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62); c.stroke() }
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx - 26, cy - 18); c.moveTo(cx, cy); c.lineTo(cx + 12, cy - 46); c.stroke()
  }
}

export function blog(): Room {
  const st = new Stage('blog', draw), f = st.fixed
  st.shine('#5a3f5c', '#ffd49a')
  const W = 0.56, BZ = -0.44, FZ = 0.4, EH = 0.36, RH = 0.77, slope = (RH - EH) / W

  // ── 島與地板 ──
  island(f, squircle(0.72, 0.6), [
    [-0.03, 0, '#93c79c', 0], [-0.03, 0.6, '#93c79c', 0.04], [-0.032, 0.96, '#9fd0a5', 0.03], [-0.052, 1.03, '#7db58c', 0.02], [-0.09, 1, '#b98a78', 0.03],
    [-0.16, 0.92, '#a0707a', 0.06], [-0.26, 0.72, C.rock, 0.12], [-0.38, 0.44, C.purple, 0.16], [-0.48, 0.18, '#6c5c8c', 0.16],
  ], 0, -0.02)
  boards(f, BZ, FZ, () => W, ['#b9805f', '#a87052', '#c68f6c', '#b27a5a'], 0.054, 0.18)
  f.box(W * 2 + 0.09, 0.03, 0.022, C.bark, 0, -0.016, FZ + 0.006)
  for (let i = 0; i < 12; i++) f.box(0.075, 0.02, 0.03, ['#cdb7bb', '#bda6b0', '#dcc8c8'][i % 3], -0.54 + i * 0.098, -0.03, FZ + 0.02, { vary: 0.06 })

  // ── 牆：屋脊朝向鏡頭，剖面就是一棟小房子 ──
  const PL = '#f6dcc4', half = (y: number) => Math.min(W, (RH - y) / slope)
  for (let y0 = 0; y0 < RH - 0.02; y0 += 0.045) {
    const y1 = Math.min(RH - 0.004, y0 + 0.045), a = half(y0), b = half(y1), n = Math.max(2, Math.round(a / 0.028))
    f.face(PL, [-a, y0, BZ], [a, y0, BZ], [b, y1, BZ], [-b, y1, BZ], n, 1, { vary: 0.012 })
    f.face(C.cream, [a, y0, BZ - 0.045], [-a, y0, BZ - 0.045], [-b, y1, BZ - 0.045], [b, y1, BZ - 0.045])
  }
  for (const w of [flatWall(f, [-W, FZ], [-W, BZ], 0, EH, PL, C.cream), flatWall(f, [W, BZ], [W, FZ], 0, EH, PL, C.cream)]) f.at(w.x, 0, w.z, { ry: w.ry }, (s) => {
    for (let i = 0; i < 16; i++) s.box(0.0505, 0.13, 0.01, i % 2 ? '#a8714f' : '#9c6648', -w.len / 2 + (i + 0.5) * (w.len / 16), 0.066, 0.004, { vary: 0.05, bevel: 0.003, seg: 0.07 })
    s.box(w.len, 0.01, 0.02, C.honey, 0, 0.135, 0.008, { seg: 0.06, bevel: 0.002 })
  })
  for (let i = 0; i < 21; i++) { const x = -W + (i + 0.5) * (W * 2 / 21); if (Math.abs(x + 0.44) > 0.08) f.box(0.0515, 0.13, 0.01, i % 2 ? '#a8714f' : '#9c6648', x, 0.066, BZ + 0.004, { vary: 0.05, bevel: 0.003, seg: 0.07 }) }
  for (const [x, w] of [[0.095, 0.93], [-0.54, 0.04]]) f.box(w, 0.01, 0.02, C.honey, x, 0.135, BZ + 0.008, { seg: 0.06, bevel: 0.002 })
  // 屋頂：內側木板、外側深藍瓦、前緣的封簷板
  const tilt = Math.atan(slope), L = Math.hypot(W, RH - EH) + 0.07
  for (const k of [-1, 1]) {
    const on = (d: number, y: number): [number, number] => [k * (d * Math.cos(tilt) + Math.sin(tilt) * y), RH - d * Math.sin(tilt) + Math.cos(tilt) * y]
    for (let i = 0; i < 11; i++) {
      const d = (i + 0.5) * (L / 11), [x, y] = on(d, 0.004), [sx, sy] = on(d, 0.022)
      f.box(L / 11 - 0.002, 0.012, FZ - BZ + 0.04, i % 2 ? '#8f5f49' : '#865843', x, y, (FZ + BZ) / 2, { rz: -k * tilt, vary: 0.05, bevel: 0.002, seg: 0.09 })
      f.box(L / 11 + 0.012, 0.014, FZ - BZ + 0.11, i % 2 ? '#31618a' : C.navy, sx, sy, (FZ + BZ) / 2, { rz: -k * (tilt - 0.09), vary: 0.06, seg: 0.2 })
    }
    for (const z of [BZ + 0.02, -0.16, 0.12, FZ - 0.02]) { const [x, y] = on(L / 2 - 0.02, -0.012); f.box(L - 0.04, 0.022, 0.022, C.bark, x, y, z, { rz: -k * tilt, seg: 0.07 }) }
    const [ex, ey] = on(L / 2 + 0.006, 0.012)
    f.box(L + 0.02, 0.036, 0.016, C.cream, ex, ey, FZ + 0.036, { rz: -k * tilt, seg: 0.1 })
    f.box(0.034, EH, 0.034, C.oak, k * (W - 0.004), EH / 2, FZ - 0.012, { seg: 0.07 }); f.box(0.03, EH, 0.03, C.oak, k * (W - 0.01), EH / 2, BZ + 0.012, { seg: 0.07 })
  }
  f.box(0.034, 0.034, FZ - BZ + 0.08, C.bark, 0, RH - 0.016, (FZ + BZ) / 2, { seg: 0.09 })
  f.box(0.05, 0.02, FZ - BZ + 0.13, '#244a63', 0, RH + 0.03, (FZ + BZ) / 2)
  for (const z of [-0.16, 0.12]) f.box(W * 1.24, 0.026, 0.024, C.oak, 0, 0.5, z, { seg: 0.07 })

  // ── 門 ──
  const door = doorway(st, [-0.445, 0, BZ + 0.006], 0, { leaf: C.coral, trim: C.rust, frame: C.oak, port: '#ffcfa6' })
  st.leave(door.mark, [door.leaf], [-0.455, BZ + 0.16], 0.12)
  // 掛鉤上的圍巾和帽子
  f.box(0.1, 0.012, 0.008, C.oak, -0.445, 0.232, BZ + 0.006)
  for (const x of [-0.475, -0.445, -0.415]) f.ico(0.0045, 0, C.brass, x, 0.232, BZ + 0.014, { gloss: 1 })
  f.box(0.018, 0.056, 0.008, C.mint, -0.475, 0.206, BZ + 0.016); f.box(0.016, 0.042, 0.007, '#8fcfae', -0.468, 0.21, BZ + 0.021)
  f.lathe([[0.026, 0], [0.027, 0.003], [0.015, 0.005], [0.013, 0.018], [0, 0.02]], 10, C.purple, -0.42, 0.225, BZ + 0.012, { rx: 1.2 })

  // ── 書桌：斜面朝外，三份稿子一眼看得到 ──
  const dx = -0.215, dz = -0.335, tiltD = 0.62
  f.at(dx, 0, dz, {}, (s) => {
    s.box(0.34, 0.012, 0.15, C.honey, 0, 0.07, 0.0, { bevel: 0.003 })
    for (const k of [-1, 1]) { s.box(0.058, 0.064, 0.13, C.oak, k * 0.136, 0.032, 0); for (const y of [0.018, 0.046]) { s.box(0.048, 0.024, 0.004, C.honey, k * 0.136, y, 0.067); s.ico(0.0034, 0, C.brass, k * 0.136, y, 0.071, { gloss: 1 }) } }
    // 斜面閱讀架
    s.box(0.306, 0.006, 0.122, C.oak, -0.008, 0.112, 0.0, { rx: tiltD, seg: 0.05 })
    s.box(0.306, 0.012, 0.008, C.honey, -0.008, 0.083, 0.054, { rx: tiltD })
    // 檯燈
    s.cyl(0.015, 0.019, 0.007, 10, C.brass, 0.158, 0.08, -0.03, { gloss: 1 })
    s.tube([[0.158, 0.082, -0.03], [0.17, 0.13, -0.036], [0.15, 0.178, -0.022]], 0.0028, 5, C.brass, { gloss: 1 })
    // 墨水瓶、羽毛筆、杯子
    s.lathe([[0, 0], [0.011, 0], [0.011, 0.009], [0.005, 0.013], [0.005, 0.017], [0, 0.017]], 8, C.navy, 0.152, 0.076, 0.03, { gloss: 1 }); s.box(0.008, 0.046, 0.0012, C.cream, 0.16, 0.112, 0.028, { rz: -0.35, ry: 0.4 })
    s.cyl(0.0095, 0.0085, 0.019, 9, C.coral, 0.153, 0.0855, 0.055)
    // 椅子
    s.box(0.056, 0.008, 0.05, C.navy, 0.06, 0.046, 0.142); for (const i of [-1, 1]) for (const k of [-1, 1]) s.cyl(0.0034, 0.0044, 0.044, 5, C.bark, 0.06 + i * 0.022, 0.022, 0.142 + k * 0.02)
  })
  const shade = st.part({ mark: st.mark('lamp', false) }).put(dx + 0.143, 0.17, dz - 0.016)
  shade.solid = false
  shade.lathe([[0.03, 0], [0.013, 0.027], [0, 0.029]], 10, C.gold, 0, 0, 0, { rz: 0.32, glow: 0.4, chan: LAMP })
  shade.lathe([[0, 0.013], [0.0292, 0.0004]], 10, '#ffe6b0', 0, 0, 0, { rz: 0.32, glow: 1.15, chan: LAMP })
  st.play('lamp', '開關檯燈', [shade], [dx + 0.18, dz + 0.19], 0.05)
  st.glow.add(dx + 0.14, 0.165, dz + 0.01, 0.13, '#ff9d48', 0.34, { chan: LAMP })
  // 稿子
  const wide = Math.min(0.092, 0.29 / Math.max(1, drafts.length))
  const books = drafts.map((e, i) => {
    const m = st.mark(e.id), b = st.part({ mark: m }).put(dx - 0.008 + (i - (drafts.length - 1) / 2) * (wide + 0.007), 0.112, dz)
    b.mesh.rotation.x = -Math.PI / 2 + tiltD
    b.cast = false
    const w = wide - 0.012, h = 0.103
    b.at(0, 0, 0.004, { rz: [0.05, -0.03, 0.06, -0.05][i] }, (s) => {
      for (let j = 0; j < 3; j++) s.box(w, h, 0.0032, j % 2 ? '#efe0c6' : '#fbf1de', 0, 0, 0.001 + j * 0.0034, { bevel: 0, rz: (j - 1) * 0.025 })
      s.print(w - 0.002, h - 0.002, page(i), 0, 0, 0.0108)
      // 線裝和書籤
      for (const y of [-0.03, 0, 0.03]) s.box(0.005, 0.003, 0.0125, INK[i], -w / 2 + 0.002, y, 0.005, { bevel: 0 })
      s.box(0.007, 0.03, 0.0018, INK[i], w / 2 - 0.014, -h / 2 - 0.003, 0.0118, { rx: 0.2 })
    })
    st.read(e.id, '看', [b], [dx - 0.05 + (i - 1) * 0.085, dz + 0.205], 0.12)
    return { b, m }
  })

  // ── 窗：書桌上方、閣樓、右牆 ──
  const panes: Parameters<typeof glass>[0] = [{ at: [dx - 0.01, 0.262, BZ + 0.003], ry: 0, w: 0.2, h: 0.13 }, { at: [-0.078, 0.595, BZ + 0.003], ry: 0, w: 0.1, h: 0.1, round: true }, { at: [W - 0.003, 0.235, 0.12], ry: -Math.PI / 2, w: 0.17, h: 0.13 }]
  for (const p of panes) f.at(p.at[0], p.at[1], p.at[2], { ry: p.ry }, (s) => {
    if (p.round) { s.lathe([[0.048, 0], [0.066, 0], [0.066, 0.01], [0.06, 0.016], [0.05, 0.016], [0.046, 0.004]], 18, C.oak, 0, 0, -0.003, { rx: Math.PI / 2 }); s.box(0.005, 0.1, 0.008, C.oak, 0, 0, 0.004); s.box(0.1, 0.005, 0.008, C.oak, 0, 0, 0.004); return }
    for (const k of [-1, 1]) { s.box(0.014, p.h + 0.02, 0.022, C.cream, k * (p.w / 2 + 0.004), 0, 0.006); s.box(p.w + 0.03, 0.014, 0.022, C.cream, 0, k * (p.h / 2 + 0.004), 0.006) }
    for (const x of [-p.w / 6, p.w / 6]) s.box(0.005, p.h, 0.01, C.cream, x, 0, 0.005)
    s.box(p.w, 0.005, 0.01, C.cream, 0, 0.012, 0.005); s.box(p.w + 0.05, 0.01, 0.036, C.honey, 0, -p.h / 2 - 0.013, 0.012)
    // 窗簾
    s.cyl(0.0028, 0.0028, p.w + 0.1, 6, C.brass, 0, p.h / 2 + 0.026, 0.022, { rz: Math.PI / 2, gloss: 1 })
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) s.box(0.0115, p.h + 0.03 - i * 0.004, 0.009 + (i % 2) * 0.005, i % 2 ? '#d9614f' : C.coral, k * (p.w / 2 + 0.034 - i * 0.0108), 0.004 + i * 0.002, 0.02, { bevel: 0.003, seg: 0.05 })
  })
  st.scene.add(glass(panes, /* glsl */ `
    float pine(vec2 p, float x, float h) { p.x -= x; float y = p.y / h; float w = (1. - fract(y * 3.) * .55) * (1. - y) * .03; return step(0., y) * step(y, 1.) * step(abs(p.x), w); }
    vec3 view(vec2 p, vec2 q) {
      float up = step(.5, vO.y) * .42, h = p.y - .1 - up;
      vec3 c = mix(vec3(1., .62, .48), vec3(.33, .27, .56), smoothstep(-.02, .3, h));
      c = mix(c, vec3(1., .82, .6), exp(-abs(h) * 14.) * .6);
      float cl = noise(vec2(p.x * 7. + uTime * .03, h * 30.)); c = mix(c, vec3(1., .66, .62), smoothstep(.6, .8, cl) * smoothstep(0., .1, h) * .55);
      vec2 g = p * 46.; float s = hash(floor(g)); c += step(.93, s) * smoothstep(.16, 0., length(fract(g) - .5)) * smoothstep(.14, .3, h) * (.6 + .4 * sin(uTime * 2. + s * 90.));
      vec2 m = p - vec2(-.36, .33 + up); float moon = smoothstep(.034, .031, length(m)) * smoothstep(.028, .032, length(m - vec2(.014, .008))); c = mix(c, vec3(1., .95, .8), moon);
      float a = .03 + .025 * sin(p.x * 9. + 1.); c = mix(c, vec3(.36, .27, .5), smoothstep(.003, 0., h - a));
      float b = -.02 + .015 * sin(p.x * 13.); vec2 t = vec2(p.x, h - b);
      float tree = 0.; for (int i = 0; i < 6; i++) { float f = float(i); tree = max(tree, pine(t, -.75 + f * .19 + .03 * sin(f * 5.), .08 + .03 * sin(f * 3.))); }
      c = mix(c, vec3(.19, .2, .36), max(tree, smoothstep(.003, 0., h - b)));
      // 窗外的螢火蟲
      for (int i = 0; i < 5; i++) { float f = float(i); vec2 l = vec2(-.62 + f * .13 + .04 * sin(uTime * .4 + f * 2.), .06 + .04 * sin(uTime * .6 + f * 4.) + up); c += vec3(1., .85, .4) * .0011 / (dot(p - l, p - l) * 14. + .0011) * pow(.5 + .5 * sin(uTime * 1.3 + f * 1.9), 2.); }
      return c;
    }`, st.uTime))

  // ── 壁爐 ──
  const fx = 0.13, stones = ['#d9c3c0', '#c4acb2', '#e6d3cf', '#cdb5b2'], candles = [[0.104, 0.034], [0.126, 0.024], [-0.132, 0.03]]
  f.at(fx, 0, BZ, {}, (s) => {
    s.box(0.3, 0.014, 0.13, '#a8929c', 0, 0.007, 0.075, { vary: 0.02 })
    s.box(0.17, 0.14, 0.006, '#3a2230', 0, 0.08, 0.008, { bevel: 0 }); s.box(0.17, 0.004, 0.06, '#573340', 0, 0.016, 0.036, { bevel: 0 })
    for (const k of [-1, 1]) for (let i = 0; i < 5; i++) s.box(0.052 + (i % 2) * 0.008, 0.0275, 0.072, stones[(i + (k > 0 ? 1 : 0)) % 4], k * 0.108, 0.028 + i * 0.028, 0.034, { vary: 0.07, bevel: 0.005 })
    for (let i = -2; i <= 2; i++) s.box(0.05, 0.04 + (i === 0 ? 0.01 : 0), 0.074, stones[(i + 6) % 4], i * 0.05, 0.166 - Math.abs(i) * 0.004, 0.035, { rz: -i * 0.07, vary: 0.05, bevel: 0.005 })
    s.box(0.32, 0.016, 0.098, C.oak, 0, 0.197, 0.044); s.box(0.3, 0.009, 0.086, C.bark, 0, 0.186, 0.042)
    for (let j = 0; j < 12; j++) { const w = 0.21 - j * 0.004; for (let i = 0; i < 4; i++) s.box(w / 4 - 0.002, 0.0365, 0.034, stones[(i * 3 + j) % 4], (i - 1.5) * (w / 4) + (j % 2 ? 0.008 : -0.006), 0.226 + j * 0.0385, 0.012, { vary: 0.06, bevel: 0.0045 }) }
    for (const [x, z, r, y] of [[-0.028, 0.044, 0.35, 0], [0.028, 0.038, -0.3, 0], [0, 0.056, 1.45, 0.012]]) s.cyl(0.0115, 0.0125, 0.09, 7, C.bark, x, 0.03 + y, z, { rz: Math.PI / 2, ry: r })
    // 壁爐架上：畫、時鐘、燭台
    s.at(-0.052, 0.24, 0.04, { rx: -0.1 }, (s) => { s.box(0.086, 0.07, 0.006, C.oak); s.print(0.072, 0.056, ART.photo, 0, 0, 0.0036) })
    s.at(0.05, 0.234, 0.05, {}, (s) => { s.box(0.044, 0.05, 0.026, C.bark, 0, -0.004, 0, { bevel: 0.006 }); s.lathe([[0, 0], [0.018, 0], [0.018, 0.004], [0.015, 0.005]], 14, C.brass, 0, 0, 0.012, { rx: Math.PI / 2, gloss: 1 }); s.print(0.0225, 0.0225, ART.clock, 0, 0, 0.0175) })
    for (const [x, h] of candles) { s.cyl(0.009, 0.011, 0.005, 9, C.brass, x, 0.2075, 0.05, { gloss: 1 }); s.cyl(0.0052, 0.0056, h, 7, C.cream, x, 0.21 + h / 2, 0.05); s.lathe([[0, 0], [0.0032, 0.004], [0, 0.014]], 5, '#ffd27a', x, 0.212 + h, 0.05, { glow: 1.2, chan: FIRE }) }
    // 柴堆
    ;[[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1], [1, 2]].forEach(([i, j], n) => s.cyl(0.0105, 0.0105, 0.07, 7, ['#a8714f', '#8f5f49', '#c08a6a'][n % 3], 0.178 + i * 0.0205, 0.0115 + j * 0.018, 0.055, { rx: Math.PI / 2 }))
  })
  for (const [x, h] of candles) st.glow.add(fx + x, 0.218 + h, BZ + 0.055, 0.03, '#ff9d48', 0.5, { chan: FIRE })
  st.scene.add(flames([-0.046, -0.02, 0.004, 0.026, 0.05].map((x, i) => ({ x: fx + x, y: 0.03, z: BZ + 0.044 + (i % 2) * 0.012, r: 0.018, h: [0.056, 0.092, 0.074, 0.098, 0.05][i] })), st.uTime, st.uHeat))
  st.glow.add(fx, 0.075, BZ + 0.05, 0.24, '#ff7a35', 0.5, { chan: FIRE })
  for (let i = 0; i < 12; i++) st.glow.add(fx, 0.07, BZ + 0.055, 0.0036, '#ffb04a', 1, { shape: DOT, move: SPARK, phase: i / 12, sx: 0.045, sy: 0.12, speed: 0.7 + (i % 3) * 0.3 })
  // 撥火時噴出來的火星，平常看不見
  for (let i = 0; i < 34; i++) st.glow.add(fx + ((i * 0.618) % 1 - 0.5) * 0.1, 0.05 + (i % 4) * 0.012, BZ + 0.09 + (i % 3) * 0.012, 0.0034 + (i % 3) * 0.0012, i % 3 ? '#ffb04a' : '#ff7a35', 1.3, { shape: DOT, chan: OWN, move: SPARK, phase: (i * 0.618) % 1, sx: 0.07, sy: 0.2 + (i % 5) * 0.05, speed: 1.3 + (i % 4) * 0.35 })
  st.glow.add(fx, 0.09, BZ + 0.1, 0.3, '#ff7a35', 0.16, { chan: OWN })
  st.mark('fire', false)
  const hearth = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.13, 0.06))
  hearth.position.set(fx, 0.08, BZ + 0.04)
  hearth.visible = false
  st.scene.add(hearth)
  st.play('fire', '撥撥爐火', [hearth], [fx, BZ + 0.18], 0.12)

  // ── 書櫃 ──
  const bx = 0.425, SH = 0.335
  f.at(bx, 0, BZ + 0.05, {}, (s) => {
    s.box(0.23, SH, 0.006, '#6b3f3a', 0, SH / 2, -0.04, { bevel: 0 })
    for (const k of [-1, 1]) s.box(0.012, SH, 0.09, C.oak, k * 0.112, SH / 2, 0, { seg: 0.06 })
    s.box(0.252, 0.014, 0.1, C.honey, 0, SH + 0.004, 0); s.box(0.23, 0.02, 0.088, C.bark, 0, 0.01, 0)
    ;[0.021, 0.1, 0.179, 0.258].forEach((y, j) => {
      if (j) s.box(0.216, 0.007, 0.084, C.oak, 0, y - 0.004, 0)
      let x = -0.103
      const end = [0.092, 0.046, 0.092, 0.028][j]
      while (x < end) {
        const t = 0.0075 + s.rand() * 0.0085, h = 0.045 + s.rand() * 0.022, lean = s.rand() < 0.1 ? 0.22 : 0
        s.box(t, h, 0.05, ['#f0745f', '#f6c25b', '#5fb08d', '#7f9fd0', '#fff8ef', '#b79bb8', '#2b5876', '#d98a6a'][Math.floor(s.rand() * 8)], x + t / 2 + lean * 0.02, y + h / 2, 0.008, { bevel: 0, rz: lean, vary: 0.1 })
        if (s.rand() < 0.5) s.box(t + 0.0006, 0.004, 0.0504, C.brass, x + t / 2 + lean * 0.02, y + h * 0.75, 0.0084, { bevel: 0, rz: lean })
        x += t + 0.0013 + lean * 0.05
      }
    })
    // 書間的小盆栽和地球儀
    s.lathe([[0, 0], [0.013, 0], [0.018, 0.018], [0.02, 0.019], [0.02, 0.025], [0, 0.025]], 9, C.coral, 0.078, 0.1, 0.012)
    for (let i = 0; i < 7; i++) { const a = i * 0.9; s.ico(0.013, 0, i % 2 ? C.leaf : '#7cc49b', 0.078 + Math.sin(a) * 0.014, 0.134 + (i % 3) * 0.007, 0.012 + Math.cos(a) * 0.012, { sy: 1.5, sx: 0.6, sz: 0.6, rz: -Math.sin(a) * 0.7 }) }
    s.ico(0.02, 1, C.sea, 0.07, 0.284, 0.012, { gloss: 0.6 }); for (const [a, b] of [[0.3, 0.5], [-0.7, -0.1], [0.9, -0.4]]) s.ico(0.011, 1, C.leaf, 0.07 + Math.sin(a) * Math.cos(b) * 0.014, 0.284 + Math.sin(b) * 0.014, 0.012 + Math.cos(a) * Math.cos(b) * 0.014)
    // 櫃頂的籃子和蕨
    s.lathe([[0, 0], [0.032, 0], [0.038, 0.026], [0.034, 0.028], [0, 0.024]], 10, '#d8b98a', -0.05, SH + 0.011, 0.005)
    s.lathe([[0, 0], [0.014, 0], [0.02, 0.016], [0, 0.016]], 9, C.purple, 0.05, SH + 0.01, 0)
    for (let i = 0; i < 9; i++) { const a = i * 0.7; s.tube([[0.05, SH + 0.02, 0], [0.05 + Math.sin(a) * 0.022, SH + 0.047, Math.cos(a) * 0.018], [0.05 + Math.sin(a) * 0.044, SH + 0.032, 0.006 + Math.cos(a) * 0.034]], 0.004, 4, i % 2 ? C.leaf : '#7cc49b', { end: 0.0008 }) }
  })

  // ── 地毯、扶手椅、小圓桌 ──
  f.at(0.09, 0.0012, -0.03, {}, (s) => {
    ;['#f3dfc2', C.coral, '#f6e6cf', C.purple, '#f3dfc2', C.gold, C.coral].forEach((hex, j) => {
      for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, b = ((i + 1) / 26) * Math.PI * 2, r0 = 0.027 * j, r1 = 0.027 * (j + 1), e = 0.74; s.face(hex, [Math.sin(a) * r1, 0.0024, Math.cos(a) * r1 * e], [Math.sin(b) * r1, 0.0024, Math.cos(b) * r1 * e], [Math.sin(b) * r0, 0.0024, Math.cos(b) * r0 * e], [Math.sin(a) * r0, 0.0024, Math.cos(a) * r0 * e], 1, 1, { vary: 0.05 }) }
    })
  })
  const ax = 0.37, az = 0.02
  f.at(ax, 0, az, { ry: -0.85, s: 1.12 }, (s) => {
    const cloth = '#3f7a86', deep = '#356a76', soft = '#4c8b97'
    for (const i of [-1, 1]) for (const k of [-1, 1]) s.cyl(0.006, 0.004, 0.02, 6, C.bark, i * 0.05, 0.01, k * 0.042)
    s.box(0.13, 0.034, 0.11, deep, 0, 0.036, 0, { bevel: 0.009 }); s.box(0.094, 0.026, 0.094, soft, 0, 0.062, 0.008, { bevel: 0.01 })
    s.box(0.12, 0.115, 0.034, cloth, 0, 0.1, -0.05, { rx: -0.16, bevel: 0.013 }); s.box(0.092, 0.07, 0.02, soft, 0, 0.1, -0.032, { rx: -0.16, bevel: 0.009 })
    for (const k of [-1, 1]) { s.box(0.03, 0.05, 0.104, cloth, k * 0.062, 0.07, 0.002, { bevel: 0.012 }); s.cyl(0.0165, 0.0165, 0.02, 9, deep, k * 0.062, 0.092, 0.048, { rx: Math.PI / 2 }) }
    s.box(0.052, 0.044, 0.018, C.gold, 0.014, 0.092, -0.014, { rx: -0.3, rz: 0.2, bevel: 0.008 })
    // 扶手上的毯子
    for (let i = 0; i < 4; i++) s.box(0.034, 0.003, 0.013, i % 2 ? C.cream : C.coral, 0.062, 0.0965, -0.022 + i * 0.0132, { bevel: 0 })
  })
  f.at(0.47, 0, 0.14, {}, (s) => {
    s.cyl(0.046, 0.046, 0.009, 14, C.honey, 0, 0.066, 0, { bevel: 0.002 }); s.cyl(0.006, 0.008, 0.06, 7, C.oak, 0, 0.032, 0); s.cyl(0.026, 0.03, 0.008, 10, C.oak, 0, 0.004, 0)
    // 茶壺、茶杯、一疊書
    s.ico(0.0155, 1, C.mint, -0.008, 0.085, -0.008, { sy: 0.85, gloss: 0.5 }); s.cyl(0.006, 0.009, 0.004, 8, C.mint, -0.008, 0.1, -0.008, { gloss: 0.5 }); s.ico(0.0034, 0, C.brass, -0.008, 0.105, -0.008, { gloss: 1 })
    s.tube([[0.004, 0.083, -0.008], [0.014, 0.088, -0.008], [0.019, 0.096, -0.008]], 0.0028, 5, C.mint, { gloss: 0.5 }); s.tube([[-0.021, 0.092, -0.008], [-0.031, 0.088, -0.008], [-0.021, 0.078, -0.008]], 0.002, 5, C.mint)
    s.cyl(0.0085, 0.0065, 0.012, 9, C.cream, 0.018, 0.077, 0.016); s.cyl(0.007, 0.007, 0.001, 9, '#a8653f', 0.018, 0.0833, 0.016); s.cyl(0.012, 0.01, 0.002, 10, C.cream, 0.018, 0.0715, 0.016)
    for (let i = 0; i < 2; i++) s.box(0.03, 0.007, 0.022, [C.coral, C.navy][i], -0.018, 0.074 + i * 0.0072, 0.022, { ry: 0.3 + i * 0.4 })
  })
  for (let i = 0; i < 4; i++) st.glow.add(0.488, 0.086, 0.156, 0.007, '#e8c8b8', 0.28, { shape: SOFT, move: SPARK, phase: i / 4, sx: 0.008, sy: 0.05, speed: 0.5 })

  // 前景：大盆栽、毛線籃、還沒歸位的書
  f.at(-0.47, 0, 0.27, {}, (s) => {
    s.lathe([[0, 0], [0.034, 0], [0.046, 0.05], [0.05, 0.052], [0.05, 0.062], [0, 0.058]], 10, C.purple, 0, 0, 0)
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.03 + (i % 3) * 0.016, h = 0.17 - (i % 3) * 0.035; s.tube([[0, 0.055, 0], [Math.sin(a) * r * 0.4, 0.055 + h * 0.6, Math.cos(a) * r * 0.4], [Math.sin(a) * r, 0.05 + h, Math.cos(a) * r]], 0.0022, 4, '#5a8a6a'); s.ico(0.026, 0, ['#5fb08d', '#4a9a7c', '#7cc49b'][i % 3], Math.sin(a) * r * 1.2, 0.055 + h, Math.cos(a) * r * 1.2, { sy: 0.34, sx: 0.8, sz: 1.25, ry: a, rx: 0.4 }) }
  })
  f.at(0.265, 0, 0.21, {}, (s) => {
    s.lathe([[0, 0], [0.026, 0], [0.034, 0.026], [0.03, 0.028], [0, 0.02]], 11, '#d8b98a', 0, 0, 0)
    for (const [x, y, z, hex] of [[-0.012, 0.03, 0.004, C.coral], [0.013, 0.031, -0.006, C.mint], [0.004, 0.032, 0.014, C.gold]] as const) s.ico(0.0145, 1, hex, x, y, z)
    for (const k of [-1, 1]) s.cyl(0.0012, 0.0012, 0.05, 4, C.oak, k * 0.008, 0.05, 0.002, { rz: k * 0.4 })
  })
  f.at(-0.3, 0, 0.3, { ry: 0.3 }, (s) => {
    for (let i = 0; i < 4; i++) s.box(0.058 - i * 0.003, 0.0105, 0.042, [C.navy, C.gold, '#f3e3c4', C.coral][i], (i % 2) * 0.004, 0.0056 + i * 0.0108, 0, { ry: (i - 1.5) * 0.14, vary: 0.05, bevel: 0.0015 })
    s.at(0, 0.046, 0, { ry: 0.2 }, (s) => { for (const k of [-1, 1]) s.box(0.026, 0.004, 0.036, '#fbf1de', k * 0.0128, 0.002, 0, { rz: k * 0.16, bevel: 0 }) })
  })

  // ── 地毯上的貓 ──
  const cm = st.mark('cat', false), cx = 0.05, cz = -0.06, fur = '#f0a35e'
  const cat = st.part({ mark: cm, ao: 0.6 }).put(cx, 0.0035, cz, 0.35)
  cat.ico(0.032, 1, fur, 0, 0.02, 0, { sx: 1.35, sy: 0.72, sz: 1.02 }); cat.ico(0.018, 1, fur, 0.02, 0.017, 0.014, { sy: 0.8 })
  for (const x of [-0.02, -0.006, 0.008]) cat.box(0.006, 0.003, 0.034, '#d98440', x, 0.0425 - Math.abs(x + 0.006) * 0.25, -0.002, { bevel: 0.001 })
  const head = st.part({ parent: cat.mesh, mark: cm, ao: 0.4 }).put(-0.03, 0.02, 0.022)
  head.solid = false
  head.ico(0.0175, 1, fur, 0, 0.003, 0, { sy: 0.88 }); head.ico(0.0085, 1, C.cream, 0, -0.003, 0.0125, { sy: 0.7 })
  for (const k of [-1, 1]) { head.cyl(0, 0.0065, 0.013, 4, fur, k * 0.0095, 0.021, 0, { rz: -k * 0.25 }); head.cyl(0, 0.0038, 0.009, 4, '#f7b9a4', k * 0.0095, 0.0205, 0.0026, { rz: -k * 0.25 }); head.box(0.0056, 0.0012, 0.001, C.ink, k * 0.0068, 0.0045, 0.0163, { bevel: 0, ry: k * 0.4 }) }
  head.ico(0.0018, 0, C.coral, 0, 0.0005, 0.0212)
  const tail = st.part({ parent: cat.mesh, mark: cm, ao: 0.4 }).put(0.036, 0.01, -0.006)
  tail.solid = tail.cast = false
  tail.tube([[0, 0, 0], [0.014, -0.001, 0.012], [0.012, -0.002, 0.03], [-0.006, -0.002, 0.04], [-0.022, -0.001, 0.038]], 0.006, 6, fur, { end: 0.0042 }); tail.ico(0.0048, 0, C.cream, -0.024, -0.001, 0.0375)
  st.play('cat', '摸摸貓', [cat, head, tail], [cx - 0.03, cz + 0.12], 0.09)

  // ── 樑上的吊燈、乾燥花、一串小燈 ──
  const lantern = st.part({ mark: st.mark('lantern', false), ao: 0.4 }).put(0.02, 0.488, 0.12)
  lantern.solid = lantern.cast = false
  lantern.cyl(0.0012, 0.0012, 0.05, 4, C.ink, 0, -0.025, 0)
  lantern.lathe([[0.024, -0.062], [0.008, -0.048], [0, -0.046]], 8, C.navy, 0, 0, 0, { gloss: 0.5 }); lantern.cyl(0.016, 0.018, 0.034, 8, '#f0923c', 0, -0.08, 0, { glow: 1, chan: LAMP }); lantern.cyl(0.02, 0.022, 0.006, 8, C.navy, 0, -0.1, 0, { gloss: 0.5 })
  for (let i = 0; i < 4; i++) lantern.cyl(0.0014, 0.0014, 0.036, 4, C.navy, Math.cos(i * 1.571 + 0.785) * 0.0185, -0.08, Math.sin(i * 1.571 + 0.785) * 0.0185)
  st.glow.add(0.02, 0.408, 0.12, 0.12, '#ff9440', 0.26, { chan: LAMP })
  st.play('lantern', '晃晃吊燈', [lantern], [0.02, 0.2], 0.05)
  for (const [x, hex] of [[-0.2, C.purple], [-0.155, C.coral], [-0.11, C.gold]] as const) {
    f.cyl(0.001, 0.001, 0.02, 3, C.bark, x, 0.48, -0.16)
    for (let i = 0; i < 6; i++) { const a = i * 1.05; f.tube([[x, 0.474, -0.16], [x + Math.sin(a) * 0.012, 0.44, -0.16 + Math.cos(a) * 0.012]], 0.0011, 3, '#7a9a72'); f.ico(0.0062, 0, hex, x + Math.sin(a) * 0.013, 0.434 + (i % 2) * 0.008, -0.16 + Math.cos(a) * 0.013) }
  }
  const wire: P[] = []
  for (let i = 0; i <= 24; i++) { const t = i / 24; wire.push([-0.5 + t, 0.43 + 0.1 * (1 - Math.abs(t * 2 - 1)) - Math.abs(Math.sin(t * Math.PI * 3)) * 0.03, BZ + 0.04]) }
  st.loose.tube(wire, 0.0011, 3, '#4a3340')
  for (let i = 1; i < 24; i += 2) { const p = wire[i]; st.loose.ico(0.0052, 0, ['#ffd27a', '#ffb39a', '#ffe9b8'][i % 3], p[0], p[1] - 0.007, p[2], { glow: 1.1, chan: LAMP, sy: 1.3 }); st.glow.add(p[0], p[1] - 0.007, p[2] + 0.005, 0.03, '#ff9d58', 0.35, { chan: LAMP, move: TWINKLE, phase: i / 24 }) }

  // ── 屋外：煙囪、花草、螢火蟲 ──
  f.at(fx + 0.1, 0, BZ + 0.05, {}, (s) => { for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) s.box(0.045, 0.036, 0.085, stones[(i + j) % 4], (i - 0.5) * 0.047, 0.71 + j * 0.0385, 0, { vary: 0.06, bevel: 0.005 }); s.box(0.112, 0.018, 0.105, C.rust, 0, 0.872, 0) })
  for (let i = 0; i < 6; i++) st.glow.add(fx + 0.1, 0.9, BZ + 0.05, 0.05, '#c79ab4', 0.3, { shape: SOFT, move: SPARK, phase: i / 6, sx: 0.06, sy: 0.34, speed: 0.22 })
  garden(f, [[-0.62, 0.34, 'shrub', 0.9], [-0.46, 0.49, 'flower', 1.2], [-0.3, 0.52, 'tuft', 1.2], [-0.1, 0.5, 'flower'], [0.06, 0.53, 'stone'], [0.22, 0.5, 'tuft'], [0.38, 0.52, 'flower', 1.3], [0.62, 0.3, 'shrub', 0.9], [0.52, 0.47, 'stone', 1.2], [-0.65, 0.08, 'tuft', 1.4], [0.65, 0.04, 'tuft', 1.2]], -0.032)
  for (let i = 0; i < 16; i++) { const side = i % 2 ? 1 : -1; st.glow.add(i < 10 ? side * (0.68 + (i % 5) * 0.05) : (i - 13) * 0.17, 0.08 + ((i * 0.37) % 0.4), i < 10 ? 0.2 - i * 0.05 : 0.5, 0.0052, '#ffe07a', 1, { shape: DOT, move: FLY, phase: (i * 0.618) % 1, sx: 0.05, speed: 0.7 }) }
  for (let i = 0; i < 22; i++) st.glow.add(0.05, 0.3, -0.05, 0.0019 + (i % 3) * 0.0007, '#ffcf9a', 0.7, { shape: DOT, move: DUST, phase: (i * 0.618) % 1, sx: 0.85, sy: 0.55 })
  books.forEach(({ b }, i) => st.glow.add(b.mesh.position.x + 0.028, 0.152, dz - 0.01, 0.03, '#fff1cc', 0.95, { shape: STAR, move: WINK, phase: 0.12 + i * 0.3 }))

  // ── 燈光 ──
  st.key('#ffbe8a', 2.3, [-0.22, 0.7, 0.95], [0.02, 0.1, -0.25], 0.62, 5)
  st.fill('#9a8dd0', '#e89272', 1.3)
  const fire = st.bulb('#ff7d3c', 0.42, [fx, 0.12, BZ + 0.17], 1.3, 1.4)
  const lamp = st.bulb('#ffc07a', 0.16, [dx + 0.09, 0.19, dz + 0.07], 0.7, 1.5)
  st.sky(['#2a2654', '#54508f', '#a873a0', '#f0a096', '#ffd2ab'], 60)
  st.vignette('#1c1636', 0.5)
  st.finish('#5a3358')

  const k = (id: string) => st.marks.get(id)!.kick
  let on = true, glow = 1
  st.marks.get('lamp')!.hook = () => { on = !on }
  /** 撥火後過了幾秒、火有多旺：先慢慢撥，火星噴出來，再慢慢降回去 */
  let poked = 99, blaze = 0
  st.marks.get('fire')!.hook = () => { poked = 0 }
  return st.room({
    entry: { x: -0.455, z: BZ + 0.19, heading: 0.5 },
    bounds: { minX: -0.51, maxX: 0.51, minZ: BZ + 0.05, maxZ: 0.35 },
    blockers: [
      ...[-0.13, -0.045, 0.045, 0.13].map((x) => ({ x: dx + x, z: dz, r: 0.075 })), { x: dx + 0.06, z: dz + 0.142, r: 0.034 },
      ...[-0.09, 0, 0.09].map((x) => ({ x: fx + x, z: BZ + 0.05, r: 0.075 })), { x: fx + 0.2, z: BZ + 0.055, r: 0.04 }, { x: bx - 0.06, z: BZ + 0.045, r: 0.06 }, { x: bx + 0.06, z: BZ + 0.045, r: 0.06 },
      { x: ax, z: az, r: 0.075 }, { x: 0.47, z: 0.14, r: 0.048 }, { x: cx, z: cz, r: 0.036 }, { x: -0.47, z: 0.27, r: 0.05 }, { x: 0.265, z: 0.21, r: 0.035 }, { x: -0.3, z: 0.3, r: 0.036 },
    ],
    frameFor: st.frame({ target: [0, 0.255, -0.03], pitch: 0.21, w: 1.34, h: 0.83 }, { target: [0, 0.26, 0], pitch: 0.25, w: 1.2, h: 1.7 }),
    update(fr: Frame) {
      const dt = st.tick(fr), t = st.time, live = fr.still ? 0 : 1
      const flick = 0.9 + 0.08 * Math.sin(t * 8.3) + 0.07 * Math.sin(t * 21.7) + 0.04 * Math.sin(t * 37)
      glow += ((on ? 1 : 0.12) - glow) * (fr.still ? 1 : 1 - Math.exp(-dt * 12))
      poked += fr.dt
      blaze = Math.max(blaze * Math.exp(-fr.dt * 0.75), poked < 1.8 ? THREE.MathUtils.smoothstep(poked, 0.35, 0.8) : 0)
      st.uChan.value[FIRE] = flick + blaze * 0.1
      st.uChan.value[OWN] = blaze * blaze * 1.25
      st.uChan.value[LAMP] = glow
      st.uHeat.value = 1 + blaze * 0.55
      fire.intensity = 0.42 * flick * (1 + blaze * 0.4)
      lamp.intensity = 0.16 * glow
      door.swing()
      lantern.mesh.rotation.z = Math.sin(t * 1.1) * 0.03 + Math.sin(t * 5) * 0.4 * k('lantern') * live
      // 貓：平常慢慢呼吸，被摸就抬頭、甩尾巴
      const pet = THREE.MathUtils.smoothstep(k('cat'), 0.05, 0.6)
      cat.mesh.scale.y = 1 + Math.sin(t * 1.6) * 0.025
      head.mesh.position.y = 0.02 + pet * 0.012
      head.mesh.rotation.set(0.1 - pet * 0.3, -0.25 + pet * 0.5, pet * Math.sin(t * 7) * 0.12 * live)
      tail.mesh.rotation.y = Math.sin(t * 0.8) * 0.12 + pet * Math.sin(t * 6) * 0.35 * live
      for (const { b, m } of books) {
        const lift = Math.sin(Math.min(1, m.kick) * Math.PI) * live
        b.mesh.position.y = 0.112 + lift * 0.018
        b.mesh.position.z = dz + lift * 0.014
        b.mesh.rotation.z = Math.sin(t * 8) * 0.06 * m.kick * live
      }
    },
  })
}
