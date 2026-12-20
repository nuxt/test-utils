import type { TestProject } from 'vitest/node'
import { setupTestApp } from '@nuxt/test-utils/e2e'

export default (project: TestProject) => setupTestApp({
  dev: project.name === 'e2e-app-dev',
  browserOptions: {
    launch: {
      args: ['--user-agent=nuxt-test-default'],
    },
  },
}, project)
