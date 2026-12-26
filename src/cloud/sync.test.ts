import { beforeEach, describe, expect, it } from 'vitest'
import { copyInto } from './auth'
import type { Remote, RemoteRow } from './remote'
import { backoff, syncOnce } from './sync'
import { db, SYNCED, switchAccount, YetDb, type SyncedTable } from '@/data/db'
import {
  completeSession,
  deleteGoal,
  deleteRecord,
  prepareSession,
  saveEvidence,
  saveProfile,
  saveToday,
  startSession,
  updateRecord,
} from '@/data/repo'
import { empty, person, setClock, task } from '@/test/make'
import type { Entity } from '@/domain/types'

/** Servidor em memória com as mesmas regras do gatilho da base de dados. */
class Server implements Remote {
  rows = new Map<string, RemoteRow>()
  files = new Map<string, Blob>()
  rev = 0
  offline = false
  pushes = 0
  private check() {
    if (this.offline) throw new TypeError('Failed to fetch')
  }
  async pull(table: SyncedTable, after: number) {
    this.check()
    return [...this.rows]
      .filter(([k, r]) => k.startsWith(`${table}/`) && r.rev > after)
      .map(([, r]) => structuredClone(r))
      .sort((a, b) => a.rev - b.rev)
  }
  async push(table: SyncedTable, row: Omit<RemoteRow, 'rev'>) {
    this.check()
    this.pushes++
    const old = this.rows.get(`${table}/${row.id}`)
    if (old && (old.deleted_at || (!row.deleted_at && row.updated_at < old.updated_at))) return false
    this.rows.set(
      `${table}/${row.id}`,
      structuredClone({ ...row, doc: row.deleted_at ? null : row.doc, rev: ++this.rev }),
    )
    return true
  }
  async upload(id: string, data: Blob) {
    this.check()
    this.files.set(id, data)
  }
  async download(id: string) {
    this.check()
    return this.files.get(id) ?? null
  }
  async removeFile(id: string) {
    this.check()
    this.files.delete(id)
  }
}

let server: Server
let clock: ReturnType<typeof setClock>
const ACCOUNT = 'conta-1'
/** O mesmo utilizador num segundo dispositivo. */
let other: YetDb
beforeEach(async () => {
  clock = setClock('2026-12-26T14:00:00.000Z')
  server = new Server()
  await empty(ACCOUNT)
  other = new YetDb(`outro-${Math.random()}`)
})
const docs = (table: SyncedTable) =>
  [...server.rows].filter(([k, r]) => k.startsWith(`${table}/`) && r.doc).map(([, r]) => r.doc as Entity)

describe('sincronização', () => {
  it('leva tudo para outro dispositivo, anexos incluídos, e repetir não muda nada', async () => {
    await person()
    const s = await prepareSession('ingles', task, 5)
    await startSession(s.id)
    await completeSession(s.id)
    await saveEvidence({
      goalId: 'ingles',
      type: 'audio',
      title: 'voz',
      file: new Blob(['voz'], { type: 'audio/webm' }),
    })
    expect(await syncOnce(db, server)).toEqual({ pending: 0, failed: 0 })
    const pushes = server.pushes
    await syncOnce(db, server)
    expect(server.pushes).toBe(pushes)
    await syncOnce(other, server)
    await syncOnce(other, server)
    expect(await other.events.count()).toBe(1)
    expect(await other.files.count()).toBe(1)
    expect((await other.goals.toArray())[0]!.title).toBe('Falar inglês numa entrevista')
  })
  it('sem rede fica tudo na fila e segue quando a ligação volta', async () => {
    await person()
    server.offline = true
    await expect(syncOnce(db, server)).rejects.toThrow()
    expect(await db.outbox.count()).toBeGreaterThan(0)
    expect(await db.goals.count()).toBe(1)
    server.offline = false
    expect((await syncOnce(db, server)).pending).toBe(0)
  })
  it('um erro num envio espera cada vez mais e não prende os outros', async () => {
    await person()
    const push = server.push.bind(server)
    server.push = async (t, r) => {
      if (t === 'goals') throw new Error('500')
      return push(t, r)
    }
    expect(await syncOnce(db, server)).toEqual({ pending: 1, failed: 1 })
    server.push = push
    expect((await syncOnce(db, server)).pending).toBe(1)
    clock.tick(60)
    expect((await syncOnce(db, server)).pending).toBe(0)
    expect(backoff(50)).toBe(30 * 60_000)
  })
  it('o que foi apagado não reaparece', async () => {
    await person()
    const r = await saveEvidence({
      goalId: 'ingles',
      type: 'audio',
      title: 'a',
      file: new Blob(['x'], { type: 'audio/webm' }),
    })
    await syncOnce(db, server)
    await syncOnce(other, server)
    clock.tick(5)
    await deleteRecord(r.id)
    await syncOnce(db, server)
    await syncOnce(other, server)
    await syncOnce(db, server)
    expect([
      await db.records.count(),
      await other.records.count(),
      await other.files.count(),
      server.files.size,
    ]).toEqual([0, 0, 0, 0])
    await deleteGoal('ingles')
    await syncOnce(db, server)
    await syncOnce(other, server)
    expect(await other.goals.count()).toBe(0)
  })
  it('duas edições do mesmo texto ficam as duas guardadas', async () => {
    await person()
    const r = await saveEvidence({ goalId: 'ingles', type: 'nota', title: 'Nota', text: 'original' })
    await syncOnce(db, server)
    await server.push('records', {
      id: r.id,
      doc: { ...r, text: 'no computador', updatedAt: '2026-12-26T14:10:00.000Z', version: 2 } as Entity,
      updated_at: '2026-12-26T14:10:00.000Z',
      deleted_at: null,
    })
    clock.tick(60)
    await updateRecord(r.id, { text: 'no telemóvel' })
    await syncOnce(db, server)
    expect((await db.records.toArray()).map((x) => x.text).sort()).toEqual(['no computador', 'no telemóvel'])
    expect((docs('records') as { text?: string }[]).map((x) => x.text).sort()).toEqual([
      'no computador',
      'no telemóvel',
    ])
  })
  it('com o histórico emocional desligado, o estado de hoje não sai do dispositivo', async () => {
    await person()
    await saveToday({ mood: 1 })
    await syncOnce(db, server)
    expect(JSON.stringify(docs('profile'))).not.toContain('"mood":1')
    expect((await db.profile.toArray())[0]!.today?.mood).toBe(1)
    await saveProfile({ moodHistory: true })
    await saveToday({ mood: 4 })
    await syncOnce(db, server)
    expect(docs('moods')).toHaveLength(1)
  })
})

it('juntar os dados locais não substitui nada e pode repetir-se', async () => {
  await empty()
  await person()
  const all = await Promise.all(SYNCED.map(async (t) => [t, (await db[t].toArray()) as Entity[]] as const))
  switchAccount(ACCOUNT)
  await copyInto(db, ACCOUNT, all, [])
  await copyInto(db, ACCOUNT, all, [])
  expect((await db.goals.toArray()).map((g) => g.ownerId)).toEqual([ACCOUNT])
  expect((await syncOnce(db, server)).pending).toBe(0)
  switchAccount('conta-2')
  expect(await db.goals.count()).toBe(0)
})
