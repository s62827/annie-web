// 星球的聲音，用 Web Audio 合成。
// 做法：每個聲音（連同殘響）先用 OfflineAudioContext 算成一段音檔，執行時只播放與調音量，幾乎不吃 CPU。
// 唯一的例外是貓：用真的錄音，出處見 docs/CREDITS.md。
// 音高統一用 F 大調五聲音階，旋律、鈴聲、居民說話疊在一起也不會打架。
import { defaults } from './settings'
import type { Mode, RoomId } from './types'

export type Ground = 'grass' | 'sand' | 'wood' | 'stone'
export type Shot = 'door' | 'land' | 'takeoff' | 'splash' | 'thunder' | 'lamp' | 'mill' | 'dome' | 'chime' | 'page' | 'pop' | 'meow' | 'purr' | 'whale' | 'bell' | 'stoke'
export type Volumes = { on: boolean; master: number; music: number; nature: number; effects: number }
export type SceneSound = { mode: Mode; room: RoomId | null; night: number; rain: number; seaNear: number; height: number }

type Fn = (t: number) => number
type Hiss = { at?: number; dur?: number; f: number | Fn; q?: number; kind?: BiquadFilterType; amp: Fn; pan?: number }
type Tone = { at?: number; dur?: number; f: number | Fn; amp: Fn; type?: OscillatorType; pan?: number; to?: AudioNode }
type Add = (at: number, dur: number, wave: Fn, pan?: number) => void
type Kit = {
  c: OfflineAudioContext
  out: AudioNode
  len: number
  rnd: () => number
  /** 濾過的雜訊：風、浪、雨、腳步 */
  hiss: (o: Hiss) => void
  tone: (o: Tone) => void
  /** 直接寫樣本，適合很多短促的小聲音；循環音會自動繞回開頭 */
  dots: (fill: (add: Add) => void) => void
  /** 緩慢飄動，約 -1..1，剛好在循環長度內走完整數圈 */
  drift: (from: number, to: number) => Fn
}
type Recipe = {
  len: number
  ch: 1 | 2
  /** 循環音是平均音量，單次音是最大音量，單位 dBFS */
  level: number
  loop?: true
  /** 殘響的比例，沒有就是乾的 */
  wet?: number
  /** 高頻上限 */
  top?: number
  /** 每次播放的音高隨機幅度 */
  loose?: number
  make: (k: Kit) => void
}

const PRE = 1.5 // 循環音先暖機，濾波器穩定後才開始取樣
const BED_RATE = 24000
const TAU = Math.PI * 2

const db = (v: number) => 10 ** (v / 20)
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const clamp = (v: number) => Math.min(1, Math.max(0, v))
const ease = (a: number, b: number, v: number) => { const x = clamp((v - a) / (b - a)); return x * x * (3 - 2 * x) }

/** F 大調五聲音階：第幾音換成 MIDI 音高，0 是 F4 */
const SCALE = [0, 2, 4, 7, 9]
const pitch = (degree: number) => 65 + SCALE[((degree % 5) + 5) % 5] + 12 * Math.floor(degree / 5)

/** 固定種子的亂數，每次算出來的聲音都一樣 */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// 音量曲線
const pluck = (attack: number, decay: number, amp = 1): Fn => (t) => amp * (t < attack ? Math.sin((t / attack) * Math.PI / 2) ** 2 : Math.exp(-(t - attack) / decay))
const swell = (top: number, end: number, amp = 1): Fn => (t) => t <= 0 || t >= end ? 0 : amp * (t < top ? Math.sin((t / top) * Math.PI / 2) ** 2 : Math.cos(((t - top) / (end - top)) * Math.PI / 2) ** 2)
/** 依序滑過幾個值：[時間, 值, 時間, 值…] */
const path = (...p: number[]): Fn => (t) => {
  for (let i = 0; i < p.length - 2; i += 2) if (t < p[i + 2]) return p[i + 1] + (p[i + 3] - p[i + 1]) * ease(p[i], p[i + 2], t)
  return p[p.length - 1]
}
/** 敲擊後衰減的共鳴，木頭、石頭都靠它 */
const knock = (modes: [freq: number, decay: number, amp: number][], soft = 0.002): Fn => (t) => {
  let v = 0
  for (const [f, d, a] of modes) v += a * Math.sin(TAU * f * t) * Math.exp(-t / d)
  return v * Math.min(1, t / soft)
}

/** 木頭摩擦的吱呀聲：一連串不等距的小敲擊 */
const creak = (add: Add, rnd: () => number, at: number, dur: number, amp: number) => {
  for (let t = 0; t < dur;) {
    const x = t / dur, a = amp * Math.sin(Math.PI * x)
    add(at + t, 0.03, knock([[410 + 60 * x, 0.006, a], [890 + 90 * x, 0.004, a * 0.6], [1420, 0.002, a * 0.3]], 0.0015))
    t += 0.016 - 0.007 * Math.sin(Math.PI * x) + rnd() * 0.003
  }
}
const thunk = (amp: number): Fn => knock([[118, 0.05, amp], [205, 0.032, amp * 0.5], [430, 0.01, amp * 0.14]], 0.004)
const tock = (pitch: number, amp: number): Fn => knock([[pitch, 0.03, amp], [pitch * 2.1, 0.014, amp * 0.35], [pitch * 4.3, 0.005, amp * 0.12]], 0.003)

