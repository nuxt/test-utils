import { getVueWrapperPlugin } from './vue-wrapper-plugin.ts'

export async function setupNuxt() {
  const { useRouter } = await import('#app/composables/router')
  // Vitest replaces `console` after the environment setup, so the filter has to be added here
  const consoleInfo = console.info
  console.info = (...args) => {
    if (args[0] === '<Suspense> is an experimental feature and its API will likely change.') {
      return
    }
    return consoleInfo(...args)
  }
  try {
    // @ts-expect-error alias to allow us to transform the entrypoint
    await import('#app/nuxt-vitest-app-entry').then(r => r.default())
  }
  finally {
    console.info = consoleInfo
  }
  // We must manually call `page:finish` to sync route after navigation
  // as there is no `<NuxtPage>` instantiated by default.
  const nuxtApp = useNuxtApp()
  function sync() {
    return nuxtApp._route.sync
      ? nuxtApp._route.sync()
      : nuxtApp.callHook('page:finish')
  }
  const { hasNuxtPage } = getVueWrapperPlugin()
  useRouter().afterEach(() => {
    if (hasNuxtPage()) return
    return sync()
  })
  return sync()
}
