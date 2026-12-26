import { useState } from 'react'
import { Link, Navigate } from 'react-router'
import { useData, useGoal, useRanked, type GoalView } from '@/app/data'
import { Button, Chips, css, cx, LinkButton, Row, Screen, Sheet, Title } from '@/ui/kit'
import { CharacterPose, LineFace, MOODS } from '@/ui/brand'
import { WeekStrip } from '@/ui/charts'
import { wasAsked } from './asked'
import { checkReturn } from '@/domain/returning'
import { fullDay, hourLabel, isResting, nextOccurrence, relDay, weekdayFull } from '@/domain/calendar'
import { dotted } from '@/domain/goals'
import { minutesOf } from '@/domain/stats'
import { remaining, clockLabel } from '@/domain/timer'
import { clock } from '@/domain/calendar'
import { endRest, saveProfile } from '@/data/repo'
import { useToast } from '@/ui/toast'
import { KIND_ICON, recordDetail, TYPE_ICON } from '../shared'
import { MinutesCard } from '../evolucao/MinutesCard'
import { NextStepCard } from './TiltCard'
import { useNextStep } from './useNextStep'
import s from './hoje.module.css'

export default function Hoje() {
  const d = useData()
  const ranked = useRanked()
  const { attempt } = useToast()
  const view = useGoal(ranked[0]?.id)
  const next = useNextStep(view)
  const back = checkReturn(d)
  const resting = isResting(d.today, d.rests)

  // Uma resposta a meio vem antes de qualquer pergunta; a retoma vem antes do estado diário.
  const anyOpen = d.sessions.some((x) => ['curso', 'pausada', 'revisao'].includes(x.state))
  if (ranked.length && !anyOpen && !resting) {
    if (back.show && !wasAsked(back.key)) return <Navigate to="/retomar" replace />
    if (d.profile.moodAskedDay !== d.today && d.profile.returnShownDay !== d.today && !back.show && !wasAsked(d.today))
      return <Navigate to="/estado" replace />
  }

  const name = d.profile.name
  const mood = next.state?.mood
  return (
    <Screen area className={cx(s.page, css.wide)}>
      <div className={s.dayRow}>
        <p className={css.eyebrow}>{fullDay(d.today)}</p>
        <Link to="/estado" className={s.mood}>
          <LineFace mood={mood ?? 4} size={24} />
          {mood ? MOODS[mood].feel : 'Como estás?'}
        </Link>
      </div>
      <Title hero>{name ? `Olá, ${name}.` : 'Olá.'}</Title>
      {!view ? (
        <NoGoals />
      ) : (
        <div className={s.cols} style={{ marginTop: 20 }}>
          <div>
            {ranked.length > 1 && (
              <Chips
                label="Mudar de meta"
                options={ranked
                  .slice()
                  .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
                  .map((g) => [g.id, g.label] as const)}
                value={view.goal.id}
                onChange={(id) => void attempt(() => saveProfile({ focusGoalId: id }))}
              />
            )}
            <div style={{ margin: '31px 0 39px' }}>
              <Step view={view} next={next} />
            </div>
            {resting && (
              <div style={{ marginBottom: 18 }}>
                <RestRow />
              </div>
            )}
            {next.step?.next && !next.open && (
              <div style={{ marginBottom: 18 }}>
                <Row
                  icon="estrela"
                  title={`Na próxima vez quero ${next.step.next}`}
                  sub="Escreveste isto na última sessão."
                  to={`/metas/${view.goal.id}`}
                />
              </div>
            )}
            <Path view={view} others={ranked.filter((g) => g.id !== view.goal.id)} done={next.doneToday.length > 0} />
          </div>
          <div className={cx(s.onlyWide, css.stackS)}>
            <Link to="/estado" className={css.card} style={{ textDecoration: 'none', padding: 24 }}>
              <div className={css.between} style={{ marginBottom: 14 }}>
                <h2 className={css.h2}>Como estás hoje?</h2>
                {mood && <LineFace mood={mood} size={48} />}
              </div>
              <WeekStrip today={d.today} />
            </Link>
            <MinutesCard goal={view.goal} period="semana" />
            <Row
              icon="relogio"
              title="Máquina do tempo"
              sub={
                view.records.length
                  ? view.records.at(-1)?.type === 'audio'
                    ? 'Ouvir a primeira gravação'
                    : 'Volta ao teu primeiro registo.'
                  : 'Guarda o primeiro momento.'
              }
              to={view.records.length ? '/memorias' : `/ponto-de-partida/${view.goal.id}`}
            />
          </div>
        </div>
      )}
    </Screen>
  )
}

function Step({ view, next }: { view: GoalView; next: ReturnType<typeof useNextStep> }) {
  const { step, open } = next
  if (!step) return null
  if (open) {
    const left = remaining(open, clock.now().getTime())
    return (
      <NextStepCard
        view={view}
        title={open.state === 'revisao' ? 'Revê a tua resposta.' : 'Retoma o que ficou a meio.'}
        meta={open.state === 'revisao' ? open.task.short : `Faltam ${clockLabel(left)}`}
        onGo={next.go}
        goLabel={`Retomar: ${open.task.short}`}
      />
    )
  }
  const showMinutes = view.goal.kind === 'ingles' || view.progress.target === null
  return (
    <NextStepCard
      view={view}
      title={dotted(step.task.short)}
      meta={showMinutes ? `${step.minutes} min` : view.progress.label}
      onGo={next.go}
      goLabel={`Abrir sessão: ${step.task.short}, ${step.minutes} minutos`}
    />
  )
}

