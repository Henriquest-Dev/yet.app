import type { Table } from 'dexie'
import { db, DEMO, switchAccount, LOCAL, type SyncedTable } from './db'
import { blankProfile, eraseAll, PROFILE_ID } from './repo'
import { addDays, dayIn, nowIso, weekOf, weekday } from '@/domain/calendar'
import { TASKS, toRef } from '@/domain/tasks'
import type { Entity } from '@/domain/types'

/** Voz sintética simples, só para a demonstração ter algo audível. */
function tone(seconds: number, seed: number) {
  const rate = 8000
  const n = rate * seconds
  const v = new DataView(new ArrayBuffer(44 + n * 2))
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  v.setUint32(4, 36 + n * 2, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  text(36, 'data')
  v.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) {
    const t = i / rate
    const env = Math.max(0, Math.sin(t * 5.1 + seed)) * (0.6 + 0.4 * Math.sin(t * 1.3 + seed))
    v.setInt16(44 + i * 2, Math.sin(2 * Math.PI * (150 + 30 * Math.sin(t * 3 + seed)) * t) * env * 7000, true)
  }
  return new Blob([v], { type: 'audio/wav' })
}
const PEAKS = [
  8, 14, 22, 58, 26, 50, 78, 80, 14, 60, 26, 30, 30, 22, 10, 20, 14, 44, 44, 50, 74, 18, 78, 22, 48, 36, 40, 24, 14, 10,
  14, 48, 50, 60, 18, 76, 40, 82, 24, 50, 74, 26, 34, 34, 30,
].map((x) => x / 82)

/** ?demo cria o cenário; ?demo=13 inclui a sessão de hoje; ?demo=0 volta ao modo local vazio. */
export async function openDemo() {
  const q = new URL(location.href).searchParams
  if (!q.has('demo')) return
  const mode = q.get('demo')
  switchAccount(mode === '0' ? LOCAL : DEMO)
  if (mode !== '0') await seed(mode === '13', q)
  history.replaceState(null, '', location.pathname)
}

