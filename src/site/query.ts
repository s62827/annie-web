import { useSyncExternalStore } from 'react'

const EVT = 'querychange'
const subscribe = (cb: () => void) => {
  addEventListener('popstate', cb)
  addEventListener(EVT, cb)
  return () => {
    removeEventListener('popstate', cb)
    removeEventListener(EVT, cb)
  }
}

/** 把畫面狀態放在網址參數裡，重新整理或分享連結都會停在同一個畫面。 */
export function useQuery() {
  const search = useSyncExternalStore(subscribe, () => location.search)
  return new URLSearchParams(search)
}

export function go(patch: Record<string, string | null>) {
  const q = new URLSearchParams(location.search)
  for (const [k, v] of Object.entries(patch)) v === null ? q.delete(k) : q.set(k, v)
  history.pushState(null, '', `?${q}`)
  dispatchEvent(new Event(EVT))
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
