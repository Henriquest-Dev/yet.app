import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useData, useGoal, useRanked } from '@/app/data'
import { Bar, Button, css, cx, LinkButton, Row, Screen, Title } from '@/ui/kit'
import { CharacterPose } from '@/ui/brand'
import { checkReturn } from '@/domain/returning'
import { addDays, longDay, weekdayFull, diffDays } from '@/domain/calendar'
import { planNextStep } from '@/domain/planner'
import { markReturnShown, nextPracticeDay, prepareSession, restUntil, saveToday, startSession } from '@/data/repo'
import { useToast } from '@/ui/toast'
import { markAsked } from '../hoje/asked'
import { DateSheet } from '../shared'

type Why = 'tempo' | 'descanso' | 'dificil' | 'prioridade'
const OPTIONS: { key: Why; icon: 'relogio' | 'pausa' | 'alvo' | 'lapis'; title: string; next: string }[] = [
  { key: 'tempo', icon: 'relogio', title: 'Faltou-me tempo', next: 'Ver um plano mais leve' },
  { key: 'descanso', icon: 'pausa', title: 'Precisei de descansar', next: 'Escolher quando voltar' },
  { key: 'dificil', icon: 'alvo', title: 'O plano era difícil', next: 'Rever o meu ritmo' },
  { key: 'prioridade', icon: 'lapis', title: 'As prioridades mudaram', next: 'Rever a meta' },
]

export default function Retoma() {
  const [params] = useSearchParams()
  return params.get('v') === 'leve' ? <Lighter /> : <Welcome />
}

/** Mostra-se uma vez por ausência. Só a escolha confirmada altera alguma coisa. */
function Welcome() {
  const d = useData()
  const navigate = useNavigate()
  const { attempt } = useToast()
  const goal = useRanked()[0]
  const [why, setWhy] = useState<Why>('tempo')
  const marked = useRef(false)
  const { key } = checkReturn(d)
  useEffect(() => {
    if (marked.current) return
    marked.current = true
    markAsked(key)
    void markReturnShown(key)
  }, [key])
  const audios = d.records.filter((r) => r.type === 'audio').length
  const done = d.sessions.filter((s) => s.state === 'concluida').length
  const trace = audios
    ? `Guardaste ${audios} ${audios === 1 ? 'resposta' : 'respostas'}.`
    : done
      ? `Concluíste ${done} ${done === 1 ? 'sessão' : 'sessões'}.`
      : ''
  const lastAudio = d.records.find((r) => r.type === 'audio')
  const go = async () => {
    if (why === 'tempo') return navigate('/retomar?v=leve')
    if (why === 'descanso')
      return void attempt(async () => restUntil(await nextPracticeDay())).then(
        (ok) => ok && navigate('/descanso?escolher=1'),
      )
    navigate(goal ? `/metas/${goal.id}/editar${why === 'dificil' ? '?abrir=ritmo' : ''}` : '/metas')
  }
  return (
    <Screen
      tone="sol"
      top="De volta"
      back="/hoje"
      action={{ icon: 'fechar', label: 'Fechar e ir para Hoje', onClick: () => navigate('/hoje', { replace: true }) }}
      footer={
        <>
          <Button look="black" onClick={() => void go()}>
            {OPTIONS.find((o) => o.key === why)!.next}
          </Button>
          <LinkButton onClick={() => navigate('/hoje', { replace: true })}>Prefiro não responder</LinkButton>
        </>
      }
    >
      <Title>Que bom ver-te. Como foi a pausa?</Title>
      <p className={css.text} style={{ margin: '14px 0 20px' }}>
        {trace ? `${trace} Está tudo guardado.` : 'Se quiseres, ajustamos o próximo passo.'}
      </p>
      <div className={css.list}>
        {OPTIONS.map((o) => (
          <Row key={o.key} icon={o.icon} title={o.title} choice on={why === o.key} onClick={() => setWhy(o.key)} />
        ))}
        {lastAudio && <LinkButton to={`/registos/${lastAudio.id}`}>Ouvir a última resposta</LinkButton>}
      </div>
    </Screen>
  )
}