async function seed(after: boolean, q: URLSearchParams) {
  await eraseAll()
  const tz = 'Africa/Maputo'
  const today = dayIn(tz)
  const at = (d: string, h = '18:35') =>
    `${d}T${String(Number(h.slice(0, 2)) - 2).padStart(2, '0')}${h.slice(2)}:00.000Z`
  let n = 0
  const put = async (name: SyncedTable, day: string, value: object, h?: string) => {
    // Nunca no futuro: o que a pessoa fizer a seguir tem de ficar depois.
    const t = [at(day, h), nowIso()].sort()[0]!
    const row = { id: `demo-${++n}`, createdAt: t, updatedAt: t, version: 1, ownerId: DEMO, ...value }
    await (db[name] as unknown as Table<Entity, string>).put(row)
    return row.id
  }
  const start = addDays(today, -26)
  const week = weekOf(today)
  const mood = after ? { day: today, mood: 4 as const, minutes: 5 } : null
  await db.profile.put({
    ...blankProfile(),
    id: PROFILE_ID,
    createdAt: at(start),
    ownerId: DEMO,
    name: 'Luís',
    fullName: 'Luís Manuel',
    tz,
    onboarded: true,
    moodHistory: true,
    focusGoalId: 'ingles',
    theme: q.get('tema') === 'escuro' ? 'escuro' : 'claro',
    today: q.has('estado') || after ? (mood ?? { day: today, mood: 4, minutes: 5 }) : null,
    moodAskedDay: q.has('estado') || after ? today : null,
  })
  const goal = {
    why: '',
    wish: '',
    sign: '',
    start: 0,
    status: 'activa',
    priority: 0,
    achievedAt: null,
    smallStep: '',
    book: '',
    era: 1,
    eras: [],
    pausedOn: null,
    deadline: null,
  }
  await put(
    'goals',
    start,
    {
      ...goal,
      id: 'ingles',
      title: 'Falar inglês numa entrevista',
      label: 'Inglês',
      kind: 'ingles',
      wish: 'responder em inglês sem ler.',
      sign: 'responder a três perguntas sem olhar para as notas',
      measure: 'sessoes',
      unit: 'sessões',
      target: 20,
      deadline: addDays(today, 36),
    },
    '09:00',
  )
  await put(
    'goals',
    start,
    {
      ...goal,
      id: 'leitura',
      title: 'Ler 3 livros',
      label: 'Leitura',
      kind: 'leitura',
      measure: 'contagem',
      unit: 'livros',
      target: 3,
      book: 'O Alquimista',
    },
    '09:10',
  )
  await put(
    'goals',
    start,
    {
      ...goal,
      id: 'escrita',
      title: 'Escrever 10 textos',
      label: 'Escrita',
      kind: 'escrita',
      measure: 'contagem',
      unit: 'textos',
      target: 10,
    },
    '09:20',
  )
  await put('goals', addDays(start, -40), {
    ...goal,
    id: 'romance',
    title: 'Ler o primeiro romance',
    label: 'Leitura',
    kind: 'leitura',
    measure: 'unica',
    unit: '',
    target: 1,
    status: 'arquivada',
    achievedAt: at(addDays(today, -8)),
  })
  const spread = [...new Set([weekday(today), (weekday(today) + 2) % 7, (weekday(today) + 6) % 7])].sort(
    (a, b) => a - b,
  )
  await put('plans', start, { goalId: 'ingles', days: spread, minutes: 10, hour: '18:30', since: addDays(today, -3) })
  await put('plans', start, { goalId: 'leitura', days: [weekday(today)], minutes: 10, hour: '20:00', since: today })
  await put('plans', start, { goalId: 'escrita', days: [], minutes: 15, hour: null, since: today })
  await put('reminders', start, {
    goalId: 'ingles',
    on: true,
    hour: '18:30',
    daily: false,
    snoozedUntil: null,
    lastDay: today,
  })

  const audio = async (
    day: string,
    key: string,
    title: string,
    seconds: number,
    first = false,
    h?: string,
    sessionId: string | null = null,
  ) => {
    const fileId = `demo-som-${key}-${day}`
    await db.files.put({ id: fileId, data: tone(seconds, seconds) })
    const t = TASKS.find((x) => x.key === key)!
    return put(
      'records',
      day,
      {
        goalId: 'ingles',
        sessionId,
        type: 'audio',
        title,
        text: '',
        value: null,
        unit: '',
        day,
        at: at(day, h),
        fileId,
        mime: 'audio/wav',
        size: 44 + seconds * 16000,
        duration: seconds,
        peaks: PEAKS,
        first,
        taskKey: key,
        prompt: t.prompt,
        repeatOf: null,
      },
      h,
    )
  }
  await audio(start, 'en-dia', 'Primeira resposta', 15, true, '10:00')
  const done = async (
    goalId: string,
    day: string,
    key: string,
    minutes: number,
    recordId: string | null = null,
    amount = 1,
  ) => {
    const t = at(day)
    const end = new Date(Date.parse(t) + minutes * 60000).toISOString()
    const id = await put('sessions', day, {
      goalId,
      task: toRef(TASKS.find((x) => x.key === key)!),
      minutes,
      state: 'concluida',
      day,
      spans: [{ from: t, to: end }],
      activeSeconds: minutes * 60,
      recordId,
      draft: '',
      completedAt: end,
      next: '',
      obstacle: '',
    })
    if (amount)
      await put('events', day, {
        goalId,
        key: `sessao:${id}`,
        day,
        era: 1,
        type: 'soma',
        amount,
        sessionId: id,
        recordId,
        undoneAt: null,
      })
    return id
  }
  // 12 sessões: nove antes desta semana e três nela, como nos ecrãs aprovados.
  const inWeek = week.filter((d) => d < today)
  const three =
    inWeek.length >= 3
      ? [inWeek[0]!, inWeek[Math.min(2, inWeek.length - 2)]!, inWeek.at(-1)!]
      : [addDays(today, -5), addDays(today, -3), addDays(today, -1)]
  const before = Array.from({ length: 9 }, (_, i) => addDays(start, 1 + Math.floor((i * 17) / 9)))
  for (const [i, d] of before.entries())
    await done(
      'ingles',
      d,
      i % 2 ? 'en-gosto' : 'en-apresenta',
      10,
      i === 8 ? await audio(d, 'en-apresenta', 'Uma apresentação', 24) : null,
    )
  await done('ingles', three[0]!, 'en-apresenta', 10)
  await done('ingles', three[1]!, 'en-gosto', 5)
  await done('ingles', three[2]!, 'en-fortes', 15, await audio(three[2]!, 'en-fortes', 'Pontos fortes', 38))
  if (after)
    await done('ingles', today, 'en-dia', 5, await audio(today, 'en-dia', 'Fala sobre o teu dia', 42, false, '12:00'))

  const note = {
    goalId: 'escrita',
    sessionId: null,
    type: 'nota',
    value: null,
    unit: '',
    fileId: null,
    mime: '',
    size: 0,
    duration: 0,
    peaks: [],
    first: false,
    taskKey: 'es-lugar',
    prompt: '',
    repeatOf: null,
  }
  if (q.has('notas')) {
    const d = addDays(today, -4)
    await put('records', d, {
      ...note,
      title: 'O mercado de manhã',
      text: 'O mercado acorda antes do sol. Cheira a coentros e a pão quente.',
      day: d,
      at: at(d),
    })
    await put('records', addDays(today, -2), {
      ...note,
      goalId: 'leitura',
      type: 'valor',
      title: 'O Alquimista',
      value: 43,
      unit: 'página',
      taskKey: '',
      text: '',
      day: addDays(today, -2),
      at: at(addDays(today, -2)),
    })
  }
  const extra = (goalId: string, i: number) =>
    put('events', addDays(start, 3 + i * 4), {
      goalId,
      key: `demo:${goalId}:${i}`,
      day: addDays(start, 3 + i * 4),
      era: 1,
      type: 'soma',
      amount: 1,
      sessionId: null,
      recordId: null,
      undoneAt: null,
    })
  await extra('leitura', 0)
  for (let i = 0; i < 4; i++) await extra('escrita', i)

  if (q.has('descanso')) await put('rests', today, { from: today, until: addDays(today, 2) })
  if (mood) await put('moods', today, mood)
  await put('moods', addDays(today, -1), { day: addDays(today, -1), mood: 5, minutes: 15 })
  await put('moods', addDays(today, -3), { day: addDays(today, -3), mood: 2, minutes: 5 })
  const a = await put('skills', start, { name: 'Comunicação', goalIds: ['ingles'] })
  const b = await put('skills', start, { name: 'Criatividade', goalIds: ['escrita'] })
  await put('ratings', today, { skillId: a, score: 3, note: 'Já consigo apresentar-me em inglês.', day: today })
  await put('ratings', today, { skillId: b, score: 2, note: 'Escrevi quatro textos curtos.', day: today })
}
