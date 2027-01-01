// Cria uma conta já pronta a usar, sem código nem ligação por email. A chave de serviço existe só aqui, no servidor.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { divulgada } from './fugas.ts'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
}
const answer = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers })
// Muitas pessoas partilham o mesmo endereço nas redes móveis, por isso o limite é folgado.
const POR_ENDERECO = 30
const POR_HORA = 400

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (req.method !== 'POST') return answer(405, { erro: 'metodo' })
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const email = String(b?.email ?? '')
    .trim()
    .toLowerCase()
  const password = typeof b?.password === 'string' ? b.password : ''
  const name = String(b?.name ?? '')
    .trim()
    .slice(0, 60)
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return answer(400, { erro: 'email' })
  if (password.length < 8 || password.length > 72) return answer(400, { erro: 'palavra_passe' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  // Guarda só uma impressão do endereço, nunca o endereço.
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '?'
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}${ip}`),
  )
  const key = Array.from(new Uint8Array(hash).slice(0, 12), (x) => x.toString(16).padStart(2, '0')).join('')
  for (const [k, max] of [
    [key, POR_ENDERECO],
    ['todos', POR_HORA],
  ] as const) {
    const { data, error } = await admin.rpc('signup_take', { p_key: k, p_max: max })
    if (error) return answer(500, { erro: 'limite' })
    if (!data) return answer(429, { erro: 'muitos' })
  }

  if (await divulgada(password)) return answer(400, { erro: 'divulgada' })

  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } })
  if (!error) return answer(200, { ok: true })
  if (error.code === 'email_exists' || error.code === 'user_already_exists') return answer(409, { erro: 'existe' })
  if (error.code === 'weak_password') return answer(400, { erro: 'palavra_passe' })
  console.error('criar-conta', error.code, error.status)
  return answer(500, { erro: 'conta' })
})
