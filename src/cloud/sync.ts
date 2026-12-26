import type { Table } from 'dexie'
import { SYNCED, type SyncedTable, type YetDb } from '@/data/db'
import { clock, nowIso } from '@/domain/calendar'
import type { Entity, OutboxItem, Profile, RecordItem, Reflection } from '@/domain/types'
import type { Remote, RemoteRow } from './remote'

const CURSOR = 'sync:cursor'
/** Volta um pouco atrás para apanhar escritas que terminaram fora de ordem. Aplicar duas vezes não muda nada. */
const OVERLAP = 100
const UNIQUE: Partial<Record<SyncedTable, string>> = {
  plans: 'goalId',
  events: 'key',
  moods: 'day',
  reminders: 'goalId',
}
const rowsOf = (db: YetDb, name: SyncedTable) => db[name] as unknown as Table<Entity, string>
export const backoff = (attempts: number) => Math.min(30 * 60_000, 2 ** attempts * 5000)

/** Uma volta completa: primeiro recebe, depois envia. Seguro para repetir a qualquer momento. */
export async function syncOnce(db: YetDb, remote: Remote): Promise<{ pending: number; failed: number }> {
  await pullAll(db, remote)
  await pushAll(db, remote)
  const left = await db.outbox.toArray()
  return { pending: left.length, failed: left.filter((x) => x.state === 'erro').length }
}

async function pullAll(db: YetDb, remote: Remote) {
  const saved = ((await db.drafts.get(CURSOR))?.value ?? {}) as Partial<Record<SyncedTable, number>>
  // Pede tudo ao mesmo tempo e aplica por ordem: uma tabela de cada vez demorava segundos em redes lentas.
  const since = (name: SyncedTable) => Math.max(0, (saved[name] ?? 0) - OVERLAP)
  const first = await Promise.all(SYNCED.map((name) => remote.pull(name, since(name))))
  for (const [i, name] of SYNCED.entries()) {
    let after = since(name)
    let page: RemoteRow[] | undefined = first[i]
    for (;;) {
      const rows: RemoteRow[] = page ?? (await remote.pull(name, after))
      page = undefined
      if (!rows.length) break
      for (const row of rows) await apply(db, name, row)
      after = rows.at(-1)!.rev
      if (after > (saved[name] ?? 0)) saved[name] = after
    }
  }
  await db.drafts.put({ id: CURSOR, value: saved, updatedAt: nowIso() })
  for (const r of await db.records.toArray())
    if (r.fileId && !(await db.files.get(r.fileId))) {
      const data = await remote.download(r.fileId).catch(() => null)
      if (data) await db.files.put({ id: r.fileId, data: data.type ? data : new Blob([data], { type: r.mime }) })
    }
}

async function apply(db: YetDb, name: SyncedTable, row: RemoteRow) {
  await db.transaction('rw', db.tables, async () => {
    const t = rowsOf(db, name)
    const local = await t.get(row.id)
    const key = `${name}:${row.id}`
    const waiting = await db.outbox.get(key)
    if (row.deleted_at || !row.doc) {
      if (!local) return
      // Apagado noutro lado, mas com texto novo aqui: o texto fica, como registo novo.
      if (waiting?.op === 'guardar') await keepCopy(db, name, local)
      const fileId = (local as Partial<RecordItem>).fileId
      if (fileId) await db.files.delete(fileId)
      await t.delete(row.id)
      await db.outbox.delete(key)
      return
    }
    // Um elemento apagado aqui e ainda por enviar não volta a aparecer.
    if (waiting?.op === 'apagar') return
    const field = UNIQUE[name]
    if (!local && field) {
      const twin = await t
        .where(field)
        .equals((row.doc as never)[field])
        .first()
      if (twin) {
        await t.delete(twin.id)
        await db.outbox.delete(`${name}:${twin.id}`)
      }
    }
    if (local && waiting) {
      if (textOf(local) !== textOf(row.doc) && local.updatedAt !== row.doc.updatedAt)
        await keepCopy(db, name, local.updatedAt > row.doc.updatedAt ? row.doc : local)
      if (local.updatedAt >= row.doc.updatedAt) return
      await db.outbox.delete(key)
    } else if (local && local.updatedAt >= row.doc.updatedAt) return
    await t.put(name === 'profile' ? withToday(row.doc as Profile, local as Profile | undefined) : row.doc)
  })
}

