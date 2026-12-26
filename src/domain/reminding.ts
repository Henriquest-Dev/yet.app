import { isResting, weekday } from './calendar'
import type { Day, Goal, Plan, Reminder, Rest, Session } from './types'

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
