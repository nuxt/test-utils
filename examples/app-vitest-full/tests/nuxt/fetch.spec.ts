import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'

import { FetchError } from 'ofetch'
import { listen } from 'listhen'
import { createApp, eventHandler, toNodeListener, readBody, getHeaders, getQuery, setCookie, readFormData, setResponseHeader } from 'h3'

import FetchComponent from '~/components/FetchComponent.vue'

const isJsdom = process.env.VITEST_DOM_ENV === 'jsdom'

describe('server mocks and data fetching', () => {
  it('can use $fetch', async () => {
    const app = createApp().use(
      '/todos/1',
      eventHandler(() => ({ id: 1 })),
    )
    const server = await listen(toNodeListener(app), { port: 0 })
    const urls = await server.getURLs()
    const { url } = urls[0]!
    expect(await $fetch('/todos/1', { baseURL: url })).toMatchObject({
      id: 1,
    })
    await server.close()
  })

  it('can mock fetch requests within components', async () => {
    registerEndpoint('https://jsonplaceholder.typicode.com/todos/1', () => ({
      title: 'title from mocked api',
    }))
    const component = await mountSuspended(FetchComponent)
    expect(component.html()).toMatchInlineSnapshot(
      '"<div>title from mocked api</div>"',
    )
  })

  it('can mock fetch requests made directly', async () => {
    registerEndpoint('/with-query', () => ({
      title: 'mocked',
    }))
    expect(
      await $fetch('/with-query', { query: { test: true } }),
    ).toMatchObject({
      title: 'mocked',
    })
  })

  it('can set cookies from mocked endpoints', async () => {
    registerEndpoint('/with-cookies', eventHandler((event) => {
      setCookie(event, 'first', '1')
      setCookie(event, 'second', '2')
      return 'ok'
    }))
    const response = await fetch('/with-cookies')
    // `toStrictEqual` fails in VM pools because the array is created by Node.js outside of the VM context
    expect(response.headers.getSetCookie()).toEqual(['first=1; Path=/', 'second=2; Path=/'])
    expect(await response.text()).toBe('ok')
  })

  it('can override and remove request mocks', async () => {
    const unsubFirst = registerEndpoint('/overrides', () => ({ title: 'first' }))
    expect(await $fetch('/overrides')).toStrictEqual({ title: 'first' })

    const unsubSecond = registerEndpoint('/overrides', () => ({ title: 'second' }))
    expect(await $fetch('/overrides')).toStrictEqual({ title: 'second' })

    unsubSecond()
    expect(await $fetch('/overrides')).toStrictEqual({ title: 'first' })

    unsubFirst()
    await expect($fetch('/overrides')).rejects.toMatchInlineSnapshot(`[FetchError: [GET] "/overrides": 404 Cannot find any path matching /overrides.]`)
  })

  it('rejects with errors of the test context', async () => {
    const error = await $fetch('/not-registered').catch((error: unknown) => error)
    expect(error).toBeInstanceOf(Error)
    expect(error).toBeInstanceOf(FetchError)
    expect(error).toMatchObject({ statusCode: 404 })
  })

  it('responds with an error when a mocked endpoint returns one', async () => {
    const unregister = registerEndpoint('/returns-error', () => new Error('mocked error'))
    await expect($fetch('/returns-error')).rejects.toMatchObject({ statusCode: 500 })
    unregister()
  })

  it('can abort requests to an external server', async ({ onTestFinished }) => {
    const app = createApp()
      .use('/ok', eventHandler(() => ({ ok: true })))
      .use('/pending', eventHandler(() => new Promise(() => {})))
    const server = await listen(toNodeListener(app), { port: 0 })
    onTestFinished(() => server.close())
    const { url } = (await server.getURLs())[0]!

    const { signal } = new AbortController()
    expect(await $fetch('/ok', { baseURL: url, signal })).toStrictEqual({ ok: true })
    expect((await fetch(new URL('/ok', url), { signal })).status).toBe(200)

    const controller = new AbortController()
    const response = fetch(new URL('/pending', url), { signal: controller.signal })
    controller.abort()
    await expect(response).rejects.toMatchObject({ name: 'AbortError' })

    await expect(fetch(new URL('/ok', url), { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('can mock fetch requests with explicit methods', async () => {
    registerEndpoint('/method', {
      method: 'POST',
      handler: () => ({ method: 'POST' }),
    })
    registerEndpoint('/method', {
      method: 'GET',
      handler: () => ({ method: 'GET' }),
    })
    expect(await $fetch('/method', { method: 'POST' })).toMatchObject({
      method: 'POST',
    })
    expect(await $fetch('/method')).toMatchObject({ method: 'GET' })
  })

  it('can mock native fetch requests', async () => {
    registerEndpoint('/native/1', {
      method: 'POST',
      handler: () => ({ path: '/native/1', method: 'POST' }),
    })
    registerEndpoint('/native/1', {
      method: 'GET',
      handler: () => ({ path: '/native/1', method: 'GET' }),
    })
    registerEndpoint('https://jsonplaceholder.typicode.com/native/1', {
      method: 'GET',
      handler: () => ({ path: 'https://jsonplaceholder.typicode.com/native/1', method: 'GET' }),
    })
    registerEndpoint('https://jsonplaceholder.typicode.com/native/1', {
      method: 'POST',
      handler: () => ({ path: 'https://jsonplaceholder.typicode.com/native/1', method: 'POST' }),
    })

    expect(await fetch('/native/1').then(res => res.json())).toMatchObject({ path: '/native/1', method: 'GET' })
    expect(await fetch('/native/1', { method: 'POST' }).then(res => res.json())).toMatchObject({ path: '/native/1', method: 'POST' })
    expect(await fetch('https://jsonplaceholder.typicode.com/native/1').then(res => res.json()))
      .toMatchObject({ path: 'https://jsonplaceholder.typicode.com/native/1', method: 'GET' })
    expect(await fetch('https://jsonplaceholder.typicode.com/native/1', { method: 'POST' }).then(res => res.json()))
      .toMatchObject({ path: 'https://jsonplaceholder.typicode.com/native/1', method: 'POST' })
  })

  it('can mock fetch requests with data', async () => {
    registerEndpoint('/with-data', {
      method: 'POST',
      handler: async (event) => {
        return {
          body: await readBody(event),
          headers: getHeaders(event),
        }
      },
    })

    expect(await $fetch('/with-data', {
      method: 'POST',
      body: { data: 'data' },
      headers: { 'x-test': 'test' },
    })).toMatchObject({
      body: { data: 'data' },
      headers: { 'x-test': 'test' },
    })

    expect(await fetch('/with-data', {
      method: 'POST',
      body: JSON.stringify({ data: 'data' }),
      headers: { 'x-test': 'test', 'content-type': 'application/json' },
    }).then(res => res.json())).toMatchObject({
      body: { data: 'data' },
      headers: { 'x-test': 'test' },
    })
  })

  it.each<[Headers, string[][]]>([
    [new Headers(), []],
    [new Headers([['a', '1']]), [['a', '1']]],
    [new Headers({ a: '1' }), [['a', '1']]],
    [new Headers({ a: '1', b: '2' }), [['a', '1'], ['b', '2']]],
    [new Headers([['a', '1'], ['a', '2']]), [['a', '1, 2']]],
    [new Headers([['a', '1, 2'], ['a', '3, 4']]), [['a', '1, 2, 3, 4']]],
    [new Headers(new Headers({ a: '1', b: '2' })), [['a', '1'], ['b', '2']]],
    [new Headers([['set-cookie', '1']]), [['set-cookie', '1']]],
    [new Headers([['set-cookie', '1'], ['set-cookie', '2']]), [['set-cookie', '1'], ['set-cookie', '2']]],
    [new Headers(new Headers([['set-cookie', '1'], ['set-cookie', '2']])), [['set-cookie', '1'], ['set-cookie', '2']]],
  ])('can initialize Headers correctly %$', (headers, expected) => {
    expect([...headers]).toEqual(expected)
  })

  it('can check instanceof Fetch API globals', async () => {
    registerEndpoint('/test-instanceof', () => '')

    expect(new Request('').headers instanceof Headers).toBe(true)
    expect(new Response().headers instanceof Headers).toBe(true)
    expect({} instanceof Headers).toBe(false)

    expect(new Request('') instanceof Request).toBe(true)
    expect({} instanceof Request).toBe(false)

    let headers!: Headers
    await $fetch('/test-instanceof', {
      onRequest({ options }) {
        headers = options.headers
      },
    })

    expect(headers instanceof Headers).toBe(true)
  })

  it('can fetch with Headers instance', async () => {
    registerEndpoint('/with-headers', {
      handler: async event => getHeaders(event),
    })

    registerEndpoint('/with-headers-and-body', {
      handler: async event => ({
        headers: getHeaders(event),
        body: await readBody(event),
      }),
    })

    expect(await $fetch('/with-headers', {
      headers: new Headers([['x-test', 'test']]),
    })).toMatchObject({ 'x-test': 'test' })

    expect(await fetch('/with-headers', {
      headers: new Headers([['x-test', 'test']]),
    }).then(r => r.json())).toMatchObject({ 'x-test': 'test' })

    expect(await $fetch('/with-headers-and-body', {
      method: 'post',
      headers: new Headers([['x-test', 'test']]),
      body: { a: 1 },
    })).toMatchObject({
      body: { a: 1 },
      headers: { 'x-test': 'test', 'content-type': 'application/json' },
    })

    expect(await fetch('/with-headers-and-body', {
      method: 'post',
      headers: new Headers([['x-test', 'test'], ['content-type', 'application/json']]),
      body: JSON.stringify({ a: 1 }),
    }).then(r => r.json())).toMatchObject({
      body: { a: 1 },
      headers: { 'x-test': 'test', 'content-type': 'application/json' },
    })

    expect(await $fetch.create({
      headers: new Headers({ 'x-test1': 'test1' }),
    })('/with-headers', {
      headers: new Headers({ 'x-test2': 'test2' }),
    })).toMatchObject({ 'x-test1': 'test1', 'x-test2': 'test2' })

    expect(await $fetch.create({
      headers: { 'x-test1': 'test1' },
    })('/with-headers', {
      headers: new Headers({ 'x-test2': 'test2' }),
    })).toMatchObject({ 'x-test1': 'test1', 'x-test2': 'test2' })

    expect(await $fetch.create({
      headers: new Headers({ 'x-test1': 'test1' }),
    })('/with-headers', {
      headers: { 'x-test2': 'test2' },
    })).toMatchObject({ 'x-test1': 'test1', 'x-test2': 'test2' })

    expect(await $fetch.create({
      onRequest({ options }) {
        options.headers.append('x-test1', 'test1')
        options.headers.append('x-test2', 'default')
      },
    })('/with-headers', {
      headers: { 'x-test2': 'test2' },
    })).toMatchObject({ 'x-test1': 'test1', 'x-test2': 'test2, default' })
  })

  it('can mock fetch requests with query', async () => {
    registerEndpoint('/with-data', {
      method: 'GET',
      handler: async (event) => {
        return {
          query: getQuery(event),
        }
      },
    })

    expect(await $fetch('/with-data', { query: { q: 1 } })).toMatchObject({ query: { q: '1' } })
    expect(await fetch('/with-data?q=1').then(res => res.json())).toMatchObject({ query: { q: '1' } })
  })

  it('can mock fetch requests with url including query param', async () => {
    registerEndpoint('/with-url-including-query-param/1?q=1', () => 'ok')

    expect(await $fetch('/with-url-including-query-param/1?q=1')).toBe('ok')
    expect(await fetch('/with-url-including-query-param/1?q=1').then(res => res.text())).toBe('ok')
  })

  it('fails when query params do not match', async () => {
    registerEndpoint('/with-url-including-query-param/2?q=2', () => 'ok')

    await expect($fetch('/with-url-including-query-param/2?q=3')).rejects.toMatchObject({ status: 404 })
    expect(await fetch('/with-url-including-query-param/2?q=3').then(r => r.status)).toBe(404)
  })

  it('can mock fetch requests with Request', async () => {
    registerEndpoint('http://localhost:3000/with-request', {
      method: 'GET',
      handler: (event) => {
        return { title: 'with-request', data: getQuery(event) }
      },
    })
    registerEndpoint('http://localhost:3000/with-request', {
      method: 'POST',
      handler: async (event) => {
        return { title: 'with-request', data: await readBody(event) }
      },
    })

    const request = new Request('/with-request?q=1', { headers: { 'content-type': 'application/json' } })

    expect(await $fetch(request)).toMatchObject({ title: 'with-request', data: { q: '1' } })
    expect(await fetch(request).then(res => res.json())).toMatchObject({ title: 'with-request', data: { q: '1' } })

    expect(await $fetch(request, { method: 'POST', body: [1] })).toMatchObject({ title: 'with-request', data: [1] })
    expect(await fetch(request, { method: 'POST', body: '[1]' }).then(res => res.json())).toMatchObject({ title: 'with-request', data: [1] })

    expect(await fetch(new Request('/with-request', {
      method: 'POST',
      body: '[1]',
      headers: { 'content-type': 'application/json' },
    })).then(res => res.json())).toMatchObject({ title: 'with-request', data: [1] })
  })

  describe('unregistered endpoints with Request', () => {
    let server: Awaited<ReturnType<typeof listen>>
    let url: string

    beforeAll(async () => {
      const app = createApp().use(
        '/unregistered',
        eventHandler(async event => ({
          method: event.method,
          header: getHeaders(event)['x-custom'],
          body: event.method === 'POST' ? await readBody(event) : null,
        })),
      )
      server = await listen(toNodeListener(app), { port: 0 })
      const urls = await server.getURLs()
      url = new URL('/unregistered', urls[0]!.url).href
    })

    afterAll(async () => {
      await server.close()
    })

    it('can pass GET Request to native fetch', async () => {
      expect(await fetch(new Request(url, {
        headers: { 'x-custom': 'get-val' },
      })).then(res => res.json())).toEqual({
        method: 'GET',
        header: 'get-val',
        body: null,
      })
    })

    it('can pass POST Request with body to native fetch', async () => {
      expect(await fetch(new Request(url, {
        method: 'POST',
        headers: { 'x-custom': 'post-val', 'content-type': 'application/json' },
        body: JSON.stringify({ hello: 'world' }),
      })).then(res => res.json())).toEqual({
        method: 'POST',
        header: 'post-val',
        body: { hello: 'world' },
      })
    })

    it('can abort Request passed to native fetch', async () => {
      const controller = new AbortController()
      controller.abort()
      await expect(fetch(new Request(url, { signal: controller.signal }))).rejects.toThrow(/aborted/i)
    })
  })

  it('resolves relative URLs of Request against the current location', () => {
    const originalUrl = location.href
    try {
      history.pushState({}, '', '/a/b')

      expect(new Request('/foo').url).toBe('http://localhost:3000/foo')
      expect(new Request('foo').url).toBe('http://localhost:3000/a/foo')
      expect(new Request('./foo?q=1').url).toBe('http://localhost:3000/a/foo?q=1')
      expect(new Request('http://example.com/foo').url).toBe('http://example.com/foo')
    }
    finally {
      history.pushState({}, '', originalUrl)
    }
  })

  it('can mock fetch requests with FormData', async () => {
    registerEndpoint('/with-form-data', {
      method: 'POST',
      handler: event => readFormData(event).then(form => [...form.entries()]),
    })

    const createBody = () => {
      const form = new FormData()
      form.append('Name', 'Nuxt')
      form.append('Message', 'Hello')
      return form
    }
    const expected = [['Name', 'Nuxt'], ['Message', 'Hello']]

    expect(await $fetch('/with-form-data', { method: 'post', body: createBody() })).toEqual(expected)
    expect(await fetch('/with-form-data', { method: 'post', body: createBody() }).then(res => res.json())).toEqual(expected)
  })

  it('can mock fetch requests with Blob', async () => {
    registerEndpoint('/with-blob-data', {
      method: 'POST',
      handler: await import('#server/api/forms/blob.post').then(r => r.default),
    })

    const createBody = () => {
      return new Blob([Buffer.from('this is blob', 'utf8')], { type: 'text/plain' })
    }
    const expected = { body: 'this is blob', contentType: 'text/plain' }

    expect(await $fetch('/with-blob-data', { method: 'post', body: createBody() })).toEqual(expected)
    expect(await fetch('/with-blob-data', { method: 'post', body: createBody() }).then(res => res.json())).toEqual(expected)
  })

  it('can mock fetch requests with File', async () => {
    registerEndpoint('/with-file-data', {
      method: 'POST',
      handler: await import('#server/api/forms/blob.post').then(r => r.default),
    })

    const createBody = () => {
      return new File([Buffer.from('this is file', 'utf8')], 'hello1.txt', { type: 'text/plain' })
    }
    const expected = { body: 'this is file', contentType: 'text/plain' }

    expect(await $fetch('/with-file-data', { method: 'post', body: createBody() })).toEqual(expected)
    expect(await fetch('/with-file-data', { method: 'post', body: createBody() }).then(res => res.json())).toEqual(expected)
  })

  it('can mock fetch requests with FormData with files', async () => {
    registerEndpoint('/with-form-data-with-file', {
      method: 'POST',
      handler: await import('#server/api/forms/mutlipart.post').then(r => r.default),
    })

    const createBody = () => {
      const form = new FormData()
      form.append('meta', 'this is meta data')
      form.append('file', new File([Buffer.from('this is file 1', 'utf8')], 'hello1.txt', { type: 'text/plain' }))
      form.append('file', new File([Buffer.from('this is file 2', 'utf8')], 'hello2.txt', { type: 'text/plain' }))
      return form
    }

    const expected = [
      { name: 'meta', data: 'this is meta data' },
      { name: 'file', type: 'text/plain', filename: 'hello1.txt', data: 'this is file 1' },
      { name: 'file', type: 'text/plain', filename: 'hello2.txt', data: 'this is file 2' },
    ]

    expect(await $fetch('/with-form-data-with-file', { method: 'post', body: createBody() })).toMatchObject(expected)
    expect(await fetch('/with-form-data-with-file', { method: 'post', body: createBody() }).then(r => r.json())).toMatchObject(expected)
  })

  it('can mock fetch requests with URL', async () => {
    registerEndpoint('http://localhost:3000/with-url', {
      method: 'GET',
      handler: (event) => {
        return { title: 'with-url', data: getQuery(event) }
      },
    })

    expect(await fetch(new URL('http://localhost:3000/with-url')).then(res => res.json())).toMatchObject({ title: 'with-url', data: {} })
    expect(await fetch(new URL('http://localhost:3000/with-url?q=1')).then(res => res.json())).toMatchObject({ title: 'with-url', data: { q: '1' } })
  })

  it('can mock fetch requests with fetch.create', async () => {
    registerEndpoint('/fetch-create/1', event => ({
      title: 'title from mocked api1',
      headers: getHeaders(event),
    }))
    registerEndpoint('/fetch-create/2', event => ({
      title: 'title from mocked api2',
      headers: getHeaders(event),
    }))
    registerEndpoint('/fetch-create/error', () =>
      new Response(undefined, { status: 500, statusText: 'Mock Server Error' }),
    )

    const onRequest = vi.fn()
    const onResponse = vi.fn()
    const onRequestError = vi.fn()
    const onResponseError = vi.fn()

    const fetch = $fetch.create({
      baseURL: '/fetch-create',
      retry: false,
      onRequest,
      onResponse,
      onRequestError,
      onResponseError,
      headers: {
        authorization: 'Bearer <access_token>',
      },
    })

    expect(await fetch('/1')).toMatchObject({
      title: 'title from mocked api1',
      headers: { authorization: 'Bearer <access_token>' },
    })

    expect(await fetch('/2')).toMatchObject({
      title: 'title from mocked api2',
      headers: { authorization: 'Bearer <access_token>' },
    })

    await expect(fetch('/error')).rejects.toMatchObject({ status: 500, statusText: 'Mock Server Error' })
    await expect(fetch('/error', { baseURL: '"INVALID"' })).rejects.toThrow()

    expect(onRequest).toHaveBeenCalledTimes(4)
    expect(onResponse).toHaveBeenCalledTimes(3)
    expect(onRequestError).toHaveBeenCalledTimes(1)
    expect(onResponseError).toHaveBeenCalledTimes(1)
  })

  it('should mock request only once with once option', async () => {
    registerEndpoint('/with-once-options', { handler: () => '1', once: true })
    registerEndpoint('/with-once-options?q=1', { handler: () => '2', once: true })
    registerEndpoint('/with-once-options?q=2', { handler: () => '3', once: true })
    registerEndpoint('/with-once-options?q=2', { handler: () => '4', once: true })
    registerEndpoint('/with-once-options?q=2', { handler: () => '5', once: true })

    expect(await $fetch('/with-once-options?q=1')).toBe('1')
    expect(await $fetch('/with-once-options?q=1')).toBe('2')
    await expect($fetch('/with-once-options?q=1')).rejects.toMatchObject({ status: 404 })
    expect(await $fetch('/with-once-options?q=2')).toBe('5')
    expect(await $fetch('/with-once-options?q=2')).toBe('4')
    expect(await $fetch('/with-once-options?q=2')).toBe('3')
    await expect($fetch('/with-once-options?q=2')).rejects.toMatchObject({ status: 404 })
  })

  it('endpoint priority 1', async () => {
    registerEndpoint('/endpoint/priority/1?q=1', { handler: () => '1' })
    registerEndpoint('/endpoint/priority/1', { handler: () => '2' })

    expect(await $fetch('/endpoint/priority/1')).toBe('2')
    expect(await $fetch('/endpoint/priority/1?q=1')).toBe('1')
    expect(await $fetch('/endpoint/priority/1?q=1')).toBe('1')
  })

  it('endpoint priority 2', async () => {
    registerEndpoint('/endpoint/priority/2', { handler: () => '1' })
    registerEndpoint('/endpoint/priority/2?q=1', { handler: () => '2' })

    expect(await $fetch('/endpoint/priority/2')).toBe('1')
    expect(await $fetch('/endpoint/priority/2?q=1')).toBe('1')
    expect(await $fetch('/endpoint/priority/2?q=1')).toBe('1')
  })

  it('delegates $fetch calls to the current window.fetch reference', async ({ onTestFinished }) => {
    const spy = vi.spyOn(window, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ mocked: true }), {
        headers: { 'content-type': 'application/json' },
      }),
    )
    onTestFinished(() => spy.mockRestore())

    expect(window).toBe(globalThis)
    expect(await $fetch('/spied-fetch')).toEqual({ mocked: true })
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('returns a window Blob from Request.blob()', async () => {
    const request = new Request('/blob-request', {
      method: 'POST',
      body: 'hello',
      headers: { 'content-type': 'text/plain' },
    })

    const blob = await request.blob()
    expect(blob.type).toBe('text/plain')
    expect(await blob.text()).toBe('hello')

    if (!isJsdom) {
      expect(blob).toBeInstanceOf(Blob)

      const formData = new FormData()
      formData.append('file', blob, 'a.txt')
      expect(formData.get('file')).toBeInstanceOf(File)
    }
  })

  it('reads a window Blob when cloning a Request', async () => {
    const request = new Request('/clone-blob-request', {
      method: 'POST',
      body: 'hello',
      headers: { 'content-type': 'text/plain' },
    })

    const cloned = request.clone()
    expect(request.bodyUsed).toBe(false)

    // Cloned request can read its body as Blob
    const clonedBlob = await cloned.blob()
    expect(clonedBlob.type).toBe('text/plain')
    expect(await clonedBlob.text()).toBe('hello')

    if (!isJsdom) {
      expect(clonedBlob).toBeInstanceOf(Blob)
    }

    // Original request remains usable after reading the clone
    expect(await request.text()).toBe('hello')
  })

  describe('Request.formData()', () => {
    it.each([
      ['lower-case', 'application/x-www-form-urlencoded'],
      ['upper-case', 'APPLICATION/X-WWW-FORM-URLENCODED'],
      ['mixed-case', 'Application/X-Www-Form-Urlencoded'],
    ])('can process %s content-type', async (_, contentType) => {
      const formData = await new Request('/form-data-request', {
        method: 'POST',
        headers: { 'content-type': contentType },
        body: 'field=value',
      }).formData()
      expect(formData.get('field')).toBe('value')
    })

    it('can process mixed-case boundary', async () => {
      const boundary = '----MixedCaseBoundary123'
      const formData = await new Request('/form-data-request', {
        method: 'POST',
        headers: { 'content-type': `Multipart/Form-Data; boundary=${boundary}` },
        body: [
          `--${boundary}`,
          'Content-Disposition: form-data; name="field"',
          '',
          'value',
          `--${boundary}--`,
          '',
        ].join('\r\n'),
      }).formData()
      expect(formData.get('field')).toBe('value')
    })
  })

  // Node's Request.formData() fails when FormData contains a File and globalThis.File is a non-Node File.
  // happy-dom can delegate to its own Request.formData(), but jsdom does not implement Request.
  it.skipIf(isJsdom)('preserves formData override when cloning a Request', async () => {
    const body = new FormData()
    body.append('file', new File(['hello'], 'hello.txt', { type: 'text/plain' }))

    const request = new Request('/clone-form-request', {
      method: 'POST',
      body,
    })

    const cloned = request.clone()
    expect(request.bodyUsed).toBe(false)

    // Cloned request can read its body as FormData
    const clonedForm = await cloned.formData()
    const clonedFile = clonedForm.get('file') as File
    expect(clonedFile).toBeInstanceOf(File)
    expect(clonedFile.name).toBe('hello.txt')
    expect(clonedFile.type).toBe('text/plain')
    expect(await clonedFile.text()).toBe('hello')

    // Original request remains usable after reading the clone
    const originalForm = await request.formData()
    const originalFile = originalForm.get('file') as File
    expect(originalFile).toBeInstanceOf(File)
    expect(originalFile.name).toBe('hello.txt')
    expect(originalFile.type).toBe('text/plain')
    expect(await originalFile.text()).toBe('hello')
  })

  it('keeps XMLHttpRequest compatible', async ({ onTestFinished }) => {
    const app = createApp().use(
      '/xhr',
      eventHandler(async (event) => {
        setResponseHeader(event, 'access-control-allow-origin', '*')
        if (event.method === 'OPTIONS') {
          return ''
        }
        return await readBody(event)
      }),
    )

    const server = await listen(toNodeListener(app), { port: 0 })
    onTestFinished(() => server.close())

    const urls = await server.getURLs()

    expect(await new Promise<string>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', new URL('/xhr', urls[0]!.url).toString())
      xhr.onload = () => resolve(xhr.responseText)
      xhr.onerror = reject
      xhr.send('hello')
    })).toBe('hello')
  })
})
