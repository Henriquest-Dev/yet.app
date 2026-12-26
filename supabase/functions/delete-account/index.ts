// Elimina a conta de quem faz o pedido. A chave de serviço existe só aqui, no servidor.
import { createClient } from 'npm:@supabase/supabase-js@2'

const BUCKET = 'anexos'
const headers = {
  'Access-Control-Allow-Origin': Deno.env.get('YET_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
}
const answer = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (req.method !== 'POST') return answer(405, { error: 'metodo' })
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return answer(401, { error: 'sem_sessao' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  // A identidade vem sempre da sessão validada, nunca do corpo do pedido.
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data.user) return answer(401, { error: 'sessao_invalida' })
  const id = data.user.id

  // Primeiro os ficheiros: se falhar, a conta continua a existir e a pessoa pode repetir.
  for (;;) {
    const { data: files, error: listing } = await admin.storage.from(BUCKET).list(id, { limit: 100 })
    if (listing) return answer(500, { error: 'anexos' })
    if (!files.length) break
    const { error: removing } = await admin.storage.from(BUCKET).remove(files.map((f) => `${id}/${f.name}`))
    if (removing) return answer(500, { error: 'anexos' })
  }
  // As linhas de todas as tabelas saem em cascata com a conta.
  const { error: deleting } = await admin.auth.admin.deleteUser(id)
  if (deleting) return answer(500, { error: 'conta' })
  return answer(200, { ok: true })
})
