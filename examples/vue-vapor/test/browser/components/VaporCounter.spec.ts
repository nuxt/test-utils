import { describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { mountSuspended, renderSuspended } from '@nuxt/test-utils/runtime'

import { VaporCounter } from '#components'

describe('VaporCounter', () => {
  it('is compiled as a vapor component', () => {
    expect('__vapor' in VaporCounter && VaporCounter.__vapor).toBe(true)
  })

  describe('mountSuspended', () => {
    it('can mount', async ({ onTestFinished }) => {
      const wrapper = await mountSuspended(VaporCounter, { attachTo: document.body })
      onTestFinished(() => wrapper.unmount())
      await expect.element(page.getByTestId('vapor-counter-button')).toHaveTextContent('count is 0')
    })

    it('can increment count on click', async ({ onTestFinished }) => {
      const wrapper = await mountSuspended(VaporCounter, { attachTo: document.body })
      onTestFinished(() => wrapper.unmount())
      const button = page.getByTestId('vapor-counter-button')
      await button.click()
      await expect.element(button).toHaveTextContent('count is 1')
    })

    it('can pass and update props', async ({ onTestFinished }) => {
      const wrapper = await mountSuspended(VaporCounter, {
        props: { label: 'hello' },
        attachTo: document.body,
      })
      onTestFinished(() => wrapper.unmount())
      const label = page.getByTestId('vapor-counter-label')

      await expect.element(label).toHaveTextContent('hello')

      await wrapper.setProps({ label: 'updated' })
      await expect.element(label).toHaveTextContent('updated')
    })

    it('can capture emitted events', async ({ onTestFinished }) => {
      const wrapper = await mountSuspended(VaporCounter, { attachTo: document.body })
      onTestFinished(() => wrapper.unmount())
      const button = page.getByTestId('vapor-counter-button')
      await button.click()
      expect(wrapper.emitted('increment')).toEqual([[1]])
    })

    it('can access exposed bindings via vm', async ({ onTestFinished }) => {
      const wrapper = await mountSuspended(VaporCounter, { attachTo: document.body })
      onTestFinished(() => wrapper.unmount())
      expect(wrapper.vm.count).toBe(0)
      wrapper.vm.increment()
      await expect.element(page.getByTestId('vapor-counter-button')).toHaveTextContent('count is 1')
      expect(wrapper.vm.count).toBe(1)
    })

    it('can read default props via wrapper.props()', async () => {
      const wrapper = await mountSuspended(VaporCounter)
      expect(wrapper.props('label')).toBe('counter')
      expect(wrapper.props()).toEqual({ label: 'counter' })
    })

    it('can read props via wrapper.props()', async () => {
      const wrapper = await mountSuspended(VaporCounter, {
        props: { label: 'hello' },
      })
      expect(wrapper.props('label')).toBe('hello')
      expect(wrapper.props()).toEqual({ label: 'hello' })

      await wrapper.setProps({ label: 'updated' })
      expect(wrapper.props('label')).toBe('updated')
    })

    // waiting for @vue/test-utils Vapor support
    it.todo('can read text and html via wrapper methods', async () => {
      const wrapper = await mountSuspended(VaporCounter)
      expect(wrapper.text()).toContain('count is 0')
      expect(wrapper.html()).toContain('data-testid="vapor-counter-button"')
    })
  })

  describe('renderSuspended', () => {
    it('can render', async () => {
      const screen = await renderSuspended(VaporCounter)
      expect(screen.getByTestId('vapor-counter-button').textContent).toContain('count is 0')
    })

    it('can increment count on click', async () => {
      await renderSuspended(VaporCounter)
      const button = page.getByTestId('vapor-counter-button')
      await button.click()
      await expect.element(button).toHaveTextContent('count is 1')
    })
  })

  describe('page.render', () => {
    it('can render', async () => {
      const screen = await page.render(VaporCounter)
      await expect.element(screen.getByTestId('vapor-counter-button')).toHaveTextContent('count is 0')
    })

    it('can increment count on click', async () => {
      const screen = await page.render(VaporCounter)
      const button = screen.getByTestId('vapor-counter-button')
      await button.click()
      await expect.element(button).toHaveTextContent('count is 1')
    })
  })
})
