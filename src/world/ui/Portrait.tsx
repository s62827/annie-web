import type { Look } from '../../content/residents'
import type { RoomId } from '../types'
import { shade } from './facets'

/** 居民的小肖像，顏色與帽子都來自居民資料，和星球上的模型對得起來 */
export function Portrait({ look: l }: { look: Look }) {
  return (
    <svg className="w-portrait" viewBox="0 -4 64 68" aria-hidden="true">
      <Sky />
      <path d="M12 54.4 19 47 32 44V62A30 30 0 0 1 12 54.4Z" fill={l.body} />
      <path d="M52 54.4 45 47 32 44V62A30 30 0 0 0 52 54.4Z" fill={shade(l.body, -0.28)} />
      <path d="M26 46 32 53 38 46 32 43Z" fill={l.accent} />
      <path d="M19 33 18 20 25 12H39L46 20 45 33Z" fill={l.hair} />
      <path d="M39 12 46 20 45 33 38 22Z" fill={shade(l.hair, -0.35)} />
      <path d="M22 23 28 20H36L36 41 32 44 26 41 22 34Z" fill={l.skin} />
      <path d="M36 20 42 23V34L38 41 32 44 36 36Z" fill={shade(l.skin, -0.16)} />
      <path d="M22 23 28 20H36L30 25Z" fill={shade(l.skin, 0.3)} />
      <circle cx="27.4" cy="31" r="1.7" fill="#17405a" />
      <circle cx="36.8" cy="31" r="1.7" fill="#17405a" />
      <Hat look={l} />
    </svg>
  )
}

const Sky = () => <circle cx="32" cy="32" r="30" fill="#c3e3ee" />

function Hat({ look: { hat, accent, body } }: { look: Look }) {
  const dark = '#24465c'
  switch (hat) {
    case 'captain':
      return (
        <>
          <path d="M17 17 15 8 30 3 34 17Z" fill="#fffdf9" />
          <path d="M30 3 49 8 47 17H34Z" fill="#dfe6ea" />
          <path d="M17 17H47L46 22H18Z" fill={accent} />
          <path d="M20 22H44L39 26H25Z" fill={dark} />
        </>
      )
    case 'miller':
      return (
        <>
          <path d="M17 21 13 11 24 3 34 6 32 21Z" fill={accent} />
          <path d="M34 6 47 7 50 14 47 21H32Z" fill={shade(accent, -0.18)} />
        </>
      )
    case 'star':
      return (
        <>
          <path d="M16 21 34-3 34 21Z" fill={shade(body, 0.12)} />
          <path d="M34-3 48 21H34Z" fill={shade(body, -0.35)} />
          <path d="m31 8 1.7 3.6 3.9.5-2.9 2.7.8 3.9-3.5-1.9-3.5 1.9.8-3.9-2.9-2.7 3.9-.5Z" fill={accent} />
        </>
      )
    case 'beret':
      return (
        <>
          <path d="M18 20 13 13 22 5 35 4 32 20Z" fill="#e4654f" />
          <path d="M35 4 48 8 51 15 45 20H32Z" fill="#b9432f" />
        </>
      )
    case 'helmet':
      return (
        <>
          <path d="M18 19 20 8 30 2 33 19Z" fill={accent} />
          <path d="M30 2 43 7 46 19H33Z" fill={shade(accent, -0.22)} />
          <path d="M14 19H50L47 23H17Z" fill={shade(accent, 0.35)} />
        </>
      )
    case 'lamp':
      return (
        <>
          <path d="M18 17H46V21H18Z" fill={dark} />
          <path d="M27 13H37L39 19 37 24H27L25 19Z" fill={accent} />
          <path d="M29 15H34L31 22 27 19Z" fill={shade(accent, 0.6)} />
        </>
      )
    case 'goggles':
      return (
        <>
          <path d="M18 14H46V19H18Z" fill={dark} />
          <path d="M21 12H29L31 16 29 21H21L19 16ZM35 12H43L45 16 43 21H35L33 16Z" fill="#f6c25b" />
          <path d="M22 13.500H28L22 19ZM36 13.500H42L36 19Z" fill="#fff0cf" />
        </>
      )
    default:
      return null
  }
}

/** 地圖上的四棟建築，照著星球上的模型畫 */
export function Landmark({ id }: { id: RoomId }) {
  return (
    <svg className="w-portrait" viewBox="0 -4 64 68" aria-hidden="true">
      <Sky />
      <path d="M10 52.4 24 48 36 62A30 30 0 0 1 10 52.4Z" fill="#a8cc93" />
      <path d="M24 48H42L54 52.4A30 30 0 0 1 36 62Z" fill="#7fae83" />
      <g transform="translate(6.4 6.4) scale(.8)">{marks[id]}</g>
    </svg>
  )
}

const marks: Record<RoomId, React.ReactNode> = {
  home: (
    <>
      <path d="M21 58 24 18H32V59Z" fill="#fffaf4" />
      <path d="M32 18H40L43 58 32 59Z" fill="#dfd9d6" />
      <path d="M23.2 29 24 18H40L40.8 29ZM21.6 50 22.4 39H41.600L42.4 50Z" fill="#e4654f" />
      <path d="M32 18H40L40.8 29H32ZM32 39H41.600L42.4 50H32Z" fill="#b9432f" />
      <path d="M26 9H38V18H26Z" fill="#f6c25b" />
      <path d="M24 9 32 0 40 9Z" fill="#e4654f" />
    </>
  ),
  about: (
    <>
      <path d="M20 58 24 24 32 22V59Z" fill="#fffaf4" />
      <path d="M32 22 40 24 44 58 32 59Z" fill="#ddd4cf" />
      <path d="M22 25 32 11 42 25Z" fill="#2b5876" />
      <path d="M32 11 42 25H32Z" fill="#1b4159" />
      <path d="m30 26 3-3L52 38l-4 6ZM34 26l-3-3L14 6l5-5Z" fill="#c9a37a" />
      <path d="m30 22 3 3L14 44l-5-5ZM34 26l-3-3L48 3l5 5Z" fill="#e6cda6" />
    </>
  ),
  project: (
    <>
      <path d="M12 58V34H32V60Z" fill="#f7e6c4" />
      <path d="M32 34H52V58L32 60Z" fill="#dcc29b" />
      <path d="M10 34 14 20 26 11 34 34Z" fill="#ee7257" />
      <path d="M26 11 42 13 51 24 54 34H34Z" fill="#c94a34" />
      <path d="M9 33H55V38H9Z" fill="#f0b04a" />
      <path d="m32 17 14-14 6 6-13 14Z" fill="#24465c" />
      <path d="M27 60V47H36V60Z" fill="#24465c" />
    </>
  ),
  blog: (
    <>
      <path d="M12 58V34H34V60Z" fill="#fff4e4" />
      <path d="M34 34 52 32V57L34 60Z" fill="#dccbb9" />
      <path d="M7 36 15 16H45L36 36Z" fill="#2b5876" />
      <path d="M45 16 57 34 36 36Z" fill="#1b4159" />
      <path d="M38 9H44V20H38Z" fill="#d9513b" />
      <path d="M16 59V44H24V60Z" fill="#d9513b" />
      <path d="M39 42 47 41V49L39 50Z" fill="#f6c25b" />
    </>
  ),
}
