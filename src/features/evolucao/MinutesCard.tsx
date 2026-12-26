import { useState } from 'react'
import { useData } from '@/app/data'
import { PeriodChart } from '@/ui/charts'
import { css, Row, Sheet } from '@/ui/kit'
import { relDay } from '@/domain/calendar'
import { minutesOf, periodStats, type Bar, type Period } from '@/domain/stats'
import type { Goal } from '@/domain/types'

export function MinutesCard({ goal, period }: { goal: Goal; period: Period }) {
  const d = useData()
  const st = periodStats(d.sessions, period, d.today, goal.id)
  const [picked, setPicked] = useState<Bar | null>(null)
  const list = picked
    ? d.sessions.filter(
        (s) => s.goalId === goal.id && s.state === 'concluida' && s.day >= picked.from && s.day <= picked.to,
      )
    : []
  return (
    <section className={css.card} aria-label={`Minutos de ${goal.label}`}>
      <div className={css.between} style={{ marginBottom: -22 }}>
        <h2 className={css.eyebrow}>Minutos de {goal.label}</h2>
        <p className={css.h2} style={{ whiteSpace: 'nowrap' }}>
          {st.minutes} min
        </p>
      </div>
      <PeriodChart
        caption={`${st.minutes} minutos entre ${st.range}, em ${st.sessions} sessões`}
        series={[{ name: goal.label, color: 'var(--sol)', bars: st.bars }]}
        onPick={setPicked}
      />
      <p className={css.note} style={{ marginTop: 4 }}>
        {st.range} • {st.sessions === 1 ? '1 sessão' : `${st.sessions} sessões`}
      </p>
      {picked && (
        <Sheet title={picked.name} onClose={() => setPicked(null)}>
          <div className={css.list}>
            {list.length ? (
              list.map((s) => (
                <Row
                  key={s.id}
                  icon="certo"
                  title={s.task.short}
                  sub={`${relDay(s.day, d.today)} • ${minutesOf(s)} min`}
                  to={s.recordId ? `/registos/${s.recordId}` : `/metas/${s.goalId}`}
                />
              ))
            ) : (
              <p className={css.text}>Sem registo. Um dia sem registo não é um zero.</p>
            )}
          </div>
        </Sheet>
      )}
    </section>
  )
}
