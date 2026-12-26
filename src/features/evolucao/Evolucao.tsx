import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useData, useGoal, useRanked, type GoalView } from '@/app/data'
import { Bar, Button, Chips, ConfirmDialog, css, cx, Field, LinkButton, Row, Screen, Sheet, Title } from '@/ui/kit'
import { CharacterPose, LineFace, MOODS } from '@/ui/brand'
import { Donut, PALETTE, PeriodChart, ProgressRing, WeekStrip } from '@/ui/charts'
import { Icon } from '@/ui/icons'
import { diffDays, fullDay, monthName, shortDay, weekday, weekdayName } from '@/domain/calendar'
import { minutesByGoal, weekDone, type Period } from '@/domain/stats'
import { compareEvidence, suggestPair } from '@/domain/compare'
import { areaName } from '@/domain/goals'
import { num } from '@/domain/progress'
import type { RecordItem } from '@/domain/types'
import {
  addSkill,
  clearMoods,
  deleteMood,
  deleteSkill,
  rateSkill,
  saveProfile,
  saveReflection,
  saveToday,
  updateSkill,
} from '@/data/repo'
import { useToast } from '@/ui/toast'
import { KIND_ICON, MediaView, recordDetail, Section, TYPE_ICON, TYPE_NAME } from '../shared'
import { ProgressCard } from '../metas/Metas'
import { MinutesCard } from './MinutesCard'
import { ValueHistory } from './ValueHistory'
import s from '../hoje/hoje.module.css'
import e from './evolucao.module.css'

