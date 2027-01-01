import { useEffect, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { z } from 'zod'
import { cloudConfig } from '@/cloud/config'
import { NATIVE } from '@/platform/native'
import { BrandLogo } from '@/ui/brand'
import { Button, ConfirmDialog, css, cx, Field, LinkButton, Password, Row, Screen, Title } from '@/ui/kit'
import { useData } from '@/app/data'
import { useToast } from '@/ui/toast'
import type { Opened } from '@/cloud/auth'
import { AAbrir, Acesso, Bem, Enviar, Forca, type Phase } from './Acesso'

const email = z.string().trim().min(1, 'Escreve o teu email.').pipe(z.email('Este email não parece completo.'))
const password = z.string().min(8, 'Usa pelo menos 8 caracteres.')
const demo = !!import.meta.env.VITE_DEMO
const ready = cloudConfig.ready || demo
const auth = () => import('@/cloud/auth')

/** Sem fornecedor configurado, diz a verdade e deixa a pessoa continuar neste dispositivo. */
function NoAccounts({ title }: { title: string }) {
  const { profile } = useData()
  return (
    <Screen
      top=""
      back="/"
      footer={
        <>
          <Button look="sun" to={profile.onboarded ? '/hoje' : '/inicio'}>
            Continuar neste dispositivo
          </Button>
          <LinkButton to="/restaurar">Restaurar uma cópia</LinkButton>
        </>
      }
    >
      <div style={{ marginBottom: 20 }}>
        <BrandLogo width={76} />
      </div>
      <Title>{title}</Title>
      <p className={css.text} style={{ margin: '14px 0 20px' }}>
        As contas ainda não estão ligadas nesta instalação do Yet. Podes usar tudo sem conta: as metas e os registos
        ficam guardados neste dispositivo.
      </p>
      <Row
        icon="cadeado"
        title="Já usavas o Yet. noutro lado?"
        sub="Exporta os dados lá e restaura a cópia aqui."
        to="/restaurar"
      />
    </Screen>
  )
}

/** Os campos já estão no lugar; enquanto o servidor não estiver ligado, a página diz isso mesmo. */
function Soon() {
  const { profile } = useData()
  if (ready) return null
  return (
    <div className={css.stackS}>
      <Row
        icon="relogio"
        title="As contas abrem em breve"
        sub="Continua neste dispositivo. Já podes usar tudo."
        to={profile.onboarded ? '/hoje' : '/inicio'}
      />
    </div>
  )
}

const isEmail = (v: string) => email.safeParse(v).success
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
/** Guarda a fase do pedido e conta os erros. No fim, deixa ver o «certo» antes de sair do ecrã. */
function usePhase() {
  const [phase, setPhase] = useState<Phase>('pronto')
  const [failures, setFailures] = useState(0)
  // O código das contas e a ligação ao servidor ficam prontos enquanto a pessoa escreve.
  useEffect(() => {
    if (!cloudConfig.ready) return
    void auth()
    const l = Object.assign(document.createElement('link'), {
      rel: 'preconnect',
      href: cloudConfig.url,
      crossOrigin: 'anonymous',
    })
    document.head.append(l)
    return () => l.remove()
  }, [])
  const fail = () => {
    setPhase('erro')
    setFailures((n) => n + 1)
  }
  const run = async (work: () => Promise<{ error?: string }>, done: () => void, refused: (e: string) => void) => {
    setPhase('espera')
    const r = await work().catch(() => ({ error: 'Não conseguimos completar o pedido. Tenta outra vez.' }))
    if (r.error) {
      fail()
      return refused(r.error)
    }
    setPhase('certo')
    await pause(520)
    done()
  }
  return { phase, failures, fail, run, calm: () => setPhase((p) => (p === 'erro' ? 'pronto' : p)) }
}

export function Entrar() {
  const navigate = useNavigate()
  const { show } = useToast()
  const { phase, failures, fail, run, calm } = usePhase()
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(z.object({ email, password: z.string().min(1, 'Escreve a tua palavra-passe.') })),
    defaultValues: { email: '', password: '' },
  })
  const typed = useWatch({ control, name: 'email' })
  const submit = handleSubmit(
    (v) =>
      run(
        async () => (await auth()).signIn(v.email, v.password),
        () => navigate('/conta/importar', { replace: true }),
        (e) => setError('password', { message: e }, { shouldFocus: true }),
      ),
    fail,
  )
  return (
    <Acesso title="Olá de novo!" phase={phase} failures={failures} onSubmit={submit}>
      <Soon />
      <div className={css.stack} onInput={calm}>
        <Field
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="O teu email"
          error={errors.email?.message}
          end={<Bem on={isEmail(typed)} />}
          {...register('email')}
        />
        <Password
          label="Palavra-passe"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
      </div>
      <Enviar phase={phase} waiting={phase === 'certo' ? 'Que bom ver-te' : 'A entrar…'}>
        Entrar
      </Enviar>
      {(cloudConfig.google || demo) && !NATIVE && (
        <Button
          look="black"
          icon={null}
          onClick={() =>
            void auth()
              .then((a) => a.signInGoogle())
              .then((r) => r.error && show(r.error))
          }
        >
          Continuar com Google
        </Button>
      )}
      <div style={{ display: 'grid', gap: 2 }}>
        <LinkButton to="/recuperar">Esqueci-me da palavra-passe</LinkButton>
        <LinkButton to="/conta/nova">Criar conta</LinkButton>
      </div>
    </Acesso>
  )
}

