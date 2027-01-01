import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useData, type Data } from '@/app/data'
import { isRemote } from '@/cloud/state'
import { currentAccount } from '@/data/db'
import { deleteNote, dropDraft, finishNote, readDraft, saveDraft, saveProfile, uid } from '@/data/repo'
import { hourIn } from '@/domain/calendar'
import { CharacterPose } from '@/ui/brand'
import { BigFace } from '@/ui/face'
import { Icon } from '@/ui/icons'
import { Button, Chips, ConfirmDialog, css, cx, LinkButton, Row, Screen, Sheet, Title } from '@/ui/kit'
import { useToast } from '@/ui/toast'
import { runCalls, type Card } from './accoes'
import { buildContext, leftUndone, openTasks, taskWhen } from './contexto'
import { ask, AssistantError, TROUBLE } from './servidor'
import { Texto } from './Texto'
import { chooseVoice, chosenVoice, hush, listen, plain, say, VOICES, wakeVoice, type Ears } from './voz'
import s from './assistente.module.css'

interface Message {
  id: string
  from: 'eu' | 'yet'
  text: string
  cards?: Card[]
  /** Falhou: pode repetir-se, e não segue para o modelo como resposta. */
  failed?: boolean
}
const KEY = 'conversa'
const KEEP = 60

export function Assistente() {
  const { profile } = useData()
  if (!isRemote())
    return (
      <Intro
        text="Conversa comigo por texto ou por voz. Para te reconhecer e lembrar do que combinamos, preciso que entres numa conta."
        footer={
          <>
            <Button to="/conta/nova">Criar conta</Button>
            <LinkButton to="/entrar">Já tenho conta</LinkButton>
          </>
        }
      />
    )
  return profile.assistant ? <Conversa key={currentAccount()} /> : <Ligar />
}

function Intro({ text, footer, children }: { text: string; footer: React.ReactNode; children?: React.ReactNode }) {
  const navigate = useNavigate()
  return (
    <Screen
      top="Falar com o Yet."
      footer={footer}
      action={{ icon: 'mais', label: 'Juntar registo ou meta', onClick: () => navigate('/criar') }}
    >
      <div className={cx(css.body, css.center)} style={{ gap: 16, paddingTop: 10 }}>
        <CharacterPose pose="falar" size={220} className={css.talk} />
        <Title>A tua segunda pessoa.</Title>
        <p className={css.text}>{text}</p>
        {children}
      </div>
    </Screen>
  )
}

function Ligar() {
  const { attempt } = useToast()
  return (
    <Intro
      text="Diz-me o que precisas e eu trato: metas, tarefas, lembretes, notas e mensagens."
      footer={
        <>
          <Button onClick={() => void attempt(() => saveProfile({ assistant: true }))}>Começar a conversar</Button>
          <LinkButton to="/hoje">Agora não</LinkButton>
        </>
      }
    >
      <p className={s.fine}>
        Para te responder, o que me escreves ou dizes e um resumo das tuas metas e tarefas seguem para serviços de
        inteligência artificial (OpenRouter, NVIDIA, Inworld e HeyGen), que podem guardar as conversas. Não me contes
        palavras-passe nem segredos. Podes desligar quando quiseres.
      </p>
    </Intro>
  )
}

const IDEAS = ['O que tenho para hoje?', 'Lembra-me amanhã às 9h de…', 'Quero criar uma meta', 'Vamos praticar inglês']

/** Primeira frase do dia, feita neste dispositivo: não gasta pedidos nem inventa nada. */
function hello(d: Data) {
  const { tasks, goals } = leftUndone(d)
  const name = d.profile.name ? `, ${d.profile.name}` : ''
  const things = [
    tasks.length && (tasks.length === 1 ? `«${tasks[0]!.text}»` : `${tasks.length} tarefas`),
    goals.length && (goals.length === 1 ? `a prática de «${goals[0]!.goal.title}»` : `${goals.length} metas à espera`),
  ].filter(Boolean)
  return things.length
    ? `Olá${name}. Ainda tens ${things.join(' e ')}. Pegamos num passo pequeno?`
    : `Olá${name}. Está tudo em dia. O que te apetece fazer?`
}

