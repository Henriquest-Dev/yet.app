import type { Goal, ProgressEvent, Step } from './types'

export interface Progress {
  current: number
  target: number | null
  /** null quando a meta não tem percentagem legítima. */
  ratio: number | null
  percent: number | null
  done: boolean
  /** «12 de 20 sessões» */
  label: string
}

const nf = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 2 })
export const num = (n: number) => nf.format(n)

const SINGULAR: Record<string, string> = {
  sessões: 'sessão',
  minutos: 'minuto',
  livros: 'livro',
  textos: 'texto',
  páginas: 'página',
  etapas: 'etapa',
  entregas: 'entrega',
  capítulos: 'capítulo',
  exercícios: 'exercício',
  palavras: 'palavra',
  meticais: 'metical',
}
export const unitFor = (n: number, unit: string) => (Math.abs(n) === 1 ? (SINGULAR[unit] ?? unit) : unit)

export const liveEvents = (goal: Goal, events: ProgressEvent[]) =>
  events
    .filter((e) => e.goalId === goal.id && e.era === goal.era && !e.undoneAt)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))

/** Soma as conclusões por ordem; um evento «valor» substitui o total até ali. */
export function currentValue(goal: Goal, events: ProgressEvent[]) {
  return liveEvents(goal, events).reduce((v, e) => (e.type === 'valor' ? e.amount : v + e.amount), goal.start)
}

export function ratioOf(start: number, current: number, target: number): number {
  if (target === start) return current >= target ? 1 : 0
  return (current - start) / (target - start)
}

export function progressOf(goal: Goal, events: ProgressEvent[], steps: Step[] = []): Progress {
  if (goal.measure === 'etapas') {
    const mine = steps.filter((s) => s.goalId === goal.id)
    const done = mine.filter((s) => s.doneAt).length
    const ratio = mine.length ? done / mine.length : null
    return pack(
      done,
      mine.length || null,
      ratio,
      mine.length ? `${done} de ${mine.length} ${unitFor(mine.length, 'etapas')}` : 'Sem etapas ainda',
    )
  }
  const current = currentValue(goal, events)
  if (goal.measure === 'aberta' || goal.target === null) {
    const n = liveEvents(goal, events).length
    return pack(current, null, null, n ? `${n} ${n === 1 ? 'avanço registado' : 'avanços registados'}` : 'Sem registo')
  }
  if (goal.measure === 'unica')
    return pack(current, 1, current >= 1 ? 1 : 0, current >= 1 ? 'Entrega feita' : 'Por entregar')
  // (actual − início) / (alvo − início). Nas contagens o início é zero: «já fiz 5 de 20» são 25%.
  const ratio = ratioOf(goal.measure === 'numero' ? goal.start : 0, current, goal.target)
  return pack(current, goal.target, ratio, `${num(current)} de ${num(goal.target)} ${unitFor(goal.target, goal.unit)}`)
}

function pack(current: number, target: number | null, ratio: number | null, label: string): Progress {
  const shown = ratio === null ? null : Math.min(1, Math.max(0, ratio))
  // Arredonda para baixo perto do fim: 99,6% não é uma meta alcançada.
  const percent = shown === null ? null : shown === 1 ? 100 : Math.min(99, Math.round(shown * 100))
  return { current, target, ratio, percent, done: ratio !== null && ratio >= 1, label }
}
