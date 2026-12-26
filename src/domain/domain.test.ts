import { describe, expect, it } from 'vitest'
import { dayIn, nextOccurrence, occurrencesUntil, weekOf, weekday } from './calendar'
import { progressOf } from './progress'
import { checkReturn } from './returning'
import { closeSpans, clockLabel, openSpan, remaining, secondsIn } from './timer'
import { compareEvidence, suggestPair } from './compare'
import { minutesByGoal, periodStats, weekDone } from './stats'
import { planNextStep, rankGoals, surpriseFor } from './planner'
import { dueReminders } from './reminding'
import { goalSchema } from './goals'
import { toCalendar } from '@/platform/calendar'
import { event, goal, plan, record, session } from '@/test/make'
import type { Reminder } from './types'

describe('progresso', () => {
  it('conta o que já estava feito e soma uma sessão: 12 → 13 de 20', () => {
    const g = goal({ start: 12 })
    expect(progressOf(g, [])).toMatchObject({ current: 12, percent: 60, label: '12 de 20 sessões' })
    expect(progressOf(g, [event(g.id)])).toMatchObject({ current: 13, percent: 65, done: false })
  })
  it('ignora eventos desfeitos, de outras metas e de outra unidade', () => {
    const g = goal({ era: 2 })
    const events = [
      event(g.id, { era: 1 }),
      event(g.id, { era: 2, undoneAt: 'x' }),
      event('outra', { era: 2 }),
      event(g.id, { era: 2 }),
    ]
    expect(progressOf(g, events).current).toBe(1)
  })
  it('mede um resultado entre dois números, também a descer', () => {
    const up = goal({ measure: 'numero', start: 40, target: 60, unit: 'pontos' })
    expect(progressOf(up, [event(up.id, { type: 'valor', amount: 50 })]).percent).toBe(50)
    const down = goal({ measure: 'numero', start: 30, target: 20, unit: 'erros' })
    expect(progressOf(down, [event(down.id, { type: 'valor', amount: 25 })]).percent).toBe(50)
    expect(progressOf(down, [event(down.id, { type: 'valor', amount: 40 })]).percent).toBe(0)
  })
  it('não inventa percentagens numa meta sem alvo', () => {
    const g = goal({ measure: 'aberta', target: null })
    expect(progressOf(g, [event(g.id), event(g.id)])).toMatchObject({
      percent: null,
      done: false,
      label: '2 avanços registados',
    })
  })
  it('só mostra 100% quando chega mesmo ao fim', () => {
    const g = goal({ target: 1000, measure: 'minutos', unit: 'minutos' })
    expect(progressOf(g, [event(g.id, { amount: 999 })])).toMatchObject({ percent: 99, done: false })
    expect(progressOf(g, [event(g.id, { amount: 1200 })])).toMatchObject({ percent: 100, done: true })
  })
  it('conta etapas', () => {
    const g = goal({ measure: 'etapas', target: null })
    const step = (id: string, doneAt: string | null) => ({
      id,
      goalId: g.id,
      title: id,
      order: 0,
      doneAt,
      createdAt: '',
      updatedAt: '',
      version: 1,
      ownerId: 'local',
    })
    expect(progressOf(g, [], [step('a', 'x'), step('b', null)])).toMatchObject({ percent: 50, label: '1 de 2 etapas' })
  })
})

describe('calendário', () => {
  it('calcula o dia no fuso da pessoa', () => {
    expect(dayIn('Africa/Maputo', '2026-12-26T22:30:00Z')).toBe('2026-12-27')
    expect(dayIn('America/Sao_Paulo', '2026-12-27T01:00:00Z')).toBe('2026-12-26')
  })
  it('atravessa anos e começa a semana à segunda', () => {
    expect(weekOf('2027-01-01')[0]).toBe('2026-12-28')
    expect(weekday('2026-12-28')).toBe(0)
  })
  it('salta os dias de descanso ao procurar a próxima prática', () => {
    expect(nextOccurrence({ days: [0, 2] }, '2026-12-27')).toBe('2026-12-28')
    expect(nextOccurrence({ days: [0, 2] }, '2026-12-27', [{ from: '2026-12-27', until: '2026-12-29' }])).toBe(
      '2026-12-30',
    )
    expect(nextOccurrence({ days: [] }, '2026-12-27')).toBeNull()
  })
  it('conta quantas sessões cabem até ao prazo', () => {
    expect(occurrencesUntil([0], '2026-12-26', '2027-01-04')).toBe(2)
  })
})

