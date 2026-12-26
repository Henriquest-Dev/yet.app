import { useEffect, useRef, useState } from 'react'
import { takeOff } from '@/ui/takeoff'
import { useFieldArray, useForm, useWatch, type UseFormReturn } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate, useSearchParams } from 'react-router'
import { useData } from '@/app/data'
import { Area, Bar, Button, Chips, css, cx, Field, LinkButton, Row, Screen, Sheet, Title } from '@/ui/kit'
import { CharacterPose } from '@/ui/brand'
import { Icon } from '@/ui/icons'
import {
  addDays,
  dayIn,
  diffDays,
  longDay,
  occurrencesUntil,
  WEEK_LETTERS,
  weekday,
  weekdayName,
} from '@/domain/calendar'
import { dotted, goalSchema, kindFor, labelFor, MEASURES, needsTarget } from '@/domain/goals'
import { firstWeek } from '@/domain/planner'
import type { GoalKind, Measure } from '@/domain/types'
import { createGoal, dropDraft, readDraft, saveDraft, saveProfile, uid } from '@/data/repo'
import { useToast } from '@/ui/toast'
import { dateText, KIND_ICON, PickerBox, timeText } from '../shared'

export interface GoalForm {
  id: string
  name: string
  preset: string
  title: string
  measure: Measure
  unit: string
  start: number
  target: number
  deadline: string
  why: string
  wish: string
  sign: string
  smallStep: string
  steps: { title: string }[]
  minutes: number
  days: number[]
  hour: string
  remind: boolean
}
const fresh = (): GoalForm => ({
  id: uid(),
  name: '',
  preset: 'ingles',
  title: 'Falar inglês numa entrevista',
  measure: 'sessoes',
  unit: 'sessões',
  start: 0,
  target: 20,
  deadline: '',
  why: '',
  wish: '',
  sign: '',
  smallStep: '',
  steps: [{ title: '' }, { title: '' }],
  minutes: 10,
  days: [0, 2, 4, 5],
  hour: '18:30',
  remind: false,
})
const PRESETS: {
  key: string
  icon: 'microfone' | 'lapis' | 'livro'
  title: string
  sub: string
  set: Partial<GoalForm>
}[] = [
  {
    key: 'ingles',
    icon: 'microfone',
    title: 'Falar inglês',
    sub: 'Responder numa entrevista',
    set: { title: 'Falar inglês numa entrevista', measure: 'sessoes', unit: 'sessões', start: 0, target: 20 },
  },
  {
    key: 'escrita',
    icon: 'lapis',
    title: 'Escrever melhor',
    sub: 'Criar uma série de textos',
    set: { title: 'Escrever 10 textos', measure: 'contagem', unit: 'textos', start: 0, target: 10 },
  },
  {
    key: 'leitura',
    icon: 'livro',
    title: 'Ler mais',
    sub: 'Acabar um livro',
    set: { title: 'Ler 3 livros', measure: 'contagem', unit: 'livros', start: 0, target: 3 },
  },
  {
    key: 'livre',
    icon: 'lapis',
    title: 'Escrever a minha meta',
    sub: '',
    set: { title: '', measure: 'sessoes', unit: 'sessões', start: 0, target: 10 },
  },
]
type Form = UseFormReturn<GoalForm>

/** Primeira meta e metas seguintes usam o mesmo editor. Nas seguintes, nome e conta não se repetem. */
export default function EditorMeta({ first }: { first?: boolean }) {
  const key = first ? 'inicio' : 'nova-meta'
  const [initial, setInitial] = useState<GoalForm | null>(null)
  const { profile } = useData()
  const name = profile.name
  useEffect(() => {
    void readDraft<GoalForm>(key).then((d) =>
      setInitial(d ?? { ...fresh(), name, ...(first ? {} : { preset: 'livre', title: '', target: 10 }) }),
    )
  }, [key, first, name])
  return initial ? (
    <Flow key={initial.id} initial={initial} draftKey={key} first={!!first} />
  ) : (
    <Screen top="" back={false}>
      <p role="status" className="so-leitor">
        A abrir…
      </p>
    </Screen>
  )
}

