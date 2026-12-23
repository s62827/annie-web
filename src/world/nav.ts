import * as THREE from 'three'
import type { Ground } from './ground'
import type { Blocker } from './walk'

export type Leg = { by: 'foot' | 'boat'; points: THREE.Vector3[] }

/**
 * 在整顆星球上找路。陸地用走的，遇到海就換船，所以點哪裡都到得了。
 * 用陸地網格的頂點當路口，第一次要找路時才建立。
 */
export function createNav(land: THREE.Mesh, ground: Ground, sea: number, solids: Blocker[], open: (d: THREE.Vector3) => boolean, crowd: Blocker[] = []) {
  let dirs: THREE.Vector3[] = [], links: number[][] = [], wet: Uint8Array = new Uint8Array(0), shut: Uint8Array = wet, shoal: Uint8Array = wet
  const build = () => {
    const p = land.geometry.attributes.position, ids = new Map<string, number>(), v = new THREE.Vector3(), tri: number[] = []
    const sets: Set<number>[] = [], high: number[] = []
    for (let i = 0; i < p.count; i++) {
      const size = v.fromBufferAttribute(p, i).length()
      v.divideScalar(size)
      const key = `${Math.round(v.x * 3000)},${Math.round(v.y * 3000)},${Math.round(v.z * 3000)}`
      let id = ids.get(key)
      if (id === undefined) { ids.set(key, (id = dirs.length)); dirs.push(v.clone()); high.push(size); sets.push(new Set()) }
      tri.push(id)
      if (i % 3 === 2) {
        const [a, b, c] = tri.splice(0)
        sets[a].add(b).add(c); sets[b].add(a).add(c); sets[c].add(a).add(b)
      }
    }
    const edge = solids.map((b) => Math.cos(b.radius + 0.012))
    links = sets.map((s) => [...s])
    wet = Uint8Array.from(high, (h, i) => (h > sea + 0.012 || (h > sea - 0.12 && open(dirs[i])) ? 0 : 1))
    // 太淺的水船會擱淺，寧可繞遠一點
    shoal = Uint8Array.from(high, (h, i) => (wet[i] && h > sea - 0.05 ? 1 : 0))
    shut = Uint8Array.from(dirs, (d, i) => (!wet[i] && solids.some((b, k) => d.dot(b.dir) > edge[k]) ? 1 : 0))
  }

  const closest = (d: THREE.Vector3, ok: (i: number) => boolean) => {
    let best = -1, near = -2
    for (let i = 0; i < dirs.length; i++) { const c = dirs[i].dot(d); if (c > near && ok(i)) { near = c; best = i } }
    return best
  }
  /** 兩點之間能不能直走，不換交通工具也不撞東西 */
  const q = new THREE.Vector3()
  const clear = (a: THREE.Vector3, b: THREE.Vector3, water: boolean) => {
    const n = Math.max(2, Math.ceil(a.angleTo(b) / 0.014))
    for (let i = 1; i < n; i++) {
      q.lerpVectors(a, b, i / n).normalize()
      if (water ? ground.radius(q) > sea - 0.034 : !open(q)) return false
      if (!water) for (const list of [solids, crowd]) for (const s of list) if (s.radius > 0 && q.dot(s.dir) > Math.cos(s.radius + 0.013)) return false
    }
    return true
  }

  return {
    prepare() { if (!dirs.length) build() },
    /** from、to 是方向；afloat 表示現在人在船上 */
    route(from: THREE.Vector3, to: THREE.Vector3, afloat: boolean): Leg[] | null {
      if (!dirs.length) build()
      const start = closest(from, (i) => !shut[i] && !!wet[i] === afloat)
      const end = closest(to, (i) => !shut[i] && !!wet[i] === !open(to))
      if (start < 0 || end < 0) return null
      // 居民和貓會走動，每次出發前看一次他們站在哪；要找的那個人除外
      const taken = new Set<number>()
      for (const c of crowd) if (c.radius > 0 && c.dir.angleTo(to) > 0.03 && c.dir.angleTo(from) < 0.6) dirs.forEach((d, i) => { if (i !== start && i !== end && d.dot(c.dir) > Math.cos(c.radius + 0.014)) taken.add(i) })
      const cost = new Float32Array(dirs.length).fill(Infinity), back = new Int32Array(dirs.length).fill(-1), done = new Uint8Array(dirs.length)
      const heap: [number, number][] = [[0, start]]
      cost[start] = 0
      const push = (e: [number, number]) => {
        let i = heap.push(e) - 1
        while (i > 0) { const j = (i - 1) >> 1; if (heap[j][0] <= e[0]) break; heap[i] = heap[j]; i = j }
        heap[i] = e
      }
      const pop = () => {
        const top = heap[0], e = heap.pop()!
        if (heap.length) {
          let i = 0
          for (;;) {
            let j = i * 2 + 1
            if (j >= heap.length) break
            if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++
            if (heap[j][0] >= e[0]) break
            heap[i] = heap[j]
            i = j
          }
          heap[i] = e
        }
        return top[1]
      }
      while (heap.length) {
        const i = pop()
        if (done[i]) continue
        if (i === end) break
        done[i] = 1
        for (const j of links[i]) {
          if (done[j] || shut[j] || taken.has(j)) continue
          // 上下船要花點功夫，短短的水窪寧可繞路
          const c = cost[i] + dirs[i].angleTo(dirs[j]) * (shoal[j] ? 4 : 1) + (wet[i] !== wet[j] ? 0.32 : 0)
          if (c < cost[j]) { cost[j] = c; back[j] = i; push([c + dirs[j].angleTo(dirs[end]), j]) }
        }
      }
      if (back[end] < 0 && end !== start) return null
      const chain: number[] = []
      for (let i = end; i >= 0; i = back[i]) chain.unshift(i)

      const legs: Leg[] = []
      let i = 0
      while (i < chain.length) {
        const water = !!wet[chain[i]]
        let j = i
        while (j + 1 < chain.length && !!wet[chain[j + 1]] === water) j++
        const pts = chain.slice(i, j + 1).map((n) => dirs[n].clone())
        if (i === 0) pts[0] = from.clone()
        if (j === chain.length - 1) pts.push(to.clone())
        // 把鋸齒狀的路口拉直
        const out = [pts[0]]
        for (let a = 0; a < pts.length - 1;) {
          let b = pts.length - 1
          while (b > a + 1 && !clear(pts[a], pts[b], water)) b--
          out.push(pts[b])
          a = b
        }
        legs.push({ by: water ? 'boat' : 'foot', points: out })
        i = j + 1
      }
      return legs
    },
  }
}
