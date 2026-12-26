import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useGoal } from '@/app/data'
import { Area, Button, css, Field, LinkButton, Row, Screen, Title } from '@/ui/kit'
import { CharacterPose } from '@/ui/brand'
import { pool } from '@/domain/planner'
import { saveEvidence, updateGoal } from '@/data/repo'
import { useToast } from '@/ui/toast'
import { AudioCapture } from '../registos/Capture'
import { KIND_POSE } from '../shared'
import { NotFound } from './Outros'

/** Primeiro momento da meta. É opcional e não conta como sessão. */
export default function PontoDePartida() {
  const { goalId } = useParams()
  const view = useGoal(goalId)
  const navigate = useNavigate()
  const { attempt, show } = useToast()
  const [mode, setMode] = useState<'escolher' | 'gravar' | 'escrever'>('escolher')
  const [text, setText] = useState('')
  const [page, setPage] = useState('')
  const [error, setError] = useState('')
  if (!view) return <NotFound />
  const { goal } = view
  const task = goal.kind === 'ingles' ? pool(goal).find((t) => t.key === 'en-apresenta')! : pool(goal)[0]!
  const reading = goal.kind === 'leitura'
  const spoken = goal.kind === 'ingles'
  const later = () => navigate('/hoje', { replace: true })
  const base = { id: `inicio-${goal.id}`, goalId: goal.id, taskKey: task.key, prompt: task.prompt }

  if (mode === 'gravar')
    return (
      <AudioCapture
        draftKey={`gravacao:inicio-${goal.id}`}
        hint={task.prompt}
        onBack={() => setMode('escolher')}
        onWrite={() => setMode('escrever')}
        onSkip={later}
        saveLabel="Guardar a primeira resposta"
        onSave={async (t, note) => {
          await saveEvidence({
            ...base,
            type: 'audio',
            title: 'Primeira resposta',
            text: note,
            file: t.blob,
            duration: t.duration,
            peaks: t.peaks,
          })
          show('Primeira resposta guardada neste dispositivo.')
          later()
        }}
      />
    )
  if (mode === 'escrever') {
    const save = async () => {
      if (reading ? !/^\d+$/.test(page) : !text.trim())
        return setError(reading ? 'Escreve o número da página.' : 'Escreve pelo menos uma palavra.')
      const ok = await attempt(async () => {
        if (reading) await updateGoal(goal.id, { book: text.trim() })
        return saveEvidence(
          reading
            ? { ...base, type: 'valor', title: text.trim() || 'O meu livro', value: Number(page), unit: 'página' }
            : { ...base, type: 'nota', title: 'Primeiro registo', text: text.trim() },
        )
      }, 'Primeiro registo guardado neste dispositivo.')
      if (ok) later()
    }
    return (
      <Screen
        top="Ponto de partida"
        back={() => setMode('escolher')}
        footer={<Button onClick={() => void save()}>Guardar o primeiro registo</Button>}
      >
        <Title>{reading ? 'Onde estás agora?' : 'Escreve como estás hoje.'}</Title>
        <div className={css.stack} style={{ marginTop: 16 }}>
          {reading ? (
            <>
              <Field
                label="Que livro estás a ler?"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={80}
              />
              <Field
                label="Página actual"
                inputMode="numeric"
                value={page}
                onChange={(e) => {
                  setPage(e.target.value)
                  setError('')
                }}
                error={error}
              />
            </>
          ) : (
            <Area
              label={spoken ? 'A resposta que gostarias de dizer' : 'O que já consegues, e o que ainda não?'}
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                setError('')
              }}
              rows={8}
              error={error}
            />
          )}
        </div>
      </Screen>
    )
  }
  return (
    <Screen
      top="Ponto de partida"
      back="/hoje"
      center
      footer={
        <>
          <Button look="sun" onClick={() => setMode(spoken ? 'gravar' : 'escrever')}>
            {spoken ? 'Gravar a minha resposta' : reading ? 'Marcar a minha página' : 'Escrever o primeiro registo'}
          </Button>
          <LinkButton onClick={later}>Deixar para depois</LinkButton>
        </>
      }
    >
      <div style={{ margin: '14px 0 18px' }}>
        <CharacterPose pose={KIND_POSE[goal.kind]} size={205} />
      </div>
      <Title>{spoken ? 'Como responderias hoje?' : reading ? 'Em que página estás?' : 'Como é que está hoje?'}</Title>
      <p className={css.text} style={{ margin: '14px 0 20px' }}>
        {spoken
          ? 'Apresenta-te em inglês. Daqui a umas semanas vais poder ouvir esta primeira resposta.'
          : 'Guarda um primeiro momento. Daqui a umas semanas vais poder ver o que mudou.'}
      </p>
      {spoken && <Row icon="lapis" title="Prefiro escrever" onClick={() => setMode('escrever')} />}
      {!spoken && !reading && <Row icon="microfone" title="Prefiro gravar" onClick={() => setMode('gravar')} />}
    </Screen>
  )
}
