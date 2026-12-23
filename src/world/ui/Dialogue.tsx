import { useEffect, useMemo, useRef, useState } from 'react'
import type { Resident, Topic } from '../../content/residents'
import { useSettings } from '../settings'
import { keyLabel } from './keys'
import { still, useSheet } from './sheet'

export type DialogueProps = {
  resident: Resident
  onClose: () => void
  onProject: (slug: string) => void
  onBoard: () => void
  onContact: () => void
  onAsk?: (topic: Topic) => void
  /** 開始說一句話時呼叫，letters 是字數；離開時給 0，用來配說話聲 */
  onLine?: (letters: number) => void
}

/** 這次造訪問過的題目，走開再回來還記得 */
const heard = new Set<string>()

/** 換居民就是一段新的對話 */
export function Dialogue(props: DialogueProps) {
  return <Talk key={props.resident.id} {...props} />
}

type Line = { pages: string[]; page: number; topic: Topic | null; bye: boolean; done: boolean; turn: number }

function Talk({ resident: r, onClose, onProject, onBoard, onContact, onAsk, onLine }: DialogueProps) {
  const { act } = useSettings().keys
  const [line, setLine] = useState<Line>(() => ({ pages: [r.hello], page: 0, topic: null, bye: false, done: still(), turn: 0 }))
  const { pages, page, topic, bye, done, turn } = line
  const text = pages[page]
  const last = page === pages.length - 1
  /** 還有話沒說完，或正在道別：左下角留著「繼續」 */
  const talking = !done || !last
  const id = (t: Topic) => `${r.id}/${t.ask}`

  const say = (next: Partial<Line>) => setLine((l) => ({ ...l, page: 0, done: still(), turn: l.turn + 1, ...next }))
  const farewell = () => (bye ? close() : say({ pages: [r.bye], topic: null, bye: true }))
  const ask = (t: Topic) => {
    heard.add(id(t))
    onAsk?.(t)
    say({ pages: t.answer, topic: t, bye: false })
  }
  const advance = () => {
    if (!done) setLine((l) => ({ ...l, done: true }))
    else if (!last) say({ page: page + 1 })
    else if (bye) close()
  }
  const { ref, close, mine, dropping } = useSheet<HTMLElement>(onClose, () => farewell())

  // 逐字顯示：標點後面停一下，像在說話
  const words = useMemo(() => {
    let at = 0
    return (text.match(/[\w.,/+-]+|./gu) ?? []).map((w) => {
      const from = at
      at += /[。！？：]/.test(w) ? 240 : /[，、；]/.test(w) ? 130 : 32
      return { w, from }
    })
  }, [text])
  useEffect(() => {
    if (done) return
    const t = setTimeout(() => setLine((l) => ({ ...l, done: true })), words[words.length - 1].from + 200)
    return () => clearTimeout(t)
  }, [turn, done])

  // 焦點：說話時在「繼續」，說完移到下一個還沒問的問題，全部問完就移到結束對話
  const next = useRef<HTMLButtonElement>(null)
  const exit = useRef<HTMLButtonElement>(null)
  const asks = useRef<HTMLUListElement>(null)
  const focusAsk = () => {
    const i = r.topics.findIndex((t) => !heard.has(id(t)))
    const to = i < 0 ? exit.current : asks.current!.querySelectorAll('button')[i]
    to?.focus({ preventScroll: true })
  }
  useEffect(() => { if (mine()) next.current?.focus({ preventScroll: true }) }, [turn])
  useEffect(() => { onLine?.(pages[page].length) }, [turn])
  useEffect(() => () => onLine?.(0), [])
  useEffect(() => {
    const at = document.activeElement
    if (!talking && !bye && (at === document.body || at === ref.current)) focusAsk()
  }, [talking])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!mine()) return
      const at = document.activeElement
      const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key]
      if (step) {
        e.preventDefault()
        const all = [...ref.current!.querySelectorAll('button')]
        const i = all.indexOf(at as HTMLButtonElement)
        i < 0 ? focusAsk() : all[(i + step + all.length) % all.length].focus()
      } else if (e.key === ' ' || e.key === 'Enter') {
        // 按住不放不連續觸發；焦點在按鈕上時交給瀏覽器
        if (e.repeat) return e.preventDefault()
        if (at instanceof HTMLButtonElement) return
        e.preventDefault()
        talking || bye ? advance() : focusAsk()
      } else if (e.code === act && !e.repeat) {
        // 互動鍵改成別的鍵時，也能用它繼續對話
        e.preventDefault()
        at instanceof HTMLButtonElement ? at.click() : talking || bye ? advance() : focusAsk()
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  // 報讀：每一句完整唸一次，不逐字唸。先清空，重問同一題才會再唸
  const [live, setLive] = useState('')
  useEffect(() => {
    setLive('')
    const t = setTimeout(() => setLive(text), 90)
    return () => clearTimeout(t)
  }, [turn])

  const then = done && last ? topic?.then : undefined
  return (
    <section
      ref={ref} className="w-ui w-sheet w-talk" data-drop={dropping} data-talking={talking || bye ? '' : undefined}
      role="dialog" aria-label={`和${r.name}聊天`} tabIndex={-1}
      onClick={(e) => !(e.target as Element).closest('button, .w-asks') && advance()}
    >
      <h2 className="w-who">{r.name}<span>{r.job}</span></h2>
      <div className="w-say">
        <p key={turn} aria-hidden="true" data-done={done ? '' : undefined}>
          {words.map(({ w, from }, i) => <span key={i} style={{ animationDelay: `${from}ms` }}>{w}</span>)}
        </p>
        <p className="w-hide" aria-live="polite">{live}</p>
        <div className="w-row">
          {(talking || bye) && (
            <button ref={next} className="w-btn" onClick={bye ? close : advance}>
              {bye ? '繼續走走' : '繼續'}<kbd className="w-key">{keyLabel(act)}</kbd>
            </button>
          )}
          {then && (
            <button
              className="w-btn"
              onClick={() => (then.project ? onProject(then.project) : then.board ? onBoard() : onContact())}
            >
              {then.label}
            </button>
          )}
        </div>
      </div>
      <ul className="w-asks" ref={asks} aria-label="可以問的問題">
        {r.topics.map((t) => {
          const old = heard.has(id(t))
          return (
            <li key={t.ask}>
              <button data-old={old ? '' : undefined} aria-current={t === topic ? 'true' : undefined} onClick={() => ask(t)}>
                {t.ask}{old && <small>問過了</small>}
              </button>
            </li>
          )
        })}
      </ul>
      {!bye && <button ref={exit} className="w-btn w-quiet w-exit" onClick={farewell}>結束對話</button>}
    </section>
  )
}
