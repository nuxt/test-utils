import { expect, it } from 'vitest'

it('starts with an empty indexedDB', async () => {
  expect(await indexedDB.databases()).toHaveLength(0)

  await new Promise((resolve, reject) => {
    const request = indexedDB.open('test')
    request.onsuccess = resolve
    request.onerror = reject
  })

  expect(await indexedDB.databases()).toHaveLength(1)
})
