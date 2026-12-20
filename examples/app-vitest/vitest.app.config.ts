import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'e2e-app',
          include: ['test/e2e-app/*.{test,spec}.ts'],
          globalSetup: ['test/e2e-app/global-setup.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'e2e-app-dev',
          include: ['test/e2e-app/*.{test,spec}.ts'],
          globalSetup: ['test/e2e-app/global-setup.ts'],
          environment: 'node',
          env: {
            TEST_DEV: 'true',
          },
        },
      },
    ],
  },
})
