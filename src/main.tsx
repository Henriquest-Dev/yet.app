import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { registerSW } from 'virtual:pwa-register'
import '@/ui/theme.css'
import '@/platform/install'
import { NATIVE, watchBack } from '@/platform/native'
import { makeRouter } from '@/app/router'
import { THEME_KEY } from '@/app/Shell'

async function start() {
  try {
    document.documentElement.dataset.theme = localStorage.getItem(THEME_KEY) ?? 'claro'
  } catch {
    document.documentElement.dataset.theme = 'claro'
  }
  // Os exemplos só existem na compilação de demonstração e ficam numa base de dados à parte.
  if (import.meta.env.VITE_DEMO) await (await import('@/data/demo')).openDemo()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <RouterProvider router={makeRouter()} />
    </StrictMode>,
  )
  if (NATIVE) return void watchBack()
  // Já descarregada numa visita anterior e à espera: ao abrir ainda não há nada a meio, e entra sozinha.
  const waiting = !!(await navigator.serviceWorker?.getRegistration().catch(() => undefined))?.waiting
  const update = registerSW({
    onNeedRefresh() {
      if (waiting && performance.now() < 4000) return void update(true)
      window.yetUpdate = () => void update(true)
      dispatchEvent(new Event('yet:actualizar'))
    },
  })
}
void start()
