import { addDays, dayIn, hourIn, isResting, weekday } from './calendar'
import type { Day, Goal, Note, Plan, Reminder, Rest, Session } from './types'

const minutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3))
/** Um aviso com mais de três horas já não ajuda: fica para o próximo dia. */
const WINDOW = 180

/** Lembretes a dar agora. Descanso, pausa, sessão já feita e dias livres ficam em silêncio. */
export function dueReminders(input: {
  reminders: Reminder[]
  goals: Goal[]
  plans: Plan[]
  sessions: Session[]
  rests: Rest[]
  today: Day
  hour: string
  now: string
}) {
  const { today, hour, now } = input
  if (isResting(today, input.rests)) return []
  return input.reminders.filter((r) => {
    const goal = input.goals.find((g) => g.id === r.goalId)
    if (!r.on || goal?.status !== 'activa') return false
    if (
      input.sessions.some(
        (s) => s.goalId === goal.id && s.day === today && s.state !== 'preparada' && s.state !== 'abandonada',
      )
    )
      return false
    if (r.snoozedUntil) return r.snoozedUntil <= now
    const days = input.plans.find((p) => p.goalId === goal.id)?.days ?? []
    if (!r.daily && !days.includes(weekday(today))) return false
    const late = minutes(hour) - minutes(r.hour)
    return r.lastDay !== today && late >= 0 && late < WINDOW
  })
}

/** Tarefas com hora que acabou de chegar e ainda não foram avisadas. */
export const dueNotes = (notes: Note[], today: Day, hour: string) =>
  notes.filter((n) => {
    if (n.kind !== 'tarefa' || n.doneAt || n.told || n.day !== today || !n.hour) return false
    const late = minutes(hour) - minutes(n.hour)
    return late >= 0 && late < WINDOW
  })

export interface Upcoming {
  at: number
  body: string
}
/** Instante de uma hora local, em qualquer fuso e com mudança de hora. */
export function instantOf(day: Day, hour: string, tz: string) {
  const wanted = Date.parse(`${day}T${hour}:00Z`)
  let at = wanted
  for (let i = 0; i < 2; i++) at += wanted - Date.parse(`${dayIn(tz, new Date(at))}T${hourIn(tz, new Date(at))}:00Z`)
  return at
}
/** Próximos toques, para o telemóvel avisar com a aplicação fechada. */
export function upcomingReminders(input: {
  reminders: Reminder[]
  goals: Goal[]
  plans: Plan[]
  sessions: Session[]
  rests: Rest[]
  notes?: Note[]
  today: Day
  tz: string
  now: number
}): Upcoming[] {
  const { today, tz, now } = input
  const out: Upcoming[] = []
  for (const r of input.reminders) {
    const goal = input.goals.find((g) => g.id === r.goalId)
    if (!r.on || goal?.status !== 'activa') continue
    const plan = input.plans.find((p) => p.goalId === goal.id)
    const body = `${goal.title}. ${plan?.minutes ?? 10} minutos, quando quiseres.`
    const started = input.sessions.some(
      (s) => s.goalId === goal.id && s.day === today && s.state !== 'preparada' && s.state !== 'abandonada',
    )
    for (let i = started ? 1 : 0; i < 14; i++) {
      const day = addDays(today, i)
      if (isResting(day, input.rests) || (!r.daily && !plan?.days.includes(weekday(day)))) continue
      out.push({ at: instantOf(day, r.hour, tz), body })
    }
    if (r.snoozedUntil && !started) out.push({ at: Date.parse(r.snoozedUntil), body })
  }
  // Uma tarefa com hora foi pedida pela pessoa: avisa também em dias de descanso.
  for (const n of input.notes ?? [])
    if (n.kind === 'tarefa' && n.day && n.hour && !n.doneAt)
      out.push({ at: instantOf(n.day, n.hour, tz), body: n.text })
  return out
    .filter((x) => x.at > now)
    .sort((a, b) => a.at - b.at)
    .slice(0, 50)
}
