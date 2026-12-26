import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { cloudConfig } from './config'

let client: SupabaseClient | null = null
export const supabase = () => {
  if (!cloudConfig.ready) throw new Error('Sem fornecedor de contas configurado')
  return (client ??= createClient(cloudConfig.url, cloudConfig.key, { auth: { flowType: 'pkce' } }))
}
