import { defu } from 'defu'
import { createPageForContext, getBrowserForContext } from '../browser.ts'
import type { createPage, getBrowser } from '../browser.ts'
import { initTestContext, setTestContext } from '../context.ts'
import type { isDev } from '../context.ts'
import { createFetchForContext, fetchForContext, urlForContext } from '../server.ts'
import type { $fetch, fetch, url } from '../server.ts'
import { setupClient, setupServer, teardownTest } from '../setup.ts'
import { setupMaps } from '../setup/index.ts'
import { waitWithTeardown, warnIfVitestNuxtEnv } from '../utils.ts'
import type { TestContext, TestOptions } from '../types.ts'
import {
  getTestAppContext,
  preloadTestAppContext,
  setTestAppContext,
  validateTestAppContext,
} from './context.ts'
import type { ContextProvider, TestAppContext } from './context.ts'

export type SetupTestAppOptions = Partial<Omit<TestOptions, 'browser' | 'browserOptions' | 'server'>> & {
  browserOptions?: Partial<TestOptions['browserOptions']>
}

export type UseTestAppOptions = Partial<
  Pick<TestOptions, 'browser' | 'setupTimeout' | 'teardownTimeout'>
> & {
  browserOptions?: Partial<TestOptions['browserOptions']>
}

export interface TestApp {
  $fetch: typeof $fetch
  fetch: typeof fetch
  url: typeof url
  isDev: typeof isDev
  createPage: typeof createPage
  getBrowser: typeof getBrowser
}

/**
 * Builds and starts a Nuxt server once to be shared across test files via `useTestApp()`.
 *
 * @param options - options for setting up the test server.
 * @param provider - context provider (e.g. Vitest's `TestProject`).
 * @returns teardown function
 * @example
 * ```ts
 * // test/e2e/global-setup.ts
 * import type { TestProject } from 'vitest/node'
 * import { setupTestApp } from '@nuxt/test-utils/e2e'
 *
 * export default async (project: TestProject) => {
 *   const teardown = await setupTestApp({}, project)
 *   return async () => {
 *     await teardown()
 *   }
 * }
 * ```
 */
export async function setupTestApp(options: SetupTestAppOptions = {}, provider?: ContextProvider) {
  validateTestAppContext(provider)

  const ctx = initTestContext(options as Partial<TestOptions>)

  await setupServerWithTimeout(ctx)

  ctx.teardown ??= []
  ctx.teardown.unshift(setTestAppContext(ctx, provider))

  return () => teardownTest(ctx)
}

/**
 * Uses the shared Nuxt server started by `setupTestApp()` in the current test file and returns the supported utilities to interact with it.
 *
 * @param options - options for the test file.
 * @returns test utilities
 * @example
 * ```ts
 * import { useTestApp } from '@nuxt/test-utils/e2e'
 *
 * const { $fetch, createPage } = await useTestApp({ browser: true })
 * ```
 */
export async function useTestApp(options: UseTestAppOptions = {}): Promise<TestApp> {
  warnIfVitestNuxtEnv()

  await preloadTestAppContext()
  const appContext = getTestAppContext()
  if (!appContext?.url) {
    throw new Error('No server URL is available. (Forgot calling `setupTestApp()`?)')
  }

  const ctx = initTestContext(mergeTestAppOptions(options, appContext))

  await setupMaps[ctx.options.runner]({
    beforeAll: async () => {
      setTestContext(ctx)
      await setupClient(ctx)
    },
    afterAll: async () => {
      try {
        await teardownTest(ctx)
      }
      finally {
        setTestContext(undefined)
      }
    },
    beforeEach: () => {},
    afterEach: () => {},
    setup: () => Promise.resolve(),
    ctx,
  })

  return {
    $fetch: createFetchForContext(ctx),
    fetch: (path, options) => fetchForContext(ctx, path, options),
    url: path => urlForContext(ctx, path),
    isDev: () => ctx.options.dev,
    createPage: (path, options) => createPageForContext(ctx, path, options),
    getBrowser: () => getBrowserForContext(ctx),
  }
}

async function setupServerWithTimeout(ctx: TestContext) {
  const { setupTimeout, teardownTimeout } = ctx.options

  const timedOut = await waitWithTeardown(setupServer(ctx), {
    timeout: setupTimeout,
    teardownTimeout,
    teardown: () => teardownTest(ctx),
  })

  if (timedOut) {
    const logs = ctx.serverLogs.slice(-50).join('\n')
    throw new Error(`Nuxt test setup timed out after ${setupTimeout}ms. Increase \`setupTimeout\` in your \`setupTestApp()\` options if this is expected.${logs ? `\n\nServer output:\n${logs}` : ''}`)
  }
}

function mergeTestAppOptions(options: UseTestAppOptions, appContext: TestAppContext): Partial<TestOptions> {
  const merged = defu(
    {
      ...options,
      host: appContext.url,
    },
    appContext.options,
  ) as Partial<TestOptions>

  // Keep override args last so they win
  if (merged.browserOptions?.launch?.args) {
    const defaultArgs = appContext.options.browserOptions?.launch?.args
    const overrideArgs = options.browserOptions?.launch?.args
    if (defaultArgs && overrideArgs) {
      merged.browserOptions.launch.args = [...defaultArgs, ...overrideArgs]
    }
  }

  return merged
}
