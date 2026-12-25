import { toSerializable } from '../../utils.ts'
import { detectTestRunner } from '../utils.ts'
import type { TestOptions, TestRunner } from '../types.ts'

/**
 * Context provider used to share test context from `globalSetup` with test workers.
 */
export interface ContextProvider {
  /**
   * `provide` method from Vitest's `TestProject`.
   */
  provide?: (key: never, value: never) => void
}

export interface TestAppContext {
  url?: string
  options: Partial<ReturnType<typeof pickContextOptions>>
}

interface ContextAdapter {
  validate: (provider?: ContextProvider) => void
  set: (context: TestAppContext, provider?: ContextProvider) => (() => void) | void
  get: () => TestAppContext | undefined
  preload?: () => Promise<void>
}

const envContextAdapter: ContextAdapter = {
  validate() {
    if (process.env.__NUXT_TEST_APP_CONTEXT__) {
      throw new Error('`setupTestApp()` has already been called in this process')
    }
  },
  set(context) {
    envContextAdapter.validate()
    process.env.__NUXT_TEST_APP_CONTEXT__ = JSON.stringify(context)
    return () => {
      delete process.env.__NUXT_TEST_APP_CONTEXT__
    }
  },
  get() {
    return process.env.__NUXT_TEST_APP_CONTEXT__
      ? JSON.parse(process.env.__NUXT_TEST_APP_CONTEXT__)
      : undefined
  },
}

function createVitestContextAdapter(): ContextAdapter {
  const NUXT_TEST_CONTEXT_KEY = 'nuxt-test-utils:app-context'

  let vitestInject: typeof import('vitest')['inject'] | undefined

  return {
    validate({ provide } = {}) {
      if (!provide) {
        throw new Error('`setupTestApp()` requires Vitest\'s `project` (e.g. `(project) => setupTestApp(options, project)`)')
      }
    },
    set(context, { provide } = {}) {
      provide!(NUXT_TEST_CONTEXT_KEY as never, context as never)
    },
    get() {
      return vitestInject?.(NUXT_TEST_CONTEXT_KEY as never)
    },
    async preload() {
      vitestInject ||= await import('vitest').then(r => r.inject)
    },
  }
}

const contextAdapters: Partial<Record<TestRunner, ContextAdapter>> = {
  vitest: createVitestContextAdapter(),
}

function getContextAdapter() {
  const runner = detectTestRunner()
  return (runner && contextAdapters[runner]) || envContextAdapter
}

function pickContextOptions({ browserOptions, dev, runner, setupTimeout, teardownTimeout }: Partial<TestOptions>) {
  return { browserOptions, dev, runner, setupTimeout, teardownTimeout }
}

export function validateTestAppContext(provider?: ContextProvider) {
  getContextAdapter().validate(provider)
}

export function setTestAppContext(ctx: TestAppContext, provider?: ContextProvider) {
  const { value: options, omitted } = toSerializable(
    pickContextOptions(ctx.options),
  ) as { value: TestAppContext['options'], omitted: string[] }

  if (omitted.length) {
    console.warn(`[@nuxt/test-utils] These options cannot be serialized and will be ignored: ${omitted.map(path => `\`${path}\``).join(', ')}`)
  }

  return getContextAdapter().set({ url: ctx.url, options }, provider) ?? (() => {})
}

export function preloadTestAppContext() {
  return getContextAdapter().preload?.()
}

export function getTestAppContext() {
  return getContextAdapter().get()
}
