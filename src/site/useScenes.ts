import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { reducedMotion } from './query'

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * 捲動換場。每一幕固定在畫面上，只有透明度改變，文字不會滑過選單。
 * 內容比畫面高的時候（手機、小視窗），才在停留期間往上移，讓人讀完。
 */
export function useScenes(count: number, onStage: (stage: number) => void) {
  const scenes = useRef<(HTMLElement | null)[]>([])
  const track = useRef<HTMLDivElement>(null)
  const starts = useRef<number[]>([])
  const extra = useRef<number[]>([])
  const [active, setActive] = useState(0)
  const report = useRef(onStage)
  report.current = onStage

  const apply = useCallback(() => {
    const gap = innerHeight * 1.35
    const y = scrollY
    let i = 0
    while (i < count - 1 && y >= starts.current[i + 1]) i++
    const past = y - starts.current[i]
    const read = extra.current[i]
    // 先讀完多出來的內容，剩下的捲動才拿來換場
    const f = i === count - 1 ? 0 : Math.min(1, Math.max(0, past - read) / gap)
    report.current(i + smooth(0.16, 0.84, f))
    setActive(f > 0.5 ? i + 1 : i)
    scenes.current.forEach((el, k) => {
      if (!el) return
      const o = k === i ? 1 - smooth(0.12, 0.4, f) : k === i + 1 ? smooth(0.6, 0.88, f) : 0
      el.style.opacity = String(o)
      el.style.visibility = o > 0.01 ? 'visible' : 'hidden'
      const move = k === i ? Math.min(past, read) : k < i ? extra.current[k] : 0
      ;(el.firstElementChild as HTMLElement).style.transform = move ? `translateY(${-move}px)` : ''
    })
  }, [count])

  // 要在第一次畫出來之前就排好，不然會看到每一幕疊在一起
  useLayoutEffect(() => {
    const measure = () => {
      const gap = innerHeight * 1.35
      let y = 0
      scenes.current.forEach((el, k) => {
        starts.current[k] = y
        extra.current[k] = Math.max(0, (el!.firstElementChild as HTMLElement).offsetHeight - innerHeight)
        y += extra.current[k] + (k < count - 1 ? gap : 0)
      })
      track.current!.style.height = `${y + innerHeight}px`
      apply()
    }
    measure()
    const watch = new ResizeObserver(measure)
    scenes.current.forEach((el) => el && watch.observe(el.firstElementChild!))
    addEventListener('resize', measure)
    addEventListener('scroll', apply, { passive: true })
    return () => {
      watch.disconnect()
      removeEventListener('resize', measure)
      removeEventListener('scroll', apply)
    }
  }, [apply, count])

  const jump = useCallback((i: number) => {
    scrollTo({ top: starts.current[i], behavior: reducedMotion() ? 'auto' : 'smooth' })
  }, [])
  return { scenes, track, active, jump }
}
