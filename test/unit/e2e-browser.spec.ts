import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Browser, Page } from 'playwright-core'
import { initTestContext } from '../../src/e2e/context.ts'
import { createPageForContext, waitForHydration } from '../../src/e2e/browser.ts'
import type { GotoOptions } from '../../src/e2e/browser.ts'
import type { TestOptions } from '../../src/e2e/types.ts'

describe('waitForHydration', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function createMockPage() {
    const waitForFunction = vi.fn<Page['waitForFunction']>()
    return {
      page: { waitForFunction } as unknown as Page,
      waitForFunction,
      evaluate: () => {
        const [fn, arg] = waitForFunction.mock.lastCall ?? []
        return typeof fn === 'function' ? fn(arg as never) : undefined
      },
    }
  }

  function mockNuxtApp(options: { isHydrating?: boolean, fullPath?: string, baseURL?: string } | null = {}) {
    vi.stubGlobal('window', options
      ? {
          useNuxtApp: () => ({
            isHydrating: options.isHydrating ?? false,
            _route: { fullPath: options.fullPath ?? '/' },
            $config: { app: { baseURL: options.baseURL } },
          }),
        }
      : {})
  }

  it('waits until Nuxt finishes hydrating', async () => {
    const { page, evaluate } = createMockPage()
    await waitForHydration(page, '/', 'hydration')

    mockNuxtApp({ isHydrating: true })
    expect(evaluate()).toBe(false)

    mockNuxtApp({ isHydrating: false })
    expect(evaluate()).toBe(true)
  })

  it('ignores standard Playwright waitUntil values', async () => {
    const { page, waitForFunction } = createMockPage()
    await waitForHydration(page, '/', 'load')
    await waitForHydration(page, '/')
    expect(waitForFunction).not.toHaveBeenCalled()
  })

  describe(`waitUntil: 'route'`, () => {
    it.each([
      ['http://127.0.0.1:3000/about', '/about'],
      ['http://127.0.0.1:3000/about?foo=1&bar=2#section', '/about?foo=1&bar=2#section'],
      ['http://127.0.0.1:3000/', '/'],
      ['http://127.0.0.1:3000', '/'],
      ['http://127.0.0.1:3000?foo=1', '/?foo=1'],
      ['/', '/'],
      ['/about', '/about'],
      ['/about?foo=1#top', '/about?foo=1#top'],
      ['about', '/about'],
    ])('matches %s -> %s', async (url, expected) => {
      const { page, evaluate } = createMockPage()
      await waitForHydration(page, url, 'route')

      mockNuxtApp({ fullPath: expected })
      expect(evaluate()).toBe(true)
    })

    it.each([
      ['http://127.0.0.1:3000/app', '/app/', '/'],
      ['http://127.0.0.1:3000/app/', '/app/', '/'],
      ['http://127.0.0.1:3000/app/about?a=1#h', '/app/', '/about?a=1#h'],
      ['http://127.0.0.1:3000/app?a=1', '/app/', '/?a=1'],
      ['http://127.0.0.1:3000/app#top', '/app/', '/#top'],
      ['http://127.0.0.1:3000/app/about', '/app', '/about'],
      ['http://127.0.0.1:3000/app/app', '/app/', '/app'],
    ])('strips baseURL (%s, baseURL: %s -> %s)', async (url, baseURL, expected) => {
      const { page, evaluate } = createMockPage()
      await waitForHydration(page, url, 'route')

      mockNuxtApp({ fullPath: expected, baseURL })
      expect(evaluate()).toBe(true)
    })

    it.each([
      ['http://127.0.0.1:3000/application', '/app/', '/application'],
      ['/about', '/app/', '/about'],
      ['http://127.0.0.1:3000/about', './', '/about'],
    ])('does not strip non-matching baseURL (%s, baseURL: %s -> %s)', async (url, baseURL, expected) => {
      const { page, evaluate } = createMockPage()
      await waitForHydration(page, url, 'route')

      mockNuxtApp({ fullPath: expected, baseURL })
      expect(evaluate()).toBe(true)
    })

    it('returns false before Nuxt initializes', async () => {
      const { page, evaluate } = createMockPage()
      await waitForHydration(page, 'http://127.0.0.1:3000/about', 'route')

      mockNuxtApp(null)
      expect(evaluate()).toBe(false)
    })

    it('returns false when route does not match', async () => {
      const { page, evaluate } = createMockPage()
      await waitForHydration(page, 'http://127.0.0.1:3000/about', 'route')

      mockNuxtApp({ fullPath: '/other' })
      expect(evaluate()).toBe(false)
    })
  })
})