function Flow({ initial, draftKey, first }: { initial: GoalForm; draftKey: string; first: boolean }) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const form = useForm<GoalForm>({
    defaultValues: initial,
    resolver: zodResolver(goalSchema) as never,
    mode: 'onSubmit',
  })
  const { subscribe } = form
  const saving = useRef(true)
  // Cada resposta fica logo guardada: fechar a aplicação não faz perder o percurso.
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ values }) => {
          if (saving.current) void saveDraft(draftKey, values).catch(() => {})
        },
      }),
    [subscribe, draftKey],
  )
  const min = first ? 1 : 3
  const step = Math.min(5, Math.max(min, Number(params.get('passo')) || min))
  const go = (n: number) => {
    if (n > step) takeOff()
    setParams({ passo: String(n) })
    window.scrollTo(0, 0)
  }
  const back = () => (step === min ? navigate(first ? '/' : '/metas') : go(step - 1))
  const p = { form, back, next: () => go(step + 1), go, first }
  if (step === 1) return <NameStep {...p} />
  if (step === 2) return <WishStep {...p} />
  if (step === 3) return <DefineStep {...p} />
  if (step === 4) return <RhythmStep {...p} />
  return (
    <PlanStep
      {...p}
      onCreated={(id) => {
        saving.current = false
        void dropDraft(draftKey)
        takeOff()
        navigate(`/ponto-de-partida/${id}`, { replace: true })
      }}
    />
  )
}
interface P {
  form: Form
  back: () => void
  next: () => void
  go: (n: number) => void
  first: boolean
}

function StepScreen({
  n,
  back,
  footer,
  children,
}: {
  n: number
  back: () => void
  footer: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Screen top={`Passo ${n} de 4`} back={back} footer={footer}>
      <div style={{ margin: '0 0 48px' }}>
        <Bar percent={n * 25} label={`Passo ${n} de 4`} />
      </div>
      {children}
    </Screen>
  )
}

function NameStep({ form, back, next }: P) {
  const name = useWatch({ control: form.control, name: 'name' })
  const { attempt } = useToast()
  const save = () =>
    void attempt(() => saveProfile({ name: name.trim(), fullName: name.trim() })).then((ok) => ok && next())
  return (
    <StepScreen
      n={1}
      back={back}
      footer={<Button onClick={save}>{name.trim() ? 'Continuar' : 'Continuar sem nome'}</Button>}
    >
      <Title>Como te chamamos?</Title>
      <p className={css.text} style={{ margin: '14px 0 18px' }}>
        Pode ser o teu primeiro nome ou uma alcunha.
      </p>
      <Field
        label="Nome"
        hideLabel
        look="large"
        autoComplete="given-name"
        maxLength={40}
        placeholder="O teu nome"
        {...form.register('name')}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />
      <div className={css.center} style={{ marginTop: 50, textAlign: 'center' }}>
        <CharacterPose pose="aviao" size={165} />
        <p className={css.h2} aria-live="polite">
          {name.trim() ? `Olá, ${name.trim()}.` : 'Olá.'}
        </p>
      </div>
    </StepScreen>
  )
}

