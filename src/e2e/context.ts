import { resolve } from 'node:path'
import { defu } from 'defu'
import { withTrailingSlash } from 'ufo'
import type { DateString } from 'compatx'
import { isWindows } from 'std-env'
import { detectTestRunner } from './utils.ts'
import type {
  TestContext,
  TestOptions,
} from './types.ts'
import { getTestAppContext } from './app/context.ts'

let currentContext: TestContext | undefined

export function initTestContext(options: Partial<TestOptions>): TestContext {
  const _options: Partial<TestOptions> = defu(options, {
    testDir: resolve(process.cwd(), 'test'),
    fixture: 'fixture',
    configFile: 'nuxt.config',
    setupTimeout: isWindows ? 240_000 : 120_000,
    teardownTimeout: isWindows ? 60_000 : 30_000,
    serverStartTimeout: isWindows ? 120_000 : 60_000,
    dev: !!JSON.parse(process.env.NUXT_TEST_DEV || 'false'),
    logLevel: 1,
    server: true,
    build: (options.browser !== false) || (options.server !== false),
    env: {},
    nuxtConfig: {
      // suppress compatibility date warning for runtime environment tests
      compatibilityDate: '2024-04-03' as DateString,
    },
    browserOptions: {
      type: 'chromium' as const,
    },
    captureServerLogs: true,
  } satisfies Partial<TestOptions>)

  if (process.env.NUXT_TEST_LOG_LEVEL) {
    _options.logLevel = Number(process.env.NUXT_TEST_LOG_LEVEL)
  }

  if (!_options.dev) {
    _options.env!.NODE_ENV ||= 'production'
  }

  // Disable build and server if endpoint is provided
  if (_options.host) {
    _options.build = false
    _options.server = false
  }

  _options.runner ||= detectTestRunner()

  return {
    options: _options as TestOptions,
    url: withTrailingSlash(_options.host),
    serverLogs: [],
  }
}

export function createTestContext(options: Partial<TestOptions>): TestContext {
  return setTestContext(initTestContext(options))
}

export function useTestContext(): TestContext {
  recoverContextFromEnv()
  if (!currentContext) {
    throw new Error('No context is available. (Forgot calling setup, useTestApp or createTestContext?)')
  }
  return currentContext
}

export function setTestContext(context: TestContext): TestContext
export function setTestContext(context?: TestContext): TestContext | undefined
export function setTestContext(context?: TestContext): TestContext | undefined {
  currentContext = context
  return currentContext
}

export function getContext() {
  const ctx = currentContext ?? getTestAppContext() ?? getContextFromEnv()
  if (!ctx) {
    throw new Error('No context is available. (Forgot calling setup, useTestApp or createTestContext?)')
  }
  return ctx
}

export function isDev() {
  return getContext().options.dev ?? false
}

export function recoverContextFromEnv() {
  if (!currentContext) {
    const ctx = getContextFromEnv()
    if (ctx) {
      setTestContext(ctx)
    }
  }
}

export function exposeContextToEnv() {
  const { options, browser, url } = currentContext!
  process.env.NUXT_TEST_CONTEXT = JSON.stringify({ options, browser, url })
}

function getContextFromEnv(): TestContext | undefined {
  const raw = process.env.NUXT_TEST_CONTEXT
  return raw ? JSON.parse(raw) : undefined
}
