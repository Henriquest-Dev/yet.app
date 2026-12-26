import { NATIVE, shareFile } from '@/platform/native'
import { strFromU8, strToU8, unzip, zip } from 'fflate'
import { z } from 'zod'
import { db, SYNCED, currentAccount, type SyncedTable } from './db'
import { nowIso } from '@/domain/calendar'
import { YetError } from './repo'
import type { Entity } from '@/domain/types'

export const BACKUP_VERSION = 1
const MAX_BYTES = 1024 * 1048576

const id = z.string().min(1).max(80)
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const entity = z.looseObject({
  id,
  createdAt: z.string(),
  updatedAt: z.string(),
  version: z.number(),
  ownerId: z.string(),
})
const task = z.looseObject({ key: z.string(), title: z.string(), instruction: z.string() })

// Valida a estrutura de que as contas e os ecrãs dependem, antes de tocar em qualquer dado.
const shapes = {
  profile: entity.extend({ name: z.string(), tz: z.string() }),
  goals: entity.extend({
    title: z.string(),
    label: z.string(),
    kind: z.string(),
    start: z.number(),
    target: z.number().nullable(),
    era: z.number(),
    eras: z.array(z.any()),
    measure: z.enum(['sessoes', 'minutos', 'contagem', 'numero', 'etapas', 'unica', 'aberta']),
    status: z.enum(['activa', 'pausa', 'alcancada', 'arquivada']),
  }),
  plans: entity.extend({
    goalId: id,
    days: z.array(z.number().int().min(0).max(6)),
    minutes: z.number().positive(),
    since: day,
  }),
  steps: entity.extend({ goalId: id, title: z.string(), order: z.number() }),
  sessions: entity.extend({
    goalId: id,
    task,
    minutes: z.number(),
    day,
    activeSeconds: z.number(),
    spans: z.array(z.object({ from: z.string(), to: z.string().nullable() })),
    state: z.enum(['preparada', 'curso', 'pausada', 'revisao', 'concluida', 'abandonada']),
  }),
  records: entity.extend({
    type: z.enum(['nota', 'valor', 'audio', 'foto', 'video']),
    title: z.string(),
    text: z.string(),
    day,
    at: z.string(),
    fileId: z.string().nullable(),
    peaks: z.array(z.number()),
  }),
  events: entity.extend({
    goalId: id,
    key: z.string(),
    day,
    type: z.enum(['soma', 'valor']),
    amount: z.number(),
    era: z.number(),
  }),
  reflections: entity.extend({ a: id, b: id, text: z.string() }),
  moods: entity.extend({ day, mood: z.number().int().min(1).max(5) }),
  skills: entity.extend({ name: z.string(), goalIds: z.array(z.string()) }),
  ratings: entity.extend({ skillId: id, score: z.number().int().min(1).max(5), note: z.string(), day }),
  rests: entity.extend({ from: day, until: day }),
  reminders: entity.extend({
    goalId: id,
    hour: z.string().regex(/^\d{2}:\d{2}$/),
    on: z.boolean(),
    daily: z.boolean(),
  }),
  notes: entity.extend({
    kind: z.enum(['tarefa', 'memoria']),
    text: z.string(),
    day: day.nullable(),
    hour: z.string().nullable(),
    doneAt: z.string().nullable(),
  }),
}
const schema = z.object({
  app: z.literal('yet'),
  versao: z.number(),
  exportadoEm: z.string(),
  anexos: z.array(z.object({ id, mime: z.string(), ficheiro: z.string() })),
  dados: z.object(
    // As cópias antigas ainda não têm tarefas.
    Object.fromEntries(
      SYNCED.map((t) => [t, t === 'notes' ? z.array(shapes[t]).default([]) : z.array(shapes[t])]),
    ) as unknown as {
      [K in SyncedTable]: z.ZodArray<(typeof shapes)[K]>
    },
  ),
})
type Package = z.infer<typeof schema>

const ext = (mime: string) => (mime.split(';')[0]?.split('/')[1] ?? 'bin').replace(/[^a-z0-9]/gi, '')

