import { addDays, dayIn, isResting, weekday } from './calendar'
import type { Day, Goal, Plan, Profile, Rest, Session } from './types'

export const MISSED_LIMIT = 3

export interface ReturnCheck {
  show: boolean
  missed: number
  /** Identifica a ausência: muda apenas quando há nova actividade. */
  key: string
}

/** Conta ocorrências previstas consecutivas sem conclusão. Ignora descanso, pausas e dias livres. */
export function checkReturn(input: {
  profile: Pick<Profile, 'tz' | 'returnShownFor'>
  goals: Goal[]
  plans: Plan[]
  sessions: Session[]
  rests: Rest[]
  today: Day
  limit?: number
}): ReturnCheck {
  const { profile, goals, plans, sessions, rests, today, limit = MISSED_LIMIT } = input
  const active = goals.filter((g) => g.status === 'activa')
  const lastDone = sessions
    .filter((s) => s.state === 'concluida')
    .map((s) => s.day)
    .sort()
    .at(-1)
  const lastRest = rests
    .map((r) => r.until)
    .filter((d) => d <= today)
    .sort()
    .at(-1)
  const key = `${lastDone ?? 'inicio'}/${lastRest ?? '-'}`
  const missedDays = new Set<Day>()
  for (const g of active) {
    const plan = plans.find((p) => p.goalId === g.id)
    if (!plan?.days.length) continue
    // O dia do próprio plano não conta: a pessoa pode tê-lo criado à noite.
    const created = addDays(dayIn(profile.tz, g.createdAt), 1)
    let from = plan.since > created ? plan.since : created
    if (lastDone && addDays(lastDone, 1) > from) from = addDays(lastDone, 1)
    if (lastRest && lastRest > from) from = lastRest
    for (let d = from; d < today; d = addDays(d, 1))
      if (plan.days.includes(weekday(d)) && !isResting(d, rests)) missedDays.add(d)
  }
  // Várias metas no mesmo dia contam como um só dia de prática em falta.
  const missed = missedDays.size
  return { missed, key, show: missed >= limit && profile.returnShownFor !== key && !isResting(today, rests) }
}