/** 環境音，可以無縫循環 */
const beds = {
  waves: {
    len: 24, ch: 2, level: -30, loop: true, top: 5200,
    make: ({ hiss, len }) => {
      const sets: [at: number, size: number][] = [[0.6, 1], [6.9, 0.66], [12.4, 0.92], [18.6, 0.58]]
      for (const pan of [-0.75, 0.75]) {
        // 左右差一點點時間，浪會從一側推到另一側
        const tide = (late: number, up: number, down: number): Fn => (t) => {
          let v = 0
          for (const [at, size] of sets) {
            const x = (((t - at - late - pan * 0.35) % len) + len) % len
            v += size * swell(up, up + down)(x)
          }
          return v
        }
        const body = tide(0, 2.6, 4.6), foam = tide(1.3, 1.5, 4), fizz = tide(2.5, 1.2, 3.4)
        hiss({ kind: 'lowpass', f: (t) => 280 + 260 * body(t), q: 0.3, amp: (t) => 0.36 + 0.5 * body(t), pan })
        hiss({ f: (t) => 820 + 420 * foam(t), q: 0.45, amp: (t) => 0.8 * foam(t) ** 1.5, pan })
        hiss({ f: 3000, q: 0.5, amp: (t) => 0.03 + 0.28 * fizz(t) ** 2, pan })
      }
    },
  },
  wind: {
    len: 24, ch: 2, level: -31, loop: true, top: 1800,
    make: ({ hiss, drift }) => {
      for (const pan of [-0.7, 0.7]) {
        const gust = drift(2, 6), turn = drift(1, 5), thin = drift(3, 8)
        hiss({ f: (t) => 300 + 110 * turn(t), q: 0.7, amp: (t) => 0.62 + 0.36 * gust(t), pan })
        hiss({ f: (t) => 640 + 120 * turn(t), q: 3, amp: (t) => 0.2 * clamp(0.4 + 0.6 * thin(t)), pan })
      }
    },
  },
  rain: {
    len: 16, ch: 2, level: -31, loop: true, top: 4600,
    make: ({ hiss, drift }) => {
      for (const pan of [-0.8, 0.8]) {
        const soft = drift(1, 4)
        hiss({ kind: 'highpass', f: 420, q: 0.4, amp: (t) => 0.5 + 0.06 * soft(t), pan })
        hiss({ kind: 'lowpass', f: 300, q: 0.4, amp: (t) => 0.42 + 0.08 * soft(t), pan })
      }
    },
  },
  patter: {
    len: 14, ch: 2, level: -37, loop: true, top: 4200,
    make: ({ dots, len, rnd }) => dots((add) => {
      // 雨點打在葉子上，大多很輕，偶爾一滴清楚的
      for (let i = 0; i < len * 30; i++) {
        const f = 700 + 1600 * rnd() ** 1.5, a = 0.2 + 0.5 * rnd() ** 4
        add(rnd() * len, 0.028, knock([[f, 0.004 + rnd() * 0.006, a], [f * 0.52, 0.006, a * 0.5]]), rnd() * 1.6 - 0.8)
      }
    }),
  },
  crickets: {
    len: 18, ch: 2, level: -42, loop: true, top: 5200,
    make: ({ dots, len, rnd }) => dots((add) => {
      const singers: [freq: number, chirps: number, pulses: number, amp: number, pan: number][] = [[3350, 17, 3, 1, -0.6], [3720, 23, 4, 0.5, 0.65], [2960, 11, 6, 0.42, 0.1]]
      for (const [f, chirps, pulses, amp, pan] of singers) {
        const phase = rnd() * TAU
        for (let i = 0; i < chirps; i++) {
          const at = ((i + rnd() * 0.16) / chirps) * len
          // 一陣一陣地叫，中間會安靜下來
          const breath = clamp(0.5 + 0.62 * Math.sin((at / len) * TAU * 2 + phase))
          for (let p = 0; p < pulses; p++) add(at + p * 0.036, 0.03, (t) => amp * breath * (0.6 + 0.4 * p / pulses) * Math.sin(TAU * f * t) * Math.sin((t / 0.03) * Math.PI) ** 2, pan)
        }
      }
    }),
  },
  fire: {
    len: 16, ch: 2, level: -33, loop: true, top: 3400,
    make: ({ hiss, dots, drift, len, rnd }) => {
      for (const pan of [-0.4, 0.4]) {
        const lick = drift(5, 26)
        hiss({ kind: 'lowpass', f: (t) => 210 + 50 * lick(t), q: 0.4, amp: (t) => 0.32 + 0.18 * lick(t), pan })
        hiss({ f: 620, q: 0.6, amp: (t) => 0.07 + 0.05 * lick(t), pan })
      }
      dots((add) => {
        const snap = (at: number, size: number) => {
          const f = 650 + 1500 * rnd(), long = 0.002 + 0.004 * rnd()
          add(at, 0.05, knock([[f, long, size], [f * 1.63, long * 0.6, size * 0.6], [f * 0.41, long * 2.2, size * 0.5]], 0.0012), rnd() - 0.5)
        }
        for (let i = 0; i < 34; i++) {
          const at = rnd() * len, size = 0.03 + 0.17 * rnd() ** 3
          snap(at, size)
          // 有時連續爆三四下
          if (rnd() < 0.3) for (let n = 1; n < 4; n++) snap(at + n * (0.03 + rnd() * 0.06), size * 0.6)
        }
      })
    },
  },
  gears: {
    len: 16, ch: 2, level: -34, loop: true, top: 2600,
    make: ({ hiss, dots, len, rnd }) => {
      const turn = (n: number, late: number, t: number) => 0.5 + 0.5 * Math.sin((t / len) * TAU * n + late)
      for (const pan of [-0.5, 0.5]) {
        hiss({ kind: 'lowpass', f: 150, q: 0.4, amp: (t) => 0.2 + 0.1 * turn(10, pan, t), pan })
        // 葉片從窗外掃過
        hiss({ f: (t) => 330 + 130 * turn(5, pan, t), q: 0.8, amp: (t) => 0.2 * turn(5, pan, t) ** 3, pan })
      }
      dots((add) => {
        for (let i = 0; i < 20; i++) add(i * 0.8 + rnd() * 0.02, 0.2, tock(i % 2 ? 232 : 294, i % 2 ? 0.13 : 0.2), i % 2 ? 0.25 : -0.2)
        for (let i = 0; i < 20; i++) add(i * 0.8 + 0.4 + rnd() * 0.02, 0.1, tock(470, 0.035), 0.4)
        creak(add, rnd, 4.9, 0.5, 0.05)
        creak(add, rnd, 12.6, 0.4, 0.035)
      })
    },
  },
  hall: {
    len: 24, ch: 2, level: -34, loop: true, top: 1600,
    make: ({ hiss, drift }) => {
      for (const pan of [-0.7, 0.7]) {
        hiss({ kind: 'lowpass', f: 420, q: 0.3, amp: () => 0.13, pan })
        // 圓頂的共鳴：F、C、F、A
        for (const [note, amp] of [[53, 1.1], [60, 0.95], [65, 0.6], [69, 0.32]]) {
          const breath = drift(1, 5)
          hiss({ f: hz(note), q: 28, amp: (t) => amp * (0.6 + 0.4 * breath(t)), pan })
        }
      }
    },
  },
} satisfies Record<string, Recipe>

