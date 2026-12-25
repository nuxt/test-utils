import { describe, expect, it } from 'vitest'
import { useTestApp } from '@nuxt/test-utils/e2e'

describe.for(
  ['nuxt-test-1', 'nuxt-test-2'],
)('e2e-app browser options (%s)', async (userAgent) => {
  const { createPage } = await useTestApp({
    browser: true,
    browserOptions: {
      launch: {
        args: [`--user-agent=${userAgent}`],
      },
    },
  })

  it('overrides default browserOptions launch args', { timeout: 20000 }, async () => {
    const page = await createPage('/')
    expect(await page.evaluate(() => navigator.userAgent)).toBe(userAgent)
    await page.close()
  })
})
