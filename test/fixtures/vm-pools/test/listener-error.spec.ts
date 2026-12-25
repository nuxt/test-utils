import { it } from 'vitest'

it('throws in an event listener', async () => {
  const button = document.createElement('button')
  button.addEventListener('click', () => {
    throw new Error('#### listener error ####')
  })
  button.click()
})
