import { cx } from './kit'
import css from './jarra.module.css'

const CX = 146
const EMPTY = 336
const FULL = 134
/** Perfil do vidro, em duas curvas: gargalo e barriga. */
const SIDE = [
  [
    [72, 88],
    [73, 128],
    [47, 158],
    [46, 222],
  ],
  [
    [46, 222],
    [45, 288],
    [58, 334],
    [82, 346],
  ],
] as const
const at = (p: readonly (readonly [number, number])[], t: number, axis: 0 | 1) => {
  const u = 1 - t
  return u * u * u * p[0]![axis] + 3 * u * u * t * p[1]![axis] + 3 * u * t * t * p[2]![axis] + t * t * t * p[3]![axis]
}
/** Meia largura do interior a uma certa altura: a superfície do sumo abre e fecha com a jarra. */
function halfWidth(y: number) {
  const curve = y < 222 ? SIDE[0] : SIDE[1]
  let a = 0
  let b = 1
  for (let i = 0; i < 18; i++) {
    const m = (a + b) / 2
    if (at(curve, m, 1) < y) a = m
    else b = m
  }
  return CX - at(curve, a, 0) - 6
}
const right = (x: number) => 2 * CX - x
const GLASS = `M72 88C73 128 47 158 46 222C45 288 58 334 82 346Q${CX} 364 ${right(82)} 346C${right(58)} 334 ${right(45)} 288 ${right(46)} 222C${right(47)} 158 ${right(73)} 128 ${right(72)} 88`
const INSIDE = `M78 88C79 130 53 160 52 222C51 284 63 327 86 337Q${CX} 354 ${right(86)} 337C${right(63)} 327 ${right(51)} 284 ${right(52)} 222C${right(53)} 160 ${right(79)} 130 ${right(78)} 88Z`

const Slice = () => (
  <>
    <circle r="27" fill="#f98a00" />
    <circle r="24" fill="#fff0bf" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
      <path
        key={a}
        d="M0 -4.5L5.8 -17Q5.600 -20.500 0 -21Q-5.600 -20.500 -5.800 -17Z"
        stroke="url(#gomo)"
        strokeWidth="1.500"
        strokeLinejoin="round"
        fill="url(#gomo)"
        transform={`rotate(${a})`}
      />
    ))}
    <path d="M-20 -13A24 24 0 0 1 -4 -23.500" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" opacity=".8" />
  </>
)

