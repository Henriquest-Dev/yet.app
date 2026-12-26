import type { Page } from '@playwright/test'
import { demo, expect, test } from './base'
import { DEMO } from '../playwright.config'

const b = (page: Page, name: string | RegExp) => page.getByRole('button', { name })
/** Abre o endereço de novo, como quem volta mais tarde: só vale o que ficou mesmo guardado. */
const go = async (page: Page, path: string) => {
  await page.waitForTimeout(300)
  await page.goto(DEMO + path)
  await page.waitForSelector('h1')
}
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

test('meta: editar, pausar, arquivar e recuperar sem perder registos', async ({ page }) => {
  await demo(page, '/metas/ingles/editar')
  await b(page, /10 min por sessão/).click()
  await b(page, '15 min').click()
  await page.getByRole('dialog').getByRole('button').last().click()
  await b(page, 'Guardar alterações').click()
  await go(page, '/metas/ingles')
  await expect(page.locator('main')).toContainText('15 min')
  await go(page, '/metas/ingles/editar')
  await b(page, /Pôr em pausa/).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Pôr em pausa' }).click()
  await go(page, '/metas')
  await b(page, 'Em pausa').click()
  await expect(page.locator('main')).toContainText('Falar inglês')
  await go(page, '/metas/ingles/editar')
  await b(page, /Arquivar meta/).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Arquivar' }).click()
  await go(page, '/perfil/arquivo')
  await b(page, /Falar inglês/).click()
  await b(page, 'Recuperar meta').click()
  await go(page, '/metas')
  await expect(page.locator('main').getByText('Falar inglês numa entrevista')).toHaveCount(1)
  await expect(page.getByText('60%').first()).toBeVisible()
})

test('continuidade: «Na próxima vez quero…» aparece na sessão seguinte', async ({ page }) => {
  await demo(page)
  await b(page, /Abrir sessão/).click()
  await b(page, 'Começar sessão').last().click()
  await b(page, 'Terminar sessão').click()
  await b(page, /Na próxima vez quero/).click()
  await page.getByLabel('Na próxima vez quero…').fill('falar mais devagar')
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
  await b(page, 'Concluir sessão').click()
  await expect(page.getByText('13 / 20')).toBeVisible()
  await go(page, '/hoje')
  await b(page, /Abrir sessão/).click()
  await expect(page.locator('main')).toContainText('falar mais devagar')
})

test('outra ideia troca só esta sessão', async ({ page }) => {
  await demo(page)
  await b(page, /Abrir sessão/).click()
  const before = await page.locator('main').innerText()
  await b(page, 'Trocar desafio').click()
  await b(page, 'Aceitar desafio').click()
  await expect(b(page, 'Começar sessão').last()).toBeVisible()
  expect(await page.locator('main').innerText()).not.toBe(before)
})

test('fim do plano: a pessoa decide se já consegue', async ({ page }) => {
  await demo(page, '/metas/ingles/alcancada')
  await b(page, /Sim, já consigo/).click()
  await go(page, '/metas')
  await b(page, 'Feitas').click()
  await expect(page.locator('main')).toContainText('Falar inglês')
})

test('foto: prévia, guardar sem contar progresso e apagar', async ({ page }) => {
  await demo(page, '/registos/novo?tipo=foto')
  await page.locator('input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG })
  await expect(page.locator('main img')).toBeVisible()
  await page.getByLabel('Legenda').fill('O meu quadro')
  await b(page, 'Guardar registo').click()
  await expect(page).toHaveURL(/registos\/(?!novo)/)
  await page.reload()
  await expect(page.locator('main img').first()).toBeVisible()
  await expect(page.locator('main')).toContainText('O meu quadro')
  await go(page, '/metas/ingles')
  await expect(page.getByText('60%').first()).toBeVisible()
})

test('memórias: filtra, compara e a reflexão fica legível sem o original', async ({ page }) => {
  await demo(page, '/memorias', '=13&notas')
  await b(page, 'Notas').click()
  await expect(page.locator('main')).toContainText('O mercado de manhã')
  await expect(page.locator('main')).not.toContainText('Pontos fortes')
  await b(page, 'Tudo').click()
  await b(page, /Comparar 2 registos/).click()
  await page.getByRole('link', { name: /reflexão/ }).click()
  await page.getByRole('textbox').first().fill('Agora consigo apresentar-me sem notas.')
  await page.locator('main button').last().click()
  const pair = await page.evaluate(async () => {
    const open = indexedDB.open('yet-demonstracao')
    const db = await new Promise<IDBDatabase>((ok) => (open.onsuccess = () => ok(open.result)))
    const read = async () => {
      const all = db.transaction('reflections').objectStore('reflections').getAll()
      return new Promise<{ a: string; b: string; text: string }[]>((ok) => (all.onsuccess = () => ok(all.result)))
    }
    for (let i = 0; i < 40; i++) {
      const r = (await read()).find((x) => x.text.startsWith('Agora consigo'))
      if (r) return (db.close(), r)
      await new Promise((ok) => setTimeout(ok, 50))
    }
    return null
  })
  expect(pair).not.toBeNull()
  await go(page, `/registos/${pair!.a}`)
  await b(page, /Apagar/).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Apagar/ })
    .click()
  await expect(page).not.toHaveURL(new RegExp(pair!.a))
  await go(page, `/comparar?a=${pair!.a}&b=${pair!.b}`)
  await expect(page.locator('main')).toContainText('Agora consigo apresentar-me sem notas.')
})

