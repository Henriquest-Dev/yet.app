import { cx } from './kit'
import css from './jarra.module.css'

const EMPTY = 306
const FULL = 150
const BODY = 'M80 116C84 152 60 178 60 230C60 288 74 318 98 318H202C226 318 240 288 240 230C240 178 216 152 220 116Z'

function Slice({ size = 1 }: { size?: number }) {
  return (
    <g transform={`scale(${size})`}>
      <circle r="26" fill="#ff9d0a" stroke="#141414" strokeWidth={4 / size} />
      <circle r="20" fill="#fff4cc" />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <path
          key={a}
          d="M0 -4L6 -14Q5 -17 0 -17.500Q-5 -17 -6 -14Z"
          fill="#ffb01f"
          stroke="#ffb01f"
          strokeWidth="2"
          strokeLinejoin="round"
          transform={`rotate(${a})`}
        />
      ))}
    </g>
  )
}
const Wave = ({ fill, className }: { fill: string; className?: string }) => (
  <path
    className={className}
    d="M-60 0Q-40 -9 -20 0T20 0T60 0T100 0T140 0T180 0T220 0T260 0T300 0T340 0V240H-60Z"
    fill={fill}
  />
)

/** Uma laranja espreme-se para a jarra. O nível do sumo é o progresso verdadeiro do que está a ser baixado. */
export function Jarra({ ratio, pouring }: { ratio: number; pouring: boolean }) {
  const r = Math.max(0, Math.min(1, ratio))
  const y = EMPTY - r * (EMPTY - FULL)
  return (
    <svg className={css.jarra} viewBox="0 0 300 334" aria-hidden="true" fill="none">
      <defs>
        <clipPath id="dentro">
          <path d={BODY} />
        </clipPath>
      </defs>
      <ellipse cx="152" cy="324" rx="104" ry="7" fill="currentColor" opacity=".1" />

      <path d="M224 142C278 128 288 180 276 218C269 240 254 250 238 252" className={css.asaFora} />
      <path d="M224 142C278 128 288 180 276 218C269 240 254 250 238 252" className={css.asa} />

      <path d={BODY} className={css.vidro} />
      <g clipPath="url(#dentro)">
        {pouring && <path d={`M143 78H157L155 ${y + 14}H145Z`} fill="#ffc400" />}
        <g style={{ transform: `translateY(${y}px)` }}>
          <Wave fill="#ffe680" className={cx(css.onda, css.tras)} />
          {r > 0.3 && (
            <g transform="translate(103 8)">
              <g className={css.boiar}>
                <Slice />
              </g>
            </g>
          )}
          {r > 0.6 && (
            <g transform="translate(200 12)">
              <g className={cx(css.boiar, css.depois)}>
                <Slice size={0.8} />
              </g>
            </g>
          )}
          <g transform="translate(0 5)">
            <Wave fill="#ffd600" className={css.onda} />
          </g>
          {pouring && (
            <g fill="#ffd600">
              <ellipse cx="150" cy="6" rx="19" ry="8" className={css.monte} />
              {[-30, -17, 16, 31].map((x, i) => (
                <circle
                  key={x}
                  cx="150"
                  cy="0"
                  r={i % 2 ? 4 : 3}
                  className={css.gota}
                  style={{ '--x': `${x}px`, '--h': `${i % 2 ? -30 : -20}px`, animationDelay: `${i * 0.18}s` } as never}
                />
              ))}
            </g>
          )}
        </g>
        {/* Uma só sombra lisa, do lado da asa. */}
        <path
          d="M196 116C200 152 214 178 212 230C210 288 196 318 172 318H250V116Z"
          fill="#f08a00"
          opacity=".2"
          style={{ clipPath: `inset(${Math.max(0, y - 110)}px 0 0 0)` }}
        />
        {r > 0.12 &&
          [
            [112, 0, 5],
            [170, 0.6, 4],
            [138, 1.1, 3.5],
            [188, 1.5, 5],
          ].map(([x, d, size]) => (
            <circle
              key={x}
              cx={x}
              cy="300"
              r={size}
              fill="#fff"
              className={css.bolha}
              style={{ '--sobe': `${y - 278}px`, animationDelay: `${d}s` } as never}
            />
          ))}
      </g>
      <path d="M82 196C76 210 75 224 76 246M80 262V266" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
      <path d={BODY} className={css.traco} />
      <path d="M58 108Q72 116 82 116H222" className={css.traco} strokeWidth="9" />

      {pouring ? (
        <g>
          <path d="M143 78H157L156 112H144Z" fill="#ffc400" />
          <g className={css.laranja}>
            <path d="M96 66C96 32 120 10 150 10S204 32 204 66Z" fill="#ff9d0a" />
            <path d="M176 18C194 28 204 46 204 66H182C186 48 184 32 176 18Z" fill="#f08a00" />
            <path d="M112 50C115 38 123 29 134 25" stroke="#ffc766" strokeWidth="6" strokeLinecap="round" />
            <path d="M96 66C96 32 120 10 150 10S204 32 204 66" stroke="#141414" strokeWidth="5" />
            <rect x="92" y="64" width="116" height="15" rx="7.500" fill="#fff4cc" stroke="#141414" strokeWidth="5" />
            <path d="M150 9C152 -6 168 -14 184 -10C182 4 168 12 150 9Z" className={css.folha} />
          </g>
        </g>
      ) : (
        <g className={css.fim}>
          <g transform="translate(212 104)">
            <Slice size={1.15} />
          </g>
          <path d="M122 214V228M168 214V228M116 246C130 272 166 270 180 240H168" className={css.sorriso} />
          <path d="M36 66V86M26 76H46M262 36V58M251 47H273M88 40V52M82 46H94" className={css.brilho} />
        </g>
      )}
    </svg>
  )
}
