// Intermediário da voz: recebe o som da aplicação, passa-o ao modelo de transcrição e devolve texto. Não guarda nada.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { WebSocket as Outbound } from 'npm:ws@8'

const MODELO = 'inworld/inworld-stt-1.5-realtime:free'
const POR_DIA = 60

Deno.serve(async (req) => {
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('ws', { status: 426 })
  // O navegador não deixa juntar cabeçalhos a um WebSocket; a sessão vem no protocolo, que não fica nos registos.
  const token = (req.headers.get('sec-websocket-protocol') ?? '')
    .split(',')
    .map((x) => x.trim())
    .find((x) => x.startsWith('jwt-'))
    ?.slice(4)
  if (!token) return new Response('sessao', { status: 401 })
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data } = await admin.auth.getUser(token)
  if (!data?.user) return new Response('sessao', { status: 401 })
  const key = Deno.env.get('OPENROUTER_API_KEY') ?? ((await admin.rpc('ai_key')).data as string | null)
  const { data: cabe } = await admin.rpc('ai_take', { p_owner: data.user.id, p_kind: 'voz', p_max: POR_DIA })

  const { socket, response } = Deno.upgradeWebSocket(req, { protocol: 'yet' })
  socket.binaryType = 'arraybuffer'
  const say = (x: Record<string, unknown>) => socket.readyState === 1 && socket.send(JSON.stringify(x))
  const fail = (erro: string) => {
    say({ t: 'erro', erro })
    if (socket.readyState <= 1) socket.close(1000)
  }
  let closed!: () => void
  // @ts-ignore: existe no ambiente da Supabase e mantém a ligação viva.
  EdgeRuntime.waitUntil(new Promise<void>((ok) => (closed = ok)))
  let up: Outbound | null = null

  socket.onopen = () => {
    if (!key) return fail('sem_chave')
    if (!cabe) return fail('limite_pessoa')
    up = new Outbound(`wss://openrouter.ai/api/alpha/realtime?model=${encodeURIComponent(MODELO)}`, {
      headers: { Authorization: `Bearer ${key}` },
      handshakeTimeout: 10_000,
    })
    up.on('open', () => {
      up!.send(
        JSON.stringify({
          audioProtocol: 'BINARY',
          transcribeConfig: {
            audioEncoding: 'LINEAR16',
            sampleRateHertz: 16000,
            numberOfChannels: 1,
            language: 'pt',
          },
        }),
      )
      say({ t: 'pronto' })
    })
    up.on('message', (raw: unknown) => {
      try {
        const m = JSON.parse(String(raw))
        const r = m.result ?? m
        if (m.error) {
          console.error('voz', JSON.stringify(m.error).slice(0, 300))
          return fail('modelo')
        }
        if (r.speechStarted) say({ t: 'fala' })
        const texto = r.transcription?.transcript ?? r.transcription?.text
        if (typeof texto === 'string') say({ t: r.transcription.isFinal ? 'final' : 'parcial', texto })
      } catch {
        // Um aviso que não é JSON não interessa à aplicação.
      }
    })
    up.on('unexpected-response', (_q: unknown, res: { statusCode?: number }) => {
      console.error('voz', res.statusCode)
      fail(res.statusCode === 429 ? 'limite_geral' : 'modelo')
    })
    up.on('error', (e: Error) => {
      console.error('voz', e.message)
      fail('modelo')
    })
    up.on('close', () => socket.readyState <= 1 && socket.close(1000))
  }
  socket.onmessage = (e) => {
    if (up?.readyState !== 1) return
    if (typeof e.data === 'string') {
      if (e.data === 'fim') up.send(JSON.stringify({ endTurn: {} }))
    } else if (e.data.byteLength <= 64_000) up.send(new Uint8Array(e.data))
  }
  socket.onclose = () => {
    up?.close()
    closed()
  }
  return response
})
