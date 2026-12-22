import { afterEach, describe, expect, it, vi } from 'vitest'
import { waitWithTeardown, waitWithTimeout } from '../../src/e2e/utils.ts'

describe('waitWithTimeout', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns false when promise resolves before timeout', async () => {
    await expect(waitWithTimeout(Promise.resolve('ok'), 1000)).resolves.toBe(false)
  })

  it('returns true when promise does not settle within timeout', async () => {
    vi.useFakeTimers()

    const promise = waitWithTimeout(new Promise(() => {}), 1000)
    await vi.advanceTimersByTimeAsync(1000)

    await expect(promise).resolves.toBe(true)
  })
})

describe('waitWithTeardown', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns false without calling teardown when promise resolves', async () => {
    const teardown = vi.fn().mockResolvedValue(undefined)

    const timedOut = await waitWithTeardown(Promise.resolve(), {
      timeout: 1000,
      teardownTimeout: 1000,
      teardown,
    })

    expect(timedOut).toBe(false)
    expect(teardown).not.toHaveBeenCalled()
  })

  it('runs teardown and rethrows original error even if teardown fails', async () => {
    const teardown = vi.fn().mockRejectedValue(new Error('teardown failed'))

    await expect(waitWithTeardown(Promise.reject(new Error('setup failed')), {
      timeout: 1000,
      teardownTimeout: 1000,
      teardown,
    })).rejects.toThrow('setup failed')

    expect(teardown).toHaveBeenCalledTimes(1)
  })

  it('runs teardown twice when timed-out promise settles within teardownTimeout', async () => {
    vi.useFakeTimers()

    const teardown = vi.fn().mockRejectedValue(new Error('teardown error ignored'))
    const slowPromise = new Promise<void>(resolve => setTimeout(resolve, 1500))

    const result = waitWithTeardown(slowPromise, {
      timeout: 1000,
      teardownTimeout: 1000,
      teardown,
    })

    await vi.advanceTimersByTimeAsync(1500)

    await expect(result).resolves.toBe(true)
    expect(teardown).toHaveBeenCalledTimes(2)
  })

  it('returns true after teardownTimeout when timed-out promise never settles', async () => {
    vi.useFakeTimers()

    const teardown = vi.fn().mockResolvedValue(undefined)

    const result = waitWithTeardown(new Promise(() => {}), {
      timeout: 1000,
      teardownTimeout: 500,
      teardown,
    })

    await vi.advanceTimersByTimeAsync(1500)

    await expect(result).resolves.toBe(true)
    expect(teardown).toHaveBeenCalledTimes(1)
  })
})