function Conversa() {
  const d = useData()
  const navigate = useNavigate()
  const { attempt } = useToast()
  const [list, setList] = useState<Message[] | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [sheet, setSheet] = useState<'tarefas' | 'memoria' | null>(null)
  const [wipe, setWipe] = useState(false)
  const [voice, setVoice] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  // A voz e as respostas demoradas precisam sempre dos dados mais recentes.
  const latest = useRef({ d, list, busy })
  latest.current = { d, list, busy }
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => void (alive.current = false)
  }, [])

  useEffect(() => void readDraft<Message[]>(KEY).then((x) => setList(x ?? [])), [])
  useEffect(() => {
    // Com chavetas: o Chrome novo devolve uma promessa, que o React tomaria por limpeza.
    void end.current?.scrollIntoView?.({ block: 'end' })
  }, [list, busy])

  const put = useCallback((next: Message[]) => {
    const kept = next.slice(-KEEP)
    latest.current.list = kept
    void saveDraft(KEY, kept).catch(() => {})
    if (alive.current) setList(kept)
  }, [])

  /** Envia, executa o que for pedido e devolve a frase a ler em voz alta. */
  const send = useCallback(
    async (raw: string, spoken = false, other = ''): Promise<string> => {
      const said = raw.trim()
      if (!said || latest.current.busy || !latest.current.list) return ''
      const before = latest.current.list.filter((m) => !m.failed)
      put([...before, { id: uid(), from: 'eu', text: said }])
      latest.current.busy = true
      setBusy(true)
      try {
        const now = latest.current.d
        const did = before.flatMap((m) => m.cards?.map((c) => `${c.title}: ${c.sub}`.slice(0, 160)) ?? [])
        const ctx = buildContext(now, hourIn(now.profile.tz), did)
        const r = await ask(
          latest.current.list.slice(-14).map((m) => ({
            role: m.from === 'eu' ? 'user' : 'assistant',
            content: m.text,
          })),
          // A transcrição engana-se: mais vale perguntar do que agir sobre uma frase sem sentido.
          spoken
            ? `A última mensagem foi ditada e pode ter erros de transcrição.${other ? ` Outra leitura da mesma frase: «${other.slice(0, 600)}». Usa a que fizer mais sentido.` : ''} Se nenhuma fizer sentido, pergunta antes de agir.\n${ctx.text}`
            : ctx.text,
        )
        const { cards, problems } = await runCalls(r.accoes, { d: latest.current.d, ctx })
        // Se nada do que pediu aconteceu, a explicação substitui a frase optimista do modelo.
        const failed = problems.length > 0 && !cards.length
        const reply =
          [failed ? '' : r.texto || (cards.length ? 'Feito.' : ''), ...problems].filter(Boolean).join(' ') ||
          TROUBLE.modelo
        put([...latest.current.list, { id: uid(), from: 'yet', text: reply, ...(cards.length && { cards }) }])
        // Em voz alta, os cartões não se vêem: diz o que ficou feito.
        return r.texto || problems.length || !cards.length
          ? reply
          : `Feito. ${cards.map((c) => (c.href ? 'A mensagem está pronta a enviar' : `${c.title}. ${c.sub}`)).join('. ')}.`
      } catch (e) {
        if (!(e instanceof AssistantError)) console.error(e)
        const reply = e instanceof AssistantError ? e.message : TROUBLE.modelo
        put([...latest.current.list!, { id: uid(), from: 'yet', text: reply, failed: true }])
        return reply
      } finally {
        latest.current.busy = false
        if (alive.current) setBusy(false)
      }
    },
    [put],
  )
  const submit = () => {
    if (!text.trim() || busy) return
    setText('')
    void send(text)
  }
  const retry = () => {
    const last = list?.findLast((m) => m.from === 'eu')
    if (!last || !list) return
    put(list.slice(0, list.indexOf(last)))
    void send(last.text)
  }

  const tasks = openTasks(d.notes)
  const memories = d.notes.filter((n) => n.kind === 'memoria')
  if (!list) return null
  return (
    <Screen
      top="Falar com o Yet."
      className={s.page}
      action={{ icon: 'mais', label: 'Juntar registo ou meta', onClick: () => navigate('/criar') }}
    >
      <h1 className="so-leitor">Falar com o Yet.</h1>
      <div className={s.tools}>
        <button type="button" onClick={() => setSheet('tarefas')}>
          <Icon name="certo" size={18} />
          Por fazer{tasks.length ? ` (${tasks.length})` : ''}
        </button>
        <button type="button" onClick={() => setSheet('memoria')}>
          <Icon name="estrela" size={18} />O que sei de ti
        </button>
      </div>
      <div className={s.talk} role="log" aria-label="Conversa" aria-live="polite">
        {!list.length && (
          <>
            <Bubble m={{ id: 'ola', from: 'yet', text: hello(d) }} />
            <div className={s.ideas}>
              {IDEAS.map((x) => (
                <button
                  key={x}
                  type="button"
                  onClick={() => (x.endsWith('…') ? setText(x.slice(0, -1)) : void send(x))}
                >
                  {x}
                </button>
              ))}
            </div>
          </>
        )}
        {list.map((m) => (
          <Bubble key={m.id} m={m} onRetry={m.failed && m === list.at(-1) && !busy ? retry : undefined} />
        ))}
        {busy && (
          <p className={cx(s.bubble, s.dots)} role="status">
            <span className="so-leitor">O Yet. está a pensar</span>
            <i />
            <i />
            <i />
          </p>
        )}
      </div>
      <div ref={end} className={s.end} />
      <form
        className={s.composer}
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className={cx(css.box, s.box)}>
          <textarea
            rows={1}
            aria-label="Mensagem"
            placeholder="Escreve ao Yet."
            value={text}
            maxLength={2000}
            enterKeyHint="send"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
              e.preventDefault()
              submit()
            }}
          />
        </div>
        {text.trim() ? (
          <button type="submit" className={s.go} aria-label="Enviar" disabled={busy}>
            <Icon name="cima" />
          </button>
        ) : (
          <button
            type="button"
            className={s.go}
            aria-label="Conversar por voz"
            onClick={() => {
              wakeVoice()
              setVoice(true)
            }}
          >
            <Icon name="microfone" />
          </button>
        )}
      </form>
      {voice && <Voz send={send} onClose={() => setVoice(false)} />}
      {sheet === 'tarefas' && (
        <Sheet title="Por fazer." onClose={() => setSheet(null)}>
          <div className={css.stackS}>
            {!tasks.length && <p className={css.text}>Nada pendente. Diz-me o que não queres esquecer.</p>}
            {tasks.map((n) => (
              <Row
                key={n.id}
                icon={n.hour ? 'sino' : 'alvo'}
                title={n.text}
                sub={taskWhen(n, d.today) || 'Sem data'}
                end={
                  <button
                    type="button"
                    className={s.check}
                    aria-label={`Marcar como feito: ${n.text}`}
                    onClick={() => void attempt(() => finishNote(n.id, true), 'Feito.')}
                  >
                    <Icon name="certo" size={18} />
                  </button>
                }
              />
            ))}
          </div>
        </Sheet>
      )}
      {sheet === 'memoria' && (
        <Sheet title="O que sei de ti." onClose={() => setSheet(null)}>
          <div className={css.stackS}>
            {!memories.length && (
              <p className={css.text}>Ainda nada. Quando me contares algo importante, guardo-o aqui.</p>
            )}
            {memories.map((n) => (
              <Row
                key={n.id}
                icon="estrela"
                title={n.text}
                end={
                  <button
                    type="button"
                    className={s.check}
                    aria-label={`Esquecer: ${n.text}`}
                    onClick={() => void attempt(() => deleteNote(n.id), 'Esquecido.')}
                  >
                    <Icon name="lixo" size={18} />
                  </button>
                }
              />
            ))}
            {list.length > 0 && <LinkButton onClick={() => setWipe(true)}>Apagar esta conversa</LinkButton>}
          </div>
        </Sheet>
      )}
      {wipe && (
        <ConfirmDialog
          title="Apagar a conversa?"
          text="As mensagens saem deste dispositivo. As metas, tarefas e memórias ficam."
          yes="Apagar conversa"
          danger
          onNo={() => setWipe(false)}
          onYes={() => {
            setWipe(false)
            setSheet(null)
            void attempt(async () => {
              await dropDraft(KEY)
              setList([])
            }, 'Conversa apagada.')
          }}
        />
      )}
    </Screen>
  )
}

