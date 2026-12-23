import { pending, profile } from '../data'
import { projects } from '../data'
import { postIdeas, posts, site } from '../data'

/** 居民的外型，由 characters.ts 組成模型 */
export type Look = {
  body: string
  accent: string
  skin: string
  hair: string
  hat: 'captain' | 'miller' | 'star' | 'beret' | 'helmet' | 'lamp' | 'goggles' | 'none'
  prop: 'lantern' | 'wrench' | 'telescope' | 'book' | 'flag' | 'rope' | 'blueprint' | 'none'
  height: number
}

export type Topic = {
  ask: string
  /** 一句一頁，點一下看下一句 */
  answer: string[]
  /** 回答完可以做的事 */
  then?: { label: string; project?: string; board?: true; contact?: true }
}

export type Resident = {
  id: string
  name: string
  job: string
  /** 站的位置：地標加上偏移角度（度），正值往東、往北 */
  near: 'home' | 'about' | 'project' | 'slotA' | 'slotB' | 'blog' | 'contact'
  east: number
  north: number
  look: Look
  hello: string
  topics: Topic[]
  bye: string
}

const p = projects[0]
/** 阿旗站在第一塊空地旁，隔壁就是最新蓋好的那一棟 */
const next = projects[projects.length - 1]
const school = profile.education.map((e) => `${[e.school, e.degree, e.period].filter(Boolean).join('，')}。`)
const reachable = site.contacts.filter((c) => c.href)

