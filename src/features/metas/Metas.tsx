import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useData, useGoal, type GoalView } from '@/app/data'
import { Bar, Button, Chips, ConfirmDialog, css, cx, Field, LinkButton, Row, Screen, Sheet, Title } from '@/ui/kit'
import { CharacterPose } from '@/ui/brand'
import { Icon } from '@/ui/icons'
import { addDays, daysLabel, hourLabel, longDay, nextOccurrence, relDay, shortDay } from '@/domain/calendar'
import { areaName, dotted, MEASURES, needsTarget } from '@/domain/goals'
import { firstWeek } from '@/domain/planner'
import { num, unitFor } from '@/domain/progress'
import { minutesOf } from '@/domain/stats'
import type { GoalStatus, Measure } from '@/domain/types'
import {
  addProgress,
  changeMeasure,
  deleteGoal,
  saveProfile,
  saveReminder,
  setGoalStatus,
  setSteps,
  toggleStep,
  uid,
  undoCompletion,
  undoProgress,
  updateGoal,
  updatePlan,
} from '@/data/repo'
import { useToast } from '@/ui/toast'
import { DayPicker, MinutesPicker } from '../entrada/EditorMeta'
import { NotFound } from '../entrada/Outros'
import { useNextStep } from '../hoje/useNextStep'
import { dateText, KIND_ICON, PickerBox, recordDetail, Section, timeText, TYPE_ICON } from '../shared'
import { ValueHistory } from '../evolucao/ValueHistory'

export function ProgressCard({ view, big }: { view: GoalView; big?: boolean }) {
  const { goal, progress } = view
  return (
    <section className={cx(css.card, css.sunCard)} aria-label={`${goal.title}: ${progress.label}`}>
      <div className={css.between}>
        <p className={css.eyebrow}>{big ? areaName(goal) : goal.label}</p>
        <Icon name={KIND_ICON[goal.kind]} />
      </div>
      {big ? (
        <p className={css.big} style={{ margin: '2px 0 16px' }}>
          {progress.percent === null
            ? goal.measure === 'aberta'
              ? num(progress.current)
              : '—'
            : `${progress.percent}%`}
        </p>
      ) : (
        <h2 className={css.h2} style={{ margin: '10px 0 14px' }}>
          {goal.title}
        </h2>
      )}
      {progress.percent !== null && <Bar percent={progress.percent} label={`${progress.percent}% da meta`} />}
      <div className={css.between} style={{ marginTop: 14 }}>
        <b>{progress.label}</b>
        <span>
          {big
            ? goal.deadline
              ? shortDay(goal.deadline)
              : ''
            : progress.percent === null
              ? ''
              : `${progress.percent}%`}
        </span>
      </div>
    </section>
  )
}

export function Metas() {
  const d = useData()
  const [tab, setTab] = useState<'activa' | 'pausa' | 'alcancada'>('activa')
  const list = d.goals.filter((g) => g.status === tab)
  return (
    <Screen area>
      <Title>As tuas metas.</Title>
      <div style={{ margin: '18px 0' }}>
        <Chips
          label="Filtrar metas"
          options={
            [
              ['activa', 'Activas'],
              ['pausa', 'Em pausa'],
              ['alcancada', 'Feitas'],
            ] as const
          }
          value={tab}
          onChange={setTab}
        />
      </div>
      <ul className={css.list}>
        {list.map((g, i) => (
          <li key={g.id}>
            <GoalItem id={g.id} main={i === 0 && tab === 'activa'} />
          </li>
        ))}
      </ul>
      {!list.length && (
        <p className={css.text}>
          {tab === 'activa'
            ? 'Ainda não tens metas activas. Começa com uma coisa que te faria diferença.'
            : tab === 'pausa'
              ? 'Nada em pausa. Quando pausas uma meta, os registos ficam guardados.'
              : 'Quando confirmares que conseguiste, a meta aparece aqui.'}
        </p>
      )}
      <div style={{ marginTop: 27 }}>
        <Button to="/metas/nova" icon="mais">
          Nova meta
        </Button>
      </div>
    </Screen>
  )
}
function GoalItem({ id, main }: { id: string; main: boolean }) {
  const view = useGoal(id)
  const navigate = useNavigate()
  if (!view) return null
  if (main)
    return (
      <button
        type="button"
        style={{ display: 'block', width: '100%', textAlign: 'left', borderRadius: 28 }}
        onClick={() => navigate(`/metas/${id}`)}
      >
        <ProgressCard view={view} />
      </button>
    )
  return <Row icon={KIND_ICON[view.goal.kind]} title={view.goal.title} sub={view.progress.label} to={`/metas/${id}`} />
}

