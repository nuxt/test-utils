import type { Browser, BrowserContextOptions, Page, Response } from 'playwright-core'
import { useTestContext } from './context.ts'
import { urlForContext } from './server.ts'
import type { TestContext } from './types.ts'

const browserPromises = new WeakMap<TestContext, Promise<Browser>>()

async function launchBrowser(ctx: TestContext): Promise<Browser> {
  let playwright: typeof import('playwright-core')
  try {
    playwright = await import(/* vite-ignore */ 'playwright-core')
  }
  catch {
    /* istanbul ignore next */
    throw new Error(`
      The dependency 'playwright-core' not found.
      Please run 'yarn add --dev playwright-core' or 'npm install --save-dev playwright-core'
    `)
  }

  const { type, launch } = ctx.options.browserOptions
  if (!playwright[type]) {
    throw new Error(`Invalid browser '${type}'`)
  }

  const browser = await playwright[type].launch(launch)
  if (ctx.disposed) {
    await browser.close().catch(() => {})
  }
  return browser
}

export async function createBrowserForContext(ctx: TestContext) {
  const promise = browserPromises.get(ctx) || launchBrowser(ctx).finally(() => {
    browserPromises.delete(ctx)
  })
  browserPromises.set(ctx, promise)
  ctx.browser = await promise
}

export async function createBrowser() {
  return createBrowserForContext(useTestContext())
}

export async function getBrowserForContext(ctx: TestContext): Promise<Browser> {
  if (!ctx.browser) {
    await createBrowserForContext(ctx)
  }
  return ctx.browser!
}

export async function getBrowser(): Promise<Browser> {
  return getBrowserForContext(useTestContext())
}

type _GotoOptions = NonNullable<Parameters<Page['goto']>[1]>
export interface GotoOptions extends Omit<_GotoOptions, 'waitUntil'> {
  waitUntil?: 'hydration' | 'route' | _GotoOptions['waitUntil']
}

export interface NuxtPage extends Omit<Page, 'goto'> {
  goto: (url: string, options?: GotoOptions) => Promise<Response | null>
}

export async function createPageForContext(ctx: TestContext, path?: string, options?: BrowserContextOptions): Promise<NuxtPage> {
  const browser = await getBrowserForContext(ctx)
  const page = await browser.newPage(options) as unknown as NuxtPage

  const _goto = page.goto.bind(page)
  page.goto = async (url, options): Promise<Response | null> => {
    const waitUntil = options?.waitUntil
    if (waitUntil && ['hydration', 'route'].includes(waitUntil)) {
      delete options.waitUntil
    }
    const res = await _goto(url, options as Parameters<Page['goto']>[1])
    await waitForHydration(page, url, waitUntil)
    return res
  }

  if (path) {
    await page.goto(urlForContext(ctx, path), options?.javaScriptEnabled === false ? {} : { waitUntil: 'hydration' })
  }

  return page
}

export async function createPage(path?: string, options?: BrowserContextOptions): Promise<NuxtPage> {
  return createPageForContext(useTestContext(), path, options)
}

export async function waitForHydration(page: Page, url: string, waitUntil?: GotoOptions['waitUntil']): Promise<void> {
  if (waitUntil === 'hydration') {
    await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false)
  }
  else if (waitUntil === 'route') {
    await page.waitForFunction(route => window.useNuxtApp?.()._route.fullPath === route, url)
  }
}
