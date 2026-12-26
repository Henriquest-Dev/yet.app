import { useSyncExternalStore } from 'react'

interface PromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}
let saved: PromptEvent | null = null
let done = false
const subs = new Set<() => void>()
const tell = () => subs.forEach((f) => f())
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    saved = e as PromptEvent
    tell()
  })
  window.addEventListener('appinstalled', () => {
    saved = null
    done = true
    tell()
  })
}
export const isInstalled = () =>
  done ||
  window.matchMedia?.('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true
export const useInstall = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => (isInstalled() ? 'instalada' : saved ? 'pronta' : 'manual'),
  )
export async function install() {
  await saved?.prompt()
  const r = await saved?.userChoice
  saved = null
  tell()
  return r?.outcome === 'accepted'
}
