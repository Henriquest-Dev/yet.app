import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useData, useGoal, type GoalView } from '@/app/data'
import { Area, Bar, Button, Chips, css, Field, LinkButton, Row, Screen, Sheet, Title, useBack } from '@/ui/kit'
import { CharacterPose } from '@/ui/brand'
import { ProgressRing } from '@/ui/charts'
import { Icon } from '@/ui/icons'
import { clock } from '@/domain/calendar'
import { clockLabel, remaining, secondsIn } from '@/domain/timer'
import { areaName, dotted } from '@/domain/goals'
import { planNextStep, surpriseFor } from '@/domain/planner'
import { num, unitFor } from '@/domain/progress'
import { suggestPair } from '@/domain/compare'
import { toRef } from '@/domain/tasks'
import type { Session } from '@/domain/types'
import {
  completeSession,
  dropDraft,
  pauseSession,
  readDraft,
  resumeSession,
  reviewSession,
  saveDraft,
  saveEvidence,
  startSession,
  undoCompletion,
  updateGoal,
  updateRecord,
  updateSession,
  abandonSession,
  type CompleteInput,
} from '@/data/repo'
import { useToast } from '@/ui/toast'
import { AudioCapture } from '../registos/Capture'
import { MediaView } from '../shared'
import { NextStepCard } from '../hoje/TiltCard'
import { TimePicker } from '../hoje/Dial'
import { NotFound } from '../entrada/Outros'

/** O estado guardado decide o ecrã: recarregar volta sempre ao mesmo ponto. */
export default function Sessao() {
  const { id } = useParams()
  const d = useData()
  const session = d.sessions.find((s) => s.id === id)
  const view = useGoal(session?.goalId)
  const [params, setParams] = useSearchParams()
  if (!session || !view) return <NotFound />
  const mode = params.get('v')
  const show = (v: string | null) => setParams(v ? { v } : {}, { replace: true })
  const p = { session, view, show }
  if (session.state === 'concluida') return <Done {...p} />
  if (session.state === 'abandonada')
    return <NotFound text="Esta sessão foi deixada de lado. Podes começar outra em Hoje." />
  if (session.state === 'preparada') return mode === 'surpresa' ? <Surprise {...p} /> : <Preview {...p} />
  if (mode === 'gravar') return <RecordStep {...p} />
  if (mode === 'escrever') return <WriteStep {...p} />
  if (session.state === 'revisao') return <Review key={session.id} {...p} />
  return session.state === 'pausada' ? <Paused {...p} /> : <Focus {...p} />
}
interface P {
  session: Session
  view: GoalView
  show: (v: string | null) => void
}

function Preview({ session, view, show }: P) {
  const navigate = useNavigate()
  const back = useBack('/hoje')
  const { attempt } = useToast()
  const [picking, setPicking] = useState(false)
  const [minutes, setMinutes] = useState(session.minutes)
  const { task } = session
  const start = () => void attempt(() => startSession(session.id))
  const adjust = () => {
    // Mudar a duração muda a tarefa concreta; o plano habitual fica igual.
    const step = planNextStep({
      goal: view.goal,
      plan: view.plan,
      sessions: view.sessions.filter((s) => s.id !== session.id),
      minutes,
    })
    void attempt(() => updateSession(session.id, { minutes, task: toRef(step.task) })).then(() => setPicking(false))
  }
  return (
    <Screen
      top="Sessão de hoje"
      action={{ icon: 'fechar', label: 'Fechar', onClick: () => navigate('/hoje') }}
      back={back}
      footer={
        <>
          <Button onClick={start}>Começar sessão</Button>
          <LinkButton onClick={() => show('surpresa')}>Trocar desafio</LinkButton>
        </>
      }
    >
      <div style={{ margin: '10px 0 24px' }}>
        <NextStepCard
          view={view}
          title={dotted(task.short)}
          meta={`${session.minutes} min`}
          onGo={start}
          goLabel="Começar sessão"
          heading="h1"
          low
        />
      </div>
      <h2 className={css.h3}>{task.lead}</h2>
      <p className={css.h2} style={{ marginTop: 10 }}>
        {task.prompt}
      </p>
      <p className={css.text} style={{ margin: '6px 0 16px' }}>
        {task.instruction}
      </p>
      <Row
        icon="relogio"
        title={`${session.minutes} minutos`}
        sub="Ajustar duração"
        onClick={() => {
          setMinutes(session.minutes)
          setPicking(true)
        }}
      />
      <p className={css.note} style={{ marginTop: 14 }}>
        {planNextStep({ goal: view.goal, plan: view.plan, sessions: [], minutes: session.minutes }).criterion}
      </p>
      {picking && (
        <Sheet title="Quanto tempo tens?" onClose={() => setPicking(false)}>
          <TimePicker value={minutes} onChange={setMinutes} />
          <div style={{ marginTop: 16 }}>
            <Button onClick={adjust} icon="certo">
              Usar {minutes} minutos
            </Button>
          </div>
        </Sheet>
      )}
    </Screen>
  )
}

