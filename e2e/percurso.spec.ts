import { demo, expect, firstGoal, skipMood, test } from './base'
import { DEMO } from '../playwright.config'

test('primeira entrada, reabrir sem rede e continuar com os dados', async ({ page, context }) => {
  await firstGoal(page)
  await skipMood(page)
  await expect(page.getByRole('heading', { name: 'Olá, Ana.' })).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Olá, Ana.' })).toBeVisible()
  await page.goto('/metas')
  await expect(page.getByText('Falar inglês').first()).toBeVisible()
  await expect(page.locator('body')).not.toContainText(/Luís|O Alquimista|Mia Couto/)
})

test('mudar entre inglês, leitura e escrita muda a tarefa', async ({ page }) => {
  await demo(page)
  const seen = new Set<string>()
  for (const name of ['Leitura', 'Escrita', 'Inglês']) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true')
    seen.add(await page.locator('main h2').first().innerText())
  }
  expect(seen.size).toBe(3)
})

test('«Sem energia» propõe 2 minutos e não muda o plano', async ({ page }) => {
  await demo(page, '/estado')
  await page.getByRole('radio').first().click()
  await page.getByRole('button', { name: 'Ver opção de 2 minutos' }).click()
  await page.locator('footer button, main button').last().waitFor()
  await expect(page.locator('main')).toContainText('2')
  await page.goto(`${DEMO}/metas/ingles`)
  await expect(page.locator('main')).toContainText('10 min')
})

test('microfone recusado: escreve, conclui, repete e desfaz', async ({ page, context }) => {
  await context.clearPermissions()
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('não', 'NotAllowedError'))
  })
  await demo(page)
  await page.getByRole('button', { name: /Abrir sessão/ }).click()
  await page.getByRole('button', { name: 'Começar sessão' }).last().click()
  await page.getByRole('button', { name: 'Gravar resposta' }).click()
  await page
    .getByRole('button', { name: /escrever/i })
    .first()
    .click()
  await page.getByRole('textbox').fill('I went to work.')
  await page.getByRole('button', { name: 'Guardar e rever' }).click()
  await page.getByRole('button', { name: 'Guardar e concluir' }).dblclick()
  await expect(page.getByText('13 / 20')).toBeVisible()
  await page.reload()
  await expect(page.getByText('13 / 20')).toBeVisible()
  for (const path of ['/hoje', '/metas/ingles', '/evolucao']) {
    await page.goto(DEMO + path)
    await expect(page.getByText('65%').filter({ visible: true }).first()).toBeVisible()
  }
  await page.goBack()
  await page.goto(`${DEMO}/evolucao`)
  await expect(page.getByText('13 de 20').filter({ visible: true }).first()).toBeVisible()
})

test('desfazer uma conclusão volta a 12 de 20', async ({ page }) => {
  await demo(page)
  await page.getByRole('button', { name: /Abrir sessão/ }).click()
  await page.getByRole('button', { name: 'Começar sessão' }).last().click()
  await page.getByRole('button', { name: 'Terminar sessão' }).click()
  await page.getByRole('button', { name: 'Concluir sessão' }).click()
  await expect(page.getByText('13 / 20')).toBeVisible()
  await page.getByRole('button', { name: 'Foi engano, desfazer' }).click()
  await expect(page.getByText(/Conclusão desfeita/)).toBeVisible()
  await page.goto(`${DEMO}/metas/ingles`)
  await expect(page.getByText('60%').first()).toBeVisible()
})

test('pausar guarda o tempo, mesmo depois de fechar', async ({ page }) => {
  await demo(page)
  await page.getByRole('button', { name: /Abrir sessão/ }).click()
  await page.getByRole('button', { name: 'Começar sessão' }).last().click()
  await expect(page.getByRole('timer')).toHaveText('04:58')
  await page.getByRole('button', { name: 'Pausar sessão' }).click()
  await expect(page.getByRole('heading', { name: 'Sessão em pausa.' })).toBeVisible()
  const left = await page.getByText(/^04:5\d$/).innerText()
  await page.waitForTimeout(1500)
  await page.reload()
  await expect(page.getByText(left)).toBeVisible()
})

