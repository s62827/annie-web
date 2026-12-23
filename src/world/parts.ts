import type * as THREE from 'three'
import type { Room as Plain } from './interiors'

/** 世界各部分的接點 */
export { createBalloon, createTraveller } from './characters'
export { createHouse, createRoom } from './interiors'
export { createSailing } from './sailing'

/** 燈塔的房間多了旋轉樓梯 */
export type Room = Plain & {
  stairs?: {
    seconds: number
    /** t 從 0（地面）到 1（塔頂），寫入腳的位置，回傳面向的角度 */
    path: (t: number, out: THREE.Vector3) => number
  }
  /** 鏡頭跟著人往上移 */
  setLevel?: (t: number) => void
}
