import type { Table } from 'dexie'
import { currentAccount, db, LOCAL, DEMO, type SyncedTable } from './db'
import { addDays, clock, dayIn, deviceTz, nowIso, weekday } from '@/domain/calendar'
import { closeSpans, openSpan, secondsIn } from '@/domain/timer'
import { toRef } from '@/domain/tasks'
import type {
  Day,
  Entity,
  Goal,
  GoalKind,
  Measure,
  Mood,
  Note,
  Plan,
  Profile,
  ProgressEvent,
  RecordItem,
  RecordType,
  Reflection,
  Reminder,
  Session,
  TaskRef,
} from '@/domain/types'

export const uid = () => crypto.randomUUID()
export const PROFILE_ID = 'eu'

export class YetError extends Error {}
export const isFull = (e: unknown) => {
  const n = (e as { name?: string; inner?: { name?: string } }) ?? {}
  return n.name === 'QuotaExceededError' || n.inner?.name === 'QuotaExceededError'
}
export const explain = (e: unknown) =>
  isFull(e)
    ? 'Não há espaço livre neste dispositivo. O registo não foi guardado.'
    : e instanceof YetError
      ? e.message
      : 'Não conseguimos guardar. Tenta outra vez; nada do que já tinhas foi alterado.'

const remote = () => currentAccount() !== LOCAL && currentAccount() !== DEMO
const table = (name: SyncedTable) => db[name] as unknown as Table<Entity, string>

async function enqueue(name: SyncedTable, entityId: string, op: 'guardar' | 'apagar', fileId?: string) {
  if (!remote()) return
  await db.outbox.put({
    id: `${name}:${entityId}`,
    table: name,
    entityId,
    op,
    state: 'pendente',
    attempts: 0,
    nextAt: 0,
    error: '',
    ...(fileId ? { fileId } : {}),
  })
}

type New<T extends Entity> = Omit<T, keyof Entity> & Partial<Entity>

/** Escrita única: versiona, marca a propriedade e, com conta, junta à fila na mesma transacção. */
async function insert<T extends Entity>(name: SyncedTable, value: New<T>): Promise<T> {
  const now = nowIso()
  const row = {
    id: uid(),
    createdAt: now,
    version: 1,
    ownerId: currentAccount(),
    ...value,
    updatedAt: now,
  } as unknown as T
  await table(name).put(row)
  await enqueue(name, row.id, 'guardar')
  return row
}
async function patch<T extends Entity>(name: SyncedTable, id: string, change: Partial<T>): Promise<T> {
  const old = (await table(name).get(id)) as T | undefined
  if (!old) throw new YetError('Este elemento já não existe neste dispositivo.')
  const row = { ...old, ...change, updatedAt: nowIso(), version: old.version + 1 }
  await table(name).put(row)
  await enqueue(name, id, 'guardar')
  return row
}
async function remove(name: SyncedTable, id: string, fileId?: string | null) {
  await table(name).delete(id)
  await enqueue(name, id, 'apagar', fileId ?? undefined)
}
const tx = <T>(fn: () => Promise<T>) => db.transaction('rw', db.tables, fn)

// ————— Perfil —————
export const blankProfile = (): Profile => ({
  id: PROFILE_ID,
  createdAt: nowIso(),
  updatedAt: nowIso(),
  version: 1,
  ownerId: currentAccount(),
  name: '',
  fullName: '',
  tz: deviceTz(),
  theme: 'claro',
  reduceMotion: false,
  onboarded: false,
  moodHistory: false,
  moodDays: 30,
  surprises: true,
  focusGoalId: null,
  moodAskedDay: null,
  today: null,
  returnShownFor: null,
  returnShownDay: null,
})
export async function getProfile() {
  return (await db.profile.get(PROFILE_ID)) ?? blankProfile()
}
export const saveProfile = (change: Partial<Profile>) =>
  tx(async () => {
    const old = await getProfile()
    const row = { ...old, ...change, updatedAt: nowIso(), version: old.version + 1 }
    await db.profile.put(row)
    await enqueue('profile', row.id, 'guardar')
    return row
  })
