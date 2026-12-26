import { cloudConfig } from './config'
import { supabase } from './client'
import { requestSync } from './state'
import { currentAccount, db, LOCAL, SYNCED, switchAccount, YetDb } from '@/data/db'
import { blankProfile, PROFILE_ID } from '@/data/repo'
import type { Entity, OutboxItem, Profile } from '@/domain/types'
import type { Table } from 'dexie'

interface Result {
  error?: string
}
const NO_CLOUD = 'As contas não estão ligadas nesta instalação.'

function say(e: { message?: string; code?: string; status?: number } | null | undefined): string | undefined {
  if (!e) return undefined
  const m = `${e.code ?? ''} ${e.message ?? ''}`.toLowerCase()
  if (!navigator.onLine || m.includes('fetch')) return 'Sem ligação. Os dados deste dispositivo continuam disponíveis.'
  if (m.includes('invalid login') || m.includes('invalid_credentials'))
    return 'O email ou a palavra-passe não estão certos.'
  if (m.includes('not confirmed')) return 'Confirma primeiro o teu email com o código que enviámos.'
  if (m.includes('already registered') || m.includes('user_already_exists'))
    return 'Já existe uma conta com este email. Experimenta entrar.'
  if (m.includes('not authorized') || m.includes('not_authorized') || m.includes('sending confirmation'))
    return 'Ainda não conseguimos enviar emails para este endereço. Tenta outra vez mais tarde.'
  if (m.includes('expired') || m.includes('otp') || m.includes('token'))
    return 'Este código não está certo ou já expirou. Pede um novo.'
  if (m.includes('weak') || m.includes('password')) return 'Escolhe uma palavra-passe diferente e mais forte.'
  if (m.includes('rate') || e.status === 429)
    return 'Foram muitos pedidos seguidos. Espera um minuto e tenta outra vez.'
  return 'Não conseguimos completar o pedido. Tenta outra vez daqui a pouco.'
}
async function call(fn: () => Promise<{ error: Parameters<typeof say>[0] }>): Promise<Result> {
  if (!cloudConfig.ready) return { error: NO_CLOUD }
  try {
    return { error: say((await fn()).error) }
  } catch (e) {
    return { error: say(e as Error) }
  }
}

export const signIn = (email: string, password: string) =>
  call(() => supabase().auth.signInWithPassword({ email, password }))
export const signInGoogle = () =>
  call(() =>
    supabase().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${location.origin}${import.meta.env.BASE_URL}conta/importar` },
    }),
  )
export async function signUp(name: string, email: string, password: string): Promise<Result & { needsCode?: boolean }> {
  let needsCode = false
  const r = await call(async () => {
    const { data, error } = await supabase().auth.signUp({ email, password, options: { data: { name } } })
    needsCode = !data.session
    return { error }
  })
  return { ...r, needsCode }
}
/** A resposta é igual exista ou não a conta, para não revelar quem está registado. */
export const requestCode = (email: string) => call(() => supabase().auth.resetPasswordForEmail(email))
export const verifyCode = (email: string, token: string, type: 'signup' | 'recovery') =>
  call(() => supabase().auth.verifyOtp({ email, token, type }))
export const resendCode = (email: string, type: 'signup' | 'recovery') =>
  type === 'signup' ? call(() => supabase().auth.resend({ type: 'signup', email })) : requestCode(email)
export const setPassword = (password: string) => call(() => supabase().auth.updateUser({ password }))

const IMPORTED = 'conta:importado'
/** Abre a base desta conta e recebe o que já lá estava. Devolve o que existe no modo local por juntar. */
export async function openAccount(): Promise<{ goals: number; records: number } | null> {
  if (!cloudConfig.ready) return null
  const { data } = await supabase().auth.getSession()
  const user = data.session?.user
  if (!user) return null
  switchAccount(user.id)
  await requestSync(true)
  const p = await db.profile.get(PROFILE_ID)
  if (!p) await db.profile.put({ ...blankProfile(), name: String(user.user_metadata?.name ?? '').trim() })
  if (await db.drafts.get(IMPORTED)) return { goals: 0, records: 0 }
  const local = new YetDb(`yet-${LOCAL}`)
  try {
    const [goals, records] = await Promise.all([local.goals.count(), local.records.count()])
    // Quem já tem metas na conta entra directamente, sem repetir as boas-vindas.
    if (!goals && (await db.goals.count())) await db.profile.update(PROFILE_ID, { onboarded: true })
    return { goals, records }
  } finally {
    local.close()
  }
}

/** Copia para a conta. O original fica no dispositivo e nada do que está na conta é substituído. */
export async function importLocal() {
  const account = currentAccount()
  if (account === LOCAL) throw new Error('Sem conta aberta')
  const local = new YetDb(`yet-${LOCAL}`)
  try {
    const all = await Promise.all(SYNCED.map(async (t) => [t, (await local[t].toArray()) as Entity[]] as const))
    const files = await local.files.toArray()
    await copyInto(db, account, all, files)
  } finally {
    local.close()
  }
  void requestSync(true)
}
export async function copyInto(
  target: YetDb,
  account: string,
  all: (readonly [(typeof SYNCED)[number], Entity[]])[],
  files: { id: string; data: Blob }[],
) {
  await target.transaction('rw', target.tables, async () => {
    for (const [name, rows] of all) {
      const t = target[name] as unknown as Table<Entity, string>
      for (const row of rows) {
        if (name === 'profile') {
          const here = (await t.get(PROFILE_ID)) as Profile | undefined
          if (here?.onboarded) continue
        } else {
          if (await t.get(row.id)) continue
          const field = (
            { plans: 'goalId', reminders: 'goalId', events: 'key', moods: 'day' } as Record<string, string>
          )[name]
          if (
            field &&
            (await t
              .where(field)
              .equals((row as never)[field])
              .first())
          )
            continue
        }
        await t.put({ ...row, ownerId: account })
        const item: OutboxItem = {
          id: `${name}:${row.id}`,
          table: name,
          entityId: row.id,
          op: 'guardar',
          state: 'pendente',
          attempts: 0,
          nextAt: 0,
          error: '',
        }
        await target.outbox.put(item)
      }
    }
    for (const f of files) if (!(await target.files.get(f.id))) await target.files.put(f)
    await target.drafts.put({ id: IMPORTED, value: true, updatedAt: new Date().toISOString() })
  })
}

/** Sai e retira deste dispositivo o conteúdo da conta, para ninguém o ver a seguir. */
export async function signOut(): Promise<Result> {
  const mine = db
  const r = await call(() => supabase().auth.signOut({ scope: 'local' }))
  if (r.error) return r
  switchAccount(LOCAL)
  await mine.delete()
  return {}
}

/** A eliminação corre no servidor, que valida a identidade. Aqui só se apaga depois de ele confirmar. */
export async function deleteAccount(): Promise<Result> {
  const mine = db
  const r = await call(() => supabase().functions.invoke('delete-account', { method: 'POST' }))
  if (r.error) return r
  await call(() => supabase().auth.signOut({ scope: 'local' }))
  switchAccount(LOCAL)
  await mine.delete()
  return {}
}
