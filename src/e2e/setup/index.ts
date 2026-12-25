import { createTestContext, setTestContext } from '../context.ts'
import { setupClient, setupServer, teardownTest } from '../setup.ts'
import { warnIfVitestNuxtEnv } from '../utils.ts'
import type { TestHooks, TestOptions } from '../types.ts'
import setupBun from './bun.ts'
import setupCucumber from './cucumber.ts'
import setupJest from './jest.ts'
import setupVitest from './vitest.ts'

export const setupMaps = {
  bun: setupBun,
  cucumber: setupCucumber,
  jest: setupJest,
  vitest: setupVitest,
}

export function createTest(options: Partial<TestOptions>): TestHooks {
  const ctx = createTestContext(options)

  const beforeEach = () => {
    setTestContext(ctx)
  }

  const afterEach = () => {
    setTestContext(undefined)
  }

  const afterAll = async () => {
    try {
      await teardownTest(ctx)
    }
    finally {
      setTestContext(undefined)
    }
  }

  const beforeAll = async () => {
    setTestContext(ctx)
    await setupServer(ctx)
    await setupClient(ctx)
  }

  return {
    beforeEach,
    afterEach,
    afterAll,
    beforeAll,
    setup: beforeAll,
    ctx,
  }
}

export function setupTestRunner(hooks: TestHooks) {
  const setupFn = setupMaps[hooks.ctx.options.runner]
  if (!setupFn) {
    throw new Error(`No supported test runner specified or detected (supported: ${Object.keys(setupMaps).join(', ')})`)
  }
  return setupFn(hooks)
}

export async function setup(options: Partial<TestOptions> = {}) {
  warnIfVitestNuxtEnv()

  const hooks = createTest(options)

  await setupTestRunner(hooks)
}
