import { useCallback, useEffect, useRef, useState } from 'react'
import { dropDraft, readDraft, saveDraft } from '@/data/repo'

export interface Take {
  blob: Blob
  duration: number
  peaks: number[]
}
export type RecStatus = 'parado' | 'pedir' | 'gravar' | 'recusado' | 'indisponivel'

const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
export const canRecord = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

/** Captura só depois de um gesto. Pára as pistas ao terminar e guarda partes para o caso de interrupção. */
export function useRecorder(draftKey: string) {
  const [status, setStatus] = useState<RecStatus>('parado')
  const [seconds, setSeconds] = useState(0)
  const [level, setLevel] = useState<number[]>([])
  const live = useRef<{
    rec: MediaRecorder
    stream: MediaStream
    ctx: AudioContext | null
    chunks: Blob[]
    peaks: number[]
    start: number
    timer: number
    done: (t: Take | null) => void
    keep: boolean
  } | null>(null)
  const busy = useRef(false)

  const release = useCallback(() => {
    const l = live.current
    if (!l) return
    clearInterval(l.timer)
    l.stream.getTracks().forEach((t) => t.stop())
    void l.ctx?.close().catch(() => {})
    live.current = null
  }, [])

  const start = useCallback(
    async (onEnd: (t: Take | null) => void) => {
      if (busy.current || live.current) return
      if (!canRecord()) return setStatus('indisponivel')
      busy.current = true
      setStatus('pedir')
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      } catch (e) {
        busy.current = false
        return setStatus((e as DOMException).name === 'NotFoundError' ? 'indisponivel' : 'recusado')
      }
      const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t))
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      let ctx: AudioContext | null = null
      let analyser: AnalyserNode | null = null
      try {
        ctx = new AudioContext()
        analyser = ctx.createAnalyser()
        analyser.fftSize = 1024
        ctx.createMediaStreamSource(stream).connect(analyser)
      } catch {
        // Sem Web Audio a gravação continua; a onda fica lisa em vez de inventada.
      }
      const l = {
        rec,
        stream,
        ctx,
        chunks: [] as Blob[],
        peaks: [] as number[],
        start: Date.now(),
        timer: 0,
        done: onEnd,
        keep: true,
      }
      const buf = new Float32Array(1024)
      const take = (): Take => ({
        blob: new Blob(l.chunks, { type: (rec.mimeType || 'audio/webm').split(';')[0] }),
        duration: (Date.now() - l.start) / 1000,
        peaks: l.peaks.slice(),
      })
      rec.ondataavailable = (e) => {
        if (!e.data.size) return
        l.chunks.push(e.data)
        if (l.keep && l.chunks.length % 3 === 0) void saveDraft(draftKey, take()).catch(() => {})
      }
      let finalTake: Take | null = null
      rec.onstop = () => {
        const t = l.keep && l.chunks.length ? { ...take(), duration: finalTake?.duration ?? take().duration } : null
        release()
        busy.current = false
        setStatus('parado')
        if (t)
          void saveDraft(draftKey, t)
            .catch(() => {})
            .then(() => l.done(t))
        else void dropDraft(draftKey).then(() => l.done(null))
      }
      // O sistema pode retirar o microfone, por exemplo numa chamada: termina com o que já existe.
      stream.getAudioTracks()[0]?.addEventListener('ended', () => rec.state !== 'inactive' && rec.stop())
      l.timer = window.setInterval(() => {
        if (analyser) {
          analyser.getFloatTimeDomainData(buf)
          l.peaks.push(Math.round(Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length) * 1000) / 1000)
          setLevel(l.peaks.slice(-38))
        }
        finalTake = take()
        setSeconds((Date.now() - l.start) / 1000)
      }, 120)
      live.current = l
      setSeconds(0)
      setLevel([])
      rec.start(1000)
      setStatus('gravar')
    },
    [draftKey, release],
  )

  const stop = useCallback((keep = true) => {
    const l = live.current
    if (!l || l.rec.state === 'inactive') return
    l.keep = keep
    l.rec.stop()
  }, [])

  // Sair do ecrã liberta o microfone; o que já foi captado fica no rascunho.
  useEffect(
    () => () => {
      const l = live.current
      if (!l) return
      l.done = () => {}
      if (l.rec.state !== 'inactive') l.rec.stop()
      release()
    },
    [release],
  )

  return { status, seconds, level, start, stop }
}

export const recoverTake = (key: string) => readDraft<Take>(key)
export const forgetTake = (key: string) => dropDraft(key)

/** Lê duração e onda de um ficheiro importado. */
export async function inspectAudio(file: Blob): Promise<{ duration: number; peaks: number[] }> {
  try {
    const ctx = new AudioContext()
    const buf = await ctx.decodeAudioData(await file.arrayBuffer())
    void ctx.close()
    const data = buf.getChannelData(0)
    const step = Math.max(1, Math.floor(data.length / 120))
    const peaks = Array.from({ length: Math.min(120, Math.ceil(data.length / step)) }, (_, i) => {
      let m = 0
      for (let j = i * step; j < Math.min(data.length, (i + 1) * step); j += 16) m = Math.max(m, Math.abs(data[j]!))
      return Math.round(m * 1000) / 1000
    })
    return { duration: buf.duration, peaks }
  } catch {
    return { duration: 0, peaks: [] }
  }
}
export function inspectVideo(file: Blob): Promise<number> {
  return new Promise((ok) => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    const end = (n: number) => {
      URL.revokeObjectURL(url)
      ok(n)
    }
    v.preload = 'metadata'
    v.onloadedmetadata = () => end(Number.isFinite(v.duration) ? v.duration : 0)
    v.onerror = () => end(0)
    v.src = url
  })
}
