import process from 'node:process'
import type { Nuxt, NuxtConfig, ViteConfig as NuxtViteConfig } from '@nuxt/schema'
import { version as vitestVersion } from 'vitest/node'
import type { UserWorkspaceConfig, InlineConfig as VitestConfig } from 'vitest/node'
import type { TestProjectInlineConfiguration } from 'vitest/config'
import { setupDotenv } from './dotenv.ts'
import type { DotenvOptions } from './dotenv.ts'
import type { defineConfig, Plugin, UserConfigFnPromise, UserConfig as ViteUserConfig } from 'vite'
import type { DateString } from 'compatx'
import { createDefu, defu } from 'defu'
import { createResolver, findPath } from '@nuxt/kit'
import { resolveModulePath } from 'exsolve'

import { applyEnv, deepCopy, loadKit, resolveH3Package } from './utils.ts'
import { NuxtVitestEnvironmentOptionsPlugin } from './module/plugins/options.ts'
import { NuxtVitestCacheKeyPlugin } from './module/plugins/cache-key.ts'

interface GetVitestConfigOptions {
  nuxt: Nuxt
  viteConfig: NuxtViteConfig
  nitro?: { current?: NitroLike }
}

interface LoadNuxtOptions {
  dotenv?: Partial<DotenvOptions>
  overrides?: Partial<NuxtConfig>
  /**
   * Keep Nuxt's nitro vite environment in the derived config, loading Nuxt in dev mode so
   * nitro initialises its environment runner, and closing nitro when vite closes.
   * @internal
   */
  nitroEnvironment?: boolean
}

interface NitroLike {
  hooks: { callHook: (name: 'close') => Promise<unknown> }
}

// https://github.com/nuxt/framework/issues/6496
async function startNuxtAndGetViteConfig(rootDir = process.cwd(), options: LoadNuxtOptions = {}) {
  const { buildNuxt, loadNuxt } = await loadKit(rootDir)
  const nuxt = await loadNuxt({
    cwd: rootDir,
    // https://github.com/nuxt/nuxt/blob/d52a4fdd7ad5feb035dcf3f56c3b2d0ab059b1d4/packages/kit/src/loader/nuxt.ts#L24
    // the nitro environment runner is only initialised in dev mode, so it takes precedence
    dev: options.nitroEnvironment || (options.overrides?.dev ?? false),
    dotenv: defu(options.dotenv, {
      cwd: rootDir,
      fileName: '.env.test',
    }),
    defaults: {
      // suppress compatibility date warning for runtime environment tests
      compatibilityDate: '2024-04-03' as DateString,
    },
    overrides: defu(
      {
        appId: 'nuxt-app',
        buildId: 'test',
        ssr: false,
        test: true,
        modules: ['@nuxt/test-utils/module'],
        testUtils: {
          _fromVitestConfig: true,
        },
      },
      options.overrides,
      // vitest always creates a dev server from this config, but the nitro vite environment
      // only initialises its runner when Nuxt is loaded in dev mode, so it would throw
      // `Env runner not initialized` when vite creates the environment
      options.nitroEnvironment ? {} : DISABLE_NITRO_ENVIRONMENT,
    ),
  })

  if (
    !nuxt.options._installedModules.find(i => i?.meta?.name === '@nuxt/test-utils')
  ) {
    throw new Error(
      'Failed to load `@nuxt/test-utils/module`. You may need to add it to your nuxt.config.',
    )
  }

  // the nitro instance may only be available after the client vite config resolves, so it is
  // shared by reference rather than by value
  const nitro: { current?: NitroLike } | undefined = options.nitroEnvironment ? {} : undefined
  if (nitro) {
    // `nitro:init` is provided by nitro's nuxt integration
    ;(nuxt.hook as (name: string, fn: (instance: NitroLike) => void) => void)('nitro:init', (instance) => {
      nitro.current = instance
    })
  }

  const promise = new Promise<GetVitestConfigOptions>((resolve, reject) => {
    nuxt.hook('vite:configResolved', (viteConfig, { isClient }) => {
      if (isClient) {
        resolve({ nuxt, viteConfig, nitro })
        throw new Error('_stop_')
      }
    })
    buildNuxt(nuxt).catch((err) => {
      if (!err.toString().includes('_stop_')) {
        reject(err)
      }
    })
  }).finally(() => nuxt.close())

  return promise
}

