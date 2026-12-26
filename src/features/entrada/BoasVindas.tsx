import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useData } from '@/app/data'
import { BrandLogo, CharacterPose } from '@/ui/brand'
import { Button, css, LinkButton, Screen, Title } from '@/ui/kit'
import { takeOff } from '@/ui/takeoff'
import { readDraft } from '@/data/repo'
import { shouldOfferPermissions } from '@/platform/permissions'

export default function BoasVindas() {
  const { profile } = useData()
  const navigate = useNavigate()
  const [halfway, setHalfway] = useState(false)
  useEffect(() => void readDraft('inicio').then((x) => setHalfway(!!x)), [])
  if (profile.onboarded) return <Navigate to={shouldOfferPermissions() ? '/permissoes?inicio' : '/hoje'} replace />
  return (
    <Screen
      bare
      center
      footer={
        <>
          <Button
            look="sun"
            onClick={() => {
              takeOff()
              navigate(shouldOfferPermissions() ? '/permissoes?inicio' : '/inicio')
            }}
          >
            {halfway ? 'Continuar onde fiquei' : 'Começar'}
          </Button>
          <LinkButton to="/entrar">Já tenho conta</LinkButton>
        </>
      }
    >
      <BrandLogo width={86} />
      <div style={{ position: 'relative', margin: '34px 0 38px' }}>
        <div
          style={{
            position: 'absolute',
            inset: '-20%',
            background: 'radial-gradient(closest-side, rgb(255 214 0 / .34), transparent)',
          }}
        />
        <div style={{ position: 'relative' }}>
          <CharacterPose pose="aviao" size={294} />
        </div>
      </div>
      <Title>
        <span style={{ display: 'block' }}>O teu ritmo.</span>
        <span style={{ display: 'block' }}>As tuas metas.</span>
      </Title>
      <p className={css.text} style={{ marginTop: 14 }}>
        Começa com um passo pequeno.
        <br />
        Guarda o que muda pelo caminho.
      </p>
    </Screen>
  )
}
