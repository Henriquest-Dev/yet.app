import { useMemo } from 'react'
import { useNavigate } from 'react-router'
import { useData, type GoalView } from '@/app/data'
import { planNextStep } from '@/domain/planner'
import { prepareSession } from '@/data/repo'
import { useToast } from '@/ui/toast'

const OPEN = ['curso', 'pausada', 'revisao']
export const todayState = (d: ReturnType<typeof useData>) => (d.profile.today?.day === d.today ? d.profile.today : null)

export function useNextStep(view: GoalView | null) {
  const d = useData()
  const navigate = useNavigate()
  const { attempt } = useToast()
  const state = todayState(d)
  const step = useMemo(
    () =>
      view
        ? planNextStep({
            goal: view.goal,
            plan: view.plan,
            sessions: view.sessions,
            minutes: state?.minutes,
            mood: state?.mood,
          })
        : null,
    [view, state],
  )
  const open = view?.sessions.find((s) => OPEN.includes(s.state)) ?? null
  const ready = view?.sessions.find((s) => s.state === 'preparada' && s.day === d.today) ?? null
  const doneToday = view?.sessions.filter((s) => s.state === 'concluida' && s.day === d.today) ?? []
  return {
    step,
    open,
    ready,
    doneToday,
    state,
    go: async () => {
      if (!view || !step) return
      const s = await attempt(() =>
        open ? Promise.resolve(open) : prepareSession(view.goal.id, step.task, step.minutes),
      )
      if (s) navigate(`/sessao/${s.id}`)
    },
  }
}
