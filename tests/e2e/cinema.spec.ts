import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const demoPassword = 'demo-private-story-2026'
const chapterIds = ['cafe', 'glamping', 'coincidencias', 'sanmartin', 'empire', 'atitlan', 'antigua', 'epilogue']
const demoFirstTitle = 'Una historia de prueba'
const demoLastTitle = 'Carta de prueba'

async function openMemories(page: Page) {
  await page.getByTestId('password').fill(demoPassword)
  await page.getByRole('button', { name: 'Abrir los recuerdos' }).click()
  await expect(page.getByTestId('story')).toBeVisible()
}

async function expectNoHorizontalOverflow(page: Page) {
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )).toBeLessThanOrEqual(1)
}

test('navigates all eight chapters, reaches the letter and relocks the memories', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  const chapters = page.getByTestId('chapter')
  await expect(chapters).toHaveCount(0)
  await expect(page.getByText(demoFirstTitle, { exact: true })).toHaveCount(0)
  if (!testInfo.project.use.isMobile) {
    await page.getByTestId('password').fill('clave-incorrecta')
    await page.getByRole('button', { name: 'Abrir los recuerdos' }).click()
    await expect(page.getByTestId('unlock-error')).toContainText('No se pudo desbloquear')
    await expect(chapters).toHaveCount(0)
  }
  await openMemories(page)
  await expect(chapters).toHaveCount(chapterIds.length)
  expect(await chapters.evaluateAll(nodes => nodes.map(node => node.getAttribute('data-chapter')))).toEqual(chapterIds)

  const nav = page.getByRole('navigation', { name: 'Capítulos' })
  const chapterLinks = nav.getByRole('link')
  await expect(chapterLinks).toHaveCount(chapterIds.length)
  for (const [index] of chapterIds.entries()) {
    const link = chapterLinks.nth(index)
    if (testInfo.project.use.hasTouch) await link.tap()
    else await link.click()

    const heading = chapters.nth(index).getByRole('heading').first()
    await expect(heading).toBeInViewport()
    await expect(heading).toBeFocused()
    await expect(nav.locator('[aria-current="location"]')).toHaveCount(1)
  }

  const letter = chapters.last()
  await expect(letter.getByRole('heading', { name: demoLastTitle })).toBeInViewport()
  await page.getByRole('button', { name: 'Volver a bloquear' }).click()
  await expect(chapters).toHaveCount(0)
  await expect(page.getByTestId('password')).toBeFocused()
})

test('keeps the locked and open views within portrait and landscape widths', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await expectNoHorizontalOverflow(page)

  if (testInfo.project.use.isMobile) {
    for (const width of [360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 })
      await expectNoHorizontalOverflow(page)
      await expect(page.getByTestId('password')).toBeVisible()
    }
  }

  await openMemories(page)
  await expectNoHorizontalOverflow(page)
  if (testInfo.project.use.isMobile) {
    for (const width of [360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 })
      await expectNoHorizontalOverflow(page)
    }

    await page.setViewportSize({ width: 844, height: 390 })
    await expectNoHorizontalOverflow(page)
  }

  await page.getByRole('heading', { name: demoLastTitle }).scrollIntoViewIfNeeded()
  await expect(page.getByRole('heading', { name: demoLastTitle })).toBeInViewport()
})

test('opens the memories and follows a chapter link with the keyboard', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  const password = page.getByTestId('password')
  await expect(page.getByTestId('unlock')).toBeEnabled()
  await password.focus()
  await page.keyboard.type(demoPassword)
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('unlock')).toBeFocused()
  await page.keyboard.press('Enter')

  const first = page.getByRole('heading', { name: demoFirstTitle })
  await expect(first).toBeFocused()
  const lastLink = page.getByRole('navigation', { name: 'Capítulos' }).getByRole('link').last()
  await lastLink.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: demoLastTitle })).toBeInViewport()
})

test('exposes only authenticated ciphertext and no direct original routes', async ({ page, request }) => {
  const response = await request.get('./payload.json')
  expect(response.ok()).toBe(true)
  const body = await response.text()
  expect(body).not.toContain(demoFirstTitle)
  expect(body).not.toContain(demoLastTitle)
  expect(body).not.toContain('brujula.png')
  expect(body).toContain('"ciphertext"')
  for (const name of ['brujula.png', 'assets/brujula.png', 'content/demo.enc.json']) {
    expect((await request.get(`./${name}`)).status()).toBe(404)
  }

  await page.goto('./#capitulo-08')
  await expect(page.getByTestId('password')).toBeVisible()
  await expect(page.getByTestId('chapter')).toHaveCount(0)
})

test('the complete experience stays accessible without graphics acceleration', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
      if (type.toLowerCase().includes('webgl')) return null

      return Reflect.apply(original, this, [type, options])
    } as typeof original
  })
  await page.goto('./')
  await expect(page.getByTestId('scene')).toHaveAttribute('data-webgl', 'fallback')
  await openMemories(page)
  await expect(page.getByTestId('chapter')).toHaveCount(chapterIds.length)
  const letter = page.getByRole('heading', { name: demoLastTitle })
  await letter.scrollIntoViewIfNeeded()
  await expect(letter).toBeInViewport()
  await expect(page.locator('canvas')).toHaveCount(0)

  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(result.violations).toEqual([])
})