describe('createPageForContext', () => {
  function createMockBrowserPage(testOptions: Partial<TestOptions> = { host: 'http://127.0.0.1:3000' }) {
    const goto = vi.fn<Page['goto']>().mockResolvedValue(null)
    const waitForFunction = vi.fn().mockResolvedValue(undefined)
    const close = vi.fn<Page['close']>().mockResolvedValue(undefined)
    const newPage = vi.fn<Browser['newPage']>().mockResolvedValue({
      goto,
      waitForFunction,
      close,
    } as unknown as Page)
    const ctx = initTestContext(testOptions)
    ctx.browser = { newPage } as unknown as Browser
    return { ctx, newPage, goto, waitForFunction, close }
  }

  describe('baseURL', () => {
    it('uses server URL by default', async () => {
      const { ctx, newPage } = createMockBrowserPage()
      await createPageForContext(ctx)
      expect(newPage).toHaveBeenCalledWith(expect.objectContaining({ baseURL: 'http://127.0.0.1:3000/' }))
    })

    it('respects custom baseURL', async () => {
      const { ctx, newPage } = createMockBrowserPage()
      await createPageForContext(ctx, undefined, { baseURL: 'http://other.local:4000/' })
      expect(newPage).toHaveBeenCalledWith(expect.objectContaining({ baseURL: 'http://other.local:4000/' }))
    })

    it('leaves baseURL unset without a server', async () => {
      const { ctx, newPage } = createMockBrowserPage({ server: false })
      await createPageForContext(ctx)
      expect(newPage).toHaveBeenCalled()
      expect(newPage).not.toHaveBeenCalledWith(expect.objectContaining({ baseURL: expect.anything() }))
    })
  })

  describe('goto', () => {
    it('allows reusing options across calls', async () => {
      const { ctx, goto, waitForFunction } = createMockBrowserPage()
      const page = await createPageForContext(ctx)

      const options = Object.freeze({ waitUntil: 'hydration' as const, timeout: 4000 })
      await Promise.all([
        page.goto('/', options),
        page.goto('/about', options),
      ])

      expect(goto).toHaveBeenCalledWith('/', { timeout: 4000 })
      expect(goto).toHaveBeenCalledWith('/about', { timeout: 4000 })
      expect(waitForFunction).toHaveBeenCalledTimes(2)
    })

    it('ignores changes to options.waitUntil during navigation', async () => {
      const { ctx, goto, waitForFunction } = createMockBrowserPage()
      const options: GotoOptions = { waitUntil: 'route' }
      goto.mockImplementation(async () => {
        options.waitUntil = 'load'
        return null
      })
      const page = await createPageForContext(ctx)

      await page.goto('/about', options)

      expect(waitForFunction).toHaveBeenCalledTimes(1)
    })

    it('passes Playwright options through unchanged', async () => {
      const { ctx, goto, waitForFunction } = createMockBrowserPage()
      const page = await createPageForContext(ctx)

      const options = { waitUntil: 'networkidle' as const, timeout: 3000 }
      await page.goto('/dashboard', options)
      expect(goto).toHaveBeenLastCalledWith('/dashboard', options)

      await page.goto('/settings')
      expect(goto).toHaveBeenLastCalledWith('/settings', undefined)
      expect(waitForFunction).not.toHaveBeenCalled()
    })
  })

  describe('initial navigation', () => {
    it('closes the page if navigation fails', async () => {
      const navError = new Error('navigation failed')
      const { ctx, goto, close } = createMockBrowserPage()
      goto.mockRejectedValue(navError)

      await expect(createPageForContext(ctx, '/broken')).rejects.toThrow(navError)
      expect(close).toHaveBeenCalledTimes(1)
    })

    it('preserves the navigation error if page.close fails', async () => {
      // Cleanup errors should not hide the original navigation failure
      const navError = new Error('navigation failed')
      const { ctx, goto, close } = createMockBrowserPage()
      goto.mockRejectedValue(navError)
      close.mockRejectedValue(new Error('close failed'))

      await expect(createPageForContext(ctx, '/broken')).rejects.toThrow(navError)
    })
  })
})
