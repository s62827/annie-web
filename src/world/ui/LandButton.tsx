import { useId } from 'react'

export type LandButtonProps = { onLand: () => void }

/** 首頁的邀請：旅人撐著降落傘飄在按鈕上方，游標靠近就著陸，同時星球拉近、填滿整顆按鈕 */
export function LandButton({ onLand }: LandButtonProps) {
  const note = useId()
  return (
    <div className="w-ui w-land">
      <button className="w-land-btn" onClick={onLand} aria-describedby={note}>
        <Traveller />
        <span className="w-land-face">
          <Globe />
          <span>降落到星球</span>
        </span>
      </button>
      <p id={note}>四處走走，聽居民介紹 Annie。</p>
    </div>
  )
}

// 按鈕放大後看到的是中央一條橫帶：文字底下（x 8 到 28）只用深色，兩端才放亮色
const sea = ['#1f6688', '#1a5876', '#236f92', '#1c5f80']
const wood = ['#236b52', '#2b7659', '#1f5f4b']
const band: [string, string][] = [
  ['-22,-7 -8,-12 -6,1', '#2f93ba'], ['-22,-7 -6,1 -20,8', '#267da3'], ['-6,1 -8,13 -20,8', sea[2]],
  ['-8,-12 1,-7 -6,1', '#3aa0c4'], ['1,-7 4,0 -6,1', '#2f93ba'], ['-6,1 4,0 1,7.5', '#267da3'], ['-6,1 1,7.5 -8,13', sea[0]],
  ['1,-7 11,-13 4,0', sea[2]], ['4,0 11,-13 13,1', sea[0]], ['4,0 13,1 8,12', sea[3]], ['4,0 8,12 1,7.5', sea[1]],
  ['11,-13 19,-7 13,1', wood[1]], ['19,-7 21,0 13,1', wood[0]], ['13,1 21,0 17,7.5', sea[1]], ['13,1 17,7.5 8,12', sea[3]],
  ['19,-7 28,-12 21,0', wood[2]], ['28,-12 30,1 21,0', wood[0]], ['21,0 30,1 26,13', wood[1]], ['21,0 26,13 17,7.5', wood[2]],
  ['28,-12 38,-7 30,1', '#33805c'], ['38,-7 40,0 30,1', '#4f9a74'], ['30,1 40,0 35,8', '#8cc79a'], ['30,1 35,8 26,13', '#4f9a74'],
  ['38,-7 52,-8 40,0', '#3f8a68'], ['52,-8 52,9 40,0', '#2b7659'], ['40,0 52,9 35,8', '#3f8a68'],
]
const land: [string, string][] = [
  ['-52,-9 -22,-7 -20,8 -52,12', '#2f93ba'], ['-52,-9 -40,-34 -22,-7', '#8cc79a'], ['-40,-34 -20,-30 -22,-7', '#6fb98a'],
  ['-20,-30 -6,-22 -8,-12 -22,-7', '#b7dba0'], ['-40,-34 -26,-52 -6,-50 -20,-30', '#3aa0c4'], ['-6,-50 6,-36 -6,-22 -20,-30', '#a78fb8'],
  ['-6,-50 14,-52 6,-36', '#fff8f4'], ['14,-52 26,-34 6,-36', '#dcd3e2'], ['6,-36 26,-34 12,-20 -6,-22', '#8f78a4'],
  ['-6,-22 12,-20 11,-13 1,-7 -8,-12', '#7dbb8e'], ['12,-20 26,-34 28,-12 11,-13', '#4f9a74'], ['14,-52 52,-50 52,-8 28,-12 26,-34', '#267da3'],
  ['-52,12 -20,8 -24,30 -52,40', '#267da3'], ['-20,8 1,7.5 -4,28 -24,30', '#1f6688'], ['-24,30 -4,28 -10,52 -40,52', '#5fa377'],
  ['1,7.5 17,7.5 20,30 -4,28', '#1a5876'], ['-4,28 20,30 14,52 -10,52', '#4f9a74'], ['-4,28 6,29 0,38', '#f3d79b'],
  ['17,7.5 52,9 52,52 14,52 20,30', '#174f6b'],
]

function Globe() {
  const clip = useId()
  return (
    <svg className="w-land-globe" viewBox="-50 -50 100 100" aria-hidden="true">
      <clipPath id={clip}><circle r="50" /></clipPath>
      <g clipPath={`url(#${clip})`} strokeWidth=".5" strokeLinejoin="round">
        {[...land, ...band].map(([d, color]) => <polygon key={d} points={d} fill={color} stroke={color} />)}
      </g>
    </svg>
  )
}

function Traveller() {
  return (
    <svg className="w-land-fly" viewBox="0 0 48 66" aria-hidden="true">
      <g className="w-land-chute">
        <path d="M4 22 24 47 44 22M17 23 24 47 31 23" fill="none" stroke="#17405a" strokeWidth="1.1" />
        <path d="M3 22C4 9 13 2 24 1L17 23C12 20 7 20 3 22Z" fill="#f08a72" />
        <path d="M24 1 17 23Q24 20 31 23Z" fill="#fffaf4" />
        <path d="M24 1C35 2 44 9 45 22 41 20 36 20 31 23Z" fill="#d9513b" />
      </g>
      <path d="M20 47H28L29.5 58H18.500Z" fill="#f6c25b" />
      <path d="M24 47H28L29.5 58H24Z" fill="#dd9f3c" />
      <path d="M20 58H23.300V65H20ZM24.7 58H28V65H24.700Z" fill="#17405a" />
      <path d="M20.5 41 24 38.5 27.5 41V45L24 47.5 20.5 45Z" fill="#f3c9a5" />
      <path d="M20 41.5 22 37.500H26L28 41.500Z" fill="#6b4a3f" />
    </svg>
  )
}
