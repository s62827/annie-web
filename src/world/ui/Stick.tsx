import { useEffect, useRef, type PointerEvent } from 'react'

export type StickProps = {
  /** x：右為正；y：上（往前走）為正。範圍 -1 到 1，放開時送出 0, 0 */
  onChange: (x: number, y: number) => void
}

/** 搖桿頭離中心最遠的距離 */
const REACH = 42
const DEAD = 0.14

/** 觸控搖桿。只認第一根手指，另一根手指可以同時點別的地方 */
export function Stick({ onChange }: StickProps) {
  const knob = useRef<HTMLSpanElement>(null)
  const finger = useRef<number | null>(null)
  const send = useRef(onChange)
  send.current = onChange

  const put = (x: number, y: number) => {
    knob.current!.style.transform = `translate(${x * REACH}px, ${y * REACH}px)`
    const far = Math.hypot(x, y)
    // 扣掉死區再重新拉滿，起步才不會突然一跳
    const k = far < DEAD ? 0 : (far - DEAD) / (1 - DEAD) / far
    send.current(x * k, y * k ? -y * k : 0)
  }
  const track = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - box.left - box.width / 2) / REACH
    const y = (e.clientY - box.top - box.height / 2) / REACH
    const over = Math.max(1, Math.hypot(x, y))
    put(x / over, y / over)
  }
  const drop = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== finger.current) return
    finger.current = null
    delete e.currentTarget.dataset.held
    put(0, 0)
  }
  // 搖桿被收走時，旅人不能繼續走
  useEffect(() => () => send.current(0, 0), [])

  return (
    <div
      className="w-ui w-stick" aria-hidden="true"
      onPointerDown={(e) => {
        if (finger.current !== null) return
        finger.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.dataset.held = ''
        track(e)
      }}
      onPointerMove={(e) => e.pointerId === finger.current && track(e)}
      onPointerUp={drop} onPointerCancel={drop} onLostPointerCapture={drop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="w-stick-base" />
      <span className="w-stick-knob" ref={knob} />
    </div>
  )
}