function WishStep({ form, back, next }: P) {
  const preset = useWatch({ control: form.control, name: 'preset' })
  const title = useWatch({ control: form.control, name: 'title' })
  const [error, setError] = useState('')
  const pick = (x: (typeof PRESETS)[number]) => {
    setError('')
    if (x.key === preset) return
    for (const [k, v] of Object.entries({ ...x.set, preset: x.key })) form.setValue(k as keyof GoalForm, v as never)
  }
  const go = () => (title.trim().length < 3 ? setError('Escreve o que queres conseguir, em poucas palavras.') : next())
  return (
    <StepScreen n={2} back={back} footer={<Button onClick={go}>Continuar</Button>}>
      <Title>O que queres conseguir?</Title>
      <p className={css.text} style={{ margin: '14px 0 18px' }}>
        Começa com uma coisa que te faria diferença.
      </p>
      <div className={css.list}>
        {PRESETS.map((x) => (
          <Row
            key={x.key}
            icon={x.icon}
            title={x.title}
            sub={x.sub}
            choice
            on={preset === x.key}
            onClick={() => pick(x)}
          />
        ))}
      </div>
      {preset === 'livre' && (
        <div className={css.stack} style={{ marginTop: 18 }}>
          <Field
            label="Quero conseguir…"
            placeholder="falar em público sem ler"
            maxLength={120}
            error={error}
            {...form.register('title', { onChange: () => setError('') })}
          />
          <Field
            label="A menor acção que já conta"
            placeholder="ensaiar a primeira frase"
            maxLength={80}
            hint="Opcional. É a partir dela que sugerimos os teus passos."
            {...form.register('smallStep')}
          />
        </div>
      )}
    </StepScreen>
  )
}

