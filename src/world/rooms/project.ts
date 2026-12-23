// 天文台：深夜的圓頂。圓頂開口外面掛著 Annie 的專案，室內只有月光和一盞書桌燈
import * as THREE from 'three'
import { exhibits } from '../../content/exhibits'
import type { Frame } from '../types'
import { C, seeded, type P, type Rect } from './sculpt'
import { deg, doorway, garden, island, lines, ringInlay, round, roundAt, roundFloor, roundWall } from './shell'
import { DOT, DUST, LAMP, OWN, shaft, Stage, STAR, TWINKLE, WINK, type Room } from './stage'

const R = 0.55, BASE = 0.27, TAU = Math.PI * 2
const ART = { chart: [32, 32, 440, 300] as Rect, notes: [500, 32, 200, 260] as Rect, moon: [32, 360, 560, 96] as Rect }

function draw(c: CanvasRenderingContext2D) {
  { // 星圖
    const [x, y, w, h] = ART.chart, r = seeded(8)
    c.fillStyle = '#24406b'; c.fillRect(x, y, w, h)
    c.strokeStyle = '#6f8fbf'; c.lineWidth = 2
    for (const k of [130, 96, 58, 22]) { c.beginPath(); c.arc(x + w / 2, y + h / 2, k, 0, 7); c.stroke() }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; c.beginPath(); c.moveTo(x + w / 2, y + h / 2); c.lineTo(x + w / 2 + Math.cos(a) * 130, y + h / 2 + Math.sin(a) * 130); c.stroke() }
    c.strokeStyle = c.fillStyle = '#ffe6a8'; c.lineWidth = 3
    let px = x + 120, py = y + 100
    for (let i = 0; i < 9; i++) { const qx = x + 90 + r() * 260, qy = y + 50 + r() * 200; if (i && i % 4) { c.beginPath(); c.moveTo(px, py); c.lineTo(qx, qy); c.stroke() } c.beginPath(); c.arc(qx, qy, 4 + r() * 5, 0, 7); c.fill(); px = qx; py = qy }
  }
  { // 觀測筆記
    const [x, y, w, h] = ART.notes
    c.fillStyle = '#fdf3e0'; c.fillRect(x, y, w, h)
    lines(c, x + 22, y + 36, w - 44, 9, 23, '#7d7299', 6)
  }
  { // 月相
    const [x, y, w, h] = ART.moon
    c.fillStyle = '#2b2f5c'; c.fillRect(x, y, w, h)
    for (let i = 0; i < 7; i++) {
      const cx = x + 40 + i * 80, cy = y + h / 2, k = (i - 3) / 3
      c.fillStyle = '#4a4f86'; c.beginPath(); c.arc(cx, cy, 30, 0, 7); c.fill()
      c.fillStyle = '#ffe9b8'; c.beginPath()
      c.arc(cx, cy, 30, -Math.PI / 2, Math.PI / 2, k > 0)
      c.ellipse(cx, cy, 30 * Math.abs(1 - 2 * Math.abs(k)), 30, 0, Math.PI / 2, -Math.PI / 2, (Math.abs(k) > 0.5) !== k > 0)
      c.fill()
    }
  }
}

/** 圓頂內側投影的星圖 */
function skyMap() {
  const cv = document.createElement('canvas')
  cv.width = 1024; cv.height = 512
  const c = cv.getContext('2d')!, r = seeded(17)
  c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 512)
  c.strokeStyle = 'rgba(120,160,255,.22)'; c.lineWidth = 1.5
  for (let i = 0; i < 16; i++) { c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, 512); c.stroke() }
  for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, i * 85); c.lineTo(1024, i * 85); c.stroke() }
  const dot = (x: number, y: number, k: number, hex: string) => {
    const g = c.createRadialGradient(x, y, 0, x, y, k * 4)
    g.addColorStop(0, hex); g.addColorStop(0.3, 'rgba(160,190,255,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = g; c.fillRect(x - k * 4, y - k * 4, k * 8, k * 8)
  }
  for (let i = 0; i < 170; i++) dot(r() * 1024, 30 + r() * 470, 0.8 + r() * 1.6, '#cfe0ff')
  for (let i = 0; i < 12; i++) {
    let x = 50 + ((i * 86) % 960), y = 210 + r() * 230
    c.strokeStyle = 'rgba(255,224,150,.6)'; c.lineWidth = 2
    for (let j = 0; j < 4 + (i % 3); j++) {
      const nx = x + 16 + r() * 34, ny = Math.max(60, Math.min(480, y + (r() - 0.5) * 90))
      if (j) { c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke() }
      dot(nx, ny, 2.4 + r() * 1.6, '#fff2cc')
      x = nx; y = ny
    }
  }
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  return t
}

