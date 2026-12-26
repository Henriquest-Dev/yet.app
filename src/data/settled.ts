// Depois de escrever, pede uma leitura nova e espera que os ecrãs a mostrem antes de mudar de página.
let asked = 0
let watchers = 0
const listeners = new Set<() => void>()
const waiting = new Map<() => void, number>()

export const askedReading = () => asked
export function onReading(f: () => void) {
  listeners.add(f)
  watchers++
  return () => {
    listeners.delete(f)
    watchers--
  }
}
export function reveal(reading: number) {
  for (const [done, wanted] of waiting) if (reading >= wanted) done()
}
export function settled() {
  if (!watchers) return Promise.resolve()
  const wanted = ++asked
  return new Promise<void>((ok) => {
    const done = () => {
      clearTimeout(t)
      waiting.delete(done)
      ok()
    }
    // Nunca prende uma acção que já ficou guardada.
    const t = setTimeout(done, 1500)
    waiting.set(done, wanted)
    listeners.forEach((f) => f())
  })
}