/** 單次音效 */
const shots = {
  door: {
    len: 1.1, ch: 1, level: -13, wet: 0.35, top: 3200, loose: 0.03,
    make: ({ dots, rnd }) => dots((add) => {
      const latch = (at: number, a: number) => add(at, 0.06, knock([[1180, 0.005, a], [1910, 0.003, a * 0.5], [420, 0.012, a * 0.7]]))
      latch(0.01, 0.2)
      latch(0.075, 0.32)
      creak(add, rnd, 0.16, 0.42, 0.13)
      add(0.66, 0.4, thunk(1))
      add(0.7, 0.2, thunk(0.25))
    }),
  },
  land: {
    len: 2.2, ch: 1, level: -13, wet: 0.35, top: 4200,
    make: ({ hiss, tone }) => {
      hiss({ dur: 0.9, f: path(0, 900, 0.7, 260), q: 0.7, amp: swell(0.4, 0.85, 1.5) })
      hiss({ at: 0.52, dur: 0.6, f: 1300, q: 0.5, amp: pluck(0.018, 0.08, 0.8) })
      tone({ at: 0.52, dur: 0.6, f: path(0, 128, 0.16, 74), amp: pluck(0.012, 0.11, 0.7) })
      tone({ at: 0.8, f: hz(72), amp: pluck(0.008, 0.3, 0.2) })
      tone({ at: 0.98, f: hz(77), amp: pluck(0.008, 0.36, 0.2) })
    },
  },
  takeoff: {
    len: 3, ch: 1, level: -14, wet: 0.45, top: 4200,
    make: ({ hiss, tone }) => {
      hiss({ dur: 2.7, f: path(0, 240, 2.4, 1500), q: 0.7, amp: swell(1.5, 2.7, 1.3) })
      tone({ dur: 2.2, f: path(0, 98, 2, 196), amp: swell(0.9, 2.1, 0.22) });
      [65, 69, 72, 74, 77, 81].forEach((n, i) => tone({ at: 0.2 + i * 0.19, f: hz(n), amp: pluck(0.02, 0.42, 0.17 - i * 0.012) }))
    },
  },
  splash: {
    len: 1.3, ch: 1, level: -14, wet: 0.3, top: 4600, loose: 0.08,
    make: ({ hiss, tone, rnd }) => {
      hiss({ dur: 0.7, f: path(0, 1500, 0.25, 700), q: 0.5, amp: pluck(0.014, 0.075, 1.5) })
      hiss({ at: 0.04, dur: 1, f: 520, q: 0.6, amp: pluck(0.07, 0.2, 0.7) })
      for (let i = 0; i < 7; i++) {
        const f = 330 + rnd() * 420, long = 0.05 + rnd() * 0.04
        tone({ at: 0.1 + i * 0.075 + rnd() * 0.04, dur: long, f: (t) => f * (1 + (t / long) * 0.8), amp: swell(long * 0.35, long, 0.3 - i * 0.025) })
      }
    },
  },
  thunder: {
    len: 7, ch: 2, level: -13, wet: 0.25, top: 1400, loose: 0.1,
    make: ({ hiss, drift }) => {
      // 遠方的悶雷，沒有刺耳的劈啪聲
      for (const pan of [-0.6, 0.6]) {
        const shake = drift(14, 48)
        const roll: Fn = (t) => swell(0.35, 2.6, 1)(t) + swell(0.6, 3, 0.75)(t - 1.3 - pan * 0.2) + swell(0.8, 3.6, 0.5)(t - 2.9 + pan * 0.3)
        hiss({ kind: 'lowpass', f: path(0, 420, 1.2, 230, 6, 110), q: 0.5, amp: (t) => roll(t) * (0.7 + 0.42 * shake(t)), pan })
        hiss({ f: path(0, 520, 3, 260), q: 0.6, amp: (t) => 0.35 * roll(t) * clamp(0.3 + 0.8 * shake(t)), pan })
      }
    },
  },
  lamp: {
    len: 3, ch: 1, level: -15, wet: 0.5, top: 4200,
    make: ({ dots, tone }) => {
      dots((add) => {
        add(0.01, 0.06, knock([[820, 0.006, 0.12], [1500, 0.003, 0.06]]))
        add(0.06, 0.1, knock([[540, 0.01, 0.16], [260, 0.018, 0.14]]))
      });
      [[65, 0.3], [72, 0.26], [77, 0.18], [81, 0.1]].forEach(([n, a], i) => tone({ at: 0.1 + i * 0.09, f: hz(n), amp: (t) => pluck(0.22, 0.62, a)(t) * (1 + 0.12 * Math.sin(TAU * (3.1 + i * 0.4) * t)) }))
    },
  },
  mill: {
    len: 2.7, ch: 1, level: -14, wet: 0.25, top: 2800, loose: 0.03,
    make: ({ hiss, dots, rnd }) => {
      hiss({ dur: 2.6, f: (t) => 380 + 170 * Math.sin(TAU * 1.15 * t), q: 0.8, amp: (t) => swell(0.8, 2.6, 0.75)(t) * (0.45 + 0.55 * Math.sin(TAU * 1.15 * t - 0.6) ** 2) })
      dots((add) => {
        [0.05, 0.5, 0.93, 1.39].forEach((at, i) => add(at, 0.25, tock(i % 2 ? 247 : 294, 0.62 - i * 0.12)))
        creak(add, rnd, 0.2, 0.5, 0.12)
      })
    },
  },
  dome: {
    len: 3.4, ch: 1, level: -14, wet: 0.5, top: 1800,
    make: ({ hiss, tone, dots }) => {
      const run = path(0, 0, 0.5, 1, 2.2, 1, 2.7, 0)
      hiss({ dur: 2.8, kind: 'lowpass', f: path(0, 160, 0.8, 300, 2.7, 180), q: 0.5, amp: (t) => 0.8 * run(t) })
      tone({ dur: 2.8, type: 'triangle', f: path(0, 66, 0.6, 87.3, 2.2, 87.3, 2.7, 60), amp: (t) => 0.24 * run(t) })
      tone({ dur: 2.8, f: path(0, 132, 0.6, 174.6, 2.2, 174.6, 2.7, 120), amp: (t) => 0.12 * run(t) })
      dots((add) => {
        for (let i = 0; i < 17; i++) add(0.4 + i * 0.125, 0.06, knock([[470, 0.007, 0.07], [840, 0.004, 0.03]]))
        add(2.72, 0.4, thunk(0.7))
      })
    },
  },
  chime: {
    len: 3.2, ch: 1, level: -15, wet: 0.55, top: 5000,
    make: ({ tone }) => {
      [[84, 0, 0.26], [81, 0.17, 0.3], [86, 0.4, 0.2], [77, 0.66, 0.26]].forEach(([n, at, a]) => {
        tone({ at, f: hz(n), amp: pluck(0.004, 0.6, a) })
        tone({ at, dur: 0.6, f: hz(n) * 2.76, amp: pluck(0.003, 0.08, a * 0.14) })
      })
    },
  },
  page: {
    len: 0.5, ch: 1, level: -17, top: 4800, loose: 0.08,
    make: ({ hiss, rnd }) => {
      const flutter = [rnd() * TAU, rnd() * TAU]
      hiss({ dur: 0.45, f: path(0, 1500, 0.2, 2700, 0.42, 1700), q: 0.6, amp: (t) => (swell(0.13, 0.27)(t) + swell(0.05, 0.2, 0.75)(t - 0.22)) * (0.72 + 0.28 * Math.sin(TAU * 38 * t + flutter[0]) * Math.sin(TAU * 13 * t + flutter[1])) })
    },
  },
  stoke: {
    len: 2.2, ch: 1, level: -15, wet: 0.15, top: 3600, loose: 0.05,
    make: ({ hiss, dots, rnd }) => {
      // 火旺起來的呼呼聲，加上翻動木柴和一連串火星
      hiss({ kind: 'lowpass', dur: 2.1, f: path(0, 240, 0.6, 620, 2, 260), q: 0.4, amp: swell(0.55, 2.1, 0.55) })
      dots((add) => {
        for (const at of [0.05, 0.62, 1.2]) add(at, 0.16, knock([[190, 0.03, 0.5], [420, 0.014, 0.25], [90, 0.05, 0.4]], 0.003))
        for (let i = 0; i < 26; i++) { const f = 800 + 1700 * rnd(), a = 0.08 + 0.2 * rnd() ** 2; add(0.15 + rnd() ** 1.4 * 1.8, 0.05, knock([[f, 0.003, a], [f * 0.45, 0.007, a * 0.6]], 0.0012)) }
      })
    },
  },
  pop: {
    len: 0.22, ch: 1, level: -17, top: 3200, loose: 0.06,
    make: ({ tone }) => tone({ dur: 0.2, f: path(0, 349, 0.06, 698), amp: pluck(0.008, 0.032) }),
  },
  meow: {
    len: 0.95, ch: 1, level: -17, wet: 0.3, top: 3000, loose: 0.07,
    make: ({ c, out, tone }) => {
      // 嘴形由 m 張開到 a 再收成 u
      const pitch: Fn = (t) => path(0, 420, 0.22, 610, 0.5, 560, 0.85, 390)(t) * (1 + 0.012 * Math.sin(TAU * 6 * t))
      const amp = swell(0.26, 0.86)
      for (const [p, q, a] of [[[0, 380, 0.25, 900, 0.8, 480], 4, 1], [[0, 1900, 0.25, 1650, 0.8, 950], 6, 0.5]] as [number[], number, number][]) {
        const mouth = new BiquadFilterNode(c, { type: 'bandpass', Q: q })
        draw(mouth.frequency, path(...p), 0, 0.9)
        mouth.connect(out)
        tone({ dur: 0.9, type: 'sawtooth', f: pitch, amp: (t) => a * amp(t), to: mouth })
      }
      tone({ dur: 0.9, f: pitch, amp: (t) => 0.22 * amp(t) })
    },
  },
  purr: {
    len: 3.2, ch: 1, level: -12, top: 900, loose: 0.04,
    make: ({ hiss }) => {
      // 一吸一呼，每秒約 26 下的震動
      const breath: Fn = (t) => swell(0.6, 1.5)(t) + swell(0.7, 1.65, 0.75)(t - 1.5)
      hiss({ kind: 'lowpass', f: 330, q: 0.5, amp: (t) => breath(t) * (0.08 + 0.92 * (0.5 + 0.5 * Math.sin(TAU * 26 * t)) ** 2.4) })
    },
  },
  whale: {
    len: 5.4, ch: 1, level: -18, wet: 0.9, top: 1300, loose: 0.04,
    make: ({ tone }) => {
      const call: Fn = (t) => path(0, 175, 1.1, 330, 1.9, 262, 2.6, 300, 3.3, 196)(t) * (1 + 0.008 * Math.sin(TAU * 4.6 * t))
      const answer: Fn = (t) => path(0, 220, 0.8, 262, 1.7, 147)(t) * (1 + 0.008 * Math.sin(TAU * 4.1 * t));
      [[1, 0.7], [2, 0.2], [3, 0.06]].forEach(([n, a]) => {
        tone({ dur: 3.3, f: (t) => call(t) * n, amp: swell(1.2, 3.25, a) })
        tone({ at: 3.3, dur: 1.9, f: (t) => answer(t) * n, amp: swell(0.7, 1.85, a * 0.45) })
      })
    },
  },
  bell: {
    len: 4.2, ch: 1, level: -14, wet: 0.45, top: 4600,
    make: ({ tone }) => {
      [[0.5, 0.2, 1.3], [1, 0.62, 1.05], [1.003, 0.2, 0.9], [2, 0.3, 0.6], [3.01, 0.13, 0.28], [4.17, 0.06, 0.13]].forEach(([n, a, d]) => tone({ f: hz(72) * n, amp: pluck(0.004, d, a) }))
    },
  },
} satisfies Record<Shot, Recipe>