function Surprise({ session, view, show }: P) {
  const { attempt } = useToast()
  const [own, setOwn] = useState('')
  const task = surpriseFor(view.goal, session.task.key, session.minutes)
  const accept = async () => {
    const mine = own.trim()
    const next = task
      ? toRef(task)
      : {
          key: 'propria',
          title: dotted(mine),
          short: mine,
          lead: 'A tua ideia',
          prompt: `«${mine}»`,
          instruction: 'Faz como imaginaste e guarda o que quiseres.',
          evidence: 'texto' as const,
        }
    if (await attempt(() => updateSession(session.id, { task: next }))) show(null)
  }
  return (
    <Screen
      tone="sol"
      top="Desafio surpresa"
      back={() => show(null)}
      center
      footer={
        <>
          <Button look="black" onClick={() => void accept()} disabled={!task && own.trim().length < 3}>
            Aceitar desafio
          </Button>
          <LinkButton onClick={() => show(null)}>Voltar à sessão</LinkButton>
        </>
      }
    >
      <div style={{ margin: '4px 0 16px' }}>
        <CharacterPose pose="aviao" size={165} className={css.float} />
      </div>
      <Title className={css.h1}>{task ? task.title : 'Inventa o teu.'}</Title>
      <p className={css.text} style={{ margin: '14px 0 20px' }}>
        {task ? task.instruction : 'Não temos outra ideia que caiba neste tempo. O que gostavas de experimentar?'}
      </p>
      {task ? (
        <div className={css.card} style={{ width: '100%', textAlign: 'left' }}>
          <p className={css.eyebrow} style={{ marginBottom: 10 }}>
            Exemplo
          </p>
          <p className={css.h2}>{task.prompt}</p>
        </div>
      ) : (
        <div style={{ width: '100%', textAlign: 'left' }}>
          <Field label="A minha ideia" value={own} onChange={(e) => setOwn(e.target.value)} maxLength={80} />
        </div>
      )}
      <p className={css.note} style={{ marginTop: 14 }}>
        Substitui só esta sessão. Se não te apetecer, volta atrás.
      </p>
    </Screen>
  )
}

