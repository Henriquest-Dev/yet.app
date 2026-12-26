import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './router'
import { db } from '@/data/db'
import { createGoal, prepareSession, saveEvidence } from '@/data/repo'
import { empty, input, person, setClock, task } from '@/test/make'

vi.setConfig({ testTimeout: 15_000 })
const open = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}
const tap = async (name: string | RegExp) => userEvent.click((await screen.findAllByRole('button', { name }))[0]!)
let clock: ReturnType<typeof setClock>
beforeEach(async () => {
  clock = setClock('2026-12-26T14:00:00.000Z')
  await empty()
})

describe('primeira entrada', () => {
  it('sem perfil, qualquer endereço leva ao início', async () => {
    const router = open('/hoje')
    expect(await screen.findByRole('button', { name: 'Começar' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/')
  })
  it('cria a primeira meta livre sem conta nem exemplos', async () => {
    const router = open('/inicio')
    await userEvent.type(await screen.findByLabelText('Nome'), 'Ana')
    await tap('Continuar')
    await tap(/Escrever a minha meta/)
    await tap('Continuar')
    expect(await screen.findByRole('alert')).toBeVisible()
    await userEvent.type(screen.getByLabelText('Quero conseguir…'), 'Falar em público')
    await tap('Continuar')
    await screen.findByRole('heading', { name: 'Define a meta.' })
    await tap('Continuar')
    await tap('Ver o meu plano')
    await tap('Começar o plano')
    await waitFor(() => expect(router.state.location.pathname).toMatch(/ponto-de-partida/))
    await tap('Deixar para depois')
    await tap('Saltar')
    expect(await screen.findByRole('heading', { name: 'Olá, Ana.' })).toBeVisible()
    expect((await db.goals.toArray()).map((g) => g.title)).toEqual(['Falar em público'])
    expect(await db.records.count()).toBe(0)
  })
})

describe('sessão completa', () => {
  it('escrever em vez de gravar, concluir e ver o mesmo número em todas as áreas', async () => {
    await person()
    const { id } = await prepareSession('ingles', { ...task, evidence: 'texto' }, 5)
    const router = open(`/sessao/${id}`)
    await tap('Começar sessão')
    await tap('Escrever aqui')
    await userEvent.type(await screen.findByRole('textbox'), 'I went to work.')
    await tap('Guardar e rever')
    await tap('Guardar e concluir')
    expect(await screen.findByText('13 / 20')).toBeVisible()
    for (const path of ['/metas', '/metas/ingles', '/evolucao', '/hoje']) {
      await act(() => router.navigate(path))
      expect((await screen.findAllByText(/^65%$/)).length, path).toBeGreaterThan(0)
    }
    expect((await db.records.toArray())[0]!.text).toBe('I went to work.')
  })
})

describe('Hoje', () => {
  it('muda de meta e muda a tarefa', async () => {
    await person()
    await createGoal(
      'leitura',
      input({
        title: 'Ler 3 livros',
        label: 'Leitura',
        kind: 'leitura',
        measure: 'contagem',
        unit: 'livros',
        target: 3,
      }),
    )
    open('/hoje')
    const ingles = await screen.findByRole('button', { name: 'Inglês' })
    expect(ingles).toHaveAttribute('aria-pressed', 'true')
    const before = document.querySelector('main')!.textContent
    await tap('Leitura')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Leitura' })).toHaveAttribute('aria-pressed', 'true'))
    expect(document.querySelector('main')!.textContent).not.toBe(before)
  })
})

describe('retoma', () => {
  it('três sessões em falta abrem a retoma uma só vez', async () => {
    clock.to('2026-12-01T08:00:00.000Z')
    await person()
    clock.to('2026-12-26T14:00:00.000Z')
    const router = open('/hoje')
    await waitFor(() => expect(router.state.location.pathname).toBe('/retomar'))
    await tap(/Fechar|Voltar/)
    await waitFor(() => expect(router.state.location.pathname).toBe('/hoje'))
    await screen.findByRole('heading', { name: /Olá/ })
    await new Promise((r) => setTimeout(r, 300))
    expect(router.state.location.pathname).toBe('/hoje')
  })
})

describe('registos', () => {
  it('guarda uma nota e apaga-a com confirmação', async () => {
    await person()
    const r = await saveEvidence({ goalId: 'ingles', type: 'nota', title: 'A minha nota', text: 'Consegui responder.' })
    open(`/registos/${r.id}`)
    expect(await screen.findByText('Consegui responder.')).toBeVisible()
    await tap(/Apagar/)
    const dialog = await screen.findByRole('dialog')
    expect(await db.records.count()).toBe(1)
    await userEvent.click(within(dialog).getByRole('button', { name: /Apagar/ }))
    await waitFor(async () => expect(await db.records.count()).toBe(0))
  })
})

it('um endereço que não existe tem saída', async () => {
  await person()
  open('/nada-aqui')
  expect(await screen.findByRole('heading')).toBeVisible()
  expect(screen.getAllByRole('link').length + screen.queryAllByRole('button').length).toBeGreaterThan(0)
})
