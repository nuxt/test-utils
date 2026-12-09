export default defineEventHandler((event) => {
  return useRuntimeConfig(event).public
})
