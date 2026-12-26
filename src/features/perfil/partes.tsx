import type { ReactNode } from 'react'
import { cx, Title } from '@/ui/kit'
import { CharacterPose, type Pose } from '@/ui/brand'
import s from './definicoes.module.css'

/** Abertura das páginas de definições: o título e a personagem no mesmo cartão. */
export function Hero({ title, text, pose }: { title: string; text?: ReactNode; pose: Pose }) {
  return (
    <section className={s.hero}>
      <div>
        <Title className={s.heroTitle}>{title}</Title>
        {text && <p>{text}</p>}
      </div>
      <CharacterPose pose={pose} size={132} />
    </section>
  )
}
/** Linhas do mesmo assunto, juntas num só cartão. */
export function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className={s.section}>
      {title && <h2>{title}</h2>}
      <div className={s.group}>{children}</div>
    </section>
  )
}
export const Switch = ({ on }: { on: boolean }) => (
  <span className={cx(s.switch, on && s.switchOn)} aria-hidden="true">
    <i />
  </span>
)
