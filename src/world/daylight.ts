import * as THREE from 'three'

// 台北的天光：太陽、月亮在哪裡，天空是什麼顏色。角度一律用度；方位角從正北起算，順時針為正。

const LAT = 25.03, LON = 121.56
const DAY = 86400000, MIN = 60000
const D = Math.PI / 180
const sin = (d: number) => Math.sin(d * D)
const cos = (d: number) => Math.cos(d * D)
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** 繞回 -180 到 180 */
const wrap = (d: number) => d - 360 * Math.floor((d + 180) / 360)

export interface SkyDir { altitude: number; azimuth: number }
export interface MoonDir extends SkyDir {
  /** 0 新月、0.25 上弦、0.5 滿月、0.75 下弦 */
  phase: number
}

/** 台北現在幾點：午夜起算的分鐘數，含小數。台灣沒有日光節約時間，固定 UTC+8，和訪客的時區無關 */
export const taipeiNow = (at: number = Date.now()) => (at / MIN + 480) % 1440
/** 台北某一天（預設今天）的 hour 點，回傳真正的時刻 */
export const taipeiAt = (hour: number, base: number = Date.now()) =>
  new Date(Math.floor((base + 8 * 60 * MIN) / DAY) * DAY - 8 * 60 * MIN + hour * 60 * MIN)

// 上一次算出的中間值，讓 read 不必重算
const eq = { ra: 0, dec: 0, hour: 0, lon: 0, lst: 0 }
const horizontal = (n: number, lon: number, lat: number, out: SkyDir) => {
  const tilt = 23.439 - 0.0000004 * n
  const x = cos(lat) * cos(lon), y = cos(tilt) * cos(lat) * sin(lon) - sin(tilt) * sin(lat)
  const z = sin(tilt) * cos(lat) * sin(lon) + cos(tilt) * sin(lat)
  eq.lon = lon
  eq.ra = Math.atan2(y, x) / D
  eq.dec = Math.asin(z) / D
  eq.lst = (280.46061837 + 360.98564736629 * n + LON) % 360
  eq.hour = wrap(eq.lst - eq.ra)
  out.altitude = Math.asin(sin(LAT) * sin(eq.dec) + cos(LAT) * cos(eq.dec) * cos(eq.hour)) / D
  out.azimuth = (Math.atan2(-cos(eq.dec) * sin(eq.hour), cos(LAT) * sin(eq.dec) - sin(LAT) * cos(eq.dec) * cos(eq.hour)) / D + 360) % 360
}
/** 自 J2000 起算的天數 */
const days = (at: Date | number) => +at / DAY + 2440587.5 - 2451545

/** 太陽位置，Astronomical Almanac 低精度公式，不含大氣折射 */
export function sunAt(at: Date | number, out: SkyDir = { altitude: 0, azimuth: 0 }) {
  const n = days(at), g = 357.528 + 0.9856003 * n
  horizontal(n, 280.46 + 0.9856474 * n + 1.915 * sin(g) + 0.02 * sin(2 * g), 0, out)
  return out
}

/** 月亮位置（已修正觀測者在地面上的視差）與月相 */
export function moonAt(at: Date | number, out: MoonDir = { altitude: 0, azimuth: 0, phase: 0 }) {
  const n = days(at), t = n / 36525
  const a = 135 + 477198.87 * t, b = 259.3 - 413335.36 * t, c = 235.7 + 890534.22 * t, d = 269.9 + 954397.74 * t
  const lon = 218.32 + 481267.881 * t + 6.29 * sin(a) - 1.27 * sin(b) + 0.66 * sin(c) + 0.21 * sin(d) - 0.19 * sin(357.5 + 35999.05 * t) - 0.11 * sin(186.5 + 966404.03 * t)
  const lat = 5.13 * sin(93.3 + 483202.02 * t) + 0.28 * sin(228.2 + 960400.89 * t) - 0.28 * sin(318.3 + 6003.15 * t) - 0.17 * sin(217.6 - 407332.21 * t)
  horizontal(n, lon, lat, out)
  out.altitude -= (0.9508 + 0.0518 * cos(a) + 0.0095 * cos(b) + 0.0078 * cos(c) + 0.0028 * cos(d)) * cos(out.altitude)
  // 月相直接用日月的黃經差，比平均朔望月準
  const g = 357.528 + 0.9856003 * n, sunLon = 280.46 + 0.9856474 * n + 1.915 * sin(g) + 0.02 * sin(2 * g)
  const turn = (lon - sunLon) / 360
  out.phase = turn - Math.floor(turn)
  return out
}

