import type { RecordItem } from './types'
import { num, unitFor } from './progress'
import { clockLabel } from './timer'

export type Family = 'audio' | 'video' | 'foto' | 'nota' | 'valor'
export interface Comparison {
  ok: boolean
  /** Motivo quando o par não é comparável. */
  problem: string
  sameTask: boolean
  /** Diferenças de contexto que a pessoa deve ver. */
  context: string[]
  /** Diferença numérica, só para valores com a mesma unidade. */
  diff: string
}

export function compareEvidence(a: RecordItem | undefined, b: RecordItem | undefined): Comparison {
  const fail = (problem: string): Comparison => ({ ok: false, problem, sameTask: false, context: [], diff: '' })
  if (!a || !b) return fail('Um dos registos já não existe neste dispositivo.')
  if (a.id === b.id) return fail('Escolhe dois registos diferentes.')
  if (a.ownerId !== b.ownerId) return fail('Os registos pertencem a contas diferentes.')
  if (a.type !== b.type) return fail('Escolhe dois registos do mesmo formato.')
  if (a.type === 'valor' && a.unit !== b.unit) return fail(`As unidades são diferentes: ${a.unit} e ${b.unit}.`)
  const context: string[] = []
  const sameTask = !!a.taskKey && a.taskKey === b.taskKey
  if (a.goalId !== b.goalId) context.push('Os registos pertencem a metas diferentes.')
  if (!sameTask && a.type !== 'valor' && (a.prompt || b.prompt)) context.push('Responderam a perguntas diferentes.')
  if ((a.type === 'audio' || a.type === 'video') && Math.abs(a.duration - b.duration) >= 1)
    context.push(
      `Durações: ${clockLabel(a.duration)} e ${clockLabel(b.duration)}. Falar mais tempo não quer dizer falar melhor.`,
    )
  let diff = ''
  if (a.type === 'valor' && a.value !== null && b.value !== null) {
    const d = b.value - a.value
    diff = `${d > 0 ? '+' : d < 0 ? '−' : ''}${num(Math.abs(d))} ${unitFor(d, a.unit)}`
    // Sem base positiva não há percentagem legítima.
    if (a.value > 0 && d !== 0)
      diff += ` (${d > 0 ? '+' : '−'}${num(Math.round((Math.abs(d) / a.value) * 1000) / 10)}%)`
  }
  return { ok: true, problem: '', sameTask, context, diff }
}

/** Par sugerido: mesma tarefa primeiro, depois a mesma meta e formato. Nunca mistura competências. */
export function suggestPair(
  records: RecordItem[],
  goalId?: string | null,
  type?: RecordItem['type'],
): [RecordItem, RecordItem] | null {
  const list = records
    .filter((r) => (!goalId || r.goalId === goalId) && (!type || r.type === type))
    .sort((a, b) => a.at.localeCompare(b.at))
  const first = list.find((r) => r.first) ?? list[0]
  if (!first) return null
  const later = list.filter(
    (r) =>
      r.at > first.at &&
      r.type === first.type &&
      r.goalId === first.goalId &&
      (r.type !== 'valor' || r.unit === first.unit),
  )
  const match = later.filter((r) => first.taskKey && r.taskKey === first.taskKey).at(-1) ?? later.at(-1)
  return match ? [first, match] : null
}
