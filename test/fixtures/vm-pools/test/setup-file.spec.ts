import { expect, it } from 'vitest'

it('can use endpoints registered in a setup file', async () => {
  expect(await $fetch('/in-setup-file')).toStrictEqual({ ok: true })
})