export const today = async (): Promise<Day> => dayIn((await getProfile()).tz)

// ————— Metas —————
export interface GoalInput {
  title: string
  label: string
  kind: GoalKind
  why: string
  wish: string
  sign: string
  measure: Measure
  unit: string
  start: number
  target: number | null
  deadline: Day | null
  smallStep: string
  book: string
  steps: string[]
  days: number[]
  minutes: number
  hour: string | null
}

/** `requestId` torna o pedido repetível: o mesmo rascunho nunca cria duas metas. */
export const createGoal = (requestId: string, input: GoalInput) =>
  tx(async () => {
    const existing = await db.goals.get(requestId)
    if (existing) return existing
    const { steps, days, minutes, hour, ...rest } = input
    const goal = await insert<Goal>('goals', {
      id: requestId,
      ...rest,
      status: 'activa',
      priority: 0,
      achievedAt: null,
      era: 1,
      eras: [],
      pausedOn: null,
    })
    await insert<Plan>('plans', { goalId: goal.id, days, minutes, hour, since: await today() })
    for (const [order, title] of steps.entries())
      await insert('steps', { goalId: goal.id, title, order, doneAt: null } as never)
    if (hour)
      await insert<Reminder>('reminders', {
        goalId: goal.id,
        on: true,
        hour,
        daily: false,
        snoozedUntil: null,
        lastDay: null,
      })
    return goal
  })

export const updateGoal = (id: string, change: Partial<Goal>) => tx(() => patch<Goal>('goals', id, change))

/** Mudar de unidade abre uma nova era. O histórico anterior fica guardado à parte, sem conversões inventadas. */
export const changeMeasure = (id: string, next: Pick<Goal, 'measure' | 'unit' | 'start' | 'target'>) =>
  tx(async () => {
    const g = await db.goals.get(id)
    if (!g) throw new YetError('Esta meta já não existe.')
    if (g.measure === next.measure && g.unit === next.unit) return patch<Goal>('goals', id, next)
    return patch<Goal>('goals', id, {
      ...next,
      era: g.era + 1,
      eras: [
        ...g.eras,
        { era: g.era, measure: g.measure, unit: g.unit, start: g.start, target: g.target, until: nowIso() },
      ],
    })
  })

export const setGoalStatus = (id: string, status: Goal['status']) =>
  tx(async () => {
    const day = await today()
    const g = await patch<Goal>('goals', id, {
      status,
      pausedOn: status === 'pausa' ? day : null,
      ...(status === 'alcancada' ? { achievedAt: nowIso() } : {}),
    })
    // Voltar a activar recomeça hoje: o tempo parado não conta como atraso.
    if (status === 'activa') {
      const plan = await db.plans.where('goalId').equals(id).first()
      if (plan) await patch<Plan>('plans', plan.id, { since: day })
    }
    return g
  })

export const updatePlan = (goalId: string, change: Partial<Pick<Plan, 'days' | 'minutes' | 'hour'>>) =>
  tx(async () => {
    const plan = await db.plans.where('goalId').equals(goalId).first()
    const day = await today()
    if (!plan) return insert<Plan>('plans', { goalId, days: [], minutes: 10, hour: null, since: day, ...change })
    return patch<Plan>('plans', plan.id, { ...change, since: day })
  })

export const setSteps = (goalId: string, titles: { id?: string; title: string }[]) =>
  tx(async () => {
    const old = await db.steps.where('goalId').equals(goalId).toArray()
    for (const s of old) if (!titles.some((t) => t.id === s.id)) await remove('steps', s.id)
    for (const [order, t] of titles.entries()) {
      if (t.id) await patch('steps', t.id, { title: t.title, order } as never)
      else await insert('steps', { goalId, title: t.title, order, doneAt: null } as never)
    }
  })
export const toggleStep = (id: string, done: boolean) =>
  tx(() => patch('steps', id, { doneAt: done ? nowIso() : null } as never))

