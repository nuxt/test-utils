// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  devtools: { enabled: false },
  vue: {
    vapor: true,
  },
  compatibilityDate: '2025-01-01',
  typescript: {
    tsConfig: {
      include: ['../test/browser/**/*'],
    },
  },
})
