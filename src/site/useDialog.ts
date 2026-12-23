import { useEffect, type RefObject } from 'react'

/** 全螢幕專案頁的共同行為：鎖住背景捲動、移動焦點、Esc 關閉、關閉後焦點回到原處 */
export function useDialog(el: RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    document.documentElement.style.overflow = 'hidden'
    el.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      close()
    }
    addEventListener('keydown', onKey)
    return () => {
      document.documentElement.style.overflow = ''
      removeEventListener('keydown', onKey)
      // 開啟它的標籤可能還沒顯示出來，焦點放不上去時改放到目前的選單項目
      const back = () => { prev?.focus({ preventScroll: true }); return document.activeElement === prev && prev !== document.body }
      requestAnimationFrame(() => { if (!back()) document.querySelector<HTMLElement>('.s-nav [aria-current], .w-hud-leave')?.focus({ preventScroll: true }) })
    }
  }, [])
}
