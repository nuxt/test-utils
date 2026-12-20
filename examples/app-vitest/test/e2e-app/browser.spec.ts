import { describe, expect, it } from 'vitest'
import { useTestApp } from '@nuxt/test-utils/e2e'

describe('e2e-app browser', async () => {
  const { createPage, getBrowser } = await useTestApp({ browser: true })

  it('renders page against shared server', { timeout: 20000 }, async () => {
    const page = await createPage('/')
    const text = await page.getByRole('heading', { name: 'Get started' }).textContent()
    expect(text).toContain('Get started')
    await page.close()
  })

  it('inherits default browserOptions from setupTestApp', { timeout: 20000 }, async () => {
    const page = await createPage('/')
    const userAgent = await page.evaluate(() => navigator.userAgent)
    expect(userAgent).toBe('nuxt-test-default')
    await page.close()
  })

  it('returns active browser instance', async () => {
    const browser = await getBrowser()
    expect(browser.isConnected()).toBe(true)
  })
})
