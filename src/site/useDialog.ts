import { useEffect, type RefObject } from 'react'

/** 全螢幕專案頁的共同行為：鎖住背景捲動、移動焦點、Esc 關閉、關閉後焦點回到原處 */
export function useDialog(el: RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    document.documentElement.style.overflow = 'hidden'
    el.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    addEventListener('keydown', onKey)
    return () => {
      document.documentElement.style.overflow = ''
      removeEventListener('keydown', onKey)
      prev?.focus({ preventScroll: true })
    }
  }, [])
}
