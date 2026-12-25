import { defineVitestConfig } from '@nuxt/test-utils/config'
import { playwright } from '@vitest/browser-playwright'

export default defineVitestConfig({
  test: {
    dir: './test/browser',
    environment: 'nuxt',
    browser: {
      enabled: true,
      provider: playwright() as never,
      instances: [{ browser: 'chromium' }],
    },
    setupFiles: ['./test/browser/setup.ts'],
  },
})
