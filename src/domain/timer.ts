import type { Session } from './types'

type Span = Session['spans'][number]

export const secondsIn = (spans: Span[], now: number) =>
  Math.floor(spans.reduce((s, x) => s + Math.max(0, (x.to ? Date.parse(x.to) : now) - Date.parse(x.from)), 0) / 1000)

export const closeSpans = (spans: Span[], at: string): Span[] => spans.map((s) => (s.to ? s : { ...s, to: at }))

export const openSpan = (spans: Span[], at: string): Span[] =>
  spans.some((s) => !s.to) ? spans : [...spans, { from: at, to: null }]

export const remaining = (s: Pick<Session, 'spans' | 'minutes'>, now: number) =>
  Math.max(0, s.minutes * 60 - secondsIn(s.spans, now))

export const clockLabel = (sec: number) => {
  const s = Math.max(0, Math.floor(sec))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
