import { expect, test } from '@nuxt/test-utils/playwright'

test('renders page against shared server', async ({ page, goto }) => {
  await goto('/', { waitUntil: 'hydration' })
  await expect(page.getByRole('heading')).toHaveText('Welcome to Playwright!')
})
