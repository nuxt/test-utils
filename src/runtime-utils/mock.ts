/* eslint-disable @typescript-eslint/no-empty-object-type */
import type { EventHandler as FallbackEventHandler, H3Event, HTTPMethod as FallbackHTTPMethod } from 'h3'
import type {
  ComponentInjectOptions,
  ComponentOptionsMixin,
  ComponentOptionsWithArrayProps,
  ComponentOptionsWithObjectProps,
  ComponentOptionsWithoutProps,
  ComponentPropsOptions,
  ComputedOptions,
  EmitsOptions,
  MethodOptions,
  RenderFunction,
  SetupContext,
} from 'vue'
import type { GenericApp } from '../vitest-environment.ts'

type Awaitable<T> = T | Promise<T>
type OptionalFunction<T> = T | (() => Awaitable<T>)

/** h3 types for `registerEndpoint`, augmented by the `@nuxt/test-utils` module. */
export interface RegisterEndpointH3Types {}

type EventHandler = RegisterEndpointH3Types extends { EventHandler: infer T } ? T : FallbackEventHandler
type HTTPMethod = RegisterEndpointH3Types extends { HTTPMethod: infer T } ? T : FallbackHTTPMethod

type EndpointConfig = {
  url: string
  handler: EventHandler
  method?: HTTPMethod
  once?: boolean
}
type EndpointRegistry = Record<string, Array<EndpointConfig>>

function getEndpointRegistry(): EndpointRegistry {
  // @ts-expect-error private property
  const app = window.__app ?? {}
  return (app._registeredEndpointRegistry ||= {})
}

