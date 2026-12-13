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