// `experimental.nitroViteEnvironment` is not typed in older versions of `@nuxt/schema`
const DISABLE_NITRO_ENVIRONMENT = { experimental: { nitroViteEnvironment: false } } as NuxtConfig

function nitroTeardownPlugin(nitro: { current?: NitroLike }): Plugin {
  // `closeBundle` runs once per environment, but nitro must only be closed once
  let closed: Promise<unknown> | undefined
  return {
    name: 'nuxt:test-utils:nitro-teardown',
    async closeBundle() {
      closed ||= nitro.current?.hooks.callHook('close') ?? Promise.resolve()
      await closed
    },
  }
}

const excludedPlugins = [
  'nuxt:import-protection',
  'nuxt:import-conditions',
  'nuxt:nuxt-link-client',
  'nuxt:devtools:rpc',
  'nuxt:devtools:config-retriever',
  'vite-plugin-checker',
  'vite-plugin-inspect',
  'vite-plugin-vue-tracer',
]

export async function getVitestConfigFromNuxt(
  options?: GetVitestConfigOptions,
  loadNuxtOptions: LoadNuxtOptions = {},
  userConfig: ViteUserConfig & { test?: VitestConfig } | UserWorkspaceConfig = {},
): Promise<ViteUserConfig & { test: VitestConfig }> {
  const { test: testConfig = {} } = userConfig
  const { rootDir = process.cwd(), ..._overrides } = loadNuxtOptions.overrides || {}

  if (!options) {
    options = await startNuxtAndGetViteConfig(rootDir, {
      dotenv: loadNuxtOptions.dotenv,
      nitroEnvironment: loadNuxtOptions.nitroEnvironment,
      overrides: {
        test: true,
        ..._overrides,
      },
    })
  }

  // do not override vitest root
  delete options.viteConfig.root

  options.viteConfig.plugins = (options.viteConfig.plugins || []).filter(p => !p || !('name' in p) || !excludedPlugins.includes(p.name))

  const h3Info = resolveH3Package(options.nuxt.options.rootDir || rootDir, options.nuxt.options.appDir, options.nuxt.options.modulesDir, options.nuxt)
  const h3Version = h3Info?.version ?? 1
  const h3Entry = h3Info && resolveModulePath(h3Version === 2 ? 'h3/generic' : 'h3', { from: `${h3Info.rootPath}/`, try: true })

  const define = {
    'process.env.NODE_ENV': '"test"',
    '__NUXT_VITEST_RESOLVED__': 'true',
  }

  const resolver = createResolver(import.meta.url)
  const resolvedConfig = defu(
    // overrides
    {
      define,
      ...options.viteConfig.environments?.client && {
        environments: { client: { define } },
      },
      resolve: {
        alias: {
          '@vue/devtools-kit': resolver.resolve('./runtime/mocks/vue-devtools'),
          '@vue/devtools-core': resolver.resolve('./runtime/mocks/vue-devtools'),
          ...h3Entry && { '#nuxt-test-utils/h3': h3Entry },
        },
      },
      optimizeDeps: {
        ...vitestMajor >= 5 && testConfig.browser?.enabled
          ? {
              include: ['@testing-library/vue', '#nuxt-test-utils/h3'],
              // aliased to mocks
              exclude: ['@vue/devtools-kit', '@vue/devtools-core'],
            }
          : {
              noDiscovery: true,
            },
      },
      test: {
        environmentOptions: {
          nuxtRuntimeConfig: applyEnv(deepCopy(options.nuxt.options.runtimeConfig), {
            prefix: 'NUXT_',
            env: await setupDotenv(defu(loadNuxtOptions.dotenv, {
              cwd: rootDir,
              fileName: '.env.test',
            })),
          }),
          nuxtRouteRules: defu(
            {},
            options.nuxt.options.routeRules,
            options.nuxt.options.nitro?.routeRules,
          ),
          nuxtAppConfig: {
            rootAttrs: options.nuxt.options.app.rootAttrs,
            rootTag: options.nuxt.options.app.rootTag,
            teleportAttrs: options.nuxt.options.app.teleportAttrs,
            teleportTag: options.nuxt.options.app.teleportTag,
          },
        } satisfies Omit<NuxtEnvironmentResolvedOptions, 'nuxt'>,
        server: {
          deps: {
            inline: [
              // vite-node defaults
              /\/node_modules\/(.*\/)?(nuxt|nuxt3|nuxt-nightly)\//,
              /^#/,
              // additional deps
              '@nuxt/test-utils',
              '@nuxt/test-utils-nightly',
              '@nuxt/test-utils-edge',
              'vitest-environment-nuxt',
              ...(options.nuxt.options.build.transpile.filter(
                r => typeof r === 'string' || r instanceof RegExp,
              ) as Array<string | RegExp>),
            ],
          },
        },
        deps: {
          optimizer: {
            client: {
              enabled: false,
            },
          },
        },
      } satisfies VitestConfig,
    },
    {
      server: { middlewareMode: false },
      plugins: [
        {
          // TODO: prefix with 'nuxt:test-utils:' in next major version
          name: 'disable-auto-execute',
          enforce: 'pre',
          transform(code, id) {
            if (id.match(/nuxt(3|-nightly)?\/.*\/entry\./)) {
              return code.replace(
                /(?<!vueAppPromise = )entry\(\)/,
                'Promise.resolve()',
              )
            }
          },
        },
        ...options.nitro ? [nitroTeardownPlugin(options.nitro)] : [],
        NuxtVitestCacheKeyPlugin(options.nuxt, _overrides),
        {
          name: 'nuxt:test-utils:browser-conditions',
          enforce: 'pre',
          config() {
            if (testConfig.browser?.enabled) return
            return {
              resolve: {
                conditions: ['web', 'import', 'module', 'default'],
              },
            }
          },
          configResolved(config) {
            // https://github.com/nuxt/test-utils/issues/1635
            if (config.ssr.resolve?.conditions) {
              config.ssr.resolve.conditions = config.ssr.resolve.conditions.filter(x => x !== 'import')
            }
          },
          configEnvironment: {
            order: 'post',
            handler(name) {
              if (name === 'client') {
                if (testConfig.browser?.enabled) {
                  return {
                    dev: {
                      moduleRunnerTransform: false,
                    },
                  }
                }
              }
            },
          },
        },
      ],
    } satisfies ViteUserConfig,
    // resolved vite config
    options.viteConfig,
    // (overrideable) defaults
    {
      ...vitestMajor >= 5 && testConfig.browser?.enabled && {
        // deps discovered mid-run change the optimizer hash and duplicate loaded modules
        optimizeDeps: { noDiscovery: true },
      },
      test: {
        environmentOptions: {
          nuxt: {
            rootId: options.nuxt.options.app.rootAttrs?.id || undefined,
            h3Version,
            mock: {
              intersectionObserver: true,
              indexedDb: false,
            },
          },
        } satisfies NuxtEnvironmentResolvedOptions,
      } satisfies VitestConfig,
    },
  ) as ViteUserConfig & { test: VitestConfig }

  // TODO: fix this by separating nuxt/node vitest configs
  // typescript currently checks this to determine if it can access the filesystem: https://github.com/microsoft/TypeScript/blob/d4fbc9b57d9aa7d02faac9b1e9bb7b37c687f6e9/src/compiler/core.ts#L2738-L2749
  delete resolvedConfig.define!['process.browser']

  // Remove built-in Nuxt logger: https://github.com/vitest-dev/vitest/issues/5211
  delete resolvedConfig.customLogger

  // Remove SSR config to prevent conflicts with Vitest's client-side test environment
  delete resolvedConfig.ssr

  resolvedConfig.test.setupFiles = normalizeSetupFiles(resolvedConfig.test.setupFiles)

  if (!isNuxtBrowserMode(testConfig, resolvedConfig.test)) {
    const entryPath = resolver.resolve('./runtime/entry')
    resolvedConfig.test.setupFiles.unshift(await findPath(entryPath) ?? entryPath)
  }

  return resolvedConfig
}