/** Com o histórico emocional desligado, o estado de hoje nunca sai deste dispositivo. */
const forServer = (name: SyncedTable, doc: Entity): Entity =>
  name === 'profile' && !(doc as Profile).moodHistory ? ({ ...doc, today: null } as Profile) : doc
const withToday = (incoming: Profile, here?: Profile): Profile =>
  incoming.today || !here ? incoming : { ...incoming, today: here.today }

const textOf = (e: Entity) => (e as Partial<RecordItem>).text ?? ''
/** Em conflito, as duas versões de um texto ficam guardadas. */
async function keepCopy(db: YetDb, name: SyncedTable, old: Entity) {
  if (name !== 'records' && name !== 'reflections') return
  const text = textOf(old)
  if (!text) return
  const now = nowIso()
  const from = old as RecordItem & Reflection
  const copy: RecordItem = {
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    version: 1,
    ownerId: old.ownerId,
    goalId: from.goalId ?? null,
    sessionId: null,
    type: 'nota',
    title: `${name === 'records' ? from.title : 'Reflexão'} (outra versão)`,
    text,
    value: null,
    unit: '',
    day: from.day ?? now.slice(0, 10),
    at: from.at ?? old.createdAt,
    fileId: null,
    mime: '',
    size: 0,
    duration: 0,
    peaks: [],
    first: false,
    taskKey: '',
    prompt: '',
    repeatOf: null,
  }
  await db.records.put(copy)
  await db.outbox.put({
    id: `records:${copy.id}`,
    table: 'records',
    entityId: copy.id,
    op: 'guardar',
    state: 'pendente',
    attempts: 0,
    nextAt: 0,
    error: '',
  })
}

async function pushAll(db: YetDb, remote: Remote) {
  const order = (x: OutboxItem) => SYNCED.indexOf(x.table as SyncedTable)
  const items = (await db.outbox.toArray()).filter((x) => x.nextAt <= clock.now().getTime())
  const saves = items.filter((x) => x.op === 'guardar').sort((a, b) => order(a) - order(b))
  const drops = items.filter((x) => x.op === 'apagar').sort((a, b) => order(b) - order(a))
  const send = async (item: OutboxItem) => {
    const name = item.table as SyncedTable
    const doc = item.op === 'guardar' ? await rowsOf(db, name).get(item.entityId) : null
    try {
      if (item.op === 'guardar' && doc) {
        const fileId = (doc as Partial<RecordItem>).fileId
        const file = fileId ? await db.files.get(fileId) : undefined
        if (file) await remote.upload(file.id, file.data)
        await remote.push(name, { id: doc.id, doc: forServer(name, doc), updated_at: doc.updatedAt, deleted_at: null })
      } else if (item.op === 'apagar') {
        const now = nowIso()
        await remote.push(name, { id: item.entityId, doc: null, updated_at: now, deleted_at: now })
        if (item.fileId) await remote.removeFile(item.fileId)
      }
      // Só sai da fila se ninguém escreveu por cima enquanto enviávamos.
      await db.transaction('rw', db.tables, async () => {
        const same = await db.outbox.get(item.id)
        const nowDoc = await rowsOf(db, name).get(item.entityId)
        if (same?.op === item.op && (item.op === 'apagar' || nowDoc?.version === doc?.version))
          await db.outbox.delete(item.id)
      })
    } catch (e) {
      const attempts = item.attempts + 1
      await db.outbox.update(item.id, {
        state: 'erro',
        attempts,
        nextAt: clock.now().getTime() + backoff(attempts),
        error: String((e as Error)?.message ?? e).slice(0, 200),
      })
    }
  }
  // Dentro de cada tabela vai tudo junto, em grupos pequenos; entre tabelas mantém-se a ordem.
  for (const list of [saves, drops])
    for (let i = 0; i < list.length;) {
      const group = list.slice(i, i + 6).filter((x) => x.table === list[i]!.table)
      await Promise.all(group.map(send))
      i += group.length
    }
}
