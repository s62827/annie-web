import * as THREE from 'three'
import { choose, houses, signSheet, tones, yard, type Doorway, type Sign } from './houses'
import type { Tick } from './orbit'
import { ball, box, cone, cyl, gable, GLASS, Kit, lit, paintMat, ring, roof, tris, wind, windowAt, type Soup } from './kit'
import { bakeShade, footing, live, mat, newFooting, plots as fields, preparePlots, R, RESERVED, rng, ROOM, SEA, shade, sites, stand, surface, type SiteKey } from './terrain'

/** boost 由互動反應寫入，疊在平常的轉速／亮度上 */
export type Spin = { o: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number; boost: number }
export type Glow = { id: number; k: number; boost: number; halo?: THREE.SpriteMaterial; pool?: THREE.MeshBasicMaterial }
export type DoorKey = 'home' | 'about' | 'project' | 'blog'
/** 走路用：擋路的圓、可以站上去的圓台。radius 是從球心看的弧度，top 是站立面到球心的距離 */
export type Solid = { dir: THREE.Vector3; radius: number }
export type Pad = Solid & { top: number }
/** 蓋房子需要的專案資料。第一個是天文台，其餘照順序分配空地 */
export type Built = Sign & { slug: string }
/** 房子的八種外型，室內依這個選 */
export type Kind = 'greenhouse' | 'clocktower' | 'treehouse' | 'warehouse' | 'bellpavilion' | 'workshop' | 'stonetower' | 'teahouse'
/** 一塊專案用地。slug 是 null 代表還空著；top 是標籤要離地多高；天文台和空地沒有 kind */
export type Plot = { slug: string | null; kind?: Kind; /** 配色編號，室內用同一套 */ tone?: number; dir: THREE.Vector3; group: THREE.Group; door?: THREE.Mesh; entry?: Doorway['entry']; top: number }

const C = {
  white: '#fff6ea', coral: '#ef7560', navy: '#2f5c7c', wood: '#b98464', plank: '#d3a37d', stone: '#e6d6d0', paver: '#f4eae0',
  gold: '#f3bd58', leaf: '#5fb08a', dark: '#22384a', brick: '#d8806a', cream: '#f7e6cf', straw: '#efc877',
}

