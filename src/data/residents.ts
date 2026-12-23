/** 居民加上資料庫裡的補充問答。問題相同時，用資料庫的回答取代原本的 */
import { residents as local, type Resident, type Topic } from '../content/residents'
import { residentTopics } from './content.json'

export type { Look, Resident, Topic } from '../content/residents'

const extra = residentTopics as unknown as (Topic & { resident: string })[]

export const residents: Resident[] = local.map((r) => {
  const mine = extra.filter((t) => t.resident === r.id)
  const kept = r.topics.map((t) => {
    const newer = mine.find((m) => m.ask === t.ask)
    return newer ? { ...t, answer: newer.answer } : t
  })
  const added = mine.filter((m) => !r.topics.some((t) => t.ask === m.ask)).map(({ ask, answer }) => ({ ask, answer }))
  return { ...r, topics: [...kept, ...added] }
})
