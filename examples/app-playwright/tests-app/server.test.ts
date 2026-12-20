import { $fetch, fetch, isDev, url } from '@nuxt/test-utils/e2e'
import { expect, test } from '@nuxt/test-utils/playwright'

test('fetches html with $fetch', async () => {
  const html = await $fetch<string>('/')
  expect(html).toContain('Welcome to Playwright!')
})

test('fetches html with fetch', async () => {
  const res = await fetch('/')
  expect(res.status).toBe(200)
  expect(await res.text()).toContain('Welcome to Playwright!')
})

test('resolves url', () => {
  const parsed = new URL(url('/test'))
  expect(parsed.hostname).toBe('127.0.0.1')
  expect(parsed.port).toBeTruthy()
  expect(parsed.pathname).toBe('/test')
})

test('reports isDev accurately', () => {
  expect(isDev()).toBe(process.env.NUXT_TEST_DEV === 'true')
})

test('exposes baseURL via Playwright request fixture', async ({ request }) => {
  const res = await request.get('/')
  expect(res.status()).toBe(200)
  expect(await res.text()).toContain('Welcome to Playwright!')
})
