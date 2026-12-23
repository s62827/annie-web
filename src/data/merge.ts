/** 專案的合併規則。獨立成一個檔案，方便測試 */
import type { Project } from '../content/projects'

const repoKey = (url?: string) => url?.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/(\.git)?\/*$/, '')

/**
 * 自己寫的專案在前（Neon 有就用 Neon，沒有才用本機），GitHub 的接在後面。
 * 同一個 repository 已經有自己寫的版本時，不再列出 GitHub 的版本。
 */
export function mergeProjects(db: Project[], local: Project[], github: Project[]): Project[] {
  const written = db.length ? db : local
  const byRepo = new Map(github.map((p) => [repoKey(p.repo), p]))
  const own = written.map((p): Project => {
    const language = p.language ?? (p.repo ? byRepo.get(repoKey(p.repo))?.language : undefined)
    // 大標題的斷行可以不填，沒填就用專案名稱
    const titleLines = p.titleLines?.length ? p.titleLines : [p.title]
    return { ...p, titleLines, source: db.length ? 'db' : 'local', ...(language && { language }) }
  })

  const repos = new Set(own.map((p) => repoKey(p.repo)).filter(Boolean))
  const slugs = new Set(own.map((p) => p.slug))
  const rest: Project[] = []
  for (const p of github) {
    if (repos.has(repoKey(p.repo))) continue
    let slug = p.slug
    for (let n = 1; slugs.has(slug); n++) slug = n === 1 ? `gh-${p.slug}` : `gh-${p.slug}-${n}`
    slugs.add(slug)
    rest.push({ ...p, slug, source: 'github' })
  }
  return [...own, ...rest]
}
