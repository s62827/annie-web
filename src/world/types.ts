import type * as THREE from 'three'

/** orbit：外太空看星球（一般網頁捲動）；其餘都是降落之後 */
export type Mode = 'orbit' | 'landing' | 'walk' | 'sail' | 'inside' | 'tower' | 'leaving'
export type RoomId = 'home' | 'about' | 'project' | 'blog'
/** 其他專案的房子，冒號後面是專案的 slug */
export type HouseId = `house:${string}`

/** 旅人的狀態。座標都在星球的本地空間：up 是所在方向的單位向量，forward 是貼著地面的前方 */
export interface Walker {
  up: THREE.Vector3
  forward: THREE.Vector3
  /** 目前速度，星球單位／秒 */
  speed: number
}

export interface Frame {
  dt: number
  time: number
  /** 使用者要求減少動態效果 */
  still: boolean
  /** 0 白天，1 深夜 */
  night: number
  mode: Mode
  walker: Walker
  /** 正在對話的居民 id */
  talking: string | null
}

export type Action =
  | { type: 'talk'; resident: string }
  | { type: 'enter'; room: RoomId | HouseId }
  | { type: 'leave' }
  | { type: 'board' }
  | { type: 'pet' }
  /** 走進專案的房子，打開專案頁 */
  | { type: 'project'; slug: string }
  /** 開新分頁到外部網站 */
  | { type: 'link'; url: string }
  /** 燈塔的旋轉樓梯：上樓、下樓，以及推開頂樓的門走到陽台 */
  | { type: 'climb'; up: boolean }
  | { type: 'tower' }
  | { type: 'dock' }
  | { type: 'read'; exhibit: string }
  /** 小反應，不開介面，例如魚跳起來、風車轉快一點 */
  | { type: 'play'; run: (hit?: THREE.Intersection) => void }

/** 一個可以互動的地方：走近會出現提示，也可以直接點 */
export interface Spot {
  id: string
  /** 按鈕上的字，動詞開頭，例如「和阿燈聊天」「進燈塔」 */
  label: string
  /** 寫入目前位置（星球本地座標；室內則是房間本地座標） */
  position: (out: THREE.Vector3) => THREE.Vector3
  /** 走到多近可以互動 */
  reach: number
  /** 點擊判定用的物件，含子物件 */
  pick: THREE.Object3D[]
  action: Action
  /** 只在這些模式有效，預設 walk */
  modes?: Mode[]
  enabled?: () => boolean
}

/** 世界的一個部分。root 加進星球群組，每幀呼叫 update */
export interface Part {
  root: THREE.Object3D
  spots: Spot[]
  update: (f: Frame) => void
}
