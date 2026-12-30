import { defineNuxtPlugin } from '#imports'

// Nuxt catches errors thrown while starting, and only logs them in full in dev mode
export default defineNuxtPlugin({
  enforce: 'pre',
  setup(nuxtApp) {
    if (import.meta.dev) return

    const stop = nuxtApp.hook('app:error', (error) => {
      console.error('[@nuxt/test-utils] Error while starting Nuxt:', error)
    })
    nuxtApp.hook('app:mounted', stop)
  },
})
