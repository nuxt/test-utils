import { vi } from 'vitest'
import { Suspense, effectScope, h, nextTick, reactive, getCurrentInstance, onErrorCaptured, onUnmounted } from 'vue'
import type { App, ComponentInternalInstance, DefineComponent, RenderFunction, SetupContext, VNode } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { config } from '@vue/test-utils'
import type { ComponentMountingOptions, VueWrapper } from '@vue/test-utils'

import { tryUseNuxtApp, useRouter } from '#imports'
import NuxtRoot from '#build/root-component.mjs'

import { RouterLink } from '../components/RouterLink.ts'

// TODO: improve return types for sfc component's non-exposed states

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySetupState = Record<string, any>

type GetDefinedSetupState<
  Component,
  SetupReturn = Component extends { setup?: (...args: infer _) => infer R } ? Awaited<R> : never,
  IsOptionalReturn = [Extract<SetupReturn, undefined>] extends [never] ? false : true,
  DefinedSetupState = Exclude<SetupReturn, void | RenderFunction>,
> = IsOptionalReturn extends true
  ? Partial<DefinedSetupState>
  : DefinedSetupState

type GetSetupState<
  Component,
  DefinedSetupState = GetDefinedSetupState<Component>,
> = [DefinedSetupState] extends [never]
  ? AnySetupState
  : DefinedSetupState

export type SetupState<C = unknown> = GetSetupState<C> & AnySetupState

type BaseOptions<C> = Pick<ComponentMountingOptions<C>, 'global'>

type WrapperFn<C> = (c: C, o?: BaseOptions<C>) => Pick<VueWrapper, 'unmount'>
type WrapperFnComponent<Fn> = Fn extends (c: infer C, o: infer _) => infer _ ? C : never
type WrapperFnOption<Fn> = Fn extends (c: WrapperFnComponent<Fn>, o: infer O) => infer _ ? O : never
type WrapperFnResult<Fn> = Fn extends (c: WrapperFnComponent<Fn>, o: WrapperFnOption<Fn>) => infer R ? R : never

type VueApp = App<Element> & Record<string, unknown>

function resolveVueApp(): VueApp {
  return tryUseNuxtApp()?.vueApp
    // @ts-expect-error untyped global __unctx__
    || globalThis.__unctx__.get('nuxt-app').tryUse().vueApp
}

/**
 * `wrapper.setProps` delegates to this `@vue/test-utils` internal when the wrapper is the mount
 * root, which is the case for the component we mount around the suspended component.
 */
export function patchWrapperSetProps(wrapper: object, setProps: (props: object) => void): void {
  Object.assign(wrapper, { __setProps: setProps })
}

export type WrapperSuspendedAdditionalOptions = {
  /**
   * The initial route, or false to skip the initial route change.
   * @default '/'
   */
  route?: RouteLocationRaw | false
  /**
   * Enable spy component setup state.
   * @default false
   * @example
   * ```ts
   * const wrapper = await mountSuspended(CustomRandom, { spy: true })
   * vi.mocked(wrapper.setupState.getRandom).mockImplementation(() => 200)
   * await wrapper.find('#random').trigger('click')
   * expect(wrapper.setupState.getRandom).toHaveBeenCalled()
   * ```
   */
  spy?: boolean
  scoped?: boolean
}

export type WrapperSuspendedOptions<Fn> = WrapperFnOption<Fn> & WrapperSuspendedAdditionalOptions

export type WrapperSuspendedResult<Fn, C> = WrapperFnResult<Fn> & {
  /**
   * The return value of the component setup.
   */
  setupState: SetupState<C>
}

const LINK_COMPONENT_NAME_RE = /^(?:nuxt|router)-?link$/i

export function cleanupAll() {
  runCleanups((window.__cleanup || []).splice(0))
}

function runCleanups(fns: (() => unknown)[], failSilently = false) {
  const errors: unknown[] = []
  for (const fn of fns) {
    try {
      fn()
    }
    catch (error) {
      errors.push(error)
    }
  }
  if (!failSilently && errors.length) {
    throw errors.at(0)
  }
}

function addCleanup(fn: () => unknown) {
  window.__cleanup ||= []
  window.__cleanup.push(fn)
}

function removeCleanup(fn: () => unknown) {
  const index = window.__cleanup?.indexOf(fn) ?? -1
  if (index !== -1) {
    window.__cleanup!.splice(index, 1)
  }
}

function addSuspendedStates(vueApp: VueApp) {
  const nuxtApp = vueApp.$nuxt
  const states = window.__suspendedStates ||= new WeakMap()
  const state = states.get(nuxtApp) || { count: 0, _inlineLinks: nuxtApp._inlineLinks }
  state.count++
  states.set(nuxtApp, state)
  return () => {
    state.count--
    if (state.count === 0) {
      states.delete(nuxtApp)
      nuxtApp._inlineLinks = state._inlineLinks
    }
  }
}

