import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useData } from '@/app/data'
import { db } from '@/data/db'
import { Icon, type IconName } from '@/ui/icons'
import type { Pose } from '@/ui/brand'
import { Wave } from '@/ui/charts'
import { css, cx, Sheet, Button } from '@/ui/kit'
import { clockLabel } from '@/domain/timer'
import { addDays, longDay, hourLabel, shortDay } from '@/domain/calendar'
import type { Day, GoalKind, RecordItem, RecordType } from '@/domain/types'
import { num, unitFor } from '@/domain/progress'

export const KIND_ICON: Record<GoalKind, IconName> = {
  ingles: 'microfone',
  escrita: 'lapis',
  leitura: 'livro',
  programacao: 'codigo',
  projecto: 'estrela',
  livre: 'alvo',
}
export const KIND_POSE: Record<GoalKind, Pose> = {
  ingles: 'falar',
  escrita: 'descanso',
  leitura: 'aviao',
  programacao: 'falar',
  projecto: 'aviao',
  livre: 'aviao',
}
export const TYPE_ICON: Record<RecordType, IconName> = {
  nota: 'lapis',
  valor: 'barras',
  audio: 'microfone',
  foto: 'camara',
  video: 'tocar',
}
export const TYPE_NAME: Record<RecordType, string> = {
  nota: 'Nota',
  valor: 'Valor',
  audio: 'Áudio',
  foto: 'Fotografia',
  video: 'Vídeo',
}

export const recordDetail = (r: RecordItem) =>
  r.type === 'audio' || r.type === 'video'
    ? clockLabel(r.duration)
    : r.type === 'valor' && r.value !== null
      ? r.unit === 'página'
        ? `Página ${num(r.value)}`
        : `${num(r.value)} ${unitFor(r.value, r.unit)}`
      : TYPE_NAME[r.type]
export const recordLabel = (r: RecordItem, today?: Day) =>
  `${shortDay(r.day)}${r.first ? ' • Primeira resposta' : r.day === today ? ' • Hoje' : ''}`

/** URL temporário de um ficheiro local; libertado quando deixa de ser preciso. */
export function useFileUrl(fileId: string | null | undefined, blob?: Blob | null) {
  const file = useLiveQuery(async () => (fileId ? ((await db.files.get(fileId)) ?? null) : null), [fileId])
  const data = blob ?? file?.data
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!data) {
      setUrl(null)
      return
    }
    const u = URL.createObjectURL(data)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [data])
  return { url, missing: !blob && (!fileId || file === null) }
}

// Só um som de cada vez em toda a aplicação.
let playing: HTMLMediaElement | null = null
const subs = new Set<() => void>()
export function claimSound(el: HTMLMediaElement | null) {
  if (playing && playing !== el) playing.pause()
  playing = el
  subs.forEach((f) => f())
}
const useCurrent = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => playing,
  )

export function AudioCard({
  label,
  duration,
  peaks,
  fileId,
  blob,
}: {
  label: string
  duration: number
  peaks: number[]
  fileId?: string | null
  blob?: Blob | null
}) {
  const { url, missing } = useFileUrl(fileId, blob)
  const ref = useRef<HTMLAudioElement>(null)
  const current = useCurrent()
  const [on, setOn] = useState(false)
  const [at, setAt] = useState(0)
  const [bad, setBad] = useState(false)
  const active = on && current === ref.current
  useEffect(() => {
    const el = ref.current
    return () => {
      el?.pause()
      if (playing === el) playing = null
    }
  }, [])
  const toggle = async () => {
    const el = ref.current
    if (!el) return
    if (active) return el.pause()
    claimSound(el)
    try {
      await el.play()
    } catch {
      setBad(true)
    }
  }
  const text = missing ? 'Ficheiro em falta' : bad ? 'Não foi possível ouvir' : active ? 'Parar' : 'Ouvir gravação'
  return (
    <section className={css.card} aria-label={`Gravação. ${label}, ${clockLabel(duration)}`}>
      <div className={css.between} style={{ minHeight: 22 }}>
        <p className={css.eyebrow}>{label}</p>
        <b>{active ? clockLabel(at) : clockLabel(duration)}</b>
      </div>
      <div style={{ margin: '6px 0 5px' }}>
        <Wave peaks={peaks} played={active && duration ? at / duration : 0} />
      </div>
      <button
        type="button"
        className={css.between}
        style={{ width: '100%', fontWeight: 700 }}
        onClick={toggle}
        disabled={missing || !url}
      >
        <span className={css.round} style={{ background: 'var(--accao)', color: 'var(--accao-texto)' }}>
          <Icon name={active ? 'pausa' : 'tocar'} />
        </span>
        <span>{text}</span>
      </button>
      {url && (
        // A pessoa acabou de gravar a própria voz: não há legendas a oferecer além da nota.
        <audio
          ref={ref}
          src={url}
          preload="metadata"
          onPlay={() => setOn(true)}
          onPause={() => setOn(false)}
          onEnded={() => {
            setOn(false)
            setAt(0)
          }}
          onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        />
      )}
    </section>
  )
}

