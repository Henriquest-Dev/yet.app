import { useSyncExternalStore } from 'react'
import { currentAccount, db, DEMO, LOCAL } from '@/data/db'
import { cloudConfig } from './config'

export type SyncState = 'local' | 'a-sincronizar' | 'em-dia' | 'erro' | 'sem-rede' | 'sem-sessao'
let state: SyncState = 'local'
const subs = new Set<() => void>()
const set = (s: SyncState) => {
  state = s
  subs.forEach((f) => f())
}
export const useSyncState = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => state,
  )
export const isRemote = () => currentAccount() !== LOCAL && currentAccount() !== DEMO

let running: Promise<void> | null = null
/** Pede uma volta de sincronização. No modo local não faz nada e não finge que fez. */
export function requestSync(force = false): Promise<void> {
  if (!isRemote() || !cloudConfig.ready) {
    set('local')
    return Promise.resolve()
  }
  return (running ??= run(force).finally(() => (running = null)))
}
async function run(force: boolean) {
  if (!navigator.onLine) return set('sem-rede')
  set('a-sincronizar')
  const account = currentAccount()
  const mine = db
  try {
    const [{ supabase }, { supabaseRemote }, { syncOnce }] = await Promise.all([
      import('./client'),
      import('./remote'),
      import('./sync'),
    ])
    const { data } = await supabase().auth.getSession()
    if (data.session?.user.id !== account) return set('sem-sessao')
    if (force) await mine.outbox.toCollection().modify({ nextAt: 0 })
    const r = await syncOnce(mine, supabaseRemote(account))
    set(r.failed ? 'erro' : 'em-dia')
  } catch {
    set(navigator.onLine ? 'erro' : 'sem-rede')
  }
}