export const deleteGoal = (id: string) =>
  tx(async () => {
    for (const r of await db.records.where('goalId').equals(id).toArray()) await dropRecord(r)
    for (const name of ['plans', 'steps', 'sessions', 'events', 'reminders', 'reflections'] as const)
      for (const row of await db[name].where('goalId').equals(id).toArray()) await remove(name, row.id)
    await remove('goals', id)
    const p = await getProfile()
    if (p.focusGoalId === id) await saveProfile({ focusGoalId: null })
  })

// ————— Sessões —————
const OPEN = ['curso', 'pausada', 'revisao']

/** Prepara ou recupera: por meta só existe uma sessão aberta. */
export const prepareSession = (goalId: string, task: TaskRef, minutes: number) =>
  tx(async () => {
    const mine = await db.sessions.where('goalId').equals(goalId).toArray()
    const open = mine.find((s) => OPEN.includes(s.state))
    if (open) return open
    const ready = mine.find((s) => s.state === 'preparada')
    const day = await today()
    if (ready) return patch<Session>('sessions', ready.id, { task: toRef(task), minutes, day })
    return insert<Session>('sessions', {
      goalId,
      task: toRef(task),
      minutes,
      state: 'preparada',
      day,
      spans: [],
      activeSeconds: 0,
      recordId: null,
      draft: '',
      completedAt: null,
      next: '',
      obstacle: '',
    })
  })

export const startSession = (id: string) =>
  tx(async () => {
    const s = await need(id)
    if (s.state !== 'preparada') return s
    return patch<Session>('sessions', id, { state: 'curso', day: await today(), spans: openSpan([], nowIso()) })
  })
async function need(id: string) {
  const s = await db.sessions.get(id)
  if (!s) throw new YetError('Esta sessão já não existe.')
  return s
}
export const pauseSession = (id: string) =>
  tx(async () => {
    const s = await need(id)
    return s.state === 'curso'
      ? patch<Session>('sessions', id, { state: 'pausada', spans: closeSpans(s.spans, nowIso()) })
      : s
  })
export const resumeSession = (id: string) =>
  tx(async () => {
    const s = await need(id)
    return s.state === 'pausada' || s.state === 'revisao'
      ? patch<Session>('sessions', id, { state: 'curso', spans: openSpan(s.spans, nowIso()) })
      : s
  })
export const reviewSession = (id: string, recordId?: string | null) =>
  tx(async () => {
    const s = await need(id)
    if (s.state === 'concluida') return s
    return patch<Session>('sessions', id, {
      state: 'revisao',
      spans: closeSpans(s.spans, nowIso()),
      ...(recordId !== undefined ? { recordId } : {}),
    })
  })
export const updateSession = (
  id: string,
  change: Partial<Pick<Session, 'task' | 'minutes' | 'draft' | 'next' | 'obstacle' | 'recordId'>>,
) => tx(() => patch<Session>('sessions', id, change))
export const abandonSession = (id: string) =>
  tx(async () => {
    const s = await need(id)
    return s.state === 'concluida'
      ? s
      : patch<Session>('sessions', id, { state: 'abandonada', spans: closeSpans(s.spans, nowIso()) })
  })

export interface CompleteInput {
  /** Quantidade confirmada pela pessoa quando a unidade não é sessão nem minuto. */
  amount?: number
  /** Valor actual, em metas que medem um resultado. */
  value?: number | null
  /** Etapa que esta sessão terminou. */
  stepId?: string | null
}

