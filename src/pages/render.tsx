/** 把所有靜態頁轉成檔案內容。只在建置時由 scripts/prerender.mjs 呼叫 */
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { postUrl, posts, projectUrl, projects, site } from '../data'
import { bodies } from '../data/content.json'
import { BlogPage, MetaTags, NotFoundPage, PostPage, ProjectPage, type Env } from './pages'

const html = (page: ReactElement) => `<!doctype html>\n${renderToStaticMarkup(page)}\n`
const xml = (s: string) => s.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`)

export function renderSite(env: Env): Record<string, string> {
  const files: Record<string, string> = {
    'blog/index.html': html(<BlogPage posts={posts} env={env} />),
    '404.html': html(<NotFoundPage env={env} />),
  }
  for (const p of projects) files[`${projectUrl(p.slug).slice(1)}index.html`] = html(<ProjectPage project={p} env={env} />)
  for (const p of posts)
    files[`${postUrl(p.slug).slice(1)}index.html`] = html(<PostPage post={p} body={(bodies as Record<string, string>)[p.slug]} env={env} />)

  files['robots.txt'] = `User-agent: *\nAllow: /\n${env.siteUrl ? `\nSitemap: ${env.siteUrl}/sitemap.xml\n` : ''}`
  if (env.siteUrl) {
    const urls: [path: string, changed?: string][] = [
      ['/'],
      ['/blog/', posts.map((p) => p.updatedAt).sort().at(-1)],
      ...projects.map((p): [string, string?] => [projectUrl(p.slug), (p as { updatedAt?: string }).updatedAt]),
      ...posts.map((p): [string, string] => [postUrl(p.slug), p.updatedAt]),
    ]
    files['sitemap.xml'] = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(([path, changed]) => `  <url><loc>${xml(env.siteUrl + path)}</loc>${changed ? `<lastmod>${changed}</lastmod>` : ''}</url>`),
      '</urlset>\n',
    ].join('\n')
  }
  return files
}

/** 星球首頁由 Vite 產生，這裡只補上分享預覽和 canonical */
export const homeTags = (siteUrl: string | null) =>
  renderToStaticMarkup(
    <MetaTags siteUrl={siteUrl} path="/" title={`${site.name}，${site.role}`} description={site.statement.join('')} />,
  )