const vitestMajor = Number(vitestVersion.split('.')[0])

// vitest 5 inline projects extend the root config by default, which would register
// the plugins from the resolved nuxt config a second time. the typecast exists
// because vitest 4 defines it as `string | true`, it just ignores `false`.
const optOutOfExtends = false as unknown as undefined

export async function defineVitestProject(config: TestProjectInlineConfiguration): Promise<TestProjectInlineConfiguration> {
  const resolvedConfig = await resolveConfig<TestProjectInlineConfiguration>(
    defu({ test: { environment: 'nuxt' } }, config),
  )

  resolvedConfig.extends ??= optOutOfExtends

  return resolvedConfig
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const defineViteConfig: typeof defineConfig = (config: any) => config

export function defineVitestConfig(config: ViteUserConfig & { test?: VitestConfig } = {}): UserConfigFnPromise {
  return defineViteConfig(async () => {
    const resolvedConfig = await resolveConfig(config)

    if (resolvedConfig.test.browser?.enabled) {
      return resolvedConfig
    }

    if ('workspace' in resolvedConfig.test || 'projects' in resolvedConfig.test) {
      throw new Error(
        'The `projects` option is not supported with `defineVitestConfig`. Instead, use `defineVitestProject` to define each workspace project that uses the Nuxt environment.',
      )
    }

    const defaultEnvironment = resolvedConfig.test.environment || 'node'
    if (defaultEnvironment !== 'nuxt') {
      const merge = createDefu((obj, key, value) => {
        if (Array.isArray(value) && Array.isArray(obj[key])) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ;(obj[key] as any) = [...new Set([...value, ...obj[key]])]
          return true
        }
      })

      const nuxtProject = merge({
        ...resolvedConfig,
        extends: optOutOfExtends,
        test: {
          ...resolvedConfig.test,
          name: 'nuxt',
          environment: 'nuxt',
          include: [] as string[],
        },
      }, resolvedConfig)

      nuxtProject.test.include = [
        '**/*.nuxt.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
        '{test,tests}/nuxt/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
      ]

      const defaultProject = merge({
        ...resolvedConfig,
        extends: optOutOfExtends,
        test: {
          ...resolvedConfig.test,
          name: defaultEnvironment,
          environment: defaultEnvironment,
          exclude: [
            '**/node_modules/**',
            '**/dist/**',
            '**/cypress/**',
            '**/.{idea,git,cache,output,temp}/**',
            '**/{karma,rollup,webpack,vite,vitest,jest,ava,babel,nyc,cypress,tsup,build,eslint,prettier}.config.*',
            ...nuxtProject.test.include,
          ],
        },
      }, resolvedConfig)

      delete resolvedConfig.test.name
      delete resolvedConfig.test.environment
      delete resolvedConfig.test.include
      delete resolvedConfig.test.exclude

      delete resolvedConfig.test.includeSource
      delete defaultProject.test.includeSource

      resolvedConfig.test.projects = [nuxtProject, defaultProject]
    }

    return resolvedConfig
  })
}

