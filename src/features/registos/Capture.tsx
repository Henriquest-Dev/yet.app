import { settled } from '@/data/settled'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, Chips, css, Field, LinkButton, Row, Screen, Title, ConfirmDialog } from '@/ui/kit'
import { Wave } from '@/ui/charts'
import { LineFace } from '@/ui/brand'
import { forgetTake, inspectAudio, recoverTake, useRecorder, type Take } from '@/platform/recorder'
import { clockLabel } from '@/domain/timer'
import { shortDay } from '@/domain/calendar'
import { useData } from '@/app/data'
import { useToast } from '@/ui/toast'
import { checkFile, explain } from '@/data/repo'
import { download } from '@/data/backup'
import { AudioCard } from '../shared'

interface Props {
  /** Identifica o rascunho desta gravação. */
  draftKey: string
  hint?: string
  onBack: () => void
  /** Alternativa escrita, sempre disponível. */
  onWrite: () => void
  onSkip?: () => void
  saveLabel: string
  extra?: ReactNode
  /** Guarda e devolve verdadeiro apenas se a escrita aconteceu. */
  onSave: (take: Take, note: string) => Promise<void>
}

/** Gravar, ouvir, repetir e confirmar. O mesmo fluxo serve o primeiro registo, a sessão e Criar. */
export function AudioCapture({ draftKey, hint, onBack, onWrite, onSkip, saveLabel, extra, onSave }: Props) {
  const rec = useRecorder(draftKey)
  const [take, setTake] = useState<Take | null>(null)
  const [recovered, setRecovered] = useState(false)
  const [discard, setDiscard] = useState(false)
  const { show } = useToast()
  const asked = useRef(false)

  const begin = () => {
    setRecovered(false)
    void rec.start((t) => (t ? setTake(t) : onBack()))
  }
  const beginRef = useRef(begin)
  beginRef.current = begin
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    // Quem chega aqui acabou de tocar em «Gravar»: esse é o gesto explícito.
    void recoverTake(draftKey).then((t) => {
      if (t?.blob?.size) {
        setTake(t)
        setRecovered(true)
      } else beginRef.current()
    })
  }, [draftKey])

  if (take)
    return (
      <ReviewTake
        take={take}
        recovered={recovered}
        saveLabel={saveLabel}
        extra={extra}
        onBack={onBack}
        onAgain={() => {
          setTake(null)
          void forgetTake(draftKey).then(begin)
        }}
        onSave={async (note) => {
          await onSave(take, note)
          await forgetTake(draftKey)
        }}
      />
    )
  if (rec.status === 'recusado' || rec.status === 'indisponivel')
    return (
      <MicDenied
        unavailable={rec.status === 'indisponivel'}
        onBack={onBack}
        onWrite={onWrite}
        onSkip={onSkip}
        onRetry={begin}
        onFile={(t) => setTake(t)}
        onError={show}
      />
    )

  const recording = rec.status === 'gravar'
  return (
    <Screen
      tone="sol"
      top="Gravação"
      center
      back={() => (recording ? setDiscard(true) : onBack())}
      action={{ icon: 'fechar', label: 'Fechar gravação', onClick: () => (recording ? setDiscard(true) : onBack()) }}
      footer={
        <>
          <Button onClick={() => rec.stop()} disabled={!recording} look="black">
            Parar e ouvir
          </Button>
          <LinkButton onClick={() => (recording ? setDiscard(true) : onBack())}>Descartar gravação</LinkButton>
        </>
      }
    >
      <p className={css.eyebrow} style={{ marginTop: 50 }} role="status">
        {recording ? 'Microfone activo' : 'À espera do microfone'}
      </p>
      <p className={css.big} style={{ marginTop: 8 }} role="timer">
        {clockLabel(rec.seconds)}
      </p>
      <div style={{ margin: '28px 0 34px', width: '100%' }}>
        <Wave
          peaks={
            rec.level.length
              ? [...Array.from({ length: Math.max(0, 38 - rec.level.length) }, () => 0), ...rec.level]
              : []
          }
        />
      </div>
      <Title className={css.h2}>Fala ao teu ritmo.</Title>
      <p className={css.text} style={{ marginTop: 8 }}>
        {recording ? 'Podes ouvir e repetir antes de guardar.' : 'O navegador vai pedir-te autorização.'}
      </p>
      {hint && (
        <p className={css.h3} style={{ marginTop: 26, maxWidth: 300 }}>
          {hint}
        </p>
      )}
      {discard && (
        <ConfirmDialog
          title="Descartar gravação?"
          text="Esta gravação ainda não foi guardada."
          yes="Descartar"
          no="Continuar a gravar"
          danger
          onNo={() => setDiscard(false)}
          onYes={() => rec.stop(false)}
        />
      )}
    </Screen>
  )
}