/** 腳步各錄三種，隔 0.3 秒排在同一段 */
const STRIDE = 0.3
const foot = (level: number, top: number, one: (k: Kit, at: number) => void): Recipe => ({
  len: STRIDE * 3, ch: 1, level, top, loose: 0.07,
  make: (k) => { for (let i = 0; i < 3; i++) one(k, i * STRIDE + 0.005) },
})
const steps: Record<Ground, Recipe> = {
  grass: foot(-26, 3000, ({ hiss, tone, rnd }, at) => {
    hiss({ at, dur: 0.2, f: 1150 + rnd() * 500, q: 0.6, amp: swell(0.035, 0.12 + rnd() * 0.03) })
    hiss({ at: at + 0.05, dur: 0.15, f: 1900, q: 0.8, amp: swell(0.03, 0.09, 0.35) })
    tone({ at, dur: 0.12, f: 105, amp: pluck(0.008, 0.022, 0.22) })
  }),
  sand: foot(-26, 2300, ({ hiss, rnd }, at) => {
    hiss({ at, dur: 0.25, f: 680 + rnd() * 200, q: 0.5, amp: swell(0.05, 0.17 + rnd() * 0.03) })
    hiss({ at: at + 0.07, dur: 0.15, f: 1500, q: 0.7, amp: swell(0.04, 0.12, 0.3) })
  }),
  wood: foot(-25, 2200, ({ dots, rnd }, at) => dots((add) => {
    const f = 168 + rnd() * 34
    add(at, 0.22, knock([[f, 0.03, 1], [f * 2.05, 0.017, 0.5], [f * 4.1, 0.007, 0.2]], 0.004))
  })),
  stone: foot(-27, 2600, ({ dots, hiss, rnd }, at) => {
    const f = 620 + rnd() * 140
    dots((add) => add(at, 0.1, knock([[f, 0.008, 0.6], [f * 1.8, 0.005, 0.3], [150, 0.018, 0.7]], 0.003)))
    hiss({ at, dur: 0.1, f: 1500, q: 0.6, amp: swell(0.012, 0.06, 0.4) })
  }),
}

/** 鳥叫，音高壓在 4 kHz 以下，不尖 */
const bird = (len: number, make: (k: Kit) => void): Recipe => ({ len, ch: 1, level: -27, wet: 0.8, top: 4400, loose: 0.06, make })
const birds = {
  bird0: bird(1, ({ tone }) => {
    tone({ dur: 0.3, f: path(0, 2950, 0.28, 2860), amp: swell(0.07, 0.28) })
    tone({ at: 0.36, dur: 0.4, f: path(0, 2480, 0.36, 2380), amp: swell(0.08, 0.38, 0.85) })
  }),
  bird1: bird(1.1, ({ tone }) => {
    for (let i = 0; i < 9; i++) tone({ at: 0.01 + i * 0.082, dur: 0.06, f: path(0, 3300 - i * 95, 0.055, 2950 - i * 95), amp: swell(0.02, 0.058, 0.35 + 0.65 * Math.sin(((i + 1) / 10) * Math.PI)) })
  }),
  bird2: bird(0.9, ({ tone }) => {
    for (let i = 0; i < 3; i++) tone({ at: 0.01 + i * 0.2, dur: 0.12, f: path(0, 2250, 0.1, 2950 + i * 60), amp: swell(0.05, 0.115, 1 - i * 0.2) })
  }),
  bird3: bird(1.1, ({ tone }) => {
    tone({ dur: 0.85, f: (t) => 2700 + 260 * Math.sin(TAU * 8.5 * t) - 260 * t, amp: (t) => swell(0.3, 0.84)(t) * (0.65 + 0.35 * Math.sin(TAU * 8.5 * t)) })
  }),
}

/** 旋律用的兩種琴，錄一個音高，其他音用播放速度換算 */
const felt = (midi: number): Recipe => ({
  len: 4, ch: 1, level: -21, wet: 0.4, top: 1500,
  make: ({ tone, hiss }) => {
    const f = hz(midi)
    for (let n = 1; n <= 7; n++) {
      const part = f * n * Math.sqrt(1 + 0.0004 * n * n), a = 0.5 / n ** 1.7, d = 1.15 / (1 + 0.55 * (n - 1))
      tone({ f: part * 0.9996, amp: pluck(0.011, d, a) })
      tone({ f: part * 1.0005, amp: pluck(0.014, d * 0.8, a * 0.7) })
    }
    // 毛氈琴槌碰弦的悶聲
    hiss({ dur: 0.2, kind: 'lowpass', f: 340, q: 0.4, amp: pluck(0.006, 0.022, 0.5) })
  },
})
const keys = {
  low: felt(55),
  high: felt(67),
  kalimba: {
    len: 2.4, ch: 1, level: -21, wet: 0.45, top: 2600,
    make: ({ tone, hiss }) => {
      const f = hz(72);
      [[1, 0.8, 0.5], [2.003, 0.16, 0.22], [5.42, 0.05, 0.035]].forEach(([n, a, d]) => tone({ f: f * n, amp: pluck(0.005, d, a) }))
      hiss({ dur: 0.1, f: 900, q: 0.8, amp: pluck(0.004, 0.01, 0.25) })
    },
  },
} satisfies Record<string, Recipe>

