import { afterAll } from 'bun:test'
import { setupTestApp } from '@nuxt/test-utils/e2e'

const teardown = await setupTestApp({
  browserOptions: {
    launch: {
      args: ['--user-agent=nuxt-test-default'],
    },
  },
})

afterAll(teardown, 60_000)
