import type { Data } from '@/app/data'
import { addDays, daysLabel, fullDay, hourLabel, isResting, relDay, weekday } from '@/domain/calendar'
import { progressOf } from '@/domain/progress'
import type { Note, Session } from '@/domain/types'

export type Kind = 'm' | 'e' | 't' | 'r'
export interface Context {
  text: string
  /** Referências curtas que o modelo usa em vez dos identificadores reais. */
  ids: Map<string, string>
}
const DONE = (s: Session) => s.state === 'concluida'
export const openTasks = (notes: Note[]) => notes.filter((n) => n.kind === 'tarefa' && !n.doneAt)
export const taskWhen = (n: Pick<Note, 'day' | 'hour'>, today: string) =>
  [n.day && relDay(n.day, today), n.hour && hourLabel(n.hour)].filter(Boolean).join(' • ')

/** O que ficou por fazer: tarefas até hoje e práticas previstas nos últimos sete dias que não aconteceram. */
export function leftUndone(d: Pick<Data, 'goals' | 'plans' | 'sessions' | 'rests' | 'notes' | 'today'>) {
  const tasks = openTasks(d.notes).filter((n) => n.day && n.day <= d.today)
  const goals = d.goals
    .filter((g) => g.status === 'activa')
    .flatMap((goal) => {
      const plan = d.plans.find((p) => p.goalId === goal.id)
      if (!plan) return []
      const mine = d.sessions.filter((s) => s.goalId === goal.id && DONE(s))
      const days = Array.from({ length: 7 }, (_, i) => addDays(d.today, i - 7)).filter(
        (day) =>
          day >= plan.since &&
          plan.days.includes(weekday(day)) &&
          !isResting(day, d.rests) &&
          !mine.some((s) => s.day === day),
      )
      const now =
        plan.days.includes(weekday(d.today)) && !isResting(d.today, d.rests) && !mine.some((s) => s.day === d.today)
      return days.length || now ? [{ goal, days, today: now }] : []
    })
  return { tasks, goals }
}

/** O retrato que segue com cada mensagem. Só o necessário: sem gravações, fotografias, notas nem email. */
export function buildContext(d: Data, hour: string, done: string[] = []): Context {
  const ids = new Map<string, string>()
  const count = { m: 0, e: 0, t: 0, r: 0 }
  const ref = (k: Kind, id: string) => {
    const r = `${k}${++count[k]}`
    ids.set(r, id)
    return r
  }
  const out: string[] = [`Agora: ${fullDay(d.today)}, ${d.today}, ${hour}.`]
  if (d.profile.name) out.push(`Nome: ${d.profile.name}.`)
  const rest = d.rests.find((r) => r.from <= d.today && r.until > d.today)
  if (rest) out.push(`Está em descanso até ${rest.until}.`)
  // O estado emocional só sai do dispositivo se a pessoa já tiver ligado o histórico.
  const state = d.profile.today?.day === d.today && d.profile.moodHistory ? d.profile.today : null
  if (state?.mood) out.push(`Humor de hoje: ${state.mood} de 5.`)
  if (state?.minutes) out.push(`Tempo livre hoje: ${state.minutes} minutos.`)

  out.push('', 'Metas:')
  const goals = d.goals.filter((g) => g.status === 'activa' || g.status === 'pausa').slice(0, 15)
  if (!goals.length) out.push('nenhuma')
  for (const g of goals) {
    const plan = d.plans.find((p) => p.goalId === g.id)
    const last = d.sessions
      .filter((s) => s.goalId === g.id && DONE(s))
      .map((s) => s.day)
      .sort()
      .at(-1)
    out.push(
      `${ref('m', g.id)}: ${g.title} (${g.status}). Progresso: ${progressOf(g, d.events, d.steps).label || 'sem número'}.` +
        (plan ? ` Plano: ${daysLabel(plan.days)}, ${plan.minutes} min${plan.hour ? `, ${plan.hour}` : ''}.` : '') +
        ` Última prática: ${last ?? 'nenhuma'}.${g.deadline ? ` Prazo: ${g.deadline}.` : ''}`,
    )
    for (const s of d.steps.filter((x) => x.goalId === g.id).slice(0, 15))
      out.push(`  ${ref('e', s.id)}: [${s.doneAt ? 'feita' : 'por fazer'}] ${s.title}`)
  }
  const undone = leftUndone(d)
  if (undone.goals.length) {
    out.push('', 'Ficou por praticar:')
    for (const x of undone.goals)
      out.push(`${x.goal.title}: ${[...x.days, ...(x.today ? ['hoje, ainda a tempo'] : [])].join(', ')}`)
  }
  out.push('', 'Tarefas por fazer:')
  const tasks = openTasks(d.notes).slice(0, 30)
  if (!tasks.length) out.push('nenhuma')
  for (const n of tasks)
    out.push(
      `${ref('t', n.id)}: ${n.text}${n.day ? `, ${n.day}` : ''}${n.hour ? ` ${n.hour}` : ''}${n.day && n.day < d.today ? ' (já passou)' : ''}`,
    )
  const memories = d.notes.filter((n) => n.kind === 'memoria').slice(-40)
  if (memories.length) out.push('', 'O que sabes desta pessoa:', ...memories.map((n) => `${ref('r', n.id)}: ${n.text}`))
  if (done.length) out.push('', 'O que já fizeste nesta conversa:', ...done.slice(-10))
  return { text: out.join('\n'), ids }
}
