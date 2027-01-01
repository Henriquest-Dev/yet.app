import { supabase } from '@/cloud/client'
import { cloudConfig } from '@/cloud/config'
import type { Call } from './accoes'

export type Trouble =
  'sem_chave' | 'sessao' | 'limite_pessoa' | 'limite_geral' | 'demora' | 'modelo' | 'rede' | 'microfone'
export const TROUBLE: Record<Trouble, string> = {
  sem_chave: 'O assistente ainda não está ligado deste lado. Tenta mais tarde.',
  sessao: 'A tua sessão terminou. Entra outra vez na conta.',
  limite_pessoa: 'Por hoje já conversámos muito. Amanhã continuamos.',
  limite_geral: 'Há muita gente a falar comigo agora. Tenta daqui a pouco.',
  demora: 'Demorei demasiado a pensar. Tenta outra vez.',
  modelo: 'Não consegui responder agora. Tenta outra vez.',
  rede: 'Estás sem ligação. O resto do Yet. continua a funcionar.',
  microfone: 'Não consegui usar o microfone. Vê as permissões e tenta outra vez.',
}
export class AssistantError extends Error {
  constructor(readonly code: Trouble) {
    super(TROUBLE[code])
  }
}
export const troubleOf = (code: unknown): Trouble =>
  typeof code === 'string' && Object.hasOwn(TROUBLE, code) ? (code as Trouble) : 'modelo'

async function token() {
  const { data } = await supabase().auth.getSession()
  if (!data.session) throw new AssistantError('sessao')
  return data.session.access_token
}
export async function ask(
  mensagens: { role: 'user' | 'assistant'; content: string }[],
  contexto: string,
): Promise<{ texto: string; accoes: Call[] }> {
  if (!navigator.onLine) throw new AssistantError('rede')
  const jwt = await token()
  const r = await fetch(`${cloudConfig.url}/functions/v1/assistente`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${jwt}`, apikey: cloudConfig.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ mensagens, contexto, formato: 1 }),
  }).catch(() => {
    throw new AssistantError('rede')
  })
  const x = (await r.json().catch(() => ({}))) as { texto?: string; accoes?: Call[]; erro?: string }
  if (!r.ok) throw new AssistantError(r.status === 401 ? 'sessao' : troubleOf(x.erro))
  return { texto: x.texto ?? '', accoes: Array.isArray(x.accoes) ? x.accoes : [] }
}

/** A sessão segue no protocolo do WebSocket, para não aparecer em endereços nem registos. */
export async function openVoice() {
  const jwt = await token()
  return new WebSocket(`${cloudConfig.url.replace(/^http/, 'ws')}/functions/v1/voz`, ['yet', `jwt-${jwt}`])
}

/** O som da resposta. `null` quando a voz natural não está disponível ou o limite do dia acabou. */
export async function openSpeech(texto: string, voz: string, signal: AbortSignal) {
  const jwt = await token()
  const r = await fetch(`${cloudConfig.url}/functions/v1/falar`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${jwt}`, apikey: cloudConfig.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ texto: texto.slice(0, 600), voz }),
    signal,
  })
  return r.ok && r.body ? r : null
}
