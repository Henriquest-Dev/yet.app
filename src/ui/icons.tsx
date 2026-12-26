import type { ReactElement } from 'react'

/** Ícones do desenho original: grelha de 24, traço de 1,85. */
const P = {
  seta: <path d="M4 12H20M13 5L20 12L13 19" />,
  voltar: <path d="M20 12H4M11 5L4 12L11 19" />,
  fechar: <path d="M5 5L19 19M5 19L19 5" />,
  abrir: <path d="M9 6L15 12L9 18" />,
  cima: <path d="M6 15L12 9L18 15" />,
  baixo: <path d="M6 9L12 15L18 9" />,
  baixar: <path d="M12 3V15M6 10L12 16L18 10M4 21H20" />,
  certo: <path d="M4 12L10 18L21 6" />,
  mais: <path d="M12 4V20M4 12H20" />,
  pausa: <path d="M8 5V19M16 5V19" />,
  tocar: <path d="M6 3L20 12L6 21Z" />,
  casa: <path d="M3 10.5L12 3L21 10.5V21H15V14H9V21H3Z" />,
  alvo: <path d="M21 12A9 9 0 1 1 15.4 3.65M17 12A5 5 0 1 1 12 7M12 12L21 3M17 3V7H21" />,
  barras: <path d="M4 21V13M12 21V4M20 21V9" />,
  pessoa: (
    <>
      <circle cx="12" cy="7" r="4" />
      <path d="M4 21C4 11.7 20 11.7 20 21" />
    </>
  ),
  sino: <path d="M3 17H21C19.67 15.67 19 13.33 19 10A7 7 0 0 0 5 10C5 13.33 4.33 15.67 3 17ZM10 21H14" />,
  microfone: (
    <>
      <rect x="9" y="3" width="6" height="12" rx="3" />
      <path d="M5 11V12A7 7 0 0 0 19 12V11M12 19V22" />
    </>
  ),
  lapis: <path d="M3 21L5 15L17 3L21 7L9 19ZM14 6L18 10" />,
  livro: (
    <path d="M12 6C8.67 4 5.33 3.67 2 5V19C5.33 17.67 8.67 18 12 20C15.33 18 18.67 17.67 22 19V5C18.67 3.67 15.33 4 12 6V20" />
  ),
  relogio: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7V12L16 14" />
    </>
  ),
  estrela: (
    <path d="M12 2C12.67 8 16 11.33 22 12C16 12.67 12.67 16 12 22C11.33 16 8 12.67 2 12C8 11.33 11.33 8 12 2Z" />
  ),
  cadeado: <path d="M5 10H19V21H5ZM8 10V7A4 4 0 0 1 16 7V10" />,
  camara: (
    <>
      <path d="M2 6H8L10 3H14L16 6H22V20H2Z" />
      <circle cx="12" cy="13" r="4" />
    </>
  ),
  olho: (
    <>
      <path d="M2 12C6 5.5 18 5.5 22 12C18 18.5 6 18.5 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  codigo: <path d="M8 6L2 12L8 18M16 6L22 12L16 18" />,
  lixo: <path d="M4 7H20M9 7V4H15V7M6 7L7 21H17L18 7" />,
  conversa: (
    <path d="M12 3.5C6.500 3.500 2.500 6.900 2.500 11.300C2.500 13.700 3.700 15.800 5.600 17.200L4.800 21L9 18.800C10 19 11 19.100 12 19.100C17.500 19.100 21.500 15.700 21.500 11.300S17.500 3.500 12 3.500ZM8 10V12M16 10V12M9.500 14.200C11 15.600 13.500 15.500 15 13.700" />
  ),
  lua: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4A7 7 0 0 0 20 14.5Z" />,
} satisfies Record<string, ReactElement>
export type IconName = keyof typeof P

export function Icon({ name, size = 23 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {P[name]}
    </svg>
  )
}
