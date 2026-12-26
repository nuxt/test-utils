import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { $fetch, setup } from '@nuxt/test-utils/e2e'

await setup({
  rootDir: fileURLToPath(new URL('../../', import.meta.url)),
  dev: true,
  build: false,
  nuxtConfig: {
    app: {
      // With `build: false`, if `app.baseURL` is set in `nuxt.config.ts`, pass the same value here.
      // This lets `setup()` reliably wait for the server to be ready and avoid flaky tests.
      baseURL: '/test-dev-base/',
    },
  },
})

describe('server (dev, build: false) with baseURL', () => {
  it('serves the app under the configured baseURL', async () => {
    const html = await $fetch<string>('/test-dev-base/')
    expect(html).toContain('<!DOCTYPE html>')
    expect(html).toContain('/test-dev-base/_nuxt/')
  })
})
