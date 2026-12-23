import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { getSettings, resetSettings, setSettings, useSettings, type KeyName, type Quality, type Settings as Values } from '../settings'
import { keyLabel, reserved } from './keys'
import { useSheet } from './sheet'
import type { WeatherKind } from '../weather'

export type SettingsProps = {
  onClose: () => void
  /** 台北現在的時間（午夜起算的分鐘）與時段 */
  minutes: number
  label: string
  /** 沒有 3D 的時候沒有天空可以調，這一段就不出現 */
  sky: boolean
  /** 撥過時間或選過天氣，才需要「回到現在」 */
  shifted: boolean
  /** 撥動時間；null 是回到現在 */
  onTime: (minutes: number | null) => void
  onWeather: (kind: WeatherKind) => void
}

type Num = 'master' | 'music' | 'nature' | 'effects' | 'turnSpeed'
type Bool = { [K in keyof Values]: Values[K] extends boolean ? K : never }[keyof Values]

const volumes: [Num, string][] = [['master', '總音量'], ['music', '音樂'], ['nature', '環境'], ['effects', '音效']]
const qualities: [Quality, string, string][] = [
  ['auto', '自動', '依裝置的速度自動調整。'],
  ['low', '省電', '畫面簡單一點，跑得最順。'],
  ['medium', '標準', '畫面和速度取中間。'],
  ['high', '最高', '畫面最細緻，需要比較好的顯示卡。'],
]
const actions: [KeyName, string][] = [
  ['forward', '往前'], ['back', '往後'], ['left', '往左'], ['right', '往右'], ['run', '跑步'], ['act', '互動'], ['map', '地圖'], ['menu', '選單'],
]
const nameOf = (k: KeyName) => actions.find(([x]) => x === k)![1]

/** 選單：和島上地圖同一張摺疊的紙，一摺一類設定。改了直接寫進 settings.ts */
export function Settings({ onClose, sky, shifted, minutes, label, onTime, onWeather }: SettingsProps) {
  const { ref, close, dropping } = useSheet<HTMLElement>(onClose)
  const s = useSettings()
  const title = useId()
  const [note, setNote] = useState('')
  const [touch] = useState(() => matchMedia('(pointer: coarse)').matches)
  return (
    <section
      ref={ref} className="w-ui w-map w-prefs" data-drop={dropping} role="dialog" aria-labelledby={title} tabIndex={-1}
      // 調滑桿的方向鍵不要傳到星球上；Esc 和 Tab 由 useSheet 處理
      onKeyDown={(e) => e.key !== 'Escape' && e.key !== 'Tab' && e.stopPropagation()}
    >
      <div className="w-map-paper">
        <header>
          <h2 id={title}>選單</h2>
          <p role="status">{note || '改了就生效，也會記住。'}</p>
          <button className="w-btn" onClick={close}>收起選單</button>
        </header>
        {sky && <Day shifted={shifted} minutes={minutes} label={label} onTime={onTime} onWeather={onWeather} />}
        <div className="w-prefs-folds">
          <section data-area="sound">
            <h3>聲音</h3>
            <Toggle name="sound" label="開啟聲音" />
            <fieldset disabled={!s.sound} aria-label="音量">
              {volumes.map(([name, label]) => <Slider key={name} name={name} label={label} min={0} max={1} step={0.05} show={(v) => `${Math.round(v * 100)}%`} />)}
            </fieldset>
          </section>
          <section data-area="view">
            <h3>畫面</h3>
            <fieldset className="w-seg" aria-label="畫質">
              {qualities.map(([id, label]) => (
                <label key={id}>
                  <input type="radio" name="quality" checked={s.quality === id} onChange={() => setSettings({ quality: id })} />
                  <span>{label}</span>
                </label>
              ))}
            </fieldset>
            <p className="w-seg-note" aria-live="polite">{qualities.find(([id]) => id === s.quality)![2]}</p>
            <Toggle name="shadows" label="光影" note="物件的影子" />
            <Toggle name="details" label="細節" note="水面反光、飄動的草" />
            <Toggle name="calm" label="減少動態" note="少一點晃動和轉場" />
            <Toggle name="showFps" label="顯示 FPS" />
          </section>
          <section data-area="hand">
            <h3>操作</h3>
            <Slider name="turnSpeed" label="視角速度" min={0.3} max={2} step={0.1} show={(v) => `${v.toFixed(1)} 倍`} />
            <Toggle name="invertY" label="上下反轉" />
            {!touch && <Keys />}
            <button className="w-btn w-quiet w-reset" onClick={() => { resetSettings(); setNote('已經恢復預設值。') }}>恢復預設值</button>
          </section>
        </div>
      </div>
    </section>
  )
}

