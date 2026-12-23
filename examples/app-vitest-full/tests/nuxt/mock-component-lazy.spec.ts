import { expect, it } from 'vitest'
import { mockComponent, mountSuspended } from '@nuxt/test-utils/runtime'

import { WithLazyComponents } from '#components'

mockComponent('LazySomeComponent', async () => {
  const { h } = await import('vue')
  return {
    setup() {
      return () => h('div', null, 'Mocked(LazySomeComponent)')
    },
  }
})

mockComponent('lazy-options-component', async () => {
  const { h } = await import('vue')
  return {
    setup() {
      return () => h('div', null, 'Mocked(lazy-options-component)')
    },
  }
})

mockComponent('~/components/TestButton.vue', async () => {
  const { h } = await import('vue')
  return {
    setup() {
      return () => h('div', null, 'Mocked(TestButton)')
    },
  }
})

it('should mock lazy components', async () => {
  const component = await mountSuspended(WithLazyComponents)

  expect(component.html()).toMatchInlineSnapshot(`
    "<div>
      <div>Mocked(LazySomeComponent)</div>
      <div>Mocked(lazy-options-component)</div>
      <div>Mocked(TestButton)</div>
      <div>Mocked(TestButton)</div>
    </div>"
  `)
})
