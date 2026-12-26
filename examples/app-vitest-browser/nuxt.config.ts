// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  devtools: { enabled: true },
  app: {
    rootId: 'nuxt-test',
    head: {
      title: 'Vitest Browser Mode',
      meta: [
        { name: 'description', content: 'Nuxt app tested in Vitest browser mode' },
      ],
    },
  },
  runtimeConfig: {
    public: {
      site: {
        title: 'Vitest Browser Mode',
      },
    },
  },
  compatibilityDate: '2024-04-03',
})
