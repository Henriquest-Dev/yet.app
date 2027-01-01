/**
 * Diz se a palavra-passe já apareceu em fugas de dados conhecidas.
 * Só saem daqui os 5 primeiros caracteres da impressão SHA-1; a palavra-passe nunca é enviada.
 * Se o serviço não responder, não impede ninguém de criar conta.
 */
export async function divulgada(password: string): Promise<boolean> {
  try {
    const raw = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password))
    const hash = Array.from(new Uint8Array(raw), (x) => x.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
    const r = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true' },
      signal: AbortSignal.timeout(2500),
    })
    if (!r.ok) return false
    return (await r.text()).split('\n').some((l) => {
      const [end, n] = l.trim().split(':')
      return end === hash.slice(5) && Number(n) > 0
    })
  } catch {
    return false
  }
}
