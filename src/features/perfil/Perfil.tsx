import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useData, useRanked } from '@/app/data'
import {
  Button,
  Chips,
  ConfirmDialog,
  css,
  cx,
  Field,
  initialsOf,
  LinkButton,
  Row,
  Screen,
  Sheet,
  Title,
} from '@/ui/kit'
import { BrandIcon } from '@/ui/brand'
import { Icon } from '@/ui/icons'
import { addDays, cityOf, dayIn, deviceTz, hourLabel, isTimeZone, monthName, shortDay } from '@/domain/calendar'
import { currentAccount, DEMO, LOCAL, switchAccount } from '@/data/db'
import { clearMoods, eraseAll, saveProfile, saveReminder, setGoalStatus, updateGoal, YetError } from '@/data/repo'
import { download, exportData, readBackup, restoreData, type RestorePreview } from '@/data/backup'
import { toCalendar } from '@/platform/calendar'
import { install, useInstall } from '@/platform/install'
import { cloudConfig } from '@/cloud/config'
import { isRemote, requestSync, useSyncState } from '@/cloud/state'
import { useToast } from '@/ui/toast'
import type { Theme } from '@/domain/types'
import { AudioCard, dateText, KIND_ICON, PickerBox } from '../shared'
import { NotFound } from '../entrada/Outros'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function Perfil() {
  const d = useData()
  const { profile } = d
  const [edit, setEdit] = useState(false)
  const active = d.goals.filter((g) => g.status === 'activa').length
  const since = monthName(dayIn(profile.tz, profile.createdAt))
  const on = d.reminders.filter((r) => r.on)
  const installed = useInstall() === 'instalada'
  return (
    <Screen area>
      <Title>O teu perfil.</Title>
      <section className={cx(css.card, css.sunCard)} style={{ margin: '16px 0 11px', minHeight: 102 }}>
        <div className={css.between}>
          <h2 className={css.h2}>{profile.fullName || profile.name || 'O teu nome'}</h2>
          <button
            type="button"
            className={css.round}
            style={{ background: '#fff', color: '#141414' }}
            aria-label="Editar nome e fotografia"
            onClick={() => setEdit(true)}
          >
            <Icon name="lapis" />
          </button>
        </div>
        <p className={css.note}>
          Desde {since} • {plural(active, 'meta activa', 'metas activas')}
        </p>
      </section>
      <div className={css.list}>
        <Row
          icon="sino"
          title="Lembretes"
          sub={on[0] ? `${hourLabel(on[0].hour)} • ${on[0].daily ? 'Todos os dias' : 'Dias de prática'}` : 'Desligados'}
          to="/perfil/lembretes"
        />
        <Row icon="cadeado" title="Privacidade e dados" to="/perfil/privacidade" />
        <Row icon="alvo" title="Metas arquivadas" to="/perfil/arquivo" />
        {!installed && <Row icon="mais" title="Instalar o Yet" to="/perfil/instalar" />}
        <Row icon="pessoa" title="Conta e preferências" to="/perfil/conta" />
      </div>
      {edit && <NameSheet onClose={() => setEdit(false)} />}
    </Screen>
  )
}

async function shrink(file: File) {
  if (!file.type.startsWith('image/')) throw new YetError('Escolhe uma imagem.')
  const img = await createImageBitmap(file).catch(() => {
    throw new YetError('Não conseguimos abrir esta imagem. Escolhe outra.')
  })
  const side = Math.min(img.width, img.height)
  const c = document.createElement('canvas')
  c.width = c.height = 160
  c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 160, 160)
  return c.toDataURL('image/jpeg', 0.85)
}
function NameSheet({ onClose }: { onClose: () => void }) {
  const { profile } = useData()
  const { attempt } = useToast()
  const [name, setName] = useState(profile.name)
  const [full, setFull] = useState(profile.fullName)
  const [photo, setPhoto] = useState(profile.photo ?? '')
  const file = useRef<HTMLInputElement>(null)
  return (
    <Sheet title="Como te chamamos?" onClose={onClose}>
      <div className={css.stack}>
        <div className={css.between} style={{ justifyContent: 'flex-start' }}>
          <span className={cx(css.round, css.initials)} style={{ width: 64, height: 64 }}>
            {photo ? <img src={photo} alt="A tua fotografia" className={css.photo} /> : initialsOf(full || name)}
          </span>
          <LinkButton onClick={() => file.current?.click()}>Escolher fotografia</LinkButton>
          {photo && <LinkButton onClick={() => setPhoto('')}>Remover</LinkButton>}
          <input
            ref={file}
            type="file"
            accept="image/*"
            hidden
            aria-label="Fotografia"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void attempt(() => shrink(f)).then((x) => x && setPhoto(x))
            }}
          />
        </div>
        <Field
          label="Nome"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          autoComplete="given-name"
          error={name.trim() ? undefined : 'Escreve um nome.'}
        />
        <Field
          label="Nome completo"
          hint="Opcional. Aparece só no teu perfil."
          value={full}
          onChange={(e) => setFull(e.target.value)}
          maxLength={80}
          autoComplete="name"
        />
        <Button
          icon="certo"
          disabled={!name.trim()}
          onClick={() =>
            void attempt(() => saveProfile({ name: name.trim(), fullName: full.trim(), photo }), 'Nome guardado.').then(
              (ok) => ok && onClose(),
            )
          }
        >
          Guardar
        </Button>
      </div>
    </Sheet>
  )
}

