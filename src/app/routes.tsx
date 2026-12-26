import type { ReactNode } from 'react'
import type { IconName } from '@/ui/icons'
import BoasVindas from '@/features/entrada/BoasVindas'
import { Entrar, ImportarLocal, NovaConta, Recuperar } from '@/features/entrada/Conta'
import EditorMeta from '@/features/entrada/EditorMeta'
import PontoDePartida from '@/features/entrada/PontoDePartida'
import { NotFound, Termos } from '@/features/entrada/Outros'
import Hoje from '@/features/hoje/Hoje'
import { EstadoDiario, TempoHoje } from '@/features/hoje/Estado'
import { DetalheMeta, EditarMeta, MetaAlcancada, Metas } from '@/features/metas/Metas'
import Sessao from '@/features/sessao/Sessao'
import { Criar, DetalheRegisto, NovoRegisto } from '@/features/registos/Registos'
import { Assistente } from '@/features/assistente/Assistente'
import Evolucao, {
  Comparar,
  Competencias,
  EstadoSemana,
  Memorias,
  Reflexao,
  Resumo,
} from '@/features/evolucao/Evolucao'
import Retoma, { Descanso } from '@/features/retoma/Retoma'
import {
  Arquivo,
  Eliminar,
  Lembretes,
  Perfil,
  Preferencias,
  Privacidade,
  Restaurar,
  SemLigacao,
} from '@/features/perfil/Perfil'
import { Instalar } from '@/features/perfil/Baixar'
import { Permissoes } from '@/features/perfil/Permissoes'

/** As cinco áreas da barra flutuante. Só nestas páginas é que ela aparece. */
export const AREAS: { path: string; name: string; icon: IconName }[] = [
  { path: '/hoje', name: 'Hoje', icon: 'casa' },
  { path: '/metas', name: 'Metas', icon: 'alvo' },
  { path: '/assistente', name: 'Falar', icon: 'conversa' },
  { path: '/evolucao', name: 'Evolução', icon: 'barras' },
  { path: '/perfil', name: 'Perfil', icon: 'pessoa' },
]

/** Tabela única de rotas. `open` indica as que funcionam antes de existir uma meta. */
export const ROUTES: { path: string; page: ReactNode; open?: boolean }[] = [
  { path: '/', page: <BoasVindas />, open: true },
  { path: '/entrar', page: <Entrar />, open: true },
  { path: '/conta/nova', page: <NovaConta />, open: true },
  { path: '/conta/importar', page: <ImportarLocal />, open: true },
  { path: '/recuperar', page: <Recuperar />, open: true },
  { path: '/restaurar', page: <Restaurar />, open: true },
  { path: '/permissoes', page: <Permissoes />, open: true },
  { path: '/inicio', page: <EditorMeta first />, open: true },
  { path: '/perfil/termos', page: <Termos />, open: true },
  { path: '/ponto-de-partida/:goalId', page: <PontoDePartida /> },
  { path: '/hoje', page: <Hoje /> },
  { path: '/estado', page: <EstadoDiario /> },
  { path: '/tempo', page: <TempoHoje /> },
  { path: '/metas', page: <Metas /> },
  { path: '/metas/nova', page: <EditorMeta /> },
  { path: '/metas/:id', page: <DetalheMeta /> },
  { path: '/metas/:id/editar', page: <EditarMeta /> },
  { path: '/metas/:id/alcancada', page: <MetaAlcancada /> },
  { path: '/sessao/:id', page: <Sessao /> },
  { path: '/assistente', page: <Assistente /> },
  { path: '/criar', page: <Criar /> },
  { path: '/registos/novo', page: <NovoRegisto /> },
  { path: '/registos/:id', page: <DetalheRegisto /> },
  { path: '/sem-ligacao/:id', page: <SemLigacao /> },
  { path: '/evolucao', page: <Evolucao /> },
  { path: '/evolucao/estado', page: <EstadoSemana /> },
  { path: '/evolucao/competencias', page: <Competencias /> },
  { path: '/evolucao/resumo', page: <Resumo /> },
  { path: '/memorias', page: <Memorias /> },
  { path: '/comparar', page: <Comparar /> },
  { path: '/reflexao', page: <Reflexao /> },
  { path: '/retomar', page: <Retoma /> },
  { path: '/descanso', page: <Descanso /> },
  { path: '/perfil', page: <Perfil /> },
  { path: '/perfil/lembretes', page: <Lembretes /> },
  { path: '/perfil/privacidade', page: <Privacidade /> },
  { path: '/perfil/conta', page: <Preferencias /> },
  { path: '/perfil/instalar', page: <Instalar /> },
  { path: '/perfil/arquivo', page: <Arquivo /> },
  { path: '/perfil/eliminar', page: <Eliminar /> },
  { path: '*', page: <NotFound />, open: true },
]
