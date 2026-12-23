import * as THREE from 'three'
import { at, R, sites, stand } from './terrain'

/** z = 0 平面上，畫面半高是多少世界單位（鏡頭在 z = 16、視角 30 度） */
export const HALF = Math.tan((15 * Math.PI) / 180) * 16
/** 地標的地基落在畫面哪裡：x、y 是 -1 到 1 的畫面座標，s 是星球大小。w 是畫面半寬（世界單位） */
type Place = (w: number) => [x: number, y: number, s: number]

/** 每一站：看哪個地標、從什麼角度、擺在畫面哪裡，以及預設的光線 */
export type Stop = {
  site: { dir: THREE.Vector3; height: number }; face: [number, number, number]; wide: Place; tall: Place
  top: string; low: string; sun: string; power: number; fill: number; night: number; sunAt: [number, number, number]
}
/** 聯絡站看的是碼頭：船停在這裡，燈塔就在右後方 */
const harbour = { dir: at(5, -15), height: 0 }
export const stops: Stop[] = [
  {
    site: sites.home, face: [0.1, 0.86, 0.5], wide: (w) => [0.38, 0.4, Math.min(0.96, w * 0.134)], tall: (w) => [0.12, -0.47, Math.min(0.95, w * 0.3)],
    top: '#86cbe6', low: '#fdebd6', sun: '#fff0d8', power: 3, fill: 1.5, night: 0, sunAt: [-5, 6, 6],
  },
  { // 文字在右半邊，星球連同邊緣的建築都不能越過中線
    site: sites.about, face: [0, 0.84, 0.54], wide: (w) => [-0.57, 0.32, Math.min(1.05, w * 0.127)], tall: (w) => [0.34, -0.99, Math.min(1.1, w * 0.4)],
    top: '#64b7e6', low: '#e2f4f1', sun: '#ffffff', power: 3.2, fill: 1.6, night: 0, sunAt: [-3, 8, 5],
  },
  {
    site: sites.project, face: [0, 0.93, 0.37], wide: (w) => [0.1, -0.29, Math.min(2.06, w * 0.29)], tall: (w) => [0, -0.32, Math.min(1.9, w * 0.5)],
    top: '#f4a58f', low: '#fee7b4', sun: '#ffd9a0', power: 3, fill: 1.35, night: 0.12, sunAt: [-7, 4.6, 5],
  },
  {
    site: sites.blog, face: [0, 0.88, 0.48], wide: (w) => [0.5, -0.06, Math.min(1.62, w * 0.23)], tall: (w) => [0.18, -0.46, Math.min(1.5, w * 0.6)],
    top: '#5b5a9c', low: '#f5a99f', sun: '#ffab8c', power: 2.3, fill: 1.05, night: 0.7, sunAt: [-8, 3, 4],
  },
  {
    site: harbour, face: [0, 0.9, 0.44], wide: (w) => [0.2, -0.26, Math.min(1.85, w * 0.26)], tall: (w) => [-0.12, -0.3, Math.min(1.6, w * 0.6)],
    top: '#0a1f3a', low: '#34688f', sun: '#a9cdf5', power: 1.5, fill: 0.75, night: 1, sunAt: [5, 6, 4],
  },
]
/** 打開專案時，鏡頭拉近到天文台，畫面下半部留給紙張 */
export const closeUp: Stop = { ...stops[2], wide: (w) => [0, 0.04, Math.min(2.8, w * 0.8)], tall: (w) => [0, 0.06, Math.min(2.6, w * 1.12)] }

const orient = (s: Stop) => {
  const up = new THREE.Vector3(...s.face).normalize()
  const x = new THREE.Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize()
  const to = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, new THREE.Vector3().crossVectors(x, up)))
  return to.multiply(stand(s.site.dir).invert())
}
const prep = (s: Stop) => ({
  ...s, q: orient(s), up: new THREE.Vector3(...s.face).normalize(), sunV: new THREE.Vector3(...s.sunAt),
  cTop: new THREE.Color(s.top), cLow: new THREE.Color(s.low), cSun: new THREE.Color(s.sun), pos: new THREE.Vector3(), s: 1,
})
const keys = [...stops, closeUp].map(prep)
let fitted = 0
/** 畫面比例改變時，把「地標在畫面哪裡」換算成星球中心的位置 */
const fit = (aspect: number) => {
  if (aspect === fitted) return
  fitted = aspect
  const w = HALF * aspect
  for (const k of keys) {
    const [x, y, s] = (aspect < 1 ? k.tall : k.wide)(w)
    const r = R * s * (1 + Math.max(-0.0133, k.site.height) * 0.15)
    // 地標比星球中心靠近鏡頭，透視會讓它往外偏，先扣回來
    const near = 1 - (r * k.up.z) / 16
    k.s = s
    k.pos.set(x * w * near - k.up.x * r, y * HALF * near - k.up.y * r, 0)
  }
}

/** 某一刻的星球姿態、天色與光線 */
export type OrbitFrame = {
  pos: THREE.Vector3; q: THREE.Quaternion; scale: number
  top: THREE.Color; low: THREE.Color; sun: THREE.Color
  /** 太陽相對於星球中心的位置（星球縮放為 1 時） */
  sunAt: THREE.Vector3
  power: number; fill: number; night: number
}

/** stage 是 0 到 4 的站點進度，zoom 是 0 到 1 的專案特寫。同樣的輸入永遠得到同樣的結果 */
export function orbitFrame(stage: number, zoom: number, aspect: number): OrbitFrame {
  fit(aspect)
  const i = Math.max(0, Math.min(stops.length - 2, Math.floor(stage))), f = stage - i
  const t = f * f * (3 - 2 * f)
  const a = keys[i], b = keys[i + 1], close = keys[stops.length]
  const mix = (k: 's' | 'power' | 'fill' | 'night') => THREE.MathUtils.lerp(a[k], b[k], t)
  const pos = new THREE.Vector3().lerpVectors(a.pos, b.pos, t)
  const q = new THREE.Quaternion().slerpQuaternions(a.q, b.q, t)
  let scale = mix('s')
  if (zoom) {
    pos.lerp(close.pos, zoom)
    scale = THREE.MathUtils.lerp(scale, close.s, zoom)
    q.slerp(close.q, zoom)
  }
  return {
    pos, q, scale,
    top: new THREE.Color().lerpColors(a.cTop, b.cTop, t),
    low: new THREE.Color().lerpColors(a.cLow, b.cLow, t),
    sun: new THREE.Color().lerpColors(a.cSun, b.cSun, t),
    sunAt: new THREE.Vector3().lerpVectors(a.sunV, b.sunV, t),
    power: mix('power'), fill: mix('fill'), night: mix('night'),
  }
}

/** 每一格交給各模組 update 的資訊 */
export type Tick = {
  dt: number
  time: number
  still: boolean
  stage: number
  zoom: number
  /** 0 是在太空看星球，1 是走在地面上 */
  ground: number
  frame: OrbitFrame
  planet: THREE.Group
  camera: THREE.PerspectiveCamera
  /** 游標位置（-1 到 1），active 是最近有沒有在動（1 到 0） */
  pointer: THREE.Vector2
  active: number
}
