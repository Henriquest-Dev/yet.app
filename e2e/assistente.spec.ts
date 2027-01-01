import type { Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { expect, firstGoal, test } from './base'

async function account(page: Page, reply: Parameters<typeof firstGoal>[2]) {
  await firstGoal(page, 'Ana', reply)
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
  await expect(page.getByText(/OpenRouter, NVIDIA, Inworld e HeyGen/)).toBeVisible()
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

test('Assistente: negrito e listas desenhados, e a voz escolhe-se antes de falar', async ({ page }) => {
  await account(page, () => ({ texto: '### Hoje\n- **Inglês** às 18:00\n- Ligar à avó\n- Ler', accoes: [] }))
  await page.getByRole('button', { name: 'Começar a conversar' }).click()
  await page.getByRole('button', { name: 'O que tenho para hoje?' }).click()
  await expect(page.getByRole('log').getByRole('listitem')).toHaveCount(3)
  await expect(page.getByRole('log').locator('strong')).toHaveText('Inglês')
  await expect(page.getByText('**')).toHaveCount(0)
  await page.getByRole('button', { name: 'Conversar por voz' }).click()
  await expect(page.getByRole('heading', { name: 'Com que voz falo contigo?' })).toBeVisible()
  await expect(page.getByText(/feitas pela HeyGen/)).toBeVisible()
  await page.getByRole('button', { name: 'Gareth' }).click()
  await page.getByRole('button', { name: 'Agora não' }).click()
  await expect(page.getByLabel('Mensagem')).toBeVisible()
})
