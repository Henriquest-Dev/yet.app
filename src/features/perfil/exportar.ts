import { download, exportData } from '@/data/backup'
import type { useToast } from '@/ui/toast'

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export async function exportNow(
  attempt: ReturnType<typeof useToast>['attempt'],
  show: ReturnType<typeof useToast>['show'],
) {
  show('A preparar a cópia…')
  const pack = await attempt(exportData)
  if (!pack) return false
  download(pack.blob, pack.name)
  show(
    `Cópia pronta: ${plural(pack.counts.registos, 'registo', 'registos')} e ${plural(pack.counts.anexos, 'ficheiro', 'ficheiros')}.`,
  )
  return true
}
