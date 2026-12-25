import { expect, it } from 'vitest'

it('uses the configured user agent', () => {
  expect(navigator.userAgent).toBe('test-agent')
})
