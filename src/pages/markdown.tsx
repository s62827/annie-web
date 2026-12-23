/**
 * 小型 Markdown 轉換器。直接產生 React 元素，不經過 HTML 字串，
 * 所以內容裡的 HTML 一定會被轉義，顯示成文字。
 *
 * 支援：標題、段落、粗體、斜體、刪除線、行內程式碼、程式碼區塊、清單（可巢狀）、引用、表格、分隔線、連結、站內圖片。
 */
import type { ReactNode } from 'react'

const protocols = ['http:', 'https:', 'mailto:']

/** 只接受 http、https、mailto，以及 / 或 # 開頭的站內連結 */
export function safeUrl(raw: string): string | null {
  // 瀏覽器會忽略網址裡的控制字元，也會把 \ 當成 /，先擋掉
  if (/[\u0000-\u0020\u007f\\]/.test(raw)) return null
  if (/^(\/(?!\/)|#)/.test(raw)) return raw
  if (!URL.canParse(raw)) return null
  return protocols.includes(new URL(raw).protocol) ? raw : null
}

/* ------------------------------------------------------------ 行內 */

const inlineToken =
  /\\([\\`*_{}[\]()#+\-.!|~>])|(`+)([^`]|[^`][\s\S]*?[^`])\2(?!`)|(!?)\[([^\[\]]*(?:\[[^\[\]]*\][^\[\]]*)*)\]\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*)(?:\s+"([^"]*)")?\)|<((?:https?:\/\/|mailto:)[^\s<>]+)>|\*\*(?=\S)([\s\S]*?\S)\*\*|~~(?=\S)([\s\S]*?\S)~~|\*(?=[^\s*])([^*]*?[^\s*])\*|(?<![\p{L}\p{N}_])_(?=\S)([^_]*?\S)_(?![\p{L}\p{N}_])/u

export function inline(src: string, depth = 0): ReactNode[] {
  const out: ReactNode[] = []
  let rest = src
  while (rest) {
    const m = depth < 6 ? inlineToken.exec(rest) : null
    if (!m) {
      out.push(rest)
      break
    }
    if (m.index) out.push(rest.slice(0, m.index))
    rest = rest.slice(m.index + m[0].length)
    const key = out.length
    const [whole, escaped, , code, bang, label, href, title, auto, strong, del, em, em2] = m
    if (escaped !== undefined) out.push(escaped)
    else if (code !== undefined) out.push(<code key={key}>{code.trim() || code}</code>)
    else if (href !== undefined) {
      const url = safeUrl(href)
      if (!url) out.push(whole)
      else if (!bang) out.push(<a key={key} href={url} title={title}>{inline(label, depth + 1)}</a>)
      // 安全標頭只允許本站圖片，外部圖片改成連結
      else if (url.startsWith('/')) out.push(<img key={key} src={url} alt={label} title={title} loading="lazy" decoding="async" />)
      else out.push(<a key={key} href={url}>{label || url}</a>)
    } else if (auto !== undefined) {
      const url = safeUrl(auto)
      out.push(url ? <a key={key} href={url}>{auto.replace(/^mailto:/, '')}</a> : whole)
    } else if (strong !== undefined) out.push(<strong key={key}>{inline(strong, depth + 1)}</strong>)
    else if (del !== undefined) out.push(<del key={key}>{inline(del, depth + 1)}</del>)
    else out.push(<em key={key}>{inline(em ?? em2, depth + 1)}</em>)
  }
  return out
}

/** 段落內換行：行尾兩個空白或反斜線才斷行。中文之間的換行不補空白 */
function lines(src: string): ReactNode[] {
  return src.split(/(?: {2,}|\\)\n/).flatMap<ReactNode>((part, i) => {
    const joined = part.replace(/([^\n])\n([^\n])/g, (_, a: string, b: string) => (/[\u2e80-\uffef]/.test(a) || /[\u2e80-\uffef]/.test(b) ? a + b : `${a} ${b}`))
    return i ? [<br key={`br${i}`} />, <span key={`l${i}`}>{inline(joined)}</span>] : inline(joined)
  })
}

/* ------------------------------------------------------------ 區塊 */

const fence = /^ {0,3}(`{3,}|~{3,})\s*([\w+#-]*)[^`]*$/
const heading = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/
const rule = /^ {0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/
const item = /^( {0,3})([-*+]|\d{1,9}[.)])(\s+|$)(.*)$/
const quote = /^ {0,3}> ?/
const divider = /^ {0,3}\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/

const cells = (row: string) => row.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim())
const isTable = (l: string[], i: number) => l[i].includes('|') && i + 1 < l.length && l[i + 1].includes('-') && divider.test(l[i + 1]) && cells(l[i]).length === cells(l[i + 1]).length
const startsBlock = (l: string[], i: number) => fence.test(l[i]) || heading.test(l[i]) || rule.test(l[i]) || item.test(l[i]) || quote.test(l[i]) || isTable(l, i)

function blocks(l: string[], depth: number): ReactNode[] {
  const out: ReactNode[] = []
  let i = 0
  while (i < l.length) {
    const line = l[i]
    const key = out.length
    let m: RegExpExecArray | null

    if (!line.trim()) i++
    else if ((m = fence.exec(line))) {
      const body: string[] = []
      const close = new RegExp(`^ {0,3}${m[1][0]}{${m[1].length},}\\s*$`)
      for (i++; i < l.length && !close.test(l[i]); i++) body.push(l[i])
      i++
      out.push(<pre key={key} tabIndex={0}><code>{body.join('\n')}</code></pre>)
    } else if ((m = heading.exec(line))) {
      // 頁面標題已經是 h1，內文的 # 和 ## 都當成 h2
      const Tag = `h${Math.min(Math.max(m[1].length, 2), 4)}` as 'h2' | 'h3' | 'h4'
      out.push(<Tag key={key}>{inline(m[2])}</Tag>)
      i++
    } else if (rule.test(line)) {
      out.push(<hr key={key} />)
      i++
    } else if (quote.test(line)) {
      const body: string[] = []
      for (; i < l.length && l[i].trim() && (quote.test(l[i]) || !startsBlock(l, i)); i++) body.push(l[i].replace(quote, ''))
      out.push(<blockquote key={key}>{depth < 6 ? blocks(body, depth + 1) : body.join('\n')}</blockquote>)
    } else if ((m = item.exec(line))) {
      const ordered = /\d/.test(m[2])
      const items: string[][] = []
      let loose = false
      while (i < l.length && (m = item.exec(l[i])) && /\d/.test(m[2]) === ordered && !rule.test(l[i])) {
        const indent = m[1].length + m[2].length + Math.min(Math.max(m[3].length, 1), 4)
        const body = [m[4]]
        for (i++; i < l.length; i++) {
          const inside = l[i].length - l[i].trimStart().length >= Math.min(indent, 2)
          if (!l[i].trim()) {
            const next = l.slice(i + 1).find((x) => x.trim())
            const more = next !== undefined && (next.length - next.trimStart().length >= Math.min(indent, 2) || (item.test(next) && /^\s*\d/.test(next) === ordered))
            if (!more) break
            loose = true
            body.push('')
          } else if (inside) body.push(l[i].slice(Math.min(indent, l[i].length - l[i].trimStart().length)))
          else if (startsBlock(l, i)) break
          else body.push(l[i])
        }
        items.push(body)
      }
      const Tag = ordered ? 'ol' : 'ul'
      const start = ordered ? parseInt(line.trim(), 10) : 1
      out.push(
        <Tag key={key} {...(ordered && start !== 1 ? { start } : {})}>
          {items.map((body, n) => {
            if (depth >= 6) return <li key={n}>{body.join('\n')}</li>
            // 緊湊清單的第一段不包 <p>
            const end = loose ? 0 : body.findIndex((_, k) => k > 0 && startsBlock(body, k))
            const lead = loose ? 0 : end === -1 ? body.length : end
            const simple = lead && !startsBlock(body, 0)
            return <li key={n}>{simple ? <>{lines(body.slice(0, lead).join('\n'))}{blocks(body.slice(lead), depth + 1)}</> : blocks(body, depth + 1)}</li>
          })}
        </Tag>,
      )
    } else if (isTable(l, i)) {
      const head = cells(line)
      const rows: string[][] = []
      for (i += 2; i < l.length && l[i].trim() && l[i].includes('|'); i++) rows.push(cells(l[i]))
      const cell = (s = '') => inline(s.replaceAll('\\|', '|'))
      out.push(
        <div key={key} className="table" tabIndex={0}>
          <table>
            <thead><tr>{head.map((c, n) => <th key={n} scope="col">{cell(c)}</th>)}</tr></thead>
            <tbody>{rows.map((r, n) => <tr key={n}>{head.map((_, k) => <td key={k}>{cell(r[k])}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      )
    } else {
      const body = [line]
      for (i++; i < l.length && l[i].trim() && !startsBlock(l, i); i++) body.push(l[i])
      out.push(<p key={key}>{lines(body.map((x) => x.trimStart()).join('\n'))}</p>)
    }
  }
  return out
}

export function Markdown({ source }: { source: string }) {
  return <>{blocks(source.replaceAll('\r\n', '\n').replaceAll('\t', '    ').split('\n'), 0)}</>
}
