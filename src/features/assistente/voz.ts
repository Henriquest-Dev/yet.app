import { NATIVE } from '@/platform/native'
import { AssistantError, openSpeech, openVoice, troubleOf, type Trouble } from './servidor'

/** Junta o que se ouviu até a pessoa se calar. Separado do som para se poder testar. */
export function turnTaker(
  onText: (t: string) => void,
  /** `other` é outra leitura da mesma frase: por vezes a primeira impressão estava mais certa. */
  onTurn: (t: string, other?: string) => void,
  pause = 1000,
) {
  let said = ''
  let draft = ''
  let other = ''
  let timer = 0
  const wait = () => {
    clearTimeout(timer)
    timer = window.setTimeout(() => {
      const t = said.trim()
      const alt = `${other} ${draft}`.trim()
      said = other = draft = ''
      if (t) onTurn(t, alt && alt !== t ? alt : undefined)
    }, pause)
  }
  return {
    partial(t: string) {
      if (t.trim().length >= draft.length) draft = t.trim()
      onText(`${said} ${t}`.trim())
      // Ainda está a falar: o fim da frase anterior deixa de contar.
      if (t.trim()) clearTimeout(timer)
      if (said && !t.trim()) wait()
    },
    final(t: string) {
      said = `${said} ${t}`.trim()
      // Uma primeira leitura a meio da frase não é alternativa: só conta se estiver quase completa.
      other = `${other} ${draft.length >= t.trim().length * 0.85 ? draft : t}`.trim()
      draft = ''
      onText(said)
      if (said) wait()
    },
    reset() {
      clearTimeout(timer)
      said = other = draft = ''
    },
  }
}

export interface Ears {
  /** Enquanto o Yet. fala ou pensa, o microfone não envia nada. */
  mute(on: boolean): void
  close(): void
}
export async function listen(on: {
  ready: () => void
  text: (t: string) => void
  turn: (t: string, other?: string) => void
  level: (n: number) => void
  trouble: (t: Trouble) => void
}): Promise<Ears> {
  // O contexto nasce logo no toque; no iPhone, mais tarde ficaria em silêncio.
  const ctx = new AudioContext()
  let stream: MediaStream | undefined
  let ws: WebSocket | undefined
  let over = false
  // Ouve desde o primeiro instante: o que se diz enquanto liga também conta.
  let muted = false
  let lost = 0
  // O que se diz enquanto a ligação abre não se perde: guarda até 5 segundos e envia logo a seguir.
  let open = false
  let early: ArrayBuffer[] = []
  const taker = turnTaker(on.text, on.turn)
  const close = () => {
    if (over) return
    over = true
    taker.reset()
    stream?.getTracks().forEach((t) => t.stop())
    void ctx.close().catch(() => {})
    ws?.close()
  }
  const fail = (t: Trouble) => {
    if (over) return
    close()
    on.trouble(t)
  }
  const connect = async () => {
    const s = await openVoice()
    if (over) return s.close()
    ws = s
    open = false
    s.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as { t: string; texto?: string; erro?: string }
      if (m.t === 'erro') return fail(troubleOf(m.erro))
      if (m.t === 'pronto') {
        open = true
        if (!lost) on.ready()
        early.forEach((x) => s.send(x))
        early = []
        return
      }
      if (muted) return
      if (m.t === 'final') {
        lost = 0
        taker.final(m.texto ?? '')
      } else if (m.t === 'parcial') taker.partial(m.texto ?? '')
    }
    s.onclose = () => {
      if (over || ws !== s) return
      // O servidor fecha ligações longas. Retoma sozinho, mas não insiste sem fim.
      if (++lost > 3) return fail(navigator.onLine ? 'modelo' : 'rede')
      window.setTimeout(() => !over && void connect().catch(() => fail('rede')), 400)
    }
  }
  try {
    void ctx.resume()
    stream = await navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .catch(() => {
        throw new AssistantError('microfone')
      })
    await ctx.audioWorklet.addModule(`${import.meta.env.BASE_URL}ouvido.js`)
    const node = new AudioWorkletNode(ctx, 'yet')
    ctx.createMediaStreamSource(stream).connect(node).connect(ctx.destination)
    node.port.onmessage = (e: MessageEvent<ArrayBuffer>) => {
      const pcm = new Int16Array(e.data)
      let sum = 0
      for (const v of pcm) sum += v * v
      on.level(muted ? 0 : Math.min(1, Math.sqrt(sum / pcm.length) / 6000))
      if (muted) return
      if (open && ws?.readyState === WebSocket.OPEN) ws.send(e.data)
      else early = [...early, e.data].slice(-50)
    }
    await connect()
  } catch (e) {
    close()
    throw e
  }
  return {
    close,
    mute(v) {
      muted = v
      if (v) early = []
      taker.reset()
    },
  }
}

