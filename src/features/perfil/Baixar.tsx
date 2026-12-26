import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, Chips, css, LinkButton, Row, Screen, Title } from '@/ui/kit'
import { Icon } from '@/ui/icons'
import { Jarra } from '@/ui/Jarra'
import { BrandIcon } from '@/ui/brand'
import { useToast } from '@/ui/toast'
import { download } from '@/data/backup'
import { apkInfo, fetchApk, thisDevice, type ApkInfo, type Device } from '@/platform/apk'
import { install, useInstall } from '@/platform/install'
import { NATIVE } from '@/platform/native'
import { num } from '@/domain/progress'
import { Group, Hero } from './partes'
import { exportNow } from './exportar'
import s from './definicoes.module.css'

const IPHONE: [string, string][] = [
  ['Abre o Yet. no Safari', 'É o navegador que já vem no teu iPhone.'],
  ['Toca em Partilhar', 'O quadrado com uma seta para cima.'],
  ['Escolhe «Adicionar ao ecrã principal»', 'Depois toca em Adicionar. Já está!'],
]
const ANDROID: [string, string][] = [
  ['Abre o ficheiro Yet.apk', 'Está nas transferências do telemóvel.'],
  ['Autoriza esta fonte', 'O Android pergunta só na primeira vez.'],
  ['Toca em Instalar', 'O Yet. aparece junto às outras aplicações.'],
]
const Steps = ({ list }: { list: [string, string][] }) => (
  <Group title="Como fazer">
    {list.map(([t, sub], i) => (
      <Row key={t} icon={<span>{i + 1}</span>} title={t} sub={sub} end={null} />
    ))}
  </Group>
)
/** A aplicação instalada tem armazenamento próprio: os registos do navegador passam por uma cópia. */
function Carry() {
  const { attempt, show } = useToast()
  return (
    <Group title="Já tens registos aqui?">
      <Row
        icon="seta"
        title="Levar os meus dados"
        sub="Guarda uma cópia e abre-a na aplicação, em Restaurar."
        onClick={() => void exportNow(attempt, show)}
      />
    </Group>
  )
}
const mb = (bytes: number) => `${num(Math.round(bytes / 104857.6) / 10)} MB`

export function Instalar() {
  const state = useInstall()
  const navigate = useNavigate()
  const [device, setDevice] = useState<Device>(thisDevice)
  const [mine] = useState<Device>(thisDevice)
  const [info, setInfo] = useState<ApkInfo | null | undefined>(undefined)
  const [getting, setGetting] = useState(false)
  useEffect(() => {
    if (!NATIVE) void apkInfo().then(setInfo)
  }, [])

  if (NATIVE || (state === 'instalada' && mine !== 'computador'))
    return (
      <Screen top="Baixar o Yet." back="/perfil" footer={<Button to="/perfil">Voltar ao perfil</Button>}>
        <Hero title="Já cá está." text="O Yet. está instalado neste telemóvel." pose="conquista" />
      </Screen>
    )
  if (getting && info) return <Pour info={info} onClose={() => setGetting(false)} />

  const web = () => void install().then((ok) => ok && navigate('/permissoes'))
  const iphone = device === 'iphone'
  const footer = iphone ? (
    <Button to="/perfil">Percebi</Button>
  ) : info ? (
    <>
      <Button icon="baixar" onClick={() => setGetting(true)}>
        Baixar para Android
      </Button>
      {state === 'pronta' && <LinkButton onClick={web}>Prefiro a versão web</LinkButton>}
    </>
  ) : state === 'pronta' ? (
    <Button onClick={web}>Instalar a versão web</Button>
  ) : (
    <Button to="/perfil">Voltar ao perfil</Button>
  )
  return (
    <Screen top="Baixar o Yet." back="/perfil" footer={footer}>
      <Hero
        title={
          mine === 'iphone' && iphone
            ? 'Estás num iPhone.'
            : mine === 'android' && !iphone
              ? 'Estás num Android.'
              : 'Leva o Yet. contigo.'
        }
        text={
          iphone
            ? 'Usa a versão web: fica no ecrã, abre sozinha e funciona sem rede.'
            : 'Baixa a aplicação e recebe os lembretes mesmo com ela fechada.'
        }
        pose="aviao"
      />
      {mine === 'computador' && (
        <div style={{ marginBottom: 24 }}>
          <Chips
            label="O teu telemóvel"
            options={
              [
                ['computador', 'Android'],
                ['iphone', 'iPhone'],
              ] as const
            }
            value={iphone ? 'iphone' : 'computador'}
            onChange={setDevice}
          />
        </div>
      )}
      {iphone ? (
        <>
          <Steps list={IPHONE} />
          <Carry />
          <div className={s.soon}>
            <BrandIcon size={46} />
            <p>
              <b>Brevemente na App Store</b>
              <small>Estamos a preparar a versão para iPhone. Até lá, a versão web faz tudo o que precisas.</small>
            </p>
          </div>
        </>
      ) : (
        <>
          <Group title="A aplicação">
            <Row
              icon="baixar"
              title="Yet. para Android"
              sub={
                info
                  ? `Versão ${info.versao} • ${mb(info.bytes)}`
                  : info === null
                    ? 'O ficheiro ainda não está disponível aqui.'
                    : 'A procurar a versão mais recente…'
              }
              end={null}
            />
            <Row icon="sino" title="Avisa com a app fechada" sub="O toque chega à hora que escolheste." end={null} />
            <Row icon="cadeado" title="Funciona sem rede" sub="Os teus registos ficam no telemóvel." end={null} />
          </Group>
          <Steps list={ANDROID} />
        </>
      )}
    </Screen>
  )
}

