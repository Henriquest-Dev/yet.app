import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { exportData, readBackup, restoreData } from './backup'
import { db } from './db'
import {
  abandonSession,
  addProgress,
  changeMeasure,
  completeSession,
  createGoal,
  deleteGoal,
  deleteRecord,
  eraseAll,
  pauseSession,
  prepareSession,
  resumeSession,
  reviewSession,
  saveEvidence,
  saveReflection,
  saveReminder,
  saveToday,
  startSession,
  undoCompletion,
} from './repo'
import { progressOf } from '@/domain/progress'
import { empty, input, person, setClock, task } from '@/test/make'

let clock: ReturnType<typeof setClock>
beforeEach(async () => {
  clock = setClock('2026-12-26T14:00:00.000Z')
  await empty()
})
const progress = async (id = 'ingles') =>
  progressOf((await db.goals.get(id))!, await db.events.toArray(), await db.steps.toArray())
const run = async () => {
  const s = await prepareSession('ingles', task, 5)
  await startSession(s.id)
  return s.id
}

describe('sessão', () => {
  it('concluir várias vezes ao mesmo tempo conta uma só: 12 → 13', async () => {
    await person()
    const id = await run()
    clock.tick(300)
    await Promise.all([completeSession(id), completeSession(id), completeSession(id)])
    await completeSession(id)
    expect(await progress()).toMatchObject({ current: 13, percent: 65 })
    expect(await db.events.count()).toBe(1)
  })
  it('desfazer volta a 12 e concluir de novo volta a 13, sempre com o mesmo evento', async () => {
    await person()
    const id = await run()
    await completeSession(id)
    await undoCompletion(id)
    expect((await progress()).current).toBe(12)
    await completeSession(id)
    expect((await progress()).current).toBe(13)
    expect(await db.events.count()).toBe(1)
  })
  it('mede só o tempo activo', async () => {
    await person()
    const id = await run()
    clock.tick(60)
    await pauseSession(id)
    clock.tick(3600)
    await resumeSession(id)
    clock.tick(60)
    await reviewSession(id)
    clock.tick(600)
    await completeSession(id)
    expect((await db.sessions.get(id))!.activeSeconds).toBe(120)
  })
  it('recupera a sessão aberta em vez de criar outra; a abandonada não conta', async () => {
    await person()
    const id = await run()
    expect((await prepareSession('ingles', task, 10)).id).toBe(id)
    await abandonSession(id)
    await expect(completeSession(id)).rejects.toThrow()
    expect((await progress()).current).toBe(12)
  })
})

describe('metas', () => {
  it('repetir o pedido não cria duas metas', async () => {
    await Promise.all([createGoal('a', input()), createGoal('a', input())])
    expect(await db.goals.count()).toBe(1)
    expect(await db.plans.count()).toBe(1)
  })
  it('mudar de unidade guarda o histórico anterior à parte', async () => {
    await person()
    await addProgress('ingles', 'x', 'soma', 1)
    const g = await changeMeasure('ingles', { measure: 'minutos', unit: 'minutos', start: 0, target: 300 })
    expect(g).toMatchObject({ era: 2, eras: [{ measure: 'sessoes', target: 20 }] })
    expect((await progress()).current).toBe(0)
    expect(await db.events.count()).toBe(1)
  })
  it('apagar uma meta leva tudo o que era dela', async () => {
    await person()
    await saveReminder('ingles', { on: true })
    await saveEvidence({ goalId: 'ingles', type: 'audio', title: 'a', file: new Blob(['x'], { type: 'audio/webm' }) })
    await createGoal('outra', input({ title: 'Ler' }))
    await deleteGoal('ingles')
    expect([
      await db.goals.count(),
      await db.plans.count(),
      await db.records.count(),
      await db.files.count(),
      await db.reminders.count(),
    ]).toEqual([1, 1, 0, 0, 0])
  })
})

describe('registos', () => {
  it('guarda ficheiro e dados juntos; sem espaço, não fica nada a meio', async () => {
    await person()
    const file = new Blob(['voz'], { type: 'audio/webm' })
    const quota = vi
      .spyOn(db.files, 'put')
      .mockRejectedValueOnce(Object.assign(new Error('cheio'), { name: 'QuotaExceededError' }))
    await expect(saveEvidence({ goalId: 'ingles', type: 'audio', title: 'a', file })).rejects.toThrow()
    quota.mockRestore()
    expect(await db.records.count()).toBe(0)
    const r = await saveEvidence({ goalId: 'ingles', type: 'audio', title: 'a', file })
    expect(r.first).toBe(true)
    expect(await db.files.count()).toBe(1)
  })
  it('recusa ficheiros vazios ou de outro tipo', async () => {
    await expect(saveEvidence({ goalId: null, type: 'foto', title: '', file: new Blob([]) })).rejects.toThrow(/vazio/)
    await expect(
      saveEvidence({ goalId: null, type: 'foto', title: '', file: new Blob(['x'], { type: 'text/html' }) }),
    ).rejects.toThrow(/tipo/)
  })
  it('apagar um registo não desfaz a conclusão nem a reflexão', async () => {
    await person()
    const a = await saveEvidence({ goalId: 'ingles', type: 'nota', title: 'a', text: 'a' })
    const id = await run()
    await completeSession(id)
    await saveReflection({ goalId: 'ingles', a: a.id, b: a.id, aLabel: '', bLabel: '', text: 'Estou mais solto' })
    await deleteRecord(a.id)
    expect((await progress()).current).toBe(13)
    expect(await db.reflections.count()).toBe(1)
  })
})

it('sem autorização, o estado do dia não entra no histórico', async () => {
  await person()
  await saveToday({ mood: 1, minutes: 2 })
  expect(await db.moods.count()).toBe(0)
  expect((await db.plans.toArray())[0]!.minutes).toBe(10)
})

describe('cópia de segurança', () => {
  it('exporta, apaga e restaura, duas vezes sem duplicar', async () => {
    await person()
    await saveEvidence({
      goalId: 'ingles',
      type: 'audio',
      title: 'Primeira',
      file: new Blob(['voz'], { type: 'audio/webm' }),
    })
    const id = await run()
    await completeSession(id)
    const { blob } = await exportData()
    await eraseAll()
    expect(await db.goals.count()).toBe(0)
    await restoreData(await readBackup(blob))
    await restoreData(await readBackup(blob))
    expect((await progress()).current).toBe(13)
    const r = (await db.records.toArray())[0]!
    expect(r.title).toBe('Primeira')
    expect(await db.files.get(r.fileId!)).toBeTruthy()
    expect(await db.records.count()).toBe(1)
  })
  it('recusa ficheiros estranhos sem tocar nos dados', async () => {
    await person()
    await expect(readBackup(new Blob(['nada']))).rejects.toThrow(/danificado|cópia/)
    const { blob } = await exportData()
    const parts = unzipSync(new Uint8Array(await blob.arrayBuffer()))
    const data = JSON.parse(strFromU8(parts['dados.json']!))
    const pack = (d: unknown) => new Blob([zipSync({ 'dados.json': strToU8(JSON.stringify(d)) }) as BlobPart])
    await expect(readBackup(pack({ ...data, versao: 99 }))).rejects.toThrow()
    await expect(readBackup(pack({ ...data, dados: { ...data.dados, goals: [{ id: 'x' }] } }))).rejects.toThrow()
    expect(await db.goals.count()).toBe(1)
  })
})
