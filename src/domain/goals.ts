import { z } from 'zod'
import type { Goal, GoalKind, Measure } from './types'

const HINTS: [GoalKind, RegExp][] = [
  ['ingles', /ingl[eê]s|english/i],
  ['leitura', /\bler\b|leitura|livros?\b|romance/i],
  ['escrita', /escrev|escrita|textos?\b|contos?\b/i],
  ['programacao', /program(ar|aç)|c[oó]digo|python|javascript/i],
  ['projecto', /proje[c]?to/i],
]
/** Só reconhece a área quando há uma única pista. Se for ambíguo, a meta é livre. */
export function kindFor(title: string): GoalKind {
  const hits = HINTS.filter(([, re]) => re.test(title))
  return hits.length === 1 ? hits[0]![0] : 'livre'
}
const LABELS: Partial<Record<GoalKind, string>> = {
  ingles: 'Inglês',
  leitura: 'Leitura',
  escrita: 'Escrita',
  programacao: 'Programação',
}
export function labelFor(title: string, kind: GoalKind) {
  const fixed = LABELS[kind]
  if (fixed) return fixed
  const words = title
    .trim()
    .replace(/[.!?]+$/, '')
    .split(/\s+/)
  let out = ''
  for (const w of words) {
    if ((out + ' ' + w).length > 18) break
    out = out ? `${out} ${w}` : w
  }
  return out.replace(/\s+(de|da|do|para|em|a|o|um|uma|e|com|num|numa)$/i, '') || title.slice(0, 18)
}

export const MEASURES: { value: Measure; label: string; hint: string; unit: string }[] = [
  { value: 'contagem', label: 'Contagem', hint: 'Coisas que terminas: livros, textos, capítulos.', unit: 'livros' },
  { value: 'numero', label: 'Resultado', hint: 'Um número que sobe ou desce, de um valor a outro.', unit: 'pontos' },
  { value: 'etapas', label: 'Etapas', hint: 'Uma lista de passos que vais fechando.', unit: 'etapas' },
  { value: 'unica', label: 'Entrega única', hint: 'Uma coisa só, feita ou por fazer.', unit: 'entrega' },
  { value: 'aberta', label: 'Sem número', hint: 'Sem percentagens. Guardas o que vais fazendo.', unit: '' },
]
export const needsTarget = (m: Measure) => m === 'sessoes' || m === 'minutos' || m === 'contagem' || m === 'numero'

const number = (msg: string) => z.coerce.number({ error: msg }).finite(msg)
export const goalSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Escreve o que queres conseguir, em poucas palavras.')
      .max(120, 'Tenta numa frase mais curta.'),
    measure: z.enum(['sessoes', 'minutos', 'contagem', 'numero', 'etapas', 'unica', 'aberta']),
    unit: z.string().trim().max(24, 'Usa uma palavra curta.'),
    start: number('Escreve um número.'),
    target: number('Escreve um número.'),
    deadline: z.string(),
    steps: z.array(z.object({ title: z.string() })),
  })
  .superRefine((g, ctx) => {
    const add = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
    if ((g.measure === 'contagem' || g.measure === 'numero') && !g.unit) add('unit', 'Diz o que vais contar.')
    if (g.measure !== 'numero' && needsTarget(g.measure)) {
      if (g.start < 0) add('start', 'O que já fizeste não pode ser negativo.')
      if (g.target <= 0) add('target', 'O objectivo tem de ser maior do que zero.')
      else if (g.target <= g.start) add('target', 'O objectivo tem de ser maior do que o que já fizeste.')
    }
    if (g.measure === 'numero' && g.start === g.target)
      add('target', 'O objectivo tem de ser diferente do ponto de partida.')
    if (g.measure === 'etapas' && !g.steps.some((s) => s.title.trim())) add('steps', 'Junta pelo menos uma etapa.')
  })

export const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
export const dotted = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`)
export const areaName = (g: Pick<Goal, 'kind' | 'label'>) => (g.kind === 'ingles' ? 'Inglês falado' : g.label)
