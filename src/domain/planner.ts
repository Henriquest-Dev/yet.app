import { addDays, diffDays, isResting, weekday } from './calendar'
import { TASKS, freeTasks, type Task } from './tasks'
import type { Day, Goal, Mood, Plan, Rest, Session } from './types'

export interface Suggestion {
  task: Task
  minutes: number
  /** Porque é esta a proposta, em linguagem simples. */
  reason: string
  /** Continuidade escrita pela própria pessoa, se existir. */
  next: string
  criterion: string
}

export const pool = (goal: Goal) =>
  goal.kind === 'livre' ? freeTasks(goal.title, goal.smallStep) : TASKS.filter((t) => t.kind === goal.kind)

const bandFor = (minutes: number): Task['band'] => (minutes < 5 ? 2 : minutes < 10 ? 5 : minutes < 15 ? 10 : 15)

const CRITERIA: Record<Task['evidence'], string> = {
  audio: 'Conta quando deres uma resposta. Gravar é opcional.',
  texto: 'Conta quando terminares a tentativa. Escrever aqui é opcional.',
  pagina: 'Conta quando leres. Marca a página onde ficaste.',
  nenhuma: 'Conta quando confirmares que fizeste.',
}

export interface NextStepInput {
  goal: Goal
  plan: Plan | undefined
  sessions: Session[]
  /** Tempo declarado para hoje; não altera o plano. */
  minutes?: number | null
  mood?: Mood | null
}

/** Motor local: escolhe uma tarefa que cabe no tempo, varia e explica-se. */
export function planNextStep({ goal, plan, sessions, minutes, mood }: NextStepInput): Suggestion {
  const mine = sessions.filter((s) => s.goalId === goal.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const done = mine.filter((s) => s.state === 'concluida')
  const last = done.at(-1)
  const usual = plan?.minutes ?? 10
  let time = minutes ?? usual
  let reason = `É o teu ritmo habitual: ${usual} minutos.`
  if (minutes && minutes !== usual) reason = `Escolheste ${minutes} minutos. Hoje basta uma versão que caiba neles.`
  else if (!minutes && mood && mood <= 2) reason = 'Podes fazer uma versão mais curta, se quiseres.'
  else if (!minutes && last?.obstacle === 'tempo' && usual > 2) {
    time = Math.max(2, Math.min(5, usual))
    reason = 'Da última vez faltou tempo. Esta versão é mais curta; podes manter a habitual.'
  }

  let band = bandFor(time)
  // «Demasiado difícil» reduz a complexidade da acção, não o tempo.
  if (last?.obstacle === 'dificil' && band > 2) {
    band = band === 15 ? 10 : band === 10 ? 5 : 2
    reason = 'Disseste que a última foi difícil. Esta é mais simples.'
  }

  const all = pool(goal).filter((t) => !t.surprise)
  const fit = all.filter((t) => t.band === band)
  const options = fit.length ? fit : all.filter((t) => t.band <= band).slice(-1)
  const candidates = options.length ? options : all
  const recent = mine.slice(-3).map((s) => s.task.key)
  const fresh = candidates.filter((t) => !recent.includes(t.key))
  // Com alternativas, não repete as três últimas; sem elas, usa a menos recente.
  const task =
    fresh[0] ?? [...candidates].sort((a, b) => recent.lastIndexOf(a.key) - recent.lastIndexOf(b.key))[0] ?? all[0]!
  return { task, minutes: time, reason, next: last?.next ?? '', criterion: CRITERIA[task.evidence] }
}

/** «Outra ideia»: mesma competência e mesmo tempo. Recusar não cria dívida. */
export function surpriseFor(goal: Goal, currentKey: string, minutes: number): Task | null {
  const band = bandFor(minutes)
  const all = pool(goal).filter((t) => t.key !== currentKey && t.band <= band)
  return (
    all.filter((t) => t.surprise).sort((a, b) => b.band - a.band)[0] ?? all.sort((a, b) => b.band - a.band)[0] ?? null
  )
}

/** Primeira semana do plano: uma tarefa concreta por dia escolhido. */
export function firstWeek(goal: Goal, plan: Pick<Plan, 'days' | 'minutes'>, from: Day) {
  const band = bandFor(plan.minutes)
  const all = pool(goal).filter((t) => !t.surprise)
  const fit = [...all.filter((t) => t.band === band), ...all.filter((t) => t.band < band).reverse()]
  const days: Day[] = []
  for (let i = 0; i < 7; i++) {
    const d = addDays(from, i)
    if (plan.days.includes(weekday(d))) days.push(d)
  }
  const list = fit.length ? fit : all
  return days.map((day, i) => ({ day, task: list[i % list.length]! }))
}

export interface PickInput {
  goals: Goal[]
  plans: Plan[]
  sessions: Session[]
  rests: Rest[]
  focusGoalId: string | null
  today: Day
}

/** Ordem: sessão aberta, escolha manual, previstas para hoje, prazo próximo, menos atenção recente. */
export function rankGoals({ goals, plans, sessions, rests, focusGoalId, today }: PickInput): Goal[] {
  const score = (g: Goal) => {
    const plan = plans.find((p) => p.goalId === g.id)
    const mine = sessions.filter((s) => s.goalId === g.id)
    const open = mine.some((s) => s.state === 'curso' || s.state === 'pausada' || s.state === 'revisao')
    const doneToday = mine.some((s) => s.state === 'concluida' && s.day === today)
    const due = !!plan?.days.includes(weekday(today)) && !isResting(today, rests) && !doneToday
    const left = g.deadline ? diffDays(today, g.deadline) : 999
    const lastDay = mine
      .filter((s) => s.state === 'concluida')
      .map((s) => s.day)
      .sort()
      .at(-1)
    const idle = lastDay ? Math.min(60, diffDays(lastDay, today)) : 30
    return (
      (open ? 1e6 : 0) +
      (g.id === focusGoalId ? 1e5 : 0) +
      (due ? 1e4 : 0) +
      (left >= 0 && left <= 14 ? 5e3 - left * 100 : 0) +
      g.priority * 200 +
      idle
    )
  }
  return goals
    .filter((g) => g.status === 'activa')
    .map((g) => ({ g, s: score(g) }))
    .sort((a, b) => b.s - a.s || a.g.createdAt.localeCompare(b.g.createdAt))
    .map((x) => x.g)
}