function Lighter() {
  const navigate = useNavigate()
  const { attempt } = useToast()
  const view = useGoal(useRanked()[0]?.id)
  if (!view)
    return (
      <Screen top="Retomar" footer={<Button to="/metas/nova">Criar uma meta</Button>}>
        <Title>Começa por uma meta.</Title>
      </Screen>
    )
  const { goal, plan, progress, sessions } = view
  const step = planNextStep({ goal, plan, sessions, minutes: 2 })
  const done = sessions.filter((s) => s.state === 'concluida').length
  const start = async () => {
    const s = await attempt(async () => {
      await saveToday({ minutes: 2 })
      const ready = await prepareSession(goal.id, step.task, 2)
      return startSession(ready.id)
    })
    if (s) navigate(`/sessao/${s.id}`)
  }
  return (
    <Screen
      top="Retomar"
      back="/retomar"
      footer={
        <>
          <Button onClick={() => void start()}>Começar com 2 minutos</Button>
          <LinkButton
            onClick={() =>
              void attempt(async () => restUntil(await nextPracticeDay())).then((ok) => ok && navigate('/descanso'))
            }
          >
            Descansar hoje
          </LinkButton>
        </>
      }
    >
      <Title>{goal.kind === 'ingles' ? 'Hoje bastam duas frases.' : 'Hoje bastam dois minutos.'}</Title>
      <p className={css.text} style={{ margin: '14px 0 20px' }}>
        {done
          ? `${done === 1 ? 'A sessão que fizeste continua guardada' : `As ${done} sessões que fizeste continuam guardadas`}.`
          : 'O teu plano continua guardado.'}
      </p>
      <section
        className={cx(css.card, css.sunCard)}
        style={{ minHeight: 190, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
      >
        <p className={css.eyebrow}>2 min / {goal.label}</p>
        <p className={css.h2} style={{ margin: '16px 0' }}>
          {step.task.title}
        </p>
        {progress.percent !== null && <Bar percent={progress.percent} label={progress.label} />}
      </section>
      <h2 className={css.h3} style={{ margin: '20px 0 14px' }}>
        A partir de amanhã
      </h2>
      <div className={css.list}>
        <Row
          icon="relogio"
          on
          end="certo"
          title={`Voltar aos ${plan?.minutes ?? 10} minutos`}
          sub="Sem acumular sessões em atraso."
        />
        <Row icon="lapis" title="Rever o meu ritmo" to={`/metas/${goal.id}/editar?abrir=ritmo`} />
      </div>
    </Screen>
  )
}

/** Pausa deliberada: sem lembretes, sem carga acumulada. */
export function Descanso() {
  const d = useData()
  const { attempt } = useToast()
  const [params] = useSearchParams()
  const [open, setOpen] = useState(params.has('escolher'))
  const rest = d.rests.find((r) => r.from <= d.today && r.until > d.today)
  const until = rest?.until ?? addDays(d.today, 1)
  const far = diffDays(d.today, until) > 6
  return (
    <Screen
      tone="sol"
      bare
      center
      footer={
        <>
          <Button look="black" to="/hoje">
            Voltar a Hoje
          </Button>
          <LinkButton onClick={() => setOpen(true)}>{rest ? 'Mudar a data' : 'Marcar uma pausa'}</LinkButton>
        </>
      }
    >
      <div style={{ marginTop: 64, marginBottom: 24 }}>
        <CharacterPose pose="descanso" size={270} className={css.float} />
      </div>
      <Title>
        {rest ? (
          <>
            Hoje é dia
            <br />
            de pausa.
          </>
        ) : (
          'Sem pausa marcada.'
        )}
      </Title>
      <p className={css.text} style={{ marginTop: 14 }}>
        {rest
          ? `A próxima sessão fica para ${far ? longDay(until) : weekdayFull(until)}. O teu progresso está guardado.`
          : 'Podes descansar quando precisares. O teu progresso fica guardado.'}
      </p>
      {open && (
        <DateSheet
          title="Quando queres voltar?"
          today={d.today}
          value={until}
          onClose={() => setOpen(false)}
          onPick={(x) =>
            void attempt(() => restUntil(x), 'Pausa marcada. Não enviamos lembretes até lá.').then(
              (ok) => ok && setOpen(false),
            )
          }
        />
      )}
    </Screen>
  )
}