type Tab = 'plano' | 'registos' | 'detalhes'
export function DetalheMeta() {
  const { id } = useParams()
  const view = useGoal(id)
  const navigate = useNavigate()
  const next = useNextStep(view)
  const { attempt } = useToast()
  const [tab, setTab] = useState<Tab>('plano')
  if (!view) return <NotFound />
  const { goal, progress } = view
  const active = goal.status === 'activa'
  return (
    <Screen
      top="A tua meta"
      back="/metas"
      action={{ icon: 'lapis', label: 'Editar meta', onClick: () => navigate(`/metas/${goal.id}/editar`) }}
      footer={
        active ? (
          <Button onClick={() => void next.go()}>{next.open ? 'Retomar sessão' : 'Abrir sessão'}</Button>
        ) : (
          <Button
            onClick={() =>
              void attempt(() => setGoalStatus(goal.id, 'activa'), 'Meta activa outra vez. Começas de hoje.')
            }
          >
            Voltar a activar
          </Button>
        )
      }
    >
      <Title>{dotted(goal.title)}</Title>
      <div style={{ margin: '16px 0 18px' }}>
        <ProgressCard view={view} big />
      </div>
      {active && progress.done && (
        <div style={{ marginBottom: 18 }}>
          <Row
            icon="estrela"
            title="Chegaste ao fim do plano"
            sub="Já consegues fazer o que querias?"
            to={`/metas/${goal.id}/alcancada`}
          />
        </div>
      )}
      <Chips
        label="Secção"
        options={
          [
            ['plano', 'Plano'],
            ['registos', 'Registos'],
            ['detalhes', 'Detalhes'],
          ] as const
        }
        value={tab}
        onChange={setTab}
      />
      <div style={{ marginTop: 18 }}>
        {tab === 'plano' ? (
          <PlanTab view={view} next={next} />
        ) : tab === 'registos' ? (
          <RecordsTab view={view} />
        ) : (
          <DetailsTab view={view} />
        )}
      </div>
    </Screen>
  )
}

function PlanTab({ view, next }: { view: GoalView; next: ReturnType<typeof useNextStep> }) {
  const d = useData()
  const { attempt } = useToast()
  const { goal, plan, steps } = view
  const [undo, setUndo] = useState<string | null>(null)
  const done = view.sessions
    .filter((s) => s.state === 'concluida')
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
  const isDoneToday = next.doneToday.length > 0
  const upcoming = plan ? nextOccurrence(plan, addDays(d.today, 1), d.rests) : null
  const after =
    plan && upcoming
      ? firstWeek(goal, { days: plan.days, minutes: plan.minutes }, upcoming).find(
          (x) => x.task.key !== next.step?.task.key,
        )?.task
      : null
  const task = next.open?.task ?? next.step?.task
  return (
    <div className={css.list}>
      {done[0] && (
        <Row
          icon="certo"
          on
          title={done[0].task.short}
          sub={`${relDay(done[0].day, d.today)} • ${minutesOf(done[0])} min`}
          onClick={() => setUndo(done[0]!.id)}
        />
      )}
      {task && goal.status === 'activa' && (
        <Row
          icon={KIND_ICON[goal.kind]}
          title={task.short}
          sub={`${next.open ? 'A meio' : isDoneToday ? 'Quando quiseres' : 'Hoje'} • ${next.open?.minutes ?? next.step?.minutes} min`}
          onClick={() => void next.go()}
        />
      )}
      {after && upcoming && plan && (
        <Row
          icon="relogio"
          title={after.short}
          sub={`${relDay(upcoming, d.today)} • ${plan.minutes} min`}
          to={`/metas/${goal.id}/editar?abrir=ritmo`}
        />
      )}
      {steps.length > 0 && (
        <Section title="Etapas">
          {steps.map((s) => (
            <Row
              key={s.id}
              icon="certo"
              choice
              on={!!s.doneAt}
              title={s.title}
              sub={s.doneAt ? 'Fechada' : 'Por fazer'}
              end={s.doneAt ? 'certo' : null}
              onClick={() => void attempt(() => toggleStep(s.id, !s.doneAt))}
            />
          ))}
        </Section>
      )}
      {goal.status === 'activa' && goal.measure === 'unica' && !view.progress.done && (
        <Row
          icon="certo"
          title="A entrega está pronta"
          sub="Assinala quando estiver mesmo feita."
          onClick={() =>
            void attempt(() => addProgress(goal.id, `entrega:${goal.id}:${uid()}`, 'soma', 1), 'Entrega feita.')
          }
        />
      )}
      {undo && (
        <Sheet title="Última sessão" onClose={() => setUndo(null)}>
          <div className={css.stack}>
            <p className={css.text}>{done.find((x) => x.id === undo)?.task.instruction}</p>
            {done.find((x) => x.id === undo)?.recordId && (
              <Button to={`/registos/${done.find((x) => x.id === undo)!.recordId}`}>Ver o registo</Button>
            )}
            <LinkButton
              onClick={() =>
                void attempt(() => undoCompletion(undo), 'Conclusão desfeita. O registo continua guardado.').then(() =>
                  setUndo(null),
                )
              }
            >
              Não foi concluída, corrigir
            </LinkButton>
          </div>
        </Sheet>
      )}
    </div>
  )
}