/** Conclusão, progresso e fila numa só transacção. Repetir devolve o mesmo resultado. */
export const completeSession = (id: string, input: CompleteInput = {}) =>
  tx(async () => {
    const s = await need(id)
    const key = `sessao:${id}`
    if (s.state === 'concluida') return s
    if (s.state === 'preparada' || s.state === 'abandonada') throw new YetError('Começa a sessão antes de a concluir.')
    const goal = await db.goals.get(s.goalId)
    if (!goal) throw new YetError('A meta desta sessão já não existe.')
    const spans = closeSpans(s.spans, nowIso())
    const activeSeconds = secondsIn(spans, clock.now().getTime())
    const amount =
      goal.measure === 'sessoes'
        ? 1
        : goal.measure === 'minutos'
          ? Math.max(1, Math.round(activeSeconds / 60))
          : goal.measure === 'aberta'
            ? 1
            : goal.measure === 'numero'
              ? (input.value ?? null)
              : (input.amount ?? 0)
    const type = goal.measure === 'numero' ? 'valor' : 'soma'
    const day = await today()
    const previous = await db.events.where('key').equals(key).first()
    if (previous)
      await patch<ProgressEvent>('events', previous.id, {
        undoneAt: amount ? null : previous.undoneAt,
        amount: amount ?? previous.amount,
        day,
        era: goal.era,
      })
    else if (amount || (type === 'valor' && amount !== null))
      await insert<ProgressEvent>('events', {
        goalId: goal.id,
        key,
        day,
        era: goal.era,
        type,
        amount: amount ?? 0,
        sessionId: id,
        recordId: s.recordId,
        undoneAt: null,
      })
    if (input.stepId) await patch('steps', input.stepId, { doneAt: nowIso() } as never)
    return patch<Session>('sessions', id, { state: 'concluida', completedAt: nowIso(), spans, activeSeconds, day })
  })

/** Corrige uma conclusão acidental: o evento fica marcado e a evidência mantém-se. */
export const undoCompletion = (id: string) =>
  tx(async () => {
    const s = await need(id)
    if (s.state !== 'concluida') return s
    for (const e of await db.events.where('sessionId').equals(id).toArray())
      if (!e.undoneAt) await patch<ProgressEvent>('events', e.id, { undoneAt: nowIso() })
    return patch<Session>('sessions', id, { state: 'revisao', completedAt: null })
  })

/** Regista um avanço fora de sessões: livro terminado, texto concluído, entrega. */
export const addProgress = (
  goalId: string,
  key: string,
  type: 'soma' | 'valor',
  amount: number,
  recordId: string | null = null,
) =>
  tx(async () => {
    const existing = await db.events.where('key').equals(key).first()
    if (existing) return existing
    const goal = await db.goals.get(goalId)
    if (!goal) throw new YetError('Esta meta já não existe.')
    return insert<ProgressEvent>('events', {
      goalId,
      key,
      day: await today(),
      era: goal.era,
      type,
      amount,
      sessionId: null,
      recordId,
      undoneAt: null,
    })
  })
export const undoProgress = (eventId: string) =>
  tx(() => patch<ProgressEvent>('events', eventId, { undoneAt: nowIso() }))

// ————— Registos —————
export const LIMITS: Record<'audio' | 'foto' | 'video', { mb: number; accept: string; label: string }> = {
  audio: { mb: 50, accept: 'audio/*', label: 'Áudio até 50 MB' },
  foto: { mb: 20, accept: 'image/*', label: 'Imagem até 20 MB' },
  video: { mb: 200, accept: 'video/*', label: 'Vídeo até 200 MB' },
}
export function checkFile(type: keyof typeof LIMITS, file: Blob) {
  // Com conta, o anexo também tem de caber no espaço privado do servidor.
  const mb = remote() ? Math.min(50, LIMITS[type].mb) : LIMITS[type].mb
  const family = { audio: 'audio/', foto: 'image/', video: 'video/' }[type]
  if (!file.size) throw new YetError('Este ficheiro está vazio. Escolhe outro.')
  if (!file.type.startsWith(family)) throw new YetError('Este tipo de ficheiro não serve aqui. Escolhe outro formato.')
  if (file.size > mb * 1048576) throw new YetError(`O ficheiro tem mais de ${mb} MB. Escolhe um mais pequeno.`)
}
export async function checkSpace(bytes: number) {
  const e = await navigator.storage?.estimate?.().catch(() => undefined)
  if (e?.quota && e.usage !== undefined && e.quota - e.usage < bytes * 1.1)
    throw new YetError('Não há espaço livre neste dispositivo para este ficheiro. Liberta espaço ou descarrega-o.')
}

