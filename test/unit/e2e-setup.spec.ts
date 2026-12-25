import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTest, setTestContext, setup } from '../../src/e2e.ts'
import type { TestContext } from '../../src/e2e.ts'

describe('createTest', () => {
  describe('afterAll', () => {
    afterEach(() => {
      setTestContext(undefined)
      vi.useRealTimers()
      vi.restoreAllMocks()
    })

    it('does not clean up resources twice on repeated calls', async () => {
      const { ctx, afterAll } = createTest({})

      const closeNuxt = vi.fn().mockResolvedValue(undefined)
      const closeBrowser = vi.fn().mockResolvedValue(undefined)
      const cleanup = vi.fn()
      ctx.nuxt = { close: closeNuxt } as unknown as TestContext['nuxt']
      ctx.browser = { close: closeBrowser } as unknown as TestContext['browser']
      ctx.teardown = [cleanup]

      await afterAll()
      await afterAll()

      expect(closeNuxt).toHaveBeenCalledTimes(1)
      expect(closeBrowser).toHaveBeenCalledTimes(1)
      expect(cleanup).toHaveBeenCalledTimes(1)
    })

    it('waits for all teardown hooks to settle before reporting errors', async () => {
      const { ctx, afterAll } = createTest({})
      let secondFinished = false
      ctx.teardown = [
        () => Promise.reject(new Error('first failed')),
        async () => {
          await new Promise(resolve => setTimeout(resolve, 10))
          secondFinished = true
        },
      ]

      await expect(afterAll()).rejects.toThrow('first failed')
      expect(secondFinished).toBe(true)
    })

    it('does not hang on teardown timeout and handles late rejections', async () => {
      vi.useFakeTimers()
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

      const { ctx, afterAll } = createTest({ teardownTimeout: 1000 })
      const error = new Error('late error')
      ctx.teardown = [() => new Promise((_, reject) => setTimeout(() => reject(error), 2000))]

      await Promise.all([
        expect(afterAll()).resolves.toBeUndefined(),
        vi.advanceTimersByTimeAsync(1000),
      ])

      await vi.advanceTimersByTimeAsync(1000)

      // Verify via console.warn that late rejections are handled
      expect(warn).toHaveBeenCalledWith(expect.any(String), error)
    })
  })
})

describe('setup', () => {
  afterEach(() => {
    setTestContext(undefined)
    vi.unstubAllEnvs()
  })

  describe('invalid usage', () => {
    it('throws when called without a supported test runner', async () => {
      vi.stubEnv('VITEST', '')

      // e.g. Cucumber without specifying `runner`
      await expect(setup({
        host: 'http://127.0.0.1:3000',
        fixture: '',
      })).rejects.toThrow(/No supported test runner specified or detected/)
    })
  })
})
