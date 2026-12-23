import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setupTestApp, url, useTestApp } from '../../src/e2e.ts'
import { teardownTest } from '../../src/e2e/setup.ts'

vi.mock(import('../../src/e2e/setup.ts'), { spy: true })

describe('setupTestApp', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  describe('teardown', () => {
    it('clears context', async ({ onTestFinished }) => {
      vi.stubEnv('VITEST', '')

      const teardown = await setupTestApp({
        host: 'http://127.0.0.1:3000',
        fixture: '',
      })
      onTestFinished(teardown)

      expect(url('/test')).toBe('http://127.0.0.1:3000/test')
      await teardown()
      expect(() => url('/test')).toThrow(/No context is available/)
    })
  })

  describe('invalid usage', () => {
    it('throws when Vitest project is omitted', async () => {
      vi.stubEnv('VITEST', 'true')

      await expect(setupTestApp({
        host: 'http://127.0.0.1:3000',
        fixture: '',
      })).rejects.toThrow(/requires Vitest's `project`/)
    })

    it('throws when called again before teardown', async ({ onTestFinished }) => {
      vi.stubEnv('VITEST', '')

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

    it('throws when called concurrently', async ({ onTestFinished }) => {
      vi.stubEnv('VITEST', '')

      const results = await Promise.allSettled([
        setupTestApp({ host: 'http://127.0.0.1:3000', fixture: '' }),
        setupTestApp({ host: 'http://127.0.0.1:3001', fixture: '' }),
      ])

      const resolved = results.find(r => r.status === 'fulfilled')!
      const rejected = results.find(r => r.status === 'rejected')!

      onTestFinished(() => resolved.value())

      expect(resolved).toBeDefined()
      expect(rejected.reason.message).toMatch(/has already been called/)
      expect(teardownTest).toHaveBeenCalled()
    })
  })

  describe('error handling', () => {
    it('cleans up and throws when setup fails', async () => {
      const provide = vi.fn()

      await expect(setupTestApp({
        rootDir: '/nonexistent-nuxt-app-dir',
      }, { provide })).rejects.toThrow(/Invalid nuxt app/)

      expect(provide).not.toHaveBeenCalled()
      expect(teardownTest).toHaveBeenCalled()
    })

    it('cleans up and throws when provide throws', async () => {
      const provide = vi.fn().mockThrow(new Error('provide failed'))

      await expect(setupTestApp({
        host: 'http://127.0.0.1:3000',
        fixture: '',
      }, { provide })).rejects.toThrow('provide failed')

      expect(provide).toHaveBeenCalled()
      expect(teardownTest).toHaveBeenCalled()
    })

    it('cleans up and throws on setupTimeout', async () => {
      vi.useFakeTimers()

      const provide = vi.fn()

      const promise = setupTestApp({
        host: 'http://127.0.0.1:3000',
        fixture: '',
        waitFor: 1500,
        setupTimeout: 1000,
        teardownTimeout: 1000,
      }, { provide })

      await Promise.all([
        expect(promise).rejects.toThrow(/timed out after 1000ms/),
        vi.advanceTimersByTimeAsync(1500),
      ])

      expect(provide).not.toHaveBeenCalled()
      expect(teardownTest).toHaveBeenCalled()
    })
  })
})

describe('useTestApp', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  describe('invalid usage', () => {
    it('throws when setupTestApp was not called', async () => {
      await expect(useTestApp()).rejects.toThrow(/Forgot calling `setupTestApp\(\)`/)
    })

    it('throws when called without a supported test runner', async ({ onTestFinished }) => {
      vi.stubEnv('VITEST', '')

      const teardown = await setupTestApp({
        host: 'http://127.0.0.1:3000',
        fixture: '',
      })
      onTestFinished(teardown)

      // e.g. Cucumber without specifying `runner`, or Playwright
      await expect(useTestApp()).rejects.toThrow(/No supported test runner specified or detected/)
    })
  })
})
