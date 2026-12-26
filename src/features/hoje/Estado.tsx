import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { markAsked } from './asked'
import { useNavigate } from 'react-router'
import { useData, useGoal, useRanked } from '@/app/data'
import { Button, css, LinkButton, Row, Screen, Title } from '@/ui/kit'
import { MOOD_LIST, MOODS, MoodTile } from '@/ui/brand'
import { BigFace } from '@/ui/face'
import { nextPracticeDay, prepareSession, restUntil, saveProfile, saveToday, skipMood } from '@/data/repo'
import { planNextStep } from '@/domain/planner'
import type { Mood } from '@/domain/types'
import { useToast } from '@/ui/toast'
import { KIND_ICON } from '../shared'
import { todayState } from './useNextStep'
import { TimePicker } from './Dial'
import s from './hoje.module.css'

const Sparks = ({ flip }: { flip?: boolean }) => (
  <svg
    width="26"
    height="30"
    viewBox="0 0 26 30"
    fill="none"
    stroke="#fff"
    strokeWidth="6"
    strokeLinecap="round"
    aria-hidden="true"
    style={{ transform: flip ? 'scaleX(-1)' : undefined }}
  >
    <path d="M14 4L22 13M4 19L14 25" />
  </svg>
)

/** Pergunta diária. Só muda o dia de hoje; a meta e o plano ficam como estavam. */
export function EstadoDiario() {
  const d = useData()
  const navigate = useNavigate()
  const { attempt } = useToast()
  const [mood, setMood] = useState<Mood>(todayState(d)?.mood ?? 4)
  useEffect(() => markAsked(d.today), [d.today])
  const group = useRef<HTMLDivElement>(null)
  // Ao arrastar, o rosto acompanha o dedo e passa por todos os estados intermédios.
  const [slide, setSlide] = useState<number>()
  const from = useRef<number | null>(null)
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (from.current === null || (slide === undefined && Math.abs(e.clientX - from.current) < 8)) return
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId)
    const box = e.currentTarget.getBoundingClientRect()
    const at = Math.min(5, Math.max(1, ((e.clientX - box.left) / box.width) * 5 + 0.5))
    setSlide(at)
    setMood(Math.round(at) as Mood)
  }
  const drop = () => {
    from.current = null
    setSlide(undefined)
  }
  const low = mood <= 2
  const pick = (m: Mood) => {
    setMood(m)
    ;(group.current?.children[m - 1] as HTMLElement | undefined)?.focus()
  }
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    pick((((mood - 1 + step + 5) % 5) + 1) as Mood)
  }
  const save = async (to: string) => {
    if (await attempt(() => saveToday({ mood }))) navigate(to)
  }
  return (
    <Screen
      tone="sol"
      bare
      footer={
        <>
          <Button look="black" mid onClick={() => void save(low ? '/tempo?curto=1' : '/tempo')}>
            {low ? 'Ver opção de 2 minutos' : 'Continuar'}
          </Button>
          {/* O lugar fica sempre reservado, para a página não saltar ao mudar de emoção. */}
          <div className={s.rest} data-on={low || undefined} inert={!low}>
            <LinkButton
              onClick={() =>
                void attempt(async () => {
                  await saveToday({ mood })
                  await restUntil(await nextPracticeDay())
                }).then(() => navigate('/descanso'))
              }
            >
              Descansar hoje
            </LinkButton>
          </div>
          <LinkButton onClick={() => void attempt(skipMood).then(() => navigate('/hoje'))}>Saltar</LinkButton>
        </>
      }
    >
      <div className={s.ask}>
        <BigFace mood={mood} at={slide} />
        <Title hero>Como estás hoje?</Title>
        <p className={s.feel} aria-live="polite">
          <Sparks />
          <span key={mood} className={`${css.h2} ${s.swap}`}>
            {MOODS[mood].feel}
          </span>
          <Sparks flip />
        </p>
        <div
          ref={group}
          className={s.tray}
          role="radiogroup"
          aria-label="Como estás hoje?"
          onKeyDown={keys}
          style={{ '--em': (slide ?? mood) - 1 } as CSSProperties}
          data-arrasta={slide !== undefined || undefined}
          onPointerDown={(e) => (from.current = e.clientX)}
          onPointerMove={drag}
          onPointerUp={drop}
          onPointerCancel={drop}
        >
          {MOOD_LIST.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={m === mood}
              aria-label={MOODS[m].name}
              title={MOODS[m].name}
              tabIndex={m === mood ? 0 : -1}
              onClick={() => pick(m)}
            >
              <MoodTile mood={m} />
            </button>
          ))}
        </div>
      </div>
    </Screen>
  )
}

export function TempoHoje() {
  const d = useData()
  const navigate = useNavigate()
  const { attempt } = useToast()
  const ranked = useRanked()
  const view = useGoal(ranked[0]?.id)
  const usual = view?.plan?.minutes ?? 10
  const short = new URLSearchParams(location.search).has('curto')
  const [minutes, setMinutes] = useState(short ? 2 : (todayState(d)?.minutes ?? (usual === 10 ? 5 : usual)))
  const step = view && planNextStep({ goal: view.goal, plan: view.plan, sessions: view.sessions, minutes })
  const open = async () => {
    if (!view || !step) return navigate('/hoje')
    const session = await attempt(async () => {
      await saveToday({ minutes })
      return prepareSession(view.goal.id, step.task, minutes)
    })
    if (session) navigate(`/sessao/${session.id}`)
  }
  return (
    <Screen
      top="Hoje"
      back="/hoje"
      footer={
        <>
          <Button onClick={() => void attempt(() => saveToday({ minutes })).then((ok) => ok && navigate('/hoje'))}>
            Ajustar a sessão
          </Button>
          <LinkButton
            onClick={() =>
              void attempt(async () => {
                await saveToday({ minutes: null })
                return saveProfile({})
              }).then((ok) => ok && navigate('/hoje'))
            }
          >
            Manter o plano habitual
          </LinkButton>
        </>
      }
    >
      <Title>Quanto tempo tens agora?</Title>
      <p className={css.text} style={{ marginTop: 14 }}>
        A sessão habitual dura {usual} minutos.
      </p>
      <TimePicker value={minutes} onChange={setMinutes} />
      {step && view && (
        <Row
          icon={KIND_ICON[view.goal.kind]}
          title={step.task.short}
          sub={step.task.instruction}
          onClick={() => void open()}
        />
      )}
    </Screen>
  )
}
