import { useId, type CSSProperties, type ReactNode } from 'react'
import type { Resident } from '../../content/residents'
import type { RoomId } from '../types'
import { Landmark, Portrait } from './Portrait'
import { useSheet } from './sheet'

export type GuideProps = {
  residents: Resident[]
  /** 聊過天的居民 id */
  met: readonly string[]
  /** 直接傳 exhibits.ts 的 rooms */
  places: Record<RoomId, { name: string; about: string }>
  onGo: (to: { resident: string } | { room: RoomId }) => void
  onClose: () => void
}

/** 每位居民知道什麼；資料裡新增的居民還沒寫到時，用他的第一個問題代替 */
const knows: Record<string, string> = {
  keeper: 'Annie 是誰、讀哪間學校',
  miller: 'Annie 會哪些技術',
  astronomer: 'Annie 做過什麼專案',
  foreman: 'Annie 接下來要蓋什麼',
  maker: '這個網站用了哪些技術',
  writer: 'Annie 打算寫哪些文章',
  captain: '怎麼聯絡 Annie',
}

/** 趕時間的人用的摺疊地圖 */
export function Guide({ residents, met, places, onGo, onClose }: GuideProps) {
  const { ref, close, dropping } = useSheet<HTMLElement>(onClose)
  const title = useId()
  const known = residents.filter((r) => met.includes(r.id)).length
  const left = residents.length - known
  const progress = !known ? `島上住著 ${residents.length} 位居民，每一位都知道 Annie 的一些事。`
    : left ? `認識了 ${known} 位居民，還有 ${left} 位。`
    : `${known} 位居民都認識了。`
  return (
    <section ref={ref} className="w-ui w-map" data-drop={dropping} role="dialog" aria-labelledby={title} tabIndex={-1}>
      <div className="w-map-paper">
        <header>
          <h2 id={title}>島上地圖</h2>
          <p>{progress}</p>
          <button className="w-btn" onClick={close}>收起地圖</button>
        </header>
        <div className="w-map-folds">
          <section>
            <h3>找人聊聊</h3>
            <ul style={{ '--rows': Math.ceil(residents.length / 2) } as CSSProperties}>
              {residents.map((r) => {
                const seen = met.includes(r.id)
                return (
                  <Stop
                    key={r.id} art={<Portrait look={r.look} />} name={r.name} go={`帶我去找${r.name}`} onGo={() => onGo({ resident: r.id })}
                    state={<small data-met={seen ? '' : undefined}>{seen ? '認識了' : '還沒見過'}</small>}
                  >
                    {r.job}，{knows[r.id] ? `知道${/^\w/.test(knows[r.id]) ? ' ' : ''}${knows[r.id]}` : `可以問「${r.topics[0]?.ask}」`}
                  </Stop>
                )
              })}
            </ul>
          </section>
          <section>
            <h3>進去看看</h3>
            <ul>
              {(Object.keys(places) as RoomId[]).map((id) => (
                <Stop key={id} art={<Landmark id={id} />} name={places[id].name} go={`帶我去${places[id].name}`} onGo={() => onGo({ room: id })}>
                  {places[id].about}
                </Stop>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </section>
  )
}

function Stop({ art, name, state, go, onGo, children }: { art: ReactNode; name: string; state?: ReactNode; go: string; onGo: () => void; children: ReactNode }) {
  return (
    <li>
      {art}
      <div>
        <h4>{name}{state}</h4>
        <p>{children}</p>
      </div>
      <button className="w-btn w-quiet" aria-label={go} onClick={onGo}>帶我去</button>
    </li>
  )
}
