import type * as THREE from 'three'
import { getSettings, onSettings, type Quality } from './settings'

type Level = { scale: number; shadow: number; every: number }
/** scale 是解析度倍率（乘上螢幕的像素密度，上限 2），every 是幾格更新一次影子 */
const levels: Record<Exclude<Quality, 'auto'>, Level> = {
  low: { scale: 0.7, shadow: 512, every: 3 },
  medium: { scale: 1, shadow: 1024, every: 2 },
  high: { scale: 2, shadow: 2048, every: 1 },
}

/**
 * 畫質控制。自動模式會看實際的每格時間：跟不上螢幕更新率就降解析度，
 * 穩定一段時間後再試著調回來。
 */
export function createQuality(renderer: THREE.WebGLRenderer, sun: THREE.DirectionalLight, resize: (ratio: number) => void) {
  const dense = () => Math.min(devicePixelRatio, 2)
  let level: Level = levels.medium
  let auto = true, scale = 1, count = 0, sum = 0, calm = 0, best = 1000 / 60, settle = 90
  let ceiling = 1
  const use = () => resize(auto ? Math.min(dense(), 1.5) * scale : Math.min(dense(), level.scale))

  let was = ''
  const apply = () => {
    const s = getSettings()
    // 只有畫質和影子改變才重設，調音量之類的不要動到畫面
    const now = s.quality + s.shadows
    if (now === was) return
    was = now
    auto = s.quality === 'auto'
    level = levels[s.quality === 'auto' ? 'medium' : s.quality]
    scale = ceiling = 1
    settle = 60
    if (sun.castShadow !== s.shadows) sun.castShadow = s.shadows
    if (sun.shadow.mapSize.x !== level.shadow) {
      sun.shadow.mapSize.set(level.shadow, level.shadow)
      sun.shadow.map?.dispose()
      sun.shadow.map = null
    }
    use()
  }
  renderer.shadowMap.autoUpdate = false
  const off = onSettings(apply)
  let n = 0, fps = 60
  return {
    apply,
    use,
    get fps() { return fps },
    /** 每格開頭呼叫，ms 是距離上一格的時間 */
    frame(ms: number) {
      renderer.shadowMap.needsUpdate = ++n % level.every === 0
      if (ms > 250) return
      count++
      sum += ms
      if (count < 40) return
      const avg = sum / count
      count = sum = 0
      fps = Math.round(1000 / avg)
      // 量到過最快的一格，就是這台螢幕的更新率
      best = Math.min(best, Math.max(avg, 1000 / 240))
      if (!auto || document.hidden) return
      if ((settle -= 40) > 0) return
      if (avg > best * 1.12 && avg > 1000 / 170 && scale > 0.8) {
        ceiling = scale
        scale = Math.max(0.8, scale * (avg > best * 1.6 ? 0.8 : 0.9))
        calm = 0
        settle = 40
        use()
      } else if (avg < best * 1.04 && scale < Math.min(1, ceiling * 0.97) && ++calm > 14) {
        // 不超過上次撐不住的程度，否則會一直來回升降
        scale = Math.min(1, ceiling < 1 ? ceiling * 0.97 : 1, scale * 1.06)
        calm = 0
        settle = 80
        use()
      }
    },
    dispose: off,
  }
}