function findEndpointRegistryHandlers(url: string) {
  const endpointRegistry = getEndpointRegistry()
  const pathname = url.replace(/[?#].*$/, '')
  for (const [key, handlers] of Object.entries(endpointRegistry)) {
    if (key === url || key === pathname) {
      if (handlers?.length) {
        return handlers
      }
    }
  }
}

/**
 * `registerEndpoint` allows you create Nitro endpoint that returns mocked data. It can come in handy if you want to test a component that makes requests to API to display some data.
 * @param url - endpoint name (e.g. `/test/`).
 * @param options - factory function that returns the mocked data or an object containing the `handler`, `method`, and `once` properties.
 * - `handler`: the event handler function
 * - `method`: (optional) HTTP method to match (e.g., 'GET', 'POST')
 * - `once`: (optional) if true, the handler will only be used for the first matching request and then automatically removed
 * @example
 * ```ts
 * import { registerEndpoint } from '@nuxt/test-utils/runtime'
 *
 * registerEndpoint("/test/", () => ({
 *  test: "test-field"
 * }))
 *
 * // With once option
 * registerEndpoint("/api/user", {
 *   handler: () => ({ name: "Alice" }),
 *   once: true
 * })
 * ```
 * @see https://nuxt.com/docs/getting-started/testing#registerendpoint
 */
export function registerEndpoint(url: string, options: EventHandler | { handler: EventHandler, method?: HTTPMethod, once?: boolean }) {
  // @ts-expect-error private property
  const app: GenericApp = window.__app

  if (!app) {
    throw new Error('registerEndpoint() can only be used in a `@nuxt/test-utils` runtime environment')
  }

  const config: EndpointConfig = typeof options === 'function'
    ? { url, handler: options, method: undefined, once: false }
    : { ...options, url }
  config.handler = Object.assign(config.handler, { __is_handler__: true as const })

  const endpointRegistry = getEndpointRegistry()

  endpointRegistry[url] ||= []
  endpointRegistry[url].push(config)

  // @ts-expect-error private property
  window.__registry.add(url)

  // @ts-expect-error private property
  app._registered
    ||= registerGlobalHandler(app)

  return () => {
    endpointRegistry[url]?.splice(endpointRegistry[url].indexOf(config), 1)
    if (endpointRegistry[url]?.length === 0) {
      // @ts-expect-error private property
      window.__registry.delete(url)
    }
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MockNuxtImportTarget<T> = T extends string ? any : T

/**
 * `mockNuxtImport` allows you to mock Nuxt's auto import functionality.
 * @param _target - name of an import to mock or mocked target.
 * @param _factory - factory function that returns mocked import.
 * @example
 * ```ts
 * import { mockNuxtImport } from '@nuxt/test-utils/runtime'
 *
 * mockNuxtImport('useStorage', () => {
 *  return () => {
 *    return { value: 'mocked storage' }
 *  }
 * })
 *
 * // With mocked target
 * mockNuxtImport(useStorage, () => {
 *  return () => {
 *    return { value: 'mocked storage' }
 *  }
 * })
 * ```
 * @example
 * ```ts
 * // Making partial mock with original implementation
 * mockNuxtImport(useRoute, original => vi.fn(original))
 * // or (with name based)
 * mockNuxtImport('useRoute', original => vi.fn(original))
 * // or (with name based, type parameter)
 * mockNuxtImport<typeof useRoute>('useRoute', original => vi.fn(original))
 *
 * // Override in test
 * vi.mocked(useRoute).mockImplementation(
 *  (...args) => ({ ...vi.mocked(useRoute).getMockImplementation()!(...args), path: '/mocked' }),
 * )
 * ```
 * @example
 * ```ts
 * // Using the returned mock
 * const useStorageMock = mockNuxtImport('useStorage', () => vi.fn())
 *
 * // Override in test
 * useStorageMock.mockReturnValue({ value: 'mocked storage' })
 *
 * // With a type parameter, pass the mock type as well to keep it in the return type
 * const useRouteMock = mockNuxtImport<typeof useRoute, Mock<typeof useRoute>>('useRoute', () => vi.fn())
 * ```
 * @see https://nuxt.com/docs/getting-started/testing#mocknuxtimport
 */
export function mockNuxtImport<T = unknown, R extends MockNuxtImportTarget<T> = MockNuxtImportTarget<T>>(
  _target: string | T,
  _factory: (original: MockNuxtImportTarget<T>) => R | Promise<R>,
): R {
  throw new Error(
    'mockNuxtImport() is a macro and it did not get transpiled. This may be an internal bug of @nuxt/test-utils.',
  )
}

/**
 * `unmockNuxtImport` allows you to unmock Nuxt's auto import functionality.
 * @param _target - name of an import to unmock or unmocked target.
 * @example
 * ```ts
 * import { unmockNuxtImport } from '@nuxt/test-utils/runtime'
 *
 * unmockNuxtImport('useStorage')
 *
 * // With mocked target
 * unmockNuxtImport(useStorage)
 * ```
 */
export function unmockNuxtImport<T = unknown>(
  _target: string | T,
): void {
  throw new Error(
    'unmockNuxtImport() is a macro and it did not get transpiled. This may be an internal bug of @nuxt/test-utils.',
  )
}

/**
 * `mockComponent` allows you to mock Nuxt's component.
 * @param path - component name in PascalCase or kebab-case, or the relative path of the component.
 * @param setup - factory function that returns the mocked component.
 * @example
 * ```ts
 * import { mockComponent } from '@nuxt/test-utils/runtime'
 *
 * mockComponent('MyComponent', {
 *  props: {
 *    value: String
 *  },
 *  setup(props) {
 *    // ...
 *  }
 * })
 *
 * // relative path or alias also works
 * mockComponent('~/components/my-component.vue', async () => {
 *  // or a factory function
 *  return {
 *    setup(props) {
 *      // ...
 *    }
 *  }
 * })
 *
 * // or you can use SFC for redirecting to a mock component
 * mockComponent('MyComponent', () => import('./MockComponent.vue'))
 * ```
 * @see https://nuxt.com/docs/getting-started/testing#mockcomponent
 */
export function mockComponent<Props, RawBindings = object>(
  path: string,
  setup: OptionalFunction<
    (props: Readonly<Props>, ctx: SetupContext) => RawBindings | RenderFunction
  >,
): void
export function mockComponent<
  Props = {},
  RawBindings = {},
  D = {},
  C extends ComputedOptions = {},
  M extends MethodOptions = {},
  Mixin extends ComponentOptionsMixin = ComponentOptionsMixin,
  Extends extends ComponentOptionsMixin = ComponentOptionsMixin,
  E extends EmitsOptions = {},
  EE extends string = string,
  I extends ComponentInjectOptions = {},
  II extends string = string,
>(
  path: string,
  options: OptionalFunction<
    ComponentOptionsWithoutProps<
      Props,
      RawBindings,
      D,
      C,
      M,
      Mixin,
      Extends,
      E,
      EE,
      I,
      II
    >
  >,
): void
export function mockComponent<
  PropNames extends string,
  RawBindings,
  D,
  C extends ComputedOptions = {},
  M extends MethodOptions = {},
  Mixin extends ComponentOptionsMixin = ComponentOptionsMixin,
  Extends extends ComponentOptionsMixin = ComponentOptionsMixin,
  E extends EmitsOptions = {},
  EE extends string = string,
  I extends ComponentInjectOptions = {},
  II extends string = string,
>(
  path: string,
  options: OptionalFunction<
    ComponentOptionsWithArrayProps<
      PropNames,
      RawBindings,
      D,
      C,
      M,
      Mixin,
      Extends,
      E,
      EE,
      I,
      II
    >
  >,
): void
export function mockComponent<
  PropsOptions extends Readonly<ComponentPropsOptions>,
  RawBindings,
  D,
  C extends ComputedOptions = {},
  M extends MethodOptions = {},
  Mixin extends ComponentOptionsMixin = ComponentOptionsMixin,
  Extends extends ComponentOptionsMixin = ComponentOptionsMixin,
  E extends EmitsOptions = {},
  EE extends string = string,
  I extends ComponentInjectOptions = {},
  II extends string = string,
>(
  path: string,
  options: OptionalFunction<
    ComponentOptionsWithObjectProps<
      PropsOptions,
      RawBindings,
      D,
      C,
      M,
      Mixin,
      Extends,
      E,
      EE,
      I,
      II
    >
  >,
): void
export function mockComponent(_path: string, _component: unknown): void {
  throw new Error(
    'mockComponent() is a macro and it did not get transpiled. This may be an internal bug of @nuxt/test-utils.',
  )
}

const handler = Object.assign(async (event: H3Event | { url: URL, method: string }) => {
  const url = 'url' in event && event.url
    ? (event.url.pathname + event.url.search).replace(/^\/_/, '')
    : (event as H3Event).path.replace(/^\/_/, '')
  const registeredHandlers = findEndpointRegistryHandlers(url)
  const latestHandler = [...registeredHandlers || []].reverse().find(config => config.method ? event.method === config.method : true)
  if (!latestHandler) return

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = await latestHandler.handler(event as any)

  if (!latestHandler.once) return result

  const index = registeredHandlers?.indexOf(latestHandler)
  if (index === undefined || index === -1) return result

  registeredHandlers?.splice(index, 1)
  if (registeredHandlers?.length === 0) {
    // @ts-expect-error private property
    window.__registry.delete(latestHandler.url)
  }

  return result
}, { __is_handler__: true as const })

function registerGlobalHandler(app: GenericApp) {
  app.use(handler, {
    match: (...args) => {
      const [eventOrPath, _event = eventOrPath] = args
      const url = typeof eventOrPath === 'string'
        ? eventOrPath.replace(/^\/_/, '')
        : (eventOrPath.url.pathname + eventOrPath.url.search).replace(/^\/_/, '')
      const event = _event as { method: string } | undefined
      const registeredHandlers = findEndpointRegistryHandlers(url)
      return registeredHandlers?.some(config => config.method ? event?.method === config.method : true) ?? false
    },
  })

  return true
}
