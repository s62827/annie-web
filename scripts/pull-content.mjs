// 建置前讀取內容，寫成 src/data/content.json。來源有兩個，各自獨立：
//   Neon    已發布的專案、文章、個人資料、居民問答（DATABASE_URL）
//   GitHub  公開而且有說明的 repository（GITHUB_USER）
//
// 沒有 DATABASE_URL，或連不到其中一個來源：那一部分保留上次的內容，建置繼續。
// 內容不符合格式、帳號設定錯誤：整個檔案維持原樣，並讓建置失敗。
// CONTENT_STRICT=1（部署平台用）：有設定卻連不到時也失敗，避免用舊內容蓋掉線上版本。
import { readFile, rename, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { connect, explain, isConfigError, isConnectionError, readTarget } from './lib/db.mjs'
import { fetchGitHub } from './lib/github.mjs'
import { load } from './lib/load.mjs'
import { validate } from './lib/validate.mjs'

const file = fileURLToPath(new URL('../src/data/content.json', import.meta.url))
const strict = process.env.CONTENT_STRICT === '1'
const deadline = 60_000

const read = async () => {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return null
  }
}

const when = (iso) => new Date(iso).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', dateStyle: 'long', timeStyle: 'short', hour12: false })
const keptDb = (old) =>
  old.source === 'local'
    ? '還沒有從資料庫讀取過內容，使用 src/content 裡的本機內容。'
    : `保留 ${when(old.pulledAt)} 的內容（${old.projects.length} 個專案、${old.posts.length} 篇文章）。`

async function query(sql) {
  // 同一個唯讀交易，四個查詢看到的是同一個時間點
  return sql.begin('isolation level repeatable read read only', async (tx) => {
    const [{ can_write: canWrite }] = await tx`select has_table_privilege('public.posts', 'insert') as can_write`
    const projects = await tx`
      select slug, title, title_lines as "titleLines", summary, role, period, stack, scale, work, challenges, repo, demo, updated_at as "updatedAt"
      from public.published_projects order by sort_order, id`
    const posts = await tx`
      select slug, title, summary, published_at as "publishedAt", updated_at as "updatedAt", body
      from public.published_posts order by published_at desc, id desc`
    const [profile = null] = await tx`
      select about, education, experience, about_me as "aboutMe", contacts from public.published_profile`
    const residentTopics = await tx`
      select resident, ask, answer from public.published_resident_topics order by resident, sort_order, id`
    return { canWrite, projects, posts, profile, residentTopics }
  })
}

async function fetchContent(target) {
  // Neon 閒置後第一次連線要先喚醒，所以重試幾次
  for (let attempt = 1; ; attempt++) {
    const sql = connect(target)
    let connected = false
    let timer
    try {
      const late = new Promise((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error('資料庫太久沒有回應'), { code: 'DEADLINE' })), deadline)
      })
      const work = sql`select 1`.then(() => { connected = true }).then(() => query(sql))
      return await Promise.race([work, late])
    } catch (e) {
      const unreachable = !isConfigError(e) && (!connected || isConnectionError(e))
      if (!unreachable || attempt === 3) throw Object.assign(new Error(explain(e, target)), { unreachable })
      await new Promise((r) => setTimeout(r, attempt * 1500))
    } finally {
      clearTimeout(timer)
      await sql.end({ timeout: 2 }).catch(() => {})
    }
  }
}

