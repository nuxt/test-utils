import { fileURLToPath } from 'node:url'
import { createPage, setup, url } from '@nuxt/test-utils/e2e'
import { describe, expect, it } from 'vitest'
import { isWindows } from 'std-env'

await setup({
  rootDir: fileURLToPath(new URL('../../', import.meta.url)),
  browser: true,
  setupTimeout: isWindows ? 240000 : 120000,
})

describe('browser', () => {
  it('runs a test', { timeout: 20000 }, async () => {
    const page = await createPage('/')
    const text = await page.getByRole('heading', { name: 'Get started' }).textContent()
    expect(text).toContain('Get started')
    await page.close()
  })

  it('navigates with waitUntil route', { timeout: 20000 }, async () => {
    const page = await createPage()
    const gotoOptions = { waitUntil: 'route' as const }

    await page.goto(url('/'), gotoOptions)
    await page.goto('/?tab=1', gotoOptions)

    expect(page.url()).toBe(url('/?tab=1'))
    await page.close()
  })
})
