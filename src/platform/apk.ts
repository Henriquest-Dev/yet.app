const BASE = import.meta.env.BASE_URL
export interface ApkInfo {
  versao: string
  bytes: number
}
/** A ficha é publicada junto com o APK. Sem ela, a página diz que ainda não há ficheiro. */
export async function apkInfo(): Promise<ApkInfo | null> {
  try {
    const r = await fetch(`${BASE}baixar/yet.json`, { cache: 'no-store' })
    const x = (await r.json()) as Partial<ApkInfo>
    return r.ok && typeof x.versao === 'string' && Number(x.bytes) > 0
      ? { versao: x.versao, bytes: Number(x.bytes) }
      : null
  } catch {
    return null
  }
}
/** Progresso verdadeiro: bytes recebidos sobre o tamanho publicado. */
export async function fetchApk(info: ApkInfo, onProgress: (ratio: number) => void, signal: AbortSignal): Promise<Blob> {
  const r = await fetch(`${BASE}baixar/yet.apk?v=${encodeURIComponent(info.versao)}`, { signal })
  if (!r.ok || !r.body) throw new Error('Sem ficheiro')
  const reader = r.body.getReader()
  const parts: Uint8Array[] = []
  let got = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    got += value.length
    onProgress(Math.min(1, got / info.bytes))
  }
  // Um APK é um arquivo ZIP: começa sempre por «PK». Evita guardar uma página de erro com nome de aplicação.
  const head = parts[0]
  if (got !== info.bytes || head?.[0] !== 0x50 || head[1] !== 0x4b) throw new Error('Ficheiro incompleto')
  return new Blob(parts as BlobPart[], { type: 'application/vnd.android.package-archive' })
}

export type Device = 'android' | 'iphone' | 'computador'
export function deviceOf(ua: string, touchPoints = 0): Device {
  if (/android/i.test(ua)) return 'android'
  // O iPad apresenta-se como Mac; só o ecrã táctil o distingue.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'iphone'
  return 'computador'
}
export const thisDevice = () => deviceOf(navigator.userAgent, navigator.maxTouchPoints)