type Speaker = { degree: number; wave: OscillatorType; mouth: number; breath: number; gap: number; level: number }
/** 每位居民的嗓音：音高（五聲音階第幾音）、音色、嘴形大小、氣音、語速 */
const speakers: Record<string, Speaker> = {
  keeper: { degree: -2, wave: 'triangle', mouth: 1, breath: 0.1, gap: 0.1, level: -21 },
  miller: { degree: -5, wave: 'sawtooth', mouth: 0.88, breath: 0.06, gap: 0.108, level: -21 },
  astronomer: { degree: 4, wave: 'sine', mouth: 1.2, breath: 0.16, gap: 0.104, level: -22 },
  foreman: { degree: -3, wave: 'sawtooth', mouth: 1.06, breath: 0.05, gap: 0.088, level: -21 },
  maker: { degree: 1, wave: 'triangle', mouth: 1.1, breath: 0.05, gap: 0.086, level: -22 },
  writer: { degree: 2, wave: 'sine', mouth: 1.02, breath: 0.24, gap: 0.118, level: -23 },
  captain: { degree: -7, wave: 'sawtooth', mouth: 0.82, breath: 0.12, gap: 0.116, level: -19 },
}
/** 三種母音 o、a、u，各佔一格 */
const VOWEL = 0.22
const syllables = (s: Speaker): Recipe => ({
  len: VOWEL * 3, ch: 1, level: s.level, top: 2400,
  make: ({ c, out, tone, hiss }) => {
    [[430, 820], [680, 1150], [340, 700]].forEach(([f1, f2], i) => {
      const at = i * VOWEL + 0.002, shape = swell(0.03, 0.15)
      for (const [f, q, a] of [[f1, 2.2, 1], [f2, 4, 0.4]]) {
        const mouth = new BiquadFilterNode(c, { type: 'bandpass', frequency: f * s.mouth, Q: q })
        mouth.connect(out)
        tone({ at, dur: 0.17, type: s.wave, f: hz(pitch(s.degree)), amp: (t) => a * shape(t), to: mouth })
      }
      tone({ at, dur: 0.17, f: hz(pitch(s.degree)), amp: (t) => 0.3 * shape(t) })
      hiss({ at, dur: 0.17, f: f2 * s.mouth * 1.4, q: 1, amp: (t) => s.breath * shape(t) })
    })
  },
})

/** 所有聲音的配方，試驗場與量測也用這份 */
export const recipes: Record<string, Recipe> = { ...beds, ...shots, ...birds, ...keys }
for (const k in steps) recipes[`step-${k}`] = steps[k as Ground]
for (const k in speakers) recipes[`voice-${k}`] = syllables(speakers[k])

/** 把函數畫成參數曲線 */
function draw(p: AudioParam, fn: Fn, at: number, dur: number, rate = 1000) {
  const n = Math.max(2, Math.ceil(dur * rate)), curve = new Float32Array(n)
  for (let i = 0; i < n; i++) curve[i] = fn((i / (n - 1)) * dur)
  p.setValueCurveAtTime(curve, at, dur)
}

/** 首尾相接的 8 秒粉紅雜訊，全部聲音共用 */
const noises = new Map<number, AudioBuffer>()
const pink = (rate: number) => {
  let buffer = noises.get(rate)
  if (buffer) return buffer
  const n = rate * 8, rnd = seeded(7), white = new Float32Array(n)
  for (let i = 0; i < n; i++) white[i] = rnd() * 2 - 1
  buffer = new AudioBuffer({ length: n, sampleRate: rate, numberOfChannels: 1 })
  const d = buffer.getChannelData(0)
  let a = 0, b = 0, c = 0
  // 先空跑最後一段讓濾波器記住結尾，接回開頭才沒有縫
  for (let i = -8192; i < n; i++) {
    const w = white[(i + n) % n]
    a = 0.99765 * a + w * 0.099046
    b = 0.963 * b + w * 0.2965164
    c = 0.57 * c + w * 1.0526913
    if (i >= 0) d[i] = (a + b + c + w * 0.1848) * 0.2
  }
  noises.set(rate, buffer)
  return buffer
}

/** 把配方算成音檔 */
export async function bake(name: string, sampleRate: number): Promise<AudioBuffer> {
  const r = recipes[name]
  const rate = r.loop ? BED_RATE : sampleRate
  const lead = r.loop ? PRE : 0
  const total = lead + r.len
  const size = Math.round(r.len * rate), skip = lead * rate
  const c = new OfflineAudioContext(r.ch, skip + size, rate)
  let seed = 11
  for (const ch of name) seed = (seed * 31 + ch.charCodeAt(0)) | 0
  const rnd = seeded(seed)
  const top = new BiquadFilterNode(c, { type: 'lowpass', frequency: r.top ?? 5000, Q: -3 })
  const floor = new BiquadFilterNode(c, { type: 'highpass', frequency: r.loop ? 80 : 45, Q: -3 })
  top.connect(floor).connect(c.destination)

  const route = (gain: GainNode, pan: number | undefined, to: AudioNode) => {
    if (pan && r.ch === 2) gain.connect(new StereoPannerNode(c, { pan })).connect(to)
    else gain.connect(to)
  }
  const set = (p: AudioParam, v: number | Fn, at: number, dur: number) => {
    if (typeof v === 'number') p.value = v
    else draw(p, v, at, dur, r.loop ? 60 : 1000)
  }
  r.make({
    c, out: top, len: r.len, rnd,
    hiss({ at = 0, dur = total - at, f, q = 0.7, kind = 'bandpass', amp, pan }) {
      const src = new AudioBufferSourceNode(c, { buffer: pink(rate), loop: true })
      const filter = new BiquadFilterNode(c, { type: kind, Q: q })
      filter.frequency.automationRate = 'k-rate' // 不必逐樣本重算，快很多
      const gain = new GainNode(c, { gain: 0 })
      set(filter.frequency, f, at, dur)
      set(gain.gain, r.loop ? amp : (t) => amp(t) * Math.min(1, (dur - t) / 0.02), at, dur)
      src.connect(filter).connect(gain)
      route(gain, pan, top)
      src.start(at, Math.floor(rnd() * 8 * rate) / rate)
      src.stop(at + dur)
    },
    tone({ at = 0, dur = total - at, f, amp, type = 'sine', pan, to = top }) {
      const osc = new OscillatorNode(c, { type })
      const gain = new GainNode(c, { gain: 0 })
      set(osc.frequency, f, at, dur)
      set(gain.gain, r.loop ? amp : (t) => amp(t) * Math.min(1, (dur - t) / 0.02), at, dur)
      osc.connect(gain)
      route(gain, pan, to)
      osc.start(at)
      osc.stop(at + dur)
    },
    dots(fill) {
      const buffer = new AudioBuffer({ length: size, sampleRate: rate, numberOfChannels: r.ch })
      const left = buffer.getChannelData(0), right = r.ch === 2 ? buffer.getChannelData(1) : left
      fill((at, dur, wave, pan = 0) => {
        const from = Math.round(at * rate), n = Math.floor(dur * rate)
        const l = r.ch === 2 ? Math.cos((pan + 1) * Math.PI / 4) : 1, g = Math.sin((pan + 1) * Math.PI / 4)
        for (let i = 0; i < n; i++) {
          if (!r.loop && from + i >= size) break
          // 尾端收乾淨，才不會有喀聲
          const v = wave(i / rate) * Math.min(1, (n - i) / (0.003 * rate)), k = (from + i) % size
          left[k] += v * l
          if (right !== left) right[k] += v * g
        }
      })
      const src = new AudioBufferSourceNode(c, { buffer, loop: !!r.loop })
      src.connect(top)
      src.start()
    },
    drift(from, to) {
      const waves = Array.from({ length: 4 }, (_, i) => [Math.round(from + ((to - from) * i) / 3), rnd() * TAU, 1 / (1 + i * 0.35)])
      const sum = waves.reduce((s, w) => s + w[2], 0) * 0.72
      return (t) => waves.reduce((s, [n, phase, a]) => s + a * Math.sin((t / r.len) * TAU * n + phase), 0) / sum
    },
  })

  const raw = await c.startRendering()
  const done = new AudioBuffer({ length: size, sampleRate: rate, numberOfChannels: r.ch })
  let peak = 0, power = 0
  for (let ch = 0; ch < r.ch; ch++) {
    const d = raw.getChannelData(ch)
    for (let i = skip; i < skip + size; i++) { peak = Math.max(peak, Math.abs(d[i])); power += d[i] * d[i] }
  }
  const gain = db(r.level) / (r.loop ? Math.sqrt(power / (size * r.ch)) : peak)
  const fade = 0.05 * rate
  for (let ch = 0; ch < r.ch; ch++) {
    const from = raw.getChannelData(ch), to = done.getChannelData(ch)
    for (let i = 0; i < size; i++) to[i] = from[skip + i] * gain * (r.loop ? 1 : Math.min(1, i / 48, (size - 1 - i) / fade))
  }
  return done
}