function RecordsTab({ view }: { view: GoalView }) {
  const d = useData()
  const reflections = d.reflections.filter((r) => r.goalId === view.goal.id)
  return (
    <div className={css.list}>
      <ValueHistory records={view.records} />
      {view.records.map((r) => (
        <Row
          key={r.id}
          icon={TYPE_ICON[r.type]}
          title={r.title}
          sub={`${shortDay(r.day)} • ${recordDetail(r)}${r.first ? ' • Primeiro momento' : ''}`}
          to={`/registos/${r.id}`}
        />
      ))}
      {!view.records.length && (
        <p className={css.text}>Ainda não há registos. Uma nota ou um áudio chegam para poderes comparar mais tarde.</p>
      )}
      <Row icon="mais" title="Juntar um registo" to={`/registos/novo?tipo=nota&meta=${view.goal.id}`} />
      {reflections.length > 0 && (
        <Section title="Reflexões">
          {reflections.map((r) => (
            <article key={r.id} className={css.card}>
              <p className={css.eyebrow}>
                {r.aLabel} e {r.bLabel}
              </p>
              <p style={{ marginTop: 6 }}>{r.text}</p>
            </article>
          ))}
        </Section>
      )}
    </div>
  )
}

function DetailsTab({ view }: { view: GoalView }) {
  const d = useData()
  const { attempt } = useToast()
  const { goal, plan, reminder } = view
  const events = d.events
    .filter((e) => e.goalId === goal.id && e.era === goal.era && !e.sessionId && !e.undoneAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const items: [string, string][] = [
    ['Ainda não consigo…', goal.wish],
    ['Vou saber que consegui quando…', goal.sign],
    ['Porque importa', goal.why],
    ['A menor acção que conta', goal.smallStep],
    [
      'Como se mede',
      goal.measure === 'sessoes'
        ? 'Uma sessão concluída conta uma vez.'
        : goal.measure === 'minutos'
          ? 'Conta o tempo activo de cada sessão, sem pausas.'
          : (MEASURES.find((m) => m.value === goal.measure)?.hint ?? ''),
    ],
    ['Prazo', dateText(goal.deadline ?? '')],
    ['Dias', daysLabel(plan?.days ?? [])],
    ['Lembrete', reminder?.on ? hourLabel(reminder.hour) : 'Desligado'],
  ]
  return (
    <div className={css.list}>
      <dl className={cx(css.card, css.stack)}>
        {items
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k}>
              <dt className={css.note}>{k}</dt>
              <dd>
                <b>{v}</b>
              </dd>
            </div>
          ))}
      </dl>
      {events.length > 0 && (
        <Section title="Avanços fora das sessões">
          {events.slice(0, 10).map((e) => (
            <div key={e.id} className={cx(css.card, css.between)}>
              <span>
                {shortDay(e.day)} •{' '}
                {e.type === 'valor'
                  ? `${num(e.amount)} ${goal.unit}`
                  : `+${num(e.amount)} ${unitFor(e.amount, goal.unit || 'entregas')}`}
              </span>
              <LinkButton onClick={() => void attempt(() => undoProgress(e.id), 'Avanço corrigido.')}>
                Corrigir
              </LinkButton>
            </div>
          ))}
        </Section>
      )}
      {goal.eras.length > 0 && (
        <Section title="Antes de mudares a unidade">
          {goal.eras.map((e) => (
            <p key={e.era} className={css.text}>
              Medias em {e.unit || 'avanços'}
              {e.target ? `, com o alvo de ${num(e.target)}` : ''}. Esse histórico está guardado e não se mistura com o
              actual.
            </p>
          ))}
        </Section>
      )}
    </div>
  )
}

