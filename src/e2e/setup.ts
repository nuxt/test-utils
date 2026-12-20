import { createBrowserForContext } from './browser.ts'
import { buildFixtureForContext, loadFixtureForContext } from './nuxt.ts'
import { startServerForContext, stopServerForContext } from './server.ts'
import { waitWithTimeout } from './utils.ts'
import type { TestContext } from './types.ts'

export async function setupServer(ctx: TestContext) {
  if (!ctx.disposed && ctx.options.fixture) {
    await loadFixtureForContext(ctx)
  }

  if (!ctx.disposed && ctx.options.build) {
    await buildFixtureForContext(ctx)
  }

  if (!ctx.disposed && ctx.options.server) {
    await startServerForContext(ctx)
  }

  if (!ctx.disposed && ctx.options.waitFor) {
    await new Promise(resolve => setTimeout(resolve, ctx.options.waitFor))
  }
}

export async function setupClient(ctx: TestContext) {
  if (!ctx.disposed && ctx.options.browser) {
    await createBrowserForContext(ctx)
  }
}

export async function teardownTest(ctx: TestContext) {
  ctx.disposed = true
  // Every step is bounded against a single shared budget so that a shutdown
  // that never settles degrades to a warning instead of failing the run.
  const deadline = Date.now() + ctx.options.teardownTimeout

  const errors: unknown[] = []
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
    }
    catch (error) {
      errors.push(error)
    }
  }
  const runWithTimeout = (label: string, fn: () => Promise<unknown>) => run(async () => {
    const promise = fn()
    const ms = Math.max(1_000, deadline - Date.now())
    if (await waitWithTimeout(promise, ms)) {
      console.warn(`[@nuxt/test-utils] Timed out after ${ms}ms ${label} during teardown. Continuing; some processes or file handles may still be held.`)
      promise.catch((error) => {
        console.warn(`[@nuxt/test-utils] Error ${label} during teardown:`, error)
      })
    }
  })

  if (ctx.serverProcess) {
    await run(() => stopServerForContext(ctx))
  }

  if (ctx.nuxt) {
    const nuxt = ctx.nuxt
    ctx.nuxt = undefined
    await runWithTimeout('closing the Nuxt instance', () => nuxt.close())
  }

  if (ctx.browser) {
    const browser = ctx.browser
    ctx.browser = undefined
    await runWithTimeout('closing the browser', () => browser.close())
  }

  if (ctx.teardown?.length) {
    const teardownFns = ctx.teardown.splice(0)
    await runWithTimeout('running teardown hooks', () => Promise.all(teardownFns.map(fn => run(async () => fn()))))
  }

  if (errors.length) {
    throw errors.length === 1 ? errors[0] : new AggregateError(errors, 'Multiple errors occurred during teardown')
  }
}
