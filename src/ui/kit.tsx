import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
  type TextareaHTMLAttributes,
} from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon, type IconName } from './icons'
import { BrandLogo } from './brand'
import { useData } from '@/app/data'
import css from './ui.module.css'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ————— Ecrã —————
interface ScreenProps {
  tone?: 'papel' | 'sol' | 'noite'
  /** Título curto do cabeçalho; sem ele, mostra o cabeçalho com a marca. */
  top?: string
  back?: string | (() => void) | false
  action?: { icon: IconName; label: string; onClick: () => void }
  area?: boolean
  bare?: boolean
  center?: boolean
  footer?: ReactNode
  className?: string
  children: ReactNode
}
export function useBack(fallback: string) {
  const navigate = useNavigate()
  // O índice do histórico evita sair da aplicação quando a página foi aberta por ligação directa.
  return () =>
    ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0
      ? navigate(-1)
      : navigate(fallback, { replace: true })
}
export function Screen({
  tone = 'papel',
  top,
  back = '/hoje',
  action,
  area,
  bare,
  center,
  footer,
  className,
  children,
}: ScreenProps) {
  const goBack = useBack(typeof back === 'string' ? back : '/hoje')
  return (
    <main
      id="conteudo"
      tabIndex={-1}
      className={cx(css.screen, area && css.withNav, tone !== 'papel' && css[tone], className)}
    >
      <div className={css.backdrop} />
      {area && <AppHeader />}
      {!area && !bare && (
        <header className={css.top}>
          {back === false ? (
            <span />
          ) : (
            <button
              type="button"
              className={css.round}
              onClick={typeof back === 'function' ? back : goBack}
              aria-label="Voltar"
            >
              <Icon name="voltar" />
            </button>
          )}
          <p>{top}</p>
          {action && (
            <button type="button" className={css.round} onClick={action.onClick} aria-label={action.label}>
              <Icon name={action.icon} />
            </button>
          )}
        </header>
      )}
      <div className={cx(css.body, center && css.center)}>{children}</div>
      {footer && <div className={css.footer}>{footer}</div>}
    </main>
  )
}

export const initialsOf = (name: string) => {
  const w = name.trim().split(/\s+/).filter(Boolean)
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? (w.at(-1)?.[0] ?? '') : '')).toUpperCase()
}
export function AppHeader() {
  const { profile } = useData()
  const initials = initialsOf(profile.fullName || profile.name)
  return (
    <header className={css.brandTop}>
      <Link to="/hoje" className={css.brandLink} aria-label="Yet. Ir para Hoje">
        <BrandLogo width={58} />
      </Link>
      <div>
        <Link to="/perfil/lembretes" className={css.round} aria-label="Lembretes">
          <Icon name="sino" />
        </Link>
        <Link to="/perfil" className={cx(css.round, css.initials)}>
          <span className="so-leitor">O teu perfil</span>
          {profile.photo ? (
            <img src={profile.photo} alt="" className={css.photo} />
          ) : (
            initials || <Icon name="pessoa" size={20} />
          )}
        </Link>
      </div>
    </header>
  )
}

/** Recebe o foco ao mudar de página, para os leitores de ecrã anunciarem o destino. */
export function Title({ children, hero, className }: { children: ReactNode; hero?: boolean; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
    document.title = `${ref.current?.textContent?.replace(/\.$/, '') ?? 'Yet'} · Yet.`
  }, [])
  return (
    <h1 ref={ref} tabIndex={-1} className={cx(css.h1, hero && css.hero, className)}>
      {children}
    </h1>
  )
}

