import { useId } from 'react'
import { useSheet } from './sheet'

export type ContactCardProps = { contacts: { label: string; href: string }[]; onClose: () => void }

/** 船長遞來的明信片：每一行地址就是一個連結 */
export function ContactCard({ contacts, onClose }: ContactCardProps) {
  const { ref, close, dropping } = useSheet<HTMLElement>(onClose)
  const title = useId()
  const open = contacts.filter((c) => c.href)
  return (
    <section ref={ref} className="w-ui w-card" data-drop={dropping} role="dialog" aria-labelledby={title} tabIndex={-1}>
      <Stamp />
      <h2 id={title}>聯絡 Annie</h2>
      {open.length ? (
        <ul>
          {open.map((c) => (
            <li key={c.label}>
              <a href={c.href} {...(/^https?:/.test(c.href) && { target: '_blank', rel: 'noreferrer' })}>
                <span>{c.label}</span>
                <span>{c.href.replace(/^(mailto:|https?:\/\/(www\.)?)/, '').replace(/\/$/, '')}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p>Annie 還沒把聯絡方式放上來。</p>
      )}
      <button className="w-btn w-quiet" onClick={close}>關閉</button>
    </section>
  )
}

function Stamp() {
  return (
    <svg className="w-stamp" viewBox="0 0 72 86" aria-hidden="true">
      <path d="M0 0H72V86H0Z" fill="#8fcbe2" />
      <path d="M0 86V56L20 47 46 45 72 55V86Z" fill="#2b86ab" />
      <path d="M0 62 14 50 34 47 28 64 0 76Z" fill="#8cc79a" />
      <path d="M34 47 28 64 44 58 52 47Z" fill="#5fa377" />
      <path d="M28 64 0 76V86H40Z" fill="#23749a" />
      <path d="M42 18 42 58 24 55Z" fill="#fffaf4" />
      <path d="M45 24 45 58 62 54Z" fill="#e4654f" />
      <path d="M20 60 66 58 58 70H29Z" fill="#8a4a3a" />
      <path d="M44 59 66 58 58 70H44Z" fill="#6b3529" />
      <path d="M50 14 56 11 64 12 68 16 60 19 52 18Z" fill="#fff" />
    </svg>
  )
}