// ————— Lembretes —————
export function Lembretes() {
  const d = useData()
  const ranked = useRanked()
  const { attempt, show } = useToast()
  const [goalId, setGoalId] = useState(ranked[0]?.id ?? '')
  const goal = d.goals.find((g) => g.id === goalId)
  const saved = d.reminders.find((r) => r.goalId === goalId)
  const [f, setF] = useState({ on: saved?.on ?? false, hour: saved?.hour ?? '18:30', daily: saved?.daily ?? false })
  const pick = (id: string) => {
    const r = d.reminders.find((x) => x.goalId === id)
    setGoalId(id)
    setF({ on: r?.on ?? false, hour: r?.hour ?? '18:30', daily: r?.daily ?? false })
  }
  const canNotify = 'Notification' in window
  const save = async () => {
    // A permissão só é pedida aqui, depois de a pessoa activar o lembrete e confirmar.
    if (f.on && canNotify && Notification.permission === 'default')
      await Notification.requestPermission().catch(() => {})
    await attempt(
      () => saveReminder(goalId, { ...f, snoozedUntil: null, lastDay: null }),
      f.on
        ? canNotify && Notification.permission === 'granted'
          ? 'Horário guardado.'
          : 'Horário guardado. O aviso aparece dentro do Yet.'
        : 'Lembrete desligado.',
    )
  }
  const calendar = () => {
    const list = d.reminders
      .filter((r) => r.on)
      .flatMap((reminder) => {
        const g = d.goals.find((x) => x.id === reminder.goalId && x.status === 'activa')
        return g ? [{ goal: g, plan: d.plans.find((p) => p.goalId === g.id), reminder }] : []
      })
    if (!list.length) return show('Activa e guarda primeiro um lembrete.')
    download(new Blob([toCalendar(list, d.today)], { type: 'text/calendar' }), 'yet-lembretes.ics')
  }
  if (!goal)
    return (
      <Screen top="Lembretes" back="/perfil" footer={<Button to="/metas/nova">Criar uma meta</Button>}>
        <Title>Quando queres um toque?</Title>
        <p className={css.text} style={{ marginTop: 14 }}>
          Os lembretes acompanham uma meta activa.
        </p>
      </Screen>
    )
  return (
    <Screen top="Lembretes" back="/perfil" footer={<Button onClick={() => void save()}>Guardar horário</Button>}>
      <Title>Quando queres um toque?</Title>
      <div className={css.list} style={{ marginTop: 16 }}>
        {ranked.length > 1 && (
          <Chips
            label="Meta"
            options={d.goals.filter((g) => g.status === 'activa').map((g) => [g.id, g.label] as const)}
            value={goalId}
            onChange={pick}
          />
        )}
        <Row
          icon="sino"
          title="Lembretes de prática"
          sub={f.on ? 'Activados' : 'Desligados'}
          choice
          on={f.on}
          onClick={() => setF({ ...f, on: !f.on })}
        />
        {f.on && (
          <>
            <div
              className={cx(css.card, css.sunCard)}
              style={{ position: 'relative', textAlign: 'center', minHeight: 126 }}
            >
              <p className={css.big}>{hourLabel(f.hour)}</p>
              <p className={css.note} style={{ marginTop: 8 }}>
                Hora local • {cityOf(d.profile.tz)}
              </p>
              <input
                type="time"
                aria-label="Hora do lembrete"
                value={f.hour}
                onChange={(e) => e.target.value && setF({ ...f, hour: e.target.value })}
                onClick={(e) => {
                  try {
                    e.currentTarget.showPicker?.()
                  } catch {
                    /* Abre sozinho. */
                  }
                }}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }}
              />
            </div>
            <h2 className={css.h3} style={{ margin: '8px 0 0' }}>
              Frequência
            </h2>
            <Row
              icon="relogio"
              title="Só nos dias do plano"
              choice
              on={!f.daily}
              onClick={() => setF({ ...f, daily: false })}
            />
            <Row icon="estrela" title="Todos os dias" choice on={f.daily} onClick={() => setF({ ...f, daily: true })} />
          </>
        )}
        <p className={css.text}>Podes desligar os avisos a qualquer momento.</p>
        {saved?.on && (
          <Row icon="relogio" title="Pôr no meu calendário" sub="Avisa mesmo com o Yet. fechado." onClick={calendar} />
        )}
        {f.on && (
          <p className={css.note}>
            {canNotify && Notification.permission === 'denied'
              ? 'As notificações estão bloqueadas no navegador. O aviso aparece quando o Yet. estiver aberto.'
              : 'O aviso chega quando o Yet. está aberto. Para avisos com ele fechado, usa o calendário.'}
          </p>
        )}
      </div>
    </Screen>
  )
}

