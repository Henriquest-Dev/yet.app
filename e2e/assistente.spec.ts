import type { Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { expect, firstGoal, test } from './base'

const user = { id: '30f0a46d-c9b8-433e-bedf-c60cc9f21f33', aud: 'authenticated', email: 'ana@yet.invalid' }
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
/** Conta imitada: nenhum pedido chega ao servidor verdadeiro. */
async function account(page: Page, reply: (body: { contexto: string }) => unknown) {
  await page.route(/supabase\.co/, async (r) => {
    const q = r.request()
    const url = q.url()
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors })
    if (url.includes('/token'))
      return r.fulfill({
        headers: cors,
        json: { access_token: 'a.b.c', refresh_token: 'r', expires_in: 3600, token_type: 'bearer', user },
      })
    if (url.includes('/auth/')) return r.fulfill({ headers: cors, json: user })
    if (url.includes('/functions/v1/assistente'))
      return r.fulfill({ headers: cors, json: reply(q.postDataJSON() as { contexto: string }) })
    return r.fulfill({ headers: cors, json: [] })
  })
  await firstGoal(page)
  await page.goto('/entrar')
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Palavra-passe', { exact: true }).fill('uma-palavra-longa')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.getByRole('button', { name: /Juntar/ }).click()
  await expect(page).toHaveURL(/hoje|estado/)
  await page.goto('/assistente')
}

test('Assistente: só envia depois de a pessoa ligar, executa e mostra o que fez', async ({ page }) => {
  const seen: string[] = []
  await account(page, (b) => {
    seen.push(b.contexto)
    return {
      texto: '',
      accoes: [
        { nome: 'criar_tarefa', args: { texto: 'Ligar à avó', hora: '23:59' } },
        { nome: 'preparar_mensagem', args: { canal: 'whatsapp', texto: 'Chego já' } },
      ],
    }
  })
  await expect(page.getByText(/OpenRouter, NVIDIA e Inworld/)).toBeVisible()
  await page.getByRole('button', { name: 'Começar a conversar' }).click()
  await expect(page.getByText(/Ainda tens a prática|Está tudo em dia/)).toBeVisible()
  expect(seen).toHaveLength(0)
  await page.getByLabel('Mensagem').fill('Lembra-me logo de ligar à avó')
  await page.getByLabel('Mensagem').press('Enter')
  await expect(page.getByText('Feito.')).toBeVisible()
  await expect(page.getByRole('link', { name: /Abrir no WhatsApp/ })).toHaveAttribute(
    'href',
    'https://wa.me/?text=Chego%20j%C3%A1',
  )
  expect(seen[0]).toContain('m1: ')
  // @ts-expect-error: o axe traz os tipos de outra versão do Playwright
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await page.getByRole('button', { name: 'Por fazer (1)' }).click()
  await page.getByRole('button', { name: 'Marcar como feito: Ligar à avó' }).click()
  await expect(page.getByText('Nada pendente.', { exact: false })).toBeVisible()
  await page.reload()
  await expect(page.getByText('Lembra-me logo de ligar à avó')).toBeVisible()
})

test('Assistente: sem rede, explica e deixa repetir', async ({ page, context }) => {
  await account(page, () => ({ texto: 'Olá, Ana.', accoes: [] }))
  await page.getByRole('button', { name: 'Começar a conversar' }).click()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'O que tenho para hoje?' }).click()
  await expect(page.getByText(/Estás sem ligação/)).toBeVisible()
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Tentar outra vez' }).click()
  await expect(page.getByText('Olá, Ana.')).toBeVisible()
  await expect(page.getByText(/Estás sem ligação/)).toHaveCount(0)
})
