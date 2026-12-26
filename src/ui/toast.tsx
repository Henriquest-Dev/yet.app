import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { explain } from '@/data/repo'
import { settled } from '@/data/settled'
import css from './ui.module.css'

interface Item {
  id: number
  text: string
  action?: { label: string; run: () => void }
}
type Show = (text: string, action?: Item['action']) => void
interface Toasts {
  show: Show
  /** Corre uma escrita e só confirma se ela tiver acontecido. */ attempt: <T>(
    fn: () => Promise<T>,
    ok?: string,
  ) => Promise<T | undefined>
}
const Ctx = createContext<Toasts>({ show: () => {}, attempt: async (fn) => fn() })
export const useToast = () => useContext(Ctx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([])
  const seq = useRef(0)
  const drop = (id: number) => setItems((l) => l.filter((x) => x.id !== id))
  const show = useCallback<Show>((text, action) => {
    const id = ++seq.current
    setItems((l) => [...l.filter((x) => x.text !== text).slice(-1), { id, text, action }])
    setTimeout(() => drop(id), action ? 9000 : 5000)
  }, [])
  const value = useMemo<Toasts>(
    () => ({
      show,
      attempt: async (fn, ok) => {
        try {
          const r = await fn()
          await settled()
          if (ok) show(ok)
          return r
        } catch (e) {
          show(explain(e))
          return undefined
        }
      },
    }),
    [show],
  )
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className={css.toasts} role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={css.toast}>
            <span>{t.text}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  drop(t.id)
                  t.action?.run()
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}
