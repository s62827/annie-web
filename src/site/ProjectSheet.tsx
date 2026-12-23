import { useEffect, useRef } from 'react'
import { gsap } from 'gsap'
import type { Project } from '../data'
import { reducedMotion } from './query'
import { useDialog } from './useDialog'

export function ProjectSheet({ project: p, onClose }: { project: Project; onClose: () => void }) {
  const el = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLElement>(null)
  useDialog(el, onClose)
  useEffect(() => {
    if (reducedMotion()) return
    const t = gsap.fromTo(sheet.current, { y: '55vh', autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1.1, delay: 0.25, ease: 'expo.out', clearProps: 'transform' })
    return () => { t.revert() }
  }, [])
  return (
    <div className="s-sheet" ref={el} role="dialog" aria-modal="true" aria-label={p.title} tabIndex={-1}>
      <button className="s-close" onClick={onClose}>回到星球</button>
      <article ref={sheet}>
        <header>
          <h2>{p.titleLines.map((l) => <span key={l}>{l}</span>)}</h2>
          <div>
            <p>{p.summary}</p>
            <dl>
              {p.role && <div><dt>角色</dt><dd>{p.role}</dd></div>}
              {p.period && <div><dt>期間</dt><dd>{p.period}</dd></div>}
              {p.stack.length > 0 && <div><dt>技術</dt><dd>{p.stack.join('、')}</dd></div>}
            </dl>
            {(p.repo || p.demo) && (
              <p className="s-links">
                {p.demo && <a href={p.demo} target="_blank" rel="noopener noreferrer">打開網站</a>}
                {p.repo && <a href={p.repo} target="_blank" rel="noopener noreferrer">看 GitHub</a>}
              </p>
            )}
          </div>
        </header>
        {p.scale.length > 0 && <ul className="s-scale">
          {p.scale.map((s) => (<li key={s.value}><strong>{s.value}</strong><span>{s.label}</span></li>))}
        </ul>}
        {p.work.length > 0 && <section>
          <h3>我負責的部分</h3>
          <ul>{p.work.map((w) => (<li key={w.title}><h4>{w.title}</h4><p>{w.body}{w.status && <small>{w.status}</small>}</p></li>))}</ul>
        </section>}
        {p.challenges.length > 0 && <section>
          <h3>解決過的難題</h3>
          <ul>{p.challenges.map((c) => (<li key={c.title}><h4>{c.title}</h4><p>{c.problem}</p><p>{c.approach}</p></li>))}</ul>
        </section>}
      </article>
    </div>
  )
}