// ————— Privacidade —————
const KEEP: [string, string][] = [
  ['nao', 'Não guardar'],
  ['30', '30 dias'],
  ['90', '90 dias'],
  ['sempre', 'Sempre'],
]
export function Privacidade() {
  const d = useData()
  const { profile } = d
  const { attempt, show } = useToast()
  const [open, setOpen] = useState<'registos' | 'estado' | 'permissoes' | null>(null)
  const current = !profile.moodHistory ? 'nao' : profile.moodDays ? String(profile.moodDays) : 'sempre'
  const [keep, setKeep] = useState(current)
  const [wipe, setWipe] = useState(false)
  const remote = isRemote()
  const save = async () => {
    if (keep === 'nao' && d.moods.length && !wipe) return setWipe(true)
    setWipe(false)
    await attempt(async () => {
      await saveProfile({
        moodHistory: keep !== 'nao',
        moodDays: keep === 'nao' || keep === 'sempre' ? null : Number(keep),
      })
      if (keep === 'nao') await clearMoods()
    }, 'Preferências guardadas.')
  }
  const keepText = {
    nao: 'Desligado',
    '30': 'Guardar só durante 30 dias',
    '90': 'Guardar só durante 90 dias',
    sempre: 'Guardar sempre',
  }[keep]
  return (
    <Screen top="Privacidade" back="/perfil" footer={<Button onClick={() => void save()}>Guardar preferências</Button>}>
      <Title>Os teus dados.</Title>
      <p className={css.text} style={{ margin: '14px 0 20px' }}>
        Escolhe o que guardas e durante quanto tempo.
      </p>
      <div className={css.list}>
        <Row
          icon="cadeado"
          title="Registos privados"
          sub="Áudios, imagens e notas"
          onClick={() => setOpen('registos')}
        />
        <Row icon="estrela" title="Histórico do estado" sub={keepText} onClick={() => setOpen('estado')} />
        <Row icon="microfone" title="Permissões" sub="Microfone e câmara" onClick={() => setOpen('permissoes')} />
        <Row icon="seta" title="Exportar os meus dados" onClick={() => void exportNow(attempt, show)} />
        <Row
          icon="fechar"
          title={remote ? 'Eliminar a minha conta' : 'Eliminar os meus dados'}
          sub="Pedir confirmação antes de apagar"
          to="/perfil/eliminar"
        />
        {remote && <SyncRow />}
      </div>
      {open === 'registos' && <RecordsSheet onClose={() => setOpen(null)} />}
      {open === 'estado' && (
        <Sheet title="Histórico do estado" onClose={() => setOpen(null)}>
          <div className={css.stack}>
            <p className={css.text}>
              O teu estado de hoje serve para adaptar o dia. O histórico só existe se quiseres.
            </p>
            <div className={css.list}>
              {KEEP.map(([v, t]) => (
                <Row key={v} icon="estrela" title={t} choice on={keep === v} onClick={() => setKeep(v)} />
              ))}
            </div>
            <Button icon="certo" onClick={() => setOpen(null)}>
              Usar
            </Button>
          </div>
        </Sheet>
      )}
      {open === 'permissoes' && <PermissionsSheet onClose={() => setOpen(null)} />}
      {wipe && (
        <ConfirmDialog
          title="Apagar o histórico?"
          text={`Tens ${plural(d.moods.length, 'dia guardado', 'dias guardados')}. Ao desligar, apagamos esses dias.`}
          yes="Desligar e apagar"
          danger
          onNo={() => {
            setWipe(false)
            setKeep(current)
          }}
          onYes={() => void save()}
        />
      )}
    </Screen>
  )
}
async function exportNow(attempt: ReturnType<typeof useToast>['attempt'], show: ReturnType<typeof useToast>['show']) {
  show('A preparar a cópia…')
  const pack = await attempt(exportData)
  if (!pack) return false
  download(pack.blob, pack.name)
  show(
    `Cópia pronta: ${plural(pack.counts.registos, 'registo', 'registos')} e ${plural(pack.counts.anexos, 'ficheiro', 'ficheiros')}.`,
  )
  return true
}
function RecordsSheet({ onClose }: { onClose: () => void }) {
  const d = useData()
  const [space, setSpace] = useState('')
  useEffect(
    () =>
      void navigator.storage
        ?.estimate?.()
        .then((e) =>
          setSpace(e.usage ? `${Math.max(1, Math.round(e.usage / 1048576))} MB usados neste dispositivo.` : ''),
        )
        .catch(() => {}),
    [],
  )
  const n = (t: string) => d.records.filter((r) => r.type === t).length
  return (
    <Sheet title="Registos privados" onClose={onClose}>
      <div className={css.stack}>
        <p className={css.text}>
          {plural(n('audio'), 'áudio', 'áudios')},{' '}
          {plural(n('foto') + n('video'), 'imagem ou vídeo', 'imagens e vídeos')},{' '}
          {plural(n('nota') + n('valor'), 'nota ou valor', 'notas e valores')}. {space}
        </p>
        <p className={css.text}>
          {isRemote()
            ? 'Guardados neste dispositivo e na tua conta, num espaço só teu.'
            : 'Estão só neste dispositivo. Limpar os dados do navegador apaga-os.'}
        </p>
        <div className={css.list}>
          <Row icon="relogio" title="Ver e apagar registos" to="/memorias" />
          <Row icon="mais" title="Restaurar uma cópia" to="/restaurar" />
        </div>
      </div>
    </Sheet>
  )
}
function PermissionsSheet({ onClose }: { onClose: () => void }) {
  const [state, setState] = useState<Record<string, string>>({})
  useEffect(() => {
    for (const name of ['microphone', 'camera', 'notifications'])
      void navigator.permissions
        ?.query({ name: name as PermissionName })
        .then((r) => setState((s) => ({ ...s, [name]: r.state })))
        .catch(() => {})
  }, [])
  const text = (k: string) =>
    ({ granted: 'Permitido', denied: 'Bloqueado', prompt: 'Pergunta quando for preciso' })[state[k] ?? ''] ??
    'Pergunta quando for preciso'
  return (
    <Sheet title="Permissões" onClose={onClose}>
      <div className={css.stack}>
        <div className={css.list}>
          <Row icon="microfone" title="Microfone" sub={text('microphone')} end={null} />
          <Row icon="camara" title="Câmara" sub="Usa a câmara do teu aparelho ao escolher um ficheiro." end={null} />
          <Row icon="sino" title="Notificações" sub={text('notifications')} end={null} />
        </div>
        <p className={css.text}>
          O microfone só é pedido quando tocas em gravar e desliga-se quando terminas. Para retirar uma permissão, abre
          as definições do site no teu navegador, junto ao endereço.
        </p>
      </div>
    </Sheet>
  )
}