function Bubble({ m, onRetry }: { m: Message; onRetry?: () => void }) {
  return (
    <div className={cx(s.turn, m.from === 'eu' && s.mine)}>
      <div className={s.bubble}>
        <span className="so-leitor">{m.from === 'eu' ? 'Tu: ' : 'Yet.: '}</span>
        {m.from === 'eu' ? m.text : <Texto text={m.text} />}
      </div>
      {m.cards?.map((c, i) =>
        c.href ? (
          <a key={i} className={cx(css.row, s.card)} href={c.href} target="_blank" rel="noreferrer">
            <span className={cx(css.dot, css.dotOn)}>
              <Icon name="seta" />
            </span>
            <span>
              <b>{c.title}</b>
              <small className={s.draft}>{c.sub}</small>
            </span>
            <Icon name="abrir" />
          </a>
        ) : (
          <Row
            key={i}
            className={s.card}
            icon={c.icon}
            title={c.title}
            sub={c.sub}
            to={c.to}
            end={c.to ? 'abrir' : null}
          />
        ),
      )}
      {onRetry && <LinkButton onClick={onRetry}>Tentar outra vez</LinkButton>}
    </div>
  )
}

type Phase = 'ligar' | 'ouvir' | 'pensar' | 'falar' | 'parado'
const PHASE: Record<Phase, string> = {
  ligar: 'A ligar… Podes ir falando.',
  ouvir: 'Estou a ouvir.',
  pensar: 'Deixa-me pensar…',
  falar: 'Toca no rosto para me interromper.',
  parado: 'A conversa parou.',
}
/** Conversa por voz: ouve, trata e responde em voz alta, até a pessoa terminar. */
function Voz({
  send,
  onClose,
}: {
  send: (t: string, spoken: boolean, other?: string) => Promise<string>
  onClose: () => void
}) {
  const box = useRef<HTMLDialogElement>(null)
  const face = useRef<HTMLButtonElement>(null)
  const ears = useRef<Ears | null>(null)
  const [phase, setPhase] = useState<Phase>('ligar')
  const [words, setWords] = useState('')
  const [round, setRound] = useState(0)
  const [picking, setPicking] = useState(() => !chosenVoice())
  useEffect(() => {
    const el = box.current
    if (el && !el.open) el.showModal()
    return () => el?.close()
  }, [picking])
  useEffect(() => {
    if (picking) return
    let over = false
    const pulse = (n: number, k: number) => face.current?.style.setProperty('--nivel', String(1 + n * k))
    const hear = () => {
      if (over) return
      setPhase('ouvir')
      ears.current?.mute(false)
    }
    const answer = async (t: string, other?: string) => {
      ears.current?.mute(true)
      setWords(t)
      setPhase('pensar')
      const reply = await send(t, true, other)
      if (over) return
      setWords(plain(reply))
      setPhase('falar')
      await say(reply, (n) => pulse(n, 0.09))
      if (over) return
      setWords('')
      hear()
    }
    void listen({
      ready: () => (ears.current ? hear() : setPhase('ouvir')),
      text: setWords,
      turn: (t, other) => void answer(t, other),
      level: (n) => pulse(n, 0.16),
      trouble: (t) => {
        if (over) return
        setWords(TROUBLE[t])
        setPhase('parado')
      },
    })
      .then((e) => {
        if (over) return e.close()
        ears.current = e
        // A ligação pode ter ficado pronta antes de aqui chegarmos.
        setPhase((p) => {
          if (p === 'ouvir') e.mute(false)
          return p
        })
      })
      .catch((e: unknown) => {
        if (over) return
        setWords(e instanceof AssistantError ? e.message : TROUBLE.microfone)
        setPhase('parado')
      })
    return () => {
      over = true
      ears.current?.close()
      ears.current = null
      hush()
    }
  }, [send, round, picking])
  if (picking) return <Escolher box={box} onClose={onClose} onDone={() => setPicking(false)} />
  return (
    <dialog
      ref={box}
      className={cx(s.voice, css.sol)}
      aria-label="Conversa por voz"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <p className={s.phase} role="status">
        {PHASE[phase]}
      </p>
      <button
        ref={face}
        type="button"
        className={cx(s.face, phase === 'pensar' && s.thinking, phase === 'falar' && css.talk)}
        aria-label={phase === 'falar' ? 'Interromper o Yet.' : 'Yet.'}
        disabled={phase !== 'falar'}
        onClick={hush}
      >
        <BigFace mood={phase === 'falar' ? 5 : phase === 'ouvir' ? 4 : 3} size={170} />
      </button>
      <p className={s.words}>{words}</p>
      <div className={css.stackS}>
        {phase === 'parado' && (
          <Button
            icon="microfone"
            onClick={() => {
              setWords('')
              setPhase('ligar')
              setRound((n) => n + 1)
            }}
          >
            Tentar outra vez
          </Button>
        )}
        <Button look="black" icon="fechar" onClick={onClose}>
          Terminar
        </Button>
        <LinkButton
          onClick={() => {
            setWords('')
            setPhase('ligar')
            setPicking(true)
          }}
        >
          Mudar a voz
        </LinkButton>
      </div>
    </dialog>
  )
}