export function EditarMeta() {
  const { id } = useParams()
  const view = useGoal(id)
  return view ? <EditForm key={view.goal.id} view={view} /> : <NotFound />
}
function EditForm({ view }: { view: GoalView }) {
  const { goal, plan, reminder, steps } = view
  const { today } = useData()
  const navigate = useNavigate()
  const { attempt, show } = useToast()
  const [params] = useSearchParams()
  const [open, setOpen] = useState<'alvo' | 'ritmo' | 'lembrete' | 'palavras' | 'etapas' | null>(
    params.get('abrir') === 'ritmo' ? 'ritmo' : null,
  )
  const [ask, setAsk] = useState<'unidade' | 'pausa' | 'arquivo' | 'apagar' | null>(null)
  const [f, setF] = useState({
    title: goal.title,
    measure: goal.measure,
    unit: goal.unit,
    start: String(goal.start),
    target: goal.target === null ? '' : String(goal.target),
    deadline: goal.deadline ?? '',
    wish: goal.wish,
    sign: goal.sign,
    why: goal.why,
    smallStep: goal.smallStep,
    days: plan?.days ?? [],
    minutes: plan?.minutes ?? 10,
    on: reminder?.on ?? false,
    hour: reminder?.hour ?? '18:30',
    steps: steps.map((s) => ({ id: s.id as string | undefined, title: s.title })),
  })
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  const target = Number(f.target.replace(',', '.'))
  const start = Number(f.start.replace(',', '.'))
  const unitChanged = f.measure !== goal.measure || f.unit.trim() !== goal.unit
  const save = async (confirmed = false) => {
    if (f.title.trim().length < 3) return show('Escreve o que queres conseguir.')
    if (
      needsTarget(f.measure) &&
      (!Number.isFinite(target) ||
        !Number.isFinite(start) ||
        target === start ||
        (f.measure !== 'numero' && target <= 0))
    )
      return show('Revê o objectivo: precisa de um número válido.')
    if (unitChanged && !confirmed) return setAsk('unidade')
    const ok = await attempt(async () => {
      await updateGoal(goal.id, {
        title: f.title.trim(),
        deadline: f.deadline || null,
        wish: f.wish.trim(),
        sign: f.sign.trim(),
        why: f.why.trim(),
        smallStep: f.smallStep.trim(),
      })
      await changeMeasure(goal.id, {
        measure: f.measure,
        unit: f.unit.trim(),
        start: needsTarget(f.measure) ? start : 0,
        target: needsTarget(f.measure) ? target : null,
      })
      if (plan?.minutes !== f.minutes || String(plan?.days) !== String(f.days))
        await updatePlan(goal.id, { days: f.days, minutes: f.minutes })
      if (reminder || f.on) await saveReminder(goal.id, { on: f.on, hour: f.hour })
      if (f.measure === 'etapas')
        await setSteps(
          goal.id,
          f.steps.filter((s) => s.title.trim()),
        )
      return true
    }, 'Alterações guardadas.')
    if (ok) navigate(`/metas/${goal.id}`, { replace: true })
  }
  const status = (s: GoalStatus, msg: string, to: string) =>
    void attempt(() => setGoalStatus(goal.id, s), msg).then((ok) => ok && navigate(to, { replace: true }))
  const measureText = needsTarget(f.measure)
    ? `${f.target} ${unitFor(target, f.unit)}`
    : (MEASURES.find((m) => m.value === f.measure)?.label ?? '')
  return (
    <Screen
      top="Editar meta"
      back={`/metas/${goal.id}`}
      footer={<Button onClick={() => void save()}>Guardar alterações</Button>}
    >
      <Title>Muda o plano.</Title>
      <div className={css.list} style={{ marginTop: 16 }}>
        <Row
          icon="alvo"
          title={measureText}
          sub={f.deadline ? `Até ${longDay(f.deadline)}` : 'Sem prazo'}
          onClick={() => setOpen('alvo')}
        />
        <Row
          icon="relogio"
          title={`${f.minutes} min por sessão`}
          sub={daysLabel(f.days)}
          onClick={() => setOpen('ritmo')}
        />
        <Row
          icon="sino"
          title="Lembrete"
          sub={f.on ? timeText(f.hour) : 'Desligado'}
          onClick={() => setOpen('lembrete')}
        />
        {f.measure === 'etapas' && (
          <Row icon="certo" title="Etapas" sub={`${f.steps.length} na lista`} onClick={() => setOpen('etapas')} />
        )}
        <Row icon="lapis" title="Nas tuas palavras" sub={f.title} onClick={() => setOpen('palavras')} />
      </div>
      <Section title="Gerir meta">
        {goal.status === 'activa' ? (
          <Row icon="pausa" title="Pôr em pausa" sub="Mantém todos os teus registos." onClick={() => setAsk('pausa')} />
        ) : (
          <Row
            icon="tocar"
            title="Voltar a activar"
            sub="Começas de hoje, sem atrasos."
            onClick={() => status('activa', 'Meta activa outra vez.', `/metas/${goal.id}`)}
          />
        )}
        {goal.status !== 'arquivada' && (
          <Row
            icon="fechar"
            title="Arquivar meta"
            sub="Podes recuperá-la no perfil."
            onClick={() => setAsk('arquivo')}
          />
        )}
        <LinkButton className={css.danger} onClick={() => setAsk('apagar')}>
          Apagar meta e registos
        </LinkButton>
      </Section>

      {open === 'alvo' && (
        <Sheet title="O teu objectivo" onClose={() => setOpen(null)}>
          <div className={css.stack}>
            <Chips<Measure>
              label="Vou medir em"
              options={[
                ['sessoes', 'Sessões'],
                ['minutos', 'Minutos'],
                ...MEASURES.map((m) => [m.value, m.label] as const),
              ]}
              value={f.measure}
              onChange={(m) =>
                set({
                  measure: m,
                  unit:
                    m === 'sessoes'
                      ? 'sessões'
                      : m === 'minutos'
                        ? 'minutos'
                        : (MEASURES.find((x) => x.value === m)?.unit ?? ''),
                })
              }
            />
            {(f.measure === 'contagem' || f.measure === 'numero') && (
              <Field label="Unidade" value={f.unit} onChange={(e) => set({ unit: e.target.value })} maxLength={24} />
            )}
            {needsTarget(f.measure) && (
              <Field
                label="Objectivo"
                inputMode="decimal"
                value={f.target}
                onChange={(e) => set({ target: e.target.value })}
              />
            )}
            {f.measure === 'numero' && (
              <Field
                label="Ponto de partida"
                inputMode="decimal"
                value={f.start}
                onChange={(e) => set({ start: e.target.value })}
              />
            )}
            <PickerBox
              type="date"
              label="Prazo"
              min={addDays(today, 1)}
              value={f.deadline}
              display={dateText(f.deadline)}
              onChange={(v) => set({ deadline: v })}
            />
            {f.deadline && <LinkButton onClick={() => set({ deadline: '' })}>Sem prazo</LinkButton>}
            <Button icon="certo" onClick={() => setOpen(null)}>
              Usar
            </Button>
          </div>
        </Sheet>
      )}
      {open === 'ritmo' && (
        <Sheet title="O teu ritmo" onClose={() => setOpen(null)}>
          <div className={css.stack}>
            <MinutesPicker value={f.minutes} onChange={(minutes) => set({ minutes })} />
            <DayPicker days={f.days} onChange={(days) => set({ days })} />
            <p className={css.note}>{daysLabel(f.days)}</p>
            <Button icon="certo" onClick={() => setOpen(null)}>
              Usar
            </Button>
          </div>
        </Sheet>
      )}
      {open === 'lembrete' && (
        <Sheet title="Lembrete" onClose={() => setOpen(null)}>
          <div className={css.stack}>
            <Row
              icon="sino"
              title={f.on ? 'Ligado' : 'Desligado'}
              choice
              on={f.on}
              onClick={() => set({ on: !f.on })}
            />
            {f.on && (
              <PickerBox
                type="time"
                label="Hora"
                value={f.hour}
                display={timeText(f.hour)}
                onChange={(v) => v && set({ hour: v })}
              />
            )}
            <Button icon="certo" onClick={() => setOpen(null)}>
              Usar
            </Button>
          </div>
        </Sheet>
      )}
      {open === 'palavras' && (
        <Sheet title="Nas tuas palavras" onClose={() => setOpen(null)}>
          <div className={css.stack}>
            <Field
              label="Quero conseguir"
              value={f.title}
              onChange={(e) => set({ title: e.target.value })}
              maxLength={120}
            />
            <Field
              label="Ainda não consigo…"
              value={f.wish}
              onChange={(e) => set({ wish: e.target.value })}
              maxLength={200}
            />
            <Field
              label="Vou saber que consegui quando…"
              value={f.sign}
              onChange={(e) => set({ sign: e.target.value })}
              maxLength={200}
            />
            <Field
              label="Porque é que isto importa?"
              value={f.why}
              onChange={(e) => set({ why: e.target.value })}
              maxLength={200}
            />
            {goal.kind === 'livre' && (
              <Field
                label="A menor acção que já conta"
                value={f.smallStep}
                onChange={(e) => set({ smallStep: e.target.value })}
                maxLength={80}
              />
            )}
            <Button icon="certo" onClick={() => setOpen(null)}>
              Usar
            </Button>
          </div>
        </Sheet>
      )}
      {open === 'etapas' && (
        <Sheet title="Etapas" onClose={() => setOpen(null)}>
          <div className={css.stackS}>
            {f.steps.map((s, i) => (
              <Field
                key={s.id ?? i}
                label={`Etapa ${i + 1}`}
                hideLabel
                value={s.title}
                onChange={(e) => set({ steps: f.steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })}
                end={
                  <button
                    type="button"
                    aria-label={`Remover etapa ${i + 1}`}
                    onClick={() => set({ steps: f.steps.filter((_, j) => j !== i) })}
                  >
                    <Icon name="fechar" size={18} />
                  </button>
                }
              />
            ))}
            <LinkButton onClick={() => set({ steps: [...f.steps, { id: undefined, title: '' }] })}>
              Juntar etapa
            </LinkButton>
            <Button icon="certo" onClick={() => setOpen(null)}>
              Usar
            </Button>
          </div>
        </Sheet>
      )}
      {ask === 'unidade' && (
        <ConfirmDialog
          title="Mudar a forma de medir?"
          text={`Não há uma conversão justa entre ${goal.unit || 'a forma actual'} e ${f.unit || 'a nova'}. O que já fizeste fica guardado à parte e a nova contagem começa em ${needsTarget(f.measure) ? f.start || 0 : 0}.`}
          yes="Mudar e guardar"
          onNo={() => setAsk(null)}
          onYes={() => {
            setAsk(null)
            void save(true)
          }}
        />
      )}
      {ask === 'pausa' && (
        <ConfirmDialog
          title="Pôr em pausa?"
          text="Deixa de aparecer em Hoje e não envia lembretes. Os registos ficam todos guardados."
          yes="Pôr em pausa"
          onNo={() => setAsk(null)}
          onYes={() => status('pausa', 'Meta em pausa.', '/metas')}
        />
      )}
      {ask === 'arquivo' && (
        <ConfirmDialog
          title="Arquivar meta?"
          text="Sai das tuas listas, com tudo guardado. Podes recuperá-la no perfil quando quiseres."
          yes="Arquivar"
          onNo={() => setAsk(null)}
          onYes={() => status('arquivada', 'Meta arquivada.', '/metas')}
        />
      )}
      {ask === 'apagar' && (
        <ConfirmDialog
          title="Apagar esta meta?"
          text="Perdes a meta, as sessões e os registos associados. Não há volta atrás. Se só queres parar, arquiva."
          yes="Apagar tudo"
          danger
          onNo={() => setAsk(null)}
          onYes={() =>
            void attempt(() => deleteGoal(goal.id), 'Meta apagada.').then(() => navigate('/metas', { replace: true }))
          }
        />
      )}
    </Screen>
  )
}

