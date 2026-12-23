// 從 GitHub 帶入公開專案。只讀公開資料；說明和 README 一律當成不可信的文字，只取純文字。

const api = 'https://api.github.com'
// 介紹一定在開頭，不用讀完整份
const readmeLimit = 20_000

/* ------------------------------------------------------------ 純文字 */

/** 全形字算 2，其他算 1 */
const width = (s) => [...s].reduce((n, c) => n + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/.test(c) ? 2 : 1), 0)

/** 去掉表情符號、HTML、控制字元和會改變文字方向的字元，合併空白 */
export function clean(raw) {
  let s = String(raw ?? '').replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
  s = s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' })[k])
  return s
    .replace(/<\/?[a-z][^<>]*>/gi, '')
    .replace(/[<>]/g, '')
    .replace(/:[a-z0-9_+-]*[a-z][a-z0-9_+-]*:/g, '')
    .replace(/(?![©®™])\p{Extended_Pictographic}|[\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}\ufe0f\u200d\u20e3]/gu, '')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/[\u0000-\u001f\u007f-\u009f\s]+/g, ' ')
    .trim()
}

/** 超過長度時，盡量停在句尾 */
export function shorten(s, max) {
  if (s.length <= max) return s
  const cut = s.slice(0, max - 1)
  const end = Math.max(...['。', '！', '？', '. ', '! ', '? '].map((x) => cut.lastIndexOf(x)))
  return end > max * 0.4 ? cut.slice(0, end + 1).trim() : `${cut.replace(/[\s，、,;；:：]+$/, '').replace(/[\ud800-\udbff]$/, '')}…`
}

// 產生器附的說明不是專案介紹
const boilerplate = /bootstrapped with|was (?:bootstrapped|generated)|^this template |^getting started\b|^table of contents|^目錄$/i

/** README 的第一段介紹，純文字。跳過標題、徽章、圖片、清單、表格和程式碼 */
export function readmeIntro(markdown) {
  const text = String(markdown ?? '').slice(0, readmeLimit).replaceAll('\r', '')
    .replace(/^\ufeff?---\n[\s\S]*?\n---(?:\n|$)/, '')
    .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    .replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n {0,3}\1[`~]*[ \t]*(?=\n|$)|$)/gm, '\n')
    .replace(/<(script|style|table|details|pre|svg|h[1-6])\b[\s\S]*?(?:<\/\1\s*>|$)/gi, '\n\n')
    .replace(/<\/?(?:p|div|br|center)\b[^>]*>/gi, '\n')
  for (const block of text.split(/\n[ \t]*\n+/)) {
    const lines = block.split('\n').filter((l) => l.trim() && !/^ {0,3}#{1,6}(\s|$)/.test(l) && !/^ {0,3}\[[^\]]+\]:\s/.test(l))
    if (!lines.length || /^(?: {4,}|\t)/.test(lines[0]) || lines.some((l) => /^\s*(?:=+|-{2,})\s*$/.test(l) || /^\s*\|/.test(l))) continue
    if (/^\s*(?:[-*+]|\d+[.)])\s/.test(lines[0])) continue
    const plain = lines.map((l) => l.trim().replace(/^(?:>\s*)+/, '')).join('\n')
      .replace(/!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])/g, '')
      .replace(/\[([^\[\]]*)\](?:\([^)]*\)|\[[^\]]*\])/g, '$1')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/(\*\*|__|~~|`+)(.+?)\1/g, '$2')
      .replace(/(^|[\s(（])[*_](\S(?:.*?\S)?)[*_](?=$|[\s.,!?)，。！？）])/gm, '$1$2')
      .replace(/([\u2e80-\uffef])\n(?=[\u2e80-\uffef])/g, '$1')
    const s = clean(plain)
    if (width(s) >= 16 && /\p{L}{2}/u.test(s) && !boilerplate.test(s)) return shorten(s, 220)
  }
  return ''
}

/* ------------------------------------------------------------ 對應到專案 */

