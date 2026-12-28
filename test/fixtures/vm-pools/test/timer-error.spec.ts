import { it } from 'vitest'

it('throws in a timer', async () => {
  setTimeout(() => {
    throw new Error('#### timer error ####')
  })
  await new Promise(resolve => setTimeout(resolve, 50))
})
