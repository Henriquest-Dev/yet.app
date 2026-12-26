import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { currentAccount, db, onAccountChange } from '@/data/db'
import { blankProfile, getProfile, pruneMoods } from '@/data/repo'
import { askedReading, onReading, reveal } from '@/data/settled'
import { dayIn } from '@/domain/calendar'
import { progressOf } from '@/domain/progress'
import { rankGoals } from '@/domain/planner'
import type {
  Day,
  Goal,
  MoodDay,
  Note,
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
} from '@/domain/types'

export interface Data {
  profile: Profile
  goals: Goal[]
  plans: Plan[]
  steps: Step[]
  sessions: Session[]
  events: ProgressEvent[]
  records: RecordItem[]
  reflections: Reflection[]
  moods: MoodDay[]
  skills: Skill[]
  ratings: SkillRating[]
  rests: Rest[]
  reminders: Reminder[]
  notes: Note[]
  pending: number
  today: Day
}
const Ctx = createContext<Data | null>(null)
export function useData() {
  const d = useContext(Ctx)
  if (!d) throw new Error('useData fora de DataProvider')
  return d
}

function useToday(tz: string) {
  const [day, setDay] = useState(() => dayIn(tz))
  useEffect(() => {
    const check = () => setDay(dayIn(tz))
    check()
    const t = setInterval(check, 20_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', check)
    }
  }, [tz])
  return day
}

/** Uma só leitura reactiva alimenta todas as áreas: os números nunca divergem entre páginas. */
export function DataProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const account = useSyncExternalStore(onAccountChange, currentAccount)
  const reading = useSyncExternalStore(onReading, askedReading)
  const [failed, setFailed] = useState(false)
  const raw = useLiveQuery(async () => {
    try {
      const [
        profile,
        goals,
        plans,
        steps,
        sessions,
        events,
        records,
        reflections,
        moods,
        skills,
        ratings,
        rests,
        reminders,
        notes,
        pending,
      ] = await Promise.all([
        getProfile(),
        db.goals.toArray(),
        db.plans.toArray(),
        db.steps.orderBy('goalId').toArray(),
        db.sessions.toArray(),
        db.events.toArray(),
        db.records.toArray(),
        db.reflections.toArray(),
        db.moods.toArray(),
        db.skills.toArray(),
        db.ratings.toArray(),
        db.rests.toArray(),
        db.reminders.toArray(),
        db.notes.toArray(),
        db.outbox.count(),
      ])
      goals.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      steps.sort((a, b) => a.order - b.order)
      // Primeiro o que tem data, por ordem; depois o resto.
      const when = (n: Note) => `${n.day ?? '9999'}${n.hour ?? '99:99'}${n.createdAt}`
      notes.sort((a, b) => when(a).localeCompare(when(b)))
      records.sort((a, b) => b.at.localeCompare(a.at))
      moods.sort((a, b) => b.day.localeCompare(a.day))
      return {
        reading,
        account,
        profile,
        goals,
        plans,
        steps,
        sessions,
        events,
        records,
        reflections,
        moods,
        skills,
        ratings,
        rests,
        reminders,
        notes,
        pending,
      }
    } catch (e) {
      console.error(e)
      setFailed(true)
      return undefined
    }
  }, [account, reading])
  const today = useToday(raw?.profile.tz ?? blankProfile().tz)
  const value = useMemo(() => (raw && raw.account === account ? { ...raw, today } : null), [raw, today, account])
  useEffect(() => {
    if (raw) reveal(raw.reading)
  }, [raw])
  useEffect(() => void pruneMoods().catch(() => {}), [account, today])

  if (failed) return <StorageError />
  return value ? <Ctx.Provider value={value}>{children}</Ctx.Provider> : fallback
}

function StorageError() {
  return (
    <main style={{ padding: 28, maxWidth: 480, margin: 'auto' }}>
      <h1>Não conseguimos abrir os teus dados.</h1>
      <p>
        O navegador bloqueou o armazenamento deste dispositivo. Isto acontece em algumas janelas privadas. Abre o Yet.
        numa janela normal e tenta outra vez.
      </p>
      <button type="button" onClick={() => location.reload()} style={{ minHeight: 48, fontWeight: 700 }}>
        Tentar novamente
      </button>
    </main>
  )
}

// ————— Selectores partilhados —————
export function useGoal(id: string | null | undefined) {
  const d = useData()
  return useMemo(() => {
    const goal = d.goals.find((g) => g.id === id)
    if (!goal) return null
    return {
      goal,
      plan: d.plans.find((p) => p.goalId === goal.id),
      steps: d.steps.filter((s) => s.goalId === goal.id),
      progress: progressOf(goal, d.events, d.steps),
      sessions: d.sessions.filter((s) => s.goalId === goal.id),
      records: d.records.filter((r) => r.goalId === goal.id),
      reminder: d.reminders.find((r) => r.goalId === goal.id),
    }
  }, [d, id])
}
export type GoalView = NonNullable<ReturnType<typeof useGoal>>

export function useRanked() {
  const d = useData()
  return useMemo(
    () =>
      rankGoals({
        goals: d.goals,
        plans: d.plans,
        sessions: d.sessions,
        rests: d.rests,
        focusGoalId: d.profile.focusGoalId,
        today: d.today,
      }),
    [d],
  )
}
