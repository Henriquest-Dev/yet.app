import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { expect, firstGoal, skipMood, test } from './base'

// Serve uma cópia da compilação para poder «publicar» uma versão nova a meio do teste.
const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
}
let dir: string
let server: Server
test.beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'yet-'))
  cpSync('dist', dir, { recursive: true })
  server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://x').pathname
    const file = extname(path) ? path : '/index.html'
    try {
      const body = readFileSync(join(dir, file))
      res
        .writeHead(200, {
          'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
          'cache-control': 'no-cache',
        })
        .end(body)
    } catch {
      res.writeHead(404).end()
    }
  })
  await new Promise<void>((ok) => server.listen(4183, ok))
})
test.afterAll(() => {
  server.close()
  rmSync(dir, { recursive: true, force: true })
})
test.describe.configure({ mode: 'serial' })
test.use({ baseURL: 'http://localhost:4183' })

test('uma versão nova espera pelo fim da sessão e guarda os dados', async ({ page }) => {
  await firstGoal(page)
  await skipMood(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.getByRole('button', { name: /Abrir sessão/ }).click()
  await page.getByRole('button', { name: 'Começar sessão' }).last().click()
  await expect(page.getByRole('timer')).toBeVisible()
  writeFileSync(join(dir, 'sw.js'), readFileSync(join(dir, 'sw.js'), 'utf8') + '\n// versão nova')
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update())
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)
  await page.waitForTimeout(500)
  await expect(page.getByText('Há uma versão nova')).toHaveCount(0)
  await expect(page.getByRole('timer')).toBeVisible()
  await page.getByRole('button', { name: 'Sair e continuar depois' }).last().click()
  await expect(page.getByText('Há uma versão nova')).toBeVisible()
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Actualizar' }).click()])
  await expect(page.getByRole('heading', { name: 'Olá, Ana.' })).toBeVisible()
  expect(await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)).toBe(false)
})

test('uma versão já descarregada entra sozinha ao abrir', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  writeFileSync(join(dir, 'sw.js'), readFileSync(join(dir, 'sw.js'), 'utf8') + '\n// outra versão')
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update())
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)
  await page.reload()
  await page.waitForFunction(async () => !(await navigator.serviceWorker.getRegistration())?.waiting)
  await expect(page.getByRole('button', { name: 'Começar' })).toBeVisible()
})
