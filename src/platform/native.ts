import type { Upcoming } from '@/domain/reminding'

/** Verdadeiro só na compilação para Android. No site, este código nem é incluído. */
export const NATIVE = import.meta.env.VITE_APK === '1'

export type Permission = 'granted' | 'denied' | 'prompt' | 'none'
const notices = async () => (await import('@capacitor/local-notifications')).LocalNotifications

export async function noticePermission(): Promise<Permission> {
  if (NATIVE) {
    const { display } = await (await notices()).checkPermissions()
    return display === 'granted' || display === 'denied' ? display : 'prompt'
  }
  if (!('Notification' in window)) return 'none'
  return Notification.permission === 'default' ? 'prompt' : Notification.permission
}
export async function askNotices(): Promise<Permission> {
  if (NATIVE) await (await notices()).requestPermissions()
  else if ('Notification' in window && Notification.permission === 'default')
    await Notification.requestPermission().catch(() => {})
  return noticePermission()
}

/** Hora, rede e bateria do telemóvel sempre legíveis sobre o fundo do Yet. */
export function darkBars(dark: boolean) {
  void import('@capacitor/core').then(({ SystemBars, SystemBarsStyle }) =>
    SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }),
  )
}
/** Recuar no Android volta à página anterior; na primeira, sai. */
export const watchBack = () =>
  import('@capacitor/app').then(({ App }) =>
    App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) history.back()
      else void App.exitApp()
    }),
  )

let queue = Promise.resolve()
/** Entrega ao Android os próximos toques. Refaz sempre a lista inteira: nunca ficam avisos antigos. */
export function planNotices(list: Upcoming[]) {
  queue = queue
    .then(async () => {
      const n = await notices()
      const { notifications } = await n.getPending()
      if (notifications.length) await n.cancel({ notifications: notifications.map(({ id }) => ({ id })) })
      if (list.length)
        await n.schedule({
          notifications: list.map((x, i) => ({
            id: i + 1,
            title: 'Yet.',
            body: x.body,
            smallIcon: 'ic_aviso',
            // Um toque leve não abre o ecrã de alarmes do sistema.
            isExactNotification: false,
            iconColor: '#141414',
            schedule: { at: new Date(x.at), allowWhileIdle: true },
          })),
        })
    })
    .catch((e) => console.warn('Lembretes por agendar', e))
  return queue
}

/** No Android os ficheiros saem pela folha de partilha: guardar, enviar por WhatsApp, Drive… */
export async function shareFile(blob: Blob, name: string) {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ])
  // Aos bocados, para uma cópia grande não esgotar a memória do telemóvel.
  const PART = 3 * 256 * 1024
  const base64 = (part: Blob) =>
    new Promise<string>((ok, no) => {
      const r = new FileReader()
      r.onload = () => ok(String(r.result).split(',')[1] ?? '')
      r.onerror = () => no(r.error ?? new Error('Leitura falhou'))
      r.readAsDataURL(part)
    })
  await Filesystem.writeFile({ path: name, data: await base64(blob.slice(0, PART)), directory: Directory.Cache })
  for (let at = PART; at < blob.size; at += PART)
    await Filesystem.appendFile({
      path: name,
      data: await base64(blob.slice(at, at + PART)),
      directory: Directory.Cache,
    })
  const { uri } = await Filesystem.getUri({ path: name, directory: Directory.Cache })
  await Share.share({ title: name, files: [uri] }).catch((e: Error) => {
    if (!/cancel/i.test(e.message)) throw e
  })
}
