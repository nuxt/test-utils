import { afterEach, describe, expect, it, vi } from 'vitest'

import { satisfies } from 'verkit/range'
import { Suspense, version as vueVersion } from 'vue'
import { mount } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { NuxtErrorBoundary } from '#components'

describe('mountSuspended handle error', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('vue/test-utils compatibility', () => {
    it('throws on mounted', async () => {
      const TestComponent = defineComponent({
        template: '<div></div>',
        mounted() {
          throw new Error('thrown')
        },
      })

      expect(() => mount(TestComponent)).toThrow('thrown')
      await expect(() => mountSuspended(TestComponent)).rejects.toThrow('thrown')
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

      expect(() => mount(TestComponent)).toThrow('thrown')
      await expect(() => mountSuspended(TestComponent)).rejects.toThrow('thrown')
    })

    it('throws on setup', async () => {
      const TestComponent = defineComponent({
        template: '<div></div>',
        setup() {
          throw new Error('thrown')
        },
      })

      expect(() => mount(TestComponent)).toThrow('thrown')
      await expect(() => mountSuspended(TestComponent)).rejects.toThrow('thrown')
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

      expect(() => mount(TestComponent)).toThrow('thrown')
      await expect(() => mountSuspended(TestComponent)).rejects.toThrow('thrown')
    })

    it('onErrorCaptured throws on setup', async () => {
      const TestComponent = defineComponent({
        template: '<div></div>',
        setup() {
          onErrorCaptured(() => false)
          throw new Error('thrown')
        },
      })

      expect(() => mount(TestComponent)).toThrow('thrown')
      await expect(() => mountSuspended(TestComponent)).rejects.toThrow('thrown')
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

      const vWrapper = mount(TestComponent)
      const nWrapper = await mountSuspended(TestComponent)

      expect(nWrapper.text()).toBe(vWrapper.text())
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
        () => mount(TestComponent, { global: { config: { errorHandler } } }),
      ).toThrow('thrown')
      expect(errorHandler).toHaveBeenNthCalledWith(1, 'thrown', expect.anything(), expect.anything())

      await expect(
        () => mountSuspended(TestComponent, { global: { config: { errorHandler } } }),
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
        () => mount(TestComponent, { global: { config: { errorHandler } } }),
      ).toThrow('error global errorHandler')

      await expect(
        () => mountSuspended(TestComponent, { global: { config: { errorHandler } } }),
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

      const vWrapper = mount(TestComponent, { global: { config: { errorHandler } } })
      await vWrapper.find('button').trigger('click')
      expect(errorHandler).toHaveBeenNthCalledWith(1, 'thrown', expect.anything(), expect.anything())

      const nWrapper = await mountSuspended(TestComponent, { global: { config: { errorHandler } } })
      await nWrapper.find('button').trigger('click')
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

      await expect(() => mountSuspended(TestComponent)).rejects.toThrow('thrown')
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

      await expect(() => mountSuspended(TestComponent)).rejects.toThrow('thrown')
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
      expect((await mountSuspended(TestComponent)).text()).toBe(satisfies(vueVersion, '>=3.5.45') ? '' : 'hello')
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
        () => mountSuspended(TestComponent, { global: { config: { errorHandler } } }),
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

      const nWrapper = await mountSuspended(TestComponent, { global: { config: { errorHandler } } })
      await nWrapper.find('button').trigger('click')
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

      expect((await mountSuspended(TestComponent)).text()).toBe('error')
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

      expect((await mountSuspended(TestComponent)).text()).toBe('error')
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

      await expect(() => mountSuspended(TestComponent, { route: 'throws-on-router' })).rejects.toThrow('throws on router')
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

      await expect(() => mountSuspended(TestComponent, { scoped: true })).rejects.toThrow('setup error')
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

      await mountSuspended(TestComponent, { scoped: true })
      expect(disposeFn).toHaveBeenCalledTimes(0)
      expect(useNuxtApp()._inlineLinks).toBe(false)

      await expect(() => mountSuspended(TestComponent)).rejects.toThrow('dispose error')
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

      const first = await mountSuspended(TestComponent, { scoped: true })
      expect(disposeFn).toHaveBeenCalledTimes(0)
      expect(useNuxtApp()._inlineLinks).toBe(false)

      expect(() => first.unmount()).toThrow('dispose error')
      expect(disposeFn).toHaveBeenCalledTimes(1)
      expect(useNuxtApp()._inlineLinks).not.toBe(false)

      const second = await mountSuspended(TestComponent)
      expect(disposeFn).toHaveBeenCalledTimes(1)
      expect(useNuxtApp()._inlineLinks).toBe(false)

      expect(() => second.unmount()).toThrow('dispose error')
      expect(disposeFn).toHaveBeenCalledTimes(2)
      expect(useNuxtApp()._inlineLinks).not.toBe(false)
    })
  })
})