function isCoverageEnabled(config: ViteUserConfig & { test?: VitestConfig } | UserWorkspaceConfig): boolean {
  if (config.test && 'coverage' in config.test && config.test.coverage?.enabled) {
    return true
  }
  // vitest CLI `--coverage` / `--coverage.enabled`
  return process.argv.some(arg => arg === '--coverage' || arg === '--coverage.enabled' || arg === '--coverage=true' || arg === '--coverage.enabled=true')
}

function normalizeSetupFiles(setupFiles: VitestConfig['setupFiles']): string[] {
  if (!setupFiles) return []
  return Array.isArray(setupFiles) ? setupFiles.filter(Boolean) : [setupFiles]
}

function isNuxtBrowserMode(testConfig: VitestConfig, fallbackConfig?: VitestConfig): boolean {
  const browserEnabled = testConfig.browser?.enabled ?? fallbackConfig?.browser?.enabled ?? false
  const environment = testConfig.environment ?? fallbackConfig?.environment
  return browserEnabled && environment === 'nuxt'
}

async function resolveConfig<T extends ViteUserConfig & { test?: VitestConfig } | UserWorkspaceConfig>(config: T) {
  const overrides = config.test?.environmentOptions?.nuxt?.overrides || {}
  overrides.rootDir = config.test?.environmentOptions?.nuxt?.rootDir

  // enable client-side sourcemaps when running with coverage
  if (isCoverageEnabled(config)) {
    if (overrides.sourcemap === undefined) {
      overrides.sourcemap = { client: true }
    }
    else if (typeof overrides.sourcemap === 'object' && overrides.sourcemap.client === undefined) {
      overrides.sourcemap.client = true
    }
  }

  if (config.test?.setupFiles) {
    config.test.setupFiles = normalizeSetupFiles(config.test.setupFiles)
  }

  const resolvedConfig = defu(
    config satisfies T,
    await getVitestConfigFromNuxt(undefined, {
      dotenv: config.test?.environmentOptions?.nuxt?.dotenv,
      nitroEnvironment: config.test?.environmentOptions?.nuxt?.nitroEnvironment,
      overrides: deepCopy(overrides),
    }, config) satisfies ViteUserConfig & { test: NonNullable<T['test']> },
  ) as T & { test: NonNullable<T['test']> }

  resolvedConfig.plugins!.push(NuxtVitestEnvironmentOptionsPlugin(resolvedConfig.test.environmentOptions))

  if (isNuxtBrowserMode(resolvedConfig.test)) {
    resolvedConfig.test.setupFiles = normalizeSetupFiles(resolvedConfig.test.setupFiles)
    const resolver = createResolver(import.meta.url)
    const browserEntry = await findPath(resolver.resolve('./runtime/browser-entry')) || resolver.resolve('./runtime/browser-entry')
    resolvedConfig.test.setupFiles.unshift(browserEntry)
  }

  return resolvedConfig
}

