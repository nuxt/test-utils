import { fileURLToPath } from 'node:url'
import { $fetch, setup } from '@nuxt/test-utils/e2e'
import { describe, expect, it } from 'vitest'

await setup({
  rootDir: fileURLToPath(new URL('../../', import.meta.url)),
  dev: true,
  envName: 'staging',
  nuxtConfig: {
    $env: {
      staging: {
        runtimeConfig: {
          public: {
            envNameTest: 'staging-dev',
          },
        },
      },
    },
  } as Record<string, unknown>,
})

describe('server (dev) with envName', () => {
  it('applies the environment-specific config to the dev server', async () => {
    const config = await $fetch<{ envNameTest?: string }>('/api/public-runtime-config')
    expect(config.envNameTest).toBe('staging-dev')
  })
})