export function NovaConta() {
  const navigate = useNavigate()
  const { profile } = useData()
  // Quem acabou de criar o plano ainda não tem conta: aqui fecha-se o começo.
  const plan = profile.onboarded
  const { phase, failures, fail, run, calm } = usePhase()
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(z.object({ name: z.string().trim().min(1, 'Como te chamamos?').max(60), email, password })),
    defaultValues: { name: profile.name, email: '', password: '' },
  })
  const [name, typed, secret] = useWatch({ control, name: ['name', 'email', 'password'] })
  const submit = handleSubmit(
    (v) =>
      run(
        async () => (await auth()).signUp(v.name, v.email, v.password),
        () => navigate('/conta/importar', { replace: true }),
        (e) => setError(/palavra-passe/.test(e) ? 'password' : 'email', { message: e }, { shouldFocus: true }),
      ),
    fail,
  )
  return (
    <Acesso
      title="Cria a tua conta."
      text={plan && ready ? 'O teu plano está pronto. Com a conta, segue contigo para qualquer telemóvel.' : undefined}
      back={plan ? false : '/entrar'}
      phase={phase}
      failures={failures}
      onSubmit={submit}
    >
      <Soon />
      <div className={css.stack} onInput={calm}>
        <Field
          label="Nome"
          autoComplete="given-name"
          error={errors.name?.message}
          end={<Bem on={!!name.trim()} />}
          {...register('name')}
        />
        <Field
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.email?.message}
          end={<Bem on={isEmail(typed)} />}
          {...register('email')}
        />
        <Password
          label="Palavra-passe"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <Forca value={secret} />
      </div>
      <Enviar phase={phase} waiting={phase === 'certo' ? 'Conta criada' : 'A criar…'}>
        Criar conta
      </Enviar>
      <div style={{ display: 'grid', gap: 2 }}>
        <p className={cx(css.note, css.center)}>
          Ao continuar, aceitas os <Link to="/perfil/termos">termos e a política de privacidade</Link>.
        </p>
        <LinkButton to="/entrar">Já tenho conta</LinkButton>
      </div>
    </Acesso>
  )
}

export function Recuperar() {
  const [params] = useSearchParams()
  if (!ready) return <NoAccounts title="Recuperar o acesso." />
  const step = params.get('passo')
  return step === 'enviado' ? (
    <SentStep email={params.get('email') ?? ''} />
  ) : step === 'nova' ? (
    <NewPassword />
  ) : (
    <EmailStep />
  )
}
function EmailStep() {
  const navigate = useNavigate()
  const { phase, failures, fail, run, calm } = usePhase()
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm({ resolver: zodResolver(z.object({ email })), defaultValues: { email: '' } })
  const typed = useWatch({ control, name: 'email' })
  const submit = handleSubmit(
    (v) =>
      run(
        async () => (await auth()).requestReset(v.email),
        () => navigate(`/recuperar?${new URLSearchParams({ passo: 'enviado', email: v.email })}`),
        (e) => setError('email', { message: e }, { shouldFocus: true }),
      ),
    fail,
  )
  return (
    <Acesso
      title="Esqueceste-te da palavra-passe?"
      text="Acontece. Enviamos-te um email com uma ligação para escolheres outra."
      back="/entrar"
      phase={phase}
      failures={failures}
      onSubmit={submit}
    >
      <div onInput={calm}>
        <Field
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.email?.message}
          end={<Bem on={isEmail(typed)} />}
          {...register('email')}
        />
      </div>
      <Enviar phase={phase} waiting={phase === 'certo' ? 'Enviado' : 'A enviar…'}>
        Enviar email
      </Enviar>
      <LinkButton to="/entrar">Voltar a entrar</LinkButton>
    </Acesso>
  )
}