function hasLinkStub(stubs: Record<string, unknown> | string[] | undefined) {
  return Object.entries({
    ...Array.isArray(config.global.stubs)
      ? Object.fromEntries(config.global.stubs.map(name => [name, true]))
      : config.global.stubs,
    ...Array.isArray(stubs)
      ? Object.fromEntries(stubs.map(name => [name, true]))
      : stubs,
  }).some(([name, value]) => value && LINK_COMPONENT_NAME_RE.test(name))
}

function shouldDisableInlineLink<C>(
  vueApp: VueApp,
  options: ComponentMountingOptions<C>,
  stubRouterLink: boolean,
) {
  if (options.shallow || hasLinkStub(options.global?.stubs)) {
    return true
  }
  if (options.global?.components?.RouterLink) {
    return options.global?.components?.RouterLink !== vueApp._context.components.RouterLink
  }
  return stubRouterLink
}

function runEffectScope<T>(fn: () => T, register: (fn: () => unknown) => void) {
  const scope = effectScope()
  register(() => scope.stop())
  return scope.run(fn)
}

export function wrapperSuspended<
  C,
  Fn extends WrapperFn<C>,
  Opts extends WrapperSuspendedOptions<Fn>,
>(
  component: C,
  options: Opts,
  {
    wrapperFn,
    wrappedRender = fn => fn,
    suspendedHelperName,
    clonedComponentName,
    /**
     * Replace `RouterLink` with a stub that renders an anchor without navigating. Environments that
     * can handle real navigation (the browser) should keep the router's own component instead.
     */
    stubRouterLink = true,
  }: {
    wrapperFn: NonNullable<Fn>
    wrappedRender?: (render: () => VNode) => () => VNode
    suspendedHelperName: string
    clonedComponentName: string
    stubRouterLink?: boolean
  },
): Promise<{
  wrapper: WrapperSuspendedResult<Fn, C>
  getProps: (selector?: string) => unknown
  setProps: (props: object) => void
}> {
  const vueApp = resolveVueApp()

  const ownCleanups: Array<() => unknown> = []

  function registerCleanup(fn: () => unknown) {
    ownCleanups.push(fn)
    addCleanup(fn)
  }

  function cleanup(failSilently = false) {
    runCleanups(ownCleanups.splice(0).map(fn => () => {
      removeCleanup(fn)
      fn()
    }), failSilently)
  }

  const { props = {}, attrs = {} } = options as ComponentMountingOptions<C>
  const { route = '/', scoped = false, spy = false, ...wrapperFnOptions } = options as ComponentMountingOptions<C>

  registerCleanup(addSuspendedStates(vueApp))

  // Disable `<NuxtLink>` inlining so `RouterLink` and component stubs (`shallow`, `global.stubs`) apply.
  if (shouldDisableInlineLink(vueApp, wrapperFnOptions, stubRouterLink)) {
    vueApp.$nuxt._inlineLinks = false
  }

  const {
    render: componentRender,
    setup: componentSetup,
    ...componentRest
  } = component as DefineComponent<Record<string, unknown>, Record<string, unknown>>

  let wrappedInstance: ComponentInternalInstance | null = null
  let resolvedProps: Record<string, unknown> | undefined
  let setupContext: SetupContext
  let setupState = {}

  const setProps = reactive<Record<string, unknown>>({})

  function patchInstanceAppContext() {
    const app = getCurrentInstance()?.appContext.app as typeof vueApp
    if (!app) return

    for (const [key, value] of Object.entries(vueApp)) {
      if (key in app) continue
      app[key] = value
    }

    for (const key of ['vapor', 'vdom'] as const) {
      if (key in vueApp._context && !(key in app._context)) {
        Reflect.set(app._context, key, Reflect.get(vueApp._context, key))
      }
    }
  }

  const ClonedComponent = {
    components: {},
    ...component,
    name: clonedComponentName,
    async setup(props: Record<string, unknown>, instanceContext: SetupContext) {
      resolvedProps = props
      const currentInstance = getCurrentInstance()
      if (currentInstance) {
        currentInstance.emit = (event, ...args) => {
          setupContext.emit(event, ...args)
        }
      }

      if (!componentSetup) return

      let result = scoped
        ? await runEffectScope(() => componentSetup(props, setupContext), registerCleanup)
        : await componentSetup(props, setupContext)

      if (wrappedInstance?.exposed) {
        instanceContext.expose(wrappedInstance.exposed)
      }

      if (result && typeof result === 'object') {
        if (spy) {
          result = vi.mockObject(result, { spy: true })
        }
        setupState = result
      }
      else {
        setupState = {}
      }

      return result
    },
  }

  const SuspendedHelper = {
    name: suspendedHelperName,
    render: () => '',
    async setup() {
      if (route) {
        const router = useRouter()
        await router.replace(route)
      }
      return () => h(ClonedComponent, { ...props, ...setProps, ...attrs }, setupContext.slots)
    },
  }

  return new Promise((resolve, _reject) => {
    let isMountSettled = false

    const reject = (error: unknown) => {
      cleanup(true)
      _reject(error)
    }

    try {
      const wrapper = wrapperFn(
        {
          inheritAttrs: false,
          __cssModules: componentRest.__cssModules,
          setup: (props: Record<string, unknown>, ctx: SetupContext) => {
            patchInstanceAppContext()

            wrappedInstance = getCurrentInstance()
            setupContext = ctx

            const nuxtRootSetupResult = runEffectScope(
              () => NuxtRoot.setup(props, {
                ...ctx,
                expose: () => {},
              }),
              registerCleanup,
            )

            onUnmounted(() => {
              cleanup()
            })

            onErrorCaptured((error, ...args) => {
              if (isMountSettled) return
              isMountSettled = true
              try {
                wrappedInstance?.appContext.config.errorHandler?.(error, ...args)
                reject(error)
              }
              catch (error) {
                reject(error)
              }
              return false
            })

            return nuxtRootSetupResult
          },
          render: wrappedRender(() => h(
            Suspense,
            {
              onResolve: () =>
                nextTick().then(() => {
                  if (isMountSettled) return
                  isMountSettled = true

                  wrapper.setupState = setupState as SetupState<C>

                  const _unmount = wrapper.unmount.bind(wrapper)
                  wrapper.unmount = () => {
                    try {
                      _unmount()
                    }
                    finally {
                      cleanup()
                    }
                  }

                  resolve({
                    wrapper,
                    getProps: (selector) => {
                      const p = resolvedProps ?? { ...props, ...setProps }
                      return selector === undefined ? { ...p } : Reflect.get(p, selector)
                    },
                    setProps: (props) => {
                      Object.assign(setProps, props)
                    },
                  })
                }),
            },
            {
              default: () => h(SuspendedHelper),
            },
          )),
        } as C,
        {
          ...wrapperFnOptions,
          global: mergeComponentMountingGlobalOptions(wrapperFnOptions.global, {
            config: {
              globalProperties: makeAllPropertiesEnumerable(
                vueApp.config.globalProperties,
              ),
            },
            directives: vueApp._context.directives,
            provide: vueApp._context.provides,
            stubs: {
              Suspense: false,
              [SuspendedHelper.name]: false,
              [ClonedComponent.name]: false,
            },
            components: {
              ...vueApp._context.components,
              ...(stubRouterLink ? { RouterLink } : {}),
            },
          }),
        },
      ) as WrapperSuspendedResult<Fn, C>
    }
    catch (error) {
      reject(error)
    }
  })
}

