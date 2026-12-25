import { defineVitestConfig } from '@nuxt/test-utils/config'

export default defineVitestConfig({
  test: {
    environment: 'nuxt',
    setupFiles: './setup.ts',
    environmentOptions: {
      nuxt: {
        domEnvironment: process.env.VITEST_DOM_ENV as 'happy-dom' | 'jsdom',
        mock: {
          indexedDb: true,
        },
      },
    },
    // run the files in the same worker
    maxWorkers: 1,
    ui: false,
  },
})