const haloMap = () => {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.25, 'rgba(255,255,255,.42)')
  r.addColorStop(0.6, 'rgba(255,255,255,.1)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

/** 蓋地標。要先呼叫 preparePlots(projects.length) 再建立地形。groups 的 +z 是正面，門開在正面，門軸在左側（rotation.y 轉負值就會往外打開） */
export function createLandmarks(planet: THREE.Group, projects: Built[] = [{ slug: '', title: '' }]) {
  preparePlots(projects.length)
  const rand = rng(61)
  const groups = {} as Record<SiteKey, THREE.Group>
  const doors = {} as Record<DoorKey, THREE.Mesh>
  const entries = {} as Record<DoorKey, { out: THREE.Vector3; in: THREE.Vector3 }>
  const solids: Solid[] = [], pads: Pad[] = []
  /** 會被地平線擋住的東西 */
  const stands: { g: THREE.Group; dir: THREE.Vector3 }[] = []
  const spins: Spin[] = [], glows: Glow[] = []
  const hinges: THREE.Mesh[] = [], boards: (Sign & { corners: THREE.Vector3[] })[] = []
  const paint = paintMat(), cloth = paintMat({ side: THREE.DoubleSide, roughness: 0.95 })
  const map = haloMap()

  /** 會發光的部位。k 是夜裡的亮度，halo 是光暈，pool 是灑在地上的一圈光：[x, y, z, 半徑] */
  const glow = (k: number): Glow => {
    const g: Glow = { id: glows.length + 1, k, boost: 0 }
    glows.push(g)
    return g
  }
  const halo = (g: Glow, parent: THREE.Object3D, x: number, y: number, z: number, size: number) => {
    g.halo = new THREE.SpriteMaterial({ map, color: '#ffc877', blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })
    const o = new THREE.Sprite(g.halo)
    o.position.set(x, y, z)
    o.scale.setScalar(size)
    o.renderOrder = 5
    o.raycast = () => {}
    parent.add(o)
  }
  const pool = (g: Glow, parent: THREE.Object3D, x: number, y: number, z: number, r: number) => {
    g.pool = new THREE.MeshBasicMaterial({ map, color: '#ff9a3c', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })
    const o = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 1.6).rotateX(-Math.PI / 2 + 0.05), g.pool)
    o.position.set(x, y, z)
    o.renderOrder = 4
    o.raycast = () => {}
    parent.add(o)
  }

  const foot = newFooting(), spin = new THREE.Quaternion(), tilt = new THREE.Quaternion(), turned = new THREE.Euler()
  const upAt = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0)

  const own = (key: DoorKey, d: Doorway) => { doors[key] = d.leaf; entries[key] = d.entry }
  const plot = (key: SiteKey, scale: number, floor: number, sea = false) => {
    const l = lot(key, sites[key].dir, scale, floor, sea)
    groups[key] = l.g
    return l
  }
  /** 開一塊工地。solid 和 pad 用和模型相同的本地座標，走路的判定就不會跟外觀脫節 */
  const lot = (name: string, dir: THREE.Vector3, scale: number, floor: number, sea = false) => {
    const g = new THREE.Group()
    stands.push({ g, dir })
    g.name = name
    g.position.copy(dir).multiplyScalar(sea ? SEA - 0.005 : surface(dir) - 0.012)
    g.quaternion.copy(stand(dir))
    g.scale.setScalar(scale)
    planet.add(g)
    const k = new Kit(floor), core = g.position.length() / scale
    const spot = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).multiplyScalar(scale).applyQuaternion(g.quaternion).add(g.position)
    /** 這個位置真正的地面高度（本地座標）。地面是一片片切面，而且會順著星球往下彎 */
    const low = (x: number, z: number) => {
      let y = 0
      for (let n = 0; n < 2; n++) {
        const v = spot(x, y, z), len = v.length()
        if (!footing(v.divideScalar(len), foot)) break
        y += (foot.pos.length() - len) / scale
      }
      return y
    }
    /** 一塊範圍底下，地面最低的高度 */
    const dip = (x: number, z: number, rx: number, rz = rx) => {
      let y = low(x, z)
      for (let i = 0; i < 12; i++) y = Math.min(y, low(x + Math.sin(i * 0.5236) * rx, z + Math.cos(i * 0.5236) * rz))
      for (const i of [1, -1]) for (const j of [1, -1]) y = Math.min(y, low(x + i * rx * 0.72, z + j * rz * 0.72))
      return y
    }
    /** 離地 h 的點，寫進 out；upAt 是當地的「上」 */
    const above = (x: number, z: number, h: number, out: THREE.Vector3) => {
      const y = low(x, z)
      k.floor = y + floor
      upAt.set(x, y + core, z).normalize()
      return out.set(x, y, z).addScaledVector(upAt, h)
    }
    /** 立在地上：h 是零件中心離地多高，零件會順著當地的「上」站直 */
    const rest = (shape: Soup | THREE.BufferGeometry, color: string, x: number, z: number, h: number, rx = 0, ry = 0, rz = 0) => {
      above(x, z, h, p0)
      turned.setFromQuaternion(tilt.setFromUnitVectors(Y, upAt).multiply(spin.setFromEuler(turned.set(rx, ry, rz))))
      k.add(shape, color, p0.x, p0.y, p0.z, turned.x, turned.y, turned.z)
      k.floor = floor
    }
    /** 圍籬的橫桿：兩端都離地 h */
    const rail = (color: string, x0: number, z0: number, x1: number, z1: number, h: number, t: number) => {
      above(x0, z0, h, p0)
      above(x1, z1, h, p1)
      const len = p1.sub(p0).length()
      p0.addScaledVector(p1, 0.5)
      turned.setFromQuaternion(tilt.setFromUnitVectors(X, p1.divideScalar(len)))
      k.add(box(len + 0.008, t, t), color, p0.x, p0.y, p0.z, turned.x, turned.y, turned.z)
      k.floor = floor
    }
    /** 地基：檯面在 top，底部一定埋進土裡 */
    const base = (r0: number, r1: number, top: number, n: number) => {
      const y = dip(0, 0, r1) - 0.035
      k.add(cyl(r0, r1, top - y, n), C.stone, 0, (top + y) / 2)
    }
    /** 方形的基腳 */
    const plinth = (w: number, d: number, top: number, x: number, z: number) => {
      const y = dip(x, z, w * 0.7, d * 0.7) - 0.03
      k.add(box(w, top - y, d), C.stone, x, (top + y) / 2, z)
    }
    const solid = (x: number, z: number, r: number) => {
      const v = spot(x, 0, z), len = v.length()
      solids.push({ dir: v.divideScalar(len), radius: (r * scale) / len })
    }
    /** 高度取在離圓台中心 rim 的地方，因為平台是平的、球面是彎的 */
    const pad = (x: number, y: number, z: number, r: number, rim = 0) => {
      const v = spot(x, y, z), top = spot(x, y, z + rim).length()
      pads.push({ dir: v.normalize(), radius: (r * scale) / top, top })
    }
    return {
      g, k, rest, rail, dry: (x: number, z: number) => spot(x, low(x, z), z).length() > SEA + 0.02, base, plinth, dip, solid, pad,
      /** 門框、門後的暗處、可以打開的門板。x 是門的中線，y 是門檻，z 是牆面 */
      door(key: string, color: string, x: number, y: number, z: number, w = 0.115, h = 0.155): Doorway {
        const t = 0.016
        for (const s of [1, -1]) k.add(box(t, h + t, 0.05), C.wood, x + s * (w / 2 + t / 2), y + (h + t) / 2, z - 0.014)
        k.add(box(w + t * 3.2, t * 1.2, 0.062), C.wood, x, y + h + t * 0.6, z - 0.01)
        // 專案的門從太空看不畫門板，所以門後留一點門的顏色
        const behind = key in sites ? C.dark : `#${new THREE.Color(color).lerp(new THREE.Color(C.dark), 0.4).getHexString()}`
        k.add(box(w, h, 0.004), behind, x, y + h / 2, z - 0.002)
        k.add(box(w + 0.05, 0.012, 0.05), C.stone, x, y - 0.004, z + 0.012)
        // 門板：三片直木板、兩道橫檔、把手
        const leaf = new Kit(0, 0.16)
        for (let i = 0; i < 3; i++) leaf.add(box(w / 3 - 0.003, h - 0.004, 0.01), color, (w / 3) * (i + 0.5), h / 2, 0)
        for (const v of [0.2, 0.78]) leaf.add(box(w - 0.012, 0.012, 0.015), color, w / 2, h * v, 0.001)
        leaf.add(ball(0.007, 0), C.gold, w * 0.86, h * 0.47, 0.012)
        const o = leaf.build(paint, g, `door-${key}`, false)
        o.position.set(x - w / 2, y, z + 0.012)
        hinges.push(o)
        return { leaf: o, entry: { out: spot(x, y, z + 0.012 + 0.12 / scale), in: spot(x, y, z - 0.05 / scale) } }
      },
      /** 從平台邊緣 z 走到地面的石階。階數看實際落差，最後一階貼著草地，每一階都埋進土裡。回傳盡頭的 z */
      steps(x: number, top: number, z: number, w = 0.17) {
        const tread = 0.05, last = 0.013, drop = top - low(x, z), n = Math.max(1, Math.ceil((drop - last) / 0.023))
        for (let i = 0; i < n; i++) {
          const wide = w + i * 0.03, mid = z + tread * (i + 0.5), h = drop + ((last - drop) * (i + 1)) / n
          const deep = dip(x, mid, wide * 0.7, tread * 0.8) - low(x, mid) - 0.035
          // 後緣塞進上一階底下，看不到縫
          rest(box(wide, h - deep, tread + 0.03).map((v, j) => (j % 3 === 2 ? v - 0.015 : v)), C.paver, x, mid, (h + deep) / 2)
          const many = Math.ceil(wide / 0.05)
          for (let j = 0; j < many; j++) {
            // 踏點比檯面往外一點，腳尖碰到台階之前人就先抬起來
            above(x + (j / (many - 1) - 0.5) * (wide - 0.06), mid, h, p0)
            pad(p0.x, p0.y, p0.z, 0.045)
          }
        }
        k.floor = floor
        return z + tread * n
      },
      /** 通往門口的踏石 */
      path(x: number, z: number, n: number) {
        for (let i = 0; i < n; i++) rest(cyl(0.036, 0.044, 0.036, 6), C.paver, x + Math.sin(i * 1.3) * 0.022, z + i * 0.085, -0.01, 0, rand() * 3)
      },
      /** 立在草地上的招牌，回傳板面四個角（星球座標）：左下、右下、右上、左上 */
      sign(x: number, z: number, trim: string, ry = 0.22) {
        const w = 0.29, h = w * (208 / 512), mid = 0.135, c = Math.cos(ry), s = Math.sin(ry)
        const put = (shape: Soup, color: string, dx: number, y: number, dz: number) => {
          // 整塊招牌共用同一個站立點，零件才不會各自歪掉
          above(x, z, 0, p0)
          const q = tilt.setFromUnitVectors(Y, upAt)
          p1.set(c * dx + s * dz, y, c * dz - s * dx).applyQuaternion(q).add(p0)
          turned.setFromQuaternion(q.multiply(spin.setFromEuler(turned.set(0, ry, 0))))
          k.add(shape, color, p1.x, p1.y, p1.z, turned.x, turned.y, turned.z)
          return p1
        }
        for (const d of [1, -1]) {
          put(box(0.018, 0.27, 0.018), C.wood, d * (w / 2 - 0.03), 0.075, -0.012)
          put(box(w + 0.03, 0.014, 0.024), trim, 0, mid + d * (h / 2 + 0.007), 0)
          put(box(0.014, h, 0.024), trim, d * (w / 2 + 0.007), mid, 0)
        }
        put(box(w, h, 0.012), C.plank, 0, mid, -0.004)
        put(box(w + 0.07, 0.014, 0.05), trim, 0, mid + h / 2 + 0.026, 0)
        k.floor = floor
        for (const d of [-0.1, 0, 0.1]) solid(x + c * d, z - s * d, 0.035)
        return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => {
          const v = put(tris([]), trim, (a * w) / 2, mid + (b * h) / 2, 0.0035)
          return spot(v.x, v.y, v.z)
        })
      },
      build(name: string) { k.build(paint, g, name) },
    }
  }

  // ---------------------------------------------------------------- 首頁：燈塔
  const homeGlass = glow(1.6)
  const beam = new THREE.Group()
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Color('#fff0bd') } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying float vT; varying vec3 vN, vV; void main(){ vT = uv.y; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying float vT; varying vec3 vN, vV; uniform float uOpacity; uniform vec3 uColor;
      void main(){ float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uColor, uOpacity * pow(vT, 1.7) * smoothstep(0., .75, f) * .5);
      #include <colorspace_fragment>
      }`,
  })
  const lamp = glow(3.4)
  {
    const { g, k, rest, base, plinth, solid, pad, door, steps, path, build } = plot('home', 1.15, 0.02)
    halo(lamp, g, 0, 0.958, 0, 0.62)
    base(0.29, 0.35, 0.067, 11)
    pad(0, 0.067, 0, 0.29, 0.25)
    path(0, steps(0, 0.066, 0.28) + 0.05, 2)
    for (let i = 0; i < 9; i++) { // 塔腳的礁石
      const a = i * 0.7 + 0.72, r = 0.05 + rand() * 0.035
      if (Math.abs(Math.sin(a)) < 0.42 && Math.cos(a) > 0) continue
      rest(ball(r, 0), '#b9a5b0', Math.sin(a) * 0.36, Math.cos(a) * 0.36, r * 0.3, rand() * 3, rand() * 3)
      solid(Math.sin(a) * 0.36, Math.cos(a) * 0.36, r)
    }
    const rad = (y: number) => 0.172 - (y - 0.065) * 0.088
    k.add(cyl(rad(0.09), 0.186, 0.035, 12), C.navy, 0, 0.082)
    solid(0, 0, 0.19)
    const bands = [C.white, C.coral, C.white, C.coral, C.white]
    bands.forEach((c, i) => {
      const y = 0.1 + i * 0.146
      k.add(cyl(rad(y + 0.146), rad(y), 0.146, 12), c, 0, y + 0.073)
      if (i) k.add(cyl(rad(y) + 0.004, rad(y) + 0.004, 0.01, 12), C.cream, 0, y)
    })
    own('home', door('home', C.navy, 0, 0.067, 0.18))
    k.add(gable(0.16, 0.06, 0.035), C.coral, 0, 0.243, 0.196)
    for (const [y, a] of [[0.43, 0], [0.6, 0.9], [0.52, -1.1], [0.7, 0]] as const) {
      const r = rad(y) * 0.985
      windowAt(k, homeGlass.id, C.cream, Math.sin(a) * r, y, Math.cos(a) * r, 0.036, 0.056, a)
    }
    // 瞭望台與欄杆
    k.add(cyl(0.152, 0.108, 0.04, 12), C.navy, 0, 0.842)
    k.add(cyl(0.162, 0.162, 0.012, 12), C.cream, 0, 0.868)
    for (let i = 0; i < 12; i++) k.add(cyl(0.0035, 0.0035, 0.062, 4), C.navy, Math.sin(i * 0.5236) * 0.152, 0.902, Math.cos(i * 0.5236) * 0.152)
    for (const y of [0.903, 0.933]) k.add(ring(0.152, 0.004, 24), C.navy, 0, y, 0, Math.PI / 2)
    // 燈室
    k.add(cyl(0.082, 0.086, 0.028, 8), C.coral, 0, 0.888)
    for (let i = 0; i < 8; i++) k.add(box(0.007, 0.125, 0.007), C.navy, Math.sin(i * 0.7854) * 0.078, 0.96, Math.cos(i * 0.7854) * 0.078)
    k.add(cyl(0.094, 0.094, 0.014, 8), C.navy, 0, 1.026)
    k.add(cone(0.108, 0.095, 8), C.coral, 0, 1.08)
    k.add(ball(0.017, 1), C.gold, 0, 1.135)
    k.add(cyl(0.003, 0.003, 0.07, 4), C.navy, 0, 1.17)
    // 守塔人的小屋
    plinth(0.216, 0.196, 0.054, 0.27, -0.05)
    k.add(box(0.2, 0.15, 0.18), C.white, 0.27, 0.12, -0.05)
    k.add(gable(0.2, 0.18, 0.07), C.white, 0.27, 0.195, -0.05)
    roof(k, C.navy, C.navy, 0.2, 0.18, 0.07, 0.27, 0.195, -0.05, 0.03)
    windowAt(k, homeGlass.id, C.cream, 0.285, 0.135, 0.04, 0.052, 0.055)
    solid(0.27, -0.05, 0.135)
    k.add(cyl(0.05, 0.05, 0.1, 8), '#fff0c4', 0, 0.955, 0, 0, 0, 0, lamp.id)
    build('lighthouse')

    beam.name = 'beam'
    beam.position.y = 0.958
    beam.rotation.z = 0.03
    beam.visible = false
    const len = 2.3, shape = new THREE.CylinderGeometry(0.035, 0.36, len, 20, 1, true).translate(0, -len / 2, 0).rotateZ(Math.PI / 2)
    for (const turn of [0, Math.PI]) {
      const c = new THREE.Mesh(shape, beamMat)
      c.rotation.y = turn
      c.renderOrder = 6
      c.raycast = () => {}
      beam.add(c)
    }
    g.add(beam)
  }

  // ---------------------------------------------------------------- 關於：風車
  const aboutGlass = glow(1.6)
  const blades = new THREE.Group()
  {
    const { g, k, rest, rail, base, solid, pad, door, steps, path, build } = plot('about', 1.15, 0.02), turn = Math.PI / 8
    base(0.29, 0.34, 0.047, 10)
    pad(0, 0.047, 0, 0.29, 0.25)
    path(0, steps(0, 0.046, 0.28) + 0.05, 2)
    k.add(cyl(0.192, 0.216, 0.1, 8, turn), C.brick, 0, 0.095)
    solid(0, 0, 0.215)
    k.add(cyl(0.128, 0.19, 0.5, 8, turn), C.white, 0, 0.393)
    for (let i = 0; i < 8; i++) { // 轉角的木柱
      const a = i * 0.7854 + turn, lean = Math.atan2(0.062, 0.5)
      k.add(box(0.014, 0.5, 0.014), C.plank, Math.sin(a) * 0.16, 0.393, Math.cos(a) * 0.16, -lean * Math.cos(a), 0, lean * Math.sin(a))
    }
    own('about', door('about', C.leaf, 0, 0.05, 0.208))
    // 中段的平台與欄杆
    k.add(cyl(0.246, 0.232, 0.016, 8, turn), C.plank, 0, 0.292)
    for (let i = 0; i < 16; i++) {
      const a = i * 0.3927 + turn
      k.add(box(0.007, 0.05, 0.007), C.wood, Math.sin(a) * 0.226, 0.325, Math.cos(a) * 0.226)
    }
    k.add(new THREE.TorusGeometry(0.226, 0.006, 4, 8).rotateZ(turn).rotateX(Math.PI / 2), C.wood, 0, 0.352)
    windowAt(k, aboutGlass.id, C.plank, 0, 0.43, 0.143, 0.055, 0.065)
    for (const s of [1, -1]) windowAt(k, aboutGlass.id, C.plank, s * 0.148, 0.4, 0, 0.05, 0.06, (s * Math.PI) / 2)
    // 風車帽與轉軸
    k.add(cyl(0.142, 0.152, 0.03, 8, turn), C.navy, 0, 0.655)
    k.add(cyl(0.085, 0.144, 0.09, 8, turn), C.navy, 0, 0.712)
    k.add(cone(0.086, 0.06, 8, turn), C.navy, 0, 0.787)
    k.add(ball(0.016, 1), C.gold, 0, 0.822)
    k.add(cyl(0.022, 0.028, 0.2, 7), C.wood, 0, 0.7, 0.2, Math.PI / 2)
    // 麥田、乾草、矮籬
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 4; j++) {
        const x = -0.68 + j * 0.095, z = 0.02 + i * 0.075, h = 0.042 + rand() * 0.02
        rest(box(0.088, h + 0.05, 0.034), j % 2 ? C.straw : '#e6b765', x, z, (h - 0.05) / 2)
      }
    for (const [x, z, a] of [[0.42, 0.3, 0.3], [0.52, 0.2, 1.4]] as const) {
      rest(cyl(0.05, 0.05, 0.075, 10), C.straw, x, z, 0.043, Math.PI / 2, 0, a)
      rest(cyl(0.052, 0.052, 0.014, 10), '#cf9f57', x, z, 0.043, Math.PI / 2, 0, a)
      solid(x, z, 0.055)
    }
    for (let i = 0; i < 6; i++) {
      const x = 0.34 + i * 0.085
      rest(box(0.014, 0.105, 0.014), C.plank, x, 0.5, 0.0175)
      if (i < 5) for (const y of [0.03, 0.054]) rail(C.plank, x, 0.5, x + 0.085, 0.5, y, 0.009)
      solid(x, 0.5, 0.045)
    }
    build('windmill')

    blades.name = 'blades'
    blades.position.set(0, 0.7, 0.3)
    const b = new Kit(-9, 0)
    b.add(cyl(0.03, 0.03, 0.05, 8), C.coral, 0, 0, 0, Math.PI / 2).add(ball(0.022, 1), C.gold, 0, 0, 0.03)
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a)
      const arm = (geo: Soup, color: string, x: number, y: number, z = 0) => b.add(geo, color, x * c - y * s, x * s + y * c, z, 0, 0, a)
      arm(box(0.018, 0.46, 0.016), C.wood, 0, 0.23)
      arm(box(0.096, 0.35, 0.004), C.white, 0.056, 0.275, -0.003)
      arm(box(0.008, 0.36, 0.01), C.plank, 0.105, 0.275, 0.002)
      for (let j = 0; j < 7; j++) arm(box(0.108, 0.006, 0.01), C.plank, 0.053, 0.1 + j * 0.0585, 0.002)
    }
    b.build(paint, blades)
    g.add(blades)
    spins.push({ o: blades, axis: 'z', speed: -0.6, boost: 0 })
  }

  // ---------------------------------------------------------------- 第一個專案：天文台
  const projectGlass = glow(1.7), inside = glow(1.1), eye = glow(1.4)
  const dome = new THREE.Group(), scope = new THREE.Group(), slit: THREE.Mesh[] = []
  {
    const { g, k, base, dip, solid, pad, door, steps, path, sign, build } = plot('project', 1.3, 0.02)
    base(0.42, 0.47, 0.065, 16)
    k.add(cyl(0.405, 0.41, 0.008, 16), C.paver, 0, 0.067)
    pad(0, 0.071, 0, 0.42, 0.37)
    path(0, steps(0, 0.069, 0.405, 0.2) + 0.05, 1)
    if (projects[0]?.title) boards.push({ corners: sign(-0.32, 0.52, C.gold), title: projects[0].title, titleLines: projects[0].titleLines, language: projects[0].language })
    k.add(cyl(0.29, 0.305, 0.045, 16), C.navy, 0, 0.09)
    k.add(cyl(0.272, 0.28, 0.25, 16), C.white, 0, 0.235)
    solid(0, 0, 0.3)
    for (let i = 1; i < 15; i++) { // 牆面的壁柱
      const a = i * 0.3927 + 0.19635
      k.add(box(0.018, 0.25, 0.012), C.cream, Math.sin(a) * 0.274, 0.235, Math.cos(a) * 0.274, 0, a)
    }
    own('project', door('project', C.navy, 0, 0.071, 0.292, 0.12, 0.16))
    k.add(gable(0.17, 0.06, 0.04), C.gold, 0, 0.253, 0.302)
    for (const a of [-0.59, 0.59, -1.18, 1.18]) windowAt(k, projectGlass.id, C.gold, Math.sin(a) * 0.272, 0.225, Math.cos(a) * 0.272, 0.052, 0.085, a)
    k.add(cyl(0.3, 0.284, 0.022, 16), C.cream, 0, 0.363)
    k.add(cyl(0.302, 0.302, 0.02, 16), C.gold, 0, 0.383)
    // 側塔
    const under = dip(0.36, 0.02, 0.136) - 0.03
    k.add(cyl(0.126, 0.136, 0.075 - under, 10), C.stone, 0.36, (0.075 + under) / 2, 0.02)
    k.add(cyl(0.112, 0.12, 0.27, 10), C.white, 0.36, 0.185, 0.02)
    solid(0.36, 0.02, 0.125)
    k.add(cyl(0.126, 0.126, 0.014, 10), C.gold, 0.36, 0.322, 0.02)
    k.add(cone(0.148, 0.13, 10), C.navy, 0.36, 0.394, 0.02)
    k.add(ball(0.014, 1), C.gold, 0.36, 0.465, 0.02)
    windowAt(k, projectGlass.id, C.gold, 0.372, 0.22, 0.133, 0.04, 0.065, 0.1)
    // 階梯兩側的石燈、花台
    for (const s of [1, -1]) {
      k.add(cyl(0.012, 0.018, 0.1, 6), C.navy, s * 0.17, 0.115, 0.35)
      k.add(cone(0.022, 0.018, 6), C.navy, s * 0.17, 0.198, 0.35)
      k.add(cyl(0.014, 0.012, 0.026, 6), GLASS, s * 0.17, 0.177, 0.35, 0, 0, 0, projectGlass.id)
      solid(s * 0.17, 0.35, 0.018)
    }
    k.add(box(0.13, 0.04, 0.055), C.wood, -0.312, 0.09, 0.16, 0, -1.05)
    solid(-0.312, 0.16, 0.06)
    for (let i = 0; i < 4; i++) k.add(ball(0.022, 0), i % 2 ? C.coral : C.leaf, -0.337 + i * 0.016, 0.122, 0.115 + i * 0.03)
    build('observatory')

    // 圓頂：前方留一道天窗，兩片滑門蓋著
    dome.name = 'dome'
    dome.position.y = 0.392
    const gap = 0.36, half = Math.PI / 2
    const d = new Kit(-9, 0)
    d.add(new THREE.SphereGeometry(0.272, 18, 7, half + gap, Math.PI * 2 - gap * 2, 0, half), C.coral)
    d.add(cyl(0.278, 0.278, 0.018, 18), C.brick, 0, 0.004)
    for (const s of [1, -1]) d.add(ring(0.275, 0.008, 9, half).rotateY(-(half + s * gap)), C.gold)
    for (let i = 1; i < 6; i++) d.add(ring(0.273, 0.0045, 9, half).rotateY(-(half + gap + (i * (Math.PI * 2 - gap * 2)) / 6)), C.brick)
    d.add(ball(0.018, 1), C.gold, 0, 0.278)
    d.add(new THREE.SphereGeometry(0.25, 8, 6, half - gap - 0.05, gap * 2 + 0.1, 0.05, half - 0.05), '#35506a', 0, 0, 0, 0, 0, 0, inside.id)
    d.build(paint, dome)
    for (const from of [half, half - gap])
      slit.push(new Kit(-9, 0).add(new THREE.SphereGeometry(0.279, 4, 7, from, gap, 0.03, half - 0.03), C.cream).build(cloth, dome, 'slit', false))
    scope.name = 'scope'
    const t = new Kit(-9, 0)
    t.add(cyl(0.04, 0.036, 0.3, 12), C.white, 0, 0.2).add(cyl(0.048, 0.048, 0.02, 12), C.gold, 0, 0.29).add(cyl(0.052, 0.044, 0.07, 12), C.navy, 0, 0.35)
    t.add(cyl(0.009, 0.009, 0.12, 6), C.navy, 0.055, 0.27)
    t.add(cyl(0.042, 0.042, 0.006, 12), '#8fd0e2', 0, 0.386, 0, 0, 0, 0, eye.id)
    t.build(paint, scope, '', false)
    dome.add(scope)
    g.add(dome)
  }

  // ---------------------------------------------------------------- 預留的空地：整好的地基、旗子、等著用的材料
  const flags: THREE.Mesh[] = [], empty = new Map<number, THREE.Group>()
  const others = projects.slice(1), taken = Math.min(ROOM, others.length)
  for (const at of [taken, taken + RESERVED - 1]) {
    const l = lot(`plot-${at}`, fields[at].dir, 1.2, 0.02), { g, k, solid, build } = l, left = !(at % 2)
    empty.set(at, g)
    yard(l)
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { // 鋪到一半的地磚
      if (i * i + j * j > 5 || (left ? i + j > 2 : i - j > 1)) continue
      k.add(box(0.104, 0.012, 0.104), (i + j) & 1 ? C.paver : C.white, i * 0.11, 0.05, j * 0.11, 0, (rand() - 0.5) * 0.06)
    }
    for (let i = 0; i < 9; i++) {
      const step = (Math.PI * 2) / 9, a = i * step + step / 2, b = a + step
      k.add(cyl(0.009, 0.011, 0.1, 5), C.wood, Math.sin(a) * 0.325, 0.09, Math.cos(a) * 0.325)
      solid(Math.sin(a) * 0.325, Math.cos(a) * 0.325, 0.014)
      if (i === 8) continue // 正面留一個入口
      const x = (Math.sin(a) + Math.sin(b)) / 2 * 0.325, z = (Math.cos(a) + Math.cos(b)) / 2 * 0.325
      k.add(box(0.225, 0.006, 0.006), C.coral, x, 0.118, z, 0, (a + b) / 2)
      for (const t of [-0.07, 0, 0.07]) solid(x + Math.cos((a + b) / 2) * t, z - Math.sin((a + b) / 2) * t, 0.035)
    }
    const side = left ? -1 : 1
    for (let i = 0; i < 5; i++) k.add(box(0.2, 0.014, 0.03), C.plank, side * 0.12, 0.065 + ((i / 3) | 0) * 0.014, -0.12 + (i % 3) * 0.034, 0, 0.25)
    for (const x of [-0.07, 0.07]) k.add(box(0.03, 0.018, 0.11), C.wood, side * 0.12 + x, 0.052, -0.09, 0, 0.25)
    k.add(box(0.07, 0.066, 0.07), C.wood, side * -0.15, 0.079, -0.1, 0, 0.4)
    solid(side * 0.12, -0.09, 0.09)
    solid(side * -0.15, -0.1, 0.05)
    k.add(cyl(0.008, 0.01, 0.46, 6), C.wood, 0, 0.27, 0.02).add(ball(0.014, 1), C.gold, 0, 0.505, 0.02)
    solid(0, 0.02, 0.014)
    build('plot')
    // 旗面切成一條條，才能飄；擺動在著色器裡算
    const f = new THREE.PlaneGeometry(0.2, 0.12, 6, 1).translate(0.1, 0, 0)
    const p = f.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (1 - p.getX(i) * 4.2))
    const flag = new Kit(-9, 0).add(f, C.gold, 0, 0, 0, 0, 0, 0, 20 + flags.length).build(cloth, g, 'flag', false)
    flag.position.set(0.008, 0.43, 0.02)
    flags.push(flag)
  }

  // ---------------------------------------------------------------- 其他專案：每個專案一棟房子，外型由 slug 決定
  const houseGlass = glow(1.7)
  const plots: Plot[] = [{ slug: projects[0]?.slug ?? null, dir: sites.project.dir, group: groups.project, door: doors.project, entry: entries.project, top: 0.98 }]
  {
    // 空地用完之後，新的專案接手最舊的那一塊，其他房子都不動
    const kept = others.slice(-ROOM), from = others.length - kept.length
    const spotOf = kept.map((_, i) => (from + i) % ROOM)
    const look = choose(others.map((o) => o.slug), others.map((_, i) => fields[i % ROOM].dir)).slice(from)
    const made = new Map<number, Plot>()
    kept.forEach((p, i) => {
      const at = spotOf[i], l = lot(`plot-${at}`, fields[at].dir, 1.2, 0.02), tone = tones[look[i].tone], { kind, build } = houses[look[i].kind]
      const { door, top } = build(l, tone, houseGlass.id, p.slug)
      boards.push({ corners: l.sign(-0.29, 0.47, tone.accent), title: p.title, titleLines: p.titleLines, language: p.language })
      l.build(`house-${kind}`)
      made.set(at, { slug: p.slug, kind: kind as Kind, tone: look[i].tone, dir: fields[at].dir, group: l.g, door: door.leaf, entry: door.entry, top: top * 1.2 + 0.1 })
    })
    for (const [at, group] of empty) made.set(at, { slug: null, dir: fields[at].dir, group, top: 0.72 })
    for (const at of [...made.keys()].sort((a, b) => a - b)) plots.push(made.get(at)!)
  }
  groups.slotA = plots[1].group
  groups.slotB = plots[2].group
  let signs: THREE.MeshStandardMaterial | null = null
  if (boards.length) {
    const { map, uv } = signSheet(boards), pos: number[] = [], tex: number[] = []
    boards.forEach(({ corners: [a, b, c, d] }, i) => {
      const [x0, y0, x1, y1] = uv(i)
      for (const v of [a, b, c, a, c, d]) pos.push(v.x, v.y, v.z)
      tex.push(x0, y0, x1, y0, x1, y1, x0, y0, x1, y1, x0, y1)
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2))
    g.computeVertexNormals()
    signs = mat('#ffffff', { map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0 })
    const o = new THREE.Mesh(g, signs)
    o.name = 'signs'
    o.receiveShadow = true
    o.matrixAutoUpdate = false
    planet.add(o)
  }

  // ---------------------------------------------------------------- 部落格：亮著燈的小屋
  const blogGlass = glow(2.4)
  const chimney = new THREE.Object3D()
  {
    const { g, k, rest, rail, dry, plinth, solid, pad, door, steps, path, build } = plot('blog', 1.35, 0.01)
    halo(blogGlass, g, 0.095, 0.15, 0.25, 0.42)
    pool(blogGlass, g, 0.06, 0.012, 0.42, 0.4)
    plinth(0.48, 0.36, 0.027, 0, 0)
    k.add(box(0.42, 0.22, 0.3), C.white, 0, 0.135)
    for (const x of [-0.12, 0, 0.12]) solid(x, -0.012, 0.16)
    for (const x of [-0.21, 0.21]) for (const z of [-0.15, 0.15]) k.add(box(0.024, 0.22, 0.024), C.plank, x, 0.135, z)
    k.add(box(0.43, 0.016, 0.31), C.plank, 0, 0.238)
    k.add(gable(0.42, 0.3, 0.15), C.white, 0, 0.245)
    for (const s of [1, -1]) { // 山牆的木條
      k.add(box(0.008, 0.12, 0.014), C.plank, s * 0.212, 0.31, 0)
      for (const v of [1, -1]) k.add(box(0.012, 0.014, 0.21), C.plank, s * 0.218, 0.318, v * 0.082, v * 0.785)
    }
    roof(k, C.navy, C.coral, 0.44, 0.3, 0.15, 0, 0.245, 0, 0.055)
    k.add(box(0.066, 0.2, 0.066), C.brick, 0.12, 0.4, -0.055).add(box(0.084, 0.02, 0.084), C.stone, 0.12, 0.505, -0.055)
    for (const [x, y] of [[0.1, 0.34], [0.135, 0.4], [0.105, 0.46]]) k.add(box(0.03, 0.013, 0.07), '#c06a56', x, y, -0.054)
    chimney.name = 'chimney'
    chimney.position.set(0.12, 0.525, -0.055)
    g.add(chimney)
    own('blog', door('blog', C.coral, -0.1, 0.027, 0.152, 0.11, 0.15))
    // 門廊
    k.add(box(0.2, 0.012, 0.1), C.navy, -0.1, 0.222, 0.2, 0.28)
    for (const x of [-0.185, -0.015]) {
      k.add(box(0.012, 0.18, 0.012), C.plank, x, 0.115, 0.238)
      solid(x, 0.238, 0.012)
    }
    plinth(0.186, 0.1, 0.012, -0.1, 0.2)
    k.add(box(0.2, 0.014, 0.11), C.plank, -0.1, 0.017, 0.205)
    pad(-0.1, 0.025, 0.16, 0.1)
    windowAt(k, blogGlass.id, C.plank, 0.095, 0.142, 0.152, 0.11, 0.085)
    windowAt(k, blogGlass.id, C.plank, 0.212, 0.142, 0, 0.09, 0.08, Math.PI / 2)
    windowAt(k, blogGlass.id, C.plank, -0.212, 0.142, 0, 0.09, 0.08, -Math.PI / 2)
    k.add(box(0.13, 0.026, 0.034), C.wood, 0.095, 0.082, 0.172) // 窗下的花箱
    for (let i = 0; i < 6; i++) k.add(ball(0.013, 0), i % 3 === 1 ? C.coral : i % 3 ? C.gold : C.leaf, 0.045 + i * 0.02, 0.101, 0.173 + (i % 2) * 0.007)
    k.add(ball(0.014, 0), GLASS, -0.1, 0.2, 0.212, 0, 0, 0, blogGlass.id)
    // 籬笆、信箱、柴堆
    for (let i = 0; i < 15; i++) {
      const x = -0.5 + i * 0.068, gate = (x: number) => Math.abs(x + 0.1) < 0.11 || !dry(x, 0.42) // 門口和水裡不圍
      if (gate(x)) continue
      rest(box(0.02, 0.12, 0.01), C.cream, x, 0.42, 0.0165)
      rest(cone(0.0142, 0.014, 4, Math.PI / 4), C.cream, x, 0.42, 0.083)
      if (i < 14 && !gate(x + 0.068)) for (const y of [0.025, 0.055]) rail(C.cream, x, 0.413, x + 0.068, 0.413, y, 0.008)
      solid(x, 0.42, 0.034)
    }
    rest(cyl(0.007, 0.007, 0.12, 5), C.wood, 0.1, 0.47, 0.01)
    rest(box(0.03, 0.032, 0.055), C.coral, 0.1, 0.47, 0.075)
    solid(0.1, 0.47, 0.025)
    for (let i = 0; i < 6; i++) rest(cyl(0.02, 0.02, 0.12, 7), i % 2 ? C.wood : C.plank, 0.31, -0.09 + (i % 3) * 0.042 + (i > 2 ? 0.02 : 0), 0.014 + (i > 2 ? 0.035 : 0), 0, 0, Math.PI / 2)
    solid(0.3, -0.05, 0.08)
    path(-0.1, steps(-0.1, 0.024, 0.258, 0.15) + 0.05, 3)
    build('cottage')
  }

  // ---------------------------------------------------------------- 聯絡：停在海上的帆船（船頭朝本地 +x，甲板高度約 0.045）
  const boat = new THREE.Group(), hull = new THREE.Group()
  const lantern = glow(4)
  {
    const { g } = plot('contact', 1.5, -9, true)
    halo(lantern, hull, -0.27, 0.2, 0.05, 0.42)
    boat.name = 'boat'
    boat.position.y = 0.01
    g.add(boat)
    boat.add(hull)
    const k = new Kit(-9, 0)
    // 船身：沿船長取幾個斷面，再接成面。每個斷面是 x、半寬、船舷高、船底深
    const ribs = [[-0.31, 0.085, 0.085, 0], [-0.2, 0.122, 0.07, -0.035], [-0.05, 0.138, 0.062, -0.045], [0.12, 0.125, 0.068, -0.042], [0.25, 0.075, 0.088, -0.025], [0.35, 0.004, 0.115, 0.03]]
    const line = (r: number[], side: number) => [[r[2], 1], [r[2] - 0.03, 0.98], [r[3] + 0.012, 0.6], [r[3], 0]].map(([y, w]) => [r[0], y, r[1] * w * side])
    const shell: number[] = [], stripe: number[] = []
    for (let i = 0; i < ribs.length - 1; i++)
      for (const side of [1, -1]) {
        const a = line(ribs[i], side), b = line(ribs[i + 1], side)
        for (let j = 0; j < 3; j++) {
          const [p, q, r, s] = [a[j], a[j + 1], b[j + 1], b[j]]
          ;(j ? shell : stripe).push(...(side > 0 ? [p, q, r, p, r, s] : [p, r, q, p, s, r]).flat())
        }
      }
    const [bx, bw, bh, bk] = ribs[0]
    shell.push(bx, bh, bw, bx, bh, -bw, bx, bk, 0)
    k.add(tris(shell), C.coral).add(tris(stripe), C.white)
    for (let i = 0; i < ribs.length - 1; i++) { // 甲板與船舷
      const [x0, w0, h0] = ribs[i], [x1, w1, h1] = ribs[i + 1], d = 0.022
      const p = [x0, h0 - d, w0 * 0.94], q = [x1, h1 - d, w1 * 0.94], r = [x1, h1 - d, -w1 * 0.94], s = [x0, h0 - d, -w0 * 0.94]
      k.add(tris([p, q, r, p, r, s].flat()), i % 2 ? C.plank : '#dcb08c')
      for (const z of [1, -1]) k.add(box(Math.hypot(x1 - x0, w1 - w0, h1 - h0) + 0.006, 0.011, 0.014), C.wood, (x0 + x1) / 2, (h0 + h1) / 2 + 0.003, (z * (w0 + w1)) / 2, 0, z * -Math.atan2(w1 - w0, x1 - x0), Math.atan2(h1 - h0, x1 - x0))
    }
    k.add(box(0.014, 0.012, 0.17), C.wood, -0.31, 0.088, 0)
    k.add(box(0.05, 0.02, 0.2), C.wood, -0.2, 0.078, 0) // 座板
    k.add(box(0.02, 0.09, 0.012), C.wood, -0.325, 0.05, 0).add(box(0.11, 0.009, 0.01), C.wood, -0.27, 0.115, 0, 0, 0, 0.12) // 舵
    k.add(cyl(0.007, 0.011, 0.68, 7), C.wood, 0.075, 0.38, 0).add(ball(0.012, 1), C.gold, 0.075, 0.725, 0)
    k.add(cyl(0.006, 0.006, 0.33, 6), C.wood, -0.09, 0.158, 0.004, 0, 0, Math.PI / 2)
    k.add(cyl(0.0025, 0.0025, 0.62, 4), C.cream, 0.2125, 0.4, 0, 0, 0, 0.447)
    k.add(ring(0.026, 0.008, 10), C.white, -0.05, 0.05, 0.146, 0.15)
    k.add(cyl(0.004, 0.004, 0.12, 4), C.navy, -0.3, 0.14, 0).add(cone(0.02, 0.016, 6), C.navy, -0.3, 0.223, 0)
    k.add(cyl(0.014, 0.012, 0.03, 6), '#ffe2a6', -0.3, 0.2, 0, 0, 0, 0, lantern.id)
    k.build(paint, hull, 'hull')
    // 帆：三角格子加一點弧度，才有被風撐起來的樣子
    const sails = new Kit(-9, 0)
    /** 船燈照在帆上：離燈越近越亮 */
    const warm = (x: number, y: number) => 0.2 * Math.max(0, 1 - Math.hypot(x + 0.28, y - 0.2) / 0.55) ** 1.5
    const sail = (tack: number[], head: number[], clew: number[], belly: number, bands: string[]) => {
      const n = 5
      const spot = (u: number, v: number) => { // v 往上，u 往帆尾
        const w = 1 - v
        return [
          tack[0] * w + head[0] * v + (clew[0] - tack[0]) * u * w,
          tack[1] * w + head[1] * v + (clew[1] - tack[1]) * u * w,
          Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.08)) * w * (0.35 + v) * belly * 2 + tack[2],
        ]
      }
      for (let j = 0; j < n; j++) {
        const row: number[] = []
        for (let i = 0; i < 4; i++) {
          const a = spot(i / 4, j / n), b = spot((i + 1) / 4, j / n), c = spot((i + 1) / 4, (j + 1) / n), d = spot(i / 4, (j + 1) / n)
          row.push(...a, ...b, ...c, ...a, ...c, ...d)
        }
        sails.add(tris(row), bands[j % bands.length], 0, 0, 0, 0, 0, 0, lantern.id, warm)
      }
    }
    sail([0.064, 0.17, 0.004], [0.066, 0.69, 0.004], [-0.245, 0.17, 0.02], 0.075, [C.white, C.white, C.coral, C.white, C.white])
    sail([0.33, 0.13, 0], [0.088, 0.64, 0], [0.1, 0.15, 0.02], 0.05, [C.cream])
    sails.build(cloth, hull, 'sail').receiveShadow = false
  }

  // 牆腳與地基周圍的環境陰影
  for (const [key, r, a] of [['home', 0.17, 0.34], ['about', 0.17, 0.32], ['project', 0.24, 0.36], ['blog', 0.19, 0.36]] as const)
    shade(sites[key].dir, r, a)
  for (const p of plots.slice(1)) shade(p.dir, 0.18, p.slug ? 0.34 : 0.24)
  bakeShade()

  // 不會動的零件不必每一格重算矩陣
  const moving = new Set<THREE.Object3D>([blades, dome, scope, ...slit, ...hinges, boat, hull, beam])
  for (const { g } of stands) g.traverse((o) => {
    if (moving.has(o)) return
    o.updateMatrix()
    o.matrixAutoUpdate = false
  })

  /** 互動反應寫在這裡，update 會把它疊到平常的動作上 */
  const act = { turn: 0, open: 0, rise: 0, rock: 0, roll: 0, flutter: [0, 0] }
  const eyeAt = new THREE.Vector3()
  let meadow: THREE.Object3D | undefined
  return {
    spins, glows, groups, plots, boat, doors, entries, solids, pads, act,
    parts: {
      lamp,
      /** 光束的轉軸。opacity 平常是 0 */
      beam: { pivot: beam, opacity: beamMat.uniforms.uOpacity as { value: number } },
      blades, dome, scope, slit, chimney, flags, lantern,
      /** 圓頂裡的燈、望遠鏡的鏡片 */
      inside, eye,
      windows: { home: homeGlass, about: aboutGlass, project: projectGlass, blog: blogGlass, houses: houseGlass },
    },
    update(t: Tick) {
      const night = live.uNight.value, move = t.still ? 0 : 1
      // 被地平線擋住的地標整組不畫。地標最高約 1.4，所以門檻要再放寬 0.82
      const d = planet.worldToLocal(eyeAt.copy(t.camera.position)).length()
      const far = Math.min(3.1, Math.acos(Math.min(1, R / d)) + 0.82)
      eyeAt.divideScalar(d)
      for (const s of stands) s.g.visible = eyeAt.angleTo(s.dir) < far
      if (signs) signs.emissiveIntensity = night * 0.42
      for (let i = 1; i < plots.length; i++) if (plots[i].door) plots[i].door!.visible = t.ground > 0

      if (t.ground && !meadow) meadow = planet.children.find((o) => o.name === 'meadow')
      if (meadow) meadow.visible = t.ground > 0

      for (const s of spins) s.o.rotation[s.axis] += t.dt * (s.speed + s.boost) * move
      if (groups.project.visible) {
        dome.rotation.y = Math.sin(t.time * 0.2) * 0.55 * move * (1 - act.open) + act.turn // 觀測的時候不亂轉
        slit[0].rotation.y = 0.17 + act.open * 0.17
        slit[1].rotation.y = -slit[0].rotation.y
        scope.rotation.x = 0.78 - act.rise * 0.2
        scope.position.set(0, 0.02 + act.rise * 0.07, act.rise * 0.05)
      }
      hull.rotation.set(Math.sin(t.time * 0.9) * 0.05 * move + act.roll, 0, Math.sin(t.time * 1.1 + 1) * 0.045 * move + act.rock)
      hull.position.y = Math.sin(t.time * 1.3) * 0.006 * move
      for (let i = 0; i < flags.length; i++) {
        const w = wind.value[i]
        w.x += t.dt * (3.4 + act.flutter[i] * 20) * move
        w.y = act.flutter[i]
      }
      for (const g of glows) {
        const v = Math.max(0, night * g.k + g.boost), k = Math.min(1, v / g.k)
        lit.value[g.id] = v
        if (g.halo) { g.halo.opacity = k * 0.6; g.halo.visible = k > 0.02 }
        if (g.pool) { g.pool.opacity = k * 0.42; g.pool.visible = k > 0.02 }
      }
    },
  }
}
export type Landmarks = ReturnType<typeof createLandmarks>
