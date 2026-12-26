import { vi } from 'vitest'
import { db, switchAccount, LOCAL, SYNCED } from '@/data/db'
import { clock } from '@/domain/calendar'
import { createGoal, saveProfile, type GoalInput } from '@/data/repo'
import type { Goal, Plan, ProgressEvent, RecordItem, Session } from '@/domain/types'

const base = {
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-01T08:00:00.000Z',
  version: 1,
  ownerId: 'local',
}
let n = 0
const id = () => `t${++n}`
export const task = {
  key: 'en-dia',
  title: 'Fala sobre o teu dia.',
  short: 'Fala sobre o teu dia',
  lead: '',
  prompt: '«What did you do today?»',
  instruction: '',
  evidence: 'audio' as const,
}
export const goal = (x: Partial<Goal> = {}): Goal => ({
  ...base,
  id: id(),
  title: 'Falar inglês numa entrevista',
  label: 'Inglês',
  kind: 'ingles',
  why: '',
  wish: '',
  sign: '',
  measure: 'sessoes',
  unit: 'sessões',
  start: 0,
  target: 20,
  deadline: null,
  status: 'activa',
  priority: 0,
  achievedAt: null,
  smallStep: '',
  book: '',
  era: 1,
  eras: [],
  pausedOn: null,
  ...x,
})
export const plan = (goalId: string, x: Partial<Plan> = {}): Plan => ({
  ...base,
  id: id(),
  goalId,
  days: [0, 2, 4, 5],
  minutes: 10,
  hour: null,
  since: '2026-12-01',
  ...x,
})
export const event = (goalId: string, x: Partial<ProgressEvent> = {}): ProgressEvent => ({
  ...base,
  id: id(),
  goalId,
  key: id(),
  day: '2026-12-02',
  era: 1,
  type: 'soma',
  amount: 1,
  sessionId: null,
  recordId: null,
  undoneAt: null,
  ...x,
})
export const session = (goalId: string, x: Partial<Session> = {}): Session => ({
  ...base,
  id: id(),
  goalId,
  task,
  minutes: 10,
  state: 'concluida',
  day: '2026-12-02',
  spans: [],
  activeSeconds: 600,
  recordId: null,
  draft: '',
  completedAt: null,
  next: '',
  obstacle: '',
  ...x,
})
export const record = (x: Partial<RecordItem> = {}): RecordItem => ({
  ...base,
  id: id(),
  goalId: 'g',
  sessionId: null,
  type: 'audio',
  title: 'Resposta',
  text: '',
  value: null,
  unit: '',
  day: '2026-12-02',
  at: '2026-12-02T10:00:00.000Z',
  fileId: null,
  mime: 'audio/webm',
  size: 1,
  duration: 10,
  peaks: [],
  first: false,
  taskKey: '',
  prompt: '',
  repeatOf: null,
  ...x,
})

export function setClock(iso: string) {
  const at = { now: Date.parse(iso) }
  clock.now = () => new Date(at.now)
  return { tick: (seconds: number) => (at.now += seconds * 1000), to: (next: string) => (at.now = Date.parse(next)) }
}
/** Base de dados vazia, na conta local ou noutra. */
export async function empty(account: string = LOCAL) {
  switchAccount(account)
  await Promise.all([...SYNCED, 'files' as const, 'drafts' as const, 'outbox' as const].map((t) => db[t].clear()))
  localStorage.setItem('yet:conta', account)
}
export const input = (x: Partial<GoalInput> = {}): GoalInput => ({
  title: 'Falar inglês numa entrevista',
  label: 'Inglês',
  kind: 'ingles',
  why: '',
  wish: '',
  sign: '',
  measure: 'sessoes',
  unit: 'sessões',
  start: 0,
  target: 20,
  deadline: null,
  smallStep: '',
  book: '',
  steps: [],
  days: [0, 2, 4, 5],
  minutes: 10,
  hour: null,
  ...x,
})
/** Pessoa com a meta de inglês em 12 de 20. */
export async function person(x: Partial<GoalInput> = {}) {
  await saveProfile({
    name: 'Luís',
    fullName: 'Luís Manuel',
    tz: 'Africa/Maputo',
    onboarded: true,
    moodAskedDay: '2026-12-26',
  })
  return createGoal('ingles', input({ start: 12, ...x }))
}
export const noScroll = () => vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
