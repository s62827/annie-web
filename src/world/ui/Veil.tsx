import { useEffect, useState, type ReactNode } from 'react'
import { still } from './sheet'

export type VeilProps = { active: boolean; label: string }

const TIME = 700
/** 雲完全蓋住（或散開）要等的毫秒數，換場景的時機以此為準 */
export const veilMs = () => (still() ? 0 : TIME)

/** 穿過雲層的轉場：雲從下方湧上來蓋住畫面，再往上散開 */
export function Veil({ active, label }: VeilProps) {
  const [state, setState] = useState<'idle' | 'in' | 'out'>('idle')
  useEffect(() => {
    if (active) return setState('in')
    setState((s) => (s === 'in' ? 'out' : s))
    const t = setTimeout(() => setState((s) => (s === 'out' ? 'idle' : s)), veilMs())
    return () => clearTimeout(t)
  }, [active])
  return (
    <div className="w-ui w-veil" data-state={state}>
      <Bank className="w-veil-back" lit="#eef7f9" dim="#a9cfde" body="#d4e8ef" seed={3} />
      <Bank className="w-veil-front" lit="#ffffff" dim="#ecd8c6" body="#fffaf4" seed={8} />
      <p role="status">{active ? label : ''}</p>
    </div>
  )
}

type Tone = { lit: string; dim: string; body: string; seed: number }

function Bank({ className, ...tone }: Tone & { className: string }) {
  const [edge] = useState(() => puffs(tone))
  return (
    <div className={className} style={{ background: tone.body }} aria-hidden="true">
      <svg viewBox="0 0 1600 300">{edge}</svg>
      <svg viewBox="0 0 1600 300">{edge}</svg>
    </div>
  )
}

/** 一整排多邊形雲朵。種子固定，每次長得一樣 */
function puffs({ seed, lit, dim, body }: Tone) {
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return (seed & 0xffff) / 0xffff
  }
  for (let i = 0; i < 8; i++) random()
  const out: ReactNode[] = []
  for (let i = 0; i < 13; i++) {
    const r = 105 + random() * 95
    const cx = i * 133 + random() * 40 - 20
    const cy = 215 + random() * 50
    const ring = Array.from({ length: 9 }, (_, k) => {
      const a = ((k + random() * 0.45) / 9) * Math.PI * 2
      const far = r * (0.88 + random() * 0.16)
      return [cx + Math.cos(a) * far, cy + Math.sin(a) * far * 0.86, a] as const
    })
    // 亮點偏左上，周圍的切面依角度明暗不同
    const top = `${cx - r * 0.2} ${cy - r * 0.3}`
    ring.forEach(([x, y, a], k) => {
      const [nx, ny, b] = ring[(k + 1) % 9]
      const mid = (a + (b < a ? b + Math.PI * 2 : b)) / 2
      const light = (Math.cos(mid) * -0.5 + Math.sin(mid) * -0.86 + 1) / 2
      // 越靠下越接近底色，雲朵才會融進整片雲裡，不留接縫
      const melt = Math.min(1, Math.max(0, ((y + ny) / 2 - 150) / 110))
      out.push(<path key={`${i}-${k}`} d={`M${top}L${x} ${y} ${nx} ${ny}Z`} fill={blend(blend(dim, lit, Math.min(1, light * 1.15)), body, melt)} />)
    })
  }
  return out
}
const blend = (a: string, b: string, k: number) => `color-mix(in srgb, ${a}, ${b} ${Math.round(k * 100)}%)`
