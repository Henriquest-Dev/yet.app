import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/data/db'
import { addNote, createGoal, getProfile, saveProfile } from '@/data/repo'
import type { Data } from '@/app/data'
import { dueNotes, upcomingReminders } from '@/domain/reminding'
import { runCalls } from './accoes'
import { buildContext, leftUndone } from './contexto'
import { blocksOf } from './Texto'
import { strengthOf } from '@/features/entrada/Acesso'
import { plain, turnTaker } from './voz'

const today = '2026-12-26'
const load = async (): Promise<Data> => ({
  profile: await getProfile(),
  goals: await db.goals.toArray(),
  plans: await db.plans.toArray(),
  steps: await db.steps.toArray(),
  sessions: await db.sessions.toArray(),
  events: await db.events.toArray(),
  records: await db.records.toArray(),
  reflections: [],
  moods: [],
  skills: [],
  ratings: [],
  rests: await db.rests.toArray(),
  reminders: await db.reminders.toArray(),
  notes: await db.notes.toArray(),
  pending: 0,
  today,
})
const run = async (nome: string, args: unknown) => {
  const d = await load()
  return runCalls([{ nome, args }], { d, ctx: buildContext(d, '10:00') })
}
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T08:00:00Z') })
  for (const t of db.tables) await t.clear()
  await saveProfile({ name: 'Ana', tz: 'Africa/Maputo' })
})

describe('assistente', () => {
  it('cria metas, com campos vazios do modelo ignorados', async () => {
    const { cards, problems } = await run('criar_meta', {
      titulo: 'Ler 12 livros',
      unidade: 'livros',
      alvo: '12',
      hora: '',
      dias: [4, 0, 0],
      prazo: null,
    })
    expect(problems).toEqual([])
    const d = await load()
    expect(d.goals[0]).toMatchObject({ title: 'Ler 12 livros', measure: 'contagem', target: 12, kind: 'leitura' })
    expect(d.plans[0]).toMatchObject({ days: [0, 4], minutes: 10, hour: null })
    expect(cards[0]!.to).toBe(`/metas/${d.goals[0]!.id}`)
  })
  it('mexe só no que a referência indica e recusa referências inventadas', async () => {
    await run('criar_meta', { titulo: 'Ler 12 livros', unidade: 'livros', alvo: 12 })
    expect((await run('registar_avanco', { meta: 'm1', valor: 2 })).cards[0]!.sub).toBe('+2 livros')
    const bad = await run('registar_avanco', { meta: 'm9', valor: 2 })
    expect(bad.cards).toEqual([])
    expect(bad.problems[0]).toMatch(/Não encontrei/)
    expect(await db.events.count()).toBe(1)
    expect((await run('constructor', {})).cards).toEqual([])
  })
  it('tarefas: cria, avisa à hora e conclui', async () => {
    await run('criar_tarefa', { texto: 'Ligar à avó', hora: '10:30' })
    let d = await load()
    expect(d.notes[0]).toMatchObject({ day: today, hour: '10:30', doneAt: null })
    expect(dueNotes(d.notes, today, '10:29')).toHaveLength(0)
    expect(dueNotes(d.notes, today, '10:30')).toHaveLength(1)
    const next = upcomingReminders({ ...d, tz: d.profile.tz, now: Date.now() })
    expect(next).toEqual([{ at: Date.parse('2026-12-26T08:30:00Z'), body: 'Ligar à avó' }])
    await run('concluir_tarefa', { tarefa: 't1' })
    d = await load()
    expect(d.notes[0]!.doneAt).toBeTruthy()
    expect(dueNotes(d.notes, today, '10:30')).toHaveLength(0)
  })
  it('prepara mensagens sem as enviar', async () => {
    const { cards } = await run('preparar_mensagem', {
      canal: 'whatsapp',
      para: '+258 84 000 0000',
      texto: 'Chego às 9 & meia?',
    })
    expect(cards[0]!.href).toBe('https://wa.me/258840000000?text=Chego%20%C3%A0s%209%20%26%20meia%3F')
  })
  it('sabe o que ficou por fazer e não envia o estado emocional sem autorização', async () => {
    await createGoal('g1', {
      title: 'Escrever',
      label: 'Escrita',
      kind: 'escrita',
      why: 'segredo',
      wish: '',
      sign: '',
      measure: 'aberta',
      unit: '',
      start: 0,
      target: null,
      deadline: null,
      smallStep: '',
      book: '',
      steps: [],
      days: [3, 5],
      minutes: 15,
      hour: null,
    })
    await db.plans.toCollection().modify({ since: '2026-12-20' })
    await addNote('tarefa', 'Comprar pão', '2026-12-25')
    await addNote('memoria', 'Prefere manhãs')
    await saveProfile({ today: { day: today, mood: 1, minutes: 20 } })
    let d = await load()
    expect(leftUndone(d)).toMatchObject({
      tasks: [{ text: 'Comprar pão' }],
      goals: [{ days: ['2026-12-24'], today: true }],
    })
    let { text } = buildContext(d, '10:00')
    expect(text).toContain('t1: Comprar pão, 2026-12-25 (já passou)')
    expect(text).toContain('Prefere manhãs')
    expect(text).not.toMatch(/Humor|segredo/)
    await saveProfile({ moodHistory: true })
    d = await load()
    text = buildContext(d, '10:00').text
    expect(text).toContain('Humor de hoje: 1 de 5')
  })
  it('voz: só responde quando a pessoa se cala', () => {
    vi.useFakeTimers()
    const turn = vi.fn()
    const t = turnTaker(() => {}, turn, 1000)
    t.final('Lembra-me')
    vi.advanceTimersByTime(700)
    t.partial('de comprar')
    vi.advanceTimersByTime(3000)
    expect(turn).not.toHaveBeenCalled()
    t.final('de comprar pão')
    vi.advanceTimersByTime(1000)
    expect(turn.mock.calls).toEqual([['Lembra-me de comprar pão', undefined]])
    vi.useRealTimers()
  })
})

