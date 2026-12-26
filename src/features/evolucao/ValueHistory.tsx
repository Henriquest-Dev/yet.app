import { LineChart } from '@/ui/charts'
import { css } from '@/ui/kit'
import { shortDay } from '@/domain/calendar'
import { num } from '@/domain/progress'
import type { RecordItem } from '@/domain/types'

/** Histórico de um valor. Unidades diferentes nunca entram na mesma linha. */
export function ValueHistory({ records }: { records: RecordItem[] }) {
  const unit = records.find((r) => r.type === 'valor')?.unit
  const list = records
    .filter((r) => r.type === 'valor' && r.unit === unit && r.value !== null)
    .slice(0, 12)
    .reverse()
  if (!unit || list.length < 2) return null
  return (
    <section className={css.card}>
      <h2 className={css.h2} style={{ marginBottom: 6 }}>
        Histórico de {unit === 'página' ? 'páginas' : unit}
      </h2>
      <LineChart unit={unit} format={num} points={list.map((r) => ({ label: shortDay(r.day), value: r.value! }))} />
    </section>
  )
}
