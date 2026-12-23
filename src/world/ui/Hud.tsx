import { useEffect, useState, type PointerEvent as Press } from 'react'
import { useSettings } from '../settings'
import type { Mode } from '../types'
import { keyLabel } from './keys'

export type HudProps = {
  mode: Mode
  touch: boolean
  /** 走近可以互動的東西時出現；互動鍵由外層處理，這裡只負責按鈕 */
  prompt: { label: string } | null
  onAct: () => void
  onLeave: () => void
  onGuide: () => void
  /** 有給才會出現「選單」按鈕 */
  onMenu?: () => void
  /** 對話或面板打開時，讓操作列退場 */
  muted?: boolean
  /** 預設「回到太空」；開船靠岸時自動變成「上岸」 */
  leaveLabel?: string
}

const KEY = 'annie-walked'
const walked = () => { try { return !!localStorage.getItem(KEY) } catch { return false } }
const remember = () => { try { localStorage.setItem(KEY, '1') } catch { /* 無痕模式下不記也沒關係 */ } }

/** 一手按著搖桿時，瀏覽器不會替第二根手指送出 click，要自己接 */
const tap = (run: () => void) => ({
  onClick: run,
  onPointerUp: (e: Press<HTMLButtonElement>) => {
    if (!e.isPrimary && e.currentTarget.contains(document.elementFromPoint(e.clientX, e.clientY))) run()
  },
})

export function Hud({ mode, touch, prompt, onAct, onLeave, onGuide, onMenu, muted = false, leaveLabel }: HudProps) {
  const on = mode === 'walk' || mode === 'sail' || mode === 'inside' || mode === 'tower'
  const { forward, left, back, right, act } = useSettings().keys
  const moves = [forward, left, back, right]
  const [first] = useState(() => !walked())
  const [moved, setMoved] = useState(false)

  // 第一次移動之後，操作說明就退場，下次來也不再出現
  useEffect(() => {
    if (!on || muted || !first || moved) return
    const go = () => { remember(); setMoved(true) }
    const onKey = (e: KeyboardEvent) => (e.code.startsWith('Arrow') || moves.includes(e.code)) && go()
    const onPoint = (e: PointerEvent) => !(e.target as Element).closest('.w-hud') && go()
    addEventListener('keydown', onKey)
    addEventListener('pointerdown', onPoint)
    return () => {
      removeEventListener('keydown', onKey)
      removeEventListener('pointerdown', onPoint)
    }
  }, [on, muted, first, moved, moves.join()])

  if (!on) return null
  // 四個方向都是單一字母時才寫得進一句話，例如 WASD
  const letters = moves.every((k) => k.startsWith('Key')) ? moves.map(keyLabel).join('') : ''
  return (
    <div
      className="w-ui w-hud" role="group" aria-label="星球上的操作"
      data-touch={touch ? '' : undefined} data-muted={muted ? '' : undefined} inert={muted}
      // 滑鼠點過的按鈕不留焦點，之後按空白鍵才不會誤觸
      onMouseDown={(e) => e.preventDefault()}
    >
      <button className="w-btn w-paper w-hud-leave" {...tap(onLeave)}>{leaveLabel ?? '回到太空'}</button>
      <div className="w-hud-tools">
        <button className="w-btn w-paper" {...tap(onGuide)}>島上地圖</button>
        {onMenu && <button className="w-btn w-paper" {...tap(onMenu)}>選單</button>}
      </div>
      {first && (
        <p className="w-hud-hint" data-gone={moved ? '' : undefined}>
          {touch ? '用左下角的搖桿走路，點哪裡就走去哪裡' : <><Arrows />方向鍵{letters && `或 ${letters} `}走路，點哪裡就走去哪裡</>}
        </p>
      )}
      <div className="w-hud-prompt" aria-live="polite">
        {prompt && (
          <button key={prompt.label} className="w-btn w-paper" {...tap(onAct)}>
            {prompt.label}
            {!touch && <kbd className="w-key">{keyLabel(act)}</kbd>}
          </button>
        )}
      </div>
    </div>
  )
}

/** 給沒玩過遊戲的人看的方向鍵 */
function Arrows() {
  return (
    <svg className="w-hud-keys" viewBox="0 0 58 38" aria-hidden="true">
      <path d="M24 0h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H24a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4ZM4 20h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4V24a4 4 0 0 1 4-4ZM24 20h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H24a4 4 0 0 1-4-4V24a4 4 0 0 1 4-4ZM44 20h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H44a4 4 0 0 1-4-4V24a4 4 0 0 1 4-4Z" fill="#fffaf4" />
      <path d="m29 5.5 4 6H25ZM29 32.5l4-6H25ZM5.5 29l6-4V33ZM52.5 29l-6-4V33Z" fill="#17405a" />
    </svg>
  )
}
