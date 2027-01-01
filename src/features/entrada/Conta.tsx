import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { z } from 'zod'
import { cloudConfig } from '@/cloud/config'
import { NATIVE } from '@/platform/native'
import { BrandLogo } from '@/ui/brand'
import { Button, ConfirmDialog, css, Field, LinkButton, Password, Row, Screen, Title } from '@/ui/kit'
import { useData } from '@/app/data'
import { useToast } from '@/ui/toast'
import type { Opened } from '@/cloud/auth'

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
    <div className={css.stackS} style={{ margin: '16px 0 2px' }}>
      <Row
        icon="relogio"
        title="As contas abrem em breve"
        sub="Continua neste dispositivo. Já podes usar tudo."
        to={profile.onboarded ? '/hoje' : '/inicio'}
      />
    </div>
  )
}

export function Entrar() {
  return <LoginForm />
}
function LoginForm() {
  const navigate = useNavigate()
  const { show } = useToast()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(z.object({ email, password: z.string().min(1, 'Escreve a tua palavra-passe.') })),
    defaultValues: { email: '', password: '' },
  })
  const submit = handleSubmit(async (v) => {
    const r = await (await auth()).signIn(v.email, v.password)
    if (r.error) return setError('password', { message: r.error })
    navigate('/conta/importar', { replace: true })
  })
  return (
    <Screen top="" back="/">
      <form onSubmit={submit} noValidate>
        <div style={{ margin: '-4px 0 20px' }}>
          <BrandLogo width={76} />
        </div>
        <Title>Olá de novo!</Title>
        <Soon />
        <div className={css.stack} style={{ margin: '16px 0 8px' }}>
          <Field
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="O teu email"
            error={errors.email?.message}
            {...register('email')}
          />
          <Password
            label="Palavra-passe"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password')}
          />
        </div>
        <div style={{ display: 'grid', gap: 12, justifyItems: 'stretch' }}>
          <LinkButton to="/recuperar">Esqueci-me da palavra-passe</LinkButton>
          <Button look="sun" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'A entrar…' : 'Entrar'}
          </Button>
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
          <LinkButton to="/conta/nova">Criar conta</LinkButton>
        </div>
      </form>
    </Screen>
  )
}

export function NovaConta() {
  return <SignupForm />
}
function SignupForm() {
  const navigate = useNavigate()
  const { profile } = useData()
  // Quem acabou de criar o plano ainda não tem conta: aqui fecha-se o começo.
  const plan = profile.onboarded
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(z.object({ name: z.string().trim().min(1, 'Como te chamamos?').max(60), email, password })),
    defaultValues: { name: profile.name, email: '', password: '' },
  })
  const submit = handleSubmit(async (v) => {
    const r = await (await auth()).signUp(v.name, v.email, v.password)
    if (r.error) return setError('email', { message: r.error })
    navigate('/conta/importar', { replace: true })
  })
  return (
    <Screen
      top=""
      back={plan ? false : '/entrar'}
      footer={
        <>
          <Button look="sun" type="submit" form="registo" disabled={isSubmitting}>
            {isSubmitting ? 'A criar…' : 'Criar conta'}
          </Button>
          <LinkButton to="/entrar">Já tenho conta</LinkButton>
        </>
      }
    >
      <form id="registo" onSubmit={submit} noValidate>
        <div style={{ margin: '-4px 0 20px' }}>
          <BrandLogo width={73} />
        </div>
        <Title>Cria a tua conta.</Title>
        {plan && ready && (
          <p className={css.text} style={{ marginTop: 14 }}>
            O teu plano está pronto. Com a conta, fica guardado e segue contigo para qualquer telemóvel.
          </p>
        )}
        <Soon />
        <div className={css.stack} style={{ marginTop: 18 }}>
          <Field label="Nome" autoComplete="given-name" error={errors.name?.message} {...register('name')} />
          <Field label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
          <Password
            label="Palavra-passe"
            autoComplete="new-password"
            error={errors.password?.message}
            {...register('password')}
          />
        </div>
        <p className={css.note} style={{ marginTop: 10 }}>
          Ao continuar, aceitas os <Link to="/perfil/termos">termos e a política de privacidade</Link>.
        </p>
      </form>
    </Screen>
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
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(z.object({ email })), defaultValues: { email: '' } })
  const submit = handleSubmit(async (v) => {
    const r = await (await auth()).requestReset(v.email)
    if (r.error) return setError('email', { message: r.error })
    navigate(`/recuperar?${new URLSearchParams({ passo: 'enviado', email: v.email })}`)
  })
  return (
    <Screen
      top=""
      back="/entrar"
      footer={
        <>
          <Button look="sun" type="submit" form="pedir" disabled={isSubmitting}>
            {isSubmitting ? 'A enviar…' : 'Enviar email'}
          </Button>
          <LinkButton to="/">Voltar ao início</LinkButton>
        </>
      }
    >
      <form id="pedir" onSubmit={submit} noValidate>
        <div style={{ margin: '-4px 0 20px' }}>
          <BrandLogo width={89} />
        </div>
        <Title>Esqueceste-te da palavra-passe?</Title>
        <p className={css.text} style={{ margin: '14px 0 20px' }}>
          Enviamos-te um email com uma ligação para escolheres outra.
        </p>
        <Field label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
      </form>
    </Screen>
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
    <Screen
      top="Acesso"
      back="/recuperar"
      footer={
        <>
          <Button look="sun" to="/entrar">
            Voltar a entrar
          </Button>
          <LinkButton onClick={() => void resend()} disabled={wait > 0}>
            {wait ? `Enviar outra vez em ${wait} s` : 'Enviar outra vez'}
          </LinkButton>
          <LinkButton to="/recuperar">Usar outro email</LinkButton>
        </>
      }
    >
      <Title>Vê o teu email.</Title>
      <p className={css.text} style={{ margin: '14px 0 20px' }}>
        Se existir uma conta com {to}, chega já uma mensagem. Toca na ligação que lá vem e escolhe a nova palavra-passe.
      </p>
      <p className={css.note}>Não chegou? Procura também na pasta de spam.</p>
    </Screen>
  )
}
function NewPassword() {
  const navigate = useNavigate()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(
      z
        .object({ password, again: z.string() })
        .refine((v) => v.password === v.again, { path: ['again'], message: 'As duas palavras-passe não são iguais.' }),
    ),
    defaultValues: { password: '', again: '' },
  })
  const submit = handleSubmit(async (v) => {
    const r = await (await auth()).setPassword(v.password)
    if (r.error) return setError('password', { message: r.error })
    navigate('/conta/importar', { replace: true })
  })
  return (
    <Screen
      top=""
      back="/entrar"
      footer={
        <Button look="sun" type="submit" form="nova" disabled={isSubmitting}>
          Guardar e entrar
        </Button>
      }
    >
      <form id="nova" onSubmit={submit} noValidate>
        <Title>Escolhe uma nova palavra-passe.</Title>
        <div className={css.stack} style={{ marginTop: 16 }}>
          <Password
            label="Nova palavra-passe"
            autoComplete="new-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <Password
            label="Confirmar"
            autoComplete="new-password"
            error={errors.again?.message}
            {...register('again')}
          />
        </div>
      </form>
    </Screen>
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
      <Screen top="Conta" back={false}>
        <p role="status" className={css.text}>
          A abrir a tua conta…
        </p>
      </Screen>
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