export const residents: Resident[] = [
  {
    id: 'keeper', name: '阿燈', job: '燈塔管理員', near: 'home', east: 9, north: -9,
    look: { body: '#2b5876', accent: '#f6c25b', skin: '#f3c9a5', hair: '#6b4a3f', hat: 'lamp', prop: 'lantern', height: 1 },
    hello: '歡迎上岸！我是顧燈塔的阿燈。想認識 Annie，問我就對了。',
    topics: [
      { ask: 'Annie 是誰？', answer: ['Annie 做後端，也做 AI 應用。', `如果只能用一句話介紹，就是：${site.statement.join('')}`] },
      { ask: 'Annie 最在意什麼？', answer: ['系統上線之後的事。', 'AI 出錯時抓不抓得到，更新時會不會弄丟資料，服務中斷時使用者看到的是什麼。'] },
      { ask: 'Annie 讀哪間學校？', answer: school.length ? school : [pending] },
      { ask: '這座島上還有誰？', answer: ['風車旁的米勒最懂 Annie 的技術。', '天文台的星星知道 Annie 做過什麼專案。', '好奇這座島怎麼蓋的，問工地旁的阿築。', '想聯絡 Annie，就去碼頭找船長阿海。'] },
    ],
    bye: '燈塔的門沒鎖，進去看看吧。',
  },
  {
    id: 'miller', name: '米勒', job: '風車工匠', near: 'about', east: 9, north: -8,
    look: { body: '#c08a6a', accent: '#fff8ef', skin: '#e8b48c', hair: '#3d2f2a', hat: 'miller', prop: 'wrench', height: 1.08 },
    hello: '嘿，我是米勒。Annie 用的工具都是我在保養，想看哪一種？',
    topics: [
      { ask: 'Annie 會哪些技術？', answer: [`後端：${site.skills[0].tools}。`, 'AI 應用：LLM API，讓模型讀題、寫解析、出練習題。', `交付：${site.skills[2].tools}。`] },
      { ask: '後端做到什麼程度？', answer: ['API、資料庫、背景工作都做。', '現在的專案有 4,400 多項自動測試。每次寫入資料前會先試跑、備份，並且可以還原。'] },
      { ask: 'AI 出錯怎麼辦？', answer: ['Annie 不會直接相信 AI 的答案。', '會拿官方文件交叉比對，把有問題的自動挑出來再修正。AI 服務中斷時，也會讓使用者知道該重試還是該修改。'] },
      { ask: '做好之後怎麼交給客戶？', answer: ['用 Docker 打包成可以在客戶主機獨立運行的版本。', '全新安裝和舊版升級，都先演練過。'] },
    ],
    bye: '風車裡有完整的工具牆，每一件都可以點。',
  },
  {
    id: 'astronomer', name: '星星', job: '天文學家', near: 'project', east: 10, north: -10,
    look: { body: '#5b5a9c', accent: '#f6c25b', skin: '#f6d3b8', hair: '#2a2438', hat: 'star', prop: 'telescope', height: 0.96 },
    hello: '噓，我在觀測。每顆星星都是 Annie 的一個專案，你想看哪一顆？',
    topics: [
      { ask: '現在最亮的是哪一顆？', answer: [`${p.title}。`, p.summary], then: { label: '看完整專案', project: p.slug } },
      ...(p.scale.length ? [{ ask: '這個專案有多大？', answer: p.scale.map((s) => `${s.value}${s.label}。`) }] : []),
      ...(p.challenges.length ? [{ ask: '遇過最難的問題？', answer: [`${p.challenges[0].title}。`, p.challenges[0].problem, `Annie 的做法：${p.challenges[0].approach}`] }] : []),
      ...(p.work.length ? [{ ask: 'Annie 在裡面做什麼？', answer: [`${p.role}。`, `負責${p.work.map((w) => w.title).join('、')}。`], then: { label: '看完整專案', project: p.slug } }] : []),
    ],
    bye: '天文台裡的望遠鏡可以自己轉轉看。',
  },
  {
    id: 'foreman', name: '阿旗', job: '工地主任', near: 'slotA', east: 7, north: -8,
    look: { body: '#f0745f', accent: '#f6c25b', skin: '#d9a47e', hair: '#40302a', hat: 'helmet', prop: 'flag', height: 1.04 },
    hello: '小心腳步！這塊地剛整好，等 Annie 的下一個專案進來蓋。',
    topics: [
      { ask: '接下來要蓋什麼？', answer: ['還沒定案。地基先打好，旗子先插著。', '下次再來，這裡可能就有新房子了。'] },
      { ask: '隔壁那棟是什麼？', answer: [`那是「${next.title}」${next.period ? `，Annie 從 ${next.period.split(' ')[0]} 開始蓋的` : ''}。`], then: { label: '看完整專案', project: next.slug } },
    ],
    bye: '走路看路，別踢到木樁啊。',
  },
  {
    id: 'maker', name: '阿築', job: '造島師', near: 'slotB', east: 7, north: -8,
    look: { body: '#4b9aa8', accent: '#f8c6b4', skin: '#f0c39c', hair: '#33302e', hat: 'goggles', prop: 'blueprint', height: 1 },
    hello: '嗨，我是阿築，這座島就是我照著 Annie 的圖蓋的。想看看島底下的構造嗎？',
    topics: [
      { ask: '這個網站用了哪些技術？', answer: ['畫面用 React 和 TypeScript 寫，用 Vite 打包。', '這顆星球是 Three.js 用 WebGL 即時畫出來的，鏡頭和轉場用 GSAP。'] },
      { ask: '星球是怎麼做的？', answer: ['山、海、樹都是程式算出來的，沒有用現成的模型。', '先用雜訊決定高低，低的變成海，高的積雪，剩下的長樹。'] },
      { ask: '鳥為什麼會成群飛？', answer: ['每隻鳥只看附近的同伴：別撞到、方向一致、別落單。', '三條規則加起來，就成了鳥群。你動動滑鼠，牠們會跟過來。'] },
      { ask: '資料放在哪裡？', answer: ['規劃放在 Neon 上的 PostgreSQL，專案和文章都從那裡來。這部分還在蓋。'] },
      { ask: '這個網站安全嗎？', answer: ['每個套件都鎖定版本、掃過漏洞，也核對過簽章。', '安裝腳本一律不執行，字型也放在自己家，不向外面載入。'] },
    ],
    bye: '有空再來看我蓋新的地方。',
  },
  {
    id: 'writer', name: '墨墨', job: '小屋裡的作家', near: 'blog', east: 9, north: -8,
    look: { body: '#8fc7a4', accent: '#fff8ef', skin: '#f3c9a5', hair: '#8a4a3a', hat: 'beret', prop: 'book', height: 0.94 },
    hello: '你好，我是墨墨。Annie 的文章會放在我這間小屋裡。',
    topics: [
      ...(posts.length
        ? [{ ask: '有文章可以看嗎？', answer: [`有，目前有 ${posts.length} 篇，在部落格可以讀到全文。`, ...posts.slice(0, 3).map((t) => `「${t.title}」：${t.summary}`)] }]
        : [
        { ask: '有文章可以看嗎？', answer: ['還沒有正式發表的，現在桌上有三個暫定的題目。', ...postIdeas.map((t) => `「${t.title}」：${t.note}。`)] },
        { ask: '為什麼選這些題目？', answer: ['都是 Annie 在專案裡真的遇過、也解決了的問題。'] },
        ]),
    ],
    bye: '門開著，進來烤烤火吧。',
  },
  {
    id: 'captain', name: '阿海', job: '船長', near: 'contact', east: 0, north: 0,
    look: { body: '#fff8ef', accent: '#2b5876', skin: '#d9a47e', hair: '#e8e2da', hat: 'captain', prop: 'rope', height: 1.06 },
    hello: '喲！我是船長阿海。要捎信給 Annie，還是要出海？',
    topics: [
      { ask: '怎麼聯絡 Annie？', answer: reachable.length ? ['從這裡寄最快：'] : ['信箱還在做，Annie 還沒把地址給我。'], then: reachable.length ? { label: '看聯絡方式', contact: true } : undefined },
      { ask: '我可以搭船嗎？', answer: ['當然，船就停在旁邊。海裡魚很多，靠近一點看得更清楚。'], then: { label: '上船', board: true } },
    ],
    bye: '順風！',
  },
]
