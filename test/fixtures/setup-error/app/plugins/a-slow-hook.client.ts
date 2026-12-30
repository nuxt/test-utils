export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:error', () => new Promise(resolve => setTimeout(resolve, 50)))
})
