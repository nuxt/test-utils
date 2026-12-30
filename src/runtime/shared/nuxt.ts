import { getVueWrapperPlugin } from './vue-wrapper-plugin.ts'

export async function setupNuxt() {
  const { useRouter } = await import('#app/composables/router')
  // @ts-expect-error alias to allow us to transform the entrypoint
  await import('#app/nuxt-vitest-app-entry').then(r => r.default())
  // We must manually call `page:finish` to sync route after navigation
  // as there is no `<NuxtPage>` instantiated by default.
  const nuxtApp = useNuxtApp()
  // Nuxt catches errors thrown while starting, and only logs their cause in dev mode
  if (!import.meta.dev && nuxtApp.payload.error) {
    console.error('[@nuxt/test-utils] Nuxt failed to start:', nuxtApp.payload.error)
  }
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