const names = {
  ai: 'AI', api: 'API', aws: 'AWS', celery: 'Celery', css: 'CSS', django: 'Django', docker: 'Docker', express: 'Express', fastapi: 'FastAPI',
  firebase: 'Firebase', flask: 'Flask', gemini: 'Gemini', git: 'Git', go: 'Go', html: 'HTML', java: 'Java', javascript: 'JavaScript', kubernetes: 'Kubernetes',
  langchain: 'LangChain', line: 'LINE', linebot: 'LINE Bot', 'line-bot': 'LINE Bot', llm: 'LLM', mongodb: 'MongoDB', mysql: 'MySQL', nextjs: 'Next.js',
  nginx: 'Nginx', nodejs: 'Node.js', openai: 'OpenAI', pandas: 'pandas', postgres: 'PostgreSQL', postgresql: 'PostgreSQL', python: 'Python', pytorch: 'PyTorch',
  rabbitmq: 'RabbitMQ', rag: 'RAG', react: 'React', redis: 'Redis', rust: 'Rust', sqlalchemy: 'SQLAlchemy', sqlite: 'SQLite', supabase: 'Supabase',
  svelte: 'Svelte', tailwindcss: 'Tailwind CSS', tensorflow: 'TensorFlow', threejs: 'Three.js', typescript: 'TypeScript', vite: 'Vite', vue: 'Vue', webgl: 'WebGL',
}
const controls = ['hidden', 'show']

function stackOf(languages, topics) {
  const total = Object.values(languages).reduce((a, b) => a + b, 0)
  const main = Object.entries(languages).sort((a, b) => b[1] - a[1]).filter(([, n]) => n / total >= 0.03).slice(0, 5).map(([k]) => k)
  const all = [...main, ...topics.filter((t) => !controls.includes(t)).map((t) => names[t] ?? t)]
  const seen = new Set()
  return all.filter((x) => !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).slice(0, 10)
}

/** 說明的第一段夠短就當標題，剩下的放進簡介；太長就用 repository 名稱 */
function split(description, name) {
  const m = /^(.+?)(?:\s*[：｜|—–]+\s*|:\s+|\s+-\s+|(?<=[。！？!?])\s*|(?<=\.)\s+)(.*)$/s.exec(description)
  const [first, rest] = m ? [m[1], m[2]] : [description, '']
  const bare = first.replace(/[。.]$/, '').trim()
  if (bare && width(bare) <= 40) return { title: bare, rest: rest.trim() }
  const comma = first.indexOf('，')
  if (comma > 0 && width(first.slice(0, comma)) <= 40) return { title: first.slice(0, comma), rest: description.slice(comma + 1).trim() }
  return { title: name, rest: description }
}

/** 長標題在最靠近中間的空白斷行 */
function titleLines(title) {
  if (width(title) <= 20) return [title]
  const spaces = [...title.matchAll(/ /g)].map((m) => m.index)
  if (!spaces.length) return [title]
  const middle = width(title) / 2
  const at = spaces.reduce((a, b) => (Math.abs(width(title.slice(0, b)) - middle) < Math.abs(width(title.slice(0, a)) - middle) ? b : a))
  return [title.slice(0, at), title.slice(at + 1)]
}

function monthOf(iso) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit' }).formatToParts(new Date(iso))
  const get = (t) => parts.find((p) => p.type === t).value
  return `${get('year')}/${get('month')}`
}