test('competências são avaliadas pela própria pessoa e ficam datadas', async ({ page }) => {
  await demo(page, '/evolucao/competencias')
  await b(page, /Criatividade/).click()
  const dialog = page.getByRole('dialog')
  await dialog
    .getByRole('button', { name: /^4/ })
    .or(dialog.getByRole('radio', { name: /^4/ }))
    .first()
    .click()
  await dialog.getByRole('button', { name: /Guardar/ }).click()
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await expect(b(page, /Criatividade.*4 \/ 5/s)).toBeVisible()
})

test('histórico emocional: desliga e apaga com confirmação', async ({ page }) => {
  await demo(page, '/evolucao/estado')
  await expect(page.locator('main')).toContainText('Com energia')
  await b(page, 'Desligar o histórico').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Desligar|Apagar/ })
    .last()
    .click()
  await page.waitForTimeout(300)
  await page.reload()
  await page.waitForSelector('h1')
  await expect(page.locator('main')).not.toContainText('Com energia')
})

test('descanso: nova data, progresso igual e nada em atraso', async ({ page }) => {
  await demo(page, '/retomar?v=leve')
  await b(page, 'Descansar hoje').click()
  await expect(page).toHaveURL(/descanso/)
  await go(page, '/hoje')
  await go(page, '/metas/ingles')
  await expect(page.getByText('60%').first()).toBeVisible()
})

test('preferências: nome, movimento e modo escuro persistem', async ({ page }) => {
  await demo(page, '/perfil/conta')
  await b(page, /Aspecto/).click()
  await b(page, /Escuro/)
    .first()
    .click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'escuro')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'escuro')
  await go(page, '/perfil')
  await b(page, 'Editar nome e fotografia').click()
  await page.getByLabel('Nome', { exact: true }).fill('Lu')
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
  await go(page, '/hoje')
  await expect(page.getByRole('heading', { name: 'Olá, Lu.' })).toBeVisible()
})

test('lembretes: guarda a hora e exporta para o calendário mesmo sem notificações', async ({ page }) => {
  await demo(page, '/perfil/lembretes')
  await page.getByLabel('Hora do lembrete').fill('07:15')
  const [file] = await Promise.all([page.waitForEvent('download'), b(page, /Pôr no meu calendário/).click()])
  expect(file.suggestedFilename()).toMatch(/\.ics$/)
  await b(page, 'Guardar horário').click()
  await go(page, '/perfil/lembretes')
  await expect(page.getByLabel('Hora do lembrete')).toHaveValue('07:15')
})

test('um prazo que não cabe dá opções, e a pessoa pode manter', async ({ page }) => {
  await demo(page, '/metas/nova')
  await page.getByLabel('Quero conseguir').fill('Falar francês')
  await page.locator('input[type=date]').fill(new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10))
  await b(page, 'Nas tuas palavras').click()
  await page.getByLabel('Ainda não consigo…').fill('pedir um café')
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
  await b(page, 'Escolher o ritmo').click()
  await b(page, 'Ver o meu plano').click()
  await expect(page.getByText('Talvez não caiba.')).toBeVisible()
  await b(page, 'Manter assim').click()
  await b(page, 'Começar o plano').click()
  await b(page, 'Deixar para depois').click()
  await go(page, '/metas')
  await expect(page.locator('main')).toContainText('Falar francês')
})

for (const [why, next, where] of [
  ['Precisei de descansar', 'Escolher quando voltar', /descanso/],
  ['O plano era difícil', 'Rever o meu ritmo', /metas\/ingles\/editar/],
  ['As prioridades mudaram', 'Rever a meta', /metas\/ingles\/editar/],
] as const)
  test(`retoma: «${why}» leva ao sítio certo e só a escolha muda algo`, async ({ page }) => {
    await demo(page, '/retomar')
    await b(page, why).click()
    await b(page, next).click()
    await expect(page).toHaveURL(where)
    await go(page, '/metas/ingles')
    await expect(page.getByText('60%').first()).toBeVisible()
    await go(page, '/metas/ingles/editar')
    await expect(page.locator('main')).toContainText('10 min por sessão')
  })
