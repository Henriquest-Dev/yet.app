import aviao from '@/assets/aviao.webp'
import falar from '@/assets/falar.webp'
import descanso from '@/assets/descanso.webp'
import conquista from '@/assets/conquista.webp'
import type { Mood } from '@/domain/types'
import css from './ui.module.css'

/** Lettering oficial, com os traçados do ficheiro da marca. */
export function BrandLogo({ width = 58, className }: { width?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={width}
      height={(width * 566) / 665}
      viewBox="0 0 665 566"
      role="img"
      aria-label="Yet."
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g stroke="currentColor">
        <path
          strokeWidth="47"
          d="M71 32C-30 243 160 270 236 37C212 154 189 313 110 379C39 438 -2 371 62 313C166 218 297 278 361 209C407 157 351 113 302 164C236 234 288 360 401 278C477 222 480 145 510 55C456 204 449 303 501 305C529.67 308.33 555 290 577 250M429 158C483 158 544.33 150 613 134"
        />
        <circle cx="627" cy="287" r="30" fill="currentColor" stroke="none" />
      </g>
      <g stroke="#FFCA00">
        <path strokeWidth="46" d="M234 464C286 573 463 548 474 405L423 405" />
        <path strokeWidth="27" d="M138 461L168 475M166 411L191 434M216 378L230 406" />
      </g>
    </svg>
  )
}

export function BrandIcon({ size = 118 }: { size?: number }) {
  return <img src={`${import.meta.env.BASE_URL}marca/Icone.svg`} width={size} height={size} alt="" />
}

const POSES = { aviao, falar, descanso, conquista }
export type Pose = keyof typeof POSES
/** Margens transparentes de cada folha, para alinhar pela figura e não pela tela. */
const TRIM: Record<Pose, [x: number, y: number, w: number, h: number]> = {
  aviao: [42, 28, 578, 589],
  falar: [73, 70, 481, 537],
  descanso: [36, 54, 579, 557],
  conquista: [79, 15, 478, 584],
}
/** Cada figura mexe-se à sua maneira: voa, conversa, respira ou festeja. */
const LIFE: Record<Pose, string | undefined> = {
  aviao: css.float,
  falar: css.talk,
  descanso: css.breathe,
  conquista: css.cheer,
}
/** Decorativa: os leitores de ecrã ignoram-na. */
export function CharacterPose({ pose, size, className }: { pose: Pose; size?: number; className?: string }) {
  if (!size)
    return (
      <img className={`${css.pose} ${className ?? ''}`} src={POSES[pose]} alt="" aria-hidden="true" draggable={false} />
    )
  const [x, y, w, h] = TRIM[pose]
  return (
    <div
      className={`${css.poseBox} ${LIFE[pose] ?? ''} ${className ?? ''}`}
      data-aviao={pose === 'aviao' || undefined}
      style={{ width: (size * w) / 627, height: (size * h) / 627 }}
      aria-hidden="true"
    >
      <img
        className={css.pose}
        src={POSES[pose]}
        alt=""
        draggable={false}
        style={{
          width: size,
          height: size,
          maxWidth: 'none',
          transform: `translate(${(-x / 627) * 100}%, ${(-y / 627) * 100}%)`,
        }}
      />
    </div>
  )
}

export const MOODS: Record<Mood, { name: string; feel: string; today: string; hint: string }> = {
  1: { name: 'Em baixo', feel: 'Estou em baixo', today: 'Hoje estás em baixo.', hint: 'Podemos fazer pouco, ou nada.' },
  2: {
    name: 'Sem energia',
    feel: 'Estou sem energia',
    today: 'Hoje estás sem energia.',
    hint: 'Podemos fazer só duas frases.',
  },
  3: { name: 'Razoável', feel: 'Estou razoável', today: 'Hoje estás razoável.', hint: 'Escolhe o tempo que te serve.' },
  4: { name: 'Bem', feel: 'Estou bem', today: 'Hoje estás bem.', hint: 'Mantemos o teu ritmo?' },
  5: { name: 'Com energia', feel: 'Estou com energia', today: 'Hoje estás com energia.', hint: 'Queres aproveitar?' },
}
export const MOOD_LIST: Mood[] = [1, 2, 3, 4, 5]