function ReviewTake({
  take,
  recovered,
  saveLabel,
  extra,
  onAgain,
  onSave,
  onBack,
}: {
  take: Take
  recovered: boolean
  saveLabel: string
  extra?: ReactNode
  onAgain: () => void
  onSave: (note: string) => Promise<void>
  onBack: () => void
}) {
  const { today } = useData()
  const { show } = useToast()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const save = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await onSave(note)
      await settled()
    } catch (e) {
      setError(explain(e))
      show(explain(e))
      setBusy(false)
    }
  }
  return (
    <Screen
      top="Rever resposta"
      back={onBack}
      footer={
        <>
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? 'A guardar…' : saveLabel}
          </Button>
          <LinkButton onClick={onAgain}>Gravar outra vez</LinkButton>
        </>
      }
    >
      <Title>Queres guardar esta versão?</Title>
      {recovered && (
        <p className={css.text} style={{ marginTop: 12 }}>
          Recuperámos a gravação que ficou a meio.
        </p>
      )}
      <div className={css.stack} style={{ marginTop: 16 }}>
        <AudioCard label={`Hoje • ${shortDay(today)}`} duration={take.duration} peaks={take.peaks} blob={take.blob} />
        <Field
          label="Nota pessoal"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="O que reparaste nesta resposta?"
          hint="Só tu podes ver este registo."
          maxLength={500}
        />
        {extra}
        {error && (
          <div className={css.stackS}>
            <p role="alert" className={css.error}>
              {error}
            </p>
            <Row
              icon="seta"
              title="Descarregar a gravação"
              sub="Guarda-a fora do Yet. antes de saíres."
              onClick={() => download(take.blob, 'yet-gravacao.' + (take.blob.type.includes('mp4') ? 'm4a' : 'webm'))}
            />
          </div>
        )}
      </div>
    </Screen>
  )
}

function MicDenied({
  unavailable,
  onBack,
  onWrite,
  onSkip,
  onRetry,
  onFile,
  onError,
}: {
  unavailable: boolean
  onBack: () => void
  onWrite: () => void
  onSkip?: () => void
  onRetry: () => void
  onFile: (t: Take) => void
  onError: (s: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <Screen
      top="Microfone"
      back={onBack}
      footer={
        <>
          <Button onClick={onRetry}>Tentar novamente</Button>
          {onSkip && <LinkButton onClick={onSkip}>Continuar sem gravação</LinkButton>}
        </>
      }
    >
      <Title>Não conseguimos ouvir-te.</Title>
      <p className={css.text} style={{ marginTop: 14 }}>
        {unavailable
          ? 'Este navegador ou dispositivo não tem um microfone disponível para gravar aqui.'
          : 'Para gravar, permite o acesso ao microfone nas definições do navegador.'}
      </p>
      <div className={css.stackS} style={{ marginTop: 16 }}>
        <div className={css.sunCard + ' ' + css.card} style={{ height: 169, display: 'grid', placeItems: 'center' }}>
          <LineFace mood={3} size={144} />
        </div>
        <Row icon="lapis" title="Escrever em vez de gravar" sub="A sessão também conta." onClick={onWrite} />
        <Row
          icon="mais"
          title="Importar um áudio"
          sub="Escolhe um ficheiro já gravado."
          onClick={() => input.current?.click()}
        />
        <input
          ref={input}
          type="file"
          accept="audio/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              checkFile('audio', f)
            } catch (err) {
              return onError(explain(err))
            }
            void inspectAudio(f).then((i) => onFile({ blob: f, ...i }))
          }}
        />
      </div>
    </Screen>
  )
}

export function KindChips({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Chips
      label="Tipo de registo"
      value={value}
      onChange={onChange}
      options={
        [
          ['nota', 'Nota'],
          ['valor', 'Valor'],
          ['foto', 'Foto'],
          ['video', 'Vídeo'],
        ] as const
      }
    />
  )
}