const SYNC_TEXT = {
  local: 'Guardado neste dispositivo',
  'a-sincronizar': 'A sincronizar…',
  'em-dia': 'Sincronizado',
  erro: 'Por sincronizar. Vamos tentar outra vez.',
  'sem-rede': 'Sem ligação. Guardado neste dispositivo.',
  'sem-sessao': 'Entra outra vez para sincronizar',
}
function SyncRow() {
  const { pending } = useData()
  const state = useSyncState()
  return (
    <Row
      icon="seta"
      title="Sincronização"
      sub={state === 'em-dia' && pending ? 'Por sincronizar' : SYNC_TEXT[state]}
      onClick={() => void requestSync(true)}
    />
  )
}

/** Só aparece com conta: no modo local não há nada por enviar. */
export function SemLigacao() {
  const { id } = useParams()
  const d = useData()
  const navigate = useNavigate()
  const { show } = useToast()
  const state = useSyncState()
  const r = d.records.find((x) => x.id === id)
  if (!r || !isRemote()) return <NotFound />
  const retry = async () => {
    await requestSync(true)
    if (!navigator.onLine) return show('Ainda sem ligação. A gravação continua neste dispositivo.')
    navigate(`/registos/${r.id}`, { replace: true })
  }
  return (
    <Screen
      top="Registo"
      back="/memorias"
      footer={
        <>
          <Button onClick={() => void retry()} disabled={state === 'a-sincronizar'}>
            Tentar novamente
          </Button>
          <LinkButton to="/hoje">Voltar a Hoje</LinkButton>
        </>
      }
    >
      <Title>Sem ligação.</Title>
      <p className={css.text} style={{ margin: '14px 0 20px' }}>
        {r.type === 'audio' ? 'A tua gravação ficou' : 'O teu registo ficou'} neste dispositivo. Quando voltares a ter
        rede, tenta sincronizar.
      </p>
      {r.type === 'audio' ? (
        <AudioCard label="Por sincronizar" duration={r.duration} peaks={r.peaks} fileId={r.fileId} />
      ) : (
        <Row icon="lapis" title={r.title} sub="Por sincronizar" to={`/registos/${r.id}`} />
      )}
    </Screen>
  )
}