/** Rosto de linha: o sorriso da marca a mudar com o estado. */
const LINE: Record<Mood, { eyes: string; mouth: string }> = {
  1: { eyes: 'M31 25V36M69 25V36', mouth: 'M28 63C46.67 47.67 65.33 48 84 64H77' },
  2: { eyes: 'M22 36H36M64 36H78', mouth: 'M28 63C46.67 57 65.33 57.33 84 64H77' },
  3: { eyes: 'M31 25V36M69 25V36', mouth: 'M28 63H84' },
  4: { eyes: 'M31 25V36M69 25V36', mouth: 'M28 63C46.67 82.33 65.33 80 84 56H77' },
  5: {
    eyes: 'M22 36C27.33 26 32.67 26 38 36M62 36C67.33 26 72.67 26 78 36',
    mouth: 'M28 63C46.67 89.67 65.33 85.67 84 51H77',
  },
}
export function LineFace({ mood, size = 38 }: { mood: Mood; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      stroke="currentColor"
      strokeWidth="8"
      strokeLinecap="round"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      <path d={LINE[mood].eyes} />
      <path d={`M16 56H21${LINE[mood].mouth}`} />
    </svg>
  )
}

const TILE: Record<Mood, string> = { 1: '#FF5C4D', 2: '#FFA62E', 3: '#FFDB1F', 4: '#FFD21A', 5: '#FFD21A' }
export function MoodTile({ mood }: { mood: Mood }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width="46"
      height="46"
      fill="none"
      stroke="#141414"
      strokeWidth="2.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <rect x="1" y="1" width="46" height="46" rx="13" fill={TILE[mood]} stroke="none" />
      <g className={css.tileFace} data-mood={mood}>
        {mood === 1 && (
          <>
            <path d="M12 17L18 20M36 17L30 20M15.5 35C18 28.500 30 28.500 32.500 35" />
            <circle cx="17.500" cy="22" r="1.700" fill="#141414" />
            <circle cx="30.500" cy="22" r="1.700" fill="#141414" />
          </>
        )}
        {mood === 2 && <path d="M16.500 15V20.500M31.500 15V20.500M15 34.500C18 28.500 30 28.500 33 34.500" />}
        {mood === 3 && <path d="M16.500 15V20.500M31.500 15V20.500M15 31.500H33" />}
        {mood === 4 && (
          <>
            <path d="M16.500 13V19M31.500 13V19" strokeWidth="4.200" />
            <path d="M13 26H35C34 36 29 39 24 39S14 36 13 26Z" fill="#141414" strokeWidth="1.500" />
            <path d="M16.500 26.800H31.500V29.500H16.500Z" fill="#fff" stroke="none" />
            <path
              d="M18.500 36C21 32.500 27 32.500 29.500 36C26 38.500 22 38.500 18.500 36Z"
              fill="#FF4B3A"
              stroke="none"
            />
          </>
        )}
        {mood === 5 && (
          <>
            <path
              d="M16 23C5 15.500 11.500 8.500 16 13C20.500 8.500 27 15.500 16 23ZM34 23C23 15.500 29.500 8.500 34 13C38.500 8.500 45 15.500 34 23Z"
              fill="#FF3B2F"
              stroke="none"
              transform="translate(-1 1)"
            />
            <path d="M14 28.500H34C33 37 29 39.500 24 39.500S15 37 14 28.500Z" fill="#141414" strokeWidth="1.500" />
            <path d="M18.500 37C21 33.500 27 33.500 29.500 37C26 39 22 39 18.500 37Z" fill="#FF4B3A" stroke="none" />
          </>
        )}
      </g>
    </svg>
  )
}
