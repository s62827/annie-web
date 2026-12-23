/** 專案、文章和 404 的靜態頁。建置時由 render.tsx 轉成 HTML，瀏覽器不需要執行 JavaScript */
import type { ReactNode } from 'react'
import { postUrl, projectUrl, projects, site, type Post, type Project } from '../data'
import { Markdown } from './markdown'

export type Meta = {
  title: string
  description: string
  /** 站內路徑，前後都有斜線。404 沒有固定網址，所以留空 */
  path?: string
  article?: { published: string; modified: string }
}
export type Env = { siteUrl: string | null; css: string }

export const ogImage = { path: '/og.png', width: 1200, height: 630, alt: `${site.name}，${site.role}` }

/** 分享預覽和搜尋引擎用的標籤。沒有 SITE_URL 時不輸出需要完整網址的項目 */
export function MetaTags({ title, description, path, article, siteUrl }: Meta & { siteUrl: string | null }) {
  const url = siteUrl && path ? siteUrl + path : null
  return (
    <>
      {url && <link rel="canonical" href={url} />}
      <meta property="og:type" content={article ? 'article' : 'website'} />
      <meta property="og:site_name" content={site.name} />
      <meta property="og:locale" content="zh_TW" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      {url && <meta property="og:url" content={url} />}
      {article && <meta property="article:published_time" content={article.published} />}
      {article && <meta property="article:modified_time" content={article.modified} />}
      {siteUrl && (
        <>
          <meta property="og:image" content={siteUrl + ogImage.path} />
          <meta property="og:image:width" content={String(ogImage.width)} />
          <meta property="og:image:height" content={String(ogImage.height)} />
          <meta property="og:image:alt" content={ogImage.alt} />
          <meta name="twitter:image" content={siteUrl + ogImage.path} />
          <meta name="twitter:image:alt" content={ogImage.alt} />
        </>
      )}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
    </>
  )
}

function Shell({ meta, env, heading, lead, children }: { meta: Meta; env: Env; heading: ReactNode; lead?: ReactNode; children: ReactNode }) {
  const contacts = site.contacts.filter((c) => c.href)
  return (
    <html lang="zh-Hant-TW">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{meta.title}</title>
        <meta name="description" content={meta.description} />
        {!meta.path && <meta name="robots" content="noindex" />}
        <meta name="theme-color" content="#86cbe6" />
        <MetaTags {...meta} siteUrl={env.siteUrl} />
        <link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="stylesheet" href={env.css} />
      </head>
      <body>
        <a className="skip" href="#content">跳到內容</a>
        <header className="sky">
          <nav aria-label="主選單">
            <a className="name" href="/">{site.name}</a>
            <a href="/blog/" aria-current={meta.path === '/blog/' ? 'page' : undefined}>部落格</a>
            <a className="pill" href="/">回到星球</a>
          </nav>
          <div className="intro">
            <h1>{heading}</h1>
            {lead}
          </div>
        </header>
        <main id="content" tabIndex={-1}>{children}</main>
        <footer>
          <p>{site.name}，{site.role}</p>
          {contacts.length > 0 && <ul>{contacts.map((c) => <li key={c.label}><a rel="me" href={c.href}>{c.label}</a></li>)}</ul>}
          <a className="pill" href="/">回到星球</a>
        </footer>
      </body>
    </html>
  )
}

const plainUrl = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')

