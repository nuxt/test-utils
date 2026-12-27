import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { $fetch, setup, useTestContext } from '@nuxt/test-utils/e2e'

await setup({
  rootDir: fileURLToPath(new URL('../../', import.meta.url)),
  dev: true,
  build: false,
})

describe('server (dev, build: false)', () => {
  it('serves the app without a separate build', async () => {
    const ctx = useTestContext()
    expect(ctx.nuxt).toBeUndefined()
    expect(existsSync(ctx.options.nuxtConfig.buildDir!)).toBe(true)

    const html = await $fetch<string>('/')
    expect(html).toContain('<!DOCTYPE html>')
  })
})
