import type { Day, Plan, Rest } from './types'

const WEEK = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
const WEEK_FULL = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo']
const MONTHS = 'Janeiro Fevereiro Março Abril Maio Junho Julho Agosto Setembro Outubro Novembro Dezembro'.split(' ')
export const WEEK_LETTERS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']

export const clock = { now: () => new Date() }
export const nowIso = () => clock.now().toISOString()
export const addMinutes = (iso: string, n: number) => new Date(Date.parse(iso) + n * 60_000).toISOString()

export function dayIn(tz: string, at: Date | string = clock.now()): Day {
  const date = typeof at === 'string' ? new Date(at) : at
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  )
  return `${parts.year}-${parts.month}-${parts.day}`
}
export function hourIn(tz: string, at: Date = clock.now()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(at)
}
export function isTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat('pt', { timeZone: tz })
    return true
  } catch {
    return false
  }
}
export const deviceTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Maputo'
export const cityOf = (tz: string) => (tz.split('/').pop() ?? tz).replaceAll('_', ' ')

// Aritmética de dias em UTC: nunca sofre com mudanças de hora.
const utc = (d: Day) => Date.parse(`${d}T00:00:00Z`)
export const addDays = (d: Day, n: number): Day => new Date(utc(d) + n * 864e5).toISOString().slice(0, 10)
export const diffDays = (a: Day, b: Day) => Math.round((utc(b) - utc(a)) / 864e5)
export const weekday = (d: Day) => (new Date(utc(d)).getUTCDay() + 6) % 7
export const weekOf = (d: Day): Day[] => Array.from({ length: 7 }, (_, i) => addDays(d, i - weekday(d)))
export const dayNum = (d: Day) => Number(d.slice(8))
export const monthName = (d: Day) => MONTHS[Number(d.slice(5, 7)) - 1] ?? ''
export const weekdayName = (i: number) => WEEK[i] ?? ''
export const weekdayFull = (d: Day) => WEEK_FULL[weekday(d)] ?? ''

export const longDay = (d: Day) => `${dayNum(d)} de ${monthName(d)}`
export const shortDay = (d: Day) => `${dayNum(d)} ${monthName(d).slice(0, 3)}`
export const fullDay = (d: Day) => `${weekdayName(weekday(d))}, ${longDay(d)}`
export const rangeLabel = (a: Day, b: Day) =>
  a.slice(0, 7) === b.slice(0, 7) ? `${dayNum(a)} a ${longDay(b)}` : `${shortDay(a)} a ${shortDay(b)}`
export function relDay(d: Day, today: Day) {
  const n = diffDays(d, today)
  if (n === 0) return 'Hoje'
  if (n === 1) return 'Ontem'
  if (n === -1) return 'Amanhã'
  if (n > 1 && n < 7) return weekdayName(weekday(d))
  if (n < 0 && n > -7) return weekdayName(weekday(d))
  return shortDay(d)
}
export const hourLabel = (h: string) => h.replace(':', 'h')
export function daysLabel(days: number[]) {
  if (!days.length) return 'Sem horário fixo'
  if (days.length === 7) return 'Todos os dias'
  const names = [...days].sort((a, b) => a - b).map((d, i) => (i ? weekdayName(d).toLowerCase() : weekdayName(d)))
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names.at(-1)}` : `${names[0]}`
}

export const isResting = (day: Day, rests: Pick<Rest, 'from' | 'until'>[]) =>
  rests.some((r) => day >= r.from && day < r.until)

/** Próxima ocorrência prevista a partir de `from` (inclusive), fora de descansos. */
export function nextOccurrence(
  plan: Pick<Plan, 'days'>,
  from: Day,
  rests: Pick<Rest, 'from' | 'until'>[] = [],
): Day | null {
  if (!plan.days.length) return null
  for (let i = 0; i < 400; i++) {
    const d = addDays(from, i)
    if (plan.days.includes(weekday(d)) && !isResting(d, rests)) return d
  }
  return null
}

/** Sessões que cabem até ao prazo, para avisar sem decidir pela pessoa. */
export function occurrencesUntil(days: number[], from: Day, until: Day) {
  let n = 0
  for (let d = from; d <= until; d = addDays(d, 1)) if (days.includes(weekday(d))) n++
  return n
}
