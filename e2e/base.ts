import { expect, type Page, test as base } from '@playwright/test'
import { DEMO } from '../playwright.config'

/** Qualquer erro na consola ou na página faz falhar o teste. */
export const test = base.extend<{ clean: void }>({
  clean: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
      await use()
      expect(errors).toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

export const demo = async (page: Page, path = '/hoje', query = 'estado') => {
  await page.goto(`${DEMO}/?demo${query.startsWith('=') ? query : `&${query}`}`)
  await page.waitForSelector('h1')
  if (path !== '/hoje') await page.goto(DEMO + path)
  await page.waitForSelector('h1')
}
const user = { id: '30f0a46d-c9b8-433e-bedf-c60cc9f21f33', aud: 'authenticated', email: 'ana@yet.invalid' }
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
/** Servidor imitado: nenhum pedido chega ao verdadeiro. `reply` responde pelo assistente. */
export async function cloud(page: Page, reply?: (body: { contexto: string }) => unknown) {
  await page.route(/supabase\.co/, async (r) => {
    const q = r.request()
    const url = q.url()
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors })
    if (url.includes('/token'))
      return r.fulfill({
        headers: cors,
        json: { access_token: 'a.b.c', refresh_token: 'r', expires_in: 86400, token_type: 'bearer', user },
      })
    if (url.includes('/auth/')) return r.fulfill({ headers: cors, json: user })
    if (url.includes('/functions/v1/assistente') && reply)
      return r.fulfill({ headers: cors, json: reply(q.postDataJSON() as { contexto: string }) })
    if (url.includes('/functions/')) return r.fulfill({ headers: cors, json: { ok: true } })
    return r.fulfill({ headers: cors, json: [] })
  })
}
/** Fecha o começo: sem conta não se entra. */
export async function signUp(page: Page) {
  await expect(page.getByRole('heading', { name: 'Cria a tua conta.' })).toBeVisible()
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Palavra-passe', { exact: true }).fill('uma-palavra-longa')
  await page.getByRole('button', { name: 'Criar conta' }).click()
}
/** Percurso real, desde a primeira abertura até Hoje. */
export async function firstGoal(page: Page, name = 'Ana', reply?: Parameters<typeof cloud>[1]) {
  await cloud(page, reply)
  await page.goto('/')
  await page.getByRole('button', { name: 'Começar' }).click()
  await page.getByLabel('Nome').fill(name)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: /Falar inglês/ }).click()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Define a meta.' })).toBeVisible()
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByRole('button', { name: 'Ver o meu plano' }).click()
  await page.getByRole('button', { name: 'Começar o plano' }).click()
  await signUp(page)
  await page.getByRole('button', { name: 'Deixar para depois' }).click()
}
export const skipMood = async (page: Page) => {
  await page.getByRole('button', { name: 'Saltar' }).click()
  await expect(page.getByRole('heading', { name: /^Olá/ })).toBeVisible()
}
export const PAGES = [
  '/hoje',
  '/estado',
  '/tempo',
  '/metas',
  '/metas/nova',
  '/metas/ingles',
  '/metas/ingles/editar',
  '/assistente',
  '/criar',
  '/registos/novo',
  '/registos/novo?tipo=foto',
  '/evolucao',
  '/evolucao/estado',
  '/evolucao/competencias',
  '/evolucao/resumo',
  '/memorias',
  '/comparar',
  '/reflexao',
  '/retomar',
  '/retomar?v=leve',
  '/descanso?escolher=1',
  '/perfil',
  '/perfil/lembretes',
  '/perfil/privacidade',
  '/perfil/conta',
  '/perfil/instalar',
  '/perfil/arquivo',
  '/perfil/eliminar',
  '/perfil/termos',
  '/permissoes',
  '/restaurar',
  '/conta/nova',
  '/restaurar',
  '/entrar',
  '/conta/nova',
  '/recuperar',
  '/nao-existe',
]