export function ProjectPage({ project: p, env }: { project: Project; env: Env }) {
  const others = projects.filter((x) => x.slug !== p.slug)
  return (
    <Shell
      env={env}
      meta={{ title: `${p.title}｜${site.name} 的小行星`, description: p.summary, path: projectUrl(p.slug) }}
      heading={p.titleLines.map((l) => <span key={l}>{l}</span>)}
    >
      <div className="about">
        <p className="lead">{p.summary}</p>
        <dl>
          {p.role && <div><dt>角色</dt><dd>{p.role}</dd></div>}
          {p.period && <div><dt>期間</dt><dd>{p.period}</dd></div>}
          {p.stack.length > 0 && <div><dt>技術</dt><dd>{p.stack.join('、')}</dd></div>}
          {p.demo && <div><dt>成品</dt><dd><a href={p.demo} rel="noopener">{plainUrl(p.demo)}</a></dd></div>}
          {p.repo && <div><dt>程式碼</dt><dd><a href={p.repo} rel="noopener">{plainUrl(p.repo)}</a></dd></div>}
        </dl>
      </div>
      {p.scale.length > 0 && (
        <ul className="scale">{p.scale.map((s) => <li key={s.label}><strong>{s.value}</strong><span>{s.label}</span></li>)}</ul>
      )}
      {p.work.length > 0 && (
        <section>
          <h2>{site.name} 負責的部分</h2>
          <ul>{p.work.map((w) => <li key={w.title}><h3>{w.title}</h3><p>{w.body}</p>{w.status && <p className="status">{w.status}</p>}</li>)}</ul>
        </section>
      )}
      {p.challenges.length > 0 && (
        <section>
          <h2>解決過的難題</h2>
          <ul>{p.challenges.map((c) => <li key={c.title}><h3>{c.title}</h3><p>{c.problem}</p><p className="approach">{c.approach}</p></li>)}</ul>
        </section>
      )}
      {others.length > 0 && (
        <section>
          <h2>其他專案</h2>
          <ul>{others.map((o) => <li key={o.slug}><h3><a href={projectUrl(o.slug)}>{o.title}</a></h3><p>{o.summary}</p></li>)}</ul>
        </section>
      )}
    </Shell>
  )
}

const day = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: 'numeric', day: 'numeric' })
function When({ iso }: { iso: string }) {
  const [y, m, d] = ['year', 'month', 'day'].map((t) => day.formatToParts(new Date(iso)).find((x) => x.type === t)!.value)
  return <time dateTime={iso}>{`${y} 年 ${m} 月 ${d} 日`}</time>
}

export function BlogPage({ posts, env }: { posts: Post[]; env: Env }) {
  return (
    <Shell
      env={env}
      meta={{ title: `部落格｜${site.name} 的小行星`, description: `${site.role}者 ${site.name} 的文章。`, path: '/blog/' }}
      heading={`${site.name} 的部落格`}
    >
      {posts.length ? (
        <ul className="posts">
          {posts.map((p) => (
            <li key={p.slug}>
              <When iso={p.publishedAt} />
              <h2><a href={postUrl(p.slug)}>{p.title}</a></h2>
              <p>{p.summary}</p>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <h2>還沒有發表的文章</h2>
          <p>{site.name} 的第一篇文章發表後，會出現在這裡。</p>
          <p>現在可以先看 {site.name} 做的專案：</p>
          <ul>{projects.map((p) => <li key={p.slug}><a href={projectUrl(p.slug)}>{p.title}</a></li>)}</ul>
        </div>
      )}
    </Shell>
  )
}

export function PostPage({ post, body, env }: { post: Post; body: string; env: Env }) {
  return (
    <Shell
      env={env}
      meta={{
        title: `${post.title}｜${site.name} 的小行星`, description: post.summary, path: postUrl(post.slug),
        article: { published: post.publishedAt, modified: post.updatedAt },
      }}
      heading={post.title}
      lead={<p className="when"><When iso={post.publishedAt} />，{site.name}</p>}
    >
      <article className="prose">
        <Markdown source={body} />
      </article>
      <p className="more"><a href="/blog/">看所有文章</a></p>
    </Shell>
  )
}

export function NotFoundPage({ env }: { env: Env }) {
  return (
    <Shell env={env} meta={{ title: `找不到頁面｜${site.name} 的小行星`, description: '這個網址沒有內容。' }} heading="找不到這個頁面">
      <div className="empty">
        <h2>這個網址沒有內容</h2>
        <p>網址可能打錯了，或是頁面已經移除。可以從這裡繼續：</p>
        <ul>
          <li><a href="/">回到星球</a></li>
          <li><a href="/blog/">部落格</a></li>
          {projects.map((p) => <li key={p.slug}><a href={projectUrl(p.slug)}>{p.title}</a></li>)}
        </ul>
      </div>
    </Shell>
  )
}
