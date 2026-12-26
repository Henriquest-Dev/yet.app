const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
/** Sem fornecedor, o Yet. funciona só neste dispositivo e não mostra botões que não fazem nada. */
export const cloudConfig = {
  url: url ?? '',
  key: key ?? '',
  ready: !!(url && key),
  google: import.meta.env.VITE_SUPABASE_GOOGLE === '1',
}
