import { useRef, useState, type PointerEvent } from 'react'
import { Icon } from '@/ui/icons'
import { css, Field, LinkButton } from '@/ui/kit'
import s from './hoje.module.css'

export const TIMES = [2, 5, 10, 15, 20, 30, 45, 60]

/** Selector de duração em roda: setas, deslize, teclado ou outro valor escrito. */
export function TimePicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const list = TIMES.includes(value) ? TIMES : [...TIMES, value].sort((a, b) => a - b)
  const i = list.indexOf(value)
  const prev = list[i - 1]
  const next = list[i + 1]
  const [custom, setCustom] = useState(false)
  const from = useRef<number | null>(null)
  const go = (n: number | undefined) => n && onChange(n)
  const move = (e: PointerEvent) => {
    if (from.current === null) return
    const d = e.clientY - from.current
    if (Math.abs(d) < 34) return
    from.current = e.clientY
    go(d > 0 ? prev : next)
  }
  return (
    <div>
      <div
        className={s.dial}
        role="group"
        aria-label="Duração da sessão"
        onPointerDown={(e) => {
          from.current = e.clientY
        }}
        onPointerMove={move}
        onPointerUp={() => {
          from.current = null
        }}
        onPointerLeave={() => {
          from.current = null
        }}
      >
        <div className={s.nums}>
          {prev ? (
            <button type="button" onClick={() => go(prev)} aria-label={`${prev} minutos`}>
              {prev}
            </button>
          ) : (
            <span className={s.gap} />
          )}
          <p aria-live="polite">
            {value}
            <small>min</small>
          </p>
          {next ? (
            <button type="button" onClick={() => go(next)} aria-label={`${next} minutos`}>
              {next}
            </button>
          ) : (
            <span className={s.gap} />
          )}
        </div>
        <div className={s.ticks}>
          <i />
          <div className={s.pill}>
            <button type="button" onClick={() => go(prev)} disabled={!prev} aria-label="Menos tempo">
              <Icon name="cima" />
            </button>
            <button type="button" onClick={() => go(next)} disabled={!next} aria-label="Mais tempo">
              <Icon name="baixo" />
            </button>
          </div>
          <i />
        </div>
      </div>
      {custom ? (
        <Field
          label="Outro tempo, em minutos"
          type="number"
          inputMode="numeric"
          min={1}
          max={240}
          defaultValue={value}
          onChange={(e) => {
            const n = Math.round(Number(e.target.value))
            if (n >= 1 && n <= 240) onChange(n)
          }}
        />
      ) : (
        <LinkButton className={css.note} onClick={() => setCustom(true)}>
          Escrever outro tempo
        </LinkButton>
      )}
    </div>
  )
}