/** 回傳新的資料庫內容，或 null 代表沿用上次的 */
async function pullDatabase(old) {
  const target = readTarget('DATABASE_URL')
  if (!target) {
    console.log(`沒有設定 DATABASE_URL，不讀取資料庫。${keptDb(old)}`)
    return null
  }
  let raw
  try {
    raw = await fetchContent(target)
  } catch (e) {
    if (!e.unreachable) throw e
    console.warn(`連不到資料庫：${e.message}\n${keptDb(old)}`)
    if (strict) throw new Error('CONTENT_STRICT=1，停止建置，線上版本維持不變。')
    return null
  }
  if (raw.canWrite) console.warn('注意：DATABASE_URL 的角色可以修改資料。建置只需要唯讀角色 web_build。')

  const residents = raw.residentTopics.length ? (await load('src/content/residents.ts')).residents.map((r) => r.id) : []
  const { ok, problem } = validate(raw, residents)
  if (problem) throw new Error(`資料庫裡的內容有問題，請在 Neon 修正。${problem}`)

  const { posts, projects, ...rest } = ok
  console.log(`資料庫：${projects.length} 個專案、${posts.length} 篇文章、${rest.residentTopics.length} 則居民問答。`)
  return {
    source: 'neon',
    // 空白的網址不寫進檔案
    projects: projects.map(({ repo, demo, ...p }) => ({ ...p, ...(repo && { repo }), ...(demo && { demo }) })),
    ...rest,
    posts: posts.map(({ body, ...meta }) => meta),
    // 內文分開放，星球頁面只會打包文章清單
    bodies: Object.fromEntries(posts.map((p) => [p.slug, p.body])),
  }
}

/** 回傳新的 GitHub 專案，或 null 代表沿用上次的 */
async function pullGitHub(old) {
  const user = process.env.GITHUB_USER?.trim() ?? ''
  if (!user) {
    console.log('沒有設定 GITHUB_USER，不帶入 GitHub 專案。')
    return { user: '', projects: [] }
  }
  const { name } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  const siteUrl = (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`))?.trim()
  try {
    const { projects, noDescription } = await fetchGitHub({
      user,
      token: process.env.GITHUB_TOKEN?.trim(),
      siteRepos: [name, process.env.VERCEL_GIT_REPO_SLUG].filter(Boolean),
      siteUrl: siteUrl && URL.canParse(siteUrl) ? new URL(siteUrl).origin : undefined,
    })
    console.log(`GitHub：${projects.length} 個專案${projects.length ? `（${projects.map((p) => p.title).join('、')}）` : ''}。`)
    if (noDescription.length) console.log(`這些公開的 repository 沒有說明，所以沒有列出：${noDescription.join('、')}`)
    return { user, projects }
  } catch (e) {
    if (!e.unreachable) throw e
    // 換過帳號時，上次的內容是別人的，不能沿用
    const same = old.github.user.toLowerCase() === user.toLowerCase() && old.github.pulledAt
    console.warn(`沒有讀到 GitHub 專案：${e.message}${same ? `保留 ${when(old.github.pulledAt)} 的 ${old.github.projects.length} 個專案。` : '也沒有上次的內容可用。'}`)
    // 有上次的內容就沿用，不要因為 GitHub 的查詢次數用完而擋住整個建置；完全沒有內容時才停下來
    if (strict && !same) throw new Error('CONTENT_STRICT=1，停止建置，線上版本維持不變。')
    return same ? null : { user: '', projects: [] }
  }
}

/** 內容沒變就沿用原本的時間，檔案才不會每次建置都有差異 */
const stamp = (next, old) => {
  const same = JSON.stringify({ ...old, pulledAt: 0 }) === JSON.stringify({ ...next, pulledAt: 0 })
  return same ? old : next
}

async function main() {
  const old = await read()
  if (!old) throw new Error('找不到可用的檔案，請從版本控制還原。')
  old.github ??= { user: '', pulledAt: null, projects: [] }
  const { github: oldGitHub, ...oldDb } = old
  const now = new Date().toISOString()

  const db = await pullDatabase(old)
  const github = await pullGitHub(old)
  const { source, ...rest } = db ?? {}
  const content = {
    ...(db ? stamp({ source, pulledAt: now, ...rest }, oldDb) : oldDb),
    github: github ? stamp({ user: github.user, pulledAt: github.user ? now : null, projects: github.projects }, oldGitHub) : oldGitHub,
  }

  if (JSON.stringify(content) === JSON.stringify(old)) return console.log('內容沒有變動。')
  await writeFile(`${file}.tmp`, `${JSON.stringify(content, null, 2)}\n`)
  await rename(`${file}.tmp`, file)
  console.log('內容已更新。')
}

await main().catch((e) => {
  console.error(`內容沒有更新，src/data/content.json 維持原樣。${e.message}`)
  process.exitCode = 1
})