function useClock(active: boolean) {
  const [now, setNow] = useState(() => clock.now().getTime())
  useEffect(() => {
    if (!active) return
    const tick = () => setNow(clock.now().getTime())
    tick()
    const t = setInterval(tick, 500)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [active])
  return now
}
const evidenceAction = (s: Session) =>
  s.task.evidence === 'audio'
    ? { icon: 'microfone' as const, label: 'Gravar resposta', v: 'gravar' }
    : s.task.evidence === 'pagina'
      ? { icon: 'livro' as const, label: 'Marcar página', v: 'escrever' }
      : { icon: 'lapis' as const, label: 'Escrever aqui', v: 'escrever' }

function Focus({ session, view, show }: P) {
  const navigate = useNavigate()
  const { attempt } = useToast()
  const now = useClock(true)
  const left = remaining(session, now)
  const action = evidenceAction(session)
  const leave = () => void attempt(() => pauseSession(session.id)).then((ok) => ok && navigate('/hoje'))
  return (
    <Screen
      tone="noite"
      top={areaName(view.goal)}
      center
      back={leave}
      action={{ icon: 'fechar', label: 'Sair e continuar depois', onClick: leave }}
      footer={
        <>
          <Button look="sun" onClick={() => void attempt(() => reviewSession(session.id))}>
            Terminar sessão
          </Button>
          <LinkButton onClick={leave}>Sair e continuar depois</LinkButton>
        </>
      }
    >
      <p className={css.eyebrow} style={{ margin: '4px 0 27px' }}>
        Sessão em curso
      </p>
      <ProgressRing
        size={246}
        stroke={13}
        ratio={left / (session.minutes * 60)}
        track="#363636"
        label={`Faltam ${clockLabel(left)} de ${session.minutes} minutos`}
      >
        <p className={css.big} role="timer">
          {clockLabel(left)}
        </p>
        <p className={css.note}>{left ? 'tempo restante' : 'podes terminar ou continuar'}</p>
      </ProgressRing>
      <div style={{ marginTop: 22 }}>
        <Title className={css.h2}>{dotted(session.task.short)}</Title>
      </div>
      <p className={css.text} style={{ margin: '8px 0 20px' }}>
        {session.task.prompt}
      </p>
      <div className={css.between} style={{ width: '100%', gap: 8 }}>
        <button
          type="button"
          className={css.round}
          aria-label="Pausar sessão"
          onClick={() => void attempt(() => pauseSession(session.id))}
        >
          <Icon name="pausa" />
        </button>
        <Button look="sun" icon={action.icon} onClick={() => show(action.v)}>
          {action.label}
        </Button>
      </div>
    </Screen>
  )
}

function Paused({ session, view }: P) {
  const navigate = useNavigate()
  const { attempt } = useToast()
  return (
    <Screen
      top={areaName(view.goal)}
      center
      back="/hoje"
      footer={
        <>
          <Button onClick={() => void attempt(() => resumeSession(session.id))}>Continuar sessão</Button>
          <LinkButton onClick={() => navigate('/hoje')}>Guardar para depois</LinkButton>
        </>
      }
    >
      <div style={{ margin: '18px 0' }}>
        <CharacterPose pose="descanso" size={219} />
      </div>
      <Title>Sessão em pausa.</Title>
      <p className={css.h2} style={{ margin: '14px 0 8px' }}>
        {clockLabel(remaining(session, clock.now().getTime()))}
      </p>
      <p className={css.text}>O tempo ficou guardado. Podes voltar quando quiseres.</p>
      <LinkButton
        className={css.note}
        style={{ marginTop: 10 }}
        onClick={() =>
          void attempt(() => abandonSession(session.id), 'Sessão deixada de lado. Não fica nada em atraso.').then(
            (ok) => ok && navigate('/hoje'),
          )
        }
      >
        Deixar esta sessão
      </LinkButton>
    </Screen>
  )
}

function RecordStep({ session, view, show }: P) {
  const finish = async (blob: { blob: Blob; duration: number; peaks: number[] }, note: string) => {
    const r = await saveEvidence({
      id: `s-${session.id}`,
      goalId: view.goal.id,
      sessionId: session.id,
      type: 'audio',
      title: session.task.short,
      text: note,
      file: blob.blob,
      duration: blob.duration,
      peaks: blob.peaks,
      taskKey: session.task.key,
      prompt: session.task.prompt,
    })
    await reviewSession(session.id, r.id)
    // Uma sessão que se conta a si própria termina aqui; as outras precisam de confirmação.
    if (selfCounting(view)) await completeSession(session.id)
    show(null)
  }
  return (
    <AudioCapture
      draftKey={`gravacao:${session.id}`}
      hint={session.task.prompt}
      onBack={() => show(null)}
      onWrite={() => show('escrever')}
      onSkip={() => void reviewSession(session.id).then(() => show(null))}
      saveLabel={selfCounting(view) ? 'Guardar e concluir' : 'Guardar e continuar'}
      onSave={finish}
    />
  )
}
const selfCounting = (v: GoalView) =>
  v.goal.measure === 'sessoes' || v.goal.measure === 'minutos' || v.goal.measure === 'aberta'

function WriteStep({ session, view, show }: P) {
  const page = session.task.evidence === 'pagina'
  const key = `texto:${session.id}`
  const { attempt } = useToast()
  const lastPage = view.records.find((r) => r.unit === 'página' && r.sessionId !== session.id)?.value ?? null
  const [text, setText] = useState(session.draft)
  const [pageNo, setPageNo] = useState(lastPage === null ? '' : String(lastPage))
  const [book, setBook] = useState(view.goal.book)
  const [error, setError] = useState('')
  const loaded = useRef(false)
  useEffect(() => {
    void readDraft<{ text: string; pageNo: string }>(key).then((x) => {
      if (x) {
        setText(x.text)
        if (x.pageNo) setPageNo(x.pageNo)
      }
      loaded.current = true
    })
  }, [key])
  useEffect(() => {
    if (loaded.current) void saveDraft(key, { text, pageNo }).catch(() => {})
  }, [key, text, pageNo])
  const save = async () => {
    const n = Number(pageNo)
    if (page && (!pageNo || !Number.isInteger(n) || n < 0)) return setError('Escreve o número da página onde ficaste.')
    if (!page && !text.trim()) return setError('Escreve pelo menos uma palavra, ou volta atrás.')
    await attempt(async () => {
      if (page && book.trim() !== view.goal.book) await updateGoal(view.goal.id, { book: book.trim() })
      const r = await saveEvidence({
        id: `s-${session.id}`,
        goalId: view.goal.id,
        sessionId: session.id,
        type: page ? 'valor' : 'nota',
        title: page ? book.trim() || 'O meu livro' : text.trim().split('\n')[0]!.slice(0, 48),
        text,
        value: page ? n : null,
        unit: page ? 'página' : '',
        taskKey: session.task.key,
        prompt: session.task.prompt,
      })
      await reviewSession(session.id, r.id)
      await dropDraft(key)
      show(null)
    })
  }
  const diff = lastPage !== null && pageNo ? Number(pageNo) - lastPage : 0
  return (
    <Screen
      top={areaName(view.goal)}
      back={() => show(null)}
      footer={
        <>
          <Button onClick={() => void save()}>Guardar e rever</Button>
          <p className={css.note} style={{ textAlign: 'center' }}>
            O rascunho fica guardado neste dispositivo.
          </p>
        </>
      }
    >
      <Title>{page ? 'Onde ficaste?' : dotted(session.task.short)}</Title>
      <div className={css.stack} style={{ marginTop: 16 }}>
        {page ? (
          <>
            <Field
              label="Que livro estás a ler?"
              value={book}
              onChange={(e) => setBook(e.target.value)}
              placeholder="Título do livro"
              maxLength={80}
            />
            <PageCard
              value={pageNo}
              onChange={(v) => {
                setPageNo(v)
                setError('')
              }}
              diff={diff}
              error={error}
            />
            <Area
              label="Uma ideia para guardar"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Opcional"
            />
          </>
        ) : (
          <>
            <p className={css.text}>{session.task.instruction}</p>
            <Area
              label={session.task.prompt}
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                setError('')
              }}
              error={error}
              rows={9}
              autoFocus
              hint={session.task.evidence === 'audio' ? 'Fica guardado como texto, não como prova de fala.' : undefined}
            />
          </>
        )}
      </div>
    </Screen>
  )
}
export function PageCard({
  value,
  onChange,
  diff,
  error,
}: {
  value: string
  onChange: (v: string) => void
  diff: number
  error?: string
}) {
  return (
    <div className={`${css.card} ${css.sunCard}`}>
      <label className={css.eyebrow} htmlFor="pagina">
        Página actual
      </label>
      <input
        id="pagina"
        type="number"
        inputMode="numeric"
        min={0}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={css.big}
        aria-invalid={!!error}
        style={{
          display: 'block',
          width: '100%',
          background: 'none',
          border: 0,
          padding: 0,
          height: 66,
          margin: '0 0 2px',
          appearance: 'textfield',
          borderRadius: 8,
        }}
        placeholder="0"
      />
      <p className={css.note} role={error ? 'alert' : undefined}>
        {error ||
          (diff > 0
            ? `Mais ${diff} ${diff === 1 ? 'página' : 'páginas'} desde o último registo.`
            : diff < 0
              ? 'Voltaste atrás. Também conta.'
              : 'Marca onde paraste de ler.')}
      </p>
    </div>
  )
}

