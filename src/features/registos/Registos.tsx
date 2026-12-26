import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { settled } from '@/data/settled'
import { isRemote } from '@/cloud/state'
import { useData, useGoal } from '@/app/data'
import { Area, Button, Chips, ConfirmDialog, css, Field, LinkButton, Row, Screen, Sheet, Title } from '@/ui/kit'
import { Icon } from '@/ui/icons'
import { areaName } from '@/domain/goals'
import { fullDay, longDay } from '@/domain/calendar'
import { num, unitFor } from '@/domain/progress'
import { suggestPair } from '@/domain/compare'
import type { RecordType } from '@/domain/types'
import {
  addProgress,
  checkFile,
  deleteRecord,
  dropDraft,
  explain,
  LIMITS,
  markFirst,
  prepareSession,
  readDraft,
  saveDraft,
  saveEvidence,
  uid,
  updateGoal,
  updateRecord,
} from '@/data/repo'
import { inspectVideo } from '@/platform/recorder'
import { useToast } from '@/ui/toast'
import { KIND_ICON, MediaView, TYPE_NAME, useFileUrl } from '../shared'
import { AudioCapture, KindChips } from './Capture'
import { PageCard } from '../sessao/Sessao'
import { NotFound } from '../entrada/Outros'

export function Criar() {
  return (
    <Screen top="Juntar" back="/hoje">
      <Title>O que queres guardar?</Title>
      <p className={css.text} style={{ margin: '14px 0 20px' }}>
        Escolhe uma meta ou junta algo ao teu percurso.
      </p>
      <div className={css.list}>
        <Row icon="alvo" title="Nova meta" sub="Define o que queres alcançar." to="/metas/nova" />
        <Row icon="microfone" title="Áudio" sub="Grava uma resposta ou reflexão." to="/registos/novo?tipo=audio" />
        <Row icon="camara" title="Fotografia ou vídeo" sub="Escolhe um ficheiro." to="/registos/novo?tipo=foto" />
        <Row icon="lapis" title="Nota ou resultado" sub="Escreve ou regista um número." to="/registos/novo?tipo=nota" />
        <Row icon="estrela" title="Como estou" sub="Actualiza o teu estado de hoje." to="/estado" />
      </div>
    </Screen>
  )
}

interface NoteDraft {
  text: string
  caption: string
  value: string
  add: boolean
  id: string
}
const blank = (): NoteDraft => ({ text: '', caption: '', value: '', add: false, id: uid() })
const TITLES: Record<string, string> = {
  nota: 'Guarda este momento.',
  valor: 'Qual é o resultado?',
  foto: 'O teu trabalho.',
  video: 'Guarda um vídeo.',
}

