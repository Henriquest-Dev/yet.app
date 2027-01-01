import { useEffect, useRef, useState, useId } from 'react'
import type { Mood } from '@/domain/types'
import css from './ui.module.css'

/** Um só rosto, descrito por números. Entre duas emoções há sempre um rosto intermédio. */
interface Look {
  /** Boca: início, duas pegas, fim e a pontinha do sorriso da marca. */
  mouth: number[]
  lidOut: number
  lidIn: number
  line: number
  gaze: number
  pupil: number
  left: number
  right: number
}
const LOOKS: Record<Mood, Look> = {
  1: {
    mouth: [52, 148, 76, 112, 128, 112, 152, 146, 152, 146],
    lidOut: 32,
    lidIn: 6,
    line: 0,
    gaze: 7,
    pupil: 1,
    left: 0,
    right: 0,
  },
  2: {
    mouth: [52, 134, 82, 122, 122, 122, 152, 134, 140, 136],
    lidOut: 32,
    lidIn: 32,
    line: 9,
    gaze: 5,
    pupil: 1,
    left: 0,
    right: 0,
  },
  3: {
    mouth: [52, 128, 85, 128, 119, 128, 152, 128, 152, 128],
    lidOut: -2,
    lidIn: -2,
    line: 0,
    gaze: 0,
    pupil: 1,
    left: 0,
    right: 0,
  },
  4: {
    mouth: [51, 113, 78, 164, 152, 156, 156, 87, 134, 87],
    lidOut: -2,
    lidIn: -2,
    line: 0,
    gaze: 0,
    pupil: 1,
    left: 1,
    right: 0,
  },
  5: {
    mouth: [46, 108, 74, 176, 156, 168, 162, 82, 136, 82],
    lidOut: -2,
    lidIn: -2,
    line: 0,
    gaze: -3,
    pupil: 1.1,
    left: 1.15,
    right: 1,
  },
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** O rosto num ponto qualquer entre 1 (em baixo) e 5 (com energia). */
export function lookAt(v: number): Look {
  const at = Math.min(5, Math.max(1, v))
  const low = Math.min(4, Math.floor(at)) as Mood
  const a = LOOKS[low]
  const b = LOOKS[(low + 1) as Mood]
  const t = at - low
  const n = (k: Exclude<keyof Look, 'mouth'>) => mix(a[k], b[k], t)
  return {
    mouth: a.mouth.map((x, i) => mix(x, b.mouth[i]!, t)),
    lidOut: n('lidOut'),
    lidIn: n('lidIn'),
    line: n('line'),
    gaze: n('gaze'),
    pupil: n('pupil'),
    left: n('left'),
    right: n('right'),
  }
}
const EYES = [66, 139]
/** Raios: ponto junto à boca e ponto de fora. Crescem de dentro para fora. */
const RAYS = [
  [20, 124, 8, 118],
  [32, 97, 21, 87],
  [49, 82, 43, 70],
  [182, 60, 190, 48],
  [196, 82, 208, 77],
]
const f = (x: number) => x.toFixed(2)
const mouthPath = (m: number[]) => {
  const p = m.map(f)
  return `M${p[0]} ${p[1]}C${p[2]} ${p[3]} ${p[4]} ${p[5]} ${p[6]} ${p[7]}L${p[8]} ${p[9]}`
}
const lidEnds = (cx: number, l: Look) => (cx < 100 ? [l.lidOut, l.lidIn] : [l.lidIn, l.lidOut])
/** O que se vê do olho: tudo o que fica abaixo da pálpebra. Recorta em vez de pintar, e serve sobre qualquer fundo. */
const openPath = (cx: number, l: Look, shut = 0) => {
  const [a, b] = lidEnds(cx, l)
  return `M${cx - 32} 68H${cx + 32}V${f(mix(b!, 68, shut))}L${cx - 32} ${f(mix(a!, 68, shut))}Z`
}
const linePath = (cx: number, l: Look) => {
  const [a, b] = lidEnds(cx, l)
  return `M${cx - 27} ${f(a!)}L${cx + 27} ${f(b!)}`
}
const rayPath = (r: number[], s: number) => `M${r[0]} ${r[1]}L${f(mix(r[0]!, r[2]!, s))} ${f(mix(r[1]!, r[3]!, s))}`

/** Como cada emoção se mexe quando ninguém lhe toca. `t` em segundos. */
const IDLE: Record<Mood, (t: number) => { y: number; turn: number; tall: number; x: number; down: number }> = {
  1: (t) => ({
    y: 5 + 2 * Math.sin(t * 1.1),
    turn: 1.6 * Math.sin(t * 0.8),
    tall: 0.985 + 0.012 * Math.sin(t * 1.1),
    x: 2 * Math.sin(t * 0.5),
    down: 0,
  }),
  // Vai adormecendo e acorda com um pequeno sobressalto.
  2: (t) => {
    const nod = (t % 4.2) / 4.2
    const fall = nod < 0.82 ? nod / 0.82 : 1 - (nod - 0.82) / 0.18
    return { y: 9 * fall * fall, turn: 4 * fall * fall, tall: 1 - 0.02 * fall, x: 0, down: 7 * fall * fall }
  },
  3: (t) => ({ y: Math.sin(t * 1.6), turn: 0, tall: 1, x: 8 * Math.tanh(4 * Math.sin(t * 0.9)), down: 0 }),
  4: (t) => ({
    y: 2.5 * Math.sin(t * 2.4),
    turn: 2 * Math.sin(t * 1.2),
    tall: 1 + 0.014 * Math.sin(t * 2.4),
    x: 3 * Math.sin(t * 0.7),
    down: 0,
  }),
  5: (t) => {
    const up = Math.abs(Math.sin(t * 3.4))
    return { y: 3 - 11 * up, turn: 3.5 * Math.sin(t * 3.4), tall: 0.95 + 0.08 * up, x: 2 * Math.sin(t * 1.7), down: 0 }
  },
}
const idleAt = (v: number, t: number) => {
  const at = Math.min(5, Math.max(1, v))
  const low = Math.min(4, Math.floor(at)) as Mood
  const a = IDLE[low](t)
  const b = IDLE[(low + 1) as Mood](t)
  const k = at - low
  return {
    y: mix(a.y, b.y, k),
    turn: mix(a.turn, b.turn, k),
    tall: mix(a.tall, b.tall, k),
    x: mix(a.x, b.x, k),
    down: mix(a.down, b.down, k),
  }
}
const still = () =>
  document.documentElement.dataset.motion === 'reduzido' ||
  !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Rosto grande e vivo: olhos atentos e o sorriso da marca.
 * `at` aceita valores entre emoções, para acompanhar o dedo.
 */
export function BigFace({
  mood,
  at,
  size = 170,
  shut,
  gaze,
}: {
  mood: Mood
  at?: number
  size?: number
  /** Fecha os olhos, ou deixa um só a espreitar. */
  shut?: 'ambos' | 'um'
  /** Para onde olha, de -1 a 1 em cada eixo. Sem isto, segue o dedo ou o rato. */
  gaze?: { x: number; y: number }
}) {
  const svg = useRef<SVGSVGElement>(null)
  const id = useId()
  const goal = useRef<number>(at ?? mood)
  // O React desenha só o primeiro instante; daí em diante quem mexe é a animação.
  const [first] = useState(() => lookAt(mood))
  useEffect(() => {
    goal.current = at ?? mood
  }, [at, mood])
  const wish = useRef({ shut, gaze })
  useEffect(() => {
    wish.current = { shut, gaze }
  }, [shut, gaze])

  useEffect(() => {
    const el = svg.current
    if (!el) return
    const all = <T extends SVGElement>(k: string) => [...el.querySelectorAll<T>(`[data-r=${k}]`)]
    const [head, mouth] = [all('head')[0]!, all('mouth')[0]!]
    const [eyes, balls, lids, lines, rays] = [all('eye'), all('ball'), all('lid'), all('line'), all('ray')]
    let v = goal.current
    let speed = 0
    let last = 0
    let start = 0
    let frame = 0
    let blinkAt = 1.4
    const look = { x: 0, y: 0, tx: 0, ty: 0, until: 0 }
    const closed = [0, 0]

    const draw = (t: number) => {
      const l = lookAt(v)
      const calm = still()
      const i = calm ? { y: 0, turn: 0, tall: 1, x: 0, down: 0 } : idleAt(v, t)
      // Estica com a velocidade, como borracha.
      const tall = i.tall * (1 + Math.max(-0.12, Math.min(0.12, speed * 0.012)))
      head.setAttribute(
        'transform',
        `translate(104 ${f(168 + i.y)})rotate(${f(i.turn)})scale(${f(2 - tall)} ${f(tall)})translate(-104 -168)`,
      )
      mouth.setAttribute('d', mouthPath(l.mouth))
      let open = 1
      if (!calm && t > blinkAt && !wish.current.shut) {
        const b = (t - blinkAt) / 0.17
        if (b >= 1) blinkAt = t + (Math.random() < 0.2 ? 0.12 : 2 + Math.random() * 2.6)
        else open = 1 - 0.92 * Math.sin(Math.PI * b)
      }
      EYES.forEach((cx, n) => {
        eyes[n]!.setAttribute('transform', `translate(0 ${f(36 * (1 - open))})scale(1 ${f(open)})`)
        const gx = Math.max(-9, Math.min(9, i.x + look.x))
        const gy = Math.max(-9, Math.min(11, l.gaze + i.down * 0.5 + look.y))
        balls[n]!.setAttribute('transform', `translate(${f(cx + gx)} ${f(33 + gy)})scale(${f(l.pupil)})`)
        const c = closed[n]!
        const heavy = {
          ...l,
          lidOut: mix(l.lidOut + i.down, 48, c),
          lidIn: mix(l.lidIn + i.down, 48, c),
          line: mix(l.line, 9, c),
        }
        lids[n]!.setAttribute('d', openPath(cx, heavy, c))
        lines[n]!.setAttribute('d', linePath(cx, heavy))
        lines[n]!.setAttribute('stroke-width', f(heavy.line))
      })
      rays.forEach((r, n) => {
        const beat = calm ? 1 : 1 + 0.13 * Math.sin(t * 5 + n)
        const s = Math.max(0, (n < 3 ? l.left : l.right) * beat)
        r.setAttribute('d', rayPath(RAYS[n]!, s))
        r.setAttribute('stroke-width', f(12 * Math.min(1, s)))
      })
    }
    const step = (now: number) => {
      start ||= now
      const t = (now - start) / 1000
      const dt = Math.min(0.032, (now - (last || now)) / 1000)
      last = now
      if (still()) {
        v = goal.current
        speed = 0
      } else {
        speed += ((goal.current - v) * 110 - speed * 14.5) * dt
        v += speed * dt
      }
      const { shut: s, gaze: g } = wish.current
      if (g) {
        look.tx = g.x * 9
        look.ty = g.y * 9
      } else if (t > look.until) look.tx = look.ty = 0
      const blind = still() ? 1 : 1 - Math.exp(-dt * 16)
      closed[0]! += ((s ? 1 : 0) - closed[0]!) * blind
      closed[1]! += ((s === 'ambos' ? 1 : 0) - closed[1]!) * blind
      const ease = 1 - Math.exp(-dt * 10)
      look.x += (look.tx - look.x) * ease
      look.y += (look.ty - look.y) * ease
      draw(t)
      frame = requestAnimationFrame(step)
    }
    const watch = (e: PointerEvent) => {
      if (still()) return
      const box = el.getBoundingClientRect()
      const dx = e.clientX - (box.left + box.width / 2)
      const dy = e.clientY - (box.top + box.height * 0.2)
      const far = Math.hypot(dx, dy) || 1
      const reach = Math.min(8, far / 14)
      look.tx = (dx / far) * reach
      look.ty = (dy / far) * reach
      look.until = (performance.now() - start) / 1000 + 1.6
    }
    frame = requestAnimationFrame(step)
    window.addEventListener('pointermove', watch, { passive: true })
    window.addEventListener('pointerdown', watch, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', watch)
      window.removeEventListener('pointerdown', watch)
    }
  }, [])

  return (
    <svg
      ref={svg}
      className={css.bigFace}
      width={(size * 212) / 170}
      height={size}
      viewBox="-6 0 224 176"
      fill="none"
      stroke="#000"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g data-r="head">
        {EYES.map((cx) => (
          <g key={cx} data-r="eye" stroke="none">
            <clipPath id={`${id}-${cx}`}>
              <path data-r="lid" d={openPath(cx, first)} />
            </clipPath>
            <g clipPath={`url(#${id}-${cx})`}>
              <ellipse cx={cx} cy="33" rx="28" ry="30" fill="#fff" />
              <g data-r="ball" transform={`translate(${cx} ${33 + first.gaze})`}>
                <circle r="16.5" fill="#000" />
                <circle cx="-7" cy="-7" r="6" fill="#fff" />
              </g>
            </g>
            <path data-r="line" d={linePath(cx, first)} stroke="#000" strokeWidth={first.line} />
          </g>
        ))}
        <path data-r="mouth" d={mouthPath(first.mouth)} strokeWidth="21" />
        {RAYS.map((r, n) => (
          <path key={n} data-r="ray" d={rayPath(r, 0)} strokeWidth="0" />
        ))}
      </g>
    </svg>
  )
}
