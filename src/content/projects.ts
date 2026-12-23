/**
 * 專案內容的唯一來源。新增專案就在 projects 陣列多放一筆，三個版型都會讀到。
 * 正式版會搬到 Neon（見 docs/PLAN.md），欄位維持一致。
 */
export type Project = {
  slug: string
  title: string
  /** 大標題的斷行位置，避免斷在詞中間 */
  titleLines: string[]
  summary: string
  role: string
  period: string
  stack: string[]
  scale: { value: string; label: string }[]
  work: { title: string; body: string; status?: string }[]
  challenges: { title: string; problem: string; approach: string }[]
  /** 程式碼網址。和 GitHub 上的 repository 相同時，以這裡寫的內容為準 */
  repo?: string
  /** 可以打開的成品網址 */
  demo?: string
  /** 主要程式語言 */
  language?: string
  /** 內容從哪裡來，由 src/data 填入。github 的 role、scale、work、challenges 是空的 */
  source?: 'local' | 'db' | 'github'
}

export const projects: Project[] = [
  {
    slug: 'medical-exam-bank',
    title: '醫事類國家考試 AI 題庫平台',
    titleLines: ['醫事類國家考試', 'AI 題庫平台'],
    summary:
      '把歷年官方考卷變成可以搜尋、組卷、練習的題庫，再由 AI 產生解析、章節分類和練習題，供教學單位使用。',
    role: '後端與 AI 應用開發（團隊專案）',
    period: '2026/10 – 現在',
    stack: ['Python', 'FastAPI', 'PostgreSQL', 'Celery', 'RabbitMQ', 'Docker', 'LLM API'],
    scale: [
      { value: '14 萬多', label: '道題目' },
      { value: '2,100 多', label: '份官方考卷' },
      { value: '7.7 萬', label: '題核心範圍，橫跨 14 個醫事類科，每題都有 AI 解析與章節' },
      { value: '4,400 多', label: '項 API 自動測試' },
    ],
    work: [
      {
        title: 'AI 出卷',
        body: '依主題和作答紀錄挑選考古題，再由 AI 改寫成新的練習題，並檢查答案與格式。',
      },
      {
        title: 'AI 解析與分類',
        body: '讓 AI 讀懂題目、圖片和題組前後文，產生解析並歸到對應章節。',
      },
      {
        title: '老師回饋機制',
        body: '老師改過的內容會成為 AI 的參考，讓後續產出有機會貼近老師的寫法。',
        status: '已完成開發，待串接',
      },
      {
        title: '資料品質',
        body: '逐題比對官方考卷，修正文字、選項、圖片與公式；每次寫入前先試跑、備份，並可還原。',
      },
      {
        title: '部署交付',
        body: '用 Docker 打包成可在客戶主機獨立運行的版本，並演練全新安裝與舊版升級。',
      },
    ],
    challenges: [
      {
        title: 'AI 拆題會出錯，而且看起來很正常',
        problem: '題目跨頁時，AI 會漏掉選項，甚至自己補一句說明。',
        approach: '用官方 PDF 的文字和答案交叉比對，把有問題的題目自動挑出來再修正。',
      },
      {
        title: '系統更新不能蓋掉老師的修改',
        problem: '共用題庫會持續更新，但老師在自己的版本上也改了內容。',
        approach: '把共用題庫和客戶自己的修改分成兩個資料庫。更新時只換題庫，老師的內容完整保留。',
      },
      {
        title: 'AI 服務不穩時，系統不能跟著壞',
        problem: '外部 AI 服務會故障，使用者分不清是系統壞了還是自己輸入有問題。',
        approach:
          '區分「AI 暫時故障」和「輸入內容有問題」，讓使用者知道該重試還是該修改。參考資料的服務停掉時，AI 功能仍可照常使用。',
      },
    ],
  },
]

/** 版面上預留給未來專案的空位數 */
export const reservedSlots = 2