const OBSTACLES = [
  ['', 'Correu bem'],
  ['tempo', 'Faltou tempo'],
  ['dificil', 'Foi difícil'],
  ['interesse', 'Perdi o interesse'],
] as const

/** Confirma o que foi feito, segundo o critério e a unidade da meta. */
function Review({ session, view, show }: P) {
  const d = useData()
  const { attempt, show: toast } = useToast()
  const { goal, steps } = view
  const record = d.records.find((r) => r.id === session.recordId)
  const action = evidenceAction(session)
  const [note, setNote] = useState(record?.type === 'audio' ? record.text : '')
  const [finished, setFinished] = useState(false)
  const [step, setStep] = useState<string | null>(null)
  const [value, setValue] = useState('')
  const [more, setMore] = useState(false)
  const [next, setNext] = useState(session.next)
  const [busy, setBusy] = useState(false)
  const one = unitFor(1, goal.unit)
  const conclude = async () => {
    if (busy) return
    const v = value.trim() ? Number(value.replace(',', '.')) : null
    if (v !== null && !Number.isFinite(v)) return toast('Escreve só o número do resultado.')
    const input: CompleteInput = { amount: finished ? 1 : 0, stepId: step, value: v }
    setBusy(true)
    const ok = await attempt(async () => {
      if (record && record.type === 'audio' && note !== record.text) await updateRecord(record.id, { text: note })
      if (next !== session.next) await updateSession(session.id, { next })
      return completeSession(session.id, input)
    })
    if (ok) show(null)
    else setBusy(false)
  }
  const active = Math.round(secondsIn(session.spans, clock.now().getTime()) / 60)
  return (
    <Screen
      top="Rever resposta"
      back={() => void attempt(() => resumeSession(session.id))}
      footer={
        <>
          <Button onClick={() => void conclude()} disabled={busy}>
            {busy ? 'A guardar…' : record ? 'Guardar e concluir' : 'Concluir sessão'}
          </Button>
          {session.task.evidence === 'audio' && record ? (
            <LinkButton onClick={() => show('gravar')}>Gravar outra vez</LinkButton>
          ) : (
            <LinkButton onClick={() => void attempt(() => resumeSession(session.id))}>Voltar à sessão</LinkButton>
          )}
        </>
      }
    >
      <Title>{record ? 'Queres guardar esta versão?' : 'Fizeste o que querias?'}</Title>
      <div className={css.stack} style={{ marginTop: 16 }}>
        {record ? (
          <MediaView record={record} />
        ) : (
          <>
            <p className={css.text}>
              {session.task.instruction} {active > 0 && `Praticaste durante ${active} min.`}
            </p>
            <Row
              icon={action.icon}
              title={action.label}
              sub="Opcional. A sessão conta sem anexo."
              onClick={() => show(action.v)}
            />
          </>
        )}
        {record?.type === 'audio' && (
          <Field
            label="Nota pessoal"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            hint="Só tu podes ver este registo."
            maxLength={500}
          />
        )}
        {(goal.measure === 'contagem' || goal.measure === 'unica') && (
          <Row
            icon="certo"
            choice
            on={finished}
            onClick={() => setFinished(!finished)}
            title={
              goal.measure === 'unica'
                ? 'Terminei a entrega'
                : `Terminei ${/[ao]$/.test(one) && one.endsWith('a') ? 'uma' : 'um'} ${one}`
            }
            sub={
              finished ? `Passa para ${num(view.progress.current + 1)}.` : 'Assinala só quando estiver mesmo pronto.'
            }
            end={finished ? 'certo' : null}
          />
        )}
        {goal.measure === 'numero' && (
          <Field
            label={`Resultado actual, em ${goal.unit}`}
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            hint={`O último valor foi ${num(view.progress.current)}. Deixa vazio se não mediste.`}
          />
        )}
        {goal.measure === 'etapas' && steps.some((s) => !s.doneAt) && (
          <div className={css.stackS}>
            <h2 className={css.h3}>Fechaste alguma etapa?</h2>
            {steps
              .filter((s) => !s.doneAt)
              .map((s) => (
                <Row
                  key={s.id}
                  icon="certo"
                  choice
                  on={step === s.id}
                  title={s.title}
                  onClick={() => setStep(step === s.id ? null : s.id)}
                  end={step === s.id ? 'certo' : null}
                />
              ))}
          </div>
        )}
        <Row
          icon="estrela"
          title={next ? `Na próxima vez quero ${next}` : 'Na próxima vez quero…'}
          sub="Opcional. Lembramos-te disto na próxima sessão."
          onClick={() => setMore(true)}
        />
      </div>
      {more && <NextSheet session={session} next={next} setNext={setNext} onClose={() => setMore(false)} />}
    </Screen>
  )
}