// ————— Conta e preferências —————
const THEMES: [Theme, string][] = [
  ['claro', 'Claro'],
  ['escuro', 'Escuro'],
  ['sistema', 'Seguir o dispositivo'],
]
export function Preferencias() {
  const d = useData()
  const { profile } = d
  const navigate = useNavigate()
  const { attempt, show } = useToast()
  const [open, setOpen] = useState<'nome' | 'idioma' | 'fuso' | 'movimento' | 'aspecto' | null>(null)
  const [query, setQuery] = useState('')
  const [leaving, setLeaving] = useState(false)
  const account = currentAccount()
  const signedIn = account !== LOCAL
  const leave = async () => {
    if (account === DEMO) switchAccount(LOCAL)
    else {
      const r = await (await import('@/cloud/auth')).signOut()
      if (r.error) return show(r.error)
    }
    navigate('/', { replace: true })
  }
  const zones =
    open === 'fuso'
      ? [deviceTz(), 'Africa/Maputo', ...(Intl.supportedValuesOf?.('timeZone') ?? [])]
          .filter(
            (z, i, a) =>
              a.indexOf(z) === i && isTimeZone(z) && z.toLowerCase().replaceAll('_', ' ').includes(query.toLowerCase()),
          )
          .slice(0, 12)
      : []
  const set = (change: Parameters<typeof saveProfile>[0]) =>
    void attempt(() => saveProfile(change)).then((ok) => ok && setOpen(null))
  return (
    <Screen
      top="Conta"
      back="/perfil"
      footer={
        signedIn ? (
          <Button onClick={() => (d.pending ? setLeaving(true) : void leave())}>Terminar sessão</Button>
        ) : cloudConfig.ready ? (
          <Button to="/entrar">Entrar ou criar conta</Button>
        ) : null
      }
    >
      <Title>Preferências.</Title>
      <div className={css.list} style={{ marginTop: 16 }}>
        <Row
          icon="pessoa"
          title={profile.fullName || profile.name || 'O teu nome'}
          sub="Editar nome e fotografia"
          onClick={() => setOpen('nome')}
        />
        <Row icon="lapis" title="Português" sub="Idioma" onClick={() => setOpen('idioma')} />
        <Row icon="relogio" title={cityOf(profile.tz)} sub="Fuso horário" onClick={() => setOpen('fuso')} />
        <Row
          icon="pausa"
          title="Reduzir movimento"
          sub={profile.reduceMotion ? 'Sempre' : 'Seguir o dispositivo'}
          onClick={() => setOpen('movimento')}
        />
        <Row
          icon="lua"
          title="Aspecto"
          sub={THEMES.find(([t]) => t === profile.theme)?.[1]}
          onClick={() => setOpen('aspecto')}
        />
        <Row
          icon="estrela"
          title="Outras ideias nas sessões"
          sub={profile.surprises ? 'Ligadas' : 'Desligadas'}
          choice
          on={profile.surprises}
          end={profile.surprises ? 'certo' : null}
          onClick={() => void attempt(() => saveProfile({ surprises: !profile.surprises }))}
        />
        <Row icon="livro" title="Termos e privacidade" to="/perfil/termos" />
      </div>
      {open === 'nome' && <NameSheet onClose={() => setOpen(null)} />}
      {open === 'idioma' && (
        <Sheet title="Idioma" onClose={() => setOpen(null)}>
          <div className={css.stack}>
            <Row icon="lapis" title="Português" sub="Moçambique" on end="certo" />
            <p className={css.text}>Por agora, o Yet. só fala português.</p>
          </div>
        </Sheet>
      )}
      {open === 'fuso' && (
        <Sheet title="Fuso horário" onClose={() => setOpen(null)}>
          <div className={css.stack}>
            <p className={css.text}>Define quando começa o teu dia. O que já registaste mantém a data original.</p>
            <Field
              label="Procurar"
              hideLabel
              placeholder="Procurar uma cidade"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className={css.list}>
              {zones.map((z) => (
                <Row
                  key={z}
                  icon="relogio"
                  title={cityOf(z)}
                  sub={z === deviceTz() ? 'Deste dispositivo' : z.split('/')[0]}
                  choice
                  on={z === profile.tz}
                  onClick={() => set({ tz: z })}
                />
              ))}
            </div>
          </div>
        </Sheet>
      )}
      {open === 'movimento' && (
        <Sheet title="Reduzir movimento" onClose={() => setOpen(null)}>
          <div className={css.list}>
            <Row
              icon="pausa"
              title="Seguir o dispositivo"
              choice
              on={!profile.reduceMotion}
              onClick={() => set({ reduceMotion: false })}
            />
            <Row
              icon="pausa"
              title="Reduzir sempre"
              choice
              on={profile.reduceMotion}
              onClick={() => set({ reduceMotion: true })}
            />
          </div>
        </Sheet>
      )}
      {open === 'aspecto' && (
        <Sheet title="Aspecto" onClose={() => setOpen(null)}>
          <div className={css.list}>
            {THEMES.map(([t, name]) => (
              <Row key={t} icon="lua" title={name} choice on={profile.theme === t} onClick={() => set({ theme: t })} />
            ))}
          </div>
        </Sheet>
      )}
      {leaving && (
        <Sheet title="Há alterações por sincronizar" onClose={() => setLeaving(false)}>
          <div className={css.stack}>
            <p className={css.text}>
              Ao sair, retiramos a tua conta deste dispositivo. O que ainda não foi enviado perde-se, se não o
              exportares.
            </p>
            <Button onClick={() => void requestSync(true).then(() => setLeaving(false))}>Sincronizar agora</Button>
            <LinkButton onClick={() => void exportNow(attempt, show)}>Exportar uma cópia</LinkButton>
            <LinkButton className={css.danger} onClick={() => void leave()}>
              Sair e descartar
            </LinkButton>
          </div>
        </Sheet>
      )}
    </Screen>
  )
}

