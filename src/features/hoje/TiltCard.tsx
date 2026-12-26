import { CharacterPose } from '@/ui/brand'
import { Icon } from '@/ui/icons'
import { css, cx } from '@/ui/kit'
import { KIND_POSE } from '../shared'
import type { GoalView } from '@/app/data'
import s from './hoje.module.css'

/** Cartão do próximo passo: a mesma composição para todas as metas, com o conteúdo de cada uma. */
export function NextStepCard({
  view,
  title,
  meta,
  onGo,
  goLabel,
  heading = 'h2',
  low,
}: {
  view: GoalView
  title: string
  meta: string
  onGo: () => void
  goLabel: string
  heading?: 'h1' | 'h2'
  low?: boolean
}) {
  const { goal, progress } = view
  const H = heading
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length))
  const size = title.length > 46 || longest > 13 ? s.xlong : title.length > 27 || longest > 9 ? s.long : ''
  const eyebrow = goal.kind === 'ingles' && /entrevista/i.test(goal.title) ? 'Inglês • Entrevista' : goal.label
  return (
    <section className={s.wrap} aria-label={`Próximo passo: ${goal.title}`}>
      <div className={s.behind} />
      <div className={cx(s.tilt, low && s.low)}>
        <div className={s.top}>
          <p className={css.eyebrow}>{eyebrow}</p>
          <b>{progress.percent === null ? '' : `${progress.percent}%`}</b>
        </div>
        {progress.percent === null ? (
          <div style={{ height: 18 }} />
        ) : (
          <div className={s.line}>
            <i style={{ width: `${progress.percent}%` }} />
          </div>
        )}
        <H className={cx(s.title, size)}>{title}</H>
        <p className={s.meta}>{meta}</p>
        <button type="button" className={s.go} onClick={onGo} aria-label={goLabel}>
          <Icon name="seta" size={24} />
        </button>
      </div>
      <CharacterPose pose={KIND_POSE[goal.kind]} className={s.girl} />
    </section>
  )
}