describe('texto do Yet.', () => {
  it('reconhece títulos, listas e parágrafos, e deixa o resto como texto', () => {
    expect(blocksOf('### Hoje\n- **Inglês** às 18:00\n- Ler\n\n1. Abrir\n2) Gravar\n\nVamos?\nJá.')).toEqual([
      { kind: 'titulo', text: 'Hoje' },
      { kind: 'lista', ordered: false, items: ['**Inglês** às 18:00', 'Ler'] },
      { kind: 'lista', ordered: true, items: ['Abrir', 'Gravar'] },
      { kind: 'texto', text: 'Vamos?\nJá.' },
    ])
    expect(blocksOf('**Hoje:**\n<b>olá</b>')).toEqual([
      { kind: 'titulo', text: 'Hoje' },
      { kind: 'texto', text: '<b>olá</b>' },
    ])
  })
  it('em voz alta não se ouvem as marcas', () => {
    expect(plain('### Hoje\n- **Inglês** às 18:00\n- Ler 🙂')).toBe('Hoje. Inglês às 18:00. Ler')
  })
  it('voz: entrega também a outra leitura da frase, quando é diferente', () => {
    vi.useFakeTimers()
    const turn = vi.fn()
    const t = turnTaker(() => {}, turn, 1000)
    t.partial('Lembra-me amanhã de ligar à avó')
    t.final('Lembro-me bem de ligar')
    vi.advanceTimersByTime(1000)
    expect(turn).toHaveBeenLastCalledWith('Lembro-me bem de ligar', 'Lembra-me amanhã de ligar à avó')
    t.partial('Olá')
    t.final('Olá')
    vi.advanceTimersByTime(1000)
    expect(turn).toHaveBeenLastCalledWith('Olá', undefined)
    vi.useRealTimers()
  })
  it('palavra-passe: as óbvias ficam em baixo', () => {
    expect(['curta', '12345678', 'password1', 'gatoazul', 'gato azul dorme'].map(strengthOf)).toEqual([0, 1, 1, 1, 3])
  })
})