// ---- 顏色：以太陽高度為關鍵影格，早晚各一套，在 OKLab 裡內插，過渡才不會變濁 ----

/** 線性 sRGB 轉 OKLab */
export function toLab(r: number, g: number, b: number, out: Float32Array, o = 0) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  out[o] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  out[o + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  out[o + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
}
export function fromLab(v: ArrayLike<number>, o: number, out: THREE.Color) {
  const l = (v[o] + 0.3963377774 * v[o + 1] + 0.2158037573 * v[o + 2]) ** 3
  const m = (v[o] - 0.1055613458 * v[o + 1] - 0.0638541728 * v[o + 2]) ** 3
  const s = (v[o] - 0.0894841775 * v[o + 1] - 1.291485548 * v[o + 2]) ** 3
  return out.setRGB(
    Math.max(0, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    Math.max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    Math.max(0, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  )
}

// 高度, 天頂, 中段, 地平線, 光暈, 陽光, 地面反光, 光強, 補光, 夜
type Key = [number, string, string, string, string, string, string, number, number, number]
const dayTime: Key[] = [
  [34, '#62b8e6', '#bfe5ef', '#eef7ee', '#fff6dc', '#ffffff', '#e8f1df', 3.2, 1.6, 0],
  [90, '#5ab3e5', '#b4e1ef', '#e4f5f1', '#fff8e4', '#ffffff', '#e6f2e4', 3.25, 1.65, 0],
]
const nightTime: Key[] = [
  [-90, '#071830', '#133254', '#2c5a84', '#4f7fae', '#a9cdf5', '#2a5478', 1.5, 0.78, 1],
  [-45, '#081b36', '#15375b', '#2f608a', '#4f7fae', '#a9cdf5', '#2c587c', 1.5, 0.78, 1],
  [-19, '#0b2143', '#1b4069', '#386b94', '#5b86b4', '#a9cdf5', '#305c80', 1.45, 0.78, 1],
]
const morning: Key[] = [
  ...nightTime,
  [-13, '#15305f', '#36538a', '#8488b8', '#c79fc0', '#a9c6f2', '#47658f', 1.3, 0.82, 1],
  [-8, '#2b4c88', '#75659a', '#e3a7b2', '#ffab9a', '#b9b8e6', '#8d84a6', 1.15, 0.95, 0.85],
  [-4.2, '#46679f', '#7f6498', '#fbb7a2', '#ff9f80', '#e8b3bd', '#c9a0a4', 1.35, 1.08, 0.55],
  // 這兩格之間：頁面文字由淺轉深，真實時間約一分鐘跨過去
  [-3.3, '#4d6ca3', '#826599', '#ffbd9f', '#ffa27c', '#f4b8b0', '#d6aba6', 1.5, 1.12, 0.45],
  [-3.1, '#8db3e0', '#efbccb', '#ffc6a4', '#ffa57c', '#f7bcae', '#dcb0a8', 1.6, 1.15, 0.36],
  [-0.6, '#a6cdee', '#fbd1c9', '#ffcba2', '#ffb084', '#ffc4a0', '#f0c8b4', 2.2, 1.28, 0.16],
  [4, '#a2d2ee', '#fddfd2', '#ffdab6', '#ffc794', '#ffd8b4', '#fbdcc4', 2.7, 1.4, 0.04],
  [11, '#8ccae9', '#eae6e2', '#fee9d3', '#ffe3bd', '#ffeed6', '#fbe8d2', 3, 1.5, 0],
  [21, '#74c0e7', '#cfe8ec', '#f5f3e2', '#fff0d0', '#fff8ea', '#f0efdc', 3.15, 1.57, 0],
  ...dayTime,
]
const evening: Key[] = [
  ...nightTime,
  [-13, '#14285a', '#33437f', '#7a68a2', '#b06a9c', '#a7bff0', '#4a5a8c', 1.3, 0.84, 1],
  [-8.5, '#2a3676', '#694a8c', '#cf7590', '#ff7a6e', '#b5a8e0', '#8a6a96', 1.2, 0.95, 0.94],
  [-4.6, '#483f8c', '#8e5089', '#f98a80', '#ff7c5a', '#e79bb0', '#c98592', 1.5, 1.05, 0.8],
  [-1.8, '#6b4a99', '#955688', '#ff9f7c', '#ff8a55', '#ffa08c', '#e59a8c', 2.1, 1.1, 0.6],
  [-1.6, '#e091a6', '#f79a86', '#ffc284', '#ff8d50', '#ffa585', '#eba48c', 2.2, 1.14, 0.5],
  [0.6, '#f09b98', '#ffb088', '#ffd98e', '#ff9c4e', '#ffb27c', '#f6bc92', 2.65, 1.24, 0.3],
  [3.4, '#ecb0b4', '#ffc797', '#ffe09a', '#ffb45c', '#ffc88e', '#fbcf9f', 2.95, 1.32, 0.14],
  [7.5, '#b7c4e6', '#ffdfb6', '#ffe0a0', '#ffc878', '#ffdba6', '#fbdcb0', 3.05, 1.4, 0.04],
  [13, '#8cc6e8', '#f4ebd6', '#ffeac4', '#ffe0a4', '#ffecca', '#fae7c8', 3.1, 1.5, 0],
  [22, '#73bfe7', '#d0e8ea', '#f6f3e0', '#fff0cc', '#fff7e6', '#f0efda', 3.15, 1.57, 0],
  ...dayTime,
]
const N = 22
/** 文字換色的高度 */
const FLIP_AM = -3.2, FLIP_PM = -1.7
/** 深字 #17405a 與淺字 #fff6ec 對比相等（3.2:1）的亮度 */
const EVEN = 0.2566
const bake = (keys: Key[], flip: number) => {
  const c = new THREE.Color()
  const rows = [...keys].sort((a, b) => a[0] - b[0]).map((k) => {
    const v = new Float32Array(N)
    v[0] = k[0]
    for (let i = 0; i < 6; i++) { c.set(k[i + 1] as string); toLab(c.r, c.g, c.b, v, 1 + i * 3) }
    v[19] = k[7]; v[20] = k[8]; v[21] = k[9]
    return v
  })
  // 換色的瞬間讓天頂和中段一樣亮，整片天空同時跨過去，大標題就不會低於 3:1
  const i = rows.findIndex((r) => r[0] > flip)
  const v = rows[i].map((x, k) => (x + rows[i - 1][k]) / 2)
  v[0] = flip
  for (const o of [1, 4]) {
    let a = 0.4, b = 0.9
    for (let n = 0; n < 24; n++) {
      v[o] = (a + b) / 2
      fromLab(v, o, c)
      if (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b > EVEN) b = v[o]
      else a = v[o]
    }
  }
  rows.splice(i, 0, v)
  return rows
}
const rise = bake(morning, FLIP_AM), set = bake(evening, FLIP_PM)

/** 由下往上三段漸層的權重。t：0 是地平線，1 是天頂。sky.ts 的著色器用同一條曲線 */
export const RAMP = { low: [-0.1, 0.24], top: [0.16, 1] } as const

export interface Daylight {
  /** 天空由上到下 */
  top: THREE.Color; mid: THREE.Color; low: THREE.Color
  /** 太陽附近的光暈，黃昏時沿著地平線散開 */
  glow: THREE.Color
  /** 主光（白天是陽光，晚上是月光）與強度 */
  sun: THREE.Color; power: number
  /** 半球光的強度與地面反光色 */
  fill: number; ground: THREE.Color
  /** 0 白天，1 深夜 */
  night: number
  /** 頁面文字該用淺色 */
  dark: boolean
  sunDir: SkyDir
  moonDir: SkyDir
  phase: number
  /** 太陽走到哪：0 日出、0.5 正午、1 日落；晚上超出範圍 */
  sunArc: number
  /** 夜晚過了多少：0 天黑、0.5 午夜、1 天亮；白天超出範圍 */
  nightArc: number
  /** 星空轉到哪，度 */
  turn: number
  /** 畫面上顯示的台北時間，午夜起算的分鐘數 */
  minutes: number
  label: '清晨' | '上午' | '中午' | '下午' | '黃昏' | '晚上' | '深夜'
}

/** 天空在 t 高度的顏色（不含日月光暈）。對比表與月亮的暗面都用它 */
export function skyColor(day: Daylight, t: number, out: THREE.Color) {
  toLab(day.low.r, day.low.g, day.low.b, a9, 0)
  toLab(day.mid.r, day.mid.g, day.mid.b, a9, 3)
  toLab(day.top.r, day.top.g, day.top.b, a9, 6)
  const s = smooth(RAMP.low[0], RAMP.low[1], t), u = smooth(RAMP.top[0], RAMP.top[1], t)
  for (let i = 0; i < 3; i++) a9[i] += (a9[3 + i] + (a9[6 + i] - a9[3 + i]) * u - a9[i]) * s
  return fromLab(a9, 0, out)
}
const a9 = new Float32Array(9)

export function createDaylight() {
  const color = () => new THREE.Color()
  const day: Daylight = {
    top: color(), mid: color(), low: color(), glow: color(), sun: color(), power: 3, fill: 1.5, ground: color(), night: 0, dark: false,
    sunDir: { altitude: 0, azimuth: 0 }, moonDir: { altitude: 0, azimuth: 0 }, phase: 0,
    sunArc: 0, nightArc: 0, turn: 0, minutes: 0, label: '中午',
  }
  const moon: MoonDir = { altitude: 0, azimuth: 0, phase: 0 }
  const slots = [day.top, day.mid, day.low, day.glow, day.sun, day.ground]
  const v = new Float32Array(N)
  let offset = 0, last = NaN

  return {
    /** 訪客撥動時鐘：和現在差幾分鐘。0 是回到現在 */
    setOffset(minutes: number) { offset = minutes },
    get offset() { return offset },
    /** 某一刻的天光，預設是現在。每次都回傳同一個物件 */
    read(at?: Date | number): Daylight {
      const ms = (at === undefined ? Date.now() : +at) + offset * MIN
      if (Math.abs(ms - last) < 200) return day
      last = ms
      moonAt(ms, moon)
      day.moonDir.altitude = moon.altitude
      day.moonDir.azimuth = moon.azimuth
      day.phase = moon.phase
      sunAt(ms, day.sunDir)
      const alt = day.sunDir.altitude, am = eq.hour < 0
      const half = Math.acos(clamp(-Math.tan(LAT * D) * Math.tan(eq.dec * D), -1, 1)) / D
      day.sunArc = (eq.hour + half) / (2 * half)
      day.nightArc = (wrap(eq.hour - 180) + 180 - half) / (360 - 2 * half)
      day.turn = (eq.lst + 360) % 360
      day.minutes = taipeiNow(ms)

      const keys = am ? rise : set
      let i = 0
      while (i < keys.length - 2 && keys[i + 1][0] < alt) i++
      const a = keys[i], b = keys[i + 1], f = clamp((alt - a[0]) / (b[0] - a[0]))
      for (let k = 1; k < N; k++) v[k] = a[k] + (b[k] - a[k]) * f
      for (let k = 0; k < 6; k++) fromLab(v, 1 + k * 3, slots[k])
      day.fill = v[20]
      day.night = v[21]
      // 月亮越圓，月光越亮
      day.power = v[19] * (1 + 0.24 * smooth(-6, -14, alt) * (0.5 - 0.5 * Math.cos(moon.phase * 2 * Math.PI) - 0.5))
      day.dark = alt < (am ? FLIP_AM : FLIP_PM)

      const m = day.minutes
      day.label = am && (alt > -12 || m >= 300) && alt < 11 && m < 720 ? '清晨'
        : !am && alt < 8 && alt > -8 ? '黃昏'
        : alt < -8 ? (m >= 1380 || m < 720 ? '深夜' : '晚上')
        : m < 660 ? '上午' : m < 780 ? '中午' : '下午'
      return day
    },
  }
}
export type DaylightClock = ReturnType<typeof createDaylight>
