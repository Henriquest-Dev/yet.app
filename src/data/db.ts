import Dexie, { type EntityTable } from 'dexie'
import type {
  Draft,
  Goal,
  MoodDay,
  Note,
  OutboxItem,
  Plan,
  Profile,
  ProgressEvent,
  RecordItem,
  Reflection,
  Reminder,
  Rest,
  Session,
  Skill,
  SkillRating,
  Step,
  StoredFile,
} from '@/domain/types'

export class YetDb extends Dexie {
  profile!: EntityTable<Profile, 'id'>
  goals!: EntityTable<Goal, 'id'>
  plans!: EntityTable<Plan, 'id'>
  steps!: EntityTable<Step, 'id'>
  sessions!: EntityTable<Session, 'id'>
  events!: EntityTable<ProgressEvent, 'id'>
  records!: EntityTable<RecordItem, 'id'>
  files!: EntityTable<StoredFile, 'id'>
  reflections!: EntityTable<Reflection, 'id'>
  moods!: EntityTable<MoodDay, 'id'>
  skills!: EntityTable<Skill, 'id'>
  ratings!: EntityTable<SkillRating, 'id'>
  rests!: EntityTable<Rest, 'id'>
  reminders!: EntityTable<Reminder, 'id'>
  notes!: EntityTable<Note, 'id'>
  drafts!: EntityTable<Draft, 'id'>
  outbox!: EntityTable<OutboxItem, 'id'>

  constructor(name: string) {
    super(name)
    this.version(1).stores({
      profile: 'id',
      goals: 'id, status',
      plans: 'id, &goalId',
      steps: 'id, goalId',
      sessions: 'id, goalId, state, day',
      events: 'id, &key, goalId, sessionId',
      records: 'id, goalId, sessionId, type, day',
      files: 'id',
      reflections: 'id, goalId',
      moods: 'id, &day',
      skills: 'id',
      ratings: 'id, skillId',
      rests: 'id',
      reminders: 'id, &goalId',
      drafts: 'id',
      outbox: 'id, state',
    })
    this.version(2).stores({ notes: 'id, kind' })
  }
}

/** Entidades que fazem parte da cópia de segurança e da sincronização, por ordem de dependência. */
export const SYNCED = [
  'profile',
  'goals',
  'plans',
  'steps',
  'sessions',
  'records',
  'events',
  'reflections',
  'moods',
  'skills',
  'ratings',
  'rests',
  'reminders',
  'notes',
] as const
export type SyncedTable = (typeof SYNCED)[number]

// Cada conta tem a sua base de dados. Trocar de conta nunca mostra dados de outra pessoa.
const KEY = 'yet:conta'
export const LOCAL = 'local'
export const DEMO = 'demonstracao'

function readAccount() {
  try {
    return localStorage.getItem(KEY) || LOCAL
  } catch {
    return LOCAL
  }
}
let account = readAccount()
export let db = new YetDb(`yet-${account}`)
export const currentAccount = () => account

const listeners = new Set<() => void>()
export const onAccountChange = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
export function switchAccount(id: string) {
  if (id === account) return
  account = id
  db.close()
  db = new YetDb(`yet-${id}`)
  try {
    localStorage.setItem(KEY, id)
  } catch {
    // Sem localStorage a escolha dura só até fechar a aplicação.
  }
  listeners.forEach((fn) => fn())
}