export function NovoRegisto() {
  const d = useData()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { attempt, show } = useToast()
  const type = (params.get('tipo') ?? 'nota') as RecordType
  const goals = d.goals.filter((g) => g.status === 'activa' || g.status === 'pausa')
  const goalId = params.get('meta') ?? (goals.find((g) => g.id === d.profile.focusGoalId) ?? goals[0])?.id ?? null
  const view = useGoal(goalId)
  const goal = view?.goal
  const [picking, setPicking] = useState(false)
  const [draft, setDraft] = useState(blank)
  const [file, setFile] = useState<File | null>(null)
  const [duration, setDuration] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const ready = useRef(false)
  const set = (p: Partial<NoteDraft>) => {
    setDraft((x) => ({ ...x, ...p }))
    setError('')
  }
  const change = (p: Record<string, string>) => setParams({ ...Object.fromEntries(params), ...p }, { replace: true })
  useEffect(() => {
    void readDraft<NoteDraft>('registo').then((x) => {
      if (x) setDraft(x)
      ready.current = true
    })
  }, [])
  useEffect(() => {
    if (ready.current) void saveDraft('registo', draft).catch(() => {})
  }, [draft])

  const reading = goal?.kind === 'leitura'
  const unit = reading ? 'página' : goal?.unit || 'pontos'
  const last = view?.records.find((r) => r.type === 'valor' && r.unit === unit)
  const { url } = useFileUrl(null, file)

  if (type === 'audio')
    return (
      <AudioCapture
        draftKey="gravacao:livre"
        onBack={() => navigate('/criar')}
        onWrite={() => change({ tipo: 'nota' })}
        saveLabel="Guardar registo"
        onSave={async (t, note) => {
          const r = await saveEvidence({
            goalId,
            type: 'audio',
            title: note.slice(0, 48) || 'Reflexão em áudio',
            text: note,
            file: t.blob,
            duration: t.duration,
            peaks: t.peaks,
          })
          await settled()
          show('Guardado neste dispositivo.')
          navigate(isRemote() && !navigator.onLine ? `/sem-ligacao/${r.id}` : `/registos/${r.id}`, { replace: true })
        }}
      />
    )

  const choose = async (f: File | undefined) => {
    if (!f || (type !== 'foto' && type !== 'video')) return
    try {
      checkFile(type, f)
    } catch (e) {
      return setError(explain(e))
    }
    setError('')
    setFile(f)
    setDuration(type === 'video' ? await inspectVideo(f) : 0)
  }
  const save = async () => {
    if (busy) return
    const v = Number(draft.value.replace(',', '.'))
    if (type === 'nota' && !draft.text.trim()) return setError('Escreve qualquer coisa antes de guardar.')
    if (type === 'valor' && (!draft.value.trim() || !Number.isFinite(v)))
      return setError(reading ? 'Escreve o número da página.' : 'Escreve um número.')
    if ((type === 'foto' || type === 'video') && !file) return setError('Escolhe um ficheiro primeiro.')
    setBusy(true)
    const tracked = goal?.measure === 'numero' && !reading
    // «Acrescentar» soma ao último valor; «valor actual» substitui-o.
    const total =
      type === 'valor' && draft.add && !reading ? (tracked ? view!.progress.current : (last?.value ?? 0)) + v : v
    const r = await attempt(async () => {
      const text = type === 'nota' ? draft.text.trim() : draft.caption.trim()
      const rec = await saveEvidence({
        id: draft.id,
        goalId,
        type,
        text,
        title:
          reading && type === 'valor'
            ? goal.book || 'O meu livro'
            : text.split('\n')[0]!.slice(0, 48) || (type === 'valor' ? 'Resultado' : TYPE_NAME[type]),
        value: type === 'valor' ? total : null,
        unit: type === 'valor' ? unit : '',
        file,
        duration,
      })
      if (type === 'valor' && tracked) await addProgress(goal.id, `registo:${rec.id}`, 'valor', total, rec.id)
      await dropDraft('registo')
      return rec
    })
    if (r) {
      ready.current = false
      show('Guardado neste dispositivo.')
      navigate(isRemote() && !navigator.onLine ? `/sem-ligacao/${r.id}` : `/registos/${r.id}`, { replace: true })
    } else setBusy(false)
  }

  return (
    <Screen
      top="Novo registo"
      back="/criar"
      footer={
        <Button onClick={() => void save()} disabled={busy}>
          {busy
            ? 'A guardar…'
            : type === 'video'
              ? 'Guardar vídeo'
              : type === 'valor' && reading
                ? 'Guardar página'
                : 'Guardar registo'}
        </Button>
      }
    >
      <Title>{type === 'valor' && reading ? 'Onde ficaste?' : (TITLES[type] ?? 'Guarda este momento.')}</Title>
      <div className={css.stack} style={{ marginTop: 16 }}>
        <Row
          icon={goal ? (type === 'nota' ? 'alvo' : KIND_ICON[goal.kind]) : 'alvo'}
          title={goal ? (reading && type === 'valor' && goal.book ? goal.book : areaName(goal)) : 'Sem meta'}
          sub={reading && type === 'valor' ? 'Leitura' : longDay(d.today)}
          onClick={() => setPicking(true)}
        />
        <KindChips
          value={type}
          onChange={(t) => {
            setFile(null)
            setError('')
            change({ tipo: t })
          }}
        />
        {type === 'nota' && (
          <>
            <div className={css.card}>
              <label className={css.eyebrow} htmlFor="nota">
                Nota pessoal
              </label>
              <textarea
                id="nota"
                value={draft.text}
                onChange={(e) => set({ text: e.target.value })}
                placeholder="O que aconteceu hoje?"
                aria-invalid={!!error}
                style={{
                  width: '100%',
                  minHeight: 130,
                  background: 'none',
                  border: 0,
                  resize: 'none',
                  padding: 0,
                  marginTop: 8,
                  fontSize: 16,
                }}
              />
              <p className={css.note}>Só para mim</p>
            </div>
            <Row
              icon="mais"
              title="Anexar ficheiro"
              onClick={() => {
                if (!draft.caption) set({ caption: draft.text.slice(0, 200) })
                change({ tipo: 'foto' })
              }}
            />
          </>
        )}
        {type === 'valor' &&
          (reading ? (
            <>
              <PageCard
                value={draft.value}
                onChange={(v) => set({ value: v })}
                diff={last?.value != null && draft.value ? Number(draft.value) - last.value : 0}
                error={error}
              />
              <BookDone goalId={goal.id} />
            </>
          ) : (
            <>
              <div className={`${css.card} ${css.sunCard}`}>
                <label className={css.eyebrow} htmlFor="valor">
                  {draft.add ? 'Quantidade a acrescentar' : 'Valor actual'}
                </label>
                <input
                  id="valor"
                  inputMode="decimal"
                  value={draft.value}
                  onChange={(e) => set({ value: e.target.value })}
                  className={css.big}
                  placeholder="0"
                  style={{
                    width: '100%',
                    background: 'none',
                    border: 0,
                    padding: 0,
                    margin: '8px 0 2px',
                    borderRadius: 8,
                  }}
                />
                <p className={css.note}>
                  {unit}
                  {last?.value != null && draft.value && Number.isFinite(Number(draft.value.replace(',', '.')))
                    ? ` • ${diffText(draft.add ? Number(draft.value.replace(',', '.')) : Number(draft.value.replace(',', '.')) - last.value, unit)} desde o último`
                    : last?.value != null
                      ? ` • último: ${num(last.value)}`
                      : ' • primeiro valor'}
                </p>
              </div>
              <Chips
                label="O número é"
                options={
                  [
                    ['total', 'É o valor actual'],
                    ['soma', 'É para acrescentar'],
                  ] as const
                }
                value={draft.add ? 'soma' : 'total'}
                onChange={(v) => set({ add: v === 'soma' })}
              />
            </>
          ))}
        {(type === 'foto' || type === 'video') && (
          <>
            <div className={css.card} style={{ textAlign: 'center' }}>
              {file && url ? (
                <div className={css.stackS}>
                  {type === 'foto' ? (
                    <img
                      src={url}
                      alt="Pré-visualização"
                      style={{ borderRadius: 20, width: '100%', maxHeight: 280, objectFit: 'contain' }}
                    />
                  ) : (
                    <video
                      src={url}
                      controls
                      playsInline
                      style={{ borderRadius: 20, width: '100%', maxHeight: 280, background: '#000' }}
                    />
                  )}
                  <p className={css.note}>
                    {file.name} • {(file.size / 1048576).toFixed(1).replace('.', ',')} MB
                  </p>
                  <LinkButton className={css.danger} onClick={() => setFile(null)}>
                    Remover
                  </LinkButton>
                </div>
              ) : (
                <div style={{ display: 'grid', justifyItems: 'center', gap: 8, paddingTop: 18 }}>
                  <Icon name={type === 'foto' ? 'camara' : 'tocar'} size={26} />
                  <p className={css.h2}>{type === 'foto' ? 'Junta uma imagem' : 'Junta um vídeo'}</p>
                  <p className={css.text} style={{ marginBottom: 10 }}>
                    {type === 'foto' ? 'Uma página do caderno, por exemplo.' : 'Uma simulação, por exemplo.'}
                  </p>
                  <FilePick type={type} onFile={choose} label="Escolher ficheiro" />
                  <p className={css.note}>
                    {LIMITS[type].label}.{' '}
                    {isRemote() ? 'Segue para a tua conta, num espaço só teu.' : 'Fica só neste dispositivo.'}
                  </p>
                </div>
              )}
            </div>
            <Field
              label="Legenda"
              value={draft.caption}
              onChange={(e) => set({ caption: e.target.value })}
              placeholder="Primeiro rascunho"
              maxLength={200}
            />
            {file && (
              <FilePick
                type={type}
                onFile={choose}
                label={type === 'foto' ? 'Escolher outra imagem' : 'Escolher outro vídeo'}
              />
            )}
          </>
        )}
        {error && !(type === 'valor' && reading) && (
          <p role="alert" className={css.error}>
            {error}
          </p>
        )}
      </div>
      {picking && (
        <Sheet title="Guardar em que meta?" onClose={() => setPicking(false)}>
          <div className={css.list}>
            {goals.map((g) => (
              <Row
                key={g.id}
                icon={KIND_ICON[g.kind]}
                title={g.title}
                choice
                on={g.id === goalId}
                onClick={() => {
                  change({ meta: g.id })
                  setPicking(false)
                }}
              />
            ))}
            {!goals.length && <Row icon="mais" title="Criar uma meta" to="/metas/nova" />}
          </div>
        </Sheet>
      )}
    </Screen>
  )
}
const diffText = (n: number, unit: string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${num(Math.abs(n))} ${unitFor(n, unit)}`

function FilePick({
  type,
  onFile,
  label,
}: {
  type: 'foto' | 'video'
  onFile: (f: File | undefined) => void
  label: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button look="sun" icon="mais" onClick={() => ref.current?.click()}>
        {label}
      </Button>
      <input
        ref={ref}
        type="file"
        hidden
        aria-label={label}
        accept={LIMITS[type].accept}
        onChange={(e) => {
          onFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </>
  )
}

function BookDone({ goalId }: { goalId: string }) {
  const view = useGoal(goalId)
  const [ask, setAsk] = useState(false)
  const { attempt } = useToast()
  const key = useRef(uid())
  if (!view) return null
  return (
    <>
      <Row icon="certo" title="Terminei o livro" sub="Assinala só na última página." onClick={() => setAsk(true)} />
      {ask && (
        <ConfirmDialog
          title="Terminaste o livro?"
          text={`${view.goal.book || 'O livro'} passa a contar para a tua meta. As notas continuam guardadas.`}
          yes="Sim, terminei"
          no="Ainda não"
          onNo={() => setAsk(false)}
          onYes={() =>
            void attempt(async () => {
              await addProgress(goalId, `livro:${key.current}`, 'soma', 1)
              await updateGoal(goalId, { book: '' })
            }, 'Livro terminado.').then(() => {
              key.current = uid()
              setAsk(false)
            })
          }
        />
      )}
    </>
  )
}

export function DetalheRegisto() {
  const { id } = useParams()
  const d = useData()
  const navigate = useNavigate()
  const { attempt } = useToast()
  const r = d.records.find((x) => x.id === id)
  const view = useGoal(r?.goalId)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [ask, setAsk] = useState(false)
  if (!r) return <NotFound text="Este registo já não está neste dispositivo." />
  const pair = suggestPair(d.records, r.goalId, r.type)
  const others = d.records.filter(
    (x) => x.id !== r.id && x.type === r.type && x.goalId === r.goalId && x.unit === r.unit,
  )
  const mate = r.first ? pair?.[1] : (others.find((x) => x.first) ?? others.at(-1))
  const canRepeat = r.taskKey && view?.goal.status === 'activa'
  const repeat = async () => {
    if (!view) return
    const from = d.sessions.find((s) => s.id === r.sessionId)?.task
    // Mesmo enunciado, nova data: assim as duas respostas são comparáveis.
    const task = from ?? {
      key: r.taskKey,
      title: r.title,
      short: r.title,
      lead: 'A mesma pergunta',
      prompt: r.prompt,
      instruction: 'Responde outra vez, sem ouvir a primeira.',
      evidence: r.type === 'audio' ? ('audio' as const) : ('texto' as const),
    }
    const s = await attempt(() => prepareSession(view.goal.id, task, view.plan?.minutes ?? 5))
    if (s) navigate(`/sessao/${s.id}`)
  }
  return (
    <Screen
      top={TYPE_NAME[r.type]}
      back="/memorias"
      action={{
        icon: 'lapis',
        label: 'Editar registo',
        onClick: () => {
          setText(r.text)
          setEditing(true)
        },
      }}
      footer={
        mate && (
          <Button
            to={`/comparar?${new URLSearchParams(r.at < mate.at ? { a: r.id, b: mate.id } : { a: mate.id, b: r.id })}`}
          >
            Comparar com outro momento
          </Button>
        )
      }
    >
      <Title className={r.title.length > 40 ? css.h2 : undefined}>{r.title}</Title>
      <p className={css.text} style={{ margin: '10px 0 16px' }}>
        {fullDay(r.day)}
        {view && ` • ${view.goal.label}`}
      </p>
      <div className={css.stackS}>
        <MediaView record={r} />
        {r.type === 'audio' && r.text && (
          <div className={css.card}>
            <p className={css.eyebrow}>Nota pessoal</p>
            <p style={{ marginTop: 6 }}>{r.text}</p>
          </div>
        )}
        {r.type === 'valor' && r.text && (
          <div className={css.card}>
            <p style={{ whiteSpace: 'pre-wrap' }}>{r.text}</p>
          </div>
        )}
        {r.prompt && <p className={css.text}>Pergunta: {r.prompt}</p>}
        {isRemote() && !navigator.onLine && (
          <Row icon="seta" title="Por sincronizar" sub="Guardado neste dispositivo." to={`/sem-ligacao/${r.id}`} />
        )}
        {canRepeat && (
          <Row
            icon="relogio"
            title="Repetir a mesma pergunta"
            sub="Para comparares as duas respostas."
            onClick={() => void repeat()}
          />
        )}
        {!r.first && r.goalId && (
          <Row
            icon="estrela"
            title="Marcar como primeiro momento"
            sub="Fica como ponto de comparação."
            onClick={() => void attempt(() => markFirst(r.id), 'Primeiro momento actualizado.')}
          />
        )}
        <LinkButton className={css.danger} onClick={() => setAsk(true)}>
          Apagar registo
        </LinkButton>
      </div>
      {editing && (
        <Sheet title="Editar registo" onClose={() => setEditing(false)}>
          <div className={css.stack}>
            <Area
              label={r.type === 'nota' ? 'Texto' : 'Nota ou legenda'}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <Button
              icon="certo"
              onClick={() =>
                void attempt(() => updateRecord(r.id, { text }), 'Alteração guardada.').then(
                  (ok) => ok && setEditing(false),
                )
              }
            >
              Guardar
            </Button>
          </div>
        </Sheet>
      )}
      {ask && (
        <ConfirmDialog
          title="Apagar registo?"
          text="O ficheiro e a nota desaparecem deste dispositivo. As sessões concluídas e as reflexões ficam."
          yes="Apagar"
          danger
          onNo={() => setAsk(false)}
          onYes={() =>
            void attempt(() => deleteRecord(r.id), 'Registo apagado.').then(() =>
              navigate('/memorias', { replace: true }),
            )
          }
        />
      )}
    </Screen>
  )
}
