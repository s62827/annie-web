import { useEffect, useRef, useState } from 'react'
import { getSettings, onSettings } from '../settings'

/** 系統或選單要求減少動態效果 */
export const still = () => getSettings().calm || matchMedia('(prefers-reduced-motion: reduce)').matches

// ui.css 靠這個屬性關掉動畫
const calm = () => document.documentElement.toggleAttribute('data-calm', getSettings().calm)
calm()
onSettings(calm)

/** 收起動畫的時間，和 ui.css 的 w-drop 一致 */
const DROP = 220

/**
 * 紙張面板的共同行為：焦點移入並圈住、Esc、收起動畫、關閉後焦點回到原處。
 * 上面若還開著別的視窗（焦點在別處），按鍵一律不處理。
 */
export function useSheet<T extends HTMLElement>(onClose: () => void, onEsc?: () => void) {
  const ref = useRef<T>(null)
  const [leaving, setLeaving] = useState(false)
  const timer = useRef(0)
  // 第一次繪製時就記下來，之後開啟它的按鈕會被 inert 擋住
  const before = useRef(document.activeElement as HTMLElement | null)

  const close = () => {
    if (timer.current) return
    if (still()) return onClose()
    setLeaving(true)
    timer.current = window.setTimeout(onClose, DROP)
  }
  const mine = () => document.activeElement === document.body || !!ref.current?.contains(document.activeElement)

  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
    return () => {
      clearTimeout(timer.current)
      timer.current = 0
      before.current?.focus({ preventScroll: true })
    }
  }, [])

  // 每次重繪都換成最新的處理函式
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!mine()) return
      if (e.key === 'Escape') return onEsc ? onEsc() : close()
      if (e.key !== 'Tab') return
      const all = [...ref.current!.querySelectorAll<HTMLElement>('button, a[href], input:enabled')]
      if (!all.length) return
      const i = all.indexOf(document.activeElement as HTMLElement)
      const edge = e.shiftKey ? i <= 0 : i === all.length - 1
      if (i >= 0 && !edge) return
      e.preventDefault()
      all[e.shiftKey ? all.length - 1 : 0].focus()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  return { ref, close, mine, dropping: leaving ? '' : undefined }
}
