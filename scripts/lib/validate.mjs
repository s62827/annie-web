// 檢查從資料庫讀到的內容。欄位、型別和長度都要符合，否則不寫入 content.json。

class Problem extends Error {}
const fail = (where, why) => { throw new Problem(`${where}：${why}`) }

const text = (max, { empty = false } = {}) => (v, at) => {
  if (typeof v !== 'string') fail(at, '應該是文字')
  if (!empty && !v.trim()) fail(at, '不能空白')
  if (v.length > max) fail(at, `超過 ${max} 字`)
  // 換行和定位以外的控制字元多半是貼上時帶進來的
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)) fail(at, '含有看不見的控制字元')
  return v.replaceAll('\r\n', '\n')
}
const list = (item, max) => (v, at) => {
  if (!Array.isArray(v)) fail(at, '應該是陣列')
  if (v.length > max) fail(at, `超過 ${max} 項`)
  return v.map((x, i) => item(x, `${at} 第 ${i + 1} 項`))
}
const object = (shape, optional = []) => (v, at) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail(at, '應該是物件')
  for (const k of Object.keys(v)) if (!(k in shape)) fail(at, `多了不認得的欄位 ${k}`)
  const out = {}
  for (const [k, check] of Object.entries(shape)) {
    if (v[k] === undefined && optional.includes(k)) continue
    out[k] = check(v[k], `${at} ${k}`)
  }
  return out
}
const slug = (v, at) => (/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && v.length <= 80 ? v : fail(at, '只能用小寫英文、數字和連字號'))
const time = (v, at) => (v instanceof Date && !Number.isNaN(+v) ? v.toISOString() : fail(at, '不是有效的時間'))
const href = (v, at) => {
  if (v === '') return v
  if (typeof v !== 'string' || !URL.canParse(v) || !['https:', 'mailto:'].includes(new URL(v).protocol))
    fail(at, '要留空，或以 https:// 或 mailto: 開頭')
  return v
}

const line = text(200)
const paragraph = text(2000)
// 可以留空的欄位，沒有填也補成空字串
const blank = (v = '', at) => text(2000, { empty: true })(v, at)

const project = object({
  slug, title: text(120), titleLines: list(line, 6), summary: text(2000), role: line, period: line, stack: list(line, 40),
  scale: list(object({ value: line, label: line }), 12),
  work: list(object({ title: line, body: paragraph, status: blank }, ['status']), 30),
  challenges: list(object({ title: line, problem: paragraph, approach: paragraph }), 30),
  repo: href, demo: href,
  updatedAt: time,
}, ['repo', 'demo'])
const post = object({ slug, title: text(120), summary: text(300), publishedAt: time, updatedAt: time, body: text(200_000) })
const profile = object({
  about: text(1000, { empty: true }),
  education: list(object({ school: line, degree: blank, period: blank }), 20),
  experience: list(object({ company: blank, title: blank, period: line, body: blank }), 30),
  aboutMe: list(text(500), 30),
  contacts: list(object({ label: line, href }, ['href']), 12),
})
const topic = (residents) => object({
  resident: (v, at) => (residents.includes(v) ? v : fail(at, `沒有「${v}」這位居民，可以用的有 ${residents.join('、')}`)),
  ask: text(40),
  answer: list(text(300), 12),
})

/** 每一筆用自己的名稱回報問題，方便在 Neon 找到是哪一列 */
const rows = (check, name, key) => (items) => items.map((x) => check(x, `${name}「${x[key]}」`))

export function validate(raw, residents) {
  try {
    return {
      ok: {
        projects: rows(project, '專案', 'slug')(raw.projects),
        posts: rows(post, '文章', 'slug')(raw.posts),
        profile: raw.profile && profile(raw.profile, '個人資料'),
        residentTopics: rows(topic(residents), '居民問答', 'ask')(raw.residentTopics),
      },
    }
  } catch (e) {
    if (e instanceof Problem) return { problem: e.message }
    throw e
  }
}
