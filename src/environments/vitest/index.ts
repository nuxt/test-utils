import type { Environment } from 'vitest/runtime'
import { fileURLToPath } from 'node:url'
import { resolveModulePath } from 'exsolve'
import { IDBFactory } from 'fake-indexeddb'
import { joinURL } from 'ufo'
import defu from 'defu'
import { getPackageInfo } from '../../utils.ts'

import { setupWindow } from '../../runtime/shared/environment.ts'
import type { NuxtBuiltinEnvironment, NuxtWindow } from './types.ts'
import happyDom from './env/happy-dom.ts'
import jsdom, { resolveJsdomOptions } from './env/jsdom.ts'
import { populateNodeGlobals } from './env/shared.ts'

const environmentMap = {
  'happy-dom': happyDom,
  jsdom,
}

const vitestMajor = Number(getPackageInfo('vitest', fileURLToPath(new URL('.', import.meta.url)))?.version?.split('.')[0])

export default <Environment>{
  name: 'nuxt',
  viteEnvironment: 'client',
  async setup(global, environmentOptions) {
    const { populateGlobal } = await importVitestEnvironments()

    const { window: win, onPopulated, teardown } = await createWindow(global, environmentOptions)

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const teardownWindow = await setupWindow(win, environmentOptions as any)
    const { keys, originals } = populateGlobal(global, win, {
      bindFunctions: true,
      additionalKeys: ['fetch', 'Request', 'Headers'],
    })

    onPopulated?.()

    return {
      // called after all tests with this env have been run
      teardown() {
        // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
        keys.forEach(key => delete global[key])
        teardownWindow()
        // vitest 5 `populateGlobal` returns property descriptors in `originals`
        if (vitestMajor >= 5) {
          originals.forEach((descriptor, k) => Object.defineProperty(global, k, descriptor))
        }
        else {
          originals.forEach((v, k) => (global[k] = v))
        }

        // Stub to prevent errors from delayed callbacks
        if (!global.IntersectionObserver) {
          global.IntersectionObserver = IntersectionObserver
        }

        teardown()
      },
    }
  },
  // used by the `vmThreads` and `vmForks` pools
  async setupVM(environmentOptions) {
    const { builtinEnvironments } = await importVitestEnvironments()
    const { window: win, vm } = await createWindow(globalThis, environmentOptions, builtinEnvironments)

    // `setupWindow` is called by `runtime/vm-entry` inside the VM context.
    // The options are serialized to be created in that context as well.
    win.__NUXT_VITEST_ENVIRONMENT_VM_OPTIONS__ = JSON.stringify(environmentOptions)

    return {
      getVmContext: vm!.getVmContext,
      async teardown() {
        win.__NUXT_VITEST_ENVIRONMENT_VM_TEARDOWN__?.()
        await vm!.teardown()
      },
    }
  },
}

async function createWindow(
  global: typeof globalThis,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  environmentOptions: Record<string, any>,
  vmEnvironments?: Record<NuxtBuiltinEnvironment, Environment>,
) {
  const url = joinURL(
    environmentOptions.nuxt?.url ?? 'http://localhost:3000',
    environmentOptions.nuxtRuntimeConfig?.app?.baseURL || '/',
  )
  const options = defu(environmentOptions, { happyDom: { url }, jsdom: { url } })
  const name: NuxtBuiltinEnvironment = environmentOptions.nuxt?.domEnvironment === 'jsdom' ? 'jsdom' : 'happy-dom'

  const vm = await vmEnvironments?.[name].setupVM!({
    happyDOM: options.happyDom,
    jsdom: name === 'jsdom' && {
      ...options.jsdom,
      ...await resolveJsdomOptions(options.jsdom, console),
      // already resolved, vitest 4 doesn't support them with newer jsdom versions
      console: undefined,
      userAgent: undefined,
    },
  })
  const vmWindow = vm?.getVmContext() as NuxtWindow | undefined
  const result = await environmentMap[name](global, options, vmWindow)
  if (vmWindow) {
    populateNodeGlobals(vmWindow)
  }

  const win = result.window
  if (environmentOptions.nuxt?.mock?.intersectionObserver) {
    win.IntersectionObserver ||= IntersectionObserver
  }

  if (environmentOptions.nuxt?.mock?.indexedDb) {
    // @ts-expect-error win.indexedDB is read-only
    win.indexedDB = new IDBFactory()
  }

  return { ...result, vm }
}

// This can be removed when dropping support for vitest 4.0.x (We can static import from 'vitest/runtime')
async function importVitestEnvironments() {
  const entry = vitestMajor >= 5 || resolveModulePath('vitest/runtime', { from: import.meta.url, try: true }) ? 'runtime' : 'environments'
  return await import(/* @vite-ignore */ ['vitest', entry].join('/')) as typeof import('vitest/runtime')
}

class IntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return [] }
}
