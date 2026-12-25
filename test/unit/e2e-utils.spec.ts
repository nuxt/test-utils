import { afterEach, describe, expect, it, vi } from 'vitest'
import { runWithTeardown } from '../../src/e2e/utils.ts'

describe('runWithTeardown', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('runs teardown and rethrows original error even if teardown fails', async () => {
    const teardown = vi.fn().mockRejectedValue(new Error('teardown failed'))

    await expect(runWithTeardown(() => Promise.reject(new Error('setup failed')), {
      timeout: 1000,
      teardownTimeout: 1000,
      teardown,
    })).rejects.toThrow('setup failed')

    expect(teardown).toHaveBeenCalled()
  })

  it('cleans up resources created after timeout', async () => {
    vi.useFakeTimers()

    const transitions: ('created' | 'cleaned')[] = []

    const result = runWithTeardown(
      async () => {
        await new Promise(resolve => setTimeout(resolve, 1500))
        transitions.push('created')
      },
      {
        timeout: 1000,
        teardownTimeout: 1000,
        teardown: async () => {
          if (transitions.at(-1) === 'created') {
            transitions.push('cleaned')
          }
          throw new Error('teardown error ignored')
        },
      },
    )

    await vi.advanceTimersByTimeAsync(1500)

    await expect(result).resolves.toBe(true)
    expect(transitions).toEqual(['created', 'cleaned'])
  })

  it('returns true after teardownTimeout when fn never resolves', async () => {
    vi.useFakeTimers()

    const teardown = vi.fn().mockResolvedValue(undefined)

    const result = runWithTeardown(() => new Promise(() => {}), {
      timeout: 1000,
      teardownTimeout: 500,
      teardown,
    })

    await vi.advanceTimersByTimeAsync(1500)

    await expect(result).resolves.toBe(true)
    expect(teardown).toHaveBeenCalled()
  })
})
