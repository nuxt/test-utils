import { describe, expect, it } from 'vitest'
import { mount, shallowMount } from '@vue/test-utils'

import LinkTests from '~/components/LinkTests.vue'
import SlugPage from '~/pages/other/[slug].vue'

describe('mounting components', () => {
  // https://github.com/nuxt/test-utils/issues/594
  it('mounts a dynamic route', async () => {
    const component = mount(SlugPage)
    expect(component.html()).toMatchInlineSnapshot(`"<div></div>"`)
  })

  it('stubs NuxtLink with mount()', () => {
    const wrapper = mount(LinkTests, {
      global: {
        stubs: {
          NuxtLink: {
            template: '<span data-testid="nuxt-link-stub"><slot /></span>',
          },
        },
      },
    })

    const stubs = wrapper.findAll('[data-testid="nuxt-link-stub"]')
    expect(stubs).toHaveLength(2)
    expect(stubs[0]?.text()).toBe('Link with string to prop')
    expect(wrapper.find('a').exists()).toBe(false)
  })

  it('stubs NuxtLink with shallowMount()', () => {
    const wrapper = shallowMount(LinkTests)

    expect(wrapper.html()).toContain('<nuxt-link-stub to="/test"></nuxt-link-stub>')
    expect(wrapper.findAll('nuxt-link-stub')).toHaveLength(2)
    expect(wrapper.find('a').exists()).toBe(false)
  })
})
