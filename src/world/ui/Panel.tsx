import { useId } from 'react'
import type { Exhibit } from '../../content/exhibits'
import { useSheet } from './sheet'

export type PanelProps = { exhibit: Exhibit; onClose: () => void; onProject: (slug: string) => void }

/** 展品的說明，放在畫面正中央 */
export function Panel({ exhibit: x, onClose, onProject }: PanelProps) {
  const { ref, close, dropping } = useSheet<HTMLElement>(onClose)
  const title = useId()
  const body = useId()
  return (
    <section ref={ref} className="w-ui w-sheet w-panel" data-drop={dropping} role="dialog" aria-labelledby={title} aria-describedby={body} tabIndex={-1}>
      <h2 id={title}>{x.title}</h2>
      <p className="w-panel-name">{x.name}</p>
      <div className="w-panel-body" id={body} key={x.id}>{x.body.map((t) => <p key={t}>{t}</p>)}</div>
      <div className="w-row">
        {x.project && <button className="w-btn" onClick={() => onProject(x.project!)}>看完整專案</button>}
        <button className={x.project ? 'w-btn w-quiet' : 'w-btn'} onClick={close}>關閉</button>
      </div>
    </section>
  )
}
