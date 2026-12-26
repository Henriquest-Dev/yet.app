import { demo, expect, test } from './base'
import { DEMO } from '../playwright.config'

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } })

test('grava, ouve, guarda e conta uma sessão', async ({ page }) => {
  await demo(page)
  await page.getByRole('button', { name: /Abrir sessão/ }).click()
  await page.getByRole('button', { name: 'Começar sessão' }).last().click()
  await page.getByRole('button', { name: 'Gravar resposta' }).click()
  await expect(page.getByText('00:02')).toBeVisible()
  await page.getByRole('button', { name: 'Parar e ouvir' }).click()
  await page.getByRole('button', { name: 'Ouvir gravação' }).click()
  await page.getByLabel('Nota pessoal').fill('Falei sem ler')
  await page.getByRole('button', { name: 'Guardar e concluir' }).click()
  await expect(page.getByText('13 / 20')).toBeVisible()
  await page.goto(`${DEMO}/memorias`)
  await expect(page.locator('main')).toContainText('Fala sobre o teu dia')
})

test('uma gravação por guardar sobrevive a fechar a aplicação', async ({ page }) => {
  await demo(page, '/registos/novo?tipo=audio')
  const start = page.getByRole('button', { name: /^Gravar/ })
  if (await start.isVisible().catch(() => false)) await start.click()
  await expect(page.getByText('00:02')).toBeVisible()
  await page.getByRole('button', { name: 'Parar e ouvir' }).click()
  await expect(page.getByRole('button', { name: 'Guardar registo' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Guardar registo' })).toBeVisible()
})

test('a primeira tentativa fica guardada como referência e não conta como sessão', async ({ page }) => {
  await demo(page, '/ponto-de-partida/ingles')
  await page.getByRole('button', { name: 'Gravar a minha resposta' }).click()
  const start = page.getByRole('button', { name: /^Gravar/ })
  if (await start.isVisible().catch(() => false)) await start.click()
  await expect(page.getByText('00:02')).toBeVisible()
  await page.getByRole('button', { name: 'Parar e ouvir' }).click()
  await page.getByRole('button', { name: 'Guardar a primeira resposta' }).click()
  await expect(page).toHaveURL(/hoje/)
  await expect(page.getByText('60%').filter({ visible: true }).first()).toBeVisible()
  await page.goto(`${DEMO}/memorias`)
  await expect(page.getByText('Primeira resposta')).toHaveCount(2)
})
