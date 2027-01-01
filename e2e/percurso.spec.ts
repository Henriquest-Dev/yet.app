import AxeBuilder from '@axe-core/playwright'
import { cloud, demo, expect, firstGoal, signUp, skipMood, test } from './base'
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
  await signUp(page)
  await expect(page).toHaveURL(/ponto-de-partida/)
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

test('Google não aparece enquanto não estiver ligado', async ({ page }) => {
  await page.goto('/entrar')
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /Google/ })).toHaveCount(0)
})

test('sem conta não se entra, e criar conta não pede código', async ({ page }) => {
  await cloud(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Começar' }).click()
  await page.getByLabel('Nome').fill('Ana')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: /Falar inglês/ }).click()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByRole('button', { name: 'Ver o meu plano' }).click()
  await page.getByRole('button', { name: 'Começar o plano' }).click()
  await expect(page).toHaveURL(/conta\/nova/)
  for (const path of ['/hoje', '/metas', '/perfil']) {
    await page.goto(path)
    await expect(page).toHaveURL(/conta\/nova/)
  }
  await signUp(page)
  await expect(page).toHaveURL(/ponto-de-partida/)
  await page.goto('/metas')
  await expect(page.getByText('Falar inglês').first()).toBeVisible()
})

test('login: erro explicado, e o site recusa código injectado', async ({ page }) => {
  await cloud(page)
  await page.goto('/entrar')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByText('Escreve o teu email.')).toBeVisible()
  await page.getByLabel('Email').fill('ana@yet.invalid')
  await page.getByLabel('Palavra-passe', { exact: true }).fill('uma-palavra-longa')
  await page.getByRole('button', { name: 'Mostrar palavra-passe' }).click()
  await expect(page.getByLabel('Palavra-passe', { exact: true })).toHaveAttribute('type', 'text')
  const csp = (await page.request.get('/entrar')).headers()['content-security-policy']
  expect(csp).toContain("script-src 'self';")
  expect(csp).toContain("frame-ancestors 'none'")
  // @ts-expect-error: o axe traz os tipos de outra versão do Playwright
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/hoje|inicio|\/$/)
})

test('recuperar a palavra-passe usa a ligação do email, sem código', async ({ page }) => {
  await cloud(page)
  await page.goto('/recuperar')
  await page.getByLabel('Email').fill('ana@yet.invalid')
  await page.getByRole('button', { name: 'Enviar email' }).click()
  await expect(page.getByRole('heading', { name: 'Vê o teu email.' })).toBeVisible()
  await expect(page.getByText(/código/i)).toHaveCount(0)
  const part = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url')
  const exp = Math.floor(Date.now() / 1000) + 3600
  const jwt = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: 'x', exp })}.c2ln`
  // A ligação pode abrir noutro navegador: aqui começa de novo.
  await page.evaluate(() => localStorage.clear())
  await page.goto('about:blank')
  await page.goto(
    `/recuperar?passo=nova#access_token=${jwt}&refresh_token=r&expires_in=3600&expires_at=${exp}&token_type=bearer&type=recovery`,
  )
  await page.getByLabel('Nova palavra-passe').fill('outra-palavra-longa')
  await page.getByLabel('Confirmar').fill('outra-palavra-longa')
  await page.getByRole('button', { name: 'Guardar e entrar' }).click()
  await expect(page).not.toHaveURL(/recuperar/)
})

test('o rosto passa por estados intermédios ao mudar de emoção e segue o dedo', async ({ page }) => {
  await demo(page, '/estado')
  const mouth = () => page.locator('[data-r=mouth]').getAttribute('d')
  await page.getByRole('radio', { name: 'Em baixo' }).click()
  await page.waitForTimeout(1500)
  const sad = await mouth()
  const seen = await page.evaluate(async () => {
    const el = document.querySelector('[data-r=mouth]')!
    const all = new Set<string>()
    ;(document.querySelector('[role=radio][aria-label="Com energia"]') as HTMLElement).click()
    for (let i = 0; i < 30; i++) {
      await new Promise(requestAnimationFrame)
      all.add(el.getAttribute('d')!)
    }
    return all.size
  })
  expect(seen).toBeGreaterThan(8)
  await page.waitForTimeout(1200)
  expect(await mouth()).not.toBe(sad)
  const box = (await page.getByRole('radiogroup').boundingBox())!
  await page.mouse.move(box.x + box.width - 30, box.y + 70)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + 70, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByRole('radio', { name: 'Razoável' })).toBeChecked()
})
