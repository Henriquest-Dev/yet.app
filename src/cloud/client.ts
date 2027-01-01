import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { cloudConfig } from './config'

let client: SupabaseClient | null = null
export const supabase = () => {
  if (!cloudConfig.ready) throw new Error('Sem fornecedor de contas configurado')
  // Com «pkce», a ligação do email só abria no mesmo navegador que a pediu; num telemóvel raramente é o mesmo.
  return (client ??= createClient(cloudConfig.url, cloudConfig.key, { auth: { flowType: 'implicit' } }))
}
