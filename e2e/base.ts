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
/** Percurso real, desde a primeira abertura até Hoje. */
export async function firstGoal(page: Page, name = 'Ana') {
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