/** O sumo cai numa jarra de vidro. O nível é o progresso verdadeiro do que está a ser baixado. */
export function Jarra({ ratio, pouring }: { ratio: number; pouring: boolean }) {
  const r = Math.max(0, Math.min(1, ratio))
  const y = EMPTY - r * (EMPTY - FULL)
  const rx = halfWidth(y)
  const ry = 4 + rx * 0.135
  const wet = r > 0.005
  return (
    <svg className={css.jarra} viewBox="0 0 320 384" aria-hidden="true" fill="none">
      <defs>
        <linearGradient id="sumo" x1="0" y1={y} x2="0" y2="350" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffd21a" />
          <stop offset=".55" stopColor="#ffb300" />
          <stop offset="1" stopColor="#f58a00" />
        </linearGradient>
        <linearGradient id="volume">
          <stop offset="0" stopColor="#c85f00" stopOpacity=".5" />
          <stop offset=".2" stopColor="#ff9d00" stopOpacity="0" />
          <stop offset=".34" stopColor="#fff3a8" stopOpacity=".5" />
          <stop offset=".5" stopColor="#ffd84a" stopOpacity="0" />
          <stop offset=".82" stopColor="#e07a00" stopOpacity=".1" />
          <stop offset="1" stopColor="#c85f00" stopOpacity=".55" />
        </linearGradient>
        <radialGradient id="topo" cx=".42" cy=".4" r=".7">
          <stop offset="0" stopColor="#fff6b8" />
          <stop offset=".55" stopColor="#ffe04d" />
          <stop offset="1" stopColor="#ffbe0a" />
        </radialGradient>
        <linearGradient id="fio" x1="137" x2="155" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#f39200" />
          <stop offset=".35" stopColor="#ffe46b" />
          <stop offset=".6" stopColor="#ffc814" />
          <stop offset="1" stopColor="#ee8b00" />
        </linearGradient>
        <linearGradient id="surgir" x1="0" x2="0" y1="0" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#000" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <mask id="desvanecer" maskUnits="userSpaceOnUse" x="0" y="0" width="320" height="384">
          <rect width="320" height="384" fill="url(#surgir)" />
        </mask>
        <radialGradient id="gomo" cx="0" cy="-6" r="19" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffc93d" />
          <stop offset="1" stopColor="#ff9a0a" />
        </radialGradient>
        <linearGradient id="vidro">
          <stop offset="0" className={css.borda} stopOpacity=".34" />
          <stop offset=".13" className={css.borda} stopOpacity=".03" />
          <stop offset=".5" className={css.borda} stopOpacity="0" />
          <stop offset=".87" className={css.borda} stopOpacity=".03" />
          <stop offset="1" className={css.borda} stopOpacity=".38" />
        </linearGradient>
        <radialGradient id="pluma">
          <stop offset="0" stopColor="#fffbd0" stopOpacity=".85" />
          <stop offset="1" stopColor="#fff3a0" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="luz">
          <stop offset="0" stopColor="#ffb700" stopOpacity=".6" />
          <stop offset="1" stopColor="#ffb700" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sombra">
          <stop offset="0" stopColor="#000" stopOpacity=".26" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <clipPath id="dentro">
          <path d={INSIDE} />
        </clipPath>
        <clipPath id="mergulhado">
          <path d={`M0 ${y}H320V384H0Z`} />
        </clipPath>
      </defs>

      <ellipse cx={CX + 6} cy="357" rx="122" ry="17" fill="url(#sombra)" />
      <ellipse cx={CX + 14} cy="361" rx="132" ry="19" fill="url(#luz)" opacity={r} />

      {/* Asa: um tubo de vidro, com luz por dentro. */}
      <g strokeLinecap="round">
        <path d="M224 118C284 96 304 150 292 206C284 246 262 268 236 270" className={css.asaFora} strokeWidth="19" />
        <path d="M224 118C284 96 304 150 292 206C284 246 262 268 236 270" className={css.asa} strokeWidth="15" />
        <path d="M238 110C280 100 296 146 287 198" stroke="#fff" strokeWidth="4" opacity=".9" />
      </g>

      {/* Fundo do gargalo */}
      <ellipse cx={CX} cy="88" rx="74" ry="15" className={css.boca} />
      <path d={GLASS} className={css.corpo} />

      <g className={cx(pouring && css.balanco)}>
        <g clipPath="url(#dentro)">
          {wet && (
            <>
              <rect x="30" y={y} width="232" height={384 - y} fill="url(#sumo)" />
              <rect x="50" y={y} width="192" height={384 - y} fill="url(#volume)" />
              <ellipse cx={CX} cy="338" rx="66" ry="12" fill="#ffd977" opacity=".45" />
              <g clipPath="url(#mergulhado)">
                {pouring && <ellipse cx={CX} cy={y + 14} rx="34" ry="62" fill="url(#pluma)" />}
                {[
                  [112, 0, 4],
                  [132, 0.5, 3],
                  [158, 0.9, 5],
                  [178, 0.3, 3],
                  [146, 1.3, 3.5],
                  [96, 1.1, 2.5],
                ].map(([x, delay, size]) => (
                  <circle
                    key={x}
                    cx={x}
                    cy={Math.min(332, y + 74)}
                    r={size}
                    fill="#fff7c9"
                    stroke="#fff"
                    strokeOpacity=".8"
                    className={cx(css.bolha, !pouring && css.calma)}
                    style={{ animationDelay: `${delay}s` }}
                  />
                ))}
              </g>
              <ellipse cx={CX} cy={y} rx={rx} ry={ry} fill="url(#topo)" />
              <path
                d={`M${CX - rx} ${y}A${rx} ${ry} 0 0 0 ${CX + rx} ${y}`}
                stroke="#fff8cf"
                strokeWidth="2.500"
                opacity=".9"
              />
              {r > 0.22 && (
                <>
                  <g transform={`translate(${CX - rx * 0.5} ${y + 1}) scale(1 .5)`}>
                    <g className={css.boiar}>
                      <Slice />
                    </g>
                  </g>
                  {r > 0.5 && (
                    <g transform={`translate(${CX + rx * 0.54} ${y + 3}) scale(.8 .4) rotate(24)`}>
                      <g className={css.boiar} style={{ animationDelay: '-.9s' }}>
                        <Slice />
                      </g>
                    </g>
                  )}
                </>
              )}
              {pouring &&
                [0, 0.45, 0.9].map((d) => (
                  <ellipse
                    key={d}
                    cx={CX}
                    cy={y}
                    rx={rx * 0.72}
                    ry={ry * 0.72}
                    stroke="#fff"
                    strokeWidth="2"
                    className={css.anel}
                    style={{ animationDelay: `${d}s` }}
                  />
                ))}
            </>
          )}
        </g>
      </g>

      {pouring && (
        <g>
          <g mask="url(#desvanecer)">
            <path
              d={`M137 0C138 60 141 110 141 ${y + 2}Q${CX} ${y + 6} 151 ${y + 2}C151 110 154 60 155 0Z`}
              fill="url(#fio)"
            />
            <path
              d={`M143 0C144 60 144.500 110 144.500 ${y}`}
              stroke="#fffbe0"
              strokeWidth="2.500"
              strokeLinecap="round"
              className={css.corrente}
            />
          </g>
          <ellipse cx={CX} cy={y + 2} rx="13" ry="4.500" fill="#fffbe0" className={css.espuma} />
          {[-26, -14, 13, 27].map((x, i) => (
            <circle
              key={x}
              cx={CX}
              cy={y - 2}
              r={i % 2 ? 2.6 : 3.4}
              fill="#ffc31a"
              className={css.gota}
              style={{ '--x': `${x}px`, '--h': `${i % 2 ? -26 : -17}px`, animationDelay: `${i * 0.17}s` } as never}
            />
          ))}
        </g>
      )}

      {/* Frente do vidro: volume, base grossa e reflexos. */}
      <path d={`${GLASS}A74 15 0 0 1 72 88Z`} fill="url(#vidro)" />
      <path d="M72 336Q146 366 220 336Q214 346 210 346Q146 364 82 346Q78 345 72 336Z" fill="#fff" opacity=".5" />
      <path d={GLASS} className={css.linha} />
      <path d="M72 88A74 15 0 0 0 220 88" className={css.beico} strokeWidth="6" strokeLinecap="round" />
      <path d="M78 91A70 13 0 0 0 150 101" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" />
      <path
        d="M80 126C80 150 62 170 61 222C60 256 63 284 69 304"
        stroke="#fff"
        strokeWidth="7"
        strokeLinecap="round"
        opacity=".75"
      />
      <path d="M94 142C92 158 80 178 78 204" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".55" />
      <path d="M222 184C232 208 233 262 222 304" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".5" />

      {!pouring && (
        <g className={css.enfeite}>
          <g transform="translate(212 82) rotate(14)">
            <Slice />
          </g>
          <path d="M34 70V88M25 79H43M268 40V62M257 51H279M58 34V44M53 39H63" className={css.brilho} />
        </g>
      )}
    </svg>
  )
}
