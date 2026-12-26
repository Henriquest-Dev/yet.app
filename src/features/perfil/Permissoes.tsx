import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useData } from '@/app/data'
import { Button, css, LinkButton, Row, Screen } from '@/ui/kit'
import { askNotices, NATIVE, noticePermission, type Permission } from '@/platform/native'
import { permissionsOffered } from '@/platform/permissions'
import { canRecord } from '@/platform/recorder'
import { Group, Hero } from './partes'

const TEXT: Record<Permission, string> = {
  granted: 'Activado',
  denied: NATIVE ? 'Bloqueado nas definições do telemóvel' : 'Bloqueado no navegador',
  prompt: 'Toca para activar',
  none: 'Não disponível neste navegador',
}
/** Cada permissão explica para que serve e só é pedida quando a pessoa toca nela. */
export function Permissoes() {
  const [params] = useSearchParams()
  const { profile } = useData()
  const navigate = useNavigate()
  const first = params.has('inicio')
  const [mic, setMic] = useState<Permission>(canRecord() ? 'prompt' : 'none')
  const [note, setNote] = useState<Permission>('prompt')
  useEffect(() => {
    void noticePermission().then(setNote)
    void navigator.permissions
      ?.query({ name: 'microphone' as PermissionName })
      .then((r) => canRecord() && setMic(r.state))
      .catch(() => {})
  }, [])
  const askMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((t) => t.stop())
      setMic('granted')
    } catch (e) {
      setMic((e as DOMException).name === 'NotFoundError' ? 'none' : 'denied')
    }
  }
  const next = () => {
    permissionsOffered()
    navigate(first ? (profile.onboarded ? '/hoje' : '/inicio') : '/perfil', { replace: true })
  }
  const end = (p: Permission) => (p === 'granted' ? 'certo' : p === 'prompt' ? 'abrir' : null)
  const row = (p: Permission, ask: () => Promise<unknown>) => ({
    sub: TEXT[p],
    end: end(p) as 'certo' | 'abrir' | null,
    ...(p === 'prompt' ? { onClick: () => void ask() } : {}),
  })
  return (
    <Screen
      top="Permissões"
      back={first ? undefined : '/perfil'}
      footer={
        <>
          <Button onClick={next}>{first ? 'Continuar' : 'Concluir'}</Button>
          {first && (note === 'prompt' || mic === 'prompt') && <LinkButton onClick={next}>Agora não</LinkButton>}
        </>
      }
    >
      <Hero title="O que podemos usar?" text="Tu escolhes. Podes mudar quando quiseres." pose="falar" />
      <Group title="Para te lembrar">
        <Row icon="sino" title="Notificações" {...row(note, () => askNotices().then(setNote))} />
      </Group>
      <Group title="Para guardares a tua voz">
        <Row icon="microfone" title="Microfone" {...row(mic, askMic)} />
      </Group>
      <Group title="Para as tuas fotografias">
        <Row icon="camara" title="Fotos e câmara" sub="Escolhes uma de cada vez. Não vemos as outras." end={null} />
      </Group>
      <p className={css.text}>
        O microfone só liga quando gravas e desliga-se no fim.{' '}
        {NATIVE
          ? 'Para retirar uma permissão, abre Definições, Aplicações, Yet.'
          : 'Para retirar uma permissão, abre as definições do site no navegador.'}
      </p>
    </Screen>
  )
}
