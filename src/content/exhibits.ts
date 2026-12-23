import { pending, profile } from '../data'
import { projects, reservedSlots } from '../data'
import { postIdeas, posts, site } from '../data'
import type { RoomId } from '../world/types'

/** 室內可以點的展品。id 會對應到 interiors.ts 裡的模型 */
export type Exhibit = { id: string; room: RoomId; name: string; title: string; body: string[]; project?: string }

const p = projects[0]
export const rooms: Record<RoomId, { name: string; about: string }> = {
  home: { name: '燈塔', about: 'Annie 是誰' },
  about: { name: '風車', about: 'Annie 的技術' },
  project: { name: '天文台', about: 'Annie 的專案' },
  blog: { name: '小屋', about: 'Annie 的文章' },
}

export const exhibits: Exhibit[] = [
  { id: 'portrait', room: 'home', name: '牆上的畫像', title: `${site.name}，${site.role}`, body: [site.statement.join(''), site.about] },
  { id: 'diploma', room: 'home', name: '在學證明', title: '學歷', body: profile.education.length ? profile.education.map((e) => [e.school, e.degree, e.period].filter(Boolean).join('　')) : [pending] },
  { id: 'logbook', room: 'home', name: '航海日誌', title: '經歷', body: [`${p.period}　${p.role}，${p.title}。`, ...profile.experience.map((e) => `${[e.period, [e.company, e.title].filter(Boolean).join('，')].filter(Boolean).join('　')}。${e.body}`)] },
  // 還沒寫就不放，免得訪客點開只看到「不知道」
  ...(profile.aboutMe.length ? [{ id: 'me', room: 'home' as const, name: '壁爐上的小東西', title: '關於 Annie 的小事', body: profile.aboutMe }] : []),

  { id: 'python', room: 'about', name: '主齒輪', title: 'Python 與 FastAPI', body: ['後端服務用 Python 和 FastAPI 寫成。', '目前專案的 API 有 4,400 多項自動測試。'] },
  { id: 'postgres', room: 'about', name: '穀倉', title: 'PostgreSQL', body: ['資料放在 PostgreSQL。', '共用題庫和客戶自己的修改分成兩個資料庫，系統更新不會蓋掉老師改過的內容。'] },
  { id: 'queue', room: 'about', name: '輸送帶', title: 'Celery 與 RabbitMQ', body: ['花時間的工作交給背景處理，使用者不用等。'] },
  { id: 'llm', room: 'about', name: '發光的水晶', title: 'LLM API', body: ['讓 AI 讀懂題目、圖片和題組前後文，產生解析、分類章節、出練習題。', '產出都會檢查答案與格式。'] },
  { id: 'docker', room: 'about', name: '貨櫃', title: 'Docker', body: ['打包成可以在客戶主機獨立運行的版本。', '全新安裝和舊版升級都演練過。'] },

  { id: 'star-0', room: 'project', name: '最亮的星', title: p.title, body: [p.summary, `${p.period}，${p.role}`], project: p.slug },
  // 後面的星星依序對應其他專案，還沒有專案的就是正在形成的星雲
  ...Array.from({ length: reservedSlots }, (_, i): Exhibit => {
    const q = projects[i + 1]
    return q
      ? { id: `star-${i + 1}`, room: 'project', name: '旁邊的星', title: q.title, body: [q.summary, q.period].filter(Boolean), project: q.slug }
      : { id: `star-${i + 1}`, room: 'project', name: '還沒命名的星', title: '下一個專案', body: ['這顆星還在形成，等 Annie 的下一個作品來命名。'] }
  }),

  ...(posts.length
    ? posts.slice(0, 3).map((t, i): Exhibit => ({ id: `book-${i}`, room: 'blog', name: '桌上的文章', title: t.title, body: [t.summary, '到部落格可以讀全文。'] }))
    : postIdeas.map((t, i): Exhibit => ({ id: `book-${i}`, room: 'blog', name: '桌上的稿紙', title: t.title, body: [t.note, '這是暫定題目，文章還沒發表。'] }))),
]