function mergeComponentMountingGlobalOptions<C>(
  options: ComponentMountingOptions<C>['global'] = {},
  defaults: typeof options = {},
): typeof options {
  const compilerOptions = {
    ...defaults.config?.compilerOptions,
    ...options.config?.compilerOptions,
  }
  return {
    ...options,
    mixins: [...defaults.mixins || [], ...options.mixins || []],
    stubs: {
      ...defaults.stubs,
      ...Array.isArray(options.stubs)
        ? Object.fromEntries(options.stubs.map(n => [n, true]))
        : options.stubs,
    },
    plugins: [...defaults.plugins || [], ...options.plugins || []],
    components: { ...defaults.components, ...options.components },
    provide: { ...defaults.provide, ...options.provide },
    mocks: { ...defaults.mocks, ...options.mocks },
    config: {
      ...defaults.config,
      ...options.config,
      ...(Object.keys(compilerOptions).length ? { compilerOptions } : undefined),
      globalProperties: {
        ...defaults.config?.globalProperties,
        ...options.config?.globalProperties,
      } as NonNullable<typeof options['config']>['globalProperties'],
    },
    directives: { ...defaults.directives, ...options.directives },
  } satisfies Omit<Required<typeof options>, 'renderStubDefaultSlot'>
}

function makeAllPropertiesEnumerable<V, T extends Record<string, V>>(target: T) {
  return {
    ...target,
    ...Object.fromEntries(
      Object.getOwnPropertyNames(target).map(key => [key, target[key]]),
    ),
  } as T
}

declare global {
  interface Window {
    __cleanup?: Array<() => void>
    __suspendedStates?: WeakMap<VueApp['$nuxt'], { count: number, _inlineLinks: unknown }>
  }
}