// ————— Instalar —————
const STEPS = {
  android: [
    ['Abre o menu do navegador', ''],
    ['Procura a opção de instalação', 'Ou adiciona ao ecrã inicial.'],
    ['Confirma o nome Yet.', ''],
  ],
  iphone: [
    ['Toca em Partilhar', 'No Safari, no fundo do ecrã.'],
    ['Escolhe «Adicionar ao ecrã principal»', ''],
    ['Confirma o nome Yet.', ''],
  ],
} as const
export function Instalar() {
  const state = useInstall()
  const navigate = useNavigate()
  const [os, setOs] = useState<keyof typeof STEPS>(
    /iPhone|iPad|Macintosh.*Mobile/.test(navigator.userAgent) ? 'iphone' : 'android',
  )
  if (state === 'instalada')
    return (
      <Screen top="Instalação" back="/perfil" footer={<Button to="/perfil">Concluir</Button>}>
        <Title>O Yet. já está instalado.</Title>
      </Screen>
    )
  return (
    <Screen
      top="Instalação"
      back="/perfil"
      footer={
        state === 'pronta' ? (
          <Button onClick={() => void install().then((ok) => ok && navigate('/perfil'))}>Instalar agora</Button>
        ) : (
          <Button to="/perfil">Concluir</Button>
        )
      }
    >
      <div className={css.center} style={{ display: 'grid', justifyItems: 'center' }}>
        <div style={{ margin: '18px 0 16px' }}>
          <BrandIcon size={118} />
        </div>
        <Title>O Yet no teu ecrã inicial.</Title>
        <p className={css.text} style={{ margin: '14px 0 20px' }}>
          Abre a aplicação directamente pelo ícone.
        </p>
      </div>
      <Chips
        label="O teu telemóvel"
        options={
          [
            ['android', 'Android'],
            ['iphone', 'iPhone'],
          ] as const
        }
        value={os}
        onChange={setOs}
      />
      <ol className={css.list} style={{ marginTop: 18 }}>
        {STEPS[os].map(([t, s], i) => (
          <li key={t}>
            <Row icon={<span>{i + 1}</span>} title={t} sub={s} end={null} />
          </li>
        ))}
      </ol>
    </Screen>
  )
}

