import { afterEach, describe, expect, it, vi } from 'vitest'

import { satisfies } from 'verkit/range'
import { Suspense, version as vueVersion } from 'vue'
import { cleanup, fireEvent, render } from '@testing-library/vue'
import { renderSuspended } from '@nuxt/test-utils/runtime'
import { NuxtErrorBoundary } from '#components'

function testWrapHtml(html: string) {
  return [
    '<div id="test-wrapper">',
    ...html.split('\n').map(s => `  ${s}`),
    '</div>',
  ].join('\n')
}

describe('renderSuspended handle error', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  describe('@testing-library/vue compatibility', () => {
    it('throws on mounted', async () => {
      const TestComponent = defineComponent({
        template: '<div></div>',
        mounted() {
          throw new Error('thrown')
        },
      })

      expect(() => render(TestComponent)).toThrow('thrown')
      await expect(() => renderSuspended(TestComponent)).rejects.toThrow('thrown')
    })

    it('child throws on mounted', async () => {
      const ChildComponent = defineComponent({
        template: '<div></div>',
        mounted() {
          throw new Error('thrown')
        },
      })

      const TestComponent = defineComponent({
        render() {
          return h('div', [h(ChildComponent)])
        },
      })

      expect(() => render(TestComponent)).toThrow('thrown')
      await expect(() => renderSuspended(TestComponent)).rejects.toThrow('thrown')
    })

    it('throws on setup', async () => {
      const TestComponent = defineComponent({
        template: '<div></div>',
        setup() {
          throw new Error('thrown')
        },
      })

      expect(() => render(TestComponent)).toThrow('thrown')
      await expect(() => renderSuspended(TestComponent)).rejects.toThrow('thrown')
    })

    it('child throws on setup', async () => {
      const ChildComponent = defineComponent({
        template: '<div></div>',
        setup() {
          throw new Error('thrown')
        },
      })

      const TestComponent = defineComponent({
        render() {
          return h('div', [h(ChildComponent)])
        },
      })

      expect(() => render(TestComponent)).toThrow('thrown')
      await expect(() => renderSuspended(TestComponent)).rejects.toThrow('thrown')
    })

    it('onErrorCaptured throws on setup', async () => {
      const TestComponent = defineComponent({
        template: '<div></div>',
        setup() {
          onErrorCaptured(() => false)
          throw new Error('thrown')
        },
      })

      expect(() => render(TestComponent)).toThrow('thrown')
      await expect(() => renderSuspended(TestComponent)).rejects.toThrow('thrown')
    })

    it('onErrorCaptured child throws on setup', async () => {
      const ChildComponent = defineComponent({
        template: '<div>hello</div>',
        setup() {
          throw new Error('thrown')
        },
      })

      const TestComponent = defineComponent({
        setup() {
          onErrorCaptured(() => false)
        },
        render() {
          return h('div', [h(ChildComponent)])
        },
      })

      const vWrapper = render(TestComponent)
      const nWrapper = await renderSuspended(TestComponent)

      expect(nWrapper.html()).toBe(testWrapHtml(vWrapper.html()))
    })

    it('global errorHandler handle throws on setup', async () => {
      const TestComponent = defineComponent({
        template: '<div></div>',
        setup() {
          throw 'thrown'
        },
      })

      const errorHandler = vi.fn()

      expect(
        () => render(TestComponent, { global: { config: { errorHandler } } }),
      ).toThrow('thrown')
      expect(errorHandler).toHaveBeenNthCalledWith(1, 'thrown', expect.anything(), expect.anything())

      await expect(
        () => renderSuspended(TestComponent, { global: { config: { errorHandler } } }),
      ).rejects.toThrow('thrown')
      expect(errorHandler).toHaveBeenNthCalledWith(2, 'thrown', expect.anything(), expect.anything())
    })

    it('global errorHandler throws', async () => {
      const TestComponent = defineComponent({
        template: '<div></div>',
        setup() {
          throw 'thrown'
        },
      })

      const errorHandler = () => {
        throw 'error global errorHandler'
      }

      expect(
        () => render(TestComponent, { global: { config: { errorHandler } } }),
      ).toThrow('error global errorHandler')

      await expect(
        () => renderSuspended(TestComponent, { global: { config: { errorHandler } } }),
      ).rejects.toThrow('error global errorHandler')
    })

    it('global errorHandler handle throws on after mounted ', async () => {
      const TestComponent = defineComponent({
        setup() {
          const onClick = () => {
            throw 'thrown'
          }
          return () => h('button', { onClick })
        },
      })

      const errorHandler = vi.fn()

      const vWrapper = render(TestComponent, { global: { config: { errorHandler } } })
      await fireEvent.click(vWrapper.getByRole('button'))
      expect(errorHandler).toHaveBeenNthCalledWith(1, 'thrown', expect.anything(), expect.anything())

      cleanup()

      const nWrapper = await renderSuspended(TestComponent, { global: { config: { errorHandler } } })
      await fireEvent.click(nWrapper.getByRole('button'))
      expect(errorHandler).toHaveBeenNthCalledWith(2, 'thrown', expect.anything(), expect.anything())
    })
  })

  describe('nuxt/test-utils', () => {
    it('throws on async setup', async () => {
      const TestComponent = defineComponent({
        template: '<div></div>',
        async setup() {
          throw new Error('thrown')
        },
      })

      await expect(() => renderSuspended(TestComponent)).rejects.toThrow('thrown')
    })

    it('child throws on async setup', async () => {
      const ChildComponent = defineComponent({
        template: '<div></div>',
        async setup() {
          throw new Error('thrown')
        },
      })

      const TestComponent = defineComponent({
        render() {
          return h('div', [h(ChildComponent)])
        },
      })

      await expect(() => renderSuspended(TestComponent)).rejects.toThrow('thrown')
    })

    it('onErrorCaptured child throws on async setup', async () => {
      const ChildComponent = defineComponent({
        template: '<div>hello</div>',
        async setup() {
          throw new Error('thrown')
        },
      })

      const TestComponent = defineComponent({
        setup() {
          onErrorCaptured(() => false)
        },
        render() {
          return h('div', [h(ChildComponent)])
        },
      })

      // Vue >=3.5.45 renders nothing instead of the template when async setup rejects.
      expect((await renderSuspended(TestComponent)).container.textContent).toBe(satisfies(vueVersion, '>=3.5.45') ? '' : 'hello')
    })

    it('global errorHandler handle throws on async setup', async () => {
      const TestComponent = defineComponent({
        template: '<div></div>',
        async setup() {
          throw 'thrown'
        },
      })

      const errorHandler = vi.fn()

      await expect(
        () => renderSuspended(TestComponent, { global: { config: { errorHandler } } }),
      ).rejects.toThrow('thrown')
      expect(errorHandler).toHaveBeenNthCalledWith(1, 'thrown', expect.anything(), expect.anything())
    })

    it('global errorHandler handle throws on after async setup ', async () => {
      const TestComponent = defineComponent({
        async setup() {
          const onClick = () => {
            throw 'thrown'
          }
          return () => h('button', { onClick })
        },
      })

      const errorHandler = vi.fn()

      const nWrapper = await renderSuspended(TestComponent, { global: { config: { errorHandler } } })
      await fireEvent.click(nWrapper.getByRole('button'))
      expect(errorHandler).toHaveBeenNthCalledWith(1, 'thrown', expect.anything(), expect.anything())
    })

    it('NuxtErrorBoundary handle throws on setup', async () => {
      const ChildComponent = defineComponent({
        template: '<div></div>',
        setup() {
          throw createError({ message: 'thrown', fatal: true })
        },
      })

      const TestComponent = defineComponent({
        render() {
          return h(NuxtErrorBoundary, null, {
            default: () => h(ChildComponent),
            error: () => h('div', 'error'),
          })
        },
      })

      expect((await renderSuspended(TestComponent)).container.textContent).toBe('error')
    })

    it('NuxtErrorBoundary/Suspense wrappedInstance throws on async setup', async () => {
      const ChildComponent = defineComponent({
        template: '<div></div>',
        async setup() {
          throw createError({ message: 'thrown', fatal: true })
        },
      })

      const TestComponent = defineComponent({
        render() {
          return h(NuxtErrorBoundary, null, {
            default: () => h(Suspense, [h(ChildComponent)]),
            error: () => h('div', 'error'),
          })
        },
      })

      expect((await renderSuspended(TestComponent)).container.textContent).toBe('error')
    })

    it('throws on router', async () => {
      const setupFn = vi.fn()
      const consoleWarn = vi.spyOn(console, 'warn')

      useRouter().addRoute({
        path: '/throws-on-router',
        component: h('div', 'hello'),
        meta: {
          middleware: [
            () => abortNavigation({ message: 'throws on router' }),
          ],
        },
      })

      const TestComponent = defineComponent({
        template: '<div></div>',
        setup: setupFn,
      })

      await expect(() => renderSuspended(TestComponent, { route: 'throws-on-router' })).rejects.toThrow('throws on router')
      await nextTick()

      expect(setupFn).not.toHaveBeenCalled()
      expect(
        consoleWarn.mock.calls.flat().map(String).join('\n'),
      ).not.toContain('[Vue warn]: Component is missing template or render function')
    })

    it('rejects even when onScopeDispose throws on failed mount', async () => {
      const disposeFn = vi.fn(() => {
        throw new Error('dispose error')
      })

      let inlineLinksDuringSetup: unknown
      const TestComponent = defineComponent({
        template: '<div></div>',
        setup() {
          inlineLinksDuringSetup = useNuxtApp()._inlineLinks
          onScopeDispose(disposeFn)
          throw new Error('setup error')
        },
      })

      await expect(() => renderSuspended(TestComponent, { scoped: true })).rejects.toThrow('setup error')
      expect(inlineLinksDuringSetup).toBe(false)
      expect(disposeFn).toHaveBeenCalledTimes(1)
      expect(useNuxtApp()._inlineLinks).not.toBe(false)
    })

    it('rethrows errors thrown by onScopeDispose during cleanup on next mount', async () => {
      const disposeFn = vi.fn(() => {
        throw new Error('dispose error')
      })

      const TestComponent = defineComponent({
        template: '<div></div>',
        setup() {
          onScopeDispose(disposeFn)
        },
      })

      await renderSuspended(TestComponent, { scoped: true })
      expect(disposeFn).toHaveBeenCalledTimes(0)
      expect(useNuxtApp()._inlineLinks).toBe(false)

      await expect(() => renderSuspended(TestComponent)).rejects.toThrow('dispose error')
      expect(disposeFn).toHaveBeenCalledTimes(1)
      expect(useNuxtApp()._inlineLinks).not.toBe(false)
    })

    it('rethrows errors thrown by onScopeDispose on unmount', async () => {
      const disposeFn = vi.fn(() => {
        throw new Error('dispose error')
      })

      const TestComponent = defineComponent({
        template: '<div></div>',
        setup() {
          onScopeDispose(disposeFn)
        },
      })

      const first = await renderSuspended(TestComponent, { scoped: true })
      expect(disposeFn).toHaveBeenCalledTimes(0)
      expect(useNuxtApp()._inlineLinks).toBe(false)

      expect(() => first.unmount()).toThrow('dispose error')
      expect(disposeFn).toHaveBeenCalledTimes(1)
      expect(useNuxtApp()._inlineLinks).not.toBe(false)

      const second = await renderSuspended(TestComponent)
      expect(disposeFn).toHaveBeenCalledTimes(1)
      expect(useNuxtApp()._inlineLinks).toBe(false)

      expect(() => second.unmount()).toThrow('dispose error')
      expect(disposeFn).toHaveBeenCalledTimes(2)
      expect(useNuxtApp()._inlineLinks).not.toBe(false)
    })
  })
})
