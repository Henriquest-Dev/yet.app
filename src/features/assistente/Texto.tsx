import type { ReactNode } from 'react'
import s from './assistente.module.css'

type Block =
  | { kind: 'titulo'; text: string }
  | { kind: 'texto'; text: string }
  | { kind: 'lista'; ordered: boolean; items: string[] }

/** Reconhece só o que o Yet. pode escrever: títulos curtos, listas, parágrafos e negrito. O resto fica como texto. */
export function blocksOf(raw: string): Block[] {
  const out: Block[] = []
  let gap = true
  for (const line of raw.replace(/\r/g, '').split('\n')) {
    const t = line.trim()
    const last = out.at(-1)
    if (!t) {
      gap = true
      continue
    }
    const title = /^#{1,6}\s+(.+?)\s*#*$/.exec(t) ?? /^\*\*([^*]{2,48}?):?\*\*:?$/.exec(t)
    const item = /^(?:[-*•]|(\d{1,2})[.)])\s+(.+)$/.exec(t)
    if (title) out.push({ kind: 'titulo', text: title[1]!.replace(/\*\*/g, '') })
    else if (item) {
      const ordered = !!item[1]
      if (last?.kind === 'lista' && last.ordered === ordered) last.items.push(item[2]!)
      else out.push({ kind: 'lista', ordered, items: [item[2]!] })
    } else if (last?.kind === 'texto' && !gap) last.text += `\n${t}`
    else out.push({ kind: 'texto', text: t })
    gap = false
  }
  return out
}
/** O React escreve tudo como texto: nada do que o modelo devolva é executado. */
const inline = (t: string): ReactNode[] =>
  t
    .split(/(\*\*[^*\n]+\*\*)/)
    .filter(Boolean)
    .map((x, i) => (/^\*\*.+\*\*$/.test(x) ? <strong key={i}>{x.slice(2, -2)}</strong> : x.replace(/\*\*/g, '')))

export function Texto({ text }: { text: string }) {
  return blocksOf(text).map((b, i) => {
    if (b.kind === 'titulo')
      return (
        <h2 key={i} className={s.heading}>
          {b.text}
        </h2>
      )
    if (b.kind === 'texto') return <p key={i}>{inline(b.text)}</p>
    const List = b.ordered ? 'ol' : 'ul'
    return (
      <List key={i} className={s.list}>
        {b.items.map((x, n) => (
          <li key={n}>
            <span>{inline(x)}</span>
          </li>
        ))}
      </List>
    )
  })
}
