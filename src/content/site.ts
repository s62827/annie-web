export const site = {
  name: 'Annie',
  /** 瀏覽器分頁與分享預覽的標題 */
  title: 'Annie 的小行星｜歡迎降落我的個人網站',
  role: '後端與 AI 應用開發',
  statement: ['把不穩定的 AI，', '做成可以放心交付的系統。'],
  about:
    '我在意系統上線之後的事：AI 出錯時抓不抓得到，更新時會不會弄丟資料，服務中斷時使用者看到的是什麼。',
  skills: [
    { title: '後端系統', body: '設計 API、資料庫與背景工作，讓資料可以備份、試跑和還原。', tools: 'Python、FastAPI、PostgreSQL、Celery、RabbitMQ' },
    { title: 'AI 應用', body: '讓模型的產出可以檢查、可以修正，出錯時也有退路。', tools: 'LLM API' },
    { title: '交付', body: '打包成能獨立運行的版本，安裝和升級都先演練過。', tools: 'Docker、自動化測試' },
  ],
  /** href 留空時只顯示文字，不會產生壞掉的連結 */
  contacts: [
    { label: 'Email', href: 'mailto:a2560781@gmail.com' },
    { label: 'GitHub', href: 'https://github.com/s62827' },
    { label: 'LinkedIn', href: '' },
  ],
}

/** 部落格還沒有文章。這三個是建議題目，不是已發表的文章。 */
export const postIdeas = [
  { title: 'AI 會出錯，而且看起來很正常', note: '怎麼讓系統自己把可疑的結果挑出來' },
  { title: '更新系統，不蓋掉使用者的修改', note: '為什麼最後拆成兩個資料庫' },
  { title: 'AI 服務中斷時，系統該說什麼', note: '「請重試」和「請修改」是兩件事' },
]