export interface EvidenceInput {
  id?: string
  goalId: string | null
  type: RecordType
  title: string
  text?: string
  value?: number | null
  unit?: string
  file?: Blob | null
  duration?: number
  peaks?: number[]
  sessionId?: string | null
  taskKey?: string
  prompt?: string
  repeatOf?: string | null
}

/** Ficheiro e metadados entram juntos, ou nenhum entra. */
export async function saveEvidence(input: EvidenceInput): Promise<RecordItem> {
  if (input.file && input.type !== 'nota' && input.type !== 'valor') {
    checkFile(input.type, input.file)
    await checkSpace(input.file.size)
  }
  const { file, id, ...rest } = input
  return tx(async () => {
    const old = id ? await db.records.get(id) : undefined
    let fileId = old?.fileId ?? null
    if (file) {
      fileId = uid()
      await db.files.put({ id: fileId, data: file })
      if (old?.fileId) await db.files.delete(old.fileId)
    }
    const meta = file ? { mime: file.type, size: file.size } : {}
    if (old) return patch<RecordItem>('records', old.id, { ...rest, ...meta, fileId })
    const first = rest.goalId ? (await db.records.where('goalId').equals(rest.goalId).count()) === 0 : false
    return insert<RecordItem>('records', {
      ...(id ? { id } : {}),
      text: '',
      value: null,
      unit: '',
      duration: 0,
      peaks: [],
      sessionId: null,
      taskKey: '',
      prompt: '',
      repeatOf: null,
      mime: '',
      size: 0,
      ...rest,
      ...meta,
      fileId,
      day: await today(),
      at: nowIso(),
      first,
    })
  })
}
export const updateRecord = (id: string, change: Partial<Pick<RecordItem, 'title' | 'text' | 'value' | 'goalId'>>) =>
  tx(() => patch<RecordItem>('records', id, change))
/** Só um primeiro momento por meta. */
export const markFirst = (id: string) =>
  tx(async () => {
    const r = await db.records.get(id)
    if (!r) return
    for (const o of await db.records
      .where('goalId')
      .equals(r.goalId ?? '')
      .toArray())
      if (o.first && o.id !== id) await patch<RecordItem>('records', o.id, { first: false })
    await patch<RecordItem>('records', id, { first: true })
  })
async function dropRecord(r: RecordItem) {
  if (r.fileId) await db.files.delete(r.fileId)
  await remove('records', r.id, r.fileId)
}
/** Apagar um registo não desfaz conclusões nem reflexões. */
export const deleteRecord = (id: string) =>
  tx(async () => {
    const r = await db.records.get(id)
    if (!r) return
    await dropRecord(r)
    for (const s of await db.sessions.toArray())
      if (s.recordId === id) await patch<Session>('sessions', s.id, { recordId: null })
  })
export const saveReflection = (input: Omit<Reflection, keyof Entity>) =>
  tx(async () => {
    const same = (await db.reflections.toArray()).find((r) => r.a === input.a && r.b === input.b)
    return same
      ? patch<Reflection>('reflections', same.id, { text: input.text })
      : insert<Reflection>('reflections', input)
  })
export const deleteReflection = (id: string) => tx(() => remove('reflections', id))

// ————— Estado, descanso e retoma —————
export const saveToday = (change: { mood?: Mood | null; minutes?: number | null }) =>
  tx(async () => {
    const p = await getProfile()
    const day = dayIn(p.tz)
    const base = p.today?.day === day ? p.today : { day, mood: null, minutes: null }
    const next = { ...base, ...change }
    await saveProfile({ today: next, moodAskedDay: day })
    const row = await db.moods.where('day').equals(day).first()
    // Sem autorização, o estado de hoje existe só no próprio dia e nunca entra no histórico.
    if (p.moodHistory && next.mood) {
      if (row) await patch('moods', row.id, { mood: next.mood, minutes: next.minutes } as never)
      else await insert('moods', { day, mood: next.mood, minutes: next.minutes } as never)
    }
    return next
  })