/** 真的貓，開聲音又靠近時才下載。level 是播放時的最大音量 */
const takes = {
  meow: { files: ['meow-1.wav', 'meow-2.wav', 'meow-3.wav'], level: -17, loose: 0.05 },
  purr: { files: ['purr.wav'], level: -15, loose: 0.03 },
}
type Take = keyof typeof takes

/** 殘響的脈衝：越後面越暗的雜訊尾巴 */
const TAIL = 1.7
const impulse = () => {
  const n = BED_RATE * TAIL, rnd = seeded(23), each = Math.exp(-1 / (0.36 * BED_RATE))
  const b = new AudioBuffer({ length: n, sampleRate: BED_RATE, numberOfChannels: 2 })
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    let low = 0, fall = 1
    for (let i = 0; i < n; i++) {
      low += ((rnd() * 2 - 1) - low) * (0.08 + 0.5 * fall)
      d[i] = low * fall * Math.min(1, i / (0.012 * BED_RATE), (n - i) / (0.1 * BED_RATE))
      fall *= each
    }
  }
  return b
}
let hall: AudioBuffer | null = null
/** 把殘響也先算好，執行時才不用跑卷積（那是最吃 CPU 的節點） */
export function soak(dry: AudioBuffer, wet: number) {
  hall ??= impulse()
  const c = new OfflineAudioContext(2, Math.ceil((dry.duration + TAIL) * BED_RATE), BED_RATE)
  const src = new AudioBufferSourceNode(c, { buffer: dry })
  src.connect(new ConvolverNode(c, { buffer: hall })).connect(new GainNode(c, { gain: wet })).connect(c.destination)
  src.start()
  return c.startRendering()
}

/** 混音台。離線量測時也能用同一條線路 */
export function createMixer(c: BaseAudioContext) {
  const gain = (to: AudioNode, value = 1) => { const g = new GainNode(c, { gain: value }); g.connect(to); return g }
  /** 開關用的淡入淡出 */
  const power = gain(c.destination, 0)
  // 限幅器會自動補 3.4 dB，這裡扣回來
  const trim = gain(power, db(-3.42))
  const limiter = new DynamicsCompressorNode(c, { threshold: -6, knee: 0, ratio: 20, attack: 0.002, release: 0.18 })
  limiter.connect(trim)
  const soft = new BiquadFilterNode(c, { type: 'highshelf', frequency: 4500, gain: -3 })
  soft.connect(limiter)
  // 使用者的音量放在限幅器前面，開到最大也不會破音
  const master = gain(soft)
  /** 居民說話時，自然和音樂退後一點 */
  const duck = gain(master)
  const music = gain(duck), nature = gain(duck), effects = gain(master)
  // 進到室內，外面的聲音會變悶
  const wall = new BiquadFilterNode(c, { type: 'lowpass', frequency: 12000, Q: -3 })
  wall.connect(nature)
  /** 每一路各有乾聲和殘響入口；殘響多少看所在的空間 */
  return {
    power, master, music, nature, effects, duck, wall, inside: nature,
    buses: {
      music: { dry: music, room: gain(music, 0.3) },
      nature: { dry: wall, room: gain(wall, 0.3) },
      effects: { dry: effects, room: gain(effects, 0.3) },
    },
  }
}
type Bus = 'music' | 'nature' | 'effects'
const BUSES: Bus[] = ['music', 'nature', 'effects']
/** 音量桿換成增益：預設值剛好是調好的音量，其餘照耳朵的感覺變化 */
const taper = (v: number, at: number) => (clamp(v) / at) ** 1.7

// 旋律：四小節一循環（F、Dm、Bb、C），右手是五聲音階的短句
const CHORDS = [[41, 60], [50, 57], [46, 58], [48, 55]]
/** [音階第幾音, 第幾拍] 交錯排列 */
const TUNES = [
  [2, 1, 3, 2, 4, 3, 3, 4.5],
  [5, 1, 4, 2, 3, 2.5, 2, 4],
  [4, 1, 3, 1.5, 4, 2, 6, 3.5],
  [3, 1, 2, 2, 1, 3],
  [0, 1, 2, 2, 3, 3, 5, 4.5],
  [4, 1.5, 5, 2, 4, 3],
  [2, 1, 1, 2, 2, 2.5, 4, 4],
  [1, 1, 2, 2, 3, 4],
]
const BIRDS = Object.keys(birds)