function webUrl(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return undefined
  const full = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`
  if (/[\s\\]/.test(full) || !URL.canParse(full)) return undefined
  const url = new URL(full)
  return ['https:', 'http:'].includes(url.protocol) && url.hostname.includes('.') && !url.username ? url.href : undefined
}

/** 說明和 README 第一段常常寫同一件事：用到的中文字有一半以上相同，就只留比較完整的 README。只看中文，英文字母太少，不能這樣比 */
const han = (t) => new Set(t.match(/\p{Script=Han}/gu))
const sameIdea = (a, b) => {
  const x = han(a), y = han(b)
  return x.size > 3 && [...x].filter((c) => y.has(c)).length / x.size > 0.5
}

export function toProject(repo, languages = {}, readme = '') {
  const description = clean(repo.description)
  const { title, rest } = split(description, repo.name)
  const intro = readmeIntro(readme)
  const parts = [intro && rest && intro.length > rest.length && sameIdea(rest, intro) ? '' : rest]
  // README 常常重複一次說明
  if (intro && !description.includes(intro.replace(/[。.]$/, '')) && !(rest && intro.startsWith(rest.replace(/[。.]$/, '')))) parts.push(intro)
  else if (intro && rest && intro.length > rest.length) parts[0] = intro
  const summary = parts.filter(Boolean).reduce((a, b) => (!a ? b : /[。！？.!?]$/.test(a) ? `${a}${/[。！？]$/.test(a) ? '' : ' '}${b}` : `${a}${/[\u2e80-\uffef]$/.test(a) ? '。' : '. '}${b}`), '')
  const [from, to] = [monthOf(repo.created_at), monthOf(repo.pushed_at ?? repo.created_at)]
  const demo = webUrl(repo.homepage)
  return {
    slug: repo.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '') || `repo-${repo.id}`,
    title: shorten(title, 100),
    titleLines: titleLines(shorten(title, 100)),
    summary: shorten(summary || description, 400),
    // GitHub 不知道 Annie 在專案裡的角色，留空讓頁面隱藏
    role: '',
    period: to > from ? `${from} – ${to}` : from,
    stack: stackOf(languages, repo.topics ?? []),
    scale: [],
    work: [],
    challenges: [],
    repo: repo.html_url,
    ...(demo && { demo }),
    ...(repo.language && { language: repo.language }),
    updatedAt: new Date(repo.pushed_at ?? repo.created_at).toISOString(),
  }
}

/** 公開、自己的、沒封存、有說明，而且沒有標記 hidden。網站自己的 repository 要標記 show 才會列出 */
export function wanted(repo, { siteRepos = [], siteUrl } = {}) {
  const topics = repo.topics ?? []
  const own = siteRepos.some((n) => n.toLowerCase() === repo.name.toLowerCase()) || (siteUrl && webUrl(repo.homepage) === `${siteUrl}/`)
  return repo.private === false && (repo.visibility ?? 'public') === 'public' && !repo.fork && !repo.archived && !repo.disabled
    && Boolean(clean(repo.description)) && !topics.includes('hidden') && (!own || topics.includes('show'))
    && repo.html_url.startsWith('https://github.com/')
}

/* ------------------------------------------------------------ 讀取 */

/** retry：網路或流量限制，之後會好。其他是設定錯誤 */
class GitHubError extends Error {
  constructor(message, retry) {
    super(message)
    this.unreachable = retry
  }
}

export async function fetchGitHub({ user, token, siteRepos, siteUrl, fetch = globalThis.fetch }) {
  if (!/^[a-z\d](?:-?[a-z\d]){0,38}$/i.test(user)) throw new GitHubError('GITHUB_USER 只能填帳號名稱，不是網址。', false)
  if (token && !/^[\w-]+$/.test(token)) throw new GitHubError('GITHUB_TOKEN 的格式不對。', false)

  async function get(path, { accept = 'application/vnd.github+json', optional = false } = {}) {
    let res
    try {
      res = await fetch(api + path, {
        signal: AbortSignal.timeout(15_000),
        headers: { Accept: accept, 'User-Agent': 'site-build', 'X-GitHub-Api-Version': '2022-11-28', ...(token && { Authorization: `Bearer ${token}` }) },
      })
      if (res.ok) return accept.includes('raw') ? await res.text() : await res.json()
    } catch (e) {
      throw new GitHubError(`GitHub 沒有回應（${e.cause?.code ?? e.name}）。`, true)
    }
    await res.body?.cancel()
    if (res.status === 404 && optional) return null
    if (res.status === 401) throw new GitHubError('GITHUB_TOKEN 無效或已過期。請換一組，或把它清空。', false)
    if (res.status === 404) throw new GitHubError(`找不到 GitHub 帳號 ${user}。請檢查 GITHUB_USER。`, false)
    const reset = Number(res.headers.get('x-ratelimit-reset'))
    if (res.status === 429 || (res.status === 403 && (res.headers.get('x-ratelimit-remaining') === '0' || res.headers.has('retry-after')))) {
      const when = reset ? `，${new Date(reset * 1000).toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false })} 之後恢復` : ''
      throw new GitHubError(`GitHub 的讀取次數用完了${when}。${token ? '' : '設定 GITHUB_TOKEN 可以提高上限。'}`, true)
    }
    throw new GitHubError(`GitHub 回應 ${res.status}。`, true)
  }

  const repos = []
  for (let page = 1; page <= 10; page++) {
    const batch = await get(`/users/${user}/repos?type=owner&sort=created&direction=asc&per_page=100&page=${page}`)
    if (!Array.isArray(batch)) throw new GitHubError('GitHub 回傳的格式不對。', true)
    repos.push(...batch)
    if (batch.length < 100) break
  }
  repos.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id)

  const projects = []
  for (const repo of repos.filter((r) => wanted(r, { siteRepos, siteUrl }))) {
    const base = `/repos/${user}/${encodeURIComponent(repo.name)}`
    const [languages, readme] = await Promise.all([
      get(`${base}/languages`, { optional: true }),
      get(`${base}/readme`, { accept: 'application/vnd.github.raw+json', optional: true }),
    ])
    // 剛建立的 repository，size 會暫時是 0，所以再看有沒有內容
    if (!repo.size && !readme && !Object.keys(languages ?? {}).length) continue
    projects.push(toProject(repo, languages ?? {}, readme ?? ''))
  }
  const noDescription = repos.filter((r) => !r.private && !r.fork && !r.archived && !clean(r.description)).map((r) => r.name)
  return { projects, noDescription }
}