/** 星雲與銀河：CPU 先算好一張雜訊，著色器只取樣兩次 */
function nebulae(list: { at: P; size: number; a: string; b: string; kind: number }[], time: THREE.IUniform, still: THREE.IUniform) {
  const S = 128, px = new Uint8Array(S * S * 4), lattice = Array.from({ length: 4 }, (_, o) => { const r = seeded(40 + o); return Float32Array.from({ length: 1024 }, r) })
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0, amp = 0.5
    for (let o = 0; o < 4; o++) {
      const n = 4 << o, u = (x / S) * n, w = (y / S) * n, i = Math.floor(u), j = Math.floor(w), fu = (u - i) ** 2 * (3 - 2 * (u - i)), fw = (w - j) ** 2 * (3 - 2 * (w - j)), L = lattice[o]
      const at = (a: number, b: number) => L[(b % n) * n + (a % n)] // 32×32 以內
      v += amp * (at(i, j) * (1 - fu) * (1 - fw) + at(i + 1, j) * fu * (1 - fw) + at(i, j + 1) * (1 - fu) * fw + at(i + 1, j + 1) * fu * fw)
      amp *= 0.5
    }
    px[(y * S + x) * 4] = v * 270
    px[(y * S + x) * 4 + 3] = 255
  }
  const map = new THREE.DataTexture(px, S, S)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  const g = new THREE.InstancedBufferGeometry(), at: number[] = [], a: number[] = [], b: number[] = []
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  for (const n of list) { at.push(...n.at, n.size); const p = new THREE.Color(n.a), q = new THREE.Color(n.b); a.push(p.r, p.g, p.b, n.kind); b.push(q.r, q.g, q.b) }
  g.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4))
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4))
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(b), 3))
  g.instanceCount = list.length
  const pulse = { value: new THREE.Vector3() }
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map }, uTime: time, uStill: still, uPulse: pulse }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec4 iAt, iA; attribute vec3 iB; varying vec2 vP; varying vec4 vA; varying vec3 vB; void main(){ vP = position.xy; vA = iA; vB = iB; vec4 p = modelViewMatrix * vec4(iAt.xyz, 1.); p.xy += position.xy * iAt.w; gl_Position = projectionMatrix * p; }',
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uTime, uStill; uniform vec3 uPulse; varying vec2 vP; varying vec4 vA; varying vec3 vB;
      void main() {
        vec2 p = vP; float d = length(p), t = uTime; vec3 c;
        if (vA.w < .5) { // 銀河
          float u = p.x * .5 + p.y * .87, v = p.y * .5 - p.x * .87;
          float n = texture2D(uMap, vec2(v * .8, u * 1.1)).r, k = texture2D(uMap, vec2(v * 2.1 + .3, u * 2.4)).r;
          float band = exp(-pow((u - .12 + (n - .5) * .5) * 3.4, 2.));
          c = mix(vA.rgb, vB, n) * band * (.25 + n * .8) * (.4 + k) * smoothstep(1., .5, d);
        } else if (vA.w < 2.5) { // 還在形成的星雲，慢慢捲
          float w = 1.9 * (1. - d) + t * .12, s = sin(w), o = cos(w); p = mat2(o, -s, s, o) * p;
          float n = texture2D(uMap, p * .32 + vA.w * .37 + t * .006).r, k = texture2D(uMap, p * .7 - t * .01).r;
          float body = smoothstep(1., .1, d) * smoothstep(.34, .8, n * .75 + k * .4);
          float hit = vA.w < 1.5 ? uPulse.x : uPulse.y;
          body *= vA.w < 1.5 ? 1. : .72;
          c = mix(vA.rgb, vB, smoothstep(.1, .8, d + (k - .5) * .5)) * body * (.5 + hit * 1.8);
          c += vec3(1., .92, .82) * exp(-d * d * (70. - hit * 40.)) * (.2 + .1 * sin(t * 1.7 + vA.w * 2.) + hit);
        } else { // 偶爾劃過的流星
          float l = fract(t * .09 + .35), k = smoothstep(0., .02, l) * smoothstep(.09, .05, l) * (1. - uStill);
          vec2 q = vec2(p.x * .94 + p.y * .34, p.y * .94 - p.x * .34); float head = .9 - l * 20.;
          float x = q.x - head; c = vA.rgb * k * smoothstep(.02, 0., abs(q.y)) * step(0., x) * exp(-x * 4.);
        }
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }))
  m.frustumCulled = false
  m.renderOrder = -5
  return { mesh: m, map, pulse }
}

