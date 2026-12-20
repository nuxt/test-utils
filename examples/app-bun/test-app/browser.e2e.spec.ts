import { describe, expect, it } from 'bun:test'
import { isWindows } from 'std-env'
import { useTestApp } from '@nuxt/test-utils/e2e'

describe('test-app browser', async () => {
  const { createPage } = await useTestApp({ browser: true })

  it('renders page against shared server', async () => {
    const page = await createPage('/')
    const text = await page.getByRole('heading', { name: 'Get started' }).textContent()
    expect(text).toContain('Get started')
    await page.close()
  }, isWindows ? 120000 : 20000)

  it('inherits default browserOptions from setupTestApp', async () => {
    const page = await createPage('/')
    const userAgent = await page.evaluate(() => navigator.userAgent)
    expect(userAgent).toBe('nuxt-test-default')
    await page.close()
  }, isWindows ? 120000 : 20000)
})