test('compara gravações, textos e valores sem misturar formatos', async ({ page }) => {
  await demo(page, '/hoje', '=13&notas')
  const ids = await page.evaluate(async () => {
    const open = indexedDB.open('yet-demonstracao')
    const db = await new Promise<IDBDatabase>((ok) => (open.onsuccess = () => ok(open.result)))
    const all = db.transaction('records').objectStore('records').getAll()
    const rows = await new Promise<{ id: string; type: string }[]>((ok) => (all.onsuccess = () => ok(all.result)))
    db.close()
    return rows.map((r) => ({ id: r.id, type: r.type }))
  })
  const audio = ids.filter((x) => x.type === 'audio')
  const note = ids.find((x) => x.type === 'nota')!
  await page.goto(`${DEMO}/comparar?a=${audio[0]!.id}&b=${audio[1]!.id}`)
  await expect(page.getByRole('button', { name: /Ouvir/ })).toHaveCount(2)
  await expect(page.getByRole('link', { name: /reflexão/ })).toBeVisible()
  await page.goto(`${DEMO}/comparar?a=${audio[0]!.id}&b=${note.id}`)
  await expect(page.getByText(/mesmo formato/)).toBeVisible()
  await page.goto(`${DEMO}/registos/novo?tipo=nota`)
  await expect(page.locator('audio[autoplay], video[autoplay]')).toHaveCount(0)
})

test('três sessões em falta: a retoma aparece uma vez e não volta', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-01T10:00:00Z')
  await firstGoal(page)
  await skipMood(page)
  await page.clock.setFixedTime('2026-12-20T10:00:00Z')
  await page.goto('/hoje')
  await expect(page.getByRole('heading', { name: /Que bom ver-te/ })).toBeVisible()
  await page.getByRole('button', { name: 'Prefiro não responder' }).click()
  await expect(page.getByRole('heading', { name: 'Olá, Ana.' })).toBeVisible()
  await page.goto('/hoje')
  await expect(page.getByRole('heading', { name: 'Olá, Ana.' })).toBeVisible()
})

test('exporta, apaga tudo e restaura', async ({ page }) => {
  await firstGoal(page)
  await skipMood(page)
  await page.goto('/perfil/eliminar')
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar antes de apagar' }).click(),
  ])
  const path = await file.path()
  await page.getByRole('button', { name: 'Eliminar definitivamente' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByLabel('Escreve ELIMINAR para confirmar').fill('ELIMINAR')
  await page.getByRole('button', { name: 'Eliminar definitivamente' }).click()
  await expect(page.getByRole('button', { name: 'Começar' })).toBeVisible()
  await page.goto('/restaurar')
  await page.locator('input[type=file]').setInputFiles(path)
  await page.getByRole('button', { name: 'Restaurar esta cópia' }).click()
  await expect(page).toHaveURL(/hoje|estado/)
  await page.goto('/metas')
  await expect(page.getByText('Falar inglês').first()).toBeVisible()
})

test('sem espaço, avisa e não prende a pessoa', async ({ page }) => {
  await demo(page, '/registos/novo')
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('cheio', 'QuotaExceededError')
    }
    IDBObjectStore.prototype.add = IDBObjectStore.prototype.put
  })
  await page.locator('textarea').first().fill('Uma nota')
  await page.getByRole('button', { name: 'Guardar registo' }).click()
  await expect(page.getByText(/Não há espaço livre/)).toBeVisible()
  await expect(page.locator('textarea').first()).toHaveValue('Uma nota')
})

test('sem configuração, contas e Google não aparecem como se funcionassem', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: /Google/ })).toHaveCount(0)
  await page.goto('/conta/nova')
  await expect(page.getByRole('button', { name: /Criar conta/ })).toHaveCount(0)
})
