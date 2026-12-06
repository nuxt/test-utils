import { fileURLToPath } from 'node:url'
import { $fetch, setup } from '@nuxt/test-utils/e2e'
import { describe, expect, it } from 'vitest'

await setup({
  rootDir: fileURLToPath(new URL('../../', import.meta.url)),
  envName: 'staging',
  nuxtConfig: {
    $env: {
      staging: {
        runtimeConfig: {
          public: {
            envNameTest: 'staging',
          },
        },
      },
    },
  } as Record<string, unknown>,
})

describe('server with envName', () => {
  it('applies the environment-specific config', async () => {
    const config = await $fetch<{ envNameTest?: string }>('/api/public-runtime-config')
    expect(config.envNameTest).toBe('staging')
  })
})
