import { setupTestApp } from '@nuxt/test-utils/playwright'

export default async () => {
  const teardown = await setupTestApp({})
  return teardown
}
