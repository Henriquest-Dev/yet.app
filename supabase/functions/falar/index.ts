// A voz natural do Yet.: recebe uma resposta escrita e devolve o som, à medida que é feito. Não guarda nada.
import { createClient } from 'npm:@supabase/supabase-js@2'

const MODELO = 'heygen/heygen-voice-1-turbo:free'
const VOZES = ['nadine', 'noelle', 'gareth', 'lucian']
// Cada frase lida gasta um pedido da conta grátis, partilhada por todos. Acima disto fala a voz do telemóvel.
const POR_DIA = 15
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const answer = (status: number, erro: string) =>
  new Response(JSON.stringify({ erro }), { status, headers: { ...headers, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (req.method !== 'POST') return answer(405, 'metodo')
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data } = await admin.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''))
  if (!data?.user) return answer(401, 'sessao')
  const b = (await req.json().catch(() => null)) as { texto?: unknown; voz?: unknown } | null
  const texto = typeof b?.texto === 'string' ? b.texto.trim().slice(0, 600) : ''
  if (!texto || !VOZES.includes(String(b?.voz))) return answer(400, 'pedido')
  const key = Deno.env.get('OPENROUTER_API_KEY') ?? ((await admin.rpc('ai_key')).data as string | null)
  if (!key) return answer(503, 'sem_chave')
  const { data: cabe } = await admin.rpc('ai_take', { p_owner: data.user.id, p_kind: 'fala', p_max: POR_DIA })
  if (!cabe) return answer(429, 'limite_pessoa')
  try {
    const r = await fetch('https://openrouter.ai/api/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'X-Title': 'Yet.' },
      body: JSON.stringify({ model: MODELO, input: texto, voice: b!.voz, response_format: 'pcm' }),
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(30_000)]),
    })
    if (!r.ok || !r.body) {
      console.error('falar', r.status, (await r.text()).slice(0, 200))
      return answer(r.status === 429 ? 429 : 502, r.status === 429 ? 'limite_geral' : 'modelo')
    }
    return new Response(r.body, {
      headers: { ...headers, 'Content-Type': r.headers.get('content-type') ?? 'audio/pcm;rate=44100;channels=1' },
    })
  } catch (e) {
    console.error('falar', (e as Error).name)
    return answer(504, 'demora')
  }
})
