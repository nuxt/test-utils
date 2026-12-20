import { afterEach, describe, expect, it, vi } from 'vitest'
import { setupTestApp, useTestApp } from '../../src/e2e/app/index.ts'
import { initTestContext, isDev } from '../../src/e2e/context.ts'
import type { TestAppContext } from '../../src/e2e/app/context.ts'
import { url } from '../../src/e2e/server.ts'
import { teardownTest } from '../../src/e2e/setup.ts'
import type { TestContext } from '../../src/e2e/types.ts'

describe('initTestContext', () => {
  it('disables build and server when host is provided', () => {
    const ctx = initTestContext({ host: 'http://127.0.0.1:3000' })

    expect(ctx.options.build).toBe(false)
    expect(ctx.options.server).toBe(false)
    expect(ctx.url).toBe('http://127.0.0.1:3000/')
  })
})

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

  it('exposes NUXT_TEST_APP_CONTEXT for env-based runners and clears it on teardown', async () => {
    vi.stubEnv('VITEST', '')
    vi.stubEnv('NUXT_TEST_APP_CONTEXT', undefined)

    const teardown = await setupTestApp({
      host: 'http://127.0.0.1:3000',
      fixture: '',
      dev: true,
      runner: 'bun',
    })

    const stored: TestAppContext = JSON.parse(process.env.NUXT_TEST_APP_CONTEXT!)
    expect(stored.url).toBe('http://127.0.0.1:3000/')
    expect(stored.options.runner).toBe('bun')
    expect(url('/test')).toBe('http://127.0.0.1:3000/test')
    expect(isDev()).toBe(true)

    await teardown()
    expect(process.env.NUXT_TEST_APP_CONTEXT).toBeUndefined()
  })

  it('ignores subsequent teardown calls', async () => {
    vi.stubEnv('VITEST', '')
    vi.stubEnv('NUXT_TEST_APP_CONTEXT', undefined)

    const teardown = await setupTestApp({
      host: 'http://127.0.0.1:3000',
      fixture: '',
      runner: 'bun',
    })

    await teardown()
    expect(process.env.NUXT_TEST_APP_CONTEXT).toBeUndefined()

    vi.stubEnv('NUXT_TEST_APP_CONTEXT', 'next')
    await teardown()
    expect(process.env.NUXT_TEST_APP_CONTEXT).toBe('next')
  })

  it('rethrows setup errors', async () => {
    await expect(setupTestApp({
      rootDir: '/nonexistent-nuxt-app-dir',
    })).rejects.toThrow(/Invalid nuxt app/)
  })

  it('throws on setupTimeout', async () => {
    vi.useFakeTimers()

    const promise = setupTestApp({
      host: 'http://127.0.0.1:3000',
      fixture: '',
      waitFor: 1500,
      setupTimeout: 1000,
      teardownTimeout: 1000,
    })

    await Promise.all([
      expect(promise).rejects.toThrow(/Nuxt globalSetup timed out after 1000ms/),
      vi.advanceTimersByTimeAsync(1500),
    ])
  })
})

describe('useTestApp', () => {
  it('throws when setupTestApp was not called', async () => {
    await expect(useTestApp()).rejects.toThrow(/Forgot calling `setupTestApp\(\)`/)
  })
})

describe('teardownTest', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('closes nuxt, browser and runs teardown hooks', async () => {
    const ctx = initTestContext({})

    const closeNuxt = vi.fn().mockResolvedValue(undefined)
    const closeBrowser = vi.fn().mockResolvedValue(undefined)
    const cleanup = vi.fn()
    ctx.nuxt = { close: closeNuxt } as unknown as TestContext['nuxt']
    ctx.browser = { close: closeBrowser } as unknown as TestContext['browser']
    ctx.teardown = [cleanup]

    await teardownTest(ctx)

    expect(ctx.disposed).toBe(true)
    expect(closeNuxt).toHaveBeenCalledTimes(1)
    expect(closeBrowser).toHaveBeenCalledTimes(1)
    expect(cleanup).toHaveBeenCalledTimes(1)
    expect(ctx.nuxt).toBeUndefined()
    expect(ctx.browser).toBeUndefined()
    expect(ctx.teardown).toEqual([])
  })

  it('does not clean up resources twice on repeated calls', async () => {
    const ctx = initTestContext({})

    const closeNuxt = vi.fn().mockResolvedValue(undefined)
    const closeBrowser = vi.fn().mockResolvedValue(undefined)
    const cleanup = vi.fn()
    ctx.nuxt = { close: closeNuxt } as unknown as TestContext['nuxt']
    ctx.browser = { close: closeBrowser } as unknown as TestContext['browser']
    ctx.teardown = [cleanup]

    await teardownTest(ctx)
    await teardownTest(ctx)

    expect(closeNuxt).toHaveBeenCalledTimes(1)
    expect(closeBrowser).toHaveBeenCalledTimes(1)
    expect(cleanup).toHaveBeenCalledTimes(1)
  })

  it('cleans up late resources when called again after disposal', async () => {
    const ctx = initTestContext({})

    // First teardown runs before resources are registered (e.g. on setupTimeout)
    await teardownTest(ctx)
    expect(ctx.disposed).toBe(true)

    // Simulate resources registered after the timed-out setup settles late
    const closeNuxt = vi.fn().mockResolvedValue(undefined)
    const cleanup = vi.fn()
    ctx.nuxt = { close: closeNuxt } as unknown as TestContext['nuxt']
    ctx.teardown = [cleanup]

    // Second teardown must still clean up the late resources
    await teardownTest(ctx)
    expect(closeNuxt).toHaveBeenCalledTimes(1)
    expect(cleanup).toHaveBeenCalledTimes(1)
    expect(ctx.nuxt).toBeUndefined()
    expect(ctx.teardown).toEqual([])
  })

  it('warns and resolves when a teardown hook times out', async () => {
    vi.useFakeTimers()

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const ctx = initTestContext({ teardownTimeout: 1000 })
    const cleanup = vi.fn(() => new Promise(() => {})) // never settles
    ctx.teardown = [cleanup]

    const promise = teardownTest(ctx)
    await vi.advanceTimersByTimeAsync(1000)

    // Timeout degrades to a warning instead of rejecting or hanging
    await expect(promise).resolves.toBeUndefined()
    expect(cleanup).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Timed out after'))
  })

  it('waits for all teardown hooks to settle before reporting errors', async () => {
    const ctx = initTestContext({})
    let secondFinished = false
    ctx.teardown = [
      () => Promise.reject(new Error('first failed')),
      async () => {
        await new Promise(resolve => setTimeout(resolve, 10))
        secondFinished = true
      },
    ]

    await expect(teardownTest(ctx)).rejects.toThrow('first failed')
    expect(secondFinished).toBe(true)
  })
})
