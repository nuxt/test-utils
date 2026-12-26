import { describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { render } from '@nuxt/test-utils/browser'
import { MyCounter } from '#components'
import App from '~/app.vue'

function getMetaContent(selector: string) {
  return document.head.querySelector(selector)?.getAttribute('content')
}

describe('app head', () => {
  it('should apply app.head without app.vue head', async () => {
    await render(MyCounter)

    await expect.poll(() => document.title).toBe('Vitest Browser Mode')
    expect(getMetaContent('meta[name="description"]')).toBe('Nuxt app tested in Vitest browser mode')
    expect(getMetaContent('meta[property="og:site_name"]')).toBeUndefined()
  })

  it('should apply app.vue head', async () => {
    await page.render(App, { route: '/' })

    await expect.poll(() => document.title).toBe('Vitest Browser Mode')
    expect(getMetaContent('meta[name="description"]')).toBe('Nuxt app tested in Vitest browser mode')
    await expect.poll(() => getMetaContent('meta[property="og:site_name"]')).toBe('Vitest Browser Mode')
  })
})
