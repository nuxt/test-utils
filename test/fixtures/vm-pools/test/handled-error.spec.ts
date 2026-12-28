import { expect, it } from 'vitest'

it('handles window errors', async () => {
  const error = new Promise<ErrorEvent>(resolve => window.addEventListener('error', resolve, { once: true }))
  setTimeout(() => {
    throw new Error('#### handled error ####')
  })
  expect((await error).error.message).toBe('#### handled error ####')
})
