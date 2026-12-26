import {
  addDays,
  dayNum,
  monthName,
  rangeLabel,
  weekOf,
  WEEK_LETTERS,
  weekdayName,
  weekday,
  diffDays,
} from './calendar'
import type { Day, Goal, Plan, Session } from './types'

export type Period = 'semana' | 'mes' | 'tudo'
export interface Bar {
  label: string
  name: string
  from: Day
  to: Day
  minutes: number
  sessions: number
}

export const minutesOf = (s: Session) => Math.max(s.activeSeconds > 0 ? 1 : 0, Math.round(s.activeSeconds / 60))
const doneIn = (sessions: Session[], from: Day, to: Day, goalId?: string) =>
  sessions.filter((s) => s.state === 'concluida' && s.day >= from && s.day <= to && (!goalId || s.goalId === goalId))

function buckets(period: Period, today: Day, first: Day): Omit<Bar, 'minutes' | 'sessions'>[] {
  if (period === 'semana')
    return weekOf(today).map((d, i) => ({
      label: WEEK_LETTERS[i]!,
      name: `${weekdayName(weekday(d))}, ${dayNum(d)}`,
      from: d,
      to: d,
    }))
  if (period === 'mes') {
    const start = `${today.slice(0, 7)}-01`
    const out = []
    for (let d = start; d.slice(0, 7) === start.slice(0, 7);) {
      let end = addDays(d, 6)
      if (end.slice(0, 7) !== start.slice(0, 7) || dayNum(end) >= 28) end = lastOfMonth(d)
      out.push({ label: `${dayNum(d)}–${dayNum(end)}`, name: rangeLabel(d, end), from: d, to: end })
      d = addDays(end, 1)
    }
    return out
  }
  const out = []
  let d = `${first.slice(0, 7)}-01`
  const oldest = `${addDays(`${today.slice(0, 7)}-01`, -330).slice(0, 7)}-01`
  if (d < oldest) d = oldest
  while (d <= today) {
    const end = lastOfMonth(d)
    out.push({ label: monthName(d).slice(0, 3), name: `${monthName(d)} de ${d.slice(0, 4)}`, from: d, to: end })
    d = addDays(end, 1)
  }
  return out
}
const lastOfMonth = (d: Day) => {
  const [y, m] = d.split('-').map(Number)
  return new Date(Date.UTC(y!, m!, 0)).toISOString().slice(0, 10)
}

/** Agrega minutos por intervalo. As mesmas contas servem telemóvel e computador. */
export function periodStats(sessions: Session[], period: Period, today: Day, goalId?: string) {
  const first =
    sessions
      .filter((s) => s.state === 'concluida')
      .map((s) => s.day)
      .sort()[0] ?? today
  const bars: Bar[] = buckets(period, today, first).map((b) => {
    const list = doneIn(sessions, b.from, b.to, goalId)
    return { ...b, minutes: list.reduce((n, s) => n + minutesOf(s), 0), sessions: list.length }
  })
  return {
    bars,
    minutes: bars.reduce((n, b) => n + b.minutes, 0),
    sessions: bars.reduce((n, b) => n + b.sessions, 0),
    range: rangeLabel(bars[0]!.from, bars.at(-1)!.to),
  }
}

/** Minutos por meta: mesma unidade, por isso é legítimo mostrá-los lado a lado. */
export function minutesByGoal(sessions: Session[], goals: Goal[], period: Period, today: Day) {
  const rows = goals
    .map((g) => ({ goal: g, ...periodStats(sessions, period, today, g.id) }))
    .filter((r) => r.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes)
  const total = rows.reduce((n, r) => n + r.minutes, 0)
  return { total, rows: rows.map((r) => ({ ...r, share: Math.round((r.minutes / total) * 100) })) }
}

/** Semana cumprida: todas as ocorrências previstas até ao fim da semana têm sessão. */
export function weekDone(sessions: Session[], goals: Goal[], plans: Plan[], today: Day) {
  const week = weekOf(today)
  const active = plans.filter((p) => goals.some((g) => g.id === p.goalId && g.status === 'activa') && p.days.length)
  const planned = active.reduce((n, p) => n + week.filter((d) => p.days.includes(weekday(d)) && d >= p.since).length, 0)
  const made = active.reduce(
    (n, p) =>
      n +
      Math.min(
        week.filter((d) => p.days.includes(weekday(d)) && d >= p.since).length,
        doneIn(sessions, week[0]!, week[6]!, p.goalId).length,
      ),
    0,
  )
  return { planned, made, done: planned > 0 && made >= planned }
}

export const isStale = (day: Day, today: Day, days: number) => diffDays(day, today) >= days
