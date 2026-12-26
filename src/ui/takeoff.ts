import aviao from '@/assets/aviao.webp'

/**
 * O avião de papel descola enquanto a página muda. É só decoração: voa por cima, não recebe toques
 * e nunca faz esperar. Parte do avião que já está no ecrã ou, se não houver, entra pela esquerda.
 */
export function takeOff() {
  const still =
    document.documentElement.dataset.motion === 'reduzido' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (still || !document.body.animate) return
  const from = document.querySelector('[data-aviao] img')?.getBoundingClientRect()
  const size = from?.width || 130
  const x = from ? from.left : -size
  const y = from ? from.top : innerHeight * 0.62
  const sky = document.createElement('div')
  sky.setAttribute('aria-hidden', 'true')
  sky.dataset.voo = ''
  sky.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:70'
  const plane = document.createElement('img')
  plane.src = aviao
  plane.alt = ''
  plane.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;max-width:none`
  const dx = innerWidth - x + size * 0.4
  const dy = -(y + size * 1.1)
  // Recua um pouco, ganha balanço e sobe em curva.
  const path = [
    [0, 0, 0, 1],
    [-0.05, 0.03, 7, 1],
    [0.2, -0.02, 2, 0.98],
    [0.52, -0.3, -10, 0.88],
    [1, -1, -20, 0.6],
  ].map(([px, py, turn, scale]) => [x + dx * px!, y + (py! < 0 ? -dy * py! : 90 * py!), turn, scale] as const)
  const offset = [0, 0.16, 0.38, 0.66, 1]
  const time = { duration: 1050, easing: 'cubic-bezier(.45,.05,.6,1)', fill: 'both' as const }
  for (let i = 0; i < 7; i++) {
    const puff = document.createElement('i')
    puff.style.cssText = `position:absolute;left:${size * 0.2}px;top:${size * 0.62}px;width:${16 - i}px;height:5px;border-radius:3px;background:#ffca00`
    sky.append(puff)
    puff.animate(
      path.map(([a, b, turn], n) => ({
        offset: offset[n],
        transform: `translate(${a}px,${b}px) rotate(${turn - 14}deg)`,
        opacity: n === 0 || n === 4 ? 0 : 0.9 - i * 0.1,
      })),
      { ...time, delay: 55 * (i + 1) },
    )
  }
  sky.append(plane)
  document.body.append(sky)
  const end = () => sky.remove()
  plane
    .animate(
      path.map(([a, b, turn, scale], n) => ({
        offset: offset[n],
        transform: `translate(${a}px,${b}px) rotate(${turn}deg) scale(${scale})`,
      })),
      time,
    )
    .finished.then(() => setTimeout(end, 420), end)
}
