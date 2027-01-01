// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@nuxtjs/color-mode', '@nuxt/ui'],
  pages: false,
  devtools: { enabled: true },
  app: {
    rootAttrs: {
      // TODO: remove as never once @nuxt/schema is updated
      id: false as never,
    },
  },
  compatibilityDate: '2024-04-03',
})