function NextSheet({
  session,
  next,
  setNext,
  onClose,
}: {
  session: Session
  next: string
  setNext: (s: string) => void
  onClose: () => void
}) {
  const { attempt } = useToast()
  const [obstacle, setObstacle] = useState<Session['obstacle']>(session.obstacle)
  const [text, setText] = useState(next)
  return (
    <Sheet title="Para a próxima vez" onClose={onClose}>
      <div className={css.stack}>
        <Field
          label="Na próxima vez quero…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="falar mais devagar"
          maxLength={90}
        />
        <div className={css.stackS}>
          <h3 className={css.h3}>Como correu?</h3>
          <Chips label="Como correu" options={OBSTACLES} value={obstacle} onChange={setObstacle} />
        </div>
        <p className={css.note}>
          {obstacle === 'tempo'
            ? 'Vamos propor uma versão mais curta. Podes manter a habitual.'
            : obstacle === 'dificil'
              ? 'A próxima tarefa vai ser mais simples.'
              : obstacle === 'interesse'
                ? 'Na página da meta podes mudar a estratégia ou arquivar.'
                : 'Usamos isto só para escolher o próximo passo.'}
        </p>
        <Button
          icon="certo"
          onClick={() =>
            void attempt(() => updateSession(session.id, { next: text.trim(), obstacle })).then((ok) => {
              if (ok) {
                setNext(text.trim())
                onClose()
              }
            })
          }
        >
          Guardar
        </Button>
      </div>
    </Sheet>
  )
}

