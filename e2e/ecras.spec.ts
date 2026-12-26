import AxeBuilder from '@axe-core/playwright'
import { demo, expect, PAGES, test } from './base'
import { DEMO } from '../playwright.config'

const SIZES = [
  [320, 640],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1440, 900],
] as const
for (const [width, height] of SIZES)
  test(`${width} px: nada sai do ecrã, a barra não tapa nada e não há ligações mortas`, async ({ page }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width, height })
    await demo(page)
    const problems: string[] = []
    for (const path of PAGES) {
      await page.goto(DEMO + path)
      await page.waitForSelector('h1')
      const found = await page.evaluate(async () => {
        await document.fonts.ready
        const out: string[] = []
        const wide = document.documentElement.scrollWidth - innerWidth
        if (wide > 0) out.push(`passa ${wide}px`)
        if (document.querySelectorAll('h1').length !== 1)
          out.push('títulos principais: ' + document.querySelectorAll('h1').length)
        for (const a of document.querySelectorAll('a'))
          if (!a.getAttribute('href') || a.getAttribute('href') === '#') out.push('ligação morta: ' + a.textContent)
        for (const el of document.querySelectorAll<HTMLElement>('main button, main a, nav a')) {
          const r = el.getBoundingClientRect()
          if (r.width && !el.closest('p') && (r.height < 24 || r.width < 24))
            out.push(`alvo pequeno: ${el.textContent || el.ariaLabel} ${Math.round(r.width)}×${Math.round(r.height)}`)
        }
        const nav = document.querySelector('nav')?.getBoundingClientRect()
        if (nav) {
          scrollTo(0, document.documentElement.scrollHeight)
          await new Promise((r) => setTimeout(r, 60))
          const last = [...document.querySelectorAll<HTMLElement>('main button, main a')]
            .filter((x) => x.offsetParent)
            .map((x) => x.getBoundingClientRect())
          const low = Math.max(0, ...last.map((r) => r.bottom))
          if (low > nav.top + 1) out.push(`a barra tapa ${Math.round(low - nav.top)}px`)
        }
        return out
      })
      problems.push(...found.map((x) => `${path}: ${x}`))
    }
    expect(problems).toEqual([])
  })

for (const theme of ['claro', 'escuro'])
  for (const half of [0, 1, 2])
    test(`acessibilidade, modo ${theme}, parte ${half + 1}`, async ({ page }) => {
      test.setTimeout(60_000)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await demo(page, '/hoje', theme === 'escuro' ? 'estado&tema=escuro' : 'estado')
      const problems: string[] = []
      for (const path of PAGES.filter((_, i) => i % 3 === half)) {
        await page.goto(DEMO + path)
        await page.waitForSelector('h1')
        const { violations } = await new AxeBuilder({ page: page as never })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
        for (const v of violations)
          problems.push(
            `${path} ${v.id}: ${v.nodes
              .slice(0, 3)
              .map((n) => n.target + ' ' + (n.any[0]?.message ?? ''))
              .join(' | ')}`,
          )
      }
      expect(problems).toEqual([])
    })

test('usa-se só com o teclado e respeita movimento reduzido', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await demo(page, '/estado')
  await page.getByRole('radio', { checked: true }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('radio', { checked: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/tempo/)
  const moving = await page.evaluate(
    () => document.getAnimations().filter((a) => Number(a.effect?.getComputedTiming().duration) > 50).length,
  )
  expect(moving).toBe(0)
  await page.goto(`${DEMO}/perfil/privacidade`)
  await page.getByRole('button', { name: /Histórico do estado/ }).press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Histórico do estado/ })).toBeFocused()
})
