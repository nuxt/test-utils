import { afterEach, describe, expect, it, vi } from 'vitest'
import { setupTestApp, useTestApp } from '../../src/e2e/app/index.ts'
import type { TestAppContext } from '../../src/e2e/app/context.ts'
import { isDev } from '../../src/e2e/context.ts'
import { url } from '../../src/e2e/server.ts'

describe('setupTestApp', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('exposes host url via provide', async ({ onTestFinished }) => {
    const provide = vi.fn()
    const teardown = await setupTestApp({
      host: 'http://127.0.0.1:3000',
      fixture: '',
    }, { provide })
    onTestFinished(teardown)

    expect(provide).toHaveBeenCalledTimes(1)
    expect(provide).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        url: 'http://127.0.0.1:3000/',
      }),
    )
  })

  it('throws when Vitest provider is omitted', async () => {
    await expect(setupTestApp({
      host: 'http://127.0.0.1:3000',
      fixture: '',
    })).rejects.toThrow(/requires Vitest's `project`/)
  })

  it('exposes __NUXT_TEST_APP_CONTEXT__ for env-based runners and clears it on teardown', async () => {
    vi.stubEnv('VITEST', '')
    vi.stubEnv('__NUXT_TEST_APP_CONTEXT__', undefined)

    const teardown = await setupTestApp({
      host: 'http://127.0.0.1:3000',
      fixture: '',
      dev: true,
      runner: 'bun',
    })

    const stored: TestAppContext = JSON.parse(process.env.__NUXT_TEST_APP_CONTEXT__!)
    expect(stored.url).toBe('http://127.0.0.1:3000/')
    expect(stored.options.runner).toBe('bun')
    expect(url('/test')).toBe('http://127.0.0.1:3000/test')
    expect(isDev()).toBe(true)

    await teardown()
    expect(process.env.__NUXT_TEST_APP_CONTEXT__).toBeUndefined()
  })

  it('ignores subsequent teardown calls', async () => {
    vi.stubEnv('VITEST', '')
    vi.stubEnv('__NUXT_TEST_APP_CONTEXT__', undefined)

    const teardown = await setupTestApp({
      host: 'http://127.0.0.1:3000',
      fixture: '',
      runner: 'bun',
    })

    await teardown()
    expect(process.env.__NUXT_TEST_APP_CONTEXT__).toBeUndefined()

    vi.stubEnv('__NUXT_TEST_APP_CONTEXT__', 'next')
    await teardown()
    expect(process.env.__NUXT_TEST_APP_CONTEXT__).toBe('next')
  })

  it('throws when called again before teardown for env-based runners', async ({ onTestFinished }) => {
    vi.stubEnv('VITEST', '')
    vi.stubEnv('__NUXT_TEST_APP_CONTEXT__', undefined)

    const teardown = await setupTestApp({
      host: 'http://127.0.0.1:3000',
      fixture: '',
    })
    onTestFinished(teardown)

    await expect(setupTestApp({
      host: 'http://127.0.0.1:3001',
      fixture: '',
    })).rejects.toThrow(/has already been called/)

    expect(url('/')).toBe('http://127.0.0.1:3000/')
  })

  it('rethrows setup errors', async () => {
    await expect(setupTestApp({
      rootDir: '/nonexistent-nuxt-app-dir',
    }, { provide: vi.fn() })).rejects.toThrow(/Invalid nuxt app/)
  })

  it('throws on setupTimeout', async () => {
    vi.useFakeTimers()

    const promise = setupTestApp({
      host: 'http://127.0.0.1:3000',
      fixture: '',
      waitFor: 1500,
      setupTimeout: 1000,
      teardownTimeout: 1000,
    }, { provide: vi.fn() })

    await Promise.all([
      expect(promise).rejects.toThrow(/timed out after 1000ms/),
      vi.advanceTimersByTimeAsync(1500),
    ])
  })
})

describe('useTestApp', () => {
  it('throws when setupTestApp was not called', async () => {
    await expect(useTestApp()).rejects.toThrow(/Forgot calling `setupTestApp\(\)`/)
  })
})