describe('retoma', () => {
  const g = goal({ createdAt: '2026-12-01T08:00:00.000Z' })
  const p = plan(g.id, { days: [0, 2, 4] })
  const base = {
    profile: { tz: 'Africa/Maputo', returnShownFor: null },
    goals: [g],
    plans: [p],
    rests: [],
    sessions: [session(g.id, { day: '2026-12-04' })],
  }
  it('só aparece depois de três sessões previstas sem conclusão', () => {
    expect(checkReturn({ ...base, today: '2026-12-11' })).toMatchObject({ missed: 2, show: false })
    expect(checkReturn({ ...base, today: '2026-12-12' })).toMatchObject({ missed: 3, show: true })
  })
  it('não repete a mesma ausência, mas reconhece uma nova', () => {
    const { key } = checkReturn({ ...base, today: '2026-12-12' })
    const profile = { tz: 'Africa/Maputo', returnShownFor: key }
    expect(checkReturn({ ...base, profile, today: '2026-12-20' }).show).toBe(false)
    expect(
      checkReturn({
        ...base,
        profile,
        sessions: [...base.sessions, session(g.id, { day: '2026-12-14' })],
        today: '2026-12-28',
      }).show,
    ).toBe(true)
  })
  it('não conta dias livres, descanso nem metas em pausa', () => {
    expect(checkReturn({ ...base, plans: [plan(g.id, { days: [6] })], today: '2026-12-18' }).show).toBe(false)
    const rest = {
      id: 'r',
      from: '2026-12-05',
      until: '2026-12-12',
      createdAt: '',
      updatedAt: '',
      version: 1,
      ownerId: 'local',
    }
    expect(checkReturn({ ...base, rests: [rest], today: '2026-12-12' })).toMatchObject({ missed: 0, show: false })
    expect(checkReturn({ ...base, goals: [{ ...g, status: 'pausa' }], today: '2026-12-30' }).show).toBe(false)
  })
  it('duas metas no mesmo dia contam como um só dia', () => {
    const h = goal()
    expect(
      checkReturn({ ...base, goals: [g, h], plans: [p, plan(h.id, { days: [0, 2, 4] })], today: '2026-12-11' }).missed,
    ).toBe(2)
  })
})

describe('tempo de sessão', () => {
  it('não conta o tempo em pausa', () => {
    let spans = openSpan([], '2026-12-26T10:00:00.000Z')
    spans = closeSpans(spans, '2026-12-26T10:01:30.000Z')
    expect(remaining({ spans, minutes: 5 }, Date.parse('2026-12-26T12:00:00Z'))).toBe(210)
    spans = openSpan(spans, '2026-12-26T12:00:00.000Z')
    expect(secondsIn(spans, Date.parse('2026-12-26T12:00:30Z'))).toBe(120)
    expect(openSpan(spans, 'x')).toBe(spans)
    expect(clockLabel(210)).toBe('03:30')
  })
})

describe('comparação', () => {
  it('recusa pares sem sentido e explica porquê', () => {
    expect(compareEvidence(record(), undefined).ok).toBe(false)
    expect(compareEvidence(record(), record({ type: 'nota' })).problem).toMatch(/mesmo formato/)
    expect(
      compareEvidence(record({ type: 'valor', unit: 'página' }), record({ type: 'valor', unit: 'pontos' })).problem,
    ).toMatch(/unidades/)
  })
  it('mostra a diferença só entre valores com a mesma unidade', () => {
    const a = record({ type: 'valor', unit: 'página', value: 20 })
    expect(compareEvidence(a, record({ type: 'valor', unit: 'página', value: 43 })).diff).toBe(
      '+23 páginas (+115%)'.replace('páginas', 'página'),
    )
    expect(compareEvidence({ ...a, value: 0 }, record({ type: 'valor', unit: 'página', value: 5 })).diff).not.toMatch(
      /%/,
    )
  })
  it('sugere a primeira e a última resposta à mesma pergunta', () => {
    const a = record({ at: '1', taskKey: 'k', first: true })
    const b = record({ at: '2', taskKey: 'k' })
    const c = record({ at: '3', taskKey: 'z' })
    expect(suggestPair([c, b, a], 'g')).toEqual([a, b])
    expect(suggestPair([a, record({ at: '4', type: 'nota' })], 'g')).toBeNull()
  })
})

describe('evolução', () => {
  const g = goal()
  const list = [
    session(g.id, { day: '2026-12-21', activeSeconds: 600 }),
    session(g.id, { day: '2026-12-25', activeSeconds: 900 }),
    session(g.id, { day: '2026-12-25', state: 'curso' }),
  ]
  it('soma apenas sessões concluídas do período', () => {
    const s = periodStats(list, 'semana', '2026-12-26')
    expect(s).toMatchObject({ minutes: 25, sessions: 2 })
    expect(s.bars.map((b) => b.minutes)).toEqual([10, 0, 0, 0, 15, 0, 0])
    expect(periodStats(list, 'mes', '2026-12-26').minutes).toBe(25)
    expect(periodStats(list, 'tudo', '2026-12-26').minutes).toBe(25)
  })
  it('reparte minutos por meta e reconhece uma semana cumprida', () => {
    expect(minutesByGoal(list, [g], 'semana', '2026-12-26')).toMatchObject({ total: 25, rows: [{ share: 100 }] })
    expect(weekDone(list, [g], [plan(g.id, { days: [0, 4] })], '2026-12-26').done).toBe(true)
    expect(weekDone(list, [g], [plan(g.id, { days: [0, 2, 4] })], '2026-12-26').done).toBe(false)
  })
})