function DefineStep({ form, back, next, first }: P) {
  const {
    control,
    register,
    setValue,
    formState: { errors },
  } = form
  const v = useWatch({ control }) as GoalForm
  const steps = useFieldArray({ control, name: 'steps' })
  const { profile } = useData()
  const [words, setWords] = useState(false)
  const main = v.measure === 'sessoes' ? 'sessoes' : v.measure === 'minutos' ? 'minutos' : 'outra'
  const measure = (m: Measure) => {
    const unit =
      m === 'sessoes' ? 'sessões' : m === 'minutos' ? 'minutos' : (MEASURES.find((x) => x.value === m)?.unit ?? '')
    setValue('measure', m)
    setValue('unit', unit)
    form.clearErrors()
  }
  const submit = form.handleSubmit(() => next())
  const body = (
    <>
      <Title>{first ? 'Define a meta.' : 'O próximo passo.'}</Title>
      <div className={css.stack} style={{ marginTop: 17 }}>
        <Field
          label="Quero conseguir"
          look="strong"
          maxLength={120}
          placeholder="Escreve a tua meta"
          error={errors.title?.message}
          {...register('title')}
        />
        <div className={css.stackS} style={{ gap: 20, marginTop: 6 }}>
          <h2 className={css.h3}>Vou medir o progresso em</h2>
          <Chips
            label="Vou medir o progresso em"
            options={
              [
                ['sessoes', 'Sessões'],
                ['minutos', 'Minutos'],
                ['outra', 'Outra'],
              ] as const
            }
            value={main}
            onChange={(x) => measure(x === 'outra' ? 'contagem' : x)}
          />
        </div>
        {main === 'outra' && (
          <div className={css.stackS}>
            <Chips
              label="Outra forma de medir"
              options={MEASURES.map((m) => [m.value, m.label] as const)}
              value={v.measure}
              onChange={measure}
            />
            <p className={css.note}>{MEASURES.find((m) => m.value === v.measure)?.hint}</p>
            {(v.measure === 'contagem' || v.measure === 'numero') && (
              <Field
                label={v.measure === 'contagem' ? 'O que vais contar?' : 'Em que unidade?'}
                maxLength={24}
                error={errors.unit?.message}
                {...register('unit')}
              />
            )}
          </div>
        )}
        {needsTarget(v.measure) && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <NumberCard
                label={v.measure === 'numero' ? 'Agora' : 'Já fiz'}
                unit={v.unit}
                value={v.start}
                input={register('start')}
                bad={!!errors.start}
              />
              <NumberCard
                label="Objectivo"
                unit={v.unit}
                value={v.target}
                input={register('target')}
                bad={!!errors.target}
              />
            </div>
            {(errors.start ?? errors.target) && (
              <p role="alert" className={css.error} style={{ marginTop: 8 }}>
                {errors.start?.message ?? errors.target?.message}
              </p>
            )}
          </div>
        )}
        {v.measure === 'etapas' && (
          <div className={css.stackS}>
            <h2 className={css.h3}>As tuas etapas</h2>
            {steps.fields.map((f, i) => (
              <Field
                key={f.id}
                label={`Etapa ${i + 1}`}
                hideLabel
                placeholder={`Etapa ${i + 1}`}
                maxLength={80}
                {...register(`steps.${i}.title`)}
                end={
                  steps.fields.length > 1 ? (
                    <button type="button" aria-label={`Remover etapa ${i + 1}`} onClick={() => steps.remove(i)}>
                      <Icon name="fechar" size={18} />
                    </button>
                  ) : null
                }
              />
            ))}
            {errors.steps && (
              <p role="alert" className={css.error}>
                {errors.steps.message ?? errors.steps.root?.message}
              </p>
            )}
            <LinkButton onClick={() => steps.append({ title: '' })}>
              <Icon name="mais" size={18} />
              Juntar etapa
            </LinkButton>
          </div>
        )}
        <div className={css.stackS} style={{ marginTop: 4 }}>
          <h2 className={css.h3}>Até quando?</h2>
          <PickerBox
            type="date"
            label="Prazo opcional"
            min={addDays(dayIn(profile.tz), 1)}
            value={v.deadline}
            display={dateText(v.deadline)}
            onChange={(d) => setValue('deadline', d)}
          />
          {v.deadline && <LinkButton onClick={() => setValue('deadline', '')}>Sem prazo</LinkButton>}
        </div>
        <Row
          icon="lapis"
          title="Nas tuas palavras"
          sub={v.wish || v.sign || v.why ? v.sign || v.wish || v.why : 'O que ainda não consegues?'}
          onClick={() => setWords(true)}
        />
      </div>
      {words && <WordsSheet form={form} free={kindFor(v.title) === 'livre'} onClose={() => setWords(false)} />}
    </>
  )
  return first ? (
    <StepScreen n={3} back={back} footer={<Button onClick={() => void submit()}>Continuar</Button>}>
      {body}
    </StepScreen>
  ) : (
    <Screen top="Nova meta" back={back} footer={<Button onClick={() => void submit()}>Escolher o ritmo</Button>}>
      {body}
    </Screen>
  )
}
function NumberCard({
  label,
  unit,
  value,
  input,
  bad,
}: {
  label: string
  unit: string
  value: number
  input: ReturnType<Form['register']>
  bad: boolean
}) {
  return (
    <label
      className={css.card}
      style={{
        minWidth: 0,
        flex: '0 1 auto',
        padding: '17px 15px',
        outline: bad ? '2px solid var(--erro)' : undefined,
      }}
    >
      <span className={css.eyebrow}>{label}</span>
      <span className={css.h2} style={{ display: 'flex', gap: 6, alignItems: 'baseline', marginTop: 4 }}>
        <input
          type="number"
          inputMode="decimal"
          step="any"
          className={css.fit}
          {...input}
          aria-invalid={bad}
          aria-label={`${label}, em ${unit}`}
          style={{
            width: `${Math.max(1, String(value ?? '').length) + 0.35}ch`,
            background: 'none',
            border: 0,
            padding: 0,
            appearance: 'textfield',
            borderRadius: 4,
          }}
        />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{unit}</span>
      </span>
    </label>
  )
}
function WordsSheet({ form, free, onClose }: { form: Form; free: boolean; onClose: () => void }) {
  return (
    <Sheet title="Nas tuas palavras" onClose={onClose}>
      <div className={css.stack}>
        <Area
          label="Ainda não consigo…"
          rows={2}
          maxLength={200}
          placeholder="responder em inglês sem ler"
          style={{ minHeight: 76 }}
          {...form.register('wish')}
        />
        <Area
          label="Vou saber que consegui quando…"
          rows={2}
          maxLength={200}
          placeholder="responder a três perguntas sem olhar para as notas"
          style={{ minHeight: 76 }}
          {...form.register('sign')}
        />
        <Area
          label="Porque é que isto importa?"
          rows={2}
          maxLength={200}
          style={{ minHeight: 76 }}
          {...form.register('why')}
        />
        {free && (
          <Field
            label="A menor acção que já conta"
            maxLength={80}
            hint="É a partir dela que sugerimos os teus passos."
            {...form.register('smallStep')}
          />
        )}
        <Button icon="certo" onClick={onClose}>
          Guardar
        </Button>
      </div>
    </Sheet>
  )
}

