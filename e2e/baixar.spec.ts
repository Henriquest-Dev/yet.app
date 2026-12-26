import { devices } from '@playwright/test'
import { demo, expect, test } from './base'

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } })

const SIZE = 600_000
test('Android: baixa o APK com a jarra a encher e guarda o ficheiro', async ({ page }) => {
  await page.route('**/baixar/yet.json', (r) => r.fulfill({ json: { versao: '1.0.9', bytes: SIZE } }))
  const apk = Buffer.alloc(SIZE)
  apk.write('PK')
  await page.route('**/baixar/yet.apk*', (r) => r.fulfill({ body: apk }))
  await demo(page, '/perfil/instalar')
  await expect(page.getByRole('heading', { name: 'Estás num Android.' })).toBeVisible()
  await expect(page.getByText('Versão 1.0.9')).toBeVisible()
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar para Android' }).click()
  const bar = page.getByRole('progressbar')
  await expect(bar).toHaveAttribute('aria-valuenow', '0')
  await expect.poll(async () => Number(await bar.getAttribute('aria-valuenow'))).toBeGreaterThan(20)
  expect((await file).suggestedFilename()).toBe('Yet.apk')
  await expect(page.getByRole('heading', { name: 'Jarra cheia!' })).toBeVisible()
  await expect(bar).toHaveAttribute('aria-valuenow', '100')
})

test('Android: um ficheiro incompleto não é guardado e pode repetir-se', async ({ page }) => {
  await page.route('**/baixar/yet.json', (r) => r.fulfill({ json: { versao: '1.0.9', bytes: SIZE } }))
  await page.route('**/baixar/yet.apk*', (r) => r.fulfill({ body: 'PK' }))
  await demo(page, '/perfil/instalar')
  await page.getByRole('button', { name: 'Baixar para Android' }).click()
  await expect(page.getByRole('heading', { name: 'Entornou-se.' })).toBeVisible()
  await page.getByRole('button', { name: 'Tentar outra vez' }).click()
  await expect(page.getByRole('heading', { name: 'Entornou-se.' })).toBeVisible()
})

test('Android: sem ficheiro publicado, a página não oferece um botão vazio', async ({ page }) => {
  await demo(page, '/perfil/instalar')
  await expect(page.getByText('O ficheiro ainda não está disponível aqui.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Baixar para Android' })).toHaveCount(0)
})

test.describe('iPhone', () => {
  test.use({ userAgent: devices['iPhone 14'].userAgent })
  test('explica a versão web e anuncia a App Store', async ({ page }) => {
    await demo(page, '/perfil/instalar')
    await expect(page.getByRole('heading', { name: 'Estás num iPhone.' })).toBeVisible()
    await expect(page.getByText('Brevemente na App Store')).toBeVisible()
    await expect(page.getByText('Yet. para Android')).toHaveCount(0)
  })
})

test('permissões: só pede ao toque', async ({ page }) => {
  await demo(page, '/permissoes')
  await expect(page.getByText('Activado')).toHaveCount(0)
  await page.getByRole('button', { name: /Microfone/ }).click()
  await expect(page.getByText('Activado')).toHaveCount(1)
})

test('o avião descola entre passos, sai do ecrã e respeita o movimento reduzido', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.locator('[data-voo]')).toHaveCount(1)
  await expect(page.locator('[data-voo]')).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: /Continuar/ }).click()
  await expect(page.getByRole('heading', { name: 'O que queres conseguir?' })).toBeVisible()
  await expect(page.locator('[data-voo]')).toHaveCount(0)
})
