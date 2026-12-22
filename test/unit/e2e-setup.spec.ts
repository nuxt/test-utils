import { afterEach, describe, expect, it, vi } from 'vitest'
import { initTestContext } from '../../src/e2e/context.ts'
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

  it('warns and resolves when teardown hook times out', async () => {
    vi.useFakeTimers()

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const ctx = initTestContext({ teardownTimeout: 1000 })
    const cleanup = vi.fn(() => new Promise(() => {})) // never settles
    ctx.teardown = [cleanup]

    await Promise.all([teardownTest(ctx), vi.advanceTimersByTimeAsync(1000)])

    // Timeout degrades to warning instead of rejecting or hanging
    expect(cleanup).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Timed out after'))
  })

  it('warns when teardown hook fails after timeout', async () => {
    vi.useFakeTimers()

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const ctx = initTestContext({ teardownTimeout: 1000 })
    const error = new Error('after timeout error')
    ctx.teardown = [() => new Promise((_, reject) => setTimeout(() => reject(error), 2000))]

    await Promise.all([teardownTest(ctx), vi.advanceTimersByTimeAsync(1000)])

    await vi.advanceTimersByTimeAsync(1000)
    expect(warn).toHaveBeenCalledWith(expect.any(String), error)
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