export function DayPicker({ days, onChange }: { days: number[]; onChange: (d: number[]) => void }) {
  return (
    <div className={css.days} role="group" aria-label="Dias de prática">
      {WEEK_LETTERS.map((l, i) => (
        <button
          type="button"
          key={i}
          className={cx(css.day, days.includes(i) && css.dayOn)}
          aria-pressed={days.includes(i)}
          aria-label={weekdayName(i)}
          onClick={() => onChange(days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort())}
        >
          {l}
        </button>
      ))}
    </div>
  )
}
export function MinutesPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const base = [5, 10, 15, 30]
  const [other, setOther] = useState(!base.includes(value))
  return (
    <>
      <Chips
        label="Minutos por sessão"
        options={[...base.map((n) => [n, `${n} min`] as const), [0, 'Outro'] as const]}
        value={other ? 0 : value}
        onChange={(n) => {
          setOther(n === 0)
          if (n) onChange(n)
        }}
      />
      {other && (
        <Field
          label="Minutos"
          hideLabel
          type="number"
          inputMode="numeric"
          min={1}
          max={240}
          defaultValue={value}
          onChange={(e) => {
            const n = Math.round(Number(e.target.value))
            if (n >= 1 && n <= 240) onChange(n)
          }}
        />
      )}
    </>
  )
}

function RhythmStep({ form, back, next, first }: P) {
  const v = useWatch({ control: form.control }) as GoalForm
  const set = form.setValue
  const body = (
    <>
      <Title>Quando tens tempo?</Title>
      <div className={css.stack} style={{ marginTop: 14 }}>
        <div className={css.stackS}>
          <h2 className={css.h3}>Minutos por sessão</h2>
          <MinutesPicker value={v.minutes} onChange={(n) => set('minutes', n)} />
        </div>
        <div className={css.stackS}>
          <h2 className={css.h3}>Dias de prática</h2>
          <DayPicker days={v.days} onChange={(d) => set('days', d)} />
          {!v.days.length && <p className={css.note}>Sem dias fixos. Praticas quando quiseres e nada fica em falta.</p>}
        </div>
        <div className={css.stackS}>
          <h2 className={css.h3}>Lembrete opcional</h2>
          <Row
            icon="sino"
            title={v.remind ? timeText(v.hour) : 'Sem lembrete'}
            sub={v.remind ? (v.days.length ? 'Nos dias de prática' : 'Todos os dias') : 'Toca para activar'}
            choice
            on={v.remind}
            onClick={() => set('remind', !v.remind)}
          />
          {v.remind && (
            <PickerBox
              type="time"
              label="Hora do lembrete"
              value={v.hour}
              display={`Mudar as ${timeText(v.hour)}`}
              onChange={(h) => h && set('hour', h)}
            />
          )}
          <p className={css.text}>Podes mudar o horário quando quiseres.</p>
        </div>
      </div>
    </>
  )
  const foot = <Button onClick={next}>Ver o meu plano</Button>
  return first ? (
    <StepScreen n={4} back={back} footer={foot}>
      {body}
    </StepScreen>
  ) : (
    <Screen top="Nova meta" back={back} footer={foot}>
      {body}
    </Screen>
  )
}