function Toggle({ name, label, note }: { name: Bool; label: string; note?: string }) {
  const on = useSettings()[name]
  return (
    <button className="w-toggle" role="switch" aria-checked={on} onClick={() => setSettings({ [name]: !on })}>
      <span>{label}{note && <small>{note}</small>}</span>
      <i aria-hidden="true" />
    </button>
  )
}

function Slider({ name, label, min, max, step, show }: { name: Num; label: string; min: number; max: number; step: number; show: (v: number) => string }) {
  const v = useSettings()[name]
  return (
    <label className="w-slider">
      <span>{label}</span>
      <input
        type="range" min={min} max={max} step={step} value={v} aria-valuetext={show(v)} style={{ '--at': (v - min) / (max - min) } as CSSProperties}
        onChange={(e) => setSettings({ [name]: +e.target.value })}
      />
      <output>{show(v)}</output>
    </label>
  )
}

/** 改按鍵：點一個鍵，再按新的。重複時兩個動作對調 */
function Keys() {
  const { keys } = useSettings()
  const [wait, setWait] = useState<KeyName | null>(null)
  const [note, setNote] = useState('')
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!wait) return
    // 搶在所有人之前收下這個鍵，星球和面板都不會收到
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.repeat) return
      const { code } = e
      // 選單的預設鍵就是 Esc，只有改選單時 Esc 算一個鍵
      if (code === 'Escape' && wait !== 'menu') return done('')
      if (code.startsWith('Arrow')) return setNote('方向鍵永遠可以走路，請換別的鍵。')
      if (reserved(code)) return setNote('這個鍵留給瀏覽器用，請換別的鍵。')
      // 有些瀏覽器會在放開空白鍵時再點一次按鈕
      addEventListener('keyup', (up) => up.preventDefault(), { capture: true, once: true })
      const now = getSettings().keys
      const other = actions.find(([k]) => k !== wait && now[k] === code)?.[0]
      setSettings({ keys: { ...now, [wait]: code, ...(other && { [other]: now[wait] }) } })
      done(other ? `${keyLabel(code)} 原本是「${nameOf(other)}」，已經和「${nameOf(wait)}」對調。` : `「${nameOf(wait)}」改用 ${keyLabel(code)}。`)
    }
    const onPoint = (e: PointerEvent) => !list.current?.contains(e.target as Node) && done('')
    const done = (text: string) => { setWait(null); setNote(text) }
    addEventListener('keydown', onKey, true)
    addEventListener('pointerdown', onPoint, true)
    return () => {
      removeEventListener('keydown', onKey, true)
      removeEventListener('pointerdown', onPoint, true)
    }
  }, [wait])

  return (
    <>
      <p className="w-keys-note" role="status">{note || '點一個按鍵，再按新的鍵。方向鍵永遠可以走路。'}</p>
      <div className="w-keys" ref={list}>
        {actions.map(([k, label]) => (
          <button
            key={k} data-wait={wait === k ? '' : undefined} aria-label={wait === k ? `${label}，請按新的鍵` : `${label}，現在是 ${keyLabel(keys[k])}，更換按鍵`}
            onClick={() => { setWait(wait === k ? null : k); setNote(wait === k ? '' : k === 'menu' ? '按下「選單」的新按鍵。' : `按下「${label}」的新按鍵，或按 Esc 取消。`) }}
          >
            <span>{label}</span>
            <kbd>{wait === k ? '請按鍵' : keyLabel(keys[k])}</kbd>
          </button>
        ))}
      </div>
    </>
  )
}

const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const skies: [WeatherKind, string][] = [['clear', '晴'], ['cloudy', '多雲'], ['rain', '下雨'], ['storm', '打雷']]

/** 時間與天氣：平常照台北現在的樣子走，也可以撥到別的時刻看看 */
function Day({ shifted, minutes, label, onTime, onWeather }: Omit<SettingsProps, 'onClose' | 'sky'>) {
  return (
    <section className="w-day">
      <h3>台北 {clock(minutes)}，{label}</h3>
      <input
        type="range" min={0} max={1435} step={5} value={Math.min(1435, Math.round(minutes / 5) * 5)} aria-label="撥動時間" aria-valuetext={`${clock(minutes)}，${label}`}
        onChange={(e) => onTime(Number(e.target.value))}
      />
      <div className="w-day-row" role="group" aria-label="天氣">
        {skies.map(([kind, name]) => <button key={kind} className="w-btn w-quiet" onClick={() => onWeather(kind)}>{name}</button>)}
        <button className="w-btn" data-idle={shifted ? undefined : ''} onClick={() => onTime(null)}>回到現在</button>
      </div>
    </section>
  )
}