export interface NuxtEnvironmentOptions {
  rootDir?: string
  /**
   * The starting URL for your Nuxt window environment
   * @default 'http://localhost:3000'
   */
  url?: string
  /**
   * You can define how environment options are read when loading the Nuxt configuration.
   */
  dotenv?: Partial<DotenvOptions>
  /**
   * Configuration that will override the values in your `nuxt.config` file.
   */
  overrides?: NuxtConfig
  /**
   * The id of the root element to which the app should be mounted. Takes precedence over the id
   * resolved from your Nuxt config, falling back to `'nuxt-test'` when neither is set.
   * @deprecated Set `overrides.app.rootAttrs.id` (or `app.rootId` in your Nuxt config) instead
   */
  rootId?: string
  /**
   * The name of the DOM environment to use.
   *
   * It also needs to be installed as a dev dependency in your project.
   * @default 'happy-dom'
   */
  domEnvironment?: 'happy-dom' | 'jsdom'

  h3Version?: 1 | 2

  /**
   * Keep Nuxt's nitro vite environment available to the test project (required by a nitro/server
   * test environment). Nuxt is loaded in dev mode and nitro is closed when vite closes.
   * @internal
   */
  nitroEnvironment?: boolean

  mock?: {
    intersectionObserver?: boolean
    indexedDb?: boolean
  }
}

/**
 * @internal
 */
export interface NuxtEnvironmentResolvedOptions {
  nuxt: NuxtEnvironmentOptions
  nuxtRuntimeConfig?: NuxtConfig['runtimeConfig']
  nuxtRouteRules?: NuxtConfig['routeRules']
  nuxtAppConfig?: Pick<
    NonNullable<NuxtConfig['app']>,
    'rootAttrs' | 'rootTag' | 'teleportTag' | 'teleportAttrs'
  >
}

declare module 'vitest/node' {
  interface EnvironmentOptions {
    nuxt?: NuxtEnvironmentOptions
  }
}