export function createSound() {
  let enabled = false
  const volume: Record<'master' | Bus, number> = { master: defaults.master, music: defaults.music, nature: defaults.nature, effects: defaults.effects }

  let ctx: AudioContext | null = null
  let mix: ReturnType<typeof createMixer> | null = null
  let gone = false
  let sleeper = 0

  // 音檔庫：一次算一個，急用的插隊
  type Clip = { dry: AudioBuffer; wet?: AudioBuffer }
  const ready = new Map<string, Clip>()
  const queue: string[] = []
  let baking = ''
  const need = (name: string, now = false) => {
    if (ready.has(name) || baking === name) return
    const at = queue.indexOf(name)
    if (at === 0 || (at > 0 && !now)) return
    if (at > 0) queue.splice(at, 1)
    if (now) queue.unshift(name)
    else queue.push(name)
    if (!baking) void work()
  }
  /** 剛開聲音就點東西：音檔算好後若還來得及就補播 */
  let wish: Shot | '' = '', wishAt = 0
  const granted = (name: string) => {
    if (wish !== name || performance.now() - wishAt > 700) return
    wish = ''
    sound.play(name as Shot)
  }
  // 每算完一段就讓畫面先喘口氣
  const breathe = () => new Promise((r) => setTimeout(r, 16))
  const work = async () => {
    baking = '…'
    await breathe()
    while (queue.length && ctx && !gone) {
      const name = baking = queue.shift()!, { wet } = recipes[name]
      try {
        const dry = await bake(name, ctx.sampleRate)
        ready.set(name, { dry, wet: wet ? await soak(dry, wet) : undefined })
        granted(name)
      } catch { /* 算不出來就少一個聲音 */ }
      await breathe()
    }
    baking = ''
  }

  /** 真的貓叫。none 還沒載、wait 載入中、fail 載不到就用合成的 */
  const cat: Record<Take, { state: 'none' | 'wait' | 'done' | 'fail'; clips: AudioBuffer[]; last: number }> = {
    meow: { state: 'none', clips: [], last: -1 },
    purr: { state: 'none', clips: [], last: -1 },
  }
  const fetchTake = async (name: Take) => {
    const c = ctx, t = cat[name]
    if (!c || t.state !== 'none') return
    t.state = 'wait'
    const got = await Promise.allSettled(takes[name].files.map(async (file) => {
      const res = await fetch(`${import.meta.env.BASE_URL}audio/${file}`)
      if (!res.ok) throw new Error(String(res.status))
      return c.decodeAudioData(await res.arrayBuffer())
    }))
    t.clips = got.flatMap((g) => (g.status === 'fulfilled' ? [g.value] : []))
    t.state = t.clips.length ? 'done' : 'fail'
    granted(name)
  }

  type Bed = { name: string; gain: GainNode; src: AudioBufferSourceNode | null; to: number; since: number }
  const rack: Record<string, Bed> = {}

  const awake = () => enabled && !gone && !document.hidden

  const applyVolume = (tau: number) => {
    if (!ctx || !mix) return
    for (const k of ['master', ...BUSES] as const) mix[k].gain.setTargetAtTime(taper(volume[k], defaults[k]), ctx.currentTime, tau)
  }

  /** 依照開關與分頁狀態，喚醒或休眠 */
  const sync = (gesture = false) => {
    clearTimeout(sleeper)
    if (awake()) {
      if (!ctx) {
        // 還沒有任何點擊或按鍵之前不建立，瀏覽器也不准出聲
        if (!gesture && !navigator.userActivation?.hasBeenActive) return
        ctx = new AudioContext({ latencyHint: 'playback' })
        mix = createMixer(ctx)
        for (const k of ['master', ...BUSES] as const) mix[k].gain.value = taper(volume[k], defaults[k])
        for (const name in beds) {
          const gain = new GainNode(ctx, { gain: 0 })
          gain.connect(name === 'fire' || name === 'gears' || name === 'hall' ? mix.inside : mix.wall)
          rack[name] = { name, gain, src: null, to: 0, since: 0 }
        }
        for (const name in recipes) if (!recipes[name].loop && !(name in takes)) need(name)
      }
      void ctx.resume().catch(() => {})
      const g = mix!.power.gain
      g.cancelScheduledValues(ctx.currentTime)
      g.setTargetAtTime(1, ctx.currentTime, 0.35)
    } else if (ctx && ctx.state !== 'closed') {
      const c = ctx, g = mix!.power.gain
      g.cancelScheduledValues(c.currentTime)
      g.setTargetAtTime(0, c.currentTime, 0.05)
      sleeper = window.setTimeout(() => { if (!awake() && c.state === 'running') void c.suspend() }, 350)
    }
  }
  // 記得「開」的訪客，下次來要等第一次點擊或按鍵才能出聲（瀏覽器規定）
  const touch = () => { if (awake() && ctx?.state !== 'running') sync(true) }
  const seen = () => { if (ctx) sync() }
  addEventListener('pointerup', touch)
  addEventListener('keydown', touch)
  document.addEventListener('visibilitychange', seen)

  let voices = 0
  const last: Record<string, number> = {}
  type Play = { when?: number; rate?: number; gain?: number; pan?: number; offset?: number; dur?: number; to?: AudioNode }
  /** 播一段音檔，乾聲和殘響一起走 */
  const start = (clip: Clip, bus: Bus, loose: number, o: Play) => {
    const { dry, room } = mix!.buses[bus]
    const rate = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * loose)
    const send = (buffer: AudioBuffer, to: AudioNode, pan?: number) => {
      const src = new AudioBufferSourceNode(ctx!, { buffer, playbackRate: rate })
      const gain = new GainNode(ctx!, { gain: o.gain ?? 1 })
      src.connect(gain)
      let end: AudioNode = gain
      if (pan) end = gain.connect(new StereoPannerNode(ctx!, { pan }))
      end.connect(to)
      voices++
      src.onended = () => { voices--; end.disconnect() }
      src.start(o.when ?? 0, o.offset ?? 0, o.dur)
    }
    send(clip.dry, o.to ?? dry, o.pan)
    if (clip.wet) send(clip.wet, room)
  }
  const fire = (name: string, bus: Bus, o: Play = {}) => {
    if (!ctx || !mix || ctx.state !== 'running') return false
    const clip = ready.get(name)
    if (!clip) { need(name, true); return false }
    if (voices < 48) start(clip, bus, recipes[name].loose ?? 0, o)
    return true
  }

  const level = (b: Bed, v: number, now: number) => {
    if (v < 0.004 || volume.nature === 0 || volume.master === 0) v = 0
    if (v > 0 && !b.src) {
      const clip = ready.get(b.name)
      if (!clip) return need(b.name, true)
      b.src = new AudioBufferSourceNode(ctx!, { buffer: clip.dry, loop: true })
      b.src.connect(b.gain)
      b.src.start(0, Math.random() * clip.dry.duration)
    }
    if (v !== b.to && (v === 0 || Math.abs(v - b.to) > 0.004)) {
      b.to = v
      b.since = now
      b.gain.gain.setTargetAtTime(v, now, 0.55)
    }
    // 完全淡出後就停掉，不留著空轉
    if (v === 0 && b.src && now - b.since > 5) { b.src.stop(); b.src.disconnect(); b.src = null }
  }

  let wallTo = 0, roomTo = 0, musicTo = 1
  let tick = 0, nextBird = 0, nextTune = 0, bar = 0, side = 0

  /** 排一句旋律，回傳這句多長 */
  const sing = (at: number, night: number, quiet: number) => {
    const late = night > 0.5
    const beat = late ? 0.98 : 0.66
    const chord = CHORDS[bar % 4], tune = TUNES[Math.floor(Math.random() * TUNES.length)]
    const kalimba = !late && Math.random() < 0.6
    const note = (midi: number, when: number, gain: number, key: 'low' | 'high' | 'kalimba') => {
      const base = key === 'low' ? 55 : key === 'high' ? 67 : 72
      fire(key, 'music', { when: when + Math.random() * 0.02, rate: 2 ** ((midi - base) / 12), gain: quiet * gain * (0.85 + Math.random() * 0.2), pan: (midi - 62) / 60 })
    }
    note(chord[0], at, late ? 0.6 : 0.5, 'low')
    note(chord[1], at + beat * 0.5, 0.32, 'low')
    for (let i = 0; i < tune.length; i += 2) {
      // 夜裡音更少、更低
      if (late && i > 0 && Math.random() < 0.35) continue
      const midi = pitch(tune[i]) - (late ? 12 : 0)
      note(midi, at + tune[i + 1] * beat, late ? 0.62 : 0.72, kalimba ? 'kalimba' : midi < 61 ? 'low' : 'high')
    }
    bar++
    return beat * 6
  }

  // 說話
  let line: GainNode | null = null
  let nextWord = 0

  const sound = {
    get enabled() { return enabled },

    /** 設定選單改了就呼叫，音量都是 0..1 */
    set(v: Volumes) {
      if (gone) return
      volume.master = v.master
      volume.music = v.music
      volume.nature = v.nature
      volume.effects = v.effects
      applyVolume(0.04)
      if (v.on !== enabled) sound.toggle(v.on)
    },

    toggle(on = !enabled) {
      if (gone) return
      enabled = on
      sync()
    },

    /** 走近貓的時候呼叫，先把真的貓叫載好；重複呼叫沒關係 */
    nearCat() {
      if (!ctx || !enabled || cat.meow.state !== 'none') return
      void fetchTake('meow')
      void fetchTake('purr')
    },

    /** 每幀呼叫都可以，實際上每 0.1 秒才調整一次 */
    scene(s: SceneSound) {
      if (!ctx || !mix || ctx.state !== 'running') return
      const now = ctx.currentTime
      if (now - tick < 0.1) return
      tick = now
      const { room } = s
      const night = clamp(s.night), rain = clamp(s.rain), h = clamp(s.height)
      const sea = s.mode === 'sail' ? Math.max(0.75, s.seaNear) : clamp(s.seaNear)
      const near = 1 - ease(0.05, 0.6, h) // 離地面多近
      const leak = room ? 0.42 : 1 // 隔著牆還聽得到多少

      level(rack.waves, sea * near * leak * (room && room !== 'home' ? 0.4 : 1), now)
      level(rack.wind, (0.26 + 0.74 * ease(0, 0.45, h) - 0.78 * ease(0.55, 1, h) + (s.mode === 'landing' || s.mode === 'leaving' ? 0.15 : 0)) * leak, now)
      level(rack.rain, ease(0.15, 1, rain) * near * (room ? 0.6 : 1), now)
      level(rack.patter, ease(0, 0.4, rain) * near * (room ? 0.6 : 1), now)
      level(rack.crickets, ease(0.45, 0.9, night) * near * (1 - 0.9 * ease(0, 0.5, rain)) * (1 - 0.45 * sea) * (room ? 0.3 : 1), now)
      level(rack.fire, room === 'blog' ? 1 : 0, now)
      level(rack.gears, room === 'about' ? 1 : 0, now)
      level(rack.hall, room === 'project' ? 1 : room === 'home' ? 0.35 : 0.5 * ease(0.6, 1, h), now)

      const wall = room ? 480 : 12000 - 9000 * ease(0, 0.6, h)
      if (Math.abs(wall - wallTo) > 40) mix.wall.frequency.setTargetAtTime(wallTo = wall, now, 0.18)
      const echo = room === 'project' ? 0.75 : room === 'home' ? 0.5 : room === 'about' ? 0.25 : room === 'blog' ? 0.14 : 0.26 + 0.34 * ease(0.4, 1, h)
      if (Math.abs(echo - roomTo) > 0.01) {
        roomTo = echo
        for (let i = 0; i < BUSES.length; i++) mix.buses[BUSES[i]].room.gain.setTargetAtTime(echo, now, 0.4)
      }
      musicTo = (room ? 0.8 : 1) * (1 - 0.25 * rain)

      if (now > nextBird) {
        const lively = (1 - ease(0.2, 0.6, night)) * near * (1 - ease(0.1, 0.4, rain)) * (room || !volume.nature ? 0 : 1)
        if (nextBird && Math.random() < lively) {
          const name = BIRDS[Math.floor(Math.random() * BIRDS.length)], pan = Math.random() * 1.6 - 0.8, far = 0.45 + Math.random() * 0.55
          fire(name, 'nature', { pan, gain: far })
          // 偶爾遠處有另一隻回應
          if (Math.random() < 0.35) fire(name, 'nature', { when: now + 1.3 + Math.random(), pan: -pan, gain: far * 0.45, rate: 0.95 })
        }
        nextBird = now + 3.5 + Math.random() * 7
      }
      if (now > nextTune) {
        if (!nextTune) nextTune = now + 3
        else if (!volume.music) nextTune = now + 2
        else nextTune = now + sing(now + 0.1, night, musicTo) + (night > 0.5 ? 12 + Math.random() * 12 : 6 + Math.random() * 8)
      }
    },

    step(kind: Ground) {
      if (!ctx || !volume.effects || ctx.currentTime - (last.step ?? -1) < 0.12) return
      last.step = ctx.currentTime
      side = 1 - side
      fire(`step-${kind}`, 'effects', { offset: Math.floor(Math.random() * 3) * STRIDE, dur: STRIDE - 0.02, gain: 0.75 + Math.random() * 0.25, pan: side ? 0.12 : -0.12 })
    },

    play(name: Shot) {
      if (!ctx || !mix || ctx.state !== 'running' || !volume.effects || ctx.currentTime - (last[name] ?? -1) < 0.15) return
      const later = () => { wish = name; wishAt = performance.now() }
      if (name === 'meow' || name === 'purr') {
        const t = cat[name]
        if (t.state === 'none') void fetchTake(name)
        if (t.state === 'wait') return later()
        if (t.state === 'done') {
          // 不連續播同一段
          let i = Math.floor(Math.random() * t.clips.length)
          if (i === t.last) i = (i + 1) % t.clips.length
          t.last = i
          last[name] = ctx.currentTime
          return start({ dry: t.clips[i] }, 'effects', takes[name].loose, { gain: db(takes[name].level + 1) })
        }
      }
      if (fire(name, 'effects')) last[name] = ctx.currentTime
      else later()
    },

    /**
     * 居民說話。兩種用法都可以：
     * 一句開始時傳整句字數（一個字約 0.05 秒），或每顯示一個字就傳 1。
     * 換句會自動蓋掉前一句；傳 0 代表立刻停。
     */
    voice(id: string, letters: number) {
      if (!ctx || !mix || ctx.state !== 'running') return
      const now = ctx.currentTime
      if (letters !== 1 && line) {
        const old = line
        old.gain.setTargetAtTime(0, now, 0.02)
        setTimeout(() => old.disconnect(), 300)
        line = null
        nextWord = now
      }
      const g = mix.duck.gain
      if (letters < 1 || !volume.effects) {
        g.cancelScheduledValues(now)
        g.setTargetAtTime(1, now, 0.5)
        return
      }
      if (letters === 1 && now < nextWord) return
      // 不認識的居民，用 id 挑一個嗓音
      const ids = Object.keys(speakers)
      let hash = 0
      for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
      const who = speakers[id] ? id : ids[hash % ids.length]
      const s = speakers[who]
      if (!line) { line = new GainNode(ctx); line.connect(mix.effects) }
      const count = letters === 1 ? 1 : Math.min(24, Math.ceil(letters * 0.05 / s.gap))
      let at = Math.max(now + 0.01, letters === 1 ? 0 : nextWord)
      let degree = Math.floor(Math.random() * 3)
      for (let i = 0; i < count; i++) {
        const ending = count > 3 && i === count - 1
        degree = ending ? 0 : Math.min(4, Math.max(-1, degree + Math.floor(Math.random() * 3) - 1))
        // 偶爾停頓，像在換氣
        if (ending || count === 1 || Math.random() > 0.14)
          fire(`voice-${who}`, 'effects', { to: line, when: at, rate: 2 ** ((pitch(s.degree + degree) - pitch(s.degree)) / 12), offset: Math.floor(Math.random() * 3) * VOWEL, dur: VOWEL - 0.01, gain: 0.7 + Math.random() * 0.3 })
        at += s.gap * (0.92 + Math.random() * 0.16)
      }
      nextWord = at
      g.cancelScheduledValues(now)
      g.setTargetAtTime(0.55, now, 0.1)
      g.setTargetAtTime(1, at + 0.35, 0.6)
    },

    dispose() {
      gone = true
      clearTimeout(sleeper)
      removeEventListener('pointerup', touch)
      removeEventListener('keydown', touch)
      document.removeEventListener('visibilitychange', seen)
      queue.length = 0
      ready.clear()
      if (ctx && ctx.state !== 'closed') void ctx.close()
      ctx = null
      mix = null
    },
  }
  return sound
}
export type Sound = ReturnType<typeof createSound>
