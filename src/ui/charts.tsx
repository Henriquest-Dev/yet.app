import type { CSSProperties, ReactNode } from 'react'
import { dayNum, weekOf, WEEK_LETTERS, fullDay } from '@/domain/calendar'
import type { Bar as BarData } from '@/domain/stats'
import type { Day } from '@/domain/types'
import css from './ui.module.css'

export function ProgressRing({
  ratio,
  size,
  stroke,
  track,
  color = 'var(--sol)',
  children,
  label,
}: {
  ratio: number
  size: number
  stroke: number
  track: string
  color?: string
  children?: ReactNode
  label: string
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        maxWidth: '100%',
        display: 'grid',
        placeItems: 'center',
        flex: 'none',
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{ position: 'absolute', inset: 0 }}
        role="img"
        aria-label={label}
      >
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`} fill="none" strokeWidth={stroke}>
          <circle cx={size / 2} cy={size / 2} r={r} stroke={track} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeDasharray={`${c * Math.min(1, Math.max(0, ratio))} ${c}`}
          />
        </g>
      </svg>
      <div style={{ position: 'relative', textAlign: 'center' }}>{children}</div>
    </div>
  )
}

export interface Series {
  name: string
  color: string
  bars: BarData[]
}
/** Barras de minutos. Com uma série mostra o valor em cima; com várias, empilha por meta. */
export function PeriodChart({
  series,
  onPick,
  caption,
}: {
  series: Series[]
  onPick?: (b: BarData) => void
  caption: string
}) {
  const base = series[0]?.bars ?? []
  const totals = base.map((_, i) => series.reduce((n, s) => n + (s.bars[i]?.minutes ?? 0), 0))
  const max = Math.max(15, ...totals)
  return (
    <figure>
      <figcaption className="so-leitor">{caption}</figcaption>
      <ul className={css.bars}>
        {base.map((b, i) => {
          const total = totals[i] ?? 0
          const names = series
            .filter((s) => (s.bars[i]?.minutes ?? 0) > 0)
            .map((s) => `${s.name}, ${s.bars[i]!.minutes} minutos`)
          return (
            <li key={b.from} style={{ height: '100%' }}>
              <button
                type="button"
                style={{ width: '100%' }}
                onClick={() => onPick?.(b)}
                aria-label={`${b.name}: ${total ? names.join('; ') : 'Sem registo'}`}
              >
                {total > 0 && <span>{total}</span>}
                {total === 0 ? (
                  <i className={css.none} />
                ) : (
                  <i
                    style={
                      {
                        height: 6 + (total / max) * 90,
                        background: series.length > 1 ? 'none' : undefined,
                        gridTemplateRows: series.length > 1 ? stackRows(series, i) : undefined,
                      } as CSSProperties
                    }
                  >
                    {series.length > 1 &&
                      [...series]
                        .reverse()
                        .filter((s) => (s.bars[i]?.minutes ?? 0) > 0)
                        .map((s) => <span key={s.name} style={{ background: s.color }} />)}
                  </i>
                )}
                <em>{b.label}</em>
              </button>
            </li>
          )
        })}
      </ul>
    </figure>
  )
}
const stackRows = (series: Series[], i: number) =>
  [...series]
    .reverse()
    .map((s) => s.bars[i]?.minutes ?? 0)
    .filter((n) => n > 0)
    .map((n) => `${n}fr`)
    .join(' ')

export const PALETTE = ['#FFD000', 'var(--cor-2)', 'var(--cor-3)', 'var(--cor-4)', 'var(--linha)']
export function Donut({
  parts,
  size = 124,
  children,
  label,
}: {
  parts: { value: number; color: string }[]
  size?: number
  children: ReactNode
  label: string
}) {
  const r = 50
  const c = 2 * Math.PI * r
  const total = parts.reduce((n, p) => n + p.value, 0) || 1
  return (
    <div
      style={{ position: 'relative', width: size, height: size, display: 'grid', placeItems: 'center', flex: 'none' }}
    >
      <svg
        viewBox="0 0 124 124"
        width={size}
        height={size}
        role="img"
        aria-label={label}
        style={{ position: 'absolute', inset: 0 }}
      >
        <g transform="rotate(-90 62 62)" fill="none" strokeWidth="21">
          {parts.map((p, i) => {
            const before = parts.slice(0, i).reduce((n, x) => n + x.value, 0)
            return (
              <circle
                key={i}
                cx="62"
                cy="62"
                r={r}
                style={{ stroke: p.color }}
                strokeDasharray={`${(p.value / total) * c} ${c}`}
                strokeDashoffset={(-before / total) * c}
              />
            )
          })}
        </g>
      </svg>
      <div style={{ position: 'relative', textAlign: 'center' }}>{children}</div>
    </div>
  )
}

/** Valores registados ao longo do tempo, na unidade da pessoa. */
export function LineChart({
  points,
  unit,
  format,
}: {
  points: { label: string; value: number }[]
  unit: string
  format: (n: number) => string
}) {
  const W = 311
  const H = 130
  const vals = points.map((p) => p.value)
  const lo = Math.min(...vals)
  const hi = Math.max(...vals)
  const span = hi - lo || 1
  const xy = points.map(
    (p, i) =>
      [14 + (i / Math.max(1, points.length - 1)) * (W - 28), 26 + (1 - (p.value - lo) / span) * (H - 56)] as const,
  )
  const path = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('')
  const first = points[0]!
  const last = points.at(-1)!
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      role="img"
      aria-label={`De ${format(first.value)} ${unit} em ${first.label} a ${format(last.value)} ${unit} em ${last.label}, com ${points.length} registos.`}
    >
      <path d={`${path}L${xy.at(-1)![0]} ${H - 20}L${xy[0]![0]} ${H - 20}Z`} fill="#FFD600" opacity=".18" />
      <path d={path} fill="none" stroke="#FFCA00" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {xy.map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r="4.500"
          style={{ fill: 'var(--cartao)' }}
          stroke="#FFCA00"
          strokeWidth="2.500"
        />
      ))}
      <g style={{ fill: 'var(--texto)', font: '700 12px Poppins' }}>
        <text x={xy[0]![0] - 6} y={xy[0]![1] - 11}>
          {format(first.value)}
        </text>
        <text x={xy.at(-1)![0] + 6} y={xy.at(-1)![1] - 11} textAnchor="end">
          {format(last.value)}
        </text>
      </g>
      <g style={{ fill: 'var(--suave)', font: '12px Poppins' }}>
        <text x="8" y={H - 3}>
          {first.label}
        </text>
        <text x={W - 8} y={H - 3} textAnchor="end">
          {last.label}
        </text>
      </g>
    </svg>
  )
}

const FLAT = Array.from({ length: 38 }, () => 0)
/** Onda real: os valores vêm do sinal captado. Sem sinal, mostra uma linha. */
export function Wave({ peaks, played = 0 }: { peaks: number[]; played?: number }) {
  const src = peaks.length ? resample(peaks, 38) : FLAT
  const top = Math.max(0.04, ...src)
  return (
    <div className={css.wave} aria-hidden="true">
      {src.map((p, i) => (
        <i
          key={i}
          className={played > 0 && i / 38 < played ? css.past : undefined}
          style={{ height: `${Math.max(7, (p / top) * 100)}%` }}
        />
      ))}
    </div>
  )
}
export function resample(list: number[], n: number) {
  if (list.length <= n) return [...list, ...Array.from({ length: n - list.length }, () => 0)]
  return Array.from({ length: n }, (_, i) =>
    Math.max(
      ...list.slice(
        Math.floor((i * list.length) / n),
        Math.max(Math.floor((i * list.length) / n) + 1, Math.floor(((i + 1) * list.length) / n)),
      ),
    ),
  )
}

export function WeekStrip({ today, marks }: { today: Day; marks?: (d: Day) => string | null }) {
  return (
    <ol className={css.week}>
      {weekOf(today).map((d, i) => (
        <li key={d} className={d === today ? css.now : undefined}>
          <span aria-hidden="true">{WEEK_LETTERS[i]}</span>
          <b aria-hidden="true">{dayNum(d)}</b>
          <span className="so-leitor">
            {fullDay(d)}
            {d === today ? ', hoje' : ''}
            {marks?.(d) ? `: ${marks(d)}` : ''}
          </span>
        </li>
      ))}
    </ol>
  )
}