export default function Evolucao() {
  const d = useData()
  const ranked = useRanked()
  const [params, setParams] = useSearchParams()
  const [period, setPeriod] = useState<Period>('semana')
  const [picking, setPicking] = useState(false)
  const view = useGoal(params.get('meta') ?? ranked[0]?.id ?? d.goals.find((g) => g.status !== 'arquivada')?.id)
  const empty = !d.records.length && !d.sessions.some((x) => x.state === 'concluida')
  if (!view || empty)
    return (
      <Screen area>
        <Title>A tua evolução.</Title>
        <div className={cx(css.body, css.center)} style={{ gap: 8, paddingTop: 60 }}>
          <LineFace mood={3} size={138} />
          <h2 className={css.h2} style={{ maxWidth: 230 }}>
            Tudo começa com um registo.
          </h2>
          <p className={css.text} style={{ marginBottom: 12 }}>
            Guarda uma nota ou um áudio para poderes comparar mais tarde.
          </p>
          <Button look="sun" to={view ? '/criar' : '/metas/nova'}>
            {view ? 'Criar primeiro registo' : 'Criar a primeira meta'}
          </Button>
        </div>
      </Screen>
    )
  const { goal, progress } = view
  const pair = suggestPair(d.records, goal.id, 'audio') ?? suggestPair(d.records, goal.id)
  return (
    <Screen area className={cx(s.page, css.wide)}>
      <Title>A tua evolução.</Title>
      <div style={{ margin: '18px 0' }}>
        <Chips
          label="Período"
          options={
            [
              ['semana', 'Semana'],
              ['mes', 'Mês'],
              ['tudo', 'Tudo'],
            ] as const
          }
          value={period}
          onChange={setPeriod}
        />
      </div>
      <div className={s.cols}>
        <div className={css.stackS}>
          <div className={s.onlyWide}>
            <ProgressCard view={view} big />
          </div>
          <button
            type="button"
            className={cx(css.card, css.paleCard, s.onlyNarrow, e.ring)}
            onClick={() => setPicking(true)}
            aria-label={`${goal.title}: ${progress.label} no total. Mudar de meta`}
          >
            <ProgressRing size={111} stroke={13} ratio={progress.ratio ?? 0} track="#fffbe6" label={progress.label}>
              <span className={css.h2}>
                {progress.percent === null ? <Icon name={KIND_ICON[goal.kind]} /> : `${progress.percent}%`}
              </span>
            </ProgressRing>
            <span>
              <span className={css.eyebrow}>{goal.label}</span>
              <span className={css.h2} style={{ display: 'block', margin: '4px 0' }}>
                {progress.target === null
                  ? num(progress.current)
                  : `${num(progress.current)} de ${num(progress.target)}`}
              </span>
              <span className={css.note}>
                {goal.unit || (progress.target === null ? 'avanços' : 'entrega')} no total
              </span>
            </span>
          </button>
          <MinutesCard goal={goal} period={period} />
          <ValueHistory records={view.records} />
          <div className={cx(s.onlyNarrow, css.stackS)}>
            <Row
              icon="relogio"
              title="Máquina do tempo"
              sub={pair ? 'Comparar dois momentos' : 'Guarda um segundo momento para comparar'}
              to="/memorias"
            />
            <div className={e.pairLinks}>
              <LinkButton to="/evolucao/estado">
                Estado <Icon name="abrir" size={20} />
              </LinkButton>
              <LinkButton to="/evolucao/resumo">
                Resumo <Icon name="abrir" size={20} />
              </LinkButton>
            </div>
          </div>
          <TimeSplit period={period} />
        </div>
        <div className={cx(s.onlyWide, css.stackS)}>
          <h2 className={css.h2}>Máquina do tempo</h2>
          {pair ? (
            <>
              <MediaView record={pair[0]} />
              <MediaView record={pair[1]} />
              <Button to={`/reflexao?a=${pair[0].id}&b=${pair[1].id}`}>Escrever uma reflexão</Button>
            </>
          ) : (
            <Row
              icon="relogio"
              title="Guarda um segundo momento"
              sub="Com dois registos já podes comparar."
              to="/memorias"
            />
          )}
          <div className={e.pairLinks}>
            <LinkButton to="/evolucao/estado">
              Estado <Icon name="abrir" size={20} />
            </LinkButton>
            <LinkButton to="/evolucao/resumo">
              Resumo <Icon name="abrir" size={20} />
            </LinkButton>
          </div>
        </div>
      </div>
      {picking && (
        <Sheet title="Ver outra meta" onClose={() => setPicking(false)}>
          <div className={css.list}>
            {d.goals
              .filter((g) => g.status !== 'arquivada')
              .map((g) => (
                <Row
                  key={g.id}
                  icon={KIND_ICON[g.kind]}
                  title={g.title}
                  choice
                  on={g.id === goal.id}
                  onClick={() => {
                    setParams({ meta: g.id }, { replace: true })
                    setPicking(false)
                  }}
                />
              ))}
          </div>
        </Sheet>
      )}
    </Screen>
  )
}

