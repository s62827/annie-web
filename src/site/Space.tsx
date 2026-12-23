import { useSyncExternalStore, type ReactNode, type RefObject } from 'react'
import { postIdeas, posts, postUrl, projects, reservedSlots, site } from '../data'
import { useScenes } from './useScenes'

const shortScreen = matchMedia('(max-height: 480px)')
const watchShort = (f: () => void) => { shortScreen.addEventListener('change', f); return () => shortScreen.removeEventListener('change', f) }

const nav = ['首頁', '關於', '我的專案', '部落格', '聯絡']

/** 從太空看星球：一般網頁的部分，捲動換場 */
export function Space({ hidden, flat = false, pins, onStage, onProject, onMenu, land }: {
  hidden: boolean
  /** 沒有 3D 時，專案改用清單列出來 */
  flat?: boolean
  pins: RefObject<(HTMLElement | null)[]>
  onStage: (stage: number) => void
  onProject: (slug: string) => void
  onMenu: () => void
  land?: ReactNode
}) {
  // 橫拿手機時畫面太矮，標籤會蓋到標題，改用清單
  const short = useSyncExternalStore(watchShort, () => shortScreen.matches)
  const { scenes, track, active, jump } = useScenes(nav.length, onStage)
  const scene = (i: number) => ({
    ref: (el: HTMLElement | null) => { scenes.current[i] = el },
    className: 's-scene',
    inert: hidden || active !== i ? true : undefined,
  })
  return (
    <div className="s-space" data-hidden={hidden ? '' : undefined}>
      <div ref={track} aria-hidden="true" />
      <header className="s-nav" inert={hidden ? true : undefined}>
        <button className="s-name" onClick={() => jump(0)}>{site.name}</button>
        <nav aria-label="主選單">
          {nav.map((label, i) => (
            <button key={label} onClick={() => jump(i)} aria-current={active === i ? 'page' : undefined}>{label}</button>
          ))}
          <button className="s-menu" onClick={onMenu}>選單</button>
        </nav>
      </header>
      <div className="s-dots" aria-hidden="true">
        {nav.map((label, i) => <button key={label} tabIndex={-1} data-on={active === i ? '' : undefined} onClick={() => jump(i)} />)}
      </div>

      <main>
        <section {...scene(0)}>
          <div className="s-home">
            <h1>你好，<br />我是 {site.name}。</h1>
            <p className="s-lead">{site.statement.map((l) => <span key={l}>{l}</span>)}</p>
            <p>{site.role}</p>
            {land}
          </div>
        </section>

        <section {...scene(1)}>
          <div className="s-about">
            <h2>{site.about}</h2>
            <ul>
              {site.skills.map((s) => (
                <li key={s.title}><h3>{s.title}</h3><p>{s.body}</p><p className="s-tools">{s.tools}</p></li>
              ))}
            </ul>
          </div>
        </section>

        <section {...scene(2)}>
          <div className="s-projects">
            <h2>我的專案</h2>
            <p>每個專案是星球上的一座建築，旁邊整好的地留給接下來的作品。</p>
            {(flat || short || projects.length > 3) && (
              <ul className="s-more" aria-label={flat || short ? '所有專案' : '其他專案'}>
                {projects.slice(flat || short ? 0 : 3).map((p) => <li key={p.slug}><button onClick={() => onProject(p.slug)}>{p.title}</button></li>)}
              </ul>
            )}
          </div>
        </section>

        <section {...scene(3)}>
          <div className="s-blog">
            <h2>部落格</h2>
            {posts.length > 0 ? (
              <>
                <ul>{posts.slice(0, 3).map((p) => (<li key={p.slug}><h3><a href={postUrl(p.slug)}>{p.title}</a></h3><p>{p.summary}</p></li>))}</ul>
                {posts.length > 3 && <p><a href="/blog/">看全部 {posts.length} 篇文章</a></p>}
              </>
            ) : (
              <>
                <p>文章準備中，先放三個暫定題目。</p>
                <ul>{postIdeas.map((p) => (<li key={p.title}><h3>{p.title}</h3><p>{p.note}</p></li>))}</ul>
              </>
            )}
          </div>
        </section>

        <section {...scene(4)}>
          <footer className="s-contact">
            <h2>走到這裡，<br />來打聲招呼吧。</h2>
            <ul>
              {site.contacts.filter((c) => c.href).map((c) => (
                <li key={c.label}><a href={c.href} rel="me noopener" target={c.href.startsWith('http') ? '_blank' : undefined}>{c.label}</a></li>
              ))}
            </ul>
            <p>{site.name}，{site.role}</p>
          </footer>
        </section>
      </main>

      <div className="s-pins" inert={hidden || active !== 2 ? true : undefined}>
        {projects.map((p, i) => (
          <button key={p.slug} ref={(el) => { pins.current[i] = el }} className="s-pin" onClick={() => onProject(p.slug)}>{p.title}</button>
        ))}
        {Array.from({ length: reservedSlots }, (_, i) => (
          <span key={i} ref={(el) => { pins.current[projects.length + i] = el }} className="s-pin s-empty">{i === 0 ? '下一個專案' : '再下一個'}</span>
        ))}
      </div>
    </div>
  )
}