function Done({ session, view }: P) {
  const d = useData()
  const navigate = useNavigate()
  const { attempt } = useToast()
  const { goal, progress } = view
  const record = d.records.find((r) => r.id === session.recordId)
  const pair = record && suggestPair(view.records, goal.id, record.type)
  const left = progress.target === null ? null : Math.max(0, progress.target - progress.current)
  const title =
    record?.type === 'audio'
      ? 'Mais uma resposta tua.'
      : record?.type === 'nota'
        ? 'Mais um texto teu.'
        : 'Mais um passo teu.'
  const line =
    record?.type === 'audio'
      ? `Guardaste ${Math.round(record.duration)} segundos${goal.kind === 'ingles' ? ' em inglês' : ''}.`
      : record?.unit === 'página'
        ? `Ficaste na página ${record.value}.`
        : record
          ? 'A tua resposta ficou guardada neste dispositivo.'
          : 'A sessão ficou guardada, sem anexo.'
  const finished = progress.done && goal.status === 'activa'
  return (
    <Screen
      tone="sol"
      bare
      center
      footer={
        <>
          {finished ? (
            <Button look="black" to={`/metas/${goal.id}/alcancada`}>
              Rever o meu objectivo
            </Button>
          ) : pair ? (
            <Button look="black" to={`/comparar?a=${pair[0].id}&b=${pair[1].id}`}>
              {record?.type === 'audio' ? 'Comparar gravações' : 'Comparar registos'}
            </Button>
          ) : (
            <Button look="black" to="/hoje">
              Voltar a Hoje
            </Button>
          )}
          {(finished || pair) && <LinkButton to="/hoje">Voltar a Hoje</LinkButton>}
        </>
      }
    >
      <div className={css.jump} style={{ marginTop: 62, marginBottom: 18 }}>
        <CharacterPose pose="conquista" size={219} />
      </div>
      <Title>{title}</Title>
      <p className={css.text} style={{ margin: '14px 0 20px' }}>
        {line}
      </p>
      <div className={css.card} style={{ width: '100%', textAlign: 'left' }}>
        <div className={css.between}>
          <p className={css.eyebrow}>
            {goal.measure === 'aberta' ? 'Avanços' : goal.measure === 'unica' ? 'Entrega' : goal.unit || 'Progresso'}
          </p>
          <p className={css.h2}>
            {progress.target === null
              ? view.sessions.filter((s) => s.state === 'concluida').length
              : `${num(progress.current)} / ${num(progress.target)}`}
          </p>
        </div>
        {progress.percent !== null && (
          <div style={{ margin: '12px 0 14px' }}>
            <Bar percent={progress.percent} label={`${progress.percent}%`} />
          </div>
        )}
        <p className={css.note} style={{ marginTop: 10 }}>
          {progress.target === null
            ? 'Esta meta não tem percentagem. Guardas o que vais fazendo.'
            : goal.measure === 'numero'
              ? `O teu alvo é ${num(progress.target)} ${goal.unit}.`
              : left
                ? `${left === 1 ? 'Falta' : 'Faltam'} ${num(left)} ${unitFor(left, goal.unit || 'entregas')} para a tua meta.`
                : 'Chegaste ao fim do plano.'}
        </p>
      </div>
      <LinkButton
        className={css.note}
        style={{ marginTop: 8 }}
        onClick={() =>
          void attempt(() => undoCompletion(session.id), 'Conclusão desfeita. O registo continua guardado.').then(
            (ok) => ok && navigate('/hoje'),
          )
        }
      >
        Foi engano, desfazer
      </LinkButton>
    </Screen>
  )
}
