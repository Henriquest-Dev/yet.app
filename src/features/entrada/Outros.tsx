import { Button, css, Screen, Title } from '@/ui/kit'
import { CharacterPose } from '@/ui/brand'

export function NotFound({ text = 'Esta página não existe ou já não está neste dispositivo.' }: { text?: string }) {
  return (
    <Screen top="Yet." center back="/hoje" footer={<Button to="/hoje">Voltar a Hoje</Button>}>
      <div style={{ marginTop: 20 }}>
        <CharacterPose pose="descanso" size={230} />
      </div>
      <Title>Aqui não há nada.</Title>
      <p className={css.text} style={{ marginTop: 14 }}>
        {text}
      </p>
    </Screen>
  )
}

const TERMS: [string, string][] = [
  [
    'Onde ficam os teus dados',
    'Sem conta, tudo o que escreves, gravas ou fotografas fica só neste dispositivo, no armazenamento do navegador. Limpar os dados do navegador apaga-os. Exporta uma cópia de vez em quando.',
  ],
  [
    'O que não fazemos',
    'Não vendemos dados nem usamos publicidade ou análise. As gravações, fotografias e notas do teu percurso nunca seguem para serviços de inteligência artificial.',
  ],
  [
    'O assistente',
    'Só funciona se o ligares. O que lhe escreves ou dizes, e um resumo das tuas metas, tarefas e memórias, passa pelo nosso servidor e segue para a OpenRouter, a NVIDIA, a Inworld e a HeyGen, que podem guardar as conversas e usá-las para melhorar os serviços delas. O estado emocional só entra no resumo se tiveres ligado o histórico. A conversa fica guardada neste dispositivo e podes apagá-la.',
  ],
  [
    'Com conta',
    'Se esta instalação tiver contas activas e criares uma, os teus dados são guardados num espaço privado associado a ela. Os ficheiros só seguem se escolheres sincronizar.',
  ],
  [
    'Estado diário',
    'Serve para adaptar o dia. Não é uma avaliação clínica. O histórico só existe se o activares, e podes apagá-lo.',
  ],
  [
    'O que o Yet. promete',
    'Ajuda-te a praticar, guardar e comparar. Não garante o domínio de uma língua, a aprovação num exame ou um resultado financeiro.',
  ],
  [
    'Estado deste texto',
    'Este texto descreve o funcionamento da aplicação. Precisa de revisão jurídica antes de uma publicação comercial.',
  ],
]
export function Termos() {
  return (
    <Screen top="Termos e privacidade" back="/perfil/conta">
      <Title>Sem letras pequenas.</Title>
      <div className={css.stack} style={{ marginTop: 20 }}>
        {TERMS.map(([t, p]) => (
          <section key={t}>
            <h2 className={css.h3}>{t}</h2>
            <p className={css.text} style={{ marginTop: 6 }}>
              {p}
            </p>
          </section>
        ))}
      </div>
    </Screen>
  )
}