// ————— Arquivo —————
export function Arquivo() {
  const d = useData()
  const navigate = useNavigate()
  const { attempt } = useToast()
  const list = d.goals.filter((g) => g.status === 'arquivada')
  const [id, setId] = useState<string | null>(null)
  const goal = list.find((g) => g.id === (id ?? list[0]?.id))
  const [deadline, setDeadline] = useState('')
  const restore = async () => {
    if (!goal) return
    const ok = await attempt(async () => {
      await updateGoal(goal.id, {
        deadline: deadline || (goal.deadline && goal.deadline > d.today ? goal.deadline : null),
      })
      return setGoalStatus(goal.id, 'activa')
    }, 'Meta recuperada. Escolhe o ritmo que te serve agora.')
    if (ok) navigate(`/metas/${goal.id}/editar?abrir=ritmo`)
  }
  return (
    <Screen top="Metas arquivadas" back="/perfil">
      <Title>O que guardaste.</Title>
      {!goal ? (
        <p className={css.text} style={{ marginTop: 16 }}>
          Ainda não arquivaste metas. Quando o fizeres, ficam aqui com todos os registos.
        </p>
      ) : (
        <div className={css.list} style={{ marginTop: 16 }}>
          {list.map((g) => (
            <Row
              key={g.id}
              icon={KIND_ICON[g.kind]}
              title={g.title}
              sub={
                g.achievedAt
                  ? `Concluída • ${shortDay(dayIn(d.profile.tz, g.achievedAt))}`
                  : `Arquivada • ${shortDay(dayIn(d.profile.tz, g.updatedAt))}`
              }
              choice={list.length > 1}
              on={list.length > 1 && g.id === goal.id}
              onClick={list.length > 1 ? () => setId(g.id) : () => navigate(`/metas/${g.id}`)}
            />
          ))}
          <section className={css.card}>
            <h2 className={css.h2}>Voltar a activar?</h2>
            <p className={css.text} style={{ margin: '6px 0 16px' }}>
              Manténs as notas e podes escolher um novo prazo.
            </p>
            <div className={css.stackS}>
              <PickerBox
                type="date"
                label="Novo prazo"
                min={addDays(d.today, 1)}
                value={deadline}
                display={dateText(deadline, 'Sem prazo')}
                onChange={setDeadline}
              />
              <Button onClick={() => void restore()}>Recuperar meta</Button>
            </div>
          </section>
        </div>
      )}
    </Screen>
  )
}

