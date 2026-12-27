import { afterEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { SomeComponent } from '#components'
import App from '~/app.vue'

function getMetaContent(selector: string) {
  return document.head.querySelector(selector)?.getAttribute('content')
}

describe('app head', () => {
  enableAutoUnmount(afterEach)

  it('should apply app.head without app.vue head', async () => {
    await mountSuspended(SomeComponent)

    await expect.poll(() => document.title).toBe('Nuxt test app')
    expect(getMetaContent('meta[name="description"]')).toBe('Example Nuxt app for Vitest')
    expect(getMetaContent('meta[property="og:site_name"]')).toBeUndefined()
  })

  it('should apply app.vue head', async () => {
    await mountSuspended(App)

    await expect.poll(() => document.title).toBe('My App')
    expect(getMetaContent('meta[name="description"]')).toBe('Example Nuxt app for Vitest')
    expect(getMetaContent('meta[property="og:site_name"]')).toBe('Nuxt test app')
  })
})