// ————— Acções —————
type Look = 'ink' | 'sun' | 'black'
interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  look?: Look
  icon?: IconName | null
  to?: string
  mid?: boolean
}
export function Button({
  look = 'ink',
  icon = 'seta',
  to,
  mid,
  children,
  className,
  type = 'button',
  ...rest
}: BtnProps) {
  const cls = cx(css.btn, css[look], mid && css.mid, className)
  const inner = (
    <>
      <span>{children}</span>
      {icon && !mid && <Icon name={icon} />}
    </>
  )
  return to ? (
    <Link className={cls} to={to}>
      {inner}
    </Link>
  ) : (
    <button type={type} className={cls} {...rest}>
      {inner}
    </button>
  )
}
export function LinkButton({
  to,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { to?: string }) {
  return to ? (
    <Link className={cx(css.link, className)} to={to}>
      {children}
    </Link>
  ) : (
    <button type="button" className={cx(css.link, className)} {...rest}>
      {children}
    </button>
  )
}

interface RowProps {
  icon?: IconName | ReactNode
  title: ReactNode
  sub?: ReactNode
  to?: string
  onClick?: () => void
  on?: boolean
  /** Escolha entre opções: anuncia o estado em vez de só o desenhar. */
  choice?: boolean
  end?: IconName | ReactElement | null
  className?: string
}
export function Row({ icon, title, sub, to, onClick, on, choice, end, className }: RowProps) {
  const inner = (
    <>
      <span className={css.dot}>{typeof icon === 'string' ? <Icon name={icon as IconName} /> : icon}</span>
      <span>
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </span>
      {end !== null && (typeof end === 'object' ? end : <Icon name={end ?? (on ? 'certo' : 'abrir')} />)}
    </>
  )
  const cls = cx(css.row, on && css.rowOn, className)
  if (to)
    return (
      <Link className={cls} to={to}>
        {inner}
      </Link>
    )
  if (onClick)
    return (
      <button type="button" className={cls} onClick={onClick} aria-pressed={choice ? !!on : undefined}>
        {inner}
      </button>
    )
  return <div className={cls}>{inner}</div>
}

export function Chips<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly (readonly [T, string])[]
  value: T | null
  onChange: (v: T) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector('[aria-pressed=true]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [value])
  return (
    <div ref={ref} className={css.chips} role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          className={cx(css.chip, v === value && css.chipOn)}
          aria-pressed={v === value}
          onClick={() => onChange(v)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

export function Bar({ percent, label, className }: { percent: number; label: string; className?: string }) {
  return (
    <span className={cx(css.bar, className)} role="img" aria-label={label}>
      <i style={{ width: `${percent}%` }} />
    </span>
  )
}

// ————— Campos —————
interface FieldBase {
  label: string
  error?: string
  hint?: string
  hideLabel?: boolean
  look?: 'strong' | 'large'
}
export function Field({
  label,
  error,
  hint,
  hideLabel,
  look,
  end,
  ref,
  ...input
}: FieldBase & InputHTMLAttributes<HTMLInputElement> & { end?: ReactNode; ref?: Ref<HTMLInputElement> }) {
  const id = useId()
  return (
    <div className={css.field} data-campo>
      <label htmlFor={id} className={hideLabel ? 'so-leitor' : undefined}>
        {label}
      </label>
      <div className={cx(css.box, look && css[look], error && css.boxBad)}>
        <input
          ref={ref}
          id={id}
          aria-invalid={!!error}
          aria-describedby={error || hint ? `${id}-d` : undefined}
          {...input}
        />
        {end}
      </div>
      <Describe id={`${id}-d`} error={error} hint={hint} />
    </div>
  )
}
export function Area({
  label,
  error,
  hint,
  hideLabel,
  ref,
  ...input
}: FieldBase & TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) {
  const id = useId()
  return (
    <div className={css.field}>
      <label htmlFor={id} className={hideLabel ? 'so-leitor' : undefined}>
        {label}
      </label>
      <div className={cx(css.box, error && css.boxBad)}>
        <textarea
          ref={ref}
          id={id}
          aria-invalid={!!error}
          aria-describedby={error || hint ? `${id}-d` : undefined}
          {...input}
        />
      </div>
      <Describe id={`${id}-d`} error={error} hint={hint} />
    </div>
  )
}
function Describe({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  if (error)
    return (
      <p id={id} role="alert" className={css.error}>
        {error}
      </p>
    )
  return hint ? (
    <p id={id} className={css.note}>
      {hint}
    </p>
  ) : null
}
export function Password({
  label,
  error,
  ref,
  ...rest
}: { label: string; error?: string } & InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  const [show, setShow] = useState(false)
  const [caps, setCaps] = useState(false)
  return (
    <Field
      label={label}
      error={error}
      ref={ref}
      type={show ? 'text' : 'password'}
      hint={caps && !show ? 'Tens as maiúsculas ligadas.' : undefined}
      onKeyUp={(e) => setCaps(e.getModifierState('CapsLock'))}
      {...rest}
      end={
        <button
          type="button"
          aria-pressed={show}
          aria-label={show ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
          onClick={() => setShow(!show)}
        >
          <Icon name={show ? 'olho' : 'cadeado'} />
        </button>
      }
    />
  )
}

// ————— Folha inferior —————
/** Usa <dialog>: prende o foco, fecha com Esc e devolve o foco a quem a abriu. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    const opener = document.activeElement as HTMLElement | null
    if (d && !d.open) d.showModal()
    return () => {
      d?.close()
      opener?.focus?.({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={css.sheet}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={css.sheetTop}>
        <h2 id={id} className={css.h2}>
          {title}
        </h2>
        <button type="button" className={css.round} onClick={onClose} aria-label="Fechar">
          <Icon name="fechar" />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function ConfirmDialog({
  title,
  text,
  yes,
  no = 'Cancelar',
  danger,
  onYes,
  onNo,
}: {
  title: string
  text: string
  yes: string
  no?: string
  danger?: boolean
  onYes: () => void
  onNo: () => void
}) {
  return (
    <Sheet title={title} onClose={onNo}>
      <div className={css.stack}>
        <p className={css.text}>{text}</p>
        <Button onClick={onYes} icon={danger ? 'lixo' : 'seta'}>
          {yes}
        </Button>
        <LinkButton onClick={onNo}>{no}</LinkButton>
      </div>
    </Sheet>
  )
}

export { css }