/** Onde foi o tempo, por meta, e a semana cumprida quando os registos o sustentam. */
function TimeSplit({ period }: { period: Period }) {
  const d = useData()
  const goals = d.goals.filter((g) => g.status !== 'arquivada')
  const split = minutesByGoal(d.sessions, goals, period, d.today)
  const week = weekDone(d.sessions, d.goals, d.plans, d.today)
  const rows = split.rows.slice(0, 5)
  return (
    <>
      {rows.length > 1 && (
        <>
          <section className={css.card}>
            <h2 className={css.eyebrow} style={{ marginBottom: 6 }}>
              Minutos por meta
            </h2>
            <PeriodChart
              caption="Minutos de prática por meta"
              series={rows.map((r, i) => ({ name: r.goal.label, color: PALETTE[i]!, bars: r.bars }))}
            />
          </section>
          <section className={cx(css.card, e.donut)}>
            <Donut
              label={rows.map((r) => `${r.goal.label}: ${r.minutes} minutos, ${r.share}%`).join('; ')}
              parts={rows.map((r, i) => ({ value: r.minutes, color: PALETTE[i]! }))}
            >
              <b>{split.total} min</b>
              <br />
              <span className={css.note}>total</span>
            </Donut>
            <ul>
              {rows.map((r, i) => (
                <li key={r.goal.id}>
                  <i style={{ background: PALETTE[i] }} />
                  <span>
                    <b>{r.goal.label}</b>
                    <small>
                      {r.minutes} min / {r.share}%
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      {week.done && period === 'semana' && (
        <section className={cx(css.card, css.paleCard, e.won)}>
          <h2 className={css.h2}>
            Semana
            <br />
            cumprida!
          </h2>
          <p className={css.note}>
            {week.made} de {week.planned} sessões previstas.
          </p>
          <CharacterPose pose="conquista" className={e.wonPose} />
        </section>
      )}
    </>
  )
}

// ————— Estado —————
export function EstadoSemana() {
  const d = useData()
  const { attempt } = useToast()
  const [ask, setAsk] = useState(false)
  const [del, setDel] = useState<string | null>(null)
  const now = d.profile.today?.day === d.today ? d.profile.today.mood : null
  const on = d.profile.moodHistory
  return (
    <Screen top="O teu estado" back="/evolucao" footer={<Button to="/estado">Actualizar o meu estado</Button>}>
      <Title>A tua semana.</Title>
      <div style={{ margin: '14px 0 11px' }}>
        <WeekStrip
          today={d.today}
          marks={(x) => {
            const m = d.moods.find((y) => y.day === x)
            return m ? MOODS[m.mood].name : null
          }}
        />
      </div>
      <section
        className={cx(css.card, css.sunCard)}
        style={{ minHeight: 176, display: 'grid', justifyItems: 'center', alignContent: 'center', gap: 4 }}
      >
        {now ? <LineFace mood={now} size={117} /> : null}
        <p className={css.h2} style={{ marginTop: now ? -10 : 0 }}>
          {now ? MOODS[now].today : 'Hoje ainda não disseste.'}
        </p>
      </section>
      <Section
        title="Últimos registos"
        side={
          on && (
            <button type="button" className={cx(css.note, e.off)} onClick={() => setAsk(true)}>
              Desligar o histórico
            </button>
          )
        }
      >
        {on ? (
          <>
            {d.moods.slice(0, 14).map((m) => (
              <Row
                key={m.id}
                icon={<LineFace mood={m.mood} />}
                title={m.day === d.today ? MOODS[m.mood].feel : MOODS[m.mood].name}
                sub={`${diffDays(m.day, d.today) < 7 ? weekdayName(weekday(m.day)) : shortDay(m.day)}${m.minutes ? ` • ${m.minutes} min disponíveis` : ''}`}
                onClick={() => setDel(m.id)}
              />
            ))}
            {!d.moods.length && <p className={css.text}>Os dias que preencheres a partir de agora aparecem aqui.</p>}
          </>
        ) : (
          <Row
            icon="estrela"
            title="Guardar o histórico"
            sub="Está desligado. Só tu o vês, e podes apagá-lo."
            onClick={() =>
              void attempt(async () => {
                await saveProfile({ moodHistory: true })
                if (now) await saveToday({ mood: now })
                return true
              }, 'Histórico ligado.')
            }
          />
        )}
      </Section>
      {ask && (
        <ConfirmDialog
          title="Desligar o histórico?"
          text="Deixamos de guardar o teu estado de um dia para o outro e apagamos os dias já guardados."
          yes="Desligar e apagar"
          danger
          onNo={() => setAsk(false)}
          onYes={() =>
            void attempt(async () => {
              await saveProfile({ moodHistory: false })
              await clearMoods()
              return true
            }, 'Histórico apagado.').then(() => setAsk(false))
          }
        />
      )}
      {del && (
        <ConfirmDialog
          title="Apagar este dia?"
          text={`${fullDay(d.moods.find((m) => m.id === del)?.day ?? d.today)} deixa de ter estado guardado.`}
          yes="Apagar"
          danger
          onNo={() => setDel(null)}
          onYes={() => void attempt(() => deleteMood(del).then(() => true), 'Dia apagado.').then(() => setDel(null))}
        />
      )}
    </Screen>
  )
}

// ————— Competências —————
const AREAS = ['Comunicação', 'Conhecimento', 'Criatividade', 'Disciplina', 'Organização financeira']
export function Competencias() {
  const d = useData()
  const { attempt } = useToast()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [rating, setRating] = useState<string | null>(null)
  const latest = (id: string) =>
    d.ratings.filter((r) => r.skillId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const add = (n: string) =>
    n.trim() &&
    void attempt(() => addSkill(n.trim(), []), 'Área adicionada.').then((ok) => {
      if (ok) {
        setAdding(false)
        setName('')
        setRating((ok as { id: string }).id)
      }
    })
  return (
    <Screen
      top="Competências"
      back="/evolucao/resumo"
      footer={d.skills.length > 0 && <Button onClick={() => setRating(d.skills[0]!.id)}>Actualizar avaliação</Button>}
    >
      <Title>O que estás a desenvolver?</Title>
      <p className={css.text} style={{ margin: '14px 0 20px' }}>
        Regista como te sentes em cada área. Podes mudar a tua avaliação quando quiseres.
      </p>
      <div className={css.list}>
        {d.skills.map((k) => {
          const r = latest(k.id)[0]
          return (
            <button
              type="button"
              key={k.id}
              className={css.card}
              style={{ textAlign: 'left' }}
              onClick={() => setRating(k.id)}
            >
              <span className={css.between}>
                <span className={css.h2}>{k.name}</span>
                <b>{r ? `${r.score} / 5` : 'Por avaliar'}</b>
              </span>
              <span style={{ display: 'block', margin: '14px 0 10px' }}>
                <Bar percent={(r?.score ?? 0) * 20} label={r ? `${r.score} em 5, avaliado por ti` : 'Sem avaliação'} />
              </span>
              <span className={css.note}>
                {r ? `${r.note || 'Sem exemplo'} • ${shortDay(r.day)}` : 'Toca para te avaliares.'}
              </span>
            </button>
          )
        })}
        <Row icon="mais" title="Adicionar uma área" onClick={() => setAdding(true)} />
      </div>
      {adding && (
        <Sheet title="Adicionar uma área" onClose={() => setAdding(false)}>
          <div className={css.stack}>
            <div className={css.list}>
              {AREAS.filter((a) => !d.skills.some((k) => k.name === a)).map((a) => (
                <Row key={a} icon="mais" title={a} onClick={() => add(a)} />
              ))}
            </div>
            <Field label="Outra área" value={name} onChange={(x) => setName(x.target.value)} maxLength={40} />
            <Button disabled={!name.trim()} onClick={() => add(name)}>
              Adicionar
            </Button>
          </div>
        </Sheet>
      )}
      {rating && <RateSheet key={rating} id={rating} history={latest(rating)} onClose={() => setRating(null)} />}
    </Screen>
  )
}
function RateSheet({
  id,
  history,
  onClose,
}: {
  id: string
  history: { id: string; score: number; note: string; day: string }[]
  onClose: () => void
}) {
  const d = useData()
  const { attempt } = useToast()
  const k = d.skills.find((x) => x.id === id)
  const [score, setScore] = useState(history[0]?.score ?? 0)
  const [note, setNote] = useState('')
  if (!k) return null
  return (
    <Sheet title={k.name} onClose={onClose}>
      <div className={css.stack}>
        <div className={css.stackS}>
          <h3 className={css.h3}>Como te sentes nesta área?</h3>
          <Chips
            label="De 1 a 5"
            options={[1, 2, 3, 4, 5].map((n) => [n, `${n}`] as const)}
            value={score}
            onChange={setScore}
          />
          <p className={css.note}>1 é a começar, 5 é à vontade. É a tua opinião, não uma nota nossa.</p>
        </div>
        <Field
          label="Um exemplo recente"
          value={note}
          onChange={(x) => setNote(x.target.value)}
          placeholder="Já consigo apresentar-me em inglês."
          maxLength={140}
        />
        {d.goals.length > 0 && (
          <div className={css.stackS}>
            <h3 className={css.h3}>Metas ligadas</h3>
            <div className={css.chips}>
              {d.goals
                .filter((g) => g.status !== 'arquivada')
                .map((g) => {
                  const on = k.goalIds.includes(g.id)
                  return (
                    <button
                      type="button"
                      key={g.id}
                      aria-pressed={on}
                      className={cx(css.chip, on && css.chipOn)}
                      onClick={() =>
                        void attempt(() =>
                          updateSkill(k.id, {
                            goalIds: on ? k.goalIds.filter((x) => x !== g.id) : [...k.goalIds, g.id],
                          }),
                        )
                      }
                    >
                      {g.label}
                    </button>
                  )
                })}
            </div>
          </div>
        )}
        <Button
          icon="certo"
          disabled={!score}
          onClick={() =>
            void attempt(() => rateSkill(id, score, note.trim()), 'Avaliação guardada.').then((ok) => ok && onClose())
          }
        >
          Guardar avaliação
        </Button>
        {history.length > 0 && (
          <ul className={css.stackS}>
            {history.slice(0, 6).map((h) => (
              <li key={h.id} className={css.text}>
                <b>
                  {shortDay(h.day)}: {h.score} em 5
                </b>
                {h.note && ` • ${h.note}`}
              </li>
            ))}
          </ul>
        )}
        <LinkButton
          className={css.danger}
          onClick={() => void attempt(() => deleteSkill(id).then(() => true), 'Área apagada.').then(onClose)}
        >
          Apagar esta área
        </LinkButton>
      </div>
    </Sheet>
  )
}

// ————— Resumo —————
export function Resumo() {
  const d = useData()
  const ranked = useRanked()
  const main = useGoal(ranked[0]?.id)
  const reached = d.goals
    .filter((g) => g.achievedAt)
    .sort((a, b) => (b.achievedAt ?? '').localeCompare(a.achievedAt ?? ''))
  return (
    <Screen top="Resumo das metas" back="/evolucao" footer={<Button to="/metas">Ver metas</Button>}>
      <Title>O teu percurso.</Title>
      <div className={css.list} style={{ marginTop: 16 }}>
        {main ? <ProgressCard view={main} big /> : <p className={css.text}>Ainda não tens metas activas.</p>}
        {ranked.slice(1).map((g) => (
          <GoalLine key={g.id} id={g.id} />
        ))}
        <Row
          icon="estrela"
          title="Competências"
          sub={
            d.skills.length
              ? d.skills.map((k, i) => (i ? k.name.toLowerCase() : k.name)).join(' e ')
              : 'Avalia-te quando quiseres'
          }
          to="/evolucao/competencias"
        />
        {reached.length > 0 && (
          <Section title="Marcos">
            {reached.slice(0, 5).map((g) => (
              <Row
                key={g.id}
                icon="certo"
                title={g.title}
                sub={`Confirmada a ${shortDay(g.achievedAt!.slice(0, 10))}`}
                to={`/metas/${g.id}`}
              />
            ))}
          </Section>
        )}
      </div>
    </Screen>
  )
}
function GoalLine({ id }: { id: string }) {
  const v = useGoal(id) as GoalView | null
  return v && <Row icon={KIND_ICON[v.goal.kind]} title={v.goal.label} sub={v.progress.label} to={`/metas/${id}`} />
}

// ————— Máquina do tempo —————
type Filter = 'tudo' | 'audio' | 'foto' | 'nota' | 'valor'
export function Memorias() {
  const d = useData()
  const navigate = useNavigate()
  const [type, setType] = useState<Filter>('tudo')
  const [goalId, setGoalId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string[] | null>(null)
  const list = d.records.filter(
    (r) =>
      (type === 'tudo' || r.type === type || (type === 'foto' && r.type === 'video')) &&
      (!goalId || r.goalId === goalId) &&
      (!query || `${r.title} ${r.text}`.toLowerCase().includes(query.toLowerCase())),
  )
  const auto = suggestPair(list)
  const chosen = picked ?? (auto ? auto.map((r) => r.id) : [])
  const first = d.records.find((r) => r.id === chosen[0])
  const ok = (r: RecordItem) => !first || r.id === first.id || (r.type === first.type && r.unit === first.unit)
  const toggle = (r: RecordItem) => {
    if (chosen.includes(r.id)) return setPicked(chosen.filter((x) => x !== r.id))
    setPicked(!ok(r) ? [r.id] : [...chosen, r.id].slice(-2))
  }
  const months = [...new Set(list.map((r) => r.day.slice(0, 7)))]
  const pair = chosen
    .map((id) => d.records.find((r) => r.id === id))
    .filter((r): r is RecordItem => !!r)
    .sort((a, b) => a.at.localeCompare(b.at))
  const single = list.length === 1 ? list[0] : null
  const goals = d.goals.filter((g) => d.records.some((r) => r.goalId === g.id))
  return (
    <Screen
      top="Máquina do tempo"
      back="/evolucao"
      action={{ icon: 'mais', label: 'Novo registo', onClick: () => navigate('/criar') }}
      footer={
        pair.length === 2 ? (
          <Button onClick={() => navigate(`/comparar?a=${pair[0]!.id}&b=${pair[1]!.id}`)}>Comparar 2 registos</Button>
        ) : single ? (
          <Button to={`/registos/${single.id}`}>Criar o momento seguinte</Button>
        ) : pair.length === 1 ? (
          <p className={css.text} style={{ textAlign: 'center' }}>
            Escolhe outro registo do mesmo formato.
          </p>
        ) : null
      }
    >
      <Title>
        {type === 'audio' || list.every((r) => r.type === 'audio') ? 'Ouve o que mudou.' : 'Vê o que mudou.'}
      </Title>
      <div style={{ margin: '16px 0 4px' }}>
        <Chips
          label="Formato"
          options={
            [
              ['tudo', 'Tudo'],
              ['audio', 'Áudio'],
              ['foto', 'Fotos'],
              ['nota', 'Notas'],
              ['valor', 'Valores'],
            ] as const
          }
          value={type}
          onChange={(v) => {
            setType(v)
            setPicked(null)
          }}
        />
      </div>
      {goals.length > 1 && (
        <div style={{ marginTop: 8 }}>
          <Chips
            label="Meta"
            options={[['', 'Todas as metas'], ...goals.map((g) => [g.id, g.label] as const)]}
            value={goalId ?? ''}
            onChange={(v) => {
              setGoalId(v || null)
              setPicked(null)
            }}
          />
        </div>
      )}
      {d.records.length > 8 && (
        <div style={{ marginTop: 14 }}>
          <Field
            label="Procurar"
            hideLabel
            placeholder="Procurar nos registos"
            value={query}
            onChange={(x) => setQuery(x.target.value)}
          />
        </div>
      )}
      {months.map((m) => (
        <Section
          key={m}
          title={`${monthName(`${m}-01`)}${m.slice(0, 4) === d.today.slice(0, 4) ? '' : ` de ${m.slice(0, 4)}`}`}
        >
          {list
            .filter((r) => r.day.startsWith(m))
            .map((r) => (
              <div key={r.id} className={e.memory}>
                <Row
                  icon={TYPE_ICON[r.type]}
                  title={r.first ? 'Primeira resposta' : r.title}
                  sub={`${shortDay(r.day)} • ${recordDetail(r)}`}
                  choice
                  on={chosen.includes(r.id)}
                  onClick={() => toggle(r)}
                  end={chosen.includes(r.id) ? 'certo' : null}
                />
                {!chosen.includes(r.id) && (
                  <LinkButton to={`/registos/${r.id}`} className={e.open}>
                    <span className="so-leitor">Abrir {r.title}</span>
                    <Icon name="abrir" />
                  </LinkButton>
                )}
              </div>
            ))}
        </Section>
      ))}
      {!list.length && (
        <p className={css.text} style={{ marginTop: 20 }}>
          {d.records.length ? 'Nada com este filtro.' : 'Ainda não há registos. O primeiro serve de ponto de partida.'}
        </p>
      )}
    </Screen>
  )
}

export function Comparar() {
  const d = useData()
  const [params] = useSearchParams()
  const [slide, setSlide] = useState(50)
  const [over, setOver] = useState(false)
  const a = d.records.find((r) => r.id === params.get('a'))
  const b = d.records.find((r) => r.id === params.get('b'))
  const res = compareEvidence(a, b)
  const old = d.reflections.find((r) => r.a === params.get('a') && r.b === params.get('b'))
  const goal = d.goals.find((g) => g.id === a?.goalId)
  if (!res.ok || !a || !b)
    return (
      <Screen top="Comparar" back="/memorias" footer={<Button to="/memorias">Escolher outro par</Button>}>
        <Title>Este par não dá.</Title>
        <p className={css.text} style={{ margin: '14px 0' }}>
          {res.problem}
        </p>
        {old && (
          <article className={css.card}>
            <p className={css.eyebrow}>
              {old.aLabel} e {old.bLabel}
            </p>
            <p style={{ marginTop: 8 }}>{old.text}</p>
          </article>
        )}
      </Screen>
    )
  return (
    <Screen
      top={goal ? areaName(goal) : TYPE_NAME[a.type]}
      back="/memorias"
      footer={
        <Button to={`/reflexao?a=${a.id}&b=${b.id}`}>{old ? 'Rever a minha reflexão' : 'Escrever uma reflexão'}</Button>
      }
    >
      <Title>Antes e agora.</Title>
      <div className={css.stackS} style={{ marginTop: 16 }}>
        {res.sameTask && a.prompt && <p className={css.h3}>{a.prompt}</p>}
        {a.type === 'foto' && over ? (
          <Overlay a={a} b={b} at={slide} onAt={setSlide} />
        ) : (
          <div className={a.type === 'foto' ? e.side : css.stackS}>
            <MediaView record={a} />
            <MediaView record={b} />
          </div>
        )}
        {a.type === 'foto' && (
          <Chips
            label="Modo"
            options={
              [
                ['lado', 'Lado a lado'],
                ['cima', 'Deslizar'],
              ] as const
            }
            value={over ? 'cima' : 'lado'}
            onChange={(v) => setOver(v === 'cima')}
          />
        )}
        {res.diff && (
          <div className={css.card}>
            <p className={css.eyebrow}>Diferença</p>
            <p className={css.h2} style={{ marginTop: 6 }}>
              {res.diff}
            </p>
          </div>
        )}
        {old && (
          <article className={css.card}>
            <p className={css.eyebrow}>A minha reflexão</p>
            <p style={{ marginTop: 6 }}>{old.text}</p>
          </article>
        )}
        <p className={css.text}>
          {a.type === 'audio'
            ? 'O que já consegues dizer sem parar para pensar?'
            : 'O que mudou entre estes dois momentos?'}
        </p>
        {res.context.map((c) => (
          <p key={c} className={css.note}>
            {c}
          </p>
        ))}
      </div>
    </Screen>
  )
}
function Overlay({ a, b, at, onAt }: { a: RecordItem; b: RecordItem; at: number; onAt: (n: number) => void }) {
  return (
    <div className={css.stackS}>
      <div className={e.overlay}>
        <MediaView record={a} caption={false} />
        <div style={{ clipPath: `inset(0 0 0 ${at}%)` }}>
          <MediaView record={b} caption={false} />
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={at}
        onChange={(x) => onAt(Number(x.target.value))}
        aria-label={`Deslizar entre ${shortDay(a.day)} e ${shortDay(b.day)}`}
        className={e.range}
      />
      <div className={css.between}>
        <b>{shortDay(a.day)}</b>
        <b>{shortDay(b.day)}</b>
      </div>
    </div>
  )
}

export function Reflexao() {
  const d = useData()
  const navigate = useNavigate()
  const { attempt } = useToast()
  const [params] = useSearchParams()
  const aId = params.get('a') ?? ''
  const bId = params.get('b') ?? ''
  const a = d.records.find((r) => r.id === aId)
  const b = d.records.find((r) => r.id === bId)
  const old = d.reflections.find((r) => r.a === aId && r.b === bId)
  const goal = d.goals.find((g) => g.id === (a?.goalId ?? old?.goalId))
  const [text, setText] = useState(old?.text ?? '')
  const [error, setError] = useState('')
  const missing = [!a && 'primeiro', !b && 'segundo'].filter(Boolean).join(' e do ')
  const save = async () => {
    if (!text.trim()) return setError('Escreve uma frase sobre o que mudou.')
    if (
      await attempt(
        () =>
          saveReflection({
            goalId: goal?.id ?? null,
            a: aId,
            b: bId,
            aLabel: a ? shortDay(a.day) : (old?.aLabel ?? ''),
            bLabel: b ? shortDay(b.day) : (old?.bLabel ?? ''),
            text: text.trim(),
          }),
        'Reflexão guardada.',
      )
    )
      navigate(a && b ? `/comparar?a=${aId}&b=${bId}` : '/memorias', { replace: true })
  }
  if (!old && (!a || !b))
    return (
      <Screen top="Máquina do tempo" back="/memorias" footer={<Button to="/memorias">Escolher dois registos</Button>}>
        <Title>Falta um dos registos.</Title>
      </Screen>
    )
  return (
    <Screen
      top="Máquina do tempo"
      back="/memorias"
      footer={<Button onClick={() => void save()}>Guardar reflexão</Button>}
    >
      <Title>O que mudou?</Title>
      <p className={css.text} style={{ margin: '14px 0 20px' }}>
        {a?.type === 'audio'
          ? 'Compara as tuas palavras, as pausas e a forma como te sentiste.'
          : 'Compara os dois momentos e escreve o que notaste.'}
      </p>
      <div className={css.stackS}>
        {goal?.wish && <p className={css.note}>No início escreveste: «Ainda não consigo {goal.wish}»</p>}
        <div className={css.card} style={{ minHeight: 212 }}>
          <label htmlFor="reflexao" className={css.eyebrow}>
            A minha reflexão
          </label>
          <textarea
            id="reflexao"
            value={text}
            onChange={(x) => {
              setText(x.target.value)
              setError('')
            }}
            placeholder="Agora já consigo…"
            aria-invalid={!!error}
            style={{
              width: '100%',
              minHeight: 150,
              border: 0,
              background: 'none',
              padding: 0,
              marginTop: 10,
              fontSize: 16,
              resize: 'none',
            }}
          />
        </div>
        {error && (
          <p role="alert" className={css.error}>
            {error}
          </p>
        )}
        {missing ? (
          <p className={css.text}>Falta o ficheiro do {missing} momento. A tua reflexão continua aqui.</p>
        ) : (
          <Row
            icon="alvo"
            title={goal ? areaName(goal) : 'Dois momentos'}
            sub={`${shortDay(a!.day)} e ${shortDay(b!.day)}`}
            to={`/comparar?a=${aId}&b=${bId}`}
          />
        )}
      </div>
    </Screen>
  )
}