export function MediaView({ record, caption = true }: { record: RecordItem; caption?: boolean }) {
  const { url, missing } = useFileUrl(record.fileId)
  const label = recordLabel(record, useData().today)
  if (record.type === 'audio')
    return <AudioCard label={label} duration={record.duration} peaks={record.peaks} fileId={record.fileId} />
  if (record.type === 'nota')
    return (
      <article className={css.card}>
        <p className={css.eyebrow}>{label}</p>
        <p style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>{record.text || 'Sem texto.'}</p>
      </article>
    )
  if (record.type === 'valor')
    return (
      <article className={cx(css.card, css.sunCard)}>
        <p className={css.eyebrow}>{label}</p>
        <p className={css.big} style={{ margin: '10px 0 2px' }}>
          {record.value === null ? '—' : num(record.value)}
        </p>
        <p className={css.note}>{record.unit}</p>
      </article>
    )
  return (
    <figure className={css.card} style={{ padding: 10 }}>
      {missing || !url ? (
        <p className={css.text} style={{ padding: 24, textAlign: 'center' }}>
          Este ficheiro já não está neste dispositivo.
        </p>
      ) : record.type === 'foto' ? (
        <img src={url} alt={record.text || record.title} style={{ borderRadius: 20, width: '100%' }} />
      ) : (
        <video
          src={url}
          controls
          playsInline
          style={{ borderRadius: 20, width: '100%', background: '#000' }}
          onPlay={(e) => claimSound(e.currentTarget)}
        />
      )}
      {caption && (
        <figcaption style={{ padding: '10px 8px 4px' }}>
          <span className={css.eyebrow}>{label}</span>
          {record.text && <p>{record.text}</p>}
        </figcaption>
      )}
    </figure>
  )
}

// ————— Datas e horas com o texto da pessoa por cima do selector nativo —————
export function PickerBox({
  type,
  value,
  onChange,
  label,
  display,
  min,
  icon = 'relogio',
}: {
  type: 'date' | 'time'
  value: string
  onChange: (v: string) => void
  label: string
  display: string
  min?: string
  icon?: IconName
}) {
  return (
    <div className={css.box} style={{ cursor: 'pointer' }}>
      <span style={{ flex: 1, padding: '14px 15px', fontWeight: 700 }} aria-hidden="true">
        {display}
      </span>
      <Icon name={icon} />
      <input
        type={type}
        aria-label={label}
        value={value}
        min={min}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.()
          } catch {
            /* O selector abre sozinho em alguns navegadores. */
          }
        }}
        style={{ position: 'absolute', inset: 0, opacity: 0, height: '100%', cursor: 'pointer' }}
      />
    </div>
  )
}
export const dateText = (d: string, empty = 'Sem prazo') => (d ? longDay(d) : empty)
export const timeText = (t: string | null, empty = 'Sem hora') => (t ? hourLabel(t) : empty)

export function DateSheet({
  title,
  today,
  value,
  onPick,
  onClose,
  action = 'Guardar data',
}: {
  title: string
  today: Day
  value: Day
  onPick: (d: Day) => void
  onClose: () => void
  action?: string
}) {
  const [d, setD] = useState(value)
  const quick = [
    [addDays(today, 1), 'Amanhã'],
    [addDays(today, 2), 'Daqui a 2 dias'],
    [addDays(today, 7), 'Daqui a uma semana'],
  ] as const
  return (
    <Sheet title={title} onClose={onClose}>
      <div className={css.stack}>
        <div className={css.chips}>
          {quick.map(([v, t]) => (
            <button
              type="button"
              key={v}
              className={cx(css.chip, v === d && css.chipOn)}
              aria-pressed={v === d}
              onClick={() => setD(v)}
            >
              {t}
            </button>
          ))}
        </div>
        <PickerBox
          type="date"
          label="Data"
          min={addDays(today, 1)}
          value={d}
          display={dateText(d, 'Escolher data')}
          onChange={(v) => v && setD(v)}
        />
        <Button onClick={() => onPick(d)} disabled={!d || d <= today}>
          {action}
        </Button>
      </div>
    </Sheet>
  )
}

export function Section({ title, side, children }: { title: string; side?: ReactNode; children: ReactNode }) {
  return (
    <section className={css.stackS} style={{ marginTop: 18 }}>
      <div className={css.between}>
        <h2 className={css.h3}>{title}</h2>
        {side}
      </div>
      {children}
    </section>
  )
}
