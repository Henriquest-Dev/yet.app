import { useCallback, useEffect, useRef, useState, type FormEventHandler, type ReactNode } from 'react'
import { useBack } from '@/ui/kit'
import { css, cx } from '@/ui/kit'
import { BrandLogo } from '@/ui/brand'
import { BigFace } from '@/ui/face'
import { Icon } from '@/ui/icons'
import s from './acesso.module.css'

/** Em que ponto está o pedido. O rosto e o botão contam a mesma história. */
export type Phase = 'pronto' | 'espera' | 'erro' | 'certo'
type Look = { shut?: 'ambos' | 'um'; gaze?: { x: number; y: number } }

/** O que a pessoa está a preencher decide para onde o rosto olha, e quando fecha os olhos. */
function lookFrom(form: HTMLElement | null): Look {
  const el = document.activeElement
  if (!form || !el || !form.contains(el)) return {}
  const input = el.closest('[data-campo]')?.querySelector('input')
  if (!input) return { gaze: { x: 0, y: 0.9 } }
  if (input.autocomplete.includes('password')) return { shut: input.type === 'password' ? 'ambos' : 'um' }
  return { gaze: { x: Math.min(1, input.value.length / 13 - 1), y: 1 } }
}

interface Props {
  title: string
  text?: ReactNode
  back?: string | false
  phase?: Phase
  /** Muda a cada erro, para o rosto voltar a abanar. */
  failures?: number
  onSubmit?: FormEventHandler
  children?: ReactNode
  footer?: ReactNode
  /** Continua o ecrã anterior: nada volta a entrar em cena. */
  steady?: boolean
}
export function Acesso({
  title,
  text,
  back = '/',
  phase = 'pronto',
  failures = 0,
  onSubmit,
  children,
  footer,
  steady,
}: Props) {
  const goBack = useBack(typeof back === 'string' ? back : '/')
  const form = useRef<HTMLFormElement>(null)
  const [look, setLook] = useState<Look>({})
  const read = useCallback(() => requestAnimationFrame(() => setLook(lookFrom(form.current))), [])
  useEffect(() => {
    // Com o teclado aberto, o campo fica à vista sem esconder o rosto todo.
    document.documentElement.style.setProperty('scroll-padding-bottom', '24px')
    return () => void document.documentElement.style.removeProperty('scroll-padding-bottom')
  }, [])
  const watching = phase === 'pronto' || phase === 'espera'
  return (
    <main id="conteudo" tabIndex={-1} className={cx(s.page, steady && s.steady)}>
      <div className={s.hero}>
        <div className={s.bar}>
          {back === false ? (
            <span />
          ) : (
            <button type="button" className={css.round} onClick={goBack} aria-label="Voltar">
              <Icon name="voltar" />
            </button>
          )}
          <BrandLogo width={58} />
          <span />
        </div>
        <div key={failures} className={cx(s.face, failures > 0 && s.no, phase === 'certo' && s.yes)}>
          <BigFace
            mood={phase === 'erro' ? 2 : phase === 'certo' ? 5 : 4}
            size={132}
            shut={watching ? look.shut : undefined}
            gaze={watching ? look.gaze : undefined}
          />
        </div>
      </div>
      <form
        ref={form}
        className={s.card}
        onSubmit={onSubmit ?? ((e) => e.preventDefault())}
        onFocus={read}
        onBlur={read}
        onInput={read}
        onClick={read}
        noValidate
      >
        <h1 className={cx(css.h1, s.title)}>{title}</h1>
        {text && <p className={css.text}>{text}</p>}
        {children}
        {footer && <div className={s.footer}>{footer}</div>}
      </form>
    </main>
  )
}

/** Botão que se transforma: rótulo, espera e certo, sempre do mesmo tamanho. */
export function Enviar({ phase, children, waiting }: { phase: Phase; children: string; waiting: string }) {
  const busy = phase === 'espera' || phase === 'certo'
  return (
    <button type="submit" className={cx(css.btn, css.ink, s.send)} data-phase={phase} disabled={busy}>
      <span className={s.label}>{busy ? waiting : children}</span>
      <span className={s.mark} aria-hidden="true">
        {phase === 'certo' ? (
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.6">
            <path className={s.tick} d="M4 12.5L10 18L20.5 6.5" pathLength="1" strokeLinecap="round" />
          </svg>
        ) : busy ? (
          <span className={s.wait}>
            <i />
            <i />
            <i />
          </span>
        ) : (
          <Icon name="seta" />
        )}
      </span>
    </button>
  )
}

const TOO_EASY = /^(.)\1+$|^(?:0?123456789?0?|12345678|password|qwerty|abcdefgh|palavrapasse|senha)/i
/** De 0 a 4. É só uma ajuda: quem decide se aceita é o servidor, que recusa as que já andam em listas divulgadas. */
export function strengthOf(p: string) {
  if (p.length < 8) return 0
  if (TOO_EASY.test(p)) return 1
  const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter((r) => r.test(p)).length
  return Math.min(4, 1 + (p.length >= 11 ? 1 : 0) + (p.length >= 15 ? 1 : 0) + (kinds >= 3 ? 1 : 0))
}
const WORDS = ['Faltam caracteres', 'Fácil de adivinhar', 'Razoável', 'Boa', 'Forte']
export function Forca({ value }: { value: string }) {
  const n = strengthOf(value)
  return (
    <div className={cx(s.force, value && s.forceOn)} data-n={value ? n : undefined}>
      <div className={s.meter} aria-hidden="true">
        {[1, 2, 3, 4].map((k) => (
          <i key={k} className={cx(value.length > 0 && n >= k && s.full)} />
        ))}
      </div>
      <p role="status">{value ? WORDS[n] : 'Pelo menos 8 caracteres. Uma frase curta serve bem.'}</p>
    </div>
  )
}
/** Sinal de que o campo está bem preenchido. */
export const Bem = ({ on }: { on: boolean }) => (
  <span className={cx(s.good, on && s.goodOn)} aria-hidden="true">
    <Icon name="certo" size={16} />
  </span>
)
/** Faixa em movimento enquanto os dados chegam. */
export const AAbrir = () => <div className={s.opening} aria-hidden="true" />
