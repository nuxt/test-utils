import { describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { mountSuspended, renderSuspended } from '@nuxt/test-utils/runtime'

import { VaporWrapper } from '#components'

describe('VaporWrapper', () => {
  it('is compiled as a vapor component', () => {
    expect('__vapor' in VaporWrapper && VaporWrapper.__vapor).toBe(true)
  })

  describe('mountSuspended', () => {
    it('can mount vapor component with vdom child and vapor slot', async ({ onTestFinished }) => {
      const wrapper = await mountSuspended(VaporWrapper, { attachTo: document.body })
      onTestFinished(() => wrapper.unmount())
      await expect.element(page.getByTestId('vapor-wrapper-text')).toHaveTextContent('vapor wrapper')
      await expect.element(page.getByTestId('vdom-child')).toHaveTextContent('vdom child slot from vapor')
      await expect.element(page.getByTestId('vapor-slot-content')).toHaveTextContent('slot from vapor')
    })
  })

  describe('renderSuspended', () => {
    it('can render vapor component with vdom child and vapor slot', async () => {
      const screen = await renderSuspended(VaporWrapper)
      expect(screen.getByTestId('vapor-wrapper-text').textContent).toContain('vapor wrapper')
      expect(screen.getByTestId('vdom-child').textContent).toContain('vdom child')
      expect(screen.getByTestId('vapor-slot-content').textContent).toContain('slot from vapor')
    })
  })

  describe('page.render', () => {
    it('can render vapor component with vdom child and vapor slot', async () => {
      const screen = await page.render(VaporWrapper)
      await expect.element(screen.getByTestId('vapor-wrapper-text')).toHaveTextContent('vapor wrapper')
      await expect.element(screen.getByTestId('vdom-child')).toHaveTextContent('vdom child slot from vapor')
      await expect.element(screen.getByTestId('vapor-slot-content')).toHaveTextContent('slot from vapor')
    })
  })
})
