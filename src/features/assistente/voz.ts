import { NATIVE } from '@/platform/native'
import { AssistantError, openVoice, troubleOf, type Trouble } from './servidor'

// Reduz o som do microfone para 16 kHz, mono, 16 bits: o que o modelo ouve e pouco para os dados móveis.
const WORKLET = `
class Yet extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / 16000; this.at = 0; this.sum = 0; this.n = 0; this.out = new Int16Array(1600); this.len = 0 }
  process([input]) {
    const ch = input[0]
    if (!ch) return true
    for (let i = 0; i < ch.length; i++) {
      this.sum += ch[i]; this.n++; this.at++
      if (this.at >= this.step) {
        this.at -= this.step
        const v = Math.max(-1, Math.min(1, this.sum / this.n))
        this.sum = 0; this.n = 0
        this.out[this.len++] = v * 32767
        if (this.len === this.out.length) { this.port.postMessage(this.out.slice().buffer); this.len = 0 }
      }
    }
    return true
  }
}
registerProcessor('yet', Yet)`

/** Junta o que se ouviu até a pessoa se calar. Separado do som para se poder testar. */
export function turnTaker(onText: (t: string) => void, onTurn: (t: string) => void, pause = 1000) {
  let said = ''
  let timer = 0
  const wait = () => {
    clearTimeout(timer)
    timer = window.setTimeout(() => {
      const t = said.trim()
      said = ''
      if (t) onTurn(t)
    }, pause)
  }
  return {
    partial(t: string) {
      onText(`${said} ${t}`.trim())
      // Ainda está a falar: o fim da frase anterior deixa de contar.
      if (t.trim()) clearTimeout(timer)
      if (said && !t.trim()) wait()
    },
    final(t: string) {
      said = `${said} ${t}`.trim()
      onText(said)
      if (said) wait()
    },
    reset() {
      clearTimeout(timer)
      said = ''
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
  turn: (t: string) => void
  level: (n: number) => void
  trouble: (t: Trouble) => void
}): Promise<Ears> {
  // O contexto nasce logo no toque; no iPhone, mais tarde ficaria em silêncio.
  const ctx = new AudioContext()
  let stream: MediaStream | undefined
  let ws: WebSocket | undefined
  let over = false
  let muted = true
  let lost = 0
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
    s.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as { t: string; texto?: string; erro?: string }
      if (m.t === 'erro') return fail(troubleOf(m.erro))
      if (m.t === 'pronto') {
        if (!lost) on.ready()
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
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }))
    await ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url))
    const node = new AudioWorkletNode(ctx, 'yet')
    ctx.createMediaStreamSource(stream).connect(node).connect(ctx.destination)
    node.port.onmessage = (e: MessageEvent<ArrayBuffer>) => {
      const pcm = new Int16Array(e.data)
      let sum = 0
      for (const v of pcm) sum += v * v
      on.level(muted ? 0 : Math.min(1, Math.sqrt(sum / pcm.length) / 6000))
      if (!muted && ws?.readyState === WebSocket.OPEN) ws.send(e.data)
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
      taker.reset()
    },
  }
}

// ————— Falar —————
const LOCALE = 'pt-PT'
const plain = (t: string) => t.replace(/[*_#`«»]/g, '').replace(/\p{Extended_Pictographic}/gu, '')
const native = async () => (await import('@capacitor-community/text-to-speech')).TextToSpeech

export function hush() {
  if (NATIVE) void native().then((t) => t.stop().catch(() => {}))
  else window.speechSynthesis?.cancel()
}
/** Lê em voz alta com a voz do próprio telemóvel. Se não houver voz, o texto fica no ecrã o tempo de o ler. */
export async function say(message: string): Promise<void> {
  const text = plain(message).trim()
  if (!text) return
  const read = () => new Promise<void>((ok) => setTimeout(ok, Math.min(9000, 1200 + text.length * 45)))
  if (NATIVE) {
    const t = await native()
    return t.speak({ text, lang: LOCALE, rate: 1 }).catch(() => read())
  }
  const synth = window.speechSynthesis
  if (!synth) return read()
  const voices = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith('pt'))
  const voice = voices.find((v) => v.lang.replace('_', '-') === LOCALE) ?? voices[0]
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