function Path({ view, others, done }: { view: GoalView; others: { id: string }[]; done: boolean }) {
  const { goal, records, progress } = view
  const [closing, setClosing] = useState(false)
  const first = records.find((r) => r.first) ?? records.at(-1)
  const last = records[0]
  const d = useData()
  const other = useGoal(others[0]?.id)
  return (
    <div className={css.stackS}>
      <div className={cx(css.between, s.onlyNarrow)} style={{ marginBottom: 12 }}>
        <h2 className={css.h3}>{goal.kind === 'ingles' || !last ? 'O teu percurso' : 'Último registo'}</h2>
        {(goal.kind === 'ingles' || !last) && <p className={css.note}>{progress.label}</p>}
      </div>
      <div className={cx(s.onlyNarrow, css.stackS)}>
        {!last ? (
          <Row
            icon="relogio"
            title="Máquina do tempo"
            sub="Guarda o primeiro momento."
            to={`/ponto-de-partida/${goal.id}`}
          />
        ) : goal.kind === 'ingles' ? (
          <Row
            icon="relogio"
            title="Máquina do tempo"
            sub={first?.type === 'audio' ? 'Ouve a tua primeira resposta.' : 'Volta ao teu primeiro registo.'}
            to={`/registos/${first!.id}`}
          />
        ) : (
          <Row
            icon={goal.kind === 'livre' ? TYPE_ICON[last.type] : KIND_ICON[goal.kind]}
            title={last.title}
            sub={
              last.unit === 'página'
                ? `Ficaste na página ${last.value}.`
                : `${recordDetail(last)} • ${relDay(last.day, d.today)}`
            }
            to={`/registos/${last.id}`}
          />
        )}
      </div>
      {other && (
        <div className={s.onlyWide}>
          <OtherRow view={other} />
        </div>
      )}
      {done && (
        <Row icon="certo" title="Feito por hoje" sub="Vê o resumo e fecha o dia." onClick={() => setClosing(true)} />
      )}
      {closing && <DaySummary onClose={() => setClosing(false)} />}
    </div>
  )
}
function OtherRow({ view }: { view: GoalView }) {
  return (
    <Row
      icon={KIND_ICON[view.goal.kind]}
      title={view.goal.title}
      sub={[view.progress.label, view.plan?.hour && hourLabel(view.plan.hour)].filter(Boolean).join(' • ')}
      to={`/metas/${view.goal.id}`}
    />
  )
}

function DaySummary({ onClose }: { onClose: () => void }) {
  const d = useData()
  const list = d.sessions.filter((x) => x.state === 'concluida' && x.day === d.today)
  const mins = list.reduce((n, x) => n + minutesOf(x), 0)
  const nextDay = d.plans
    .map((p) =>
      d.goals.find((g) => g.id === p.goalId)?.status === 'activa' ? nextOccurrence(p, d.today, d.rests) : null,
    )
    .filter((x) => x && x > d.today)
    .sort()[0]
  return (
    <Sheet title="O teu dia." onClose={onClose}>
      <div className={css.stack}>
        <p className={css.text}>
          {list.length === 1 ? 'Concluíste 1 sessão' : `Concluíste ${list.length} sessões`}
          {mins ? `, com ${mins} ${mins === 1 ? 'minuto' : 'minutos'} de prática.` : '.'}
        </p>
        <ul className={css.stackS}>
          {list.map((x) => (
            <li key={x.id}>
              <Row
                icon="certo"
                title={x.task.short}
                sub={d.goals.find((g) => g.id === x.goalId)?.label}
                to={x.recordId ? `/registos/${x.recordId}` : `/metas/${x.goalId}`}
              />
            </li>
          ))}
        </ul>
        {nextDay && <p className={css.text}>A próxima prática está prevista para {weekdayFull(nextDay)}.</p>}
        <Button onClick={onClose} icon="certo">
          Fechar o dia
        </Button>
      </div>
    </Sheet>
  )
}

function RestRow() {
  const d = useData()
  const { attempt } = useToast()
  const rest = d.rests.find((r) => r.from <= d.today && r.until > d.today)
  if (!rest) return null
  return (
    <div className={css.stackS}>
      <Row
        icon="lua"
        title="Estás de pausa"
        sub={`A próxima sessão fica para ${weekdayFull(rest.until)}.`}
        to="/descanso"
      />
      <LinkButton onClick={() => void attempt(endRest, 'Pausa terminada. Quando quiseres, começa.')}>
        Terminar a pausa
      </LinkButton>
    </div>
  )
}

function NoGoals() {
  return (
    <div className={cx(css.body, css.center)} style={{ gap: 14, paddingTop: 26 }}>
      <CharacterPose pose="aviao" size={260} className={css.float} />
      <h2 className={css.h2}>O que queres conseguir?</h2>
      <p className={css.text}>Escolhe uma coisa que ainda não consegues fazer. Começamos com um passo pequeno.</p>
      <Button look="sun" to="/metas/nova">
        Criar a primeira meta
      </Button>
    </div>
  )
}