// ————— Eliminar —————
export function Eliminar() {
  const navigate = useNavigate()
  const { attempt, show } = useToast()
  const [word, setWord] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const remote = isRemote()
  const go = async () => {
    if (word.trim() !== 'ELIMINAR') return setError('Escreve ELIMINAR, em maiúsculas.')
    setBusy(true)
    if (remote) {
      const r = await (await import('@/cloud/auth')).deleteAccount()
      setBusy(false)
      if (r.error) return setError(`${r.error} Nada foi apagado.`)
    } else {
      const ok = await attempt(() => eraseAll().then(() => true))
      setBusy(false)
      if (!ok) return
    }
    show(remote ? 'A conta e os dados foram eliminados.' : 'Os dados deste dispositivo foram eliminados.')
    navigate('/', { replace: true })
  }
  return (
    <Screen
      top="Privacidade"
      back="/perfil/privacidade"
      footer={
        <>
          <Button onClick={() => void go()} disabled={busy}>
            {busy ? 'A eliminar…' : 'Eliminar definitivamente'}
          </Button>
          <LinkButton onClick={() => navigate('/perfil/privacidade', { replace: true })}>Cancelar</LinkButton>
        </>
      }
    >
      <Title>{remote ? 'Eliminar conta?' : 'Eliminar os dados?'}</Title>
      <p className={css.text} style={{ margin: '14px 0 20px' }}>
        Vais perder as metas, os registos e os ficheiros associados. Esta acção é irreversível.
      </p>
      <Row icon="seta" title="Exportar antes de apagar" onClick={() => void exportNow(attempt, show)} />
      <div style={{ marginTop: 18 }}>
        <Field
          label="Escreve ELIMINAR para confirmar"
          value={word}
          onChange={(e) => {
            setWord(e.target.value)
            setError('')
          }}
          error={error}
          autoComplete="off"
          autoCapitalize="characters"
        />
      </div>
    </Screen>
  )
}

// ————— Restaurar —————
export function Restaurar() {
  const { profile } = useData()
  const navigate = useNavigate()
  const { attempt } = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [p, setP] = useState<RestorePreview | null>(null)
  const [busy, setBusy] = useState(false)
  const read = async (f: File | undefined) => {
    if (!f) return
    setBusy(true)
    setP((await attempt(() => readBackup(f))) ?? null)
    setBusy(false)
  }
  const apply = async () => {
    if (!p) return
    setBusy(true)
    const ok = await attempt(() => restoreData(p).then(() => true), 'Cópia restaurada.')
    setBusy(false)
    if (ok)
      navigate(
        p.pack.dados.profile.some((x) => (x as { onboarded?: boolean }).onboarded) || profile.onboarded ? '/hoje' : '/',
        { replace: true },
      )
  }
  return (
    <Screen
      top="Restaurar"
      back={profile.onboarded ? '/perfil/privacidade' : '/'}
      footer={
        p ? (
          <>
            <Button onClick={() => void apply()} disabled={busy}>
              {busy ? 'A restaurar…' : 'Restaurar esta cópia'}
            </Button>
            <LinkButton onClick={() => input.current?.click()}>Escolher outro ficheiro</LinkButton>
          </>
        ) : (
          <Button onClick={() => input.current?.click()} disabled={busy}>
            {busy ? 'A ler…' : 'Escolher ficheiro'}
          </Button>
        )
      }
    >
      <Title>{p ? 'Confirma o que vem na cópia.' : 'Traz os teus dados.'}</Title>
      <input
        ref={input}
        type="file"
        accept=".zip,application/zip"
        hidden
        aria-label="Cópia do Yet."
        onChange={(e) => {
          void read(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {!p ? (
        <p className={css.text} style={{ marginTop: 14 }}>
          Escolhe o ficheiro .zip que exportaste do Yet. Mostramos o conteúdo antes de mudar qualquer coisa.
        </p>
      ) : (
        <div className={css.list} style={{ marginTop: 16 }}>
          <Row icon="relogio" title={`Exportada a ${shortDay(p.exportedAt.slice(0, 10))}`} end={null} />
          <Row
            icon="alvo"
            title={plural(p.goals.length, 'meta', 'metas')}
            sub={p.goals.slice(0, 3).join(', ')}
            end={null}
          />
          <Row
            icon="microfone"
            title={plural(p.records, 'registo', 'registos')}
            sub={`${plural(p.attachments, 'ficheiro', 'ficheiros')}${p.missingFiles ? `, ${p.missingFiles} em falta na cópia` : ''}`}
            end={null}
          />
          <p className={css.text}>
            {p.conflicts
              ? `${plural(p.conflicts, 'elemento já existe', 'elementos já existem')} aqui. Fica a versão mais recente de cada um.`
              : 'Nada do que já tens aqui é apagado.'}
          </p>
        </div>
      )}
    </Screen>
  )
}