/** A voz escolhe-se uma vez. É aqui que a pessoa fica a saber para onde vai o texto das respostas. */
function Escolher({
  box,
  onClose,
  onDone,
}: {
  box: React.RefObject<HTMLDialogElement | null>
  onClose: () => void
  onDone: () => void
}) {
  const [voice, setVoice] = useState(() => chosenVoice() ?? 'nadine')
  return (
    <dialog
      ref={box}
      className={cx(s.voice, css.sol)}
      aria-label="Escolher a voz"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <h2 className={s.phase}>Com que voz falo contigo?</h2>
      <div className={cx(s.face, s.middle)}>
        <BigFace mood={4} size={150} />
      </div>
      <div className={s.pick}>
        <Chips label="Voz" value={voice} onChange={setVoice} options={VOICES} />
        <p className={s.fine}>
          As vozes com nome são feitas pela HeyGen, que recebe o texto das respostas. Com a voz do telemóvel, esse texto
          não segue para lá.
        </p>
      </div>
      <div className={css.stackS}>
        <Button
          icon="microfone"
          onClick={() => {
            wakeVoice()
            chooseVoice(voice)
            onDone()
          }}
        >
          Começar a falar
        </Button>
        <LinkButton onClick={onClose}>Agora não</LinkButton>
      </div>
    </dialog>
  )
}