export const skipMood = async () => saveProfile({ moodAskedDay: await today() })
export const deleteMood = (id: string) => tx(() => remove('moods', id))
export const clearMoods = () =>
  tx(async () => {
    for (const m of await db.moods.toArray()) await remove('moods', m.id)
  })
export const pruneMoods = () =>
  tx(async () => {
    const p = await getProfile()
    if (!p.moodDays) return
    const limit = addDays(dayIn(p.tz), -p.moodDays)
    for (const m of await db.moods.where('day').below(limit).toArray()) await remove('moods', m.id)
  })

/** Descanso deliberado: substitui o que estiver activo e não acumula carga. */
export const restUntil = (until: Day) =>
  tx(async () => {
    const day = await today()
    if (until <= day) throw new YetError('Escolhe uma data a partir de amanhã.')
    const open = (await db.rests.toArray()).find((r) => r.until > day)
    return open ? patch('rests', open.id, { until } as never) : insert('rests', { from: day, until } as never)
  })
export const endRest = () =>
  tx(async () => {
    const day = await today()
    for (const r of await db.rests.toArray())
      if (r.until > day) await (r.from === day ? remove('rests', r.id) : patch('rests', r.id, { until: day } as never))
  })
export const markReturnShown = async (key: string) =>
  saveProfile({ returnShownFor: key, returnShownDay: await today() })

/** Dia seguinte com prática prevista em qualquer meta activa. */
export async function nextPracticeDay(): Promise<Day> {
  const day = await today()
  const active = new Set((await db.goals.where('status').equals('activa').toArray()).map((g) => g.id))
  const days = (await db.plans.toArray()).filter((p) => active.has(p.goalId)).flatMap((p) => p.days)
  for (let i = 1; i <= 7; i++) if (days.includes(weekday(addDays(day, i)))) return addDays(day, i)
  return addDays(day, 1)
}

// ————— Competências e lembretes —————
export const addSkill = (name: string, goalIds: string[]) => tx(() => insert('skills', { name, goalIds } as never))
export const updateSkill = (id: string, change: { name?: string; goalIds?: string[] }) =>
  tx(() => patch('skills', id, change as never))
export const deleteSkill = (id: string) =>
  tx(async () => {
    for (const r of await db.ratings.where('skillId').equals(id).toArray()) await remove('ratings', r.id)
    await remove('skills', id)
  })
export const rateSkill = (skillId: string, score: number, note: string) =>
  tx(async () => insert('ratings', { skillId, score, note, day: await today() } as never))

export const saveReminder = (goalId: string, change: Partial<Reminder>) =>
  tx(async () => {
    const r = await db.reminders.where('goalId').equals(goalId).first()
    return r
      ? patch<Reminder>('reminders', r.id, change)
      : insert<Reminder>('reminders', {
          goalId,
          on: true,
          hour: '18:30',
          daily: false,
          snoozedUntil: null,
          lastDay: null,
          ...change,
        })
  })

// ————— Tarefas soltas e memórias —————
export const addNote = (kind: Note['kind'], text: string, day: Day | null = null, hour: string | null = null) =>
  tx(() => insert<Note>('notes', { kind, text, day, hour, doneAt: null, told: false }))
export const updateNote = (id: string, change: Partial<Note>) => tx(() => patch<Note>('notes', id, change))
export const finishNote = (id: string, done: boolean) => updateNote(id, { doneAt: done ? nowIso() : null })
export const deleteNote = (id: string) => tx(() => remove('notes', id))

// ————— Rascunhos —————
export const saveDraft = (id: string, value: unknown) => db.drafts.put({ id, value, updatedAt: nowIso() })
export const readDraft = async <T>(id: string) => (await db.drafts.get(id))?.value as T | undefined
export const dropDraft = (id: string) => db.drafts.delete(id)

/** Apaga tudo neste dispositivo, para a conta actual. */
export async function eraseAll() {
  await tx(async () => {
    for (const t of db.tables) await t.clear()
  })
}
