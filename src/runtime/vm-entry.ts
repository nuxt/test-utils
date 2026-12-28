import type { NuxtWindow } from '../vitest-environment.ts'

// In the `vmThreads` and `vmForks` pools the environment runs outside of the VM context of test files.
// The window is set up here instead, so `$fetch`, its errors and the endpoint mocks use the built-ins of that context.
const win = globalThis as unknown as NuxtWindow
const environmentOptions = win.__NUXT_VITEST_ENVIRONMENT_VM_OPTIONS__

if (environmentOptions) {
  delete win.__NUXT_VITEST_ENVIRONMENT_VM_OPTIONS__

  const { setupWindow } = await import('./shared/environment.ts')
  win.__NUXT_VITEST_ENVIRONMENT_VM_TEARDOWN__ = await setupWindow(win, JSON.parse(environmentOptions))
}
