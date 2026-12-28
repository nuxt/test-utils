import { afterEach, describe, expect, it, vi } from 'vitest'

const isJsdom = process.env.VITEST_DOM_ENV === 'jsdom'
const isVM = process.env.VITEST_POOL?.startsWith('vm')

describe('globals', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each([
    'Buffer',
    'CompressionStream',
    'DecompressionStream',
    'ReadableStreamDefaultReader',
    'CountQueuingStrategy',
    'structuredClone',
    'setImmediate',
  ])('provides %s', (name) => {
    expect(Reflect.get(globalThis, name)).toBeTypeOf('function')
  })

  it('can compress data', async () => {
    const stream = new Response('hello').body!
      .pipeThrough(new CompressionStream('gzip'))
      .pipeThrough(new DecompressionStream('gzip'))
    expect(await new Response(stream).text()).toBe('hello')
  })

  it('provides the full crypto and performance', async () => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('hello'))
    expect(Buffer.from(digest).toString('hex')).toMatch(/^2cf24dba/)
    expect(performance.mark('test').name).toBe('test')
  })

  it('can replace Node.js globals', () => {
    const original = globalThis.CompressionStream
    const Stub = vi.fn()

    vi.stubGlobal('CompressionStream', Stub)
    expect(CompressionStream).toBe(Stub)
    vi.unstubAllGlobals()
    expect(CompressionStream).toBe(original)

    globalThis.CompressionStream = Stub as unknown as typeof CompressionStream
    expect(CompressionStream).toBe(Stub)
    globalThis.CompressionStream = original
    expect(CompressionStream).toBe(original)
  })

  it('has a runtime config of the test context', () => {
    expect(Object.getPrototypeOf(window.__NUXT__!.config)).toBe(Object.prototype)
  })

  // jsdom doesn't accept signals of Node.js, vitest only works around it in VM pools
  it.skipIf(isJsdom && !isVM)('can remove event listeners with a signal', () => {
    const controller = new AbortController()
    const listener = vi.fn()
    document.addEventListener('test', listener, { signal: controller.signal })
    document.dispatchEvent(new Event('test'))
    controller.abort()
    document.dispatchEvent(new Event('test'))
    expect(listener).toHaveBeenCalledOnce()
  })
})
