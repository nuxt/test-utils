import { expect, it } from 'vitest'

it('runs tests after a plugin has failed', () => {
  expect(useNuxtApp().payload.error).toBeDefined()
})