describe('próximo passo', () => {
  const g = goal()
  it('adapta-se ao tempo de hoje sem tocar no plano', () => {
    const p = plan(g.id)
    const s = planNextStep({ goal: g, plan: p, sessions: [], minutes: 2, mood: 1 })
    expect(s.minutes).toBe(2)
    expect(s.task.band).toBe(2)
    expect(p.minutes).toBe(10)
  })
  it('não repete a última tarefa e reage aos obstáculos', () => {
    const p = plan(g.id)
    const one = planNextStep({ goal: g, plan: p, sessions: [] })
    expect(planNextStep({ goal: g, plan: p, sessions: [session(g.id, { task: one.task })] }).task.key).not.toBe(
      one.task.key,
    )
    expect(planNextStep({ goal: g, plan: p, sessions: [session(g.id, { obstacle: 'tempo' })] }).minutes).toBe(5)
    expect(planNextStep({ goal: g, plan: p, sessions: [session(g.id, { obstacle: 'dificil' })] }).task.band).toBe(5)
  })
  it('a surpresa cabe no tempo e nunca é a tarefa actual', () => {
    const t = surpriseFor(g, 'en-dia', 5)!
    expect(t.band).toBeLessThanOrEqual(5)
    expect(t.key).not.toBe('en-dia')
  })
  it('põe primeiro a sessão aberta e depois a escolha da pessoa', () => {
    const h = goal()
    const input = { goals: [g, h], plans: [], sessions: [], rests: [], focusGoalId: h.id, today: '2026-12-26' }
    expect(rankGoals(input)[0]).toBe(h)
    expect(rankGoals({ ...input, sessions: [session(g.id, { state: 'pausada' })] })[0]).toBe(g)
  })
})

describe('lembretes', () => {
  const g = goal()
  const r: Reminder = {
    id: 'r',
    goalId: g.id,
    on: true,
    hour: '18:30',
    daily: false,
    snoozedUntil: null,
    lastDay: null,
    createdAt: '',
    updatedAt: '',
    version: 1,
    ownerId: 'local',
  }
  const base = {
    reminders: [r],
    goals: [g],
    plans: [plan(g.id)],
    sessions: [],
    rests: [],
    today: '2026-12-26',
    hour: '18:31',
    now: '2026-12-26T16:31:00.000Z',
  }
  it('avisa à hora, uma vez, e só nos dias do plano', () => {
    expect(dueReminders(base)).toHaveLength(1)
    expect(dueReminders({ ...base, hour: '18:29' })).toHaveLength(0)
    expect(dueReminders({ ...base, today: '2026-12-27' })).toHaveLength(0)
    expect(dueReminders({ ...base, reminders: [{ ...r, lastDay: '2026-12-26' }] })).toHaveLength(0)
  })
  it('fica calado quando já praticou, em descanso ou em pausa', () => {
    expect(dueReminders({ ...base, sessions: [session(g.id, { day: '2026-12-26' })] })).toHaveLength(0)
    expect(dueReminders({ ...base, goals: [{ ...g, status: 'pausa' }] })).toHaveLength(0)
    expect(
      dueReminders({
        ...base,
        rests: [
          { id: 'd', from: '2026-12-26', until: '2026-12-28', createdAt: '', updatedAt: '', version: 1, ownerId: '' },
        ],
      }),
    ).toHaveLength(0)
  })
  it('exporta para o calendário com repetição semanal', () => {
    const ics = toCalendar(
      [{ goal: { ...g, title: 'Ler; escrever, falar' }, plan: plan(g.id), reminder: r }],
      '2026-12-26',
    )
    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).toMatch(/RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR,SA/)
    expect(ics).toContain('Ler\\; escrever\\, falar')
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true)
  })
})

it('valida metas impossíveis', () => {
  const ok = { title: 'Ler mais', measure: 'contagem', unit: 'livros', start: 0, target: 3, deadline: '', steps: [] }
  expect(goalSchema.safeParse(ok).success).toBe(true)
  for (const bad of [
    { target: 0 },
    { start: 5 },
    { unit: '' },
    { title: 'a' },
    { target: 'x' },
    { measure: 'etapas' },
    { measure: 'numero', start: 3 },
  ])
    expect(goalSchema.safeParse({ ...ok, ...bad }).success, JSON.stringify(bad)).toBe(false)
})
