import { expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'

it('does not affect console.info in tests', async () => {
  console.info('=== console.info ===')

  const info = vi.spyOn(console, 'info').mockImplementation(() => {})
  await mountSuspended({ render: () => 'hello' })
  expect(info).not.toHaveBeenCalled()

  console.info('spied')
  expect(info).toHaveBeenCalledExactlyOnceWith('spied')
})