const WAIT = 60
/** O email traz uma ligação, e é ela que abre a página da nova palavra-passe. Não há códigos para copiar. */
function SentStep({ email: to }: { email: string }) {
  const { show } = useToast()
  const [wait, setWait] = useState(WAIT)
  useEffect(() => {
    if (!wait) return
    const t = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])
  const resend = async () => {
    const r = await (await auth()).requestReset(to)
    if (r.error) return show(r.error)
    setWait(WAIT)
    show('Enviámos outro email.')
  }
  return (
    <Acesso
      title="Vê o teu email."
      text={`Se existir uma conta com ${to}, chega já uma mensagem. Toca na ligação que lá vem e escolhe a nova palavra-passe.`}
      back="/recuperar"
      steady
      footer={
        <>
          <Button to="/entrar">Voltar a entrar</Button>
          <LinkButton onClick={() => void resend()} disabled={wait > 0}>
            {wait ? `Enviar outra vez em ${wait} s` : 'Enviar outra vez'}
          </LinkButton>
          <LinkButton to="/recuperar">Usar outro email</LinkButton>
        </>
      }
    >
      <p className={css.note}>Não chegou? Procura também na pasta de spam.</p>
    </Acesso>
  )
}
function NewPassword() {
  const navigate = useNavigate()
  const { phase, failures, fail, run, calm } = usePhase()
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(
      z
        .object({ password, again: z.string() })
        .refine((v) => v.password === v.again, { path: ['again'], message: 'As duas palavras-passe não são iguais.' }),
    ),
    defaultValues: { password: '', again: '' },
  })
  const secret = useWatch({ control, name: 'password' })
  const submit = handleSubmit(
    (v) =>
      run(
        async () => (await auth()).setPassword(v.password),
        () => navigate('/conta/importar', { replace: true }),
        (e) => setError('password', { message: e }, { shouldFocus: true }),
      ),
    fail,
  )
  return (
    <Acesso title="Escolhe uma nova palavra-passe." back="/entrar" phase={phase} failures={failures} onSubmit={submit}>
      <div className={css.stack} onInput={calm}>
        <Password
          label="Nova palavra-passe"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <Forca value={secret} />
        <Password label="Confirmar" autoComplete="new-password" error={errors.again?.message} {...register('again')} />
      </div>
      <Enviar phase={phase} waiting={phase === 'certo' ? 'Guardada' : 'A guardar…'}>
        Guardar e entrar
      </Enviar>
    </Acesso>
  )
}

/** Depois de entrar: numa conta nova, o plano passa logo; numa conta com dados, pergunta antes de juntar. */
export function ImportarLocal() {
  const navigate = useNavigate()
  const { show } = useToast()
  const [state, setState] = useState<Opened | null | 'erro'>(null)
  const [busy, setBusy] = useState(false)
  const done = useRef(false)
  useEffect(() => {
    if (done.current) return
    done.current = true
    void auth()
      .then(async (a) => {
        const r = await a.openAccount()
        if (!r) return setState('erro')
        if (!r.goals && !r.records) return navigate('/hoje', { replace: true })
        if (!r.fresh) return setState(r)
        await a.importLocal()
        // Acabou de criar a primeira meta: segue para a primeira gravação, como estava previsto.
        navigate(!r.records && r.focus ? `/ponto-de-partida/${r.focus}` : '/hoje', { replace: true })
      })
      .catch(() => setState('erro'))
  }, [navigate])
  if (state === 'erro')
    return (
      <Screen top="Conta" back="/entrar" footer={<Button to="/entrar">Voltar a entrar</Button>}>
        <Title>Não conseguimos abrir a conta.</Title>
        <p className={css.text} style={{ marginTop: 14 }}>
          Os dados deste dispositivo continuam intactos. Verifica a ligação e tenta outra vez.
        </p>
      </Screen>
    )
  if (!state)
    return (
      <Acesso title="A abrir a tua conta…" text="É só um instante." back={false} phase="certo" steady>
        <AAbrir />
        <span className="so-leitor" role="status">
          A abrir a tua conta…
        </span>
      </Acesso>
    )
  return (
    <ConfirmDialog
      title="Levar os dados deste dispositivo?"
      text={`Tens aqui ${state.goals} ${state.goals === 1 ? 'meta' : 'metas'} e ${state.records} ${state.records === 1 ? 'registo' : 'registos'}. Juntamos tudo à conta, sem substituir o que lá estiver.`}
      yes={busy ? 'A juntar…' : 'Juntar à minha conta'}
      no="Agora não"
      onNo={() => navigate('/hoje', { replace: true })}
      onYes={() => {
        if (busy) return
        setBusy(true)
        void auth()
          .then((a) => a.importLocal())
          .then(() => {
            show('Dados juntos à conta. Por sincronizar.')
            navigate('/hoje', { replace: true })
          })
          .catch(() => {
            setBusy(false)
            show('Não conseguimos juntar os dados. O original continua neste dispositivo.')
          })
      }}
    />
  )
}
