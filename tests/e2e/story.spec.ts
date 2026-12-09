import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const demoPassword = 'demo-private-story-2026'

async function unlock(page: Page, password = demoPassword) {
  await page.getByTestId('password').fill(password)
  await page.getByTestId('unlock').click()
}

test('rejects a wrong key and unlocks with the correct key on mobile', async ({ page }) => {
  const payloadRequests: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).pathname.endsWith('/payload.json')) {
      payloadRequests.push(request.url())
    }
  })

  await page.goto('./')
  await expect(page.getByTestId('password')).toBeVisible()
  await expect(page.getByTestId('story')).toBeHidden()
  expect(payloadRequests).toHaveLength(0)

  await unlock(page, 'incorrecta')
  await expect(page.getByTestId('unlock-error')).toContainText('No se pudo desbloquear')
  await expect(page.getByTestId('story')).toBeHidden()
  expect(payloadRequests[0]).toMatch(/\/private-story\/payload\.json$/)

  await unlock(page)
  const story = page.getByTestId('story')
  await expect(story).toBeVisible()
  const heading = story.getByRole('heading', { name: 'Una historia de prueba' })
  await expect(heading).toBeFocused()
  const image = story.getByRole('img', { name: 'brujula.png' })
  await expect(image).toHaveAttribute('src', /^blob:/)
  await expect.poll(() => image.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  await expect(page.getByTestId('unlock-error')).toBeEmpty()

  const layout = await page.evaluate(() => ({
    viewport: window.innerWidth,
    content: document.documentElement.scrollWidth,
  }))
  expect(layout.content).toBeLessThanOrEqual(layout.viewport)

  await story.getByRole('button', { name: 'Volver a bloquear' }).click()
  await expect(story).toBeHidden()
  await expect(image).toHaveCount(0)
  await expect(page.getByTestId('password')).toBeFocused()

  await unlock(page)
  await expect(story).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('story')).toBeHidden()
  await expect(page.getByTestId('password')).toHaveValue('')
})

test('rejects ciphertext modified in transit even with the correct key', async ({ page }) => {
  await page.route('**/payload.json', async route => {
    const response = await route.fetch()
    const envelope = (await response.json()) as { ciphertext: string }
    const first = envelope.ciphertext.startsWith('A') ? 'B' : 'A'

    await route.fulfill({
      response,
      json: { ...envelope, ciphertext: first + envelope.ciphertext.slice(1) },
    })
  })

  await page.goto('./')
  await unlock(page)
  await expect(page.getByTestId('unlock-error')).toContainText('No se pudo desbloquear')
  await expect(page.getByTestId('story')).toBeHidden()
})

test('clears decrypted content when the publication expires in an open tab', async ({ page }) => {
  const start = new Date('2026-01-01T12:00:00Z')
  const deadline = new Date(start.getTime() + 60_000)
  await page.clock.install({ time: start })
  await page.route(url => url.pathname === '/private-story/', async route => {
    const response = await route.fetch()
    const html = await response.text()

    await route.fulfill({
      response,
      body: html.replace(/data-expires(?:="")?(?=[\s>])/, `data-expires="${deadline.toISOString()}"`),
    })
  })

  await page.goto('./')
  await unlock(page)
  await expect(page.getByTestId('story')).toBeVisible()
  await page.clock.fastForward(60_000)
  await expect(page.getByTestId('story')).toBeHidden()
  await expect(page.getByTestId('password')).toBeHidden()
  await expect(page.getByText('Este archivo ya no está disponible.')).toBeVisible()
})

test('keeps the experience usable without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext

    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
      if (type.toLowerCase().includes('webgl')) return null

      return Reflect.apply(original, this, [type, options])
    } as typeof original
  })

  await page.goto('./')
  const scene = page.getByTestId('scene')
  await expect(scene).toBeAttached()
  await scene.scrollIntoViewIfNeeded()
  await expect(scene).toHaveAttribute('data-webgl', 'fallback')
  await unlock(page)
  await expect(page.getByTestId('story')).toBeVisible()
  await expect(scene.locator('canvas')).toHaveCount(0)
})

test('uses the static scene when reduced motion is requested', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  const scene = page.getByTestId('scene')
  await expect(scene).toBeAttached()
  await scene.scrollIntoViewIfNeeded()
  await expect(scene).toHaveAttribute('data-webgl', 'fallback')
  await expect(scene.locator('canvas')).toHaveCount(0)
  await unlock(page)
  await expect(page.getByTestId('story')).toBeVisible()
})

test('has no automated WCAG A or AA findings before or after unlocking', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await expect(page.getByTestId('password')).toBeVisible()
  const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

  const locked = await new AxeBuilder({ page }).withTags(tags).analyze()
  expect(locked.violations).toEqual([])

  await unlock(page)
  await expect(page.getByTestId('story')).toBeVisible()
  const unlocked = await new AxeBuilder({ page }).withTags(tags).analyze()
  expect(unlocked.violations).toEqual([])
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('keeps the form disabled and avoids serializing the password', async ({ page }) => {
    await page.goto('./')
    const password = page.getByTestId('password')
    await expect(page.getByTestId('unlock')).toBeDisabled()
    await expect(password).not.toHaveAttribute('name', /.+/)
    await password.fill('clave-que-no-debe-enviarse')
    await password.press('Enter')
    expect(new URL(page.url()).search).toBe('')
  })
})
