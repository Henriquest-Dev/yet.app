import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { Link, Navigate, Outlet, ScrollRestoration, useLocation, useNavigate, useRouteError } from 'react-router'
import { DataProvider, useData } from './data'
import { AREAS } from './routes'
import { BrandLogo } from '@/ui/brand'
import { Icon } from '@/ui/icons'
import { Button, css, LinkButton, Screen, Title } from '@/ui/kit'
import { ToastProvider, useToast } from '@/ui/toast'
import { addMinutes, hourIn, nowIso } from '@/domain/calendar'
import { dueNotes, dueReminders, upcomingReminders } from '@/domain/reminding'
import { finishNote, saveReminder, updateNote } from '@/data/repo'
import { darkBars, NATIVE, noticePermission, planNotices } from '@/platform/native'
import { cloudConfig } from '@/cloud/config'
import { requestSync } from '@/cloud/state'
import { currentAccount, LOCAL } from '@/data/db'

export function Shell() {
  return (
    <ToastProvider>
      <DataProvider fallback={<Loading />}>
        <a
          className="saltar"
          href="#conteudo"
          onClick={(e) => {
            e.preventDefault()
            document.getElementById('conteudo')?.focus()
          }}
        >
          Saltar para o conteúdo
        </a>
        <Appearance />
        <Background />
        <Outlet />
        <FloatingNav />
        <ScrollRestoration getKey={(l) => (AREAS.some((a) => a.path === l.pathname) ? l.pathname : l.key)} />
      </DataProvider>
    </ToastProvider>
  )
}

const Loading = () => (
  <div role="status" aria-label="A abrir o Yet." style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center' }}>
    <BrandLogo width={96} />
  </div>
)