/** O sumo sobe na jarra à medida que os bytes chegam. */
function Pour({ info, onClose }: { info: ApkInfo; onClose: () => void }) {
  const [phase, setPhase] = useState<'ligar' | 'encher' | 'pronto' | 'erro'>('ligar')
  const [ratio, setRatio] = useState(0)
  const [turn, setTurn] = useState(0)
  const file = useRef<Blob | null>(null)
  const save = () => file.current && download(file.current, 'Yet.apk')
  useEffect(() => {
    const stop = new AbortController()
    let real = 0
    let shown = 0
    const begun = performance.now()
    void fetchApk(info, (r) => (real = r), stop.signal)
      .then((b) => (file.current = b))
      .catch(() => !stop.signal.aborted && setPhase('erro'))
    // Mostra sempre o que já chegou, ou menos: numa rede rápida, a jarra ainda assim enche à vista.
    let last = begun
    const t = setInterval(() => {
      const now = performance.now()
      const step = Math.min(100, now - last) / 3600
      last = now
      if (now - begun < 900) return
      shown = Math.min(real, shown + step)
      setRatio(shown)
      setPhase((p) => (p === 'ligar' ? 'encher' : p))
      if (shown >= 1 && file.current) {
        clearInterval(t)
        setPhase('pronto')
        download(file.current, 'Yet.apk')
      }
    }, 24)
    return () => {
      stop.abort()
      clearInterval(t)
    }
  }, [info, turn])
  const percent = Math.floor(ratio * 100)
  const again = () => {
    file.current = null
    setRatio(0)
    setPhase('ligar')
    setTurn(turn + 1)
  }
  if (phase === 'erro')
    return (
      <Screen
        top="Baixar o Yet."
        back={onClose}
        footer={
          <>
            <Button onClick={again}>Tentar outra vez</Button>
            <LinkButton onClick={onClose}>Agora não</LinkButton>
          </>
        }
      >
        <Hero title="Entornou-se." text="A ligação falhou a meio. Não ficou nada guardado." pose="descanso" />
      </Screen>
    )
  const ready = phase === 'pronto'
  return (
    <Screen
      top="Baixar o Yet."
      back={onClose}
      footer={
        ready ? (
          <>
            <Button icon="baixar" onClick={save}>
              Guardar outra vez
            </Button>
            <LinkButton to="/perfil">Concluir</LinkButton>
          </>
        ) : (
          <LinkButton onClick={onClose}>Cancelar</LinkButton>
        )
      }
    >
      <div className={s.pour}>
        {phase === 'ligar' ? (
          <div className={s.arrow}>
            <Icon name="baixar" size={62} />
          </div>
        ) : (
          <Jarra ratio={ratio} pouring={!ready} />
        )}
        <div
          role="progressbar"
          aria-label="A baixar o Yet."
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <p className={css.big}>{percent}%</p>
        </div>
        <Title>{ready ? 'Jarra cheia!' : phase === 'ligar' ? 'A preparar…' : 'A encher a jarra…'}</Title>
        <p className={css.text}>
          {ready
            ? 'O Yet.apk está nas tuas transferências.'
            : `${mb(ratio * info.bytes)} de ${mb(info.bytes)}. Não feches esta página.`}
        </p>
      </div>
      {ready && (
        <div style={{ marginTop: 26 }}>
          <Steps list={ANDROID} />
          <Carry />
        </div>
      )}
    </Screen>
  )
}