export async function exportData(): Promise<{
  blob: Blob
  name: string
  counts: { registos: number; anexos: number }
}> {
  const dados = {} as Record<SyncedTable, Entity[]>
  for (const t of SYNCED) dados[t] = (await db[t].toArray()) as Entity[]
  const files = await db.files.toArray()
  const entries: Record<string, Uint8Array> = {}
  const anexos: Package['anexos'] = []
  for (const f of files) {
    const ficheiro = `anexos/${f.id}.${ext(f.data.type)}`
    entries[ficheiro] = new Uint8Array(await f.data.arrayBuffer())
    anexos.push({ id: f.id, mime: f.data.type, ficheiro })
  }
  const pack = { app: 'yet', versao: BACKUP_VERSION, exportadoEm: nowIso(), anexos, dados }
  entries['dados.json'] = strToU8(JSON.stringify(pack, null, 2))
  const bytes = await new Promise<Uint8Array>((ok, no) => zip(entries, { level: 0 }, (e, d) => (e ? no(e) : ok(d))))
  return {
    blob: new Blob([bytes as BlobPart], { type: 'application/zip' }),
    name: `yet-${nowIso().slice(0, 10)}.zip`,
    counts: { registos: dados.records.length, anexos: files.length },
  }
}

export interface RestorePreview {
  pack: Package
  files: { id: string; data: Blob }[]
  exportedAt: string
  goals: string[]
  records: number
  attachments: number
  /** Já existem aqui com o mesmo identificador. Fica a versão mais recente. */
  conflicts: number
  missingFiles: number
}

export async function readBackup(file: Blob): Promise<RestorePreview> {
  if (file.size > MAX_BYTES) throw new YetError('Este pacote tem mais de 1 GB. Não o conseguimos abrir aqui.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  let total = 0
  const entries = await new Promise<Record<string, Uint8Array>>((ok, no) =>
    unzip(bytes, { filter: (f) => (total += f.originalSize) <= MAX_BYTES }, (e, d) => (e ? no(e) : ok(d))),
  ).catch(() => {
    throw new YetError('Este ficheiro não é uma cópia do Yet. ou está danificado.')
  })
  const raw = entries['dados.json']
  if (!raw) throw new YetError('Este ficheiro não é uma cópia do Yet.')
  let json: unknown
  try {
    json = JSON.parse(strFromU8(raw))
  } catch {
    throw new YetError('A cópia está danificada e não pode ser lida.')
  }
  if (typeof (json as Package)?.versao === 'number' && (json as Package).versao > BACKUP_VERSION)
    throw new YetError('Esta cópia foi feita numa versão mais recente. Actualiza o Yet. e tenta outra vez.')
  const parsed = schema.safeParse(json)
  if (!parsed.success) throw new YetError('A cópia tem dados num formato que não reconhecemos. Nada foi alterado.')
  const pack = parsed.data
  let conflicts = 0
  for (const t of SYNCED) {
    if (t === 'profile') continue
    const here = await db[t].bulkGet(pack.dados[t].map((x) => x.id))
    conflicts += here.filter(Boolean).length
  }
  const files = pack.anexos.flatMap((a) =>
    entries[a.ficheiro] ? [{ id: a.id, data: new Blob([entries[a.ficheiro] as BlobPart], { type: a.mime }) }] : [],
  )
  return {
    pack,
    files,
    conflicts,
    exportedAt: pack.exportadoEm,
    goals: pack.dados.goals.map((g) => g.title),
    records: pack.dados.records.length,
    attachments: files.length,
    missingFiles: pack.anexos.length - files.length,
  }
}

const UNIQUE: Partial<Record<SyncedTable, string>> = {
  plans: 'goalId',
  events: 'key',
  moods: 'day',
  reminders: 'goalId',
}

/** Tudo ou nada. Em duplicados fica a versão mais recente; nada é apagado. */
export async function restoreData(p: RestorePreview) {
  await db.transaction('rw', db.tables, async () => {
    for (const t of SYNCED) {
      for (const row of p.pack.dados[t] as Entity[]) {
        const field = UNIQUE[t]
        const target = db[t] as unknown as import('dexie').Table<Entity, string>
        const old =
          (await target.get(row.id)) ??
          (field
            ? await target
                .where(field)
                .equals((row as never)[field])
                .first()
            : undefined)
        const isBlank = t === 'profile' && old && !(old as { onboarded?: boolean }).onboarded
        if (old && !isBlank && old.updatedAt >= row.updatedAt) continue
        if (old && old.id !== row.id) await target.delete(old.id)
        await target.put({ ...row, ownerId: currentAccount() })
      }
    }
    for (const f of p.files) if (!(await db.files.get(f.id))) await db.files.put(f)
  })
}

export function download(blob: Blob, name: string) {
  if (NATIVE) return void shareFile(blob, name).catch((e) => console.error(e))
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