/** Uma única barra, sempre montada: o círculo desliza de uma área para a outra. */
function FloatingNav() {
  const { pathname } = useLocation()
  const { profile } = useData()
  const i = AREAS.findIndex((a) => a.path === pathname)
  // A conversa ocupa o ecrã todo: a barra dá lugar ao campo de escrita.
  if (i < 0 || !profile.onboarded || pathname === '/assistente') return null
  return (
    <nav className={css.nav} aria-label="Áreas principais" style={{ '--nav-x': `${10 + i * 20}%` } as CSSProperties}>
      <div className={css.navBar} />
      <div className={css.navBall} />
      <ul>
        {AREAS.map((a, n) => (
          <li key={a.path}>
            <Link to={a.path} aria-current={n === i ? 'page' : undefined}>
              <Icon name={a.icon} />
              <span>{a.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** Primeiro uma meta, depois a conta: sem as duas, as páginas privadas não abrem. */
export function Private({ children }: { children: ReactNode }) {
  const { onboarded } = useData().profile
  if (!onboarded) return <Navigate to="/" replace />
  // Sem servidor configurado não há contas, e o Yet. funciona só neste dispositivo.
  if (cloudConfig.ready && currentAccount() === LOCAL) return <Navigate to="/conta/nova" replace />
  return children
}

export const THEME_KEY = 'yet:aspecto'
function Appearance() {
  const {
    profile: { theme, reduceMotion },
  } = useData()
  useEffect(() => {
    const dark = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const now = theme === 'sistema' ? (dark.matches ? 'escuro' : 'claro') : theme
      document.documentElement.dataset.theme = now
      document
        .querySelector('meta[name=theme-color]')
        ?.setAttribute('content', now === 'escuro' ? '#141414' : '#FCFCFA')
      if (NATIVE) darkBars(now === 'escuro')
      try {
        localStorage.setItem(THEME_KEY, now)
      } catch {
        // Só evita um clarão ao abrir; a preferência real está na base de dados.
      }
    }
    apply()
    dark.addEventListener('change', apply)
    return () => dark.removeEventListener('change', apply)
  }, [theme])
  useEffect(() => {
    document.documentElement.dataset.motion = reduceMotion ? 'reduzido' : 'normal'
  }, [reduceMotion])
  return null
}

/** Lembretes com a aplicação aberta e sincronização, quando existe conta. */
function Background() {
  const d = useData()
  const { show } = useToast()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const latest = useRef(d)
  latest.current = d
  const busy =
    pathname.startsWith('/sessao') || pathname.startsWith('/registos/novo') || pathname.startsWith('/ponto-de-partida')
  useEffect(() => {
    if (busy) return
    const tell = async (tag: string, body: string, action: { label: string; run: () => void }) => {
      if (document.visibilityState !== 'hidden' || !('Notification' in window) || Notification.permission !== 'granted')
        return show(body, action)
      const reg = await navigator.serviceWorker?.getRegistration()
      if (reg)
        await reg.showNotification('Yet.', {
          body,
          icon: import.meta.env.BASE_URL + 'icons/icon-192.png',
          tag,
          data: { url: '/hoje' },
        })
      else new Notification('Yet.', { body })
    }
    const check = async () => {
      // No Android com avisos activos, é o próprio telemóvel que os dá.
      if (NATIVE && (await noticePermission()) === 'granted') return
      const x = latest.current
      for (const n of dueNotes(x.notes, x.today, hourIn(x.profile.tz))) {
        await updateNote(n.id, { told: true })
        await tell(n.id, n.text, { label: 'Feito', run: () => void finishNote(n.id, true) })
      }
      for (const r of dueReminders({ ...x, hour: hourIn(x.profile.tz), now: nowIso() })) {
        const goal = x.goals.find((g) => g.id === r.goalId)
        if (!goal) continue
        // Marca antes de avisar: duas janelas abertas não repetem o mesmo toque.
        await saveReminder(goal.id, { lastDay: x.today, snoozedUntil: null })
        const minutes = x.plans.find((p) => p.goalId === goal.id)?.minutes ?? 10
        const body = `${goal.title}. ${minutes} minutos, quando quiseres.`
        await tell(goal.id, body, {
          label: 'Adiar 30 min',
          run: () => void saveReminder(goal.id, { snoozedUntil: addMinutes(nowIso(), 30) }),
        })
      }
    }
    void check().catch(() => {})
    const t = setInterval(() => void check().catch(() => {}), 30_000)
    return () => clearInterval(t)
  }, [busy, show])

  useEffect(() => {
    if (!NATIVE) return
    const plan = () => {
      const x = latest.current
      void planNotices(upcomingReminders({ ...x, tz: x.profile.tz, now: Date.now() }))
    }
    plan()
    // Voltar à aplicação renova a quinzena de avisos.
    document.addEventListener('visibilitychange', plan)
    return () => document.removeEventListener('visibilitychange', plan)
  }, [d.reminders, d.notes, d.goals, d.plans, d.sessions, d.rests, d.today, d.profile.tz])

  useEffect(() => void requestSync(), [d.pending])
  useEffect(() => {
    const go = () => void requestSync()
    const t = setInterval(go, 120_000)
    addEventListener('online', go)
    addEventListener('offline', go)
    return () => {
      clearInterval(t)
      removeEventListener('online', go)
      removeEventListener('offline', go)
    }
  }, [])

  // Uma versão nova espera: nunca interrompe uma sessão ou uma gravação.
  useEffect(() => {
    if (busy) return
    const offer = () =>
      window.yetUpdate && show('Há uma versão nova do Yet.', { label: 'Actualizar', run: () => window.yetUpdate?.() })
    offer()
    addEventListener('yet:actualizar', offer)
    return () => removeEventListener('yet:actualizar', offer)
  }, [busy, show])
  useEffect(() => {
    const go = (e: MessageEvent) => (e.data as { yet?: string })?.yet === 'abrir' && navigate('/hoje')
    navigator.serviceWorker?.addEventListener('message', go)
    return () => navigator.serviceWorker?.removeEventListener('message', go)
  }, [navigate])
  return null
}
declare global {
  interface Window {
    yetUpdate?: () => void
  }
}

export function Broken() {
  console.error(useRouteError())
  return (
    <DataProvider fallback={<Loading />}>
      <Screen
        top="Yet."
        back={false}
        footer={
          <>
            <Button onClick={() => location.reload()}>Tentar novamente</Button>
            <LinkButton onClick={() => location.assign(`${import.meta.env.BASE_URL}hoje`)}>Voltar a Hoje</LinkButton>
          </>
        }
      >
        <Title>Algo correu mal.</Title>
        <p className={css.text} style={{ marginTop: 14 }}>
          O que já tinhas guardado continua neste dispositivo.
        </p>
      </Screen>
    </DataProvider>
  )
}