// ————— Falar —————
const LOCALE = 'pt-PT'
/** Vozes naturais, feitas no servidor. `telemovel` é a voz do próprio aparelho, que funciona sempre. */
export const VOICES = [
  ['nadine', 'Nadine'],
  ['noelle', 'Noelle'],
  ['gareth', 'Gareth'],
  ['lucian', 'Lucian'],
  ['telemovel', 'Do telemóvel'],
] as const
export type Voice = (typeof VOICES)[number][0]
const CHOICE = 'yet:voz'
/** `null` enquanto a pessoa não escolheu: o texto só segue para a voz natural depois disso. */
export const chosenVoice = (): Voice | null => {
  const v = localStorage.getItem(CHOICE)
  return VOICES.find(([k]) => k === v)?.[0] ?? null
}
export const chooseVoice = (v: Voice) => localStorage.setItem(CHOICE, v)

/** O que se lê em voz alta: sem marcas de formatação, e com pausa no fim de cada ponto de uma lista. */
export const plain = (t: string) =>
  t
    .replace(/^\s*(?:#{1,6}|[-*•]|\d{1,2}[.)])\s+/gm, '')
    .replace(/[*_#`«»]/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/([^\s.,;:!?…])\s*\n+/g, '$1. ')
    .replace(/\s+/g, ' ')
    .trim()
const native = async () => (await import('@capacitor-community/text-to-speech')).TextToSpeech

let player: AudioContext | undefined
let quiet: (() => void) | undefined
/** Tem de nascer dentro de um toque; no iPhone, mais tarde ficaria em silêncio. */
export function wakeVoice() {
  player ??= new AudioContext()
  void player.resume()
}
export function hush() {
  quiet?.()
  if (NATIVE) void native().then((t) => t.stop().catch(() => {}))
  else window.speechSynthesis?.cancel()
}

/** Toca o som à medida que chega. Devolve `false` se não chegou a falar, para outra voz pegar na frase. */
async function natural(text: string, voice: Voice, level?: (n: number) => void): Promise<boolean> {
  if (!player || !navigator.onLine) return false
  const ctx = player
  const request = new AbortController()
  const playing = new Set<AudioBufferSourceNode>()
  const meter = ctx.createAnalyser()
  meter.fftSize = 512
  meter.connect(ctx.destination)
  const wave = new Uint8Array(meter.fftSize)
  const beat = window.setInterval(() => {
    meter.getByteTimeDomainData(wave)
    let peak = 0
    for (const v of wave) peak = Math.max(peak, Math.abs(v - 128))
    level?.(Math.min(1, peak / 70))
  }, 60)
  let hushed = false
  let heard = false
  let at = 0
  quiet = () => {
    hushed = true
    request.abort()
    playing.forEach((n) => n.stop())
  }
  // Sem som em 7 segundos, mais vale a voz do telemóvel do que o silêncio.
  const patience = setTimeout(() => !heard && request.abort(), 7000)
  const play = (bytes: Uint8Array, rate: number) => {
    const pcm = new Int16Array(bytes.slice().buffer)
    const buf = ctx.createBuffer(1, pcm.length, rate)
    const ch = buf.getChannelData(0)
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i]! / 32768
    const node = ctx.createBufferSource()
    node.buffer = buf
    node.connect(meter)
    node.onended = () => playing.delete(node)
    // Uma pequena folga no começo evita falhas se a rede soluçar.
    at = Math.max(at, ctx.currentTime + (heard ? 0.02 : 0.18))
    node.start(at)
    at += buf.duration
    heard = true
    playing.add(node)
  }
  try {
    const r = await openSpeech(text, voice, request.signal)
    if (r) {
      const rate = Number(/rate=(\d+)/.exec(r.headers.get('content-type') ?? '')?.[1]) || 44100
      const reader = r.body!.getReader()
      let rest = new Uint8Array(0)
      for (;;) {
        const { done, value } = await reader.read()
        const all = new Uint8Array(rest.length + (value?.length ?? 0))
        all.set(rest)
        if (value) all.set(value, rest.length)
        // Cada amostra tem dois bytes, e um bocado pode acabar a meio. Junta pelo menos um décimo de segundo.
        const use = done || all.length >= rate / 5 ? all.length - (all.length % 2) : 0
        if (use && !hushed) play(all.subarray(0, use), rate)
        rest = all.slice(use)
        if (done) break
      }
    }
  } catch {
    // Interrompido pela pessoa ou pela rede. O que já chegou ouve-se até ao fim.
  }
  clearTimeout(patience)
  // Com o contexto parado (chamada, ecrã bloqueado) o relógio não anda: não espera para sempre.
  const limit = performance.now() + Math.max(0, at - ctx.currentTime) * 1000 + 1500
  while (playing.size && !hushed && performance.now() < limit) await new Promise((ok) => setTimeout(ok, 60))
  clearInterval(beat)
  level?.(0)
  meter.disconnect()
  quiet = undefined
  return heard || hushed
}

/** Lê em voz alta com a voz escolhida. Sem rede ou acabado o limite do dia, fala a voz do telemóvel. */
export async function say(message: string, level?: (n: number) => void): Promise<void> {
  const text = plain(message)
  const voice = chosenVoice()
  if (!text) return
  if (voice && voice !== 'telemovel' && (await natural(text, voice, level))) return
  await device(text)
}

/** Lê em voz alta com a voz do próprio telemóvel. Se não houver voz, o texto fica no ecrã o tempo de o ler. */
async function device(text: string): Promise<void> {
  const read = () => new Promise<void>((ok) => setTimeout(ok, Math.min(9000, 1200 + text.length * 45)))
  if (NATIVE) {
    const t = await native()
    return t.speak({ text, lang: LOCALE, rate: 1 }).catch(() => read())
  }
  const synth = window.speechSynthesis
  if (!synth) return read()
  const voices = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith('pt'))
  // As vozes «Natural» e da rede soam muito melhor do que a primeira da lista.
  const score = (v: SpeechSynthesisVoice) =>
    (/natural|neural|premium|enhanced|melhorad/i.test(v.name) ? 4 : 0) +
    (/google|online/i.test(v.name) ? 2 : 0) +
    (v.lang.replace('_', '-') === LOCALE ? 3 : 0)
  const voice = voices.sort((a, b) => score(b) - score(a))[0]
  if (!voice && synth.getVoices().length) return read()
  await new Promise<void>((ok) => {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = voice?.lang ?? LOCALE
    if (voice) u.voice = voice
    // Alguns navegadores esquecem-se de avisar que acabaram.
    const limit = setTimeout(ok, 4000 + text.length * 110)
    u.onend = u.onerror = () => {
      clearTimeout(limit)
      ok()
    }
    synth.cancel()
    synth.speak(u)
  })
}
