import { useSyncExternalStore } from 'react'

/** 可以改的按鍵，值是 KeyboardEvent.code */
export type KeyName = 'forward' | 'back' | 'left' | 'right' | 'run' | 'act' | 'map' | 'menu'
export type Quality = 'auto' | 'low' | 'medium' | 'high'
export type Settings = {
  sound: boolean
  /** 音量，0 到 1 */
  master: number
  music: number
  nature: number
  effects: number
  quality: Quality
  shadows: boolean
  /** 水面反光、大氣、飄動的草等細節 */
  details: boolean
  showFps: boolean
  /** 視角轉動速度，0.3 到 2 */
  turnSpeed: number
  invertY: boolean
  calm: boolean
  keys: Record<KeyName, string>
}

export const defaults: Settings = {
  sound: false, master: 0.7, music: 0.6, nature: 0.7, effects: 0.8,
  quality: 'auto', shadows: true, details: true, showFps: false,
  turnSpeed: 1, invertY: false, calm: false,
  keys: { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', run: 'ShiftLeft', act: 'Space', map: 'KeyM', menu: 'Escape' },
}
const KEY = 'annie-settings'
const load = (): Settings => {
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    const out = { ...defaults, keys: { ...defaults.keys } }
    // 只接受型別正確的欄位，存檔壞掉也不會影響網站
    for (const k of Object.keys(defaults) as (keyof Settings)[])
      if (k !== 'keys' && typeof old[k] === typeof defaults[k]) Object.assign(out, { [k]: old[k] })
    for (const k of Object.keys(defaults.keys) as KeyName[]) if (typeof old.keys?.[k] === 'string') out.keys[k] = old.keys[k]
    return out
  } catch {
    return defaults
  }
}

let now = load()
const ears = new Set<() => void>()
export const getSettings = () => now
export function setSettings(patch: Partial<Settings>) {
  now = { ...now, ...patch }
  try { localStorage.setItem(KEY, JSON.stringify(now)) } catch { /* 無痕模式下只在這次有效 */ }
  ears.forEach((f) => f())
}
export const resetSettings = () => setSettings({ ...defaults, keys: { ...defaults.keys } })
export function onSettings(f: () => void) {
  ears.add(f)
  return () => { ears.delete(f) }
}
export const useSettings = () => useSyncExternalStore(onSettings, getSettings)
