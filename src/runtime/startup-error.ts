import { defineNuxtPlugin, useNuxtApp } from '#imports'

// Nuxt catches errors thrown while starting, and only logs them in full in dev mode
export default defineNuxtPlugin({
  hooks: {
    'app:error'(error) {
      if (!import.meta.dev && useNuxtApp().isHydrating) {
        console.error('[@nuxt/test-utils] Error while starting Nuxt:', error)
      }
    },
  },
})