/** Fim do plano não é o mesmo que competência demonstrada: é a pessoa que o confirma. */
export function MetaAlcancada() {
  const { id } = useParams()
  const view = useGoal(id)
  const navigate = useNavigate()
  const { attempt } = useToast()
  const [extend, setExtend] = useState(false)
  const [target, setTarget] = useState('')
  if (!view) return <NotFound />
  const { goal, progress, records } = view
  const first = records.find((r) => r.first) ?? records.at(-1)
  const confirmed = goal.status === 'alcancada'
  const more = Number(target)
  const head =
    progress.target && goal.measure !== 'numero' && goal.measure !== 'unica'
      ? `${num(progress.current)} ${unitFor(progress.current, goal.unit)}.`
      : 'Chegaste ao fim.'
  return (
    <Screen
      tone="sol"
      bare
      center
      footer={
        <>
          {first ? (
            <Button look="black" to={`/registos/${first.id}`}>
              {first.type === 'audio' ? 'Ouvir a primeira gravação' : 'Ver o primeiro registo'}
            </Button>
          ) : (
            <Button look="black" to="/hoje">
              Voltar a Hoje
            </Button>
          )}
          <LinkButton
            onClick={() => void attempt(() => saveProfile({ focusGoalId: null })).then(() => navigate('/metas/nova'))}
          >
            Escolher a próxima meta
          </LinkButton>
          {first && (
            <LinkButton className={css.note} to="/hoje">
              Voltar a Hoje
            </LinkButton>
          )}
        </>
      }
    >
      <div className={css.jump} style={{ marginTop: 58, marginBottom: 20 }}>
        <CharacterPose pose="conquista" size={234} />
      </div>
      <Title>
        <span style={{ display: 'block' }}>{head}</span>
        {confirmed ? 'Conseguiste.' : 'E agora?'}
      </Title>
      <p className={css.text} style={{ margin: '14px 0 20px' }}>
        {confirmed
          ? 'Confirmaste que já consegues fazer o que querias.'
          : 'Terminaste o plano. Já consegues fazer o que querias?'}
      </p>
      <div className={css.stackS} style={{ width: '100%', textAlign: 'left' }}>
        <div className={css.card}>
          <div className={css.between}>
            <p className={css.eyebrow}>{areaName(goal)}</p>
            <p className={css.h2}>
              {progress.target === null ? '' : `${num(progress.current)} / ${num(progress.target)}`}
            </p>
          </div>
          <div style={{ margin: '12px 0 4px' }}>
            <Bar percent={progress.percent ?? 0} label={progress.label} />
          </div>
        </div>
        {(goal.sign || goal.wish) && (
          <div className={css.card}>
            {goal.wish && <p className={css.note}>Escreveste: «Ainda não consigo {goal.wish}»</p>}
            {goal.sign && (
              <p>
                <b>O teu sinal: {goal.sign}</b>
              </p>
            )}
          </div>
        )}
        {!confirmed ? (
          <>
            <Row
              icon="certo"
              title="Sim, já consigo"
              onClick={() => void attempt(() => setGoalStatus(goal.id, 'alcancada'))}
            />
            <Row
              icon="relogio"
              title="Quero continuar a praticar"
              sub="Prolonga a meta, com tudo o que já fizeste."
              onClick={() => {
                setTarget(String((goal.target ?? 0) + (goal.measure === 'minutos' ? 60 : 10)))
                setExtend(true)
              }}
            />
            <Row icon="lapis" title="Rever a meta" to={`/metas/${goal.id}/editar`} />
          </>
        ) : (
          <Row
            icon="fechar"
            title="Arquivar meta"
            sub="Fica no perfil, com os registos."
            onClick={() =>
              void attempt(() => setGoalStatus(goal.id, 'arquivada'), 'Meta arquivada.').then(() => navigate('/metas'))
            }
          />
        )}
      </div>
      {extend && (
        <Sheet title="Continuar a praticar" onClose={() => setExtend(false)}>
          <div className={css.stack}>
            {goal.target !== null && (
              <Field
                label={`Novo objectivo, em ${goal.unit}`}
                inputMode="numeric"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                error={
                  goal.measure !== 'numero' && !(more > progress.current)
                    ? `Tem de ser maior do que ${num(progress.current)}.`
                    : undefined
                }
              />
            )}
            <Button
              disabled={goal.target !== null && goal.measure !== 'numero' && !(more > progress.current)}
              onClick={() =>
                void attempt(
                  () => updateGoal(goal.id, goal.target === null ? {} : { target: more }),
                  'Meta prolongada.',
                ).then((ok) => ok && navigate(`/metas/${goal.id}`))
              }
            >
              Prolongar
            </Button>
          </div>
        </Sheet>
      )}
    </Screen>
  )
}