export function project(): Room {
  const st = new Stage('project', draw), f = st.fixed
  st.shine('#2a2c58', '#ffd99a')
  const FROM = -116, TO = 116, GAP = 34

  // ── 島與地板 ──
  island(f, (a) => 0.7 + 0.025 * Math.sin(a * 4 + 1) + 0.02 * Math.sin(a * 7), [
    [-0.03, 0, '#7fb79a', 0], [-0.03, 0.62, '#7fb79a', 0.03], [-0.032, 0.97, '#8fc7a4', 0.03], [-0.055, 1.03, '#6fa98c', 0.02], [-0.1, 0.99, '#9a7a86', 0.03],
    [-0.17, 0.9, '#8b6d80', 0.07], [-0.27, 0.7, C.purple, 0.12], [-0.39, 0.42, '#75668f', 0.16], [-0.48, 0.18, '#5f5480', 0.16],
  ])
  f.lathe([[0.56, -0.034], [0.6, -0.034], [0.6, -0.012], [0.556, -0.006], [0.55, -0.006]], 46, '#cdb7c4', 0, 0, 0, { vary: 0.09 })
  roundFloor(f, R, ['#a5786a', '#94695f', '#b58773', '#9c7067'], 0.052, 0.25)
  // 地上的行星軌道
  const ox = 0.02, oz = 0.12
  f.at(ox, 0.0012, oz, {}, (s) => {
    for (const [r, w] of [[0.1, 0.004], [0.165, 0.004], [0.235, 0.006]]) ringInlay(s, r - w / 2, r + w / 2, C.brass, 0, 44, 1)
    ;[[0.1, 0.8, 0.011, C.coral], [0.165, 2.7, 0.015, C.mint], [0.165, 5.4, 0.009, C.cream], [0.235, 1.7, 0.018, '#7fb4e6'], [0.235, 4.3, 0.013, C.gold]].forEach(([r, a, k, hex]) => s.at(Math.sin(a as number) * (r as number), 0.0008, Math.cos(a as number) * (r as number), {}, (s) => ringInlay(s, 0, k as number, hex as string, 0, 14, 0.6)))
  })

  // ── 圓牆：深紫護牆板、金色軌道 ──
  roundWall(f, FROM, TO, 40, [0, 0.055, 0.11, 0.165, 0.22, BASE].map((y) => ({ y, r: R, t: 0.045, hex: '#5a5590', out: C.cream, cut: C.cream })))
  for (let i = 0; i < 40; i++) {
    const a = FROM + ((i + 0.5) / 40) * (TO - FROM), w = round(a, R - 0.004)
    if (Math.abs(a + 62) < 9) continue
    f.box(0.0515, 0.2, 0.01, i % 2 ? '#4f4b85' : '#48447a', w.x, 0.104, w.z, { ry: w.ry, vary: 0.05, bevel: 0.003, seg: 0.07 })
    const k = round(a, R - 0.009)
    f.box(0.058, 0.008, 0.018, C.brass, k.x, 0.208, k.z, { ry: k.ry, bevel: 0.002, gloss: 1 })
    f.box(0.058, 0.014, 0.014, '#3a3768', k.x, 0.007, k.z, { ry: k.ry, bevel: 0 })
  }
  // 圓頂的導軌與滾輪
  for (let i = 0; i < 36; i++) {
    const a = FROM + ((i + 0.5) / 36) * (TO - FROM), w = round(a, R - 0.006)
    f.box(0.064, 0.02, 0.034, C.gold, w.x, BASE - 0.004, w.z, { ry: w.ry, gloss: 1, bevel: 0.004 })
    if (i % 3 === 1) { const k = round(a, R - 0.026); f.cyl(0.0105, 0.0105, 0.01, 10, C.iron, k.x, BASE - 0.02, k.z, { rx: Math.PI / 2, ry: k.ry, gloss: 0.8 }) }
  }

  // ── 圓頂 ──
  const dome = (a: number, e: number, r: number): P => [r * Math.cos(e) * Math.sin(a * deg), BASE + r * Math.sin(e), -r * Math.cos(e) * Math.cos(a * deg)]
  const SILL = 7 * deg, rows = [0, SILL, 0.3, 0.5, 0.7, 0.9, 1.1, 1.3, 1.46, Math.PI / 2], cols: number[] = []
  for (let i = 0; i <= 12; i++) cols.push(FROM + (i / 12) * (-GAP - FROM))
  for (let i = 1; i <= 8; i++) cols.push(-GAP + (i / 8) * GAP * 2)
  for (let i = 1; i <= 12; i++) cols.push(GAP + (i / 12) * (TO - GAP))
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < cols.length - 1; i++) {
    const a = cols[i], b = cols[i + 1], e = rows[j], g = rows[j + 1]
    if (j && a >= -GAP - 0.1 && b <= GAP + 0.1) continue
    f.face(['#2f3b72', '#2b366b', '#283263', '#252e5c', '#232b56', '#212850', '#1f254b', '#1e2348', '#1d2246'][j], dome(a, e, R), dome(b, e, R), dome(b, g, R), dome(a, g, R), 1, 1, { vary: 0.05 })
    f.face(C.coral, dome(b, e, R + 0.04), dome(a, e, R + 0.04), dome(a, g, R + 0.04), dome(b, g, R + 0.04), 1, 1, { vary: 0.03 })
  }
  const arc = (a: number, from: number, to: number, r: number) => Array.from({ length: 13 }, (_, i) => dome(a, from + ((to - from) * i) / 12, r))
  for (const a of [-GAP, GAP]) { f.tube(arc(a, SILL, 1.5, R + 0.016), 0.02, 6, C.coral); f.tube(arc(a, SILL, 1.5, R - 0.006), 0.0075, 6, C.gold, { gloss: 1 }) }
  for (const a of [FROM, TO]) { f.tube(arc(a, 0, 1.5, R + 0.02), 0.026, 6, C.cream); f.tube(arc(a, 0, 1.5, R + 0.0), 0.009, 6, C.gold, { gloss: 1 }) }
  for (const a of [-89, -61, 61, 89]) f.tube(arc(a, 0.02, 1.5, R - 0.002), 0.0065, 5, '#4a5796')
  f.cyl(0.05, 0.06, 0.03, 14, C.gold, 0, BASE + R + 0.03, 0, { gloss: 1, bevel: 0.004 })
  f.ico(0.026, 1, C.gold, 0, BASE + R + 0.066, 0, { gloss: 1 })
  // 投影在內壁的星圖
  const chart = skyMap(), shell = new THREE.BufferGeometry(), sp: number[] = [], suv: number[] = []
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < cols.length - 1; i++) {
    const a = cols[i], b = cols[i + 1], e = rows[j], g = rows[j + 1]
    if (j && a >= -GAP - 0.1 && b <= GAP + 0.1) continue
    for (const [x, y] of [[a, e], [b, e], [b, g], [a, e], [b, g], [a, g]]) { sp.push(...dome(x, y, R - 0.004)); suv.push(x / 180, y / 1.6) }
  }
  shell.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3))
  shell.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2))
  const beam = { value: 1 }, shift = { value: 0 }
  const proj = new THREE.Mesh(shell, new THREE.ShaderMaterial({
    uniforms: { uMap: { value: chart }, uK: beam, uX: shift }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vU; uniform float uX; void main(){ vU = uv + vec2(uX, 0.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D uMap; uniform float uK; varying vec2 vU; void main(){ gl_FragColor = vec4(texture2D(uMap, vU).rgb * uK * smoothstep(1., .75, vU.y), 1.);\n#include <colorspace_fragment>\n}',
  }))
  proj.renderOrder = 5
  st.scene.add(proj)

  // ── 門 ──
  const dw = round(-62, R - 0.012)
  const door = doorway(st, [dw.x, 0, dw.z], dw.ry, { leaf: '#3d6d96', trim: C.navy, frame: C.gold, port: '#9fb4ff' })
  st.leave(door.mark, [door.leaf], roundAt(-62, 0.43))
  // 月相長匾
  f.at(...(() => { const w = round(-90, R - 0.016); return [w.x, 0.15, w.z] as const })(), { ry: 90 * deg }, (s) => { s.box(0.2, 0.046, 0.008, C.brass, 0, 0, 0, { gloss: 1 }); s.print(0.19, 0.036, ART.moon, 0, 0, 0.0052) })

  // ── 開口外的三顆星 ──
  const SZ = -0.68
  const S0: P = [0.095, 0.585, SZ]
  const sm = st.mark('star-0', false)
  const star = st.part({ mark: sm, ao: 0 }).put(S0[0], S0[1], S0[2])
  star.solid = star.cast = star.receive = false
  star.ico(0.0125, 1, '#fff1c4', 0, 0, 0, { glow: 1 })
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, L = i % 2 ? 0.02 : 0.036; star.cyl(0, 0.0072, L, 4, i % 2 ? '#ffc95e' : '#ffe08c', Math.sin(a) * (0.008 + L / 2), Math.cos(a) * (0.008 + L / 2), 0, { rz: -a, glow: 1 }) }
  // 一張考卷，打勾的那一筆收在最亮的星上
  const web = st.part({ mark: sm, ao: 0 })
  web.solid = web.cast = web.receive = false
  const sheet: P[] = [[-0.075, 0.612, SZ], [0.03, 0.628, SZ], [0.052, 0.47, SZ], [-0.055, 0.455, SZ]], tick: P[] = [[-0.04, 0.545, SZ], [-0.01, 0.507, SZ], S0]
  const wire = (a: P, b: P, r: number, hex: string) => web.tube([a, b], r, 4, hex, { glow: 0.8, vary: 0 })
  sheet.forEach((p, i) => wire(p, sheet[(i + 1) % 4], 0.0009, '#7f98d8'))
  wire(tick[0], tick[1], 0.0017, '#ffdf9a'); wire(tick[1], [S0[0] - 0.018, S0[1] - 0.013, SZ], 0.0017, '#ffdf9a')
  for (const p of [...sheet, tick[0], tick[1]]) { web.ico(0.0052, 0, '#fff3d0', p[0], p[1], p[2], { glow: 1 }); st.glow.add(p[0], p[1], p[2] + 0.01, 0.022, '#cfdcff', 0.6, { shape: STAR, move: TWINKLE, phase: p[0] * 9 + 1 }) }
  st.glow.add(...S0, 0.13, '#ff9d3a', 0.42, { chan: OWN })
  st.glow.add(S0[0], S0[1], S0[2] + 0.02, 0.12, '#ffe3a0', 0.6, { shape: STAR, chan: OWN })
  // 點擊範圍比星星大一點
  const hit = (x: number, y: number, r: number) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6)); o.position.set(x, y, SZ); o.visible = false; st.scene.add(o); return o }
  const seats = [[0.02, -0.36], [-0.2, -0.32], [0.21, -0.31], [-0.1, -0.35], [0.12, -0.35]] as const
  st.read('star-0', '看', [star, web, hit(S0[0], S0[1], 0.05), hit(0, 0.54, 0.075)], seats[0], 0.12)
  // 還沒命名的星：數量跟著內容走
  const later = exhibits.filter((e) => e.room === 'project' && e.id !== 'star-0').slice(0, 4)
  const places = [[-0.215, 0.45], [0.225, 0.43], [-0.2, 0.62], [0.2, 0.64]]
  const clouds = later.map((e, i) => { const [x, y] = places[i]; st.mark(e.id, false); st.read(e.id, '看', [hit(x, y, 0.075)], seats[i + 1], 0.12); return { at: [x, y, SZ] as P, size: 0.105, a: ['#ffb9a0', '#a7f0d2'][i % 2], b: ['#7a5bd0', '#3a6fae'][i % 2], kind: 1 + (i % 2) } })
  const neb = nebulae([{ at: [0.1, 0.9, -1.9], size: 1.7, a: '#3f5fb0', b: '#c98ad0', kind: 0 }, ...clouds, { at: [0.05, 0.66, -0.9], size: 0.3, a: '#fff3d8', b: '#ffffff', kind: 3 }], st.uTime, st.uStill)
  st.scene.add(neb.mesh)
  const rand = seeded(23)
  for (let i = 0; i < 130; i++) st.glow.add((rand() - 0.5) * 1.1, 0.3 + rand() * 0.9, -1.1 - rand() * 0.4, 0.0022 + rand() ** 3 * 0.007, ['#dfe9ff', '#ffffff', '#ffd9b0', '#b9c9ff'][i % 4], 0.4 + rand() * 0.6, { shape: DOT, move: TWINKLE, phase: rand() })
  // 站位：三顆嵌在地上的小星
  ;[[0, C.gold], [1, '#ffb9a0'], [2, '#9fe6cc']].forEach(([i, hex]) => { const [x, z] = seats[i as number]; f.at(x, 0.0018, z, {}, (s) => { for (let j = 0; j < 10; j++) { const a = (j / 10) * TAU, b = ((j + 1) / 10) * TAU, p = j % 2 ? 0.011 : 0.026, q = j % 2 ? 0.026 : 0.011; s.face(hex as string, [0, 0, 0], [Math.sin(a) * p, 0, Math.cos(a) * p], [Math.sin(b) * q, 0, Math.cos(b) * q], [Math.sin(b) * q, 0, Math.cos(b) * q], 1, 1, { glow: 0.55, vary: 0 }) } }) })

  // ── 望遠鏡 ──
  const tm = st.mark('telescope'), tx = -0.2, tz = 0.03, ty = 0.185
  const pier = st.part({ mark: tm }).put(tx, 0, tz)
  pier.lathe([[0, 0], [0.078, 0], [0.078, 0.012], [0.062, 0.02], [0.056, 0.026], [0.03, 0.04], [0.024, 0.09], [0.034, 0.1], [0.034, 0.112], [0, 0.112]], 14, [C.oak, C.oak, C.brass, C.brass, C.oak, C.navy, C.brass, C.brass, C.brass], 0, 0, 0, { gloss: 0.5 })
  const yaw = new THREE.Group(), tip = new THREE.Group()
  yaw.position.set(tx, 0, tz); tip.position.y = ty
  st.scene.add(yaw); yaw.add(tip)
  const yoke = st.part({ parent: yaw, mark: tm, ao: 0.6 })
  yoke.solid = false
  yoke.at(0, 0.117, 0, { rx: -Math.PI / 2 }, (s) => { s.gear(20, 0.044, 0.01, { rim: C.brass, spoke: C.brass, spokes: 5, gloss: 1 }) })
  for (const k of [-1, 1]) { yoke.box(0.011, 0.09, 0.03, C.brass, k * 0.05, 0.16, 0, { gloss: 1 }); yoke.cyl(0.018, 0.018, 0.012, 12, C.gold, k * 0.057, ty, 0, { rz: Math.PI / 2, gloss: 1 }) }
  yoke.box(0.11, 0.012, 0.034, C.brass, 0, 0.122, 0, { gloss: 1 })
  const tube = st.part({ parent: tip, mark: tm, ao: 0.6 })
  tube.solid = false
  // 鏡筒沿 −z：目鏡在後，物鏡在前
  tube.at(0, 0, 0, { rx: -Math.PI / 2 }, (s) => {
    s.lathe([[0, -0.2], [0.009, -0.2], [0.011, -0.196], [0.011, -0.17], [0.016, -0.168], [0.016, -0.14], [0.026, -0.136], [0.026, -0.05], [0.031, -0.048], [0.031, -0.036], [0.034, -0.034], [0.037, 0.18], [0.043, 0.182], [0.043, 0.205], [0.036, 0.205], [0.034, 0.19], [0, 0.192]],
      16, [C.navy, C.navy, C.navy, C.brass, C.brass, C.gold, C.brass, C.gold, C.gold, C.gold, '#3f7299', C.gold, C.gold, C.gold, C.ink, '#7fa8d8'], 0, 0, 0, { gloss: 0.85 })
    for (const y of [0.02, 0.11]) s.torus(0.0365, 0.0035, 18, 5, C.gold, 0, y, 0, { gloss: 1 })
    // 尋星鏡
    s.cyl(0.0085, 0.0085, 0.1, 9, C.brass, 0, 0.0, 0.05, { gloss: 1 }); s.cyl(0.011, 0.011, 0.012, 9, C.gold, 0, 0.05, 0.05, { gloss: 1 })
    for (const y of [-0.02, 0.03]) s.box(0.005, 0.006, 0.02, C.brass, 0, y, 0.04, { gloss: 1 })
    s.torus(0.02, 0.0025, 14, 5, C.gold, 0.036, -0.08, 0, { rz: Math.PI / 2, gloss: 1 })
  })
  st.play('telescope', '轉動望遠鏡', [pier, yoke, tube], [tx + 0.1, tz + 0.1], 0.13)
  // 觀測凳
  f.cyl(0.03, 0.028, 0.012, 10, C.coral, -0.29, 0.056, 0.2, { bevel: 0.003 })
  for (let i = 0; i < 3; i++) f.cyl(0.0035, 0.005, 0.052, 5, C.oak, -0.29 + Math.cos(i * 2.1) * 0.02, 0.026, 0.2 + Math.sin(i * 2.1) * 0.02)

  // ── 右側：沿牆書櫃與書桌 ──
  for (let i = 0; i < 7; i++) {
    const a = 47 + i * 9.4, w = round(a, R - 0.05)
    f.at(w.x, 0, w.z, { ry: w.ry }, (s) => {
      s.box(0.088, 0.008, 0.062, C.oak, 0, 0.188, 0); s.box(0.088, 0.006, 0.058, C.oak, 0, 0.097, 0); s.box(0.088, 0.016, 0.06, C.bark, 0, 0.008, 0)
      s.box(0.006, 0.18, 0.06, C.oak, 0.043, 0.095, 0, { seg: 0.06 }); s.box(0.086, 0.17, 0.004, '#4c3440', 0, 0.1, -0.026, { bevel: 0 })
      for (const y of [0.016, 0.1]) {
        let x = -0.038
        while (x < 0.026) {
          const t = 0.006 + s.rand() * 0.006, h = 0.05 + s.rand() * 0.024, lean = s.rand() < 0.12 ? 0.2 : 0
          s.box(t, h, 0.036, ['#f0745f', '#f6c25b', '#5fb08d', '#7fb4e6', '#fff8ef', '#b79bb8', '#2b5876'][Math.floor(s.rand() * 7)], x + t / 2, y + h / 2, 0.006, { bevel: 0, rz: lean, vary: 0.1 })
          x += t + 0.0012 + lean * 0.03
        }
      }
    })
  }
  // 櫃上：捲起的星圖、沙漏、盆栽、相框
  const topAt = (a: number) => round(a, R - 0.05)
  for (const [a, k] of [[52, 0], [55, 1]]) { const w = topAt(a); f.cyl(0.006, 0.006, 0.07, 8, k ? '#f3dfb8' : '#e6cfa4', w.x, 0.199 + k * 0.0, w.z + k * 0.014, { rz: Math.PI / 2, ry: w.ry + 0.2 }) }
  { const w = topAt(100); f.lathe([[0, 0], [0.016, 0], [0.016, 0.005], [0.012, 0.007], [0.003, 0.022], [0.012, 0.037], [0.016, 0.039], [0.016, 0.044], [0, 0.044]], 10, [C.brass, C.brass, C.brass, '#ffe6b0', '#d8e6f2', C.brass, C.brass, C.brass], w.x, 0.192, w.z, { gloss: 0.8 }) }
  // 書桌
  const kx = 0.27, kz = 0.075
  f.at(kx, 0, kz, { ry: -0.35 }, (s) => {
    s.box(0.18, 0.012, 0.105, C.honey, 0, 0.073, 0, { bevel: 0.003 }); s.box(0.17, 0.02, 0.095, C.oak, 0, 0.058, 0)
    for (const i of [-1, 1]) for (const k of [-1, 1]) s.cyl(0.006, 0.0085, 0.05, 6, C.oak, i * 0.076, 0.025, k * 0.04)
    for (const k of [-1, 1]) s.ico(0.004, 1, C.brass, k * 0.04, 0.058, 0.049, { gloss: 1 })
    s.print(0.088, 0.06, ART.chart, -0.02, 0.0795, 0.016, { rx: -Math.PI / 2 })
    s.print(0.034, 0.044, ART.notes, 0.056, 0.0797, 0.022, { rx: -Math.PI / 2 })
    s.cyl(0.0022, 0.0022, 0.05, 5, C.coral, 0.012, 0.082, 0.034, { rz: Math.PI / 2, ry: 0.4 })
    // 檯燈
    s.cyl(0.014, 0.018, 0.007, 10, C.brass, 0.07, 0.082, -0.03, { gloss: 1 }); s.cyl(0.0028, 0.0028, 0.056, 6, C.brass, 0.07, 0.11, -0.03, { gloss: 1 })
    s.lathe([[0.026, 0], [0.013, 0.026], [0, 0.028]], 10, '#58b08e', 0.07, 0.13, -0.03, { glow: 0.35, chan: LAMP }); s.lathe([[0, 0.012], [0.0255, 0]], 10, '#ffe2a0', 0.07, 0.13, -0.03, { glow: 1.2, chan: LAMP })
    // 椅子
    s.box(0.05, 0.008, 0.046, C.coral, -0.02, 0.046, 0.1); for (const i of [-1, 1]) for (const k of [-1, 1]) s.cyl(0.0034, 0.0042, 0.044, 5, C.bark, -0.02 + i * 0.02, 0.022, 0.1 + k * 0.018)
    s.box(0.048, 0.034, 0.006, C.coral, -0.02, 0.088, 0.122); for (const i of [-1, 1]) s.box(0.005, 0.06, 0.005, C.bark, -0.02 + i * 0.02, 0.072, 0.123)
  })
  const lampAt: P = [kx + 0.055, 0.128, kz - 0.005]
  st.glow.add(...lampAt, 0.13, '#ff9d48', 0.4, { chan: LAMP })
  // 桌上的天球儀
  const gm = st.mark('globe', false), gx = kx - 0.075, gz = kz - 0.055
  const base = st.part({ mark: gm }).put(gx, 0.079, gz)
  base.lathe([[0, 0], [0.018, 0], [0.014, 0.005], [0.004, 0.009], [0.004, 0.02], [0, 0.02]], 10, C.brass, 0, 0, 0, { gloss: 1 })
  base.torus(0.031, 0.002, 24, 5, C.brass, 0, 0.048, 0, { rx: Math.PI / 2, rz: 0, gloss: 1 })
  const ball = st.part({ mark: gm, ao: 0.3 }).put(gx, 0.127, gz)
  ball.solid = ball.cast = false
  ball.ico(0.026, 2, '#35548f', 0, 0, 0, { gloss: 0.6, vary: 0.08 })
  for (let i = 0; i < 14; i++) { const a = i * 2.4, e = Math.asin(-0.85 + (i / 13) * 1.7); ball.ico(0.0022, 0, '#ffe6a8', Math.cos(e) * Math.sin(a) * 0.0262, Math.sin(e) * 0.0262, Math.cos(e) * Math.cos(a) * 0.0262, { glow: 0.9 }) }
  ball.torus(0.0268, 0.0011, 24, 4, C.gold, 0, 0, 0, { gloss: 1 })
  st.play('globe', '轉轉天球儀', [base, ball], [gx - 0.09, gz + 0.02], 0.08)

  // ── 星圖投影機 ──
  const pm = st.mark('projector', false), qx = 0.02, qz = 0.12
  const foot = st.part({ mark: pm }).put(qx, 0, qz)
  foot.lathe([[0, 0], [0.04, 0], [0.036, 0.01], [0.012, 0.018], [0.009, 0.045], [0.018, 0.054], [0, 0.054]], 12, [C.navy, C.brass, C.navy, C.brass, C.brass, C.brass], 0, 0, 0, { gloss: 0.9 })
  for (const k of [-1, 1]) foot.tube([[k * 0.014, 0.05, 0], [k * 0.032, 0.064, 0], [k * 0.034, 0.082, 0]], 0.0032, 5, C.brass, { gloss: 1 })
  const orb = st.part({ mark: pm, ao: 0 }).put(qx, 0.084, qz)
  orb.solid = orb.cast = false
  orb.ico(0.026, 1, '#30406f', 0, 0, 0, { gloss: 0.9 })
  for (let i = 0; i < 22; i++) { const a = i * 2.39996, y = 1 - (2 * (i + 0.5)) / 22, r = Math.sqrt(1 - y * y); orb.ico(0.0032, 0, i % 3 ? '#ffeab4' : '#b9ccff', Math.sin(a) * r * 0.0255, y * 0.0255, Math.cos(a) * r * 0.0255, { glow: 1.1, chan: OWN }) }
  st.glow.add(qx, 0.084, qz, 0.1, '#7f95ff', 0.4, { chan: OWN })
  st.scene.add(shaft([qx, 0.09, qz], [qx, 0.62, qz - 0.1], 0.014, 0.3, '#6f8cff', 0.065))
  st.play('projector', '打開星圖投影', [foot, orb], [qx, qz + 0.11], 0.1)

  // ── 垂掛的行星 ──
  const om = st.mark('orrery', false)
  const orrery = st.part({ mark: om, ao: 0 }).put(0.3, 0.5, -0.02)
  orrery.solid = orrery.cast = false
  orrery.cyl(0.0014, 0.0014, 0.2, 4, C.brass, 0, 0.11, 0)
  orrery.ico(0.022, 1, '#ffcf6a', 0, 0, 0, { glow: 0.85, chan: LAMP })
  ;[[0.05, 0.4, 0.007, C.coral], [0.078, 2.2, 0.011, C.mint], [0.105, 3.9, 0.0125, '#7fb4e6'], [0.132, 5.3, 0.009, C.purple], [0.132, 1.5, 0.006, C.cream]].forEach(([r, a, k, hex], i) => {
    const x = Math.sin(a as number) * (r as number), z = Math.cos(a as number) * (r as number), y = -0.012 * i
    orrery.tube([[0, 0.02 - i * 0.004, 0], [x, 0.02 - i * 0.004, z], [x, y - 0.005, z]], 0.0013, 4, C.brass, { gloss: 1 })
    orrery.ico(k as number, 1, hex as string, x, y - 0.012, z, { gloss: 0.4 })
    if (i === 2) orrery.torus(0.019, 0.0016, 16, 4, C.gold, x, y - 0.012, z, { rx: 0.4, gloss: 1 })
  })
  st.glow.add(0.3, 0.5, -0.02, 0.08, '#ff9d48', 0.35, { chan: LAMP })
  st.play('orrery', '撥動行星', [orrery], [0.2, -0.08], 0.05)

  // ── 屋外與光點 ──
  garden(f, [[-0.63, 0.16, 'tuft'], [-0.52, 0.4, 'shrub', 0.8], [-0.34, 0.52, 'tuft', 1.2], [-0.12, 0.62, 'flower'], [0.12, 0.6, 'tuft'], [0.34, 0.54, 'stone', 1.2], [0.5, 0.42, 'flower', 1.1], [0.63, 0.15, 'shrub', 0.8], [0.6, 0.3, 'tuft']], -0.032)
  for (let i = 0; i < 24; i++) st.glow.add(-0.05, 0.32, -0.05, 0.0018 + (i % 3) * 0.0007, '#bcd0ff', 0.7, { shape: DOT, move: DUST, phase: (i * 0.618) % 1, sx: 0.8, sy: 0.6 })
  for (const [x, y, z, p] of [[tx + 0.02, 0.24, tz + 0.02, 0.2], [gx + 0.01, 0.15, gz + 0.03, 0.55], [qx + 0.015, 0.1, qz + 0.03, 0.8]]) st.glow.add(x, y, z, 0.03, '#ffe9c0', 0.9, { shape: STAR, move: WINK, phase: p })

  // ── 燈光：開口照進來的月光會投影，書桌燈補暖色 ──
  st.key('#a9bdff', 5, [0.22, 1.35, -1.5], [-0.02, 0, 0.12], 0.36, 3)
  st.fill('#8794e6', '#b87488', 1.35)
  const desk = st.bulb('#ffb06a', 0.34, [lampAt[0] - 0.02, lampAt[1] + 0.05, lampAt[2] + 0.05], 1.3, 1.3)
  st.bulb('#ffc9a0', 0.62, [-0.35, 0.5, 1.0], 2.2, 1.2)
  st.sky(['#070d24', '#0f1a3c', '#26305f', '#5a4a86', '#8d6a94'], 150)
  st.vignette('#050a1c', 0.5)
  st.finish('#3a3066')

  const k = (id: string) => st.marks.get(id)?.kick ?? 0
  // 望遠鏡輪流對準每一顆星
  const targets = [[0.62, 0.62, -0.62], [...S0], ...clouds.map((c) => [...c.at])].map(([x, y, z]) => ({ yaw: Math.atan2(-(x - tx), -(z - tz)), tip: Math.atan2(y - ty, Math.hypot(x - tx, z - tz)) }))
  let aim = 0, turn = 0
  st.marks.get('telescope')!.hook = () => { aim = (aim + 1) % targets.length }
  yaw.rotation.y = targets[0].yaw
  tip.rotation.x = targets[0].tip
  return st.room({
    inside: (x, z) => Math.hypot(x, z) < 0.51,
    entry: { x: -0.41, z: -0.03, heading: 1.2 },
    bounds: { minX: -0.47, maxX: 0.47, minZ: -0.45, maxZ: 0.46 },
    blockers: [
      { x: tx, z: tz, r: 0.08 }, { x: -0.29, z: 0.2, r: 0.032 }, { x: kx - 0.05, z: kz - 0.015, r: 0.065 }, { x: kx + 0.05, z: kz + 0.02, r: 0.065 }, { x: kx + 0.02, z: kz + 0.1, r: 0.036 }, { x: qx, z: qz, r: 0.045 },
      ...[50, 64, 78, 92, 104].map((a) => { const [x, z] = roundAt(a, R - 0.04); return { x, z, r: 0.07 } }),
      { x: -0.55, z: -0.5, r: 0.2 }, { x: 0.55, z: -0.5, r: 0.2 }, { x: -0.56, z: 0.44, r: 0.22 }, { x: 0.56, z: 0.44, r: 0.22 },
    ],
    frameFor: st.frame({ target: [0, 0.275, -0.05], pitch: 0.17, w: 1.3, h: 0.83 }, { target: [0, 0.3, 0], pitch: 0.24, w: 1.16, h: 1.7 }),
    update(fr: Frame) {
      const dt = st.tick(fr), t = st.time, live = fr.still ? 0 : 1, ease = fr.still ? 1 : 1 - Math.exp(-fr.dt * 2.2)
      const goal = targets[aim], d = goal.yaw - yaw.rotation.y
      yaw.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * ease
      tip.rotation.x += (goal.tip - tip.rotation.x) * ease
      st.uChan.value[OWN] = (fr.still ? 0.95 : 0.9 + 0.1 * Math.sin(t * 2.4)) + k('star-0') * 0.7 + k('projector') * 0.3
      st.uChan.value[LAMP] = 1 + k('orrery') * 0.3
      desk.intensity = 0.34
      star.mesh.rotation.z = t * 0.12 + k('star-0') * Math.sin(t * 6) * 0.3 * live
      star.mesh.scale.setScalar(1 + (0.06 * Math.sin(t * 2.4)) * live + k('star-0') * 0.5)
      neb.pulse.value.set(k('star-1'), k('star-2'), 0)
      shift.value += dt * (0.004 + k('projector') * 0.22)
      beam.value = 0.55 + k('projector') * 0.6
      orb.mesh.rotation.y += dt * (0.25 + k('projector') * 9)
      ball.mesh.rotation.y += dt * (0.12 + k('globe') * 12)
      turn += dt * (0.12 + k('orrery') * 5)
      orrery.mesh.rotation.y = turn
      door.swing()
    },
    dispose() { chart.dispose(); neb.map.dispose() },
  })
}
