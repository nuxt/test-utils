import { describe, expect, it } from 'vitest'
import { useTestApp } from '@nuxt/test-utils/e2e'

describe('e2e-app server', async () => {
  const { $fetch, fetch, isDev, url } = await useTestApp()
  const devMode = isDev()

  it('fetches html with $fetch', async () => {
    const html = await $fetch<string>('/')
    expect(html.slice(0, 15)).toBe('<!DOCTYPE html>')
  })

  it('fetches html with fetch', async () => {
    const res = await fetch('/')
    expect(res.status).toBe(200)
    expect((await res.text()).slice(0, 15)).toBe('<!DOCTYPE html>')
  })

  it('resolves url', () => {
    const parsed = new URL(url('/test'))
    expect(parsed.hostname).toBe('127.0.0.1')
    expect(parsed.port).toBeTruthy()
    expect(parsed.pathname).toBe('/test')
  })

  it('reports isDev accurately', () => {
    expect(devMode).toBe(process.env.TEST_DEV === 'true')
    expect(isDev()).toBe(process.env.TEST_DEV === 'true')
  })
})