function PlanStep({ form, back, go, first, onCreated }: P & { onCreated: (id: string) => void }) {
  const v = form.getValues()
  const { today } = useData()
  const { attempt } = useToast()
  const [busy, setBusy] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const kind: GoalKind = kindFor(v.title)
  const goal = { kind, title: v.title, smallStep: v.smallStep } as never
  const week = firstWeek(goal, v, today)
  const need =
    v.measure === 'sessoes'
      ? Number(v.target) - Number(v.start)
      : v.measure === 'minutos'
        ? Math.ceil((Number(v.target) - Number(v.start)) / v.minutes)
        : 0
  const fits = v.deadline && v.days.length && need ? occurrencesUntil(v.days, today, v.deadline) : null
  const short = fits !== null && fits < need && !accepted
  const save = async () => {
    if (busy) return
    setBusy(true)
    const g = await attempt(async () => {
      const row = await createGoal(v.id, {
        title: v.title.trim(),
        label: labelFor(v.title, kind),
        kind,
        why: v.why.trim(),
        wish: v.wish.trim(),
        sign: v.sign.trim(),
        measure: v.measure,
        unit: v.unit.trim(),
        start: needsTarget(v.measure) ? Number(v.start) : 0,
        target: needsTarget(v.measure) ? Number(v.target) : null,
        deadline: v.deadline || null,
        smallStep: v.smallStep.trim(),
        book: '',
        steps: v.measure === 'etapas' ? v.steps.map((s) => s.title.trim()).filter(Boolean) : [],
        days: v.days,
        minutes: v.minutes,
        hour: v.remind ? v.hour : null,
      })
      await saveProfile({ onboarded: true, focusGoalId: row.id })
      return row
    })
    if (g) onCreated(g.id)
    else setBusy(false)
  }
  return (
    <Screen
      top="O teu plano"
      back={back}
      action={{ icon: 'lapis', label: 'Editar o plano', onClick: () => go(first ? 3 : 3) }}
      footer={
        <Button onClick={() => void save()} disabled={busy}>
          {busy ? 'A guardar…' : 'Começar o plano'}
        </Button>
      }
    >
      <Title>{dotted(v.title)}</Title>
      <section className={`${css.card} ${css.sunCard}`} style={{ margin: '16px 0 11px', minHeight: 166 }}>
        <p className={css.eyebrow}>Primeira semana</p>
        <p className={css.h2} style={{ margin: '12px 0 8px' }}>
          {week.length
            ? `${week.length} ${week.length === 1 ? 'sessão' : 'sessões'} de ${v.minutes} min`
            : `Sessões de ${v.minutes} min`}
        </p>
        <p className={css.text}>
          {kind === 'ingles'
            ? 'Guarda a primeira gravação para ouvires mais tarde.'
            : 'Guarda o primeiro registo para o comparares mais tarde.'}
        </p>
        {v.deadline && (
          <p className={css.note} style={{ marginTop: 8 }}>
            Até {longDay(v.deadline)}, daqui a {diffDays(today, v.deadline)} dias.
          </p>
        )}
      </section>
      <div className={css.list}>
        {short && (
          <section className={css.card}>
            <h2 className={css.h2}>Talvez não caiba.</h2>
            <p className={css.text} style={{ margin: '8px 0 12px' }}>
              Até {longDay(v.deadline)} cabem {fits} sessões com este ritmo. A meta pede {need}. Tu decides.
            </p>
            <div className={css.chips}>
              <button type="button" className={css.chip} onClick={() => go(4)}>
                Mudar ritmo
              </button>
              <button type="button" className={css.chip} onClick={() => go(3)}>
                Mudar prazo ou alvo
              </button>
              <button type="button" className={css.chip} onClick={() => setAccepted(true)}>
                Manter assim
              </button>
            </div>
          </section>
        )}
        {week.map(({ day, task }, i) => (
          <Row
            key={day}
            icon={i === 3 ? 'estrela' : KIND_ICON[kind]}
            title={task.short}
            sub={`${weekdayName(weekday(day))} • ${v.minutes} min`}
            end={null}
          />
        ))}
        {!week.length &&
          firstWeek(goal, { ...v, days: [weekday(today)] }, today).map(({ task }) => (
            <Row key={task.key} icon={KIND_ICON[kind]} title={task.short} sub="Quando quiseres" end={null} />
          ))}
      </div>
    </Screen>
  )
}
