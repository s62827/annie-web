// 聲音試聽台：/lab.html?part=sound
import { residents } from '../../content/residents'
import { defaults } from '../settings'
import { createSound, type Ground, type SceneSound, type Shot, type Volumes } from '../sound'
import type { Mode, RoomId } from '../types'
import type { LabPart } from './index'

const SHOTS: [Shot, string][] = [
  ['door', '開門'], ['land', '降落'], ['takeoff', '起飛'], ['splash', '魚跳'], ['thunder', '打雷'], ['lamp', '點燈塔'], ['mill', '轉風車'],
  ['dome', '開圓頂'], ['chime', '風鈴'], ['page', '翻頁'], ['pop', '小泡泡'], ['meow', '貓叫'], ['purr', '呼嚕'], ['whale', '鯨魚'], ['bell', '船鐘'],
]
const STEPS: [Ground, string][] = [['grass', '草地'], ['sand', '沙灘'], ['wood', '木板'], ['stone', '石頭']]
const ROOMS: [RoomId | '', string][] = [['', '室外'], ['home', '燈塔'], ['about', '風車'], ['project', '天文台'], ['blog', '小屋']]
const MODES: [Mode, string][] = [['walk', '走路'], ['sail', '搭船'], ['orbit', '太空'], ['landing', '降落中'], ['leaving', '離開中'], ['inside', '室內']]
const SLIDERS: ['night' | 'rain' | 'seaNear' | 'height', string][] = [['night', '夜晚'], ['rain', '雨量'], ['seaNear', '靠近海'], ['height', '高度']]

const VOLUMES: [Exclude<keyof Volumes, 'on'>, string][] = [['master', '總音量'], ['music', '音樂'], ['nature', '自然'], ['effects', '音效']]

const day: SceneSound = { mode: 'walk', room: null, night: 0, rain: 0, seaNear: 0, height: 0 }
const SCENES: [string, Partial<SceneSound>][] = [
  ['白天草地', { seaNear: 0.15 }], ['白天海邊', { seaNear: 1 }], ['夜晚草地', { night: 1, seaNear: 0.15 }], ['小雨', { rain: 0.3, seaNear: 0.3 }], ['大雨', { rain: 1, seaNear: 0.3 }],
  ['搭船', { mode: 'sail', seaNear: 1 }], ['半空中', { mode: 'landing', height: 0.45 }], ['太空', { mode: 'orbit', height: 1 }],
  ['燈塔裡', { mode: 'inside', room: 'home', seaNear: 0.7 }], ['風車裡', { mode: 'inside', room: 'about' }], ['天文台裡', { mode: 'inside', room: 'project', night: 1 }], ['小屋裡下雨', { mode: 'inside', room: 'blog', night: 1, rain: 0.8 }],
]

const css = `
.so{position:fixed;inset:0;overflow:auto;display:grid;place-items:start center;padding:32px 16px;box-sizing:border-box;font:15px/1.6 system-ui,'Noto Sans TC',sans-serif;color:#33302e}
.so main{width:min(720px,100%);background:#fff8efee;border-radius:20px;padding:24px 28px;box-sizing:border-box}
.so h1{font-size:20px;margin:0 0 4px}.so h2{font-size:14px;margin:22px 0 8px;color:#2b5876}.so p{margin:0 0 14px;color:#6b625b}
.so .row{display:flex;flex-wrap:wrap;gap:8px}
.so button,.so select{font:inherit;color:inherit;background:#fff;border:1px solid #d9cdbf;border-radius:999px;padding:6px 14px;cursor:pointer}
.so button:hover{background:#fdebd6}.so button:active{transform:translateY(1px)}.so :focus-visible{outline:2px solid #2b5876;outline-offset:2px}
.so .power[aria-pressed=true]{background:#2b5876;border-color:#2b5876;color:#fff8ef}
.so label{display:grid;grid-template-columns:72px 1fr 44px;gap:12px;align-items:center;padding:4px 0}.so input{accent-color:#2b5876;width:100%}
.so output{text-align:right;font-variant-numeric:tabular-nums}`

const part: LabPart = ({ host, controls }) => {
  controls.enabled = false
  const sound = createSound()
  const now: SceneSound = { ...day }
  const vol: Volumes = { on: false, master: defaults.master, music: defaults.music, nature: defaults.nature, effects: defaults.effects }

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, to: HTMLElement, text = '', cls = '') => {
    const el = document.createElement(tag)
    if (text) el.textContent = text
    if (cls) el.className = cls
    to.append(el)
    return el
  }
  make('style', host, css)
  const box = make('main', make('div', host, '', 'so'))
  const row = (title: string) => { make('h2', box, title); return make('div', box, '', 'row') }
  const button = (to: HTMLElement, text: string, run: () => void) => { const b = make('button', to, text); b.type = 'button'; b.onclick = run; return b }

  make('h1', box, '聲音試聽台')
  make('p', box, '先開聲音，再換場景。旋律和鳥叫間隔很長，請多等幾秒。')
  const power = button(make('div', box, '', 'row'), '', () => { vol.on = !vol.on; sound.set(vol); show() })
  power.classList.add('power')

  const scenes = row('場景')
  for (const [text, s] of SCENES) button(scenes, text, () => { Object.assign(now, day, s); show() })

  make('h2', box, '細調')
  const picks = make('div', box, '', 'row')
  const pick = <T extends string>(items: [T, string][], name: string, set: (v: T) => void) => {
    const el = make('select', picks)
    el.ariaLabel = name
    for (const [v, text] of items) make('option', el, text).value = v
    el.onchange = () => set(el.value as T)
    return el
  }
  const mode = pick(MODES, '模式', (v) => { now.mode = v })
  const room = pick(ROOMS, '房間', (v) => { now.room = v || null })
  /** 一條滑桿，回傳「把畫面更新成目前的值」 */
  const dial = <K extends string>(on: Record<K, number>, key: K, text: string, done?: () => void) => {
    const label = make('label', box, text), input = make('input', label), value = make('output', label)
    Object.assign(input, { type: 'range', min: '0', max: '1', step: '0.01' })
    const paint = () => { input.value = String(on[key]); value.value = on[key].toFixed(2) }
    input.oninput = () => { on[key] = +input.value as Record<K, number>[K]; paint(); done?.() }
    return paint
  }
  const dials = SLIDERS.map(([key, text]) => dial(now, key, text))
  make('h2', box, '音量')
  dials.push(...VOLUMES.map(([key, text]) => dial(vol, key, text, () => sound.set(vol))))

  const shots = row('單次音效')
  for (const [name, text] of SHOTS) button(shots, text, () => sound.play(name))

  // 一次走六步，節奏和實際走路接近
  const steps = row('腳步')
  for (const [kind, text] of STEPS) button(steps, text, () => { for (let i = 0; i < 6; i++) setTimeout(() => sound.step(kind), i * 380) })

  const talks = row('居民說話')
  for (const r of residents) button(talks, r.name, () => sound.voice(r.id, r.hello.length))
  button(talks, '停', () => sound.voice('', 0))

  const show = () => {
    power.textContent = vol.on ? '聲音：開' : '聲音：關'
    power.setAttribute('aria-pressed', String(vol.on))
    mode.value = now.mode
    room.value = now.room ?? ''
    dials.forEach((d) => d())
  }
  show()
  return () => sound.scene(now)
}
export default part
